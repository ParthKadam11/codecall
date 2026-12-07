/**
 * When the SPA is hosted separately (e.g. Vercel) from the API (VPS tunnel),
 * set VITE_API_BASE_URL to the server origin, e.g. https://xxxx.trycloudflare.com
 * Empty = same-origin (Compose/Caddy or Vite proxy).
 */
export function apiBase(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";
  return raw.replace(/\/$/, "");
}

export function apiUrl(path: string): string {
  const base = apiBase();
  const p = path.startsWith("/") ? path : `/${path}`;
  return base ? `${base}${p}` : p;
}

export function wsUrl(path = "/ws/session"): string {
  const base = apiBase();
  const p = path.startsWith("/") ? path : `/${path}`;
  if (!base) {
    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    return `${proto}://${window.location.host}${p}`;
  }
  const u = new URL(base);
  const proto = u.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${u.host}${p}`;
}
