"""Minimal server-side client for SasPay hosted checkout."""

import os
from urllib.parse import quote, urlparse
import uuid

import httpx


API_ROOTS = {
    "sandbox": "https://sandbox-api.saspay.me/api/v1",
    "live": "https://api.saspay.me/api/v1",
}


class SasPayError(Exception):
    pass


def _configuration():
    environment = os.getenv("SASPAY_ENVIRONMENT", "sandbox").strip().lower()
    api_key = os.getenv("SASPAY_API_KEY", "").strip()
    if environment not in API_ROOTS:
        raise SasPayError("Configuration SasPay invalide")
    if not api_key:
        raise SasPayError("La clé API SasPay n'est pas configurée sur le serveur")
    expected_prefix = "sk_live_" if environment == "live" else "sk_test_"
    if not api_key.startswith(expected_prefix):
        raise SasPayError("La clé SasPay ne correspond pas à l'environnement configuré")
    return API_ROOTS[environment], api_key


async def _request(method: str, path: str, **kwargs):
    api_root, api_key = _configuration()
    extra_headers = kwargs.pop("headers", {})
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.request(
                method,
                f"{api_root}{path}",
                headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json", **extra_headers},
                **kwargs,
            )
    except httpx.HTTPError as exc:
        raise SasPayError("SasPay est temporairement injoignable") from exc

    try:
        data = response.json()
    except ValueError:
        data = {}
    if not response.is_success:
        # Do not log or return provider payloads that could contain sensitive data.
        raise SasPayError(f"SasPay a refusé la demande (HTTP {response.status_code})")
    return data


async def create_checkout_session(payload: dict) -> dict:
    response = await _request("POST", "/checkout-sessions/", json=payload)
    session = response.get("data", response) if isinstance(response, dict) else {}
    checkout_url = session.get("checkout_url")
    parsed_url = urlparse(checkout_url or "")
    if not session.get("id") or parsed_url.scheme != "https" or not (
        parsed_url.hostname == "saspay.me" or (parsed_url.hostname or "").endswith(".saspay.me")
    ):
        raise SasPayError("SasPay n'a pas renvoyé de lien de paiement valide")
    return session


async def get_checkout_status(provider_session_id: str) -> dict:
    response = await _request(
        "GET",
        f"/checkout-sessions/{quote(provider_session_id, safe='')}/status/",
    )
    return response.get("data", response) if isinstance(response, dict) else {}


async def create_payout(payload: dict, idempotency_key: str) -> dict:
    """Create one idempotent mobile-money payout from the merchant wallet."""
    response = await _request(
        "POST",
        "/payouts/initialize/",
        json=payload,
        headers={"Idempotency-Key": idempotency_key or str(uuid.uuid4())},
    )
    payout = response.get("data", response) if isinstance(response, dict) else {}
    if not payout.get("id"):
        raise SasPayError("SasPay n'a pas confirmé la création du décaissement")
    return payout


async def get_payout_status(payout_id: str) -> dict:
    response = await _request("GET", f"/payouts/{quote(payout_id, safe='')}/verify/")
    return response.get("data", response) if isinstance(response, dict) else {}


async def get_my_rates() -> dict:
    response = await _request("GET", "/pricing/my-rates/")
    return response.get("data", response) if isinstance(response, dict) else {}
