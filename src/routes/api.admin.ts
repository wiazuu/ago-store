import { createFileRoute } from "@tanstack/react-router";
import { adminActions, adminQueries, runAdmin } from "@/lib/admin-actions.server";
import { requireAdminRequest } from "@/lib/admin-auth.server";
import { clientIp, privacyHash } from "@/lib/security.server";

const headers = { "Cache-Control": "no-store" };
const expired = () =>
  Response.json({ error: "Sua sessão expirou. Entre novamente." }, { status: 401, headers });
const safeJson = (value: string | null) => {
  try {
    return value ? (JSON.parse(value) as unknown) : {};
  } catch {
    return null;
  }
};

export const Route = createFileRoute("/api/admin")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const admin = await requireAdminRequest(request);
        if (!admin) return expired();
        const params = new URL(request.url).searchParams;
        const { status, body } = await runAdmin(
          adminQueries,
          params.get("consulta") ?? "",
          safeJson(params.get("filtro")),
          { admin, ipHash: privacyHash(clientIp(request)) },
        );
        return Response.json(body, { status, headers });
      },
      POST: async ({ request }) => {
        const admin = await requireAdminRequest(request, { csrf: true });
        if (!admin) return expired();
        const raw = await request.text();
        if (raw.length > 1_000_000)
          return Response.json({ error: "Conteúdo muito grande." }, { status: 413, headers });
        const payload = safeJson(raw) as { action?: string; input?: unknown } | null;
        const { status, body } = await runAdmin(
          adminActions,
          String(payload?.action ?? ""),
          payload?.input,
          { admin, ipHash: privacyHash(clientIp(request)) },
        );
        return Response.json(body, { status, headers });
      },
    },
  },
});
