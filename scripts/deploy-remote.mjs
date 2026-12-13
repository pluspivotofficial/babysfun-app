// 本番の Supabase に supabase/migrations を反映するスクリプト（管理API経由）。
//
// 使い方：
//   node scripts/deploy-remote.mjs <プロジェクトID>          # 未適用のマイグレーションを表示だけする
//   node scripts/deploy-remote.mjs <プロジェクトID> --apply  # 実際に反映する
//
// 管理APIのトークンは SUPABASE_ACCESS_TOKEN で渡します。
// クラウド環境では、ネットワークのシークレットに登録したトークンを通信の途中で差し込むため、
// ここでは仮の値を送ります（本物のトークンはこのファイルにもログにも出ません）。
// 反映済みの記録は supabase CLI と同じ表（supabase_migrations.schema_migrations）に残すので、
// あとから `supabase db push` に切り替えても二重に適用されません。

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const ref = process.argv[2];
const apply = process.argv.includes("--apply");
if (!ref || !/^[a-z0-9]{20}$/.test(ref)) {
  console.error("プロジェクトID（20文字の英小文字と数字）を指定してください");
  process.exit(1);
}
const token = process.env.SUPABASE_ACCESS_TOKEN || "sbp_placeholder_injected_by_proxy";

async function sql(query) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 500)}`);
  return text ? JSON.parse(text) : [];
}

const lit = (s) => "'" + s.replaceAll("'", "''") + "'";

const dir = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "supabase", "migrations");
const files = (await readdir(dir)).filter((f) => /^\d+_.+\.sql$/.test(f)).sort();

await sql(`create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);`);
const done = new Set((await sql("select version from supabase_migrations.schema_migrations")).map((r) => r.version));
const todo = files.filter((f) => !done.has(f.split("_")[0]));

console.log(`反映済み ${done.size} 件 / 未反映 ${todo.length} 件`);
for (const f of todo) console.log("  - " + f);
if (!apply) {
  if (todo.length) console.log("反映するには --apply を付けて実行してください");
  process.exit(0);
}

for (const f of todo) {
  const [version, ...rest] = f.replace(/\.sql$/, "").split("_");
  const body = await readFile(path.join(dir, f), "utf8");
  // 1ファイルを1つのトランザクションで適用し、成功したときだけ記録を残す
  await sql(`begin;
${body}
;
insert into supabase_migrations.schema_migrations (version, name, statements) values (${lit(version)}, ${lit(rest.join("_"))}, array[]::text[]);
commit;`);
  console.log("反映しました：" + f);
}
console.log("完了");
