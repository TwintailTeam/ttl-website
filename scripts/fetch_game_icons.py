#!/usr/bin/env python3
"""Download the game icons shown on the site.

Run by .github/workflows/stats.yml. Reads every data-manifest="..." entry in
index.html, looks up the game's icon in TwintailTeam/game-manifests and saves
it as a 96x96 WebP in assets/images/games/<manifest name>.webp, so visitors
load icons from this site instead of a third-party host. A failed icon keeps
the previous file (or the text badge when there is none).

Requires Python 3.10+ and Pillow.
"""

from __future__ import annotations

import io
import json
import re
import sys
import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
INDEX = ROOT / "index.html"
ICON_DIR = ROOT / "assets" / "images" / "games"
MANIFESTS = "https://raw.githubusercontent.com/TwintailTeam/game-manifests/main/"
MAX_BYTES = 5 * 1024 * 1024
SIZE = 96


def fetch(url: str, limit: int = 2 * 1024 * 1024) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "ttl-website-icons"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = resp.read(limit + 1)
    if len(data) > limit:
        raise ValueError("response too large")
    return data


def icon_url(manifest: str) -> str | None:
    data = json.loads(fetch(MANIFESTS + manifest))
    versions = data.get("game_versions") if isinstance(data, dict) else None
    if not isinstance(versions, list) or not versions:
        return None
    # The icon lives on a per-version entry; prefer the latest_version match.
    latest = data.get("latest_version")
    preferred = next(
        (v for v in versions if isinstance(v, dict) and (v.get("metadata") or {}).get("version") == latest),
        versions[0],
    )
    url = ((preferred or {}).get("assets") or {}).get("game_icon")
    return url if isinstance(url, str) and url.startswith("https://") else None


def main() -> int:
    ICON_DIR.mkdir(parents=True, exist_ok=True)
    names = sorted(set(re.findall(r'data-manifest="([a-z0-9_]+\.json)"', INDEX.read_text(encoding="utf-8"))))
    for name in names:
        out = ICON_DIR / (name.removesuffix(".json") + ".webp")
        try:
            url = icon_url(name)
            if not url:
                raise ValueError("no game_icon in manifest")
            with Image.open(io.BytesIO(fetch(url, MAX_BYTES))) as img:
                img = img.convert("RGBA")
                img.thumbnail((SIZE, SIZE), Image.LANCZOS)
                canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
                canvas.paste(img, ((SIZE - img.width) // 2, (SIZE - img.height) // 2))
                canvas.save(out, "WEBP", quality=86, method=6)
            print(f"ok   {name}")
        except Exception as exc:
            print(f"skip {name}: {exc}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
