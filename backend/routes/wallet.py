import re
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from pymongo.errors import DuplicateKeyError

from core.auth import get_current_user
from core.database import db
from core.saspay import SasPayError, create_checkout_session
from core.wallet import (ensure_account, finish_transfer, now, public_operation,
                         reconcile_deposit, recover_transfers, wallet_id)

router = APIRouter(prefix="/wallet", tags=["Wallet"])


class DepositRequest(BaseModel):
    amount_fcfa: int = Field(ge=100, le=1000000)
    origin_url: str
    request_id: UUID


class TransferRequest(BaseModel):
    amount_fcfa: int = Field(ge=100, le=1000000)
    recipient_wallet_id: str = Field(min_length=5, max_length=100)
    request_id: UUID


ALLOWED_ORIGINS = {
    "https://cloleo.com", "https://www.cloleo.com",
    "http://localhost:3000", "http://localhost:3001", "http://127.0.0.1:3000",
}


@router.get("")
async def get_wallet(user: dict = Depends(get_current_user)):
    uid = user["id"]
    await ensure_account(uid)
    await recover_transfers(uid)
    account = await db.wallet_accounts.find_one({"_id": uid})
    return {"wallet_id": wallet_id(uid), "balance_fcfa": account["balance_fcfa"]}


@router.get("/operations")
async def wallet_operations(limit: int = Query(50, ge=1, le=100), user: dict = Depends(get_current_user)):
    uid = user["id"]
    cursor = db.wallet_operations.find(
        {"$or": [{"user_id": uid}, {"recipient_id": uid}]}
    ).sort("created_at", -1).limit(limit)
    return [public_operation(op, uid) async for op in cursor]


@router.post("/deposits")
async def create_deposit(body: DepositRequest, user: dict = Depends(get_current_user)):
    origin = body.origin_url.rstrip("/")
    if origin not in ALLOWED_ORIGINS:
        raise HTTPException(400, "Adresse de retour invalide")
    uid = user["id"]
    operation_id = f"deposit:{uid}:{body.request_id}"
    operation = {"_id": operation_id, "user_id": uid, "type": "deposit",
                 "amount_fcfa": body.amount_fcfa, "status": "creating",
                 "created_at": now(), "updated_at": now()}
    try:
        await db.wallet_operations.insert_one(operation)
    except DuplicateKeyError:
        existing = await db.wallet_operations.find_one({"_id": operation_id})
        if existing["amount_fcfa"] != body.amount_fcfa:
            raise HTTPException(409, "Cette demande existe déjà avec un autre montant")
        if existing.get("checkout_url"):
            return {"id": operation_id, "checkout_url": existing["checkout_url"]}
        raise HTTPException(409, "Cette demande est déjà en cours. Consultez l’historique.")
    try:
        session = await create_checkout_session({
            "amount": f"{body.amount_fcfa:.2f}", "currency": "XOF", "country": "CI",
            "fee_charge_mode": "ADD_ON", "description": "Cloléo - dépôt wallet",
            "customer_email": user.get("email"), "customer_name": user.get("name"),
            "customer_phone": user.get("phone"),
            "return_url": f"{origin}/wallet?wallet_session={operation_id}",
            "metadata": {"cloleo_wallet_session_id": operation_id},
        })
    except SasPayError as exc:
        # A timeout can leave a provider session in progress. A later webhook can still complete it.
        await db.wallet_operations.update_one(
            {"_id": operation_id, "status": "creating"},
            {"$set": {"status": "unconfirmed", "updated_at": now()}},
        )
        raise HTTPException(503, str(exc)) from exc
    await db.wallet_operations.update_one(
        {"_id": operation_id},
        {"$set": {"provider_session_id": session["id"], "checkout_url": session["checkout_url"],
                  "updated_at": now()}},
    )
    await db.wallet_operations.update_one(
        {"_id": operation_id, "status": "creating"}, {"$set": {"status": "pending"}},
    )
    return {"id": operation_id, "checkout_url": session["checkout_url"]}


@router.get("/deposits/{operation_id}")
async def deposit_status(operation_id: str, user: dict = Depends(get_current_user)):
    operation = await db.wallet_operations.find_one(
        {"_id": operation_id, "user_id": user["id"], "type": "deposit"}
    )
    if not operation:
        raise HTTPException(404, "Dépôt introuvable")
    try:
        status = await reconcile_deposit(operation)
    except SasPayError as exc:
        raise HTTPException(503, str(exc)) from exc
    return {"status": status, "checkout_url": operation.get("checkout_url") if status == "pending" else None}


class RecipientRequest(BaseModel):
    recipient_wallet_id: str = Field(min_length=5, max_length=100)


async def find_recipient(value, sender_id):
    value = value.strip()
    if value.startswith("WAL-"):
        query = {"id": value[4:]}
    else:
        digits = re.sub(r"\D", "", value)
        if not 8 <= len(digits) <= 15:
            raise HTTPException(400, "Saisissez un identifiant de wallet ou un numéro valide")
        variants = {digits, "+" + digits}
        if len(digits) == 10:
            variants.update({"225" + digits, "+225" + digits})
        if digits.startswith("225") and len(digits) == 13:
            variants.add(digits[3:])
        query = {"phone": {"$in": list(variants)}}
    matches = await db.users.find(query, {"name": 1, "id": 1}).limit(2).to_list(2)
    if len(matches) != 1:
        raise HTTPException(404, "Wallet introuvable ou numéro non unique. Utilisez son identifiant.")
    recipient = matches[0]
    if recipient["id"] == sender_id:
        raise HTTPException(400, "Vous ne pouvez pas transférer vers votre propre wallet")
    return recipient


@router.post("/recipient")
async def recipient_preview(body: RecipientRequest, user: dict = Depends(get_current_user)):
    recipient = await find_recipient(body.recipient_wallet_id, user["id"])
    return {"wallet_id": wallet_id(recipient["id"]), "name": recipient.get("name")}


@router.post("/transfers")
async def transfer(body: TransferRequest, user: dict = Depends(get_current_user)):
    uid = user["id"]
    recipient = await find_recipient(body.recipient_wallet_id, uid)
    recipient_id = recipient["id"]
    operation_id = f"transfer:{uid}:{body.request_id}"
    operation = {"_id": operation_id, "type": "transfer", "user_id": uid,
                 "recipient_id": recipient_id, "sender_name": user.get("name"),
                 "recipient_name": recipient.get("name"), "amount_fcfa": body.amount_fcfa,
                 "status": "created", "created_at": now(), "updated_at": now()}
    try:
        await db.wallet_operations.insert_one(operation)
    except DuplicateKeyError:
        existing = await db.wallet_operations.find_one({"_id": operation_id})
        if existing["amount_fcfa"] != body.amount_fcfa or existing["recipient_id"] != recipient_id:
            raise HTTPException(409, "Cette demande existe déjà avec d’autres détails")
    await finish_transfer(operation_id)
    result = await db.wallet_operations.find_one({"_id": operation_id})
    if result["status"] == "failed":
        raise HTTPException(400, "Solde insuffisant")
    return public_operation(result, uid)
