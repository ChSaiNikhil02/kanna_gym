import json
import time
import urllib.request
from fastapi import APIRouter

router = APIRouter(prefix="/app", tags=["App Updates (OTA)"])

MANIFEST_URL = (
    "https://github.com/ChSaiNikhil02/kanna_gym/releases/download/ota-latest/ota-manifest.json"
)

_cache: dict = {"at": 0.0, "data": None}
CACHE_TTL_SECONDS = 120  # 2 minutes


@router.get("/version")
def get_app_version():
    """
    Proxies ota-manifest.json from GitHub Releases so Capacitor Android WebView
    never hits CORS issues when checking for silent or major OTA updates.
    """
    now = time.time()
    if _cache["data"] is not None and (now - _cache["at"]) < CACHE_TTL_SECONDS:
        return {"success": True, "data": _cache["data"]}

    try:
        req = urllib.request.Request(
            MANIFEST_URL,
            headers={"User-Agent": "KannaGymAPI/1.0", "Accept": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=8) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        _cache["at"] = now
        _cache["data"] = payload
        return {"success": True, "data": payload}
    except Exception:
        return {
            "success": True,
            "data": {
                "version": None,
                "updateType": "none",
                "minNativeVersion": 1,
            },
        }
