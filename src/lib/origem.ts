import type { NextRequest } from "next/server";

/**
 * Endereço público do site (ex.: https://virtudes.net.br) no pedido atual.
 * Atrás do proxy do Railway, `req.nextUrl.origin` e `req.url` trazem o endereço interno
 * (https://localhost:8080), que não serve para redirecionamentos nem para o redirect_uri do Google.
 */
export function origemPublica(req: NextRequest): string {
  const primeiro = (v: string | null) => v?.split(",")[0]?.trim() || null;
  const host = primeiro(req.headers.get("x-forwarded-host")) ?? primeiro(req.headers.get("host"));
  if (!host) return req.nextUrl.origin;
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const proto = primeiro(req.headers.get("x-forwarded-proto")) ?? (local ? "http" : "https");
  return `${proto}://${host}`;
}
