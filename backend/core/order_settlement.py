"""Internal FCFA split ledger and guarded SasPay payout release."""

import os
import re
import uuid

from core.database import db
from core.saspay import SasPayError, create_payout


NETWORKS_CI = {"orange_ci", "mtn_ci", "moov_ci", "wave_ci"}


async def build_order_split(order: dict) -> dict:
    """Snapshot order economics once, in integer FCFA, for the main order only."""
    subtotal = max(0, int(order.get("subtotal_fcfa") or 0))
    delivery = max(0, int(order.get("delivery_fee_fcfa") or 0))
    seller_id = order.get("seller_id")
    split = {
        "seller_id": seller_id,
        "seller_amount_fcfa": 0,
        "driver_id": order.get("driver_id"),
        "driver_amount_fcfa": delivery,
        "platform_amount_fcfa": 0,
        "dropshipper_id": order.get("dropshipper_id"),
        "dropshipper_amount_fcfa": 0,
        "commission_percent": 0,
        "currency": "XOF",
    }

    if order.get("is_dropshipped_order"):
        seller_amount = int(order.get("seller_earnings_fcfa") or 0)
        dropper_amount = int(order.get("dropshipper_earnings_fcfa") or 0)
        platform_amount = max(0, subtotal - seller_amount - dropper_amount)
        split.update({"seller_amount_fcfa": seller_amount,
                      "dropshipper_amount_fcfa": dropper_amount,
                      "platform_amount_fcfa": platform_amount,
                      "commission_model": "dropship_margin_split"})
    elif seller_id:
        vendor = await db.users.find_one({"id": seller_id}, {"_id": 0}) or {}
        plan_id = order.get("seller_plan_id_snapshot") or vendor.get("subscription_plan", "free")
        plan = await db.subscription_plans.find_one({"id": plan_id, "is_active": True}, {"_id": 0}) or {}
        try:
            commission = max(0, min(100, int(order.get("commission_percent_snapshot", plan.get("commission_percent", 15)))))
        except (TypeError, ValueError):
            commission = 15
        platform_amount = subtotal * commission // 100
        split.update({"seller_amount_fcfa": subtotal - platform_amount,
                      "platform_amount_fcfa": platform_amount,
                      "commission_percent": commission,
                      "subscription_plan_id": plan_id,
                      "commission_model": "subscription_plan"})

    return split


async def record_order_payment(order: dict, transaction_id: str | None = None) -> dict:
    """Idempotently create the held split after verified SasPay collection."""
    split = await build_order_split(order)
    now = order.get("payment_confirmed_at")
    split.update({"order_id": order["id"], "payment_status": "paid",
                  "settlement_status": "held_until_delivery_pin", "paid_at": now,
                  "transaction_id": transaction_id, "updated_at": now})
    await db.order_settlements.update_one(
        {"order_id": order["id"]},
        {"$setOnInsert": {**split, "id": str(uuid.uuid4()), "created_at": now}},
        upsert=True,
    )
    return await db.order_settlements.find_one({"order_id": order["id"]}, {"_id": 0})


