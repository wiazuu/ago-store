import { execFileSync } from "node:child_process";
import pg from "pg";
import { FAKE_STRIPE_PORT, TEST_DATABASE_URL, WEBHOOK_SECRET } from "./env";
import { startFakeStripe } from "./fake-stripe.mjs";

export async function resetDatabase(url = TEST_DATABASE_URL) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  await client.query("drop schema if exists public cascade");
  await client.query("drop schema if exists drizzle cascade");
  await client.query("create schema public");
  await client.end();
  execFileSync("node", ["scripts/migrate.mjs"], {
    env: { ...process.env, DATABASE_URL: url, DATABASE_SSL: "false" },
    stdio: "pipe",
  });
}

export default async function setup() {
  await resetDatabase();
  const stripe = await startFakeStripe({ port: FAKE_STRIPE_PORT, webhookSecret: WEBHOOK_SECRET });
  return () => stripe.close();
}
