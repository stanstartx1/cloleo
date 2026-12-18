"""Persistent wallet operations and SasPay deposit reconciliation."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from uuid import uuid4

from pymongo import ReturnDocument

from core.database import db
from core.saspay import get_checkout_status


def now():
    return datetime.now(timezone.utc)


def wallet_id(user_id):
    return f"WAL-{user_id}"


async def ensure_account(user_id):
    await db.wallet_accounts.update_one(
        {"_id": user_id},
        {"$setOnInsert": {"balance_fcfa": 0, "applied_operations": [], "created_at": now()}},
        upsert=True,
    )


async def apply_entry(user_id, operation_id, amount):
    """Apply an entry once, including after an interrupted operation."""
    await ensure_account(user_id)
    result = await db.wallet_accounts.update_one(
        {"_id": user_id, "applied_operations": {"$ne": operation_id},
         "balance_fcfa": {"$gte": max(0, -amount)}},
        {"$inc": {"balance_fcfa": amount}, "$addToSet": {"applied_operations": operation_id}},
    )
    if result.modified_count:
        return True
    return bool(await db.wallet_accounts.find_one(
        {"_id": user_id, "applied_operations": operation_id}, {"_id": 1}
    ))


async def complete_deposit(operation, transaction_id=None):
    await apply_entry(operation["user_id"], f"deposit:{operation['_id']}", operation["amount_fcfa"])
    await db.wallet_operations.update_one(
        {"_id": operation["_id"]},
        {"$set": {"status": "completed", "transaction_id": transaction_id, "updated_at": now()}},
    )
    return "completed"


def matching_payment(operation, data):
    try:
        return (Decimal(str(data.get("amount", data.get("requested_amount")))) ==
                Decimal(operation["amount_fcfa"]) and str(data.get("currency", "")).upper() == "XOF")
    except (InvalidOperation, TypeError, ValueError):
        return False


async def wallet_webhook(event_name, data):
    session_id = (data.get("metadata") or {}).get("cloleo_wallet_session_id")
    if not session_id:
        return False
    operation = await db.wallet_operations.find_one({"_id": session_id, "type": "deposit"})
    if not operation:
        return True
    if event_name == "transaction.success" and str(data.get("status", "")).upper() == "SUCCESS":
        if matching_payment(operation, data):
            await complete_deposit(operation, data.get("id"))
    elif event_name in {"transaction.failed", "transaction.cancelled"}:
        await db.wallet_operations.update_one(
            {"_id": session_id, "status": {"$ne": "completed"}},
            {"$set": {"status": "failed" if event_name.endswith("failed") else "cancelled", "updated_at": now()}},
        )
    return True


async def reconcile_deposit(operation):
    if operation["status"] == "completed" or not operation.get("provider_session_id"):
        return operation["status"]
    data = await get_checkout_status(operation["provider_session_id"])
    status = str(data.get("status") or "").upper()
    transaction = str(data.get("transaction_status") or "").upper()
    if status == "PAID" and transaction == "SUCCESS" and matching_payment(operation, data):
        return await complete_deposit(operation, data.get("transaction_id"))
    if status in {"FAILED", "CANCELLED", "EXPIRED"} or transaction in {"FAILED", "CANCELLED"}:
        final = "expired" if status == "EXPIRED" else "cancelled" if "CANCELLED" in {status, transaction} else "failed"
        await db.wallet_operations.update_one(
            {"_id": operation["_id"], "status": {"$ne": "completed"}},
            {"$set": {"status": final, "updated_at": now()}},
        )
        return final
    return operation["status"]


async def finish_transfer(operation_id):
    lease = str(uuid4())
    operation = await db.wallet_operations.find_one_and_update(
        {"_id": operation_id, "type": "transfer", "status": {"$in": ["created", "debited"]},
         "$or": [{"lease_until": {"$exists": False}}, {"lease_until": {"$lt": now()}}]},
        {"$set": {"lease_until": now() + timedelta(seconds=60), "lease": lease}},
        return_document=ReturnDocument.AFTER,
    )
    if not operation:
        return
    try:
        debit = await apply_entry(operation["user_id"], f"debit:{operation_id}", -operation["amount_fcfa"])
        if not debit:
            await db.wallet_operations.update_one(
                {"_id": operation_id, "lease": lease},
                {"$set": {"status": "failed", "updated_at": now()}},
            )
            return
        await db.wallet_operations.update_one(
            {"_id": operation_id, "lease": lease},
            {"$set": {"status": "debited", "updated_at": now()}},
        )
        await apply_entry(operation["recipient_id"], f"credit:{operation_id}", operation["amount_fcfa"])
        await db.wallet_operations.update_one(
            {"_id": operation_id, "lease": lease},
            {"$set": {"status": "completed", "updated_at": now()}},
        )
    finally:
        await db.wallet_operations.update_one(
            {"_id": operation_id, "lease": lease}, {"$unset": {"lease": "", "lease_until": ""}},
        )


async def recover_transfers(user_id):
    cursor = db.wallet_operations.find(
        {"type": "transfer", "status": {"$in": ["created", "debited"]},
         "$or": [{"user_id": user_id}, {"recipient_id": user_id}]}, {"_id": 1}
    ).limit(100)
    async for operation in cursor:
        await finish_transfer(operation["_id"])


def public_operation(operation, user_id):
    incoming = operation["type"] == "deposit" or operation.get("recipient_id") == user_id
    return {
        "id": operation["_id"], "type": operation["type"], "status": operation["status"],
        "amount_fcfa": operation["amount_fcfa"], "direction": "in" if incoming else "out",
        "counterparty": operation.get("sender_name" if incoming else "recipient_name"),
        "created_at": operation["created_at"],
    }


async def reconcile_wallet_operations():
    """Resume interrupted transfers and check pending provider sessions."""
    transfers = db.wallet_operations.find(
        {"type": "transfer", "status": {"$in": ["created", "debited"]}}, {"_id": 1}
    ).limit(100)
    async for operation in transfers:
        await finish_transfer(operation["_id"])

    deposits = db.wallet_operations.find(
        {"type": "deposit", "status": {"$in": ["pending", "unconfirmed"]},
         "provider_session_id": {"$exists": True}}
    ).sort("last_checked_at", 1).limit(50)
    async for operation in deposits:
        try:
            await reconcile_deposit(operation)
        except Exception:
            # Retry on the next pass when the provider is available.
            pass
        await db.wallet_operations.update_one(
            {"_id": operation["_id"]}, {"$set": {"last_checked_at": now()}}
        )
