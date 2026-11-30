import type { OptionKey } from "./types";

const USER_RE = /^[a-z0-9._-]{3,32}$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function assertUsername(raw: string): string {
  const username = normalizeUsername(raw);
  if (!USER_RE.test(username)) {
    throw new Error("Username must be 3–32 characters: letters, numbers, dots, hyphens.");
  }
  return username;
}

/** School login id stored as the Better Auth email. `.school` is a real TLD so validators accept it. */
export function schoolEmail(username: string): string {
  return `${normalizeUsername(username)}@uss.school`;
}

export function isRtlSubject(code: string, nameEn = ""): boolean {
  const c = code.trim().toUpperCase();
  const n = nameEn.trim().toLowerCase();
  return c === "ARB" || c === "URD" || n.includes("arabic") || n.includes("urdu");
}

export function todayIst(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/** Interpret a datetime-local value as India Standard Time. */
export function istLocalToIso(local: string | null | undefined): string | null {
  if (!local) return null;
  const trimmed = local.trim();
  if (!trimmed) return null;
  const withSeconds = trimmed.length === 16 ? `${trimmed}:00` : trimmed;
  const date = new Date(`${withSeconds}+05:30`);
  if (Number.isNaN(date.getTime())) throw new Error("That time is not valid.");
  return date.toISOString();
}

export function isoToIstLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

export function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

export function formatDay(isoDate: string | null | undefined): string {
  if (!isoDate) return "—";
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  const date = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1, 6, 30));
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function kindLabel(kind: string): string {
  if (kind === "first_language") return "First language";
  if (kind === "bt") return "Malayalam BT";
  return "Subject";
}

export function isOptionKey(value: string): value is OptionKey {
  return value === "A" || value === "B" || value === "C" || value === "D";
}

const BEARER_KEY = "grok-auth.bearer-token";

export function rememberSessionToken(token: string | null) {
  if (typeof window === "undefined") return;
  try {
    if (token) window.sessionStorage.setItem(BEARER_KEY, token);
    else window.sessionStorage.removeItem(BEARER_KEY);
  } catch {
    /* ignore */
  }
}

type AuthBody = { token?: string | null; message?: string; error?: { message?: string } };

export async function postAuth(path: string, body: Record<string, unknown>): Promise<AuthBody> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    credentials: "include",
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as AuthBody;
  if (!res.ok) {
    const raw = data.message || data.error?.message || "Sign-in failed.";
    throw new Error(raw.replace(/^\[body\.\w+\]\s*/, ""));
  }
  if (data.token) rememberSessionToken(data.token);
  return data;
}
