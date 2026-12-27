"""Check that the APK ships this exact build, including the native start page."""
import json
import re
from pathlib import Path
import sys
import zipfile

dist = Path(__file__).resolve().parents[1] / "dist"
with zipfile.ZipFile(sys.argv[1]) as apk:
    config = json.loads(apk.read("assets/capacitor.config.json"))
    if config["server"] != {"appStartPath": "/app/index.html"}:
        sys.exit("Expected local-only editor start page")
    for path in ["app/index.html", "sample.jpg"]:
        if not (dist / path).is_file():
            sys.exit(f"Required file missing in web build: {path}")
    entry = apk.read("assets/public/app/index.html").decode()
    if not re.search(r'<script[^>]+src="/assets/[^"]+[.]js"', entry):
        sys.exit("Android needs an editor script built with BASE_PATH=/")
    count = 0
    for path in dist.rglob("*"):
        if path.is_file() and not path.name.startswith("."):
            asset = f"assets/public/{path.relative_to(dist).as_posix()}"
            if apk.read(asset) != path.read_bytes():
                sys.exit(f"Bundled asset mismatch: {asset}")
            count += 1
    print(f"Verified editor entry and {count} local assets")
