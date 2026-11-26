# Colocar o ConsorIA no ar

Duas opções. A primeira não tem servidor para cuidar e é a prevista no deck (Supabase US$ 25 + Vercel). A segunda é um servidor próprio, mais barato, em que você cuida das atualizações.

## Opção A — Vercel + Supabase (recomendada)

### 1. Banco de dados (Supabase)

1. Crie uma conta em supabase.com e um projeto novo (região **São Paulo**). Guarde a senha do banco.
2. Em **Connect** (botão no topo do projeto), copie duas strings de conexão:
   - **Transaction pooler** (porta 6543) → será o `DATABASE_URL`
   - **Session pooler** (porta 5432) → será o `DIRECT_URL` (usado só para as migrações)
3. Troque `[YOUR-PASSWORD]` pela senha do banco nas duas.

O app só usa o Postgres do Supabase; login, arquivos e regras ficam no próprio app.

### 2. Repositório no GitHub

Suba este código para um repositório **privado** no GitHub. A cada `git push` na `main` o CI testa tudo.

### 3. Projeto na Vercel

1. Em vercel.com, **Add New → Project** e importe o repositório. O framework (Next.js) é detectado sozinho.
2. Em **Environment Variables**, cadastre para o ambiente **Production**:

| Variável | Valor |
|---|---|
| `DATABASE_URL` | string do Transaction pooler |
| `DIRECT_URL` | string do Session pooler |
| `APP_URL` | o endereço final, ex.: `https://consoria.vercel.app` (sem barra no fim) |
| `AUTH_SECRET` | texto aleatório longo (`openssl rand -base64 32`) |
| `CRON_SECRET` | outro texto aleatório (`openssl rand -hex 24`) |
| `ENCRYPTION_KEY` | outro texto aleatório (`openssl rand -base64 32`). Não troque depois: os tokens das redes ficam ilegíveis |
| `DEMO_MODE` | `true` para apresentar, `false` para operar de verdade |

3. Clique em **Deploy**. O build roda `npm run db:migrate && npm run build`: as tabelas são criadas sozinhas.
4. Abra o endereço, crie a conta do administrador e, se quiser, carregue os dados de demonstração no Painel administrativo.

As demais chaves (IA, HeyGen, redes, Stripe) podem ser cadastradas depois; cada integração liga sozinha no próximo deploy. Veja [INTEGRACOES.md](INTEGRACOES.md).

> As variáveis do Supabase devem ficar só em **Production**. Assim as pré-visualizações de pull request não mexem no banco real (elas pulam as migrações).

### 4. Agendador

O agendador precisa rodar a cada poucos minutos. Há dois gatilhos já configurados:

- **GitHub Actions** (`.github/workflows/agendador.yml`), a cada 5 minutos, em qualquer plano da Vercel. No GitHub, vá em **Settings → Secrets and variables → Actions** e crie os secrets `APP_URL` e `CRON_SECRET` com os mesmos valores da Vercel.
- **Vercel Cron** (`vercel.json`), uma vez por dia, como rede de segurança (o plano Hobby só permite cron diário). No plano **Pro**, troque o `schedule` para `*/5 * * * *` e, se quiser, desligue o workflow do GitHub.

Para conferir: **Painel administrativo → Automação** mostra a última execução.

### 5. Domínio próprio (opcional)

Na Vercel, **Settings → Domains**, adicione `app.seudominio.com.br` e siga as instruções de DNS. Depois atualize `APP_URL` e os endereços de retorno (redirect) cadastrados na Meta, TikTok e Google.

## Opção B — Servidor próprio com Docker

Um VPS com 2 GB de RAM (DigitalOcean, Hetzner, Contabo, Magalu Cloud) dá conta dos primeiros 100 consultores.

1. Instale Docker no servidor e copie o repositório para ele.
2. Crie o `.env` a partir do `.env.example` e preencha `APP_URL=https://app.seudominio.com.br`, `AUTH_SECRET`, `CRON_SECRET`, `ENCRYPTION_KEY` e `POSTGRES_PASSWORD`.
3. Aponte o DNS do domínio para o IP do servidor.
4. Suba tudo com HTTPS automático:

```bash
DOMAIN=app.seudominio.com.br docker compose --profile https up -d --build
```

O compose sobe o Postgres, o app (que aplica as migrações ao iniciar), o agendador (a cada minuto), o backup diário do banco em `./backups` (últimos 14 dias) e o Caddy com certificado HTTPS.

Para atualizar depois de um `git pull`:

```bash
docker compose --profile https up -d --build
```

Copie a pasta `backups/` para fora do servidor de vez em quando (ou ative os snapshots do provedor).

## Monitoramento

- `GET /api/health` responde `{"ok":true}` quando o app e o banco estão de pé. Cadastre esse endereço num monitor gratuito (UptimeRobot, Better Stack) para receber alerta por e-mail ou WhatsApp.
- O **Painel administrativo** mostra a última execução do agendador e quantas publicações falharam.
- Falhas de publicação aparecem para o consultor em **Redes sociais** e no **Calendário**, com o motivo.
