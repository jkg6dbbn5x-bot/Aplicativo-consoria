# ConsorIA — Central digital do consultor

Uma agência de marketing com IA para cada consultor de consórcio: planejamento do mês, artes e legendas, vídeos com o rosto e a voz do consultor, publicação automática nas redes, leads e relatórios — com filtro de conformidade em tudo o que é publicado.

Este repositório é a versão funcional do protótipo "ConsorIA — Apresentação e Protótipo", com o mesmo visual e as mesmas telas.

## O que já funciona

| Tela | O que faz |
|---|---|
| **Início** | Resumo do mês, créditos de vídeo, próximas publicações e alcance das últimas 4 semanas |
| **Planejamento IA** | A IA (Claude) monta 30 dias de conteúdo a partir da estratégia; você revisa, remove e aprova |
| **Gerador de criativos** | Carrossel, post e stories com legenda, 3 estilos visuais e prévia; a arte vira JPEG pronto para o Instagram |
| **Estúdio de vídeo** | Roteiro com IA e vídeo com o avatar do consultor (HeyGen), com controle de créditos por plano |
| **Calendário** | Mês inteiro com status (rascunho, agendado, publicado, falhou); aprovar, publicar agora, editar, baixar arte |
| **Redes sociais** | Conexão real com Instagram + Facebook (Meta), TikTok e YouTube Shorts; 3 modos de publicação |
| **Biblioteca de campanhas** | O administrador cria uma campanha central e gera uma versão personalizada para cada consultor |
| **Leads e funil** | Kanban com arrastar e soltar + página pública "Simule seu consórcio" que joga o contato no funil e abre o WhatsApp |
| **Relatórios** | Alcance, interações, cliques no WhatsApp, custo por lead, leads por canal e melhores conteúdos |
| **Painel administrativo** | Consultores, planos, créditos, convites, custos de API, regras de conformidade e status das integrações |
| **Meu perfil** | Dados do consultor, consentimento do avatar, assinatura (Stripe) e senha |

**Automação:** um agendador roda a cada poucos minutos e, sozinho, gera os vídeos com até 36 h de antecedência, publica cada post no horário, tenta de novo quando a rede falha, marca contas que precisam ser reconectadas e busca as métricas do Instagram.

**Conformidade:** legendas, artes, roteiros e campanhas passam pelo filtro que bloqueia promessa de contemplação garantida, prazo de contemplação, crédito imediato, retorno garantido e "sem taxa". O filtro roda no navegador (aviso na hora) e no servidor (bloqueio de fato). A IA recebe as mesmas regras.

## Modo demonstração

Com `DEMO_MODE=true` o app funciona inteiro sem nenhuma chave externa: legendas e roteiros usam os modelos prontos do protótipo, o vídeo mostra a prévia animada, as redes conectam em simulação e a etiqueta **Modo demonstração** aparece em todas as telas. No Painel administrativo, o botão **Carregar dados de demonstração** cria os consultores, leads e campanhas do protótipo (e **Remover** apaga tudo depois).

Cada integração liga sozinha quando a chave dela é cadastrada. Quando for atender consultores de verdade, use `DEMO_MODE=false`.

## Rodar no seu computador

Precisa de Docker instalado.

```bash
cp .env.example .env
```

Preencha no `.env` os valores de `AUTH_SECRET`, `CRON_SECRET` e `ENCRYPTION_KEY` (qualquer texto longo e aleatório; `openssl rand -base64 32` gera um). Depois:

```bash
docker compose up -d --build
```

Abra http://localhost:3000, crie a conta do administrador e pronto. O compose sobe o banco, o app, o agendador (a cada minuto) e o backup diário do banco em `./backups`.

### Sem Docker (para desenvolver)

Precisa de Node 22 e de um Postgres.

```bash
npm install
```

```bash
npm run db:migrate
```

```bash
npm run dev
```

Em outro terminal, o agendador local:

```bash
npm run cron:local
```

## Colocar no ar

O caminho recomendado é **Vercel + Supabase** (o mesmo previsto no deck). O passo a passo completo, incluindo a alternativa em servidor próprio com Docker e HTTPS automático, está em [docs/DEPLOY.md](docs/DEPLOY.md).

Resumo: banco no Supabase → projeto na Vercel ligado a este repositório → variáveis de ambiente → cada `git push` na `main` faz build, aplica as migrações e publica. O agendador roda pela Vercel Cron e pelo GitHub Actions.

Como conseguir cada chave (Claude, HeyGen, Meta, TikTok, Google, Stripe, Resend): [docs/INTEGRACOES.md](docs/INTEGRACOES.md).

## Automação do repositório

| Workflow | Quando roda | O que faz |
|---|---|---|
| `CI` | Cada push e pull request | Tipos, 34 testes unitários, migrações num Postgres limpo, build de produção e teste de ponta a ponta no Chromium |
| `Agendador` | A cada 5 minutos | Chama `/api/cron/tick` do app publicado (precisa dos secrets `APP_URL` e `CRON_SECRET`) |

## Tecnologia

- **Next.js 16** (App Router, Server Actions) + TypeScript
- **Postgres** com Drizzle ORM e migrações versionadas em `drizzle/`
- **Claude** (`claude-opus-5-5`) via SDK oficial, com saída estruturada e fallback automático em recusas
- **HeyGen API** para vídeos com avatar, **Graph API da Meta**, **TikTok Content Posting API**, **YouTube Data API**
- **Stripe** Checkout + Portal + webhook para a cobrança recorrente
- Artes desenhadas no servidor (`next/og` + `sharp`), tokens das redes criptografados (AES-256-GCM)

## Estrutura

```
src/app/app/*          telas do app (uma pasta por item do menu)
src/app/actions/*      ações do servidor (gerar plano, agendar, leads, admin...)
src/app/api/*          agendador, artes, OAuth das redes, Stripe, saúde
src/app/c/[slug]       página pública de captação do consultor
src/lib/ai.ts          prompts e chamadas ao Claude
src/lib/compliance.ts  regras de conformidade
src/lib/jobs.ts        agendador (publicação, vídeos, métricas)
src/lib/social/*       Instagram/Facebook, TikTok e YouTube
src/lib/heygen.ts      vídeos com avatar
src/lib/billing.ts     Stripe
drizzle/               migrações do banco
tests/                 testes unitários (Vitest) e de ponta a ponta (Playwright)
```

## Comandos

| Comando | Para quê |
|---|---|
| `npm run dev` | App em modo desenvolvimento |
| `npm run build` / `npm start` | Build e servidor de produção |
| `npm run db:migrate` | Aplica as migrações (`DATABASE_URL`) |
| `npm run db:generate` | Gera migração depois de mudar `src/lib/db/schema.ts` |
| `npm test` | Testes unitários |
| `npm run test:e2e` | Teste de ponta a ponta (precisa de banco vazio e build feito) |
| `npm run cron:local` | Agendador apontando para `APP_URL` |
