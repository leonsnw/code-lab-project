#!/usr/bin/env bash
# Analisa o projeto num SonarQube local (veja docs/qualidade.md).
# Uso: SONAR_TOKEN=... scripts/sonar-local.sh   (SONAR_HOST_URL padrão: http://127.0.0.1:9000)
# Pré-requisito: cobertura em lcov (npm run test:coverage -w apps/api; npm run test:coverage -w apps/web).
set -euo pipefail
cd "$(dirname "$0")/.."

: "${SONAR_TOKEN:?defina SONAR_TOKEN (token gerado no SonarQube: Minha conta > Segurança)}"
HOST="${SONAR_HOST_URL:-http://127.0.0.1:9000}"

# O lcov sai com caminhos relativos a cada pacote; o Sonar precisa deles a partir da raiz.
sed 's#^SF:#SF:apps/api/#' apps/api/coverage/lcov.info > apps/api/coverage/lcov.sonar.info
sed 's#^SF:#SF:apps/web/#' apps/web/coverage/lcov.info > apps/web/coverage/lcov.sonar.info

docker run --rm --network host \
  -e SONAR_HOST_URL="$HOST" -e SONAR_TOKEN \
  -v "$PWD:/usr/src" \
  sonarsource/sonar-scanner-cli:latest
