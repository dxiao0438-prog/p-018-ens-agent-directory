#!/usr/bin/env python3
"""Deploy the P-018 Worker to Cloudflare via `cloudflare execute`.

Reads worker/worker.js, uploads it as a multipart PUT to
/accounts/{ACCOUNT_ID}/workers/scripts/p-018-ens-agent-directory
(main_module worker.js), using the account's *.workers.dev subdomain.
Creates only this one Worker; touches nothing else.
Prints the API result JSON.

Usage: python3 scripts/deploy-worker.py
Requires: `cloudflare` CLI connected with Workers write permission.
"""
import json
import subprocess
import sys
from pathlib import Path

ACCOUNT_ID = "8025271e6f15c706242f2063f2c595b1"
SCRIPT_NAME = "p-018-ens-agent-directory"

repo = Path(__file__).resolve().parent.parent
worker_js = (repo / "worker" / "worker.js").read_text(encoding="utf-8")

code = (
    "async () => {"
    f" const code = {json.dumps(worker_js)};"
    " const metadata = { main_module: \"worker.js\" };"
    " const form = new FormData();"
    " form.append(\"metadata\", new Blob([JSON.stringify(metadata)], { type: \"application/json\" }));"
    " form.append(\"worker.js\", new Blob([code], { type: \"application/javascript+module\" }), \"worker.js\");"
    " return cloudflare.request({ method: \"PUT\","
    f" path: \"/accounts/{ACCOUNT_ID}/workers/scripts/{SCRIPT_NAME}\", body: form }});"
    "}"
)

args = {"account_id": ACCOUNT_ID, "code": code}
proc = subprocess.run(
    ["/opt/hatch/bin/cloudflare", "execute", "--arguments-json", json.dumps(args)],
    capture_output=True, text=True, timeout=120,
)
sys.stdout.write(proc.stdout)
sys.stderr.write(proc.stderr)
sys.exit(proc.returncode)
