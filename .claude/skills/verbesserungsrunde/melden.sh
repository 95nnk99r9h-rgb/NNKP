#!/bin/bash
# Schreibt den Stand der Agenten als status.json in den Branch agenten-status (ohne Arbeitsbaum, ohne Force).
# Das iPhone-Widget liest ihn dort. Aufruf: melden.sh <Pfad zu status.json>
set -euo pipefail
datei=$(realpath "$1"); cd "$(dirname "$0")"
python3 -m json.tool "$datei" >/dev/null
git fetch -q origin agenten-status
blob=$(git hash-object -w "$datei")
baum=$(printf '100644 blob %s\tstatus.json\n' "$blob" | git mktree)
stand=$(git commit-tree "$baum" -p FETCH_HEAD -m "Agentenstatus [skip ci]")
git push -q origin "$stand:refs/heads/agenten-status" 2>&1 | grep -iE 'rejected|error|denied' && exit 1
echo "gemeldet: ${stand:0:7}"
