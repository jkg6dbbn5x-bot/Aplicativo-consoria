# Integrações: como conseguir cada chave

Todas são opcionais. Sem a chave, a função usa modelo pronto ou simulação (no modo demonstração) e aparece como "Desligada" no Painel administrativo. Ao cadastrar a variável e refazer o deploy, ela liga sozinha.

Endereço de retorno (redirect) usado pelas redes: `APP_URL/api/oauth/<rede>/callback`. Política de privacidade exigida pelas redes: `APP_URL/privacidade`.

## IA de texto — Claude (Anthropic)

1. Crie a conta em console.anthropic.com, adicione créditos e gere uma API key.
2. Cadastre `ANTHROPIC_API_KEY`. Opcional: `AI_MODEL` (padrão `claude-opus-5-5`) e `AI_EFFORT` (`low`, `medium` ou `high`; padrão `medium`).

O custo fica registrado por consultor e aparece no Painel administrativo. Se o modelo recusar um pedido por política, a API tenta automaticamente o modelo reserva recomendado. Se mesmo assim a resposta não passar no filtro de conformidade, o app usa o modelo pronto aprovado.

## Vídeos com avatar — HeyGen

1. Assine um plano com acesso à API em heygen.com e gere a API key em **Settings → API**. A carteira é pré-paga.
2. Cadastre `HEYGEN_API_KEY`. Opcional: `HEYGEN_PRICE_PER_MIN` (para o painel de custos), `HEYGEN_WIDTH` e `HEYGEN_HEIGHT` (padrão 720×1280).
3. Para cada consultor:
   - o consultor registra o consentimento em **Meu perfil → Avatar digital**;
   - ele grava o vídeo de treino e a autorização exigida pela HeyGen;
   - você cria o avatar e a voz clonada na HeyGen;
   - no **Painel administrativo → Editar**, escolhe o avatar e a voz dele (a lista vem da sua conta HeyGen).

Os créditos por plano (Profissional 8, Premium 16 por mês) são controlados pelo app; vídeos que falham não consomem crédito.

## Instagram + Facebook — Meta for Developers

1. Em developers.facebook.com crie um app do tipo **Business** e adicione os produtos **Facebook Login for Business** e **Instagram Graph API**.
2. Em Facebook Login → Settings, cadastre o redirect `APP_URL/api/oauth/meta/callback`.
3. Em Settings → Basic, preencha a política de privacidade (`APP_URL/privacidade`) e copie o App ID e o App Secret.
4. Cadastre `META_APP_ID` e `META_APP_SECRET`.
5. Peça na **App Review** as permissões: `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `instagram_basic`, `instagram_content_publish`, `instagram_manage_insights` e `business_management`. Até a aprovação, só contas com papel no app (administradores e testadores) conseguem conectar.

Cada consultor precisa de uma **conta profissional do Instagram ligada a uma Página do Facebook**. Ao conectar, o app guarda o token da página (que não expira) criptografado.

## TikTok — Content Posting API

1. Em developers.tiktok.com crie um app, adicione **Login Kit** e **Content Posting API** (Direct Post) e cadastre o redirect `APP_URL/api/oauth/tiktok/callback`.
2. Cadastre `TIKTOK_CLIENT_KEY` e `TIKTOK_CLIENT_SECRET`.
3. Antes da auditoria do TikTok, os vídeos só podem sair como privados (`TIKTOK_PRIVACY=SELF_ONLY`). Depois da aprovação, troque para `PUBLIC_TO_EVERYONE`.
4. Para publicar fotos (carrossel) no TikTok, verifique o domínio do `APP_URL` no portal (as imagens são baixadas de lá).

## YouTube Shorts — Google Cloud

1. Em console.cloud.google.com crie um projeto, ative a **YouTube Data API v3** e configure a tela de consentimento OAuth (externa).
2. Crie uma credencial **OAuth client ID** (Web) com o redirect `APP_URL/api/oauth/google/callback`.
3. Cadastre `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`.
4. Projetos não verificados pelo Google publicam vídeos como privados. Peça a verificação e a auditoria da API para publicar como públicos.

## Cobrança — Stripe

1. Em dashboard.stripe.com crie 3 produtos com preço recorrente mensal em BRL: Essencial (R$ 197), Profissional (R$ 397) e Premium (R$ 697). Copie o ID de cada preço (`price_...`).
2. Cadastre `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ESSENCIAL`, `STRIPE_PRICE_PROFISSIONAL` e `STRIPE_PRICE_PREMIUM`.
3. Em Developers → Webhooks, crie um endpoint `APP_URL/api/webhooks/stripe` com os eventos `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated` e `customer.subscription.deleted`. Cadastre o segredo do endpoint em `STRIPE_WEBHOOK_SECRET`.
4. Ative o **Customer portal** (Settings → Billing → Customer portal) permitindo trocar de plano e cancelar.

O consultor assina em **Meu perfil → Assinatura**. O webhook mantém plano, status e o ciclo dos créditos de vídeo sincronizados. Sem Stripe, o administrador define plano e status manualmente no painel.

## E-mail de convite — Resend (opcional)

1. Crie a conta em resend.com, verifique o seu domínio e gere uma API key.
2. Cadastre `RESEND_API_KEY` e `EMAIL_FROM` (ex.: `ConsorIA <nao-responda@seudominio.com.br>`).

Sem Resend, o convite gera um link que você copia e envia pelo WhatsApp.
