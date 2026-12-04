#!/usr/bin/env python3
"""Build worker.js from worker.template.js + web/index.html.

Embeds the frontend HTML as a JSON string (no template-literal escaping
issues: the HTML contains ${...} and backticks). Run from the repo root:

    python3 worker/build-worker.py
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
template = (ROOT / "worker" / "worker.template.js").read_text(encoding="utf-8")
html = (ROOT / "web" / "index.html").read_text(encoding="utf-8")
out = template.replace("__FRONTEND_HTML_JSON__", json.dumps(html, ensure_ascii=False))
assert "__FRONTEND_HTML_JSON__" not in out, "placeholder not replaced"
(ROOT / "worker" / "worker.js").write_text(out, encoding="utf-8")
print(f"wrote worker/worker.js ({len(out)} bytes, html {len(html)} bytes)")
