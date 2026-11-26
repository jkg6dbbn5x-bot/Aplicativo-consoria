import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  boolean,
  jsonb,
  real,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export type Role = "admin" | "consultor";
export type PlanId = "essencial" | "profissional" | "premium";
export type SubStatus = "teste" | "ativo" | "inadimplente" | "cancelado";
export type PublishMode = "auto" | "aprov" | "assist";
export type Tone = "Educativo" | "Consultivo" | "Comercial";
export type Specialty = "Imóveis" | "Veículos" | "Serviços" | "Patrimônio";
export type Format = "carrossel" | "post" | "stories" | "video";
export type Channel = "instagram" | "facebook" | "tiktok" | "youtube";
export type PostStatus = "rascunho" | "agendado" | "publicando" | "publicado" | "falhou" | "manual";
export type PostSource = "plano" | "manual" | "campanha" | "video";
export type ArtStyle = "lilas" | "noite" | "claro";
export type VideoStatus = "gerando" | "pronto" | "falhou";
export type LeadStage = "novo" | "contato" | "reuniao" | "proposta" | "fechado" | "perdido";
export type Strategy = { posts: number; videos: number; tone: Tone };
export type CampaignItem = { format: Format; topic: string; caption: string; day: number };

const ts = (name: string) => timestamp(name, { withTimezone: true });

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash"),
  name: text("name").notNull(),
  role: text("role").$type<Role>().notNull().default("consultor"),
  city: text("city").notNull().default(""),
  uf: text("uf").notNull().default(""),
  whatsapp: text("whatsapp").notNull().default(""),
  specialty: text("specialty").$type<Specialty>().notNull().default("Imóveis"),
  igHandle: text("ig_handle").notNull().default(""),
  slug: text("slug").notNull().unique(),
  plan: text("plan").$type<PlanId>().notNull().default("profissional"),
  subscriptionStatus: text("subscription_status").$type<SubStatus>().notNull().default("teste"),
  stripeCustomerId: text("stripe_customer_id"),
  stripeSubscriptionId: text("stripe_subscription_id"),
  periodStart: ts("period_start"),
  periodEnd: ts("period_end"),
  publishMode: text("publish_mode").$type<PublishMode>().notNull().default("aprov"),
  strategy: jsonb("strategy").$type<Strategy>().notNull().default({ posts: 3, videos: 2, tone: "Consultivo" }),
  heygenAvatarId: text("heygen_avatar_id"),
  heygenVoiceId: text("heygen_voice_id"),
  avatarConsentAt: ts("avatar_consent_at"),
  inviteToken: text("invite_token").unique(),
  inviteExpiresAt: ts("invite_expires_at"),
  active: boolean("active").notNull().default(true),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const videos = pgTable(
  "videos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    topic: text("topic").notNull(),
    durationS: integer("duration_s").notNull().default(45),
    tone: text("tone").$type<Tone>().notNull().default("Consultivo"),
    script: text("script").notNull().default(""),
    status: text("status").$type<VideoStatus>().notNull().default("gerando"),
    provider: text("provider").$type<"heygen" | "demo">().notNull().default("demo"),
    providerId: text("provider_id"),
    videoUrl: text("video_url"),
    thumbnailUrl: text("thumbnail_url"),
    error: text("error"),
    createdAt: ts("created_at").notNull().defaultNow(),
    completedAt: ts("completed_at"),
  },
  (t) => [index("videos_user_created_idx").on(t.userId, t.createdAt), index("videos_status_idx").on(t.status)],
);

export const campaigns = pgTable("campaigns", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  headline: text("headline").notNull().default(""),
  specialty: text("specialty").notNull().default("Todas"),
  items: jsonb("items").$type<CampaignItem[]>().notNull().default([]),
  approved: boolean("approved").notNull().default(false),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  distributedAt: ts("distributed_at"),
  distributedCount: integer("distributed_count").notNull().default(0),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const posts = pgTable(
  "posts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    format: text("format").$type<Format>().notNull(),
    channel: text("channel").$type<Channel>().notNull(),
    scheduledAt: ts("scheduled_at").notNull(),
    status: text("status").$type<PostStatus>().notNull().default("rascunho"),
    caption: text("caption").notNull().default(""),
    slides: jsonb("slides").$type<string[]>().notNull().default([]),
    style: text("style").$type<ArtStyle>().notNull().default("lilas"),
    tone: text("tone").$type<Tone>().notNull().default("Consultivo"),
    source: text("source").$type<PostSource>().notNull().default("manual"),
    videoId: uuid("video_id").references(() => videos.id, { onDelete: "set null" }),
    campaignId: uuid("campaign_id").references(() => campaigns.id, { onDelete: "set null" }),
    externalId: text("external_id"),
    externalUrl: text("external_url"),
    error: text("error"),
    attempts: integer("attempts").notNull().default(0),
    publishedAt: ts("published_at"),
    reach: integer("reach").notNull().default(0),
    likes: integer("likes").notNull().default(0),
    comments: integer("comments").notNull().default(0),
    metricsAt: ts("metrics_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("posts_status_sched_idx").on(t.status, t.scheduledAt),
    index("posts_user_sched_idx").on(t.userId, t.scheduledAt),
  ],
);

export const leads = pgTable(
  "leads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    phone: text("phone").notNull().default(""),
    interest: text("interest").notNull().default(""),
    source: text("source").notNull().default("Instagram"),
    stage: text("stage").$type<LeadStage>().notNull().default("novo"),
    postId: uuid("post_id").references(() => posts.id, { onDelete: "set null" }),
    notes: text("notes").notNull().default(""),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("leads_user_created_idx").on(t.userId, t.createdAt)],
);

export const clicks = pgTable(
  "clicks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    source: text("source").notNull().default("direto"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("clicks_user_created_idx").on(t.userId, t.createdAt)],
);

export const socialAccounts = pgTable(
  "social_accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").$type<Channel>().notNull(),
    externalId: text("external_id").notNull(),
    name: text("name").notNull().default(""),
    accessToken: text("access_token").notNull(),
    refreshToken: text("refresh_token"),
    expiresAt: ts("expires_at"),
    meta: jsonb("meta").$type<Record<string, unknown>>().notNull().default({}),
    status: text("status").$type<"ok" | "erro">().notNull().default("ok"),
    error: text("error"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("social_user_provider_uq").on(t.userId, t.provider)],
);

export const usageEvents = pgTable(
  "usage_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    kind: text("kind").$type<"ia_texto" | "heygen">().notNull(),
    units: real("units").notNull().default(0),
    costUsd: real("cost_usd").notNull().default(0),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("usage_kind_created_idx").on(t.kind, t.createdAt)],
);

export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<unknown>().notNull(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type Post = typeof posts.$inferSelect;
export type Video = typeof videos.$inferSelect;
export type Lead = typeof leads.$inferSelect;
export type Campaign = typeof campaigns.$inferSelect;
export type SocialAccount = typeof socialAccounts.$inferSelect;
