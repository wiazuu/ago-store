// PostgreSQL local para desenvolvimento e testes, sem Docker.
// Uso: node scripts/dev-db.mjs [porta] [pasta]
// Os dados ficam em .data/ (fora do Git). Nunca use este servidor em produção.
import { existsSync } from "node:fs";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";

if (process.env.NODE_ENV === "production")
  throw new Error("O banco embarcado é exclusivo para desenvolvimento.");

const port = Number(process.argv[2] || process.env.DEV_DB_PORT || 54329);
const databaseDir = path.resolve(process.argv[3] || ".data/postgres");
const database = new EmbeddedPostgres({
  databaseDir,
  port,
  user: "ago",
  password: "ago",
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  onLog: () => undefined,
});

if (!existsSync(path.join(databaseDir, "PG_VERSION"))) await database.initialise();
await database.start();
for (const name of ["ago_dev", "ago_test"])
  await database.createDatabase(name).catch(() => undefined);
console.log(`PostgreSQL pronto: postgresql://ago:ago@127.0.0.1:${port}/ago_dev`);

const stop = async () => {
  await database.stop().catch(() => undefined);
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
setInterval(() => undefined, 60_000);
