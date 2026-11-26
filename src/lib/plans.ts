import type { PlanId, SubStatus } from "@/lib/db/schema";

export type Plan = {
  id: PlanId;
  name: string;
  priceBRL: number;
  videos: number;
  tag: string;
  features: string[];
  campaigns: boolean;
};

// Planos do deck (preços de posicionamento, a validar com os primeiros consultores).
export const PLANS: Record<PlanId, Plan> = {
  essencial: {
    id: "essencial",
    name: "Essencial",
    priceBRL: 197,
    videos: 0,
    tag: "Entrada",
    campaigns: false,
    features: [
      "Planejamento mensal com IA",
      "Legendas, hashtags e artes",
      "Calendário e publicação integrada",
      "Sem vídeos com avatar",
    ],
  },
  profissional: {
    id: "profissional",
    name: "Profissional",
    priceBRL: 397,
    videos: 8,
    tag: "8 vídeos/mês",
    campaigns: true,
    features: [
      "Tudo do Essencial",
      "Vídeos com o avatar do consultor",
      "Publicação em todos os canais",
      "Biblioteca de campanhas",
    ],
  },
  premium: {
    id: "premium",
    name: "Premium",
    priceBRL: 697,
    videos: 16,
    tag: "16 vídeos/mês",
    campaigns: true,
    features: [
      "Tudo do Profissional",
      "Mais créditos de vídeo",
      "Leads e funil de vendas",
      "Relatórios avançados",
    ],
  },
};

export const PLAN_IDS = Object.keys(PLANS) as PlanId[];

export const SUB_LABEL: Record<SubStatus, string> = {
  teste: "Em teste",
  ativo: "Ativo",
  inadimplente: "Pagamento pendente",
  cancelado: "Cancelado",
};

/** Consultores com assinatura em dia (ou em teste) podem gerar e publicar. */
export const canOperate = (s: SubStatus) => s === "ativo" || s === "teste";

export const brl = (v: number) => "R$ " + Math.round(v).toLocaleString("pt-BR");
export const usd = (v: number) => "US$ " + Math.round(v).toLocaleString("en-US");
