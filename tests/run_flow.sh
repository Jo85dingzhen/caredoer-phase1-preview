#!/usr/bin/env bash
# Isolated local integration check. Requires Docker, Node/npm, Python Playwright and Chromium.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"
docker info >/dev/null
python3 -c 'import playwright.sync_api'
if docker ps -a --format '{{.Names}}' | grep -q '_caredodo-e2e$'; then
  echo 'A caredodo-e2e project already exists. Use a clean test environment.' >&2
  exit 1
fi
work=$(mktemp -d)
cd "$work"
cli() { npx --yes supabase@2.75.0 "$@"; }
cli init --yes >/dev/null
python3 - <<'PY'
from pathlib import Path
import re
p = Path("supabase/config.toml")
s = re.sub(r'^project_id = .*$', 'project_id = "caredodo-e2e"', p.read_text(), count=1, flags=re.M)
s = s.replace("enable_confirmations = false", "enable_confirmations = true", 1)
s = s.replace("127.0.0.1:3000", "127.0.0.1:8789").replace("5432", "5632")
p.write_text(s)
PY
mkdir -p supabase/migrations
cp "$root"/supabase/migrations/*.sql supabase/migrations/
cp "$root/supabase/seed.sql" supabase/
cleanup() {
  cli stop --no-backup >/dev/null
  cd "$root"
  rm -rf "$work"
}
trap cleanup EXIT
cli start -x realtime,storage-api,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor >/dev/null
docker exec -i supabase_db_caredodo-e2e psql -U postgres -v ON_ERROR_STOP=1 < "$root/tests/intake_access.sql"
LOCAL_ANON_KEY=$(cli status -o env | sed -n 's/^ANON_KEY="\(.*\)"$/\1/p')
test -n "$LOCAL_ANON_KEY"
export LOCAL_ANON_KEY
python3 "$root/tests/flow_e2e.py"
