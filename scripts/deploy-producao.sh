#!/usr/bin/env bash
# Deploy do CodeLab na VM. Chamado pelo pipeline (GitHub Actions) por uma chave SSH
# restrita a este script (authorized_keys: command="/home/codelab/deploy.sh").
set -euo pipefail
cd "$HOME/code-lab"
echo "== Deploy iniciado: $(date -u +%FT%TZ)"
echo "antes:  $(git rev-parse --short HEAD)"
git pull --ff-only origin main
echo "depois: $(git rev-parse --short HEAD)"
docker compose -f compose.prod.yaml --env-file .env.production up -d --build
for i in $(seq 1 30); do
  if curl -fs http://127.0.0.1:3333/health >/dev/null; then
    echo "== API saudável após ${i}x2s"
    docker compose -f compose.prod.yaml --env-file .env.production ps
    exit 0
  fi
  sleep 2
done
echo "== API não ficou saudável em 60 s" >&2
docker compose -f compose.prod.yaml --env-file .env.production logs --tail 40 api >&2
exit 1