async def release_order_settlement(order: dict) -> dict:
    """Release only a SasPay-paid order after delivery and verified PIN."""
    if order.get("payment_method") != "saspay" or order.get("payment_provider") != "saspay" or order.get("payment_status") != "paid":
        return {"settlement_status": "cash_or_unpaid"}
    if order.get("status") != "delivered" or not order.get("delivery_pin_verified"):
        return {"settlement_status": "held_until_delivery_pin"}

    settlement = await db.order_settlements.find_one({"order_id": order["id"]}, {"_id": 0})
    if not settlement:
        settlement = await record_order_payment(order, order.get("payment_transaction_id"))
    await db.order_settlements.update_one({"order_id": order["id"]}, {"$set": {
        "driver_id": order.get("driver_id"), "delivered_at": order.get("delivered_at")
    }})
    if settlement.get("settlement_status") == "payouts_complete":
        return settlement

    payouts_enabled = os.getenv("SASPAY_PAYOUTS_ENABLED", "false").strip().lower() == "true"
    if not payouts_enabled:
        await db.order_settlements.update_one({"order_id": order["id"]}, {"$set": {
            "settlement_status": "ready_for_payouts", "delivered_at": order.get("delivered_at")
        }})
        return {**settlement, "settlement_status": "ready_for_payouts"}

    recipients = []
    for role, user_id, amount in (
        ("seller", settlement.get("seller_id"), settlement.get("seller_amount_fcfa", 0)),
        ("dropshipper", settlement.get("dropshipper_id"), settlement.get("dropshipper_amount_fcfa", 0)),
        ("driver", order.get("driver_id"), settlement.get("driver_amount_fcfa", 0)),
    ):
        if not user_id or int(amount or 0) <= 0:
            continue
        recipient = await db.users.find_one({"id": user_id}, {"_id": 0}) or {}
        network = recipient.get("payout_network")
        phone = recipient.get("payout_phone")
        if network not in NETWORKS_CI or not phone:
            await db.order_settlements.update_one({"order_id": order["id"]}, {"$set": {
                "settlement_status": "blocked_missing_payout_details",
                "missing_recipient_role": role,
                "delivered_at": order.get("delivered_at"),
            }})
            return {**settlement, "settlement_status": "blocked_missing_payout_details"}
        phone_digits = re.sub(r"\D", "", str(phone))
        local_phone = phone_digits[3:] if phone_digits.startswith("225") else phone_digits
        if len(local_phone) != 10:
            await db.order_settlements.update_one({"order_id": order["id"]}, {"$set": {
                "settlement_status": "blocked_invalid_payout_phone",
                "missing_recipient_role": role,
                "delivered_at": order.get("delivered_at"),
            }})
            return {**settlement, "settlement_status": "blocked_invalid_payout_phone"}
        recipients.append((role, user_id, int(amount), network, local_phone))

    # Persist deterministic idempotency keys before calling SasPay. A retry after
    # timeout uses the same key and cannot create a second transfer.
    stored = settlement.get("payouts") or {}
    payout_records = dict(stored)
    for role, user_id, amount, network, phone in recipients:
        existing = payout_records.get(role) or {}
        if existing.get("provider_payout_id") and existing.get("status") in {"submitted", "pending", "complete"}:
            continue
        idem = existing.get("idempotency_key") if existing.get("status") != "failed" else None
        idem = idem or str(uuid.uuid5(uuid.NAMESPACE_URL, f"cloleo:{order['id']}:{role}:{uuid.uuid4()}"))
        await db.order_settlements.update_one({"order_id": order["id"]}, {"$set": {
            f"payouts.{role}": {"idempotency_key": idem, "amount_fcfa": amount,
                                "recipient_user_id": user_id, "status": "initializing"},
            "settlement_status": "payouts_initializing",
        }})
        try:
            response = await create_payout({
                "amount": f"{amount:.2f}", "currency": "XOF", "country": "CI",
                "customer": {"phone": f"+225{phone}"}, "method": network,
                "recipient": {"msisdn": phone},
                "fee_charge_mode": "ADD_ON",
                "description": f"Cloléo commande {order.get('order_number', order['id'])} - {role}",
            }, idem)
        except SasPayError:
            # Leave the idempotency key in place. A later retry reuses it.
            await db.order_settlements.update_one({"order_id": order["id"]}, {"$set": {
                f"payouts.{role}.status": "retry_pending", "settlement_status": "payouts_retry_pending"
            }})
            raise
        await db.order_settlements.update_one({"order_id": order["id"]}, {"$set": {
            f"payouts.{role}.provider_payout_id": response["id"],
            f"payouts.{role}.status": "submitted",
            f"payouts.{role}.submitted_at": order.get("delivered_at"),
            "settlement_status": "payouts_submitted",
            "delivered_at": order.get("delivered_at"),
        }})
    return await db.order_settlements.find_one({"order_id": order["id"]}, {"_id": 0})
