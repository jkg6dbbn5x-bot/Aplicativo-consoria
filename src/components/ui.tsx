import { env } from "@/lib/env";

// Peças visuais simples do protótipo (renderizadas no servidor).

export function Topbar({ title, subtitle, right }: { title: string; subtitle?: string; right?: React.ReactNode }) {
  return (
    <div className="topbar">
      <div>
        <h1>{title}</h1>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      <div className="r">
        {right}
        {env.demoMode ? <span className="demo-flag">Modo demonstração</span> : null}
      </div>
    </div>
  );
}

export function Stat({ label, value, delta, small }: { label: string; value: React.ReactNode; delta?: string; small?: boolean }) {
  return (
    <div className="card stat">
      <span className="lbl">{label}</span>
      <span className="val" style={small ? { fontSize: 26 } : undefined}>
        {value}
      </span>
      {delta ? <span className="dl" style={delta.startsWith("-") ? { color: "var(--bad)" } : undefined}>{delta}</span> : null}
    </div>
  );
}

export function BarRow({ label, value, max, display, cols = "120px 1fr 60px" }: { label: string; value: number; max: number; display: string; cols?: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className="bar-row" style={{ gridTemplateColumns: cols }}>
      <span>{label}</span>
      <div className="bar-track">
        <div className="bar-fill" style={{ width: `${pct}%` }} />
      </div>
      <span>{display}</span>
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="empty">{children}</div>;
}

export const pad2 = (n: number) => String(n).padStart(2, "0");

export function delta(cur: number, prev: number, suffix = "vs. mês anterior"): string {
  if (!prev) return cur ? `+${cur} ${suffix}` : "";
  const d = cur - prev;
  return `${d >= 0 ? "+" : ""}${d} ${suffix}`;
}

export function pctDelta(cur: number, prev: number): string {
  if (!prev) return "";
  const p = Math.round(((cur - prev) / prev) * 100);
  return `${p >= 0 ? "+" : ""}${p}% vs. período anterior`;
}
