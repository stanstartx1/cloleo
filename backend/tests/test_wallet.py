import os
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

os.environ.setdefault("MONGO_URL", "mongodb://localhost:27017")

from core import wallet


class Accounts:
    def __init__(self):
        self.rows = {}

    async def update_one(self, query, update, upsert=False):
        uid = query["_id"]
        if upsert:
            self.rows.setdefault(uid, {"balance_fcfa": 0, "applied_operations": set()})
            return SimpleNamespace(modified_count=0)
        row = self.rows.get(uid)
        marker = query["applied_operations"]["$ne"]
        minimum = query["balance_fcfa"]["$gte"]
        if not row or marker in row["applied_operations"] or row["balance_fcfa"] < minimum:
            return SimpleNamespace(modified_count=0)
        row["balance_fcfa"] += update["$inc"]["balance_fcfa"]
        row["applied_operations"].add(update["$addToSet"]["applied_operations"])
        return SimpleNamespace(modified_count=1)

    async def find_one(self, query, projection=None):
        row = self.rows.get(query["_id"])
        return row if row and query["applied_operations"] in row["applied_operations"] else None


class WalletTests(unittest.IsolatedAsyncioTestCase):
    async def test_entries_are_applied_once_and_cannot_overdraw(self):
        accounts = Accounts()
        with patch.object(wallet, "db", SimpleNamespace(wallet_accounts=accounts)):
            self.assertTrue(await wallet.apply_entry("a", "deposit:1", 1000))
            self.assertTrue(await wallet.apply_entry("a", "deposit:1", 1000))
            self.assertFalse(await wallet.apply_entry("a", "debit:2", -1100))
            self.assertTrue(await wallet.apply_entry("a", "debit:3", -700))
            self.assertTrue(await wallet.apply_entry("a", "debit:3", -700))
            self.assertEqual(accounts.rows["a"]["balance_fcfa"], 300)

    async def test_payment_requires_matching_amount_and_currency(self):
        operation = {"amount_fcfa": 5000}
        self.assertTrue(wallet.matching_payment(operation, {"amount": "5000.00", "currency": "XOF"}))
        for data in ({"amount": "4999", "currency": "XOF"},
                     {"amount": "5000", "currency": "USD"},
                     {"currency": "XOF"}):
            self.assertFalse(wallet.matching_payment(operation, data))

    async def test_successful_checkout_credits_once_on_repeated_reconciliation(self):
        operation = {"_id": "one", "user_id": "a", "amount_fcfa": 500,
                     "status": "pending", "provider_session_id": "provider"}
        accounts = Accounts()
        operations = SimpleNamespace(update_one=AsyncMock())
        provider = {"status": "PAID", "transaction_status": "SUCCESS",
                    "amount": "500.00", "currency": "XOF", "transaction_id": "tx"}
        with patch.object(wallet, "db", SimpleNamespace(wallet_accounts=accounts, wallet_operations=operations)), \
             patch.object(wallet, "get_checkout_status", AsyncMock(return_value=provider)):
            self.assertEqual(await wallet.reconcile_deposit(operation), "completed")
            self.assertEqual(await wallet.reconcile_deposit(operation), "completed")
            self.assertEqual(accounts.rows["a"]["balance_fcfa"], 500)

    async def test_unconfirmed_payment_does_not_credit(self):
        operation = {"_id": "one", "user_id": "a", "amount_fcfa": 500,
                     "status": "pending", "provider_session_id": "provider"}
        with patch.object(wallet, "get_checkout_status", AsyncMock(return_value={
            "status": "PAID", "transaction_status": "SUCCESS", "amount": "400", "currency": "XOF"
        })), patch.object(wallet, "complete_deposit", AsyncMock()) as complete:
            self.assertEqual(await wallet.reconcile_deposit(operation), "pending")
            complete.assert_not_awaited()

    async def test_transfer_does_not_credit_when_debit_fails(self):
        operation = {"_id": "t", "user_id": "a", "recipient_id": "b", "amount_fcfa": 500}
        operations = SimpleNamespace(find_one_and_update=AsyncMock(return_value=operation), update_one=AsyncMock())
        with patch.object(wallet, "db", SimpleNamespace(wallet_operations=operations)), \
             patch.object(wallet, "apply_entry", AsyncMock(return_value=False)) as entry:
            await wallet.finish_transfer("t")
            entry.assert_awaited_once_with("a", "debit:t", -500)


if __name__ == "__main__":
    unittest.main()
