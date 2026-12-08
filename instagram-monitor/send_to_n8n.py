import os
from typing import Any, Dict, List
import httpx
from dotenv import load_dotenv
from database import get_reels, log_integration_event

load_dotenv()

DEFAULT_N8N_WEBHOOK_URL = (
    "https://ankitydv.app.n8n.cloud/webhook-test/instagram-reel-inbox"
)


def get_n8n_config() -> Dict[str, Any]:
    webhook_url = os.getenv("N8N_WEBHOOK_URL", DEFAULT_N8N_WEBHOOK_URL).strip()
    api_key = os.getenv("N8N_API_KEY", "").strip()
    return {
        "webhook_url": webhook_url,
        "has_api_key": bool(api_key),
        "auth_header": "x-api-key",
        "webhook_path": "instagram-reel-inbox",
        "mode": "test" if "/webhook-test/" in webhook_url else "production",
    }


def _build_reel_payload(reel: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "username": reel.get("username"),
        "shortcode": reel.get("shortcode"),
        "reel_url": reel.get("reel_url"),
        "caption": reel.get("caption"),
        "published_at": reel.get("published_at"),
        "likes": reel.get("likes"),
        "comments": reel.get("comments"),
        "views": reel.get("views"),
        "video_url": reel.get("video_url"),
        "thumbnail_url": reel.get("thumbnail_url"),
        "first_seen_at": reel.get("first_seen_at"),
        "last_checked_at": reel.get("last_checked_at"),
    }


def send_reel_to_n8n(reel: Dict[str, Any]) -> Dict[str, Any]:
    webhook_url = os.getenv("N8N_WEBHOOK_URL", DEFAULT_N8N_WEBHOOK_URL).strip()
    api_key = os.getenv("N8N_API_KEY", "").strip()

    if not webhook_url:
        msg = "N8N_WEBHOOK_URL is not configured on the backend."
        log_integration_event(
            integration="n8n",
            shortcode=reel.get("shortcode"),
            username=reel.get("username"),
            status="error",
            message=msg,
        )
        return {
            "shortcode": reel.get("shortcode"),
            "status": "error",
            "http_status": None,
            "message": msg,
        }

    if not api_key:
        msg = "N8N_API_KEY environment variable is not configured on the backend."
        log_integration_event(
            integration="n8n",
            shortcode=reel.get("shortcode"),
            username=reel.get("username"),
            status="error",
            message=msg,
        )
        return {
            "shortcode": reel.get("shortcode"),
            "status": "error",
            "http_status": None,
            "message": msg,
        }

    payload = _build_reel_payload(reel)
    headers = {
        "x-api-key": api_key,
        "Content-Type": "application/json",
    }

    try:
        response = httpx.post(
            webhook_url,
            json=payload,
            headers=headers,
            timeout=30,
        )
        ok = 200 <= response.status_code < 300
        status_label = "success" if ok else "error"
        detail = response.text[:300] if response.text else f"HTTP {response.status_code}"

        log_integration_event(
            integration="n8n",
            shortcode=reel.get("shortcode"),
            username=reel.get("username"),
            status=status_label,
            http_status=response.status_code,
            message=detail,
        )

        return {
            "shortcode": reel.get("shortcode"),
            "status": status_label,
            "http_status": response.status_code,
            "message": detail,
        }
    except Exception as error:
        err_text = str(error)
        log_integration_event(
            integration="n8n",
            shortcode=reel.get("shortcode"),
            username=reel.get("username"),
            status="error",
            message=err_text,
        )
        return {
            "shortcode": reel.get("shortcode"),
            "status": "error",
            "http_status": None,
            "message": err_text,
        }


def send_reels_to_n8n(reels: List[Dict[str, Any]]) -> Dict[str, Any]:
    results = [send_reel_to_n8n(reel) for reel in reels]
    sent_count = sum(1 for r in results if r["status"] == "success")
    failed_count = len(results) - sent_count
    return {
        "total": len(results),
        "sent": sent_count,
        "failed": failed_count,
        "results": results,
    }


def send_latest_reel():
    reels = get_reels()

    if not reels:
        print("No Reel data found.")
        return

    latest = max(
        reels,
        key=lambda reel: reel.get("published_at") or "",
    )
    result = send_reel_to_n8n(latest)
    print("n8n response:", result["http_status"])
    print(result["message"])


if __name__ == "__main__":
    send_latest_reel()
