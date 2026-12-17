import "@tanstack/react-start/server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function randomToken(bytes = 32) {
  return randomBytes(bytes).toString("base64url");
}

export function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function safeEqual(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function clientIp(request: Request) {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

/** Segredo que assina links e protege identificadores. Produção não funciona com valor padrão. */
export function serverSecret() {
  const secret = process.env.AUTH_PEPPER || process.env.SESSION_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") throw new Error("Configure AUTH_PEPPER.");
  return "ago-dev-only";
}

/** Endereço usado em links de e-mail. Em produção nunca vem do pedido, que pode ser forjado. */
export function siteUrl(request: Request) {
  const configured = process.env.PUBLIC_SITE_URL;
  if (!configured && process.env.NODE_ENV === "production")
    throw new Error("Configure PUBLIC_SITE_URL.");
  return (configured || new URL(request.url).origin).replace(/\/$/, "");
}

export function privacyHash(value: string) {
  return sha256(`${serverSecret()}:${value}`);
}

export function isSecureRequest(request: Request) {
  return (
    process.env.NODE_ENV === "production" ||
    request.headers.get("x-forwarded-proto") === "https" ||
    new URL(request.url).protocol === "https:"
  );
}

export function hasSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const normalized = new URL(origin).origin;
    return (
      normalized === new URL(request.url).origin ||
      Boolean(
        process.env.PUBLIC_SITE_URL && normalized === new URL(process.env.PUBLIC_SITE_URL).origin,
      )
    );
  } catch {
    return false;
  }
}
