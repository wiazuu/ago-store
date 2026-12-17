import "@tanstack/react-start/server-only";
import Stripe from "stripe";

let stripeClient: Stripe | null = null;

/**
 * Nos testes automatizados a Stripe é simulada neste computador.
 * Só vale com chave de teste e endereço local, então nunca desvia pagamentos reais.
 */
function localApi(secretKey: string) {
  const value = process.env.STRIPE_API_BASE_URL;
  if (!value) return {};
  const url = new URL(value);
  if (!secretKey.startsWith("sk_test_") || !["127.0.0.1", "localhost"].includes(url.hostname))
    throw new Error("STRIPE_API_BASE_URL só é aceita em testes locais.");
  return { protocol: "http" as const, host: url.hostname, port: url.port };
}

export function getStripe() {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) {
    throw new Error("Pagamento indisponível: STRIPE_SECRET_KEY não configurada.");
  }

  stripeClient ??= new Stripe(secretKey, {
    ...localApi(secretKey),
    httpClient: Stripe.createFetchHttpClient(),
    appInfo: { name: "ago-store", version: "1.0.0" },
    maxNetworkRetries: 2,
  });

  return stripeClient;
}

export function getStripeWebhookSecret() {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) throw new Error("STRIPE_WEBHOOK_SECRET não configurada.");
  return secret;
}
