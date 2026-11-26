// Datas sempre no fuso do consultor (America/Sao_Paulo por padrão).
// O servidor roda em UTC, então toda formatação passa o timeZone explicitamente.

const TZ = process.env.APP_TIMEZONE?.trim() || "America/Sao_Paulo";
const WD_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEKDAYS_SHORT = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];
export const MONTHS = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

export type LocalDate = { y: number; m: number; d: number };
export type LocalParts = LocalDate & { h: number; min: number; wd: number };

const partsFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  weekday: "short",
  hourCycle: "h23",
});

export function localParts(date: Date): LocalParts {
  const p: Record<string, string> = {};
  for (const x of partsFmt.formatToParts(date)) p[x.type] = x.value;
  return {
    y: Number(p.year),
    m: Number(p.month),
    d: Number(p.day),
    h: Number(p.hour) % 24,
    min: Number(p.minute),
    wd: WD_EN.indexOf(p.weekday),
  };
}

function offsetMinutes(date: Date): number {
  const p = localParts(date);
  const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min);
  const truncated = Math.floor(date.getTime() / 60000) * 60000;
  return Math.round((asUtc - truncated) / 60000);
}

/** Converte um horário "de parede" no fuso do app para um instante (Date em UTC). */
export function zonedTime(y: number, m: number, d: number, h = 0, min = 0): Date {
  const guess = Date.UTC(y, m - 1, d, h, min);
  const off1 = offsetMinutes(new Date(guess));
  let t = guess - off1 * 60000;
  const off2 = offsetMinutes(new Date(t));
  if (off2 !== off1) t = guess - off2 * 60000;
  return new Date(t);
}

export function today(now = new Date()): LocalDate {
  const { y, m, d } = localParts(now);
  return { y, m, d };
}

export function addDays(ld: LocalDate, n: number): LocalDate {
  const t = new Date(Date.UTC(ld.y, ld.m - 1, ld.d + n));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

export function weekdayOf(ld: LocalDate): number {
  return new Date(Date.UTC(ld.y, ld.m - 1, ld.d)).getUTCDay();
}

export function startOfDay(ld: LocalDate): Date {
  return zonedTime(ld.y, ld.m, ld.d, 0, 0);
}

export function startOfMonth(y: number, m: number): Date {
  return zonedTime(y, m, 1, 0, 0);
}

export function addMonths(y: number, m: number, n: number): { y: number; m: number } {
  const idx = y * 12 + (m - 1) + n;
  return { y: Math.floor(idx / 12), m: (idx % 12) + 1 };
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function sameLocalDay(a: Date, b: LocalDate): boolean {
  const p = localParts(a);
  return p.y === b.y && p.m === b.m && p.d === b.d;
}

const pad = (n: number) => String(n).padStart(2, "0");

export const fmtDM = (date: Date) => {
  const p = localParts(date);
  return `${pad(p.d)}/${pad(p.m)}`;
};

export const fmtDMY = (date: Date) => {
  const p = localParts(date);
  return `${pad(p.d)}/${pad(p.m)}/${p.y}`;
};

export const fmtHour = (date: Date) => {
  const p = localParts(date);
  return p.min ? `${p.h}h${pad(p.min)}` : `${p.h}h`;
};

export const fmtWeekday = (date: Date) => WEEKDAYS_SHORT[localParts(date).wd];

export function fmtLong(date: Date): string {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, weekday: "long", day: "2-digit", month: "long" }).format(date);
}

export function fmtHeader(date: Date): string {
  const s = new Intl.DateTimeFormat("pt-BR", {
    timeZone: TZ,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function greeting(date = new Date()): string {
  const h = localParts(date).h;
  if (h >= 5 && h < 12) return "Bom dia";
  if (h >= 12 && h < 18) return "Boa tarde";
  return "Boa noite";
}

export const monthLabel = (y: number, m: number) => `${MONTHS[m - 1]} ${y}`;

/** Valor para <input type="datetime-local"> no fuso do app. */
export function toInputValue(date: Date): string {
  const p = localParts(date);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}T${pad(p.h)}:${pad(p.min)}`;
}

/** Lê "2026-11-20T12:00" como horário do fuso do app. */
export function fromInputValue(v: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(v);
  if (!m) return null;
  return zonedTime(+m[1], +m[2], +m[3], +m[4], +m[5]);
}
