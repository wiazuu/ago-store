export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL || "postgresql://ago:ago@127.0.0.1:54329/ago_test";
export const FAKE_STRIPE_PORT = 12114;
export const WEBHOOK_SECRET = "whsec_teste_local";

// O banco é apagado a cada execução: só aceitamos um banco local com "test" no nome.
const url = new URL(TEST_DATABASE_URL);
if (!["127.0.0.1", "localhost"].includes(url.hostname) || !url.pathname.includes("test"))
  throw new Error("Os testes só rodam em um banco local cujo nome contenha 'test'.");

Object.assign(process.env, {
  DATABASE_URL: TEST_DATABASE_URL,
  DATABASE_SSL: "false",
  SESSION_SECRET: "segredo-somente-para-testes-locais-0000",
  STRIPE_SECRET_KEY: "sk_test_local",
  STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
  STRIPE_API_BASE_URL: `http://127.0.0.1:${FAKE_STRIPE_PORT}`,
  PUBLIC_SITE_URL: "http://localhost",
});
delete process.env.RESEND_API_KEY;
