# Qualidade de código e análise estática

O projeto tem três camadas de análise estática:

1. **ESLint** (`typescript-eslint`) e **Prettier**: rodam no CI (`npm run lint`, `npm run format:check`).
2. **TypeScript em modo `strict`**: roda no `build` do CI.
3. **SonarQube**: bugs, vulnerabilidades, code smells, duplicação e cobertura, descritos abaixo.

A configuração do Sonar está em `sonar-project.properties` (código da API e do frontend; o catálogo de desafios, que é dado, fica de fora).

## Rodar localmente (SonarQube Community em Docker)

```bash
# 1. servidor (a primeira subida leva 1 a 2 minutos; acesse http://localhost:9000, admin/admin e troque a senha)
docker run -d --name sonarqube -p 127.0.0.1:9000:9000 \
  -e SONAR_SEARCH_JAVAADDITIONALOPTS="-Dnode.store.allow_mmap=false" sonarqube:community

# 2. crie o projeto "codelab" e um token em Minha conta > Segurança

# 3. cobertura em lcov
npm run test:coverage -w apps/api
npm run test:coverage -w apps/web

# 4. análise
SONAR_TOKEN=<token> scripts/sonar-local.sh
```

Resultado em `http://localhost:9000/dashboard?id=codelab`. **Não rode o servidor do Sonar junto com a suíte de testes**: ele usa cerca de 2 GB, e os testes do juiz medem tempo.

## No CI (opcional, desligado por padrão)

O job `sonar` do `.github/workflows/ci.yml` só roda quando o repositório define a **variável** `SONAR_ENABLED=true`. Com o **SonarCloud**:

1. Importe o repositório em sonarcloud.io e copie o identificador da organização.
2. Em *Settings > Secrets and variables > Actions*:
   - segredo `SONAR_TOKEN` (token do SonarCloud);
   - variáveis `SONAR_ENABLED=true`, `SONAR_ORGANIZATION=<organização>` e `SONAR_PROJECT_KEY=<chave do projeto no SonarCloud>`.
   - Em *Administration > Analysis Method* do projeto, desligue "Automatic Analysis" (a análise vem do pipeline).
3. Com um servidor SonarQube próprio e acessível pela internet, defina também o segredo `SONAR_HOST_URL`.

## Leitura dos achados (análise de 30/11/2026)

Quality Gate aprovado, 0% de duplicação, 0 security hotspots, cobertura combinada de 68%.

- **Execução dinâmica de código (S1523)**: uso intencional de `vm.runInNewContext` (verificador personalizado, checagem de sintaxe, ferramentas do administrador), em contexto isolado e com tempo limite.
- **"Senha fixa" (S2068)**: são hashes bcrypt (hash falso para igualar o tempo do login e hash do seed), não senhas.
- **Gerador pseudoaleatório (S2245)**: `Math.random()` só dá *jitter* ao tempo de espera entre tentativas de uma transação.
- **Promessas sem tratamento (S9383)**: o achado real; promessas disparadas sem `await` nem `.catch`.
- **`sort()` sem comparação (S2871)**: textos ordenados pela ordem padrão, que é a desejada.
