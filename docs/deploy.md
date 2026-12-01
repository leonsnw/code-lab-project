# Implantação do Code Lab

Este guia sobe o Code Lab em um servidor Linux com Docker: API, frontend, juiz e PostgreSQL.

## Requisitos do host

- **Sistema:** Linux x86-64 com Docker 24+ e Compose v2.
- **User namespaces sem privilégio habilitados:** o juiz usa `bwrap`/`unshare`.
  - Em Ubuntu 24.04: `sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0`. Para persistir, grave a linha em `/etc/sysctl.d/99-codelab.conf`.
  - Em Debian: `kernel.unprivileged_userns_clone=1`.
- **Máquina:** 2 vCPUs e 2 GB de RAM atendem uma turma. Cada avaliação simultânea usa até 256 MB; ajuste `JUDGE_CONCURRENCY`.

## Primeira instalação

1. Crie `.env.production` na raiz (não versione este arquivo):

   ```env
   POSTGRES_PASSWORD=troque-por-uma-senha-longa
   JWT_SECRET=troque-por-64-caracteres-aleatorios
   WEB_ORIGIN=https://codelab.suainstituicao.edu.br
   APP_URL=https://codelab.suainstituicao.edu.br
   MAIL_WEBHOOK_URL=https://seu-relay-de-email/enviar
   MAIL_WEBHOOK_TOKEN=token-do-relay
   METRICS_TOKEN=token-para-o-prometheus
   JUDGE_CONCURRENCY=2
   ```

   Para gerar segredos: `openssl rand -base64 48`.

2. Suba os serviços. As migrations são aplicadas automaticamente quando a API inicia:

   ```bash
   docker compose -f compose.prod.yaml --env-file .env.production up -d --build
   ```

3. Carregue o catálogo (trilhas, lições e desafios) e as contas de demonstração:

   ```bash
   docker compose -f compose.prod.yaml --env-file .env.production run --rm api npm run db:seed
   ```

   O seed cria o administrador de demonstração (`admin@codelab.local`) com a senha pública `admin123`. Para não criá-lo assim, defina `SEED_ADMIN_PASSWORD` (e `SEED_STUDENT_PASSWORD`, para a conta de estudante) no `.env.production` antes de rodar o seed.

   Depois, **troque a senha do administrador de demonstração** em Perfil › Conta, ou crie outro administrador e remova esse.

4. Coloque um proxy reverso com HTTPS na frente da porta `127.0.0.1:3333` (Caddy, nginx, Traefik). Com Caddy, por exemplo:

   ```txt
   codelab.suainstituicao.edu.br {
     reverse_proxy 127.0.0.1:3333
   }
   ```

   O cookie de sessão usa `Secure` em produção: sem HTTPS, o login não se mantém.

   O `compose.prod.yaml` define `TRUST_PROXY=1`: a API passa a usar o IP que o proxy repassa em `X-Forwarded-For`, e cada pessoa tem o seu limite de tentativas. Se a API ficar exposta sem proxy, defina `TRUST_PROXY=0`, para ninguém forjar o IP pelo cabeçalho.

## Atualização (CD pelo GitHub Actions)

O deploy é feito **pelo pipeline**: quando um merge chega à `main` e os três jobs do CI passam (testes, integração com PostgreSQL e imagem), o job `deploy` entra na VM e atualiza a aplicação. Também dá para disparar à mão na aba Actions (*Run workflow*).

Como funciona:

- O job usa uma **chave SSH dedicada** (segredo `DEPLOY_SSH_KEY`), que na VM só consegue executar `~/deploy.sh` (`command=` no `authorized_keys`, sem terminal e sem encaminhamento de portas). Não é acesso livre por SSH.
- `~/deploy.sh` (cópia de `scripts/deploy-producao.sh`) faz `git pull --ff-only`, `docker compose up -d --build` e espera a API ficar saudável. Se não ficar em 60 s, o job falha e mostra o log da API.
- O job ainda confere `GET /health` pela internet. O histórico de deploys fica em *Deployments > producao* no GitHub.
- Variáveis do repositório: `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_URL`, `DEPLOY_KNOWN_HOSTS` (impressão digital da VM, para não aceitar um servidor falso).

**Voltar para a versão anterior:** reverta o merge problemático (`git revert -m 1 <commit>`) e abra o pull request. Passando no CI, o pipeline publica a versão anterior. Em emergência, na VM: `git checkout <commit bom>` e `docker compose -f compose.prod.yaml --env-file .env.production up -d --build`.

Primeira instalação da chave do pipeline (uma vez): gere `ssh-keygen -t ed25519`, cadastre a chave pública em `~/.ssh/authorized_keys` da VM com o prefixo `command="/home/codelab/deploy.sh",no-pty,no-port-forwarding,no-agent-forwarding,no-X11-forwarding` e a privada como segredo `DEPLOY_SSH_KEY`.

