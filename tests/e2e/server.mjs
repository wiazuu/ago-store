// Sobe a loja já construída (npm run build) com banco próprio e Stripe simulada.
// Nada aqui toca produção: o banco precisa ser local e se chamar ago_e2e.
import { execFileSync, spawn } from "node:child_process";
import pg from "pg";
import { startFakeStripe } from "../support/fake-stripe.mjs";

const port = Number(process.env.E2E_PORT || 8095);
const stripePort = Number(process.env.E2E_STRIPE_PORT || 12113);
const url = process.env.E2E_DATABASE_URL || "postgresql://ago:ago@127.0.0.1:54329/ago_e2e";
const { hostname, pathname } = new URL(url);
if (!["127.0.0.1", "localhost"].includes(hostname) || pathname !== "/ago_e2e")
  throw new Error("Os testes só rodam em um banco local chamado ago_e2e.");

const admin = new pg.Client({ connectionString: url.replace(/\/ago_e2e$/, "/postgres") });
await admin.connect();
await admin.query("drop database if exists ago_e2e with (force)");
await admin.query("create database ago_e2e");
await admin.end();

const site = `http://localhost:${port}`;
const env = {
  ...process.env,
  NODE_ENV: "production",
  PORT: String(port),
  DATABASE_URL: url,
  DATABASE_SSL: "false",
  PUBLIC_SITE_URL: site,
  AUTH_PEPPER: "pimenta-usada-somente-nos-testes-locais",
  SESSION_SECRET: "segredo-usado-somente-nos-testes-locais",
  ADMIN_INITIAL_USERNAME: "admin",
  ADMIN_INITIAL_EMAIL: "admin@example.test",
  ADMIN_INITIAL_PASSWORD: "Senha-Local-De-Teste-1",
  STRIPE_SECRET_KEY: "sk_test_simulada",
  STRIPE_WEBHOOK_SECRET: "whsec_teste_local",
  STRIPE_API_BASE_URL: `http://127.0.0.1:${stripePort}`,
  RESEND_API_KEY: "",
};
execFileSync("node", ["scripts/migrate.mjs"], { env, stdio: "inherit" });
const stripe = await startFakeStripe({
  port: stripePort,
  webhookSecret: env.STRIPE_WEBHOOK_SECRET,
  webhookUrl: `${site}/api/stripe-webhook`,
});
const store = spawn("node", [".output/server/index.mjs"], { env, stdio: "inherit" });
const stop = () => {
  store.kill();
  void stripe.close();
};
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
store.on("exit", (code) => process.exit(code ?? 0));
