// Volta os dados do empório ao formato da versão anterior da loja (refeições).
// Uso: DATABASE_URL=... node scripts/rollback-0008.mjs --confirmar=<nome do banco>
// Antes: backup e loja fora do ar. Passo a passo em docs/MIGRACAO_EMPORIO.md.
import { readFile } from "node:fs/promises";
import pg from "pg";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL não configurada.");
const confirmed = process.argv.find((item) => item.startsWith("--confirmar="))?.split("=")[1];
const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined,
});
await client.connect();
try {
  const { rows } = await client.query("select current_database() as name");
  if (confirmed !== rows[0].name)
    throw new Error(`Para confirmar, rode de novo com --confirmar=${rows[0].name}`);
  const archive = await client.query(
    "select 1 from site_content where key = 'arquivo-refeicoes-0008'",
  );
  if (!archive.rowCount) throw new Error("Este banco não passou pela migração 0008.");
  const sql = await readFile(
    new URL("../drizzle/rollback/0008_voltar_para_refeicoes.sql", import.meta.url),
    "utf8",
  );
  await client.query("begin");
  await client.query(sql);
  await client.query("commit");
  console.log("Dados no formato anterior. Agora publique a versão anterior do código.");
} catch (error) {
  await client.query("rollback").catch(() => undefined);
  throw error;
} finally {
  await client.end();
}