Atualização manual (se o pipeline estiver indisponível):

```bash
git pull
docker compose -f compose.prod.yaml --env-file .env.production up -d --build
docker compose -f compose.prod.yaml --env-file .env.production run --rm api npm run db:seed   # se o catálogo mudou
```

O seed atualiza desafios e trilhas sem apagar usuários, submissões ou pontos, e **não mexe em contas que já existem**: rodá-lo de novo não volta a senha nem o nome do administrador. As senhas iniciais só valem na primeira criação.

## E-mail

Recuperação de senha e verificação de e-mail enviam um `POST` JSON para `MAIL_WEBHOOK_URL`:

```json
{ "to": "estudante@exemplo.com", "subject": "Redefinir sua senha do CodeLab", "text": "…" }
```

O header `Authorization: Bearer $MAIL_WEBHOOK_TOKEN` vai junto quando definido. Qualquer serviço que aceite esse formato funciona: um worker próprio, uma função serverless ou um relay para SMTP, Resend ou Postmark. Sem `MAIL_WEBHOOK_URL`, os e-mails aparecem no log da API, o que serve para testes locais.

## Observabilidade

- **Logs:** uma linha JSON por requisição em stdout, com `requestId` (também no header `X-Request-Id`), rota, status, duração e usuário. Para ver: `docker compose -f compose.prod.yaml logs -f api`.
- **Saúde:** `GET /health` para o balanceador. `GET /health?detalhes` informa também as linguagens disponíveis no juiz (`degraded` quando falta alguma).
- **Métricas:** `GET /metrics`, no formato Prometheus, com `Authorization: Bearer $METRICS_TOKEN`:
  - requisições e latência por rota;
  - submissões por linguagem e veredito;
  - tempo de avaliação;
  - fila do juiz (`codelab_judge_running`, `codelab_judge_waiting`).

  Exemplo de alerta: `codelab_judge_waiting > 10` por 5 minutos indica que é hora de aumentar `JUDGE_CONCURRENCY` ou a máquina.

### Prometheus e Grafana

O `compose.monitoring.yaml` sobe o **Prometheus** (coleta `/metrics` a cada 15 s, retenção de 7 dias) e o **Grafana** com o painel provisionado "CodeLab: API e juiz": requisições por segundo, latência média e p95, fila do juiz, submissões por veredito e tempo de avaliação por linguagem. Ele usa a rede da stack de produção, então a stack principal precisa estar no ar.

```bash
# uma vez: token do Prometheus e senha do Grafana
grep '^METRICS_TOKEN=' .env.production | cut -d= -f2- | tr -d '\n' > monitoring/metrics_token && chmod 644 monitoring/metrics_token
echo "GRAFANA_ADMIN_PASSWORD=$(openssl rand -base64 18 | tr -d '/+=')" >> .env.production

docker compose -f compose.monitoring.yaml --env-file .env.production up -d
```

Nada fica público: Prometheus (`127.0.0.1:9090`) e Grafana (`127.0.0.1:3000`) só escutam no próprio servidor. Acesse por túnel SSH e abra `http://localhost:3000` (usuário `admin`):

```bash
ssh -L 3000:127.0.0.1:3000 codelab@<VM>
```

## Backup

```bash
# backup diário
docker compose -f compose.prod.yaml exec -T postgres pg_dump -U codelab -Fc codelab > backup-$(date +%F).dump
# restauração
docker compose -f compose.prod.yaml exec -T postgres pg_restore -U codelab -d codelab --clean < backup-AAAA-MM-DD.dump
```

Guarde os backups fora do servidor. Eles contêm dados pessoais (nome, e-mail, código enviado): trate-os conforme a política de privacidade.

## Segurança do contêiner

O contêiner da API roda:

- como usuário `node`, sem capabilities (`cap_drop: ALL`) e com `no-new-privileges`;
- com sistema de arquivos só leitura, `/tmp` em memória, `pids_limit` e limite de memória.

Três ajustes são necessários para o juiz funcionar dentro do contêiner, e o `compose.prod.yaml` já traz todos:

- `seccomp=unconfined`: o perfil padrão do Docker bloqueia a criação de user namespaces. O código dos estudantes continua sob o filtro seccomp do próprio juiz.
- `systempaths=unconfined`: o bwrap monta um `/proc` novo para cada sandbox, e o Docker mascara `/proc` por padrão (erro "Can't mount proc on /newroot/proc").
- `/tmp` com `exec`: o binário compilado das soluções em C roda a partir de lá.

Detalhes e riscos residuais em [seguranca-avaliacao.md](seguranca-avaliacao.md).
