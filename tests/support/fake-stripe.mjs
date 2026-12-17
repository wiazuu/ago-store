// Stripe simulada para testes locais. Implementa só o que a loja usa e assina os
// webhooks com o mesmo algoritmo da Stripe. Não faz nenhuma chamada externa.
import { createHmac, randomBytes } from "node:crypto";
import { createServer } from "node:http";

const uid = (prefix) => `${prefix}_${randomBytes(12).toString("hex")}`;

/** "a[b][0][c]=1" → { a: { b: { 0: { c: "1" } } } } */
function parseForm(body) {
  const root = {};
  for (const [key, value] of new URLSearchParams(body)) {
    const path = key.replace(/\]/g, "").split("[");
    let node = root;
    for (const part of path.slice(0, -1)) node = node[part] ??= {};
    node[path.at(-1)] = value;
  }
  return root;
}

export function signEvent(type, object, secret, id = uid("evt")) {
  const payload = JSON.stringify({ id, object: "event", type, data: { object } });
  const timestamp = Math.floor(Date.now() / 1000);
  const digest = createHmac("sha256", secret).update(`${timestamp}.${payload}`).digest("hex");
  return { id, payload, signature: `t=${timestamp},v1=${digest}` };
}

export function startFakeStripe({ port, webhookSecret, webhookUrl }) {
  const sessions = new Map();
  const intents = new Map();
  const refunds = [];
  const idempotent = new Map();

  const deliver = async (type, object, id) => {
    if (!webhookUrl) return;
    const event = signEvent(type, object, webhookSecret, id);
    await fetch(webhookUrl, {
      method: "POST",
      headers: { "stripe-signature": event.signature, "content-type": "application/json" },
      body: event.payload,
    });
  };

  function createSession(form) {
    const lines = Object.values(form.line_items).map((item, index) => ({
      id: `li_${index}`,
      description: item.price_data.product_data.name,
      quantity: Number(item.quantity),
      amount_total: Number(item.quantity) * Number(item.price_data.unit_amount),
    }));
    const subtotal = lines.reduce((sum, line) => sum + line.amount_total, 0);
    const shipping = Number(
      form.shipping_options?.[0]?.shipping_rate_data?.fixed_amount?.amount ?? 0,
    );
    const discount = Number(coupons.get(form.discounts?.[0]?.coupon) ?? 0);
    const id = `cs_test_${randomBytes(16).toString("hex")}`;
    const session = {
      id,
      object: "checkout.session",
      status: "open",
      payment_status: "unpaid",
      client_reference_id: form.client_reference_id,
      payment_intent: null,
      subscription: null,
      currency: "brl",
      amount_subtotal: subtotal,
      amount_total: subtotal + shipping - discount,
      total_details: { amount_shipping: shipping, amount_discount: discount },
      customer_details: { name: "Cliente Teste", email: "", phone: "" },
      metadata: form.metadata ?? {},
      url: `http://127.0.0.1:${port}/pagar/${id}`,
      success_url: form.success_url,
      cancel_url: form.cancel_url,
      lines,
    };
    sessions.set(id, session);
    return session;
  }
  const coupons = new Map();

  async function pay(session) {
    session.status = "complete";
    session.payment_status = "paid";
    session.payment_intent = uid("pi");
    intents.set(session.payment_intent, {
      id: session.payment_intent,
      object: "payment_intent",
      metadata: { order_id: session.client_reference_id },
    });
    await deliver("checkout.session.completed", session);
  }

  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    const url = new URL(request.url, `http://127.0.0.1:${port}`);
    const send = (status, data, headers = { "content-type": "application/json" }) => {
      response.writeHead(status, headers);
      response.end(typeof data === "string" ? data : JSON.stringify(data));
    };
    const route = `${request.method} ${url.pathname}`;
    const key = request.headers["idempotency-key"];
    const once = (create) => {
      if (!key) return create();
      if (!idempotent.has(key)) idempotent.set(key, create());
      return idempotent.get(key);
    };
    const session = sessions.get(/(cs_test_[a-f0-9]+)/.exec(url.pathname)?.[1]);
    const missing = () => send(404, { error: { type: "invalid_request_error", message: "nope" } });

    if (route === "POST /v1/customers")
      return send(
        200,
        once(() => ({ id: uid("cus") })),
      );
    if (route === "POST /v1/coupons")
      return send(
        200,
        once(() => {
          const id = uid("cup");
          coupons.set(id, parseForm(body).amount_off);
          return { id };
        }),
      );
    if (route === "POST /v1/checkout/sessions") {
      if (server.failNextSession) {
        server.failNextSession = false;
        return send(400, { error: { type: "invalid_request_error", message: "falha simulada" } });
      }
      return send(
        200,
        once(() => createSession(parseForm(body))),
      );
    }
    if (/^GET \/v1\/checkout\/sessions\/[^/]+$/.test(route))
      return session ? send(200, session) : missing();
    if (/line_items$/.test(url.pathname))
      return session ? send(200, { object: "list", data: session.lines }) : missing();
    if (/expire$/.test(url.pathname)) {
      if (!session || session.status !== "open") return missing();
      session.status = "expired";
      return send(200, session);
    }
    if (/^GET \/v1\/payment_intents\//.test(route)) {
      const intent = intents.get(url.pathname.split("/").at(-1));
      return intent ? send(200, intent) : missing();
    }
    if (route === "POST /v1/refunds")
      return send(
        200,
        once(() => {
          const form = parseForm(body);
          const paid = [...sessions.values()].find(
            (item) => item.payment_intent === form.payment_intent,
          );
          const refund = {
            id: uid("re"),
            object: "refund",
            status: "succeeded",
            amount: paid?.amount_total ?? 0,
            payment_intent: form.payment_intent,
            metadata: form.metadata ?? {},
          };
          refunds.push(refund);
          setTimeout(() => void deliver("refund.created", refund).catch(() => undefined), 50);
          return refund;
        }),
      );
    if (/^POST \/v1\/subscriptions\//.test(route))
      return send(200, { id: url.pathname.split("/").at(-1), cancel_at_period_end: true });

    // Página de pagamento usada pelo navegador nos testes de ponta a ponta.
    if (route.startsWith("GET /pagar/") && session)
      return send(
        200,
        `<!doctype html><html lang="pt-BR"><title>Pagamento de teste</title><body>
        <h1>Pagamento de teste</h1><p id="total">${session.amount_total}</p>
        <form method="post"><button>Pagar agora</button></form>
        <a href="${session.cancel_url}">Voltar para a loja</a></body></html>`,
        { "content-type": "text/html; charset=utf-8" },
      );
    if (route.startsWith("POST /pagar/") && session) {
      if (session.status === "open") await pay(session);
      return send(303, "", {
        location: session.success_url.replace("{CHECKOUT_SESSION_ID}", session.id),
      });
    }
    return missing();
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () =>
      resolve({
        sessions,
        refunds,
        pay,
        deliver,
        close: () => new Promise((done) => server.close(done)),
      }),
    );
  });
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const port = Number(process.env.FAKE_STRIPE_PORT || 12111);
  await startFakeStripe({
    port,
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || "whsec_teste_local",
    webhookUrl: process.env.STRIPE_WEBHOOK_URL,
  });
  console.log(`Stripe simulada em http://127.0.0.1:${port}`);
}
