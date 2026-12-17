import "@tanstack/react-start/server-only";
import { Algorithm, hash, verify } from "@node-rs/argon2";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { adminSessions, adminUsers, auditLogs, loginLimits } from "@/db/schema";
import { getDatabase, hasDatabase } from "@/db/client.server";
import { allowRequest } from "@/lib/rate-limit.server";
import {
  clientIp,
  hasSameOrigin,
  isSecureRequest,
  privacyHash,
  randomToken,
  safeEqual,
  sha256,
} from "@/lib/security.server";

const SESSION_SECONDS = 8 * 60 * 60;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 5;

export type AdminSession = {
  userId: string;
  username: string;
  tokenHash: string;
  csrfHash: string;
  role: "owner" | "staff";
  permissions: string[];
};

function cookieName(request: Request) {
  return isSecureRequest(request) ? "__Host-ago_admin_session" : "ago_admin_session";
}

function cookieValue(request: Request) {
  const cookie = request.headers.get("cookie") || "";
  for (const name of [cookieName(request), "__Host-ago_admin_session", "ago_admin_session"]) {
    const value = cookie
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${name}=`))
      ?.slice(name.length + 1);
    if (value) return decodeURIComponent(value);
  }
  return null;
}

export async function hashAdminPassword(password: string) {
  return hash(password, {
    algorithm: Algorithm.Argon2id,
    memoryCost: 65_536,
    timeCost: 3,
    parallelism: 1,
    outputLen: 32,
  });
}

export async function ensureInitialAdmin() {
  const db = getDatabase();
  const [existing] = await db.select({ id: adminUsers.id }).from(adminUsers).limit(1);
  if (existing) return;

  const username = process.env.ADMIN_INITIAL_USERNAME;
  const password = process.env.ADMIN_INITIAL_PASSWORD;
  if (!username || !password || password.length < 12) {
    throw new Error(
      "Configure ADMIN_INITIAL_USERNAME e ADMIN_INITIAL_PASSWORD (mínimo de 12 caracteres) antes do primeiro acesso.",
    );
  }

  await db.insert(adminUsers).values({
    username: username.trim().toLowerCase(),
    email: process.env.ADMIN_INITIAL_EMAIL?.trim().toLowerCase() || null,
    passwordHash: await hashAdminPassword(password),
    role: "owner",
  });
}

function loginKey(request: Request, username: string) {
  return privacyHash(`${clientIp(request)}:${username.trim().toLowerCase()}`);
}

/** Conta a tentativa antes de conferir a senha, para que pedidos simultâneos não escapem do limite. */
async function takeLoginAttempt(keyHash: string) {
  const now = new Date();
  const expired = sql`${loginLimits.windowStartedAt} <= ${new Date(now.getTime() - LOGIN_WINDOW_MS)}`;
  const [row] = await getDatabase()
    .insert(loginLimits)
    .values({ keyHash, attempts: 1, windowStartedAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: loginLimits.keyHash,
      set: {
        attempts: sql`case when ${expired} then 1 else ${loginLimits.attempts} + 1 end`,
        windowStartedAt: sql`case when ${expired} then ${now} else ${loginLimits.windowStartedAt} end`,
        updatedAt: now,
      },
    })
    .returning({ attempts: loginLimits.attempts });
  return row.attempts <= MAX_LOGIN_ATTEMPTS;
}

let decoyHash: Promise<string> | undefined;
/** Usuário inexistente também custa uma conferência, para o tempo de resposta não revelar quem existe. */
export async function verifyPassword(passwordHash: string | undefined, password: string) {
  decoyHash ||= hashAdminPassword(randomToken());
  const valid = await verify(passwordHash ?? (await decoyHash), password).catch(() => false);
  return Boolean(passwordHash) && valid;
}

export async function authenticateAdmin(request: Request, username: string, password: string) {
  if (!hasDatabase()) throw new Error("DATABASE_URL não configurada.");
  await ensureInitialAdmin();
  const db = getDatabase();
  const normalized = username.trim().toLowerCase();
  const keyHash = loginKey(request, normalized);
  if (
    !allowRequest(request, "admin-login", 30, LOGIN_WINDOW_MS) ||
    !(await takeLoginAttempt(keyHash))
  )
    return { ok: false as const, limited: true };

  const users = await db
    .select()
    .from(adminUsers)
    .where(and(eq(adminUsers.username, normalized), eq(adminUsers.active, true)))
    .limit(1);
  const user = users[0];
  if (!(await verifyPassword(user?.passwordHash, password)) || !user)
    return { ok: false as const, limited: false };

  await db.delete(loginLimits).where(eq(loginLimits.keyHash, keyHash));
  await db.delete(adminSessions).where(lt(adminSessions.expiresAt, new Date()));

  const token = randomToken();
  const csrfToken = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_SECONDS * 1000);
  await db.insert(adminSessions).values({
    tokenHash: sha256(token),
    userId: user.id,
    csrfHash: sha256(csrfToken),
    ipHash: privacyHash(clientIp(request)),
    userAgentHash: privacyHash(request.headers.get("user-agent") || "unknown"),
    expiresAt,
  });
  await db.insert(auditLogs).values({
    actorId: user.id,
    action: "admin.login",
    entity: "admin_session",
    ipHash: privacyHash(clientIp(request)),
  });

  return { ok: true as const, token, csrfToken, username: user.username, expiresAt };
}

export async function getAdminSession(request: Request): Promise<AdminSession | null> {
  const token = cookieValue(request);
  if (!token) return null;
  const tokenHash = sha256(token);
  if (!hasDatabase()) return null;
  const db = getDatabase();
  const rows = await db
    .select({
      userId: adminUsers.id,
      username: adminUsers.username,
      tokenHash: adminSessions.tokenHash,
      csrfHash: adminSessions.csrfHash,
      role: adminUsers.role,
      permissions: adminUsers.permissions,
    })
    .from(adminSessions)
    .innerJoin(adminUsers, eq(adminSessions.userId, adminUsers.id))
    .where(
      and(
        eq(adminSessions.tokenHash, tokenHash),
        gt(adminSessions.expiresAt, new Date()),
        eq(adminUsers.active, true),
      ),
    )
    .limit(1);
  return rows[0] || null;
}

export async function requireAdminRequest(request: Request, options?: { csrf?: boolean }) {
  const session = await getAdminSession(request);
  if (!session) return null;
  if (options?.csrf) {
    if (!hasSameOrigin(request)) return null;
    const supplied = request.headers.get("x-csrf-token") || "";
    if (!supplied || !safeEqual(sha256(supplied), session.csrfHash)) return null;
  }
  return session;
}

export async function destroyAdminSession(request: Request) {
  const token = cookieValue(request);
  if (!token || !hasDatabase()) return;
  await getDatabase()
    .delete(adminSessions)
    .where(eq(adminSessions.tokenHash, sha256(token)));
}

export function createAdminSessionCookie(request: Request, token: string) {
  return [
    `${cookieName(request)}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${SESSION_SECONDS}`,
    isSecureRequest(request) ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

export function clearAdminSessionCookie(request: Request) {
  return `${cookieName(request)}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${isSecureRequest(request) ? "; Secure" : ""}`;
}
