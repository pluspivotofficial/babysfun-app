import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isZeroClass } from "@/lib/domain/foodcheck";

/**
 * 献立Labo 向け：保育園ごとの食材チェック（保護者が「おうちで食べた」と記録したもの）を返す。
 * GET /api/labo/food-checks?facility=<献立Labo の園ID または BF-0001>&since=<ISO 8601>
 * 認証：Authorization: Bearer <LABO_API_KEY>（Vercel の環境変数。カンマ区切りで複数＝鍵の入れ替え用）
 * 仕様：docs/api/labo-food-checks.md
 */

const MAX = 20000;

function authorized(req: Request): boolean {
  const keys = (process.env.LABO_API_KEY ?? "").split(",").map((k) => k.trim()).filter((k) => k.length >= 32);
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!keys.length || !got) return false;
  const g = Buffer.from(got);
  return keys.some((k) => { const b = Buffer.from(k); return b.length === g.length && timingSafeEqual(b, g); });
}

const err = (status: number, code: string, message: string) => NextResponse.json({ error: { code, message } }, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(req: Request) {
  if (!process.env.LABO_API_KEY) return err(503, "not_configured", "API key is not configured");
  if (!authorized(req)) return err(401, "unauthorized", "invalid API key");

  const url = new URL(req.url);
  const facility = (url.searchParams.get("facility") ?? "").trim();
  const sinceRaw = url.searchParams.get("since");
  if (!facility) return err(400, "bad_request", "facility is required");
  let since: string | null = null;
  if (sinceRaw) {
    const d = new Date(sinceRaw);
    if (Number.isNaN(d.getTime())) return err(400, "bad_request", "since must be ISO 8601 (e.g. 2026-12-24T09:00:00+09:00)");
    since = d.toISOString();
  }
  // 返したあとに書かれた記録を取りこぼさないよう、次回の since は読み始める少し前にする（重なった分は上書きで取り込んでもらう）
  const started = new Date();
  const nextSince = new Date(started.getTime() - 60_000).toISOString();

  const db = createAdminClient();
  // facility：献立Labo の園ID（保育園に登録した labo_id）か、こちらの園ID（BF-0001 など）
  const isCode = /^BF-\d{4}$/i.test(facility);
  const { data: fac } = await (isCode
    ? db.from("facilities").select("id,code,labo_id,food_master").eq("code", facility.toUpperCase()).maybeSingle()
    : db.from("facilities").select("id,code,labo_id,food_master").eq("labo_id", facility).maybeSingle());
  if (!fac) return err(404, "facility_not_found", "no facility with this ID");
  if (!fac.food_master) return err(409, "no_food_master", "food master is not linked to this facility");

  const [{ data: kids }, { data: classes }] = await Promise.all([
    db.from("children").select("id,labo_child_id,class_id,active").eq("facility_id", fac.id),
    db.from("classes").select("id,age_label").eq("facility_id", fac.id),
  ]);
  const zero = new Set((classes ?? []).filter((c) => isZeroClass(c.age_label)).map((c) => c.id));
  const byId = new Map((kids ?? []).map((k) => [k.id, k]));

  const rows: { child_id: string; food_key: string; picked: boolean; tried_on: string | null; reaction: string | null; updated_at: string }[] = [];
  for (let a = 0; a < MAX; a += 1000) {
    let q = db.from("food_checks").select("child_id,food_key,picked,tried_on,reaction,updated_at").eq("labo_facility_id", fac.food_master)
      .in("child_id", [...byId.keys()].length ? [...byId.keys()] : ["00000000-0000-0000-0000-000000000000"]);
    if (since) q = q.gt("updated_at", since);
    const { data, error } = await q.order("updated_at").order("child_id").order("food_key").range(a, a + 999);
    if (error) return err(500, "internal", "could not read records");
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }

  let skipped = 0;
  const records = [];
  for (const r of rows) {
    const k = byId.get(r.child_id);
    if (!k?.labo_child_id) { skipped++; continue; }
    records.push({
      labo_child_id: k.labo_child_id,
      labo_food_id: r.food_key,
      eaten: r.picked,
      eaten_on: r.picked ? r.tried_on : null,
      reaction: r.picked ? r.reaction : null,
      updated_at: r.updated_at,
      zero_class: !!(k.class_id && zero.has(k.class_id)) && k.active,
    });
  }

  const body = JSON.stringify({
    facility: { labo_id: fac.labo_id, code: fac.code, food_master: fac.food_master },
    since, next_since: nextSince, generated_at: started.toISOString(),
    count: records.length, skipped_without_child_id: skipped,
    records,
  });
  const bytes = Buffer.byteLength(body);
  await db.from("events").insert({ type: "labo_api", surface: "admin", facility_id: fac.id, params: { api: "food-checks", facility: fac.code, since, count: records.length, skipped, bytes } });

  return new NextResponse(body, { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
}
