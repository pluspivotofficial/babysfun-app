// 食後写真の AI 解析（サーバー側だけで Anthropic Messages API を呼ぶ）。docs/spec/staff.md §3
import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { getRole } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { dishesFor } from "@/lib/domain/menu";
import { ageLabel } from "@/lib/domain/age";
import type { Child, MenuItem } from "@/lib/domain/types";
import { AFTER_LABEL, buildPrompt, normalizeAi, OUTPUT_SCHEMA, pickModel, SAMPLE_LABEL } from "@/lib/staff/ai";

export const maxDuration = 60;

type Fail = { ok: false; error: string; status?: number };
const fail = (error: string, status?: number, http = 200) => NextResponse.json<Fail>({ ok: false, error, status }, { status: http });

function parseJson(text: string): unknown {
  try { return JSON.parse(text); } catch { /* 下で拾う */ }
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}

export async function POST(req: Request) {
  const role = await getRole();
  if (role?.kind !== "staff") return fail("forbidden", 401, 401);
  const me = role.staff;
  let body: { childId?: string; date?: string; meal?: string };
  try { body = await req.json(); } catch { return fail("bad_request", 400, 400); }
  const { childId, date, meal } = body;
  if (!childId || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || (meal !== "lunch" && meal !== "snack")) return fail("bad_request", 400, 400);
  if (!process.env.ANTHROPIC_API_KEY) return fail("not_connected");

  const db = await createClient();
  const { data: child } = await db.from("children").select("*").eq("id", childId).eq("facility_id", me.facility_id).maybeSingle<Child>();
  if (!child) return fail("not_found", 404, 404);
  const [{ data: items }, { data: photos }, { data: setting }] = await Promise.all([
    db.from("menu_items").select("*").eq("facility_id", me.facility_id).eq("served_on", date),
    db.from("meal_photos").select("kind,child_id,class_id,child_type,storage_path").eq("facility_id", me.facility_id).eq("date", date).eq("meal", meal),
    db.from("settings").select("value").eq("key", "ai_model").maybeSingle(),
  ]);
  const after = (photos ?? []).find((p) => p.kind === "after" && p.child_id === child.id);
  // 配膳見本：この子用（除去食など）があればそれを、なければクラス共通のものを使う
  const kidSample = (photos ?? []).find((p) => p.kind === "sample" && p.child_id === child.id);
  const classSample = (photos ?? []).find((p) => p.kind === "sample" && !p.child_id && p.class_id === child.class_id && p.child_type === child.type);
  const sample = kidSample ?? classSample;
  if (!after) return fail("no_photo", 400, 400);

  const load = async (path: string) => {
    const { data } = await db.storage.from("meal-photos").download(path);
    return data ? Buffer.from(await data.arrayBuffer()).toString("base64") : null;
  };
  const [sampleB64, afterB64] = await Promise.all([sample ? load(sample.storage_path) : Promise.resolve(null), load(after.storage_path)]);
  if (!afterB64) return fail("no_photo", 400, 400);

  const dishes = dishesFor(child, (items ?? []) as MenuItem[], meal);
  const prompt = buildPrompt({
    sample: sampleB64 ? (kidSample ? "kid" : "class") : null, ageLabel: ageLabel(child, new Date(date + "T12:00:00")), type: child.type, stage: child.stage,
    allergies: child.allergies, mealName: meal === "lunch" ? "昼食" : "おやつ", dishes,
  });
  const model = pickModel(setting?.value);
  const img = (data: string): Anthropic.ImageBlockParam => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data } });
  const label = (text: string): Anthropic.TextBlockParam => ({ type: "text", text });
  const content: Anthropic.ContentBlockParam[] = [
    ...(sampleB64 ? [label(kidSample ? SAMPLE_LABEL.kid : SAMPLE_LABEL.class), img(sampleB64)] : []),
    label(AFTER_LABEL), img(afterB64), { type: "text", text: prompt },
  ];

  const t0 = Date.now();
  // usage：API が返したトークン数（料金の目安。失敗で返らなかったときは null）
  const record = async (ok: boolean, result: unknown, sec: number | null, usage?: { input_tokens: number; output_tokens: number }) => {
    await Promise.all([
      db.from("ai_analyses").insert({ facility_id: me.facility_id, child_id: child.id, date, meal, model, seconds: sec, ok, result, created_by: me.id, input_tokens: usage?.input_tokens ?? null, output_tokens: usage?.output_tokens ?? null }),
      db.from("events").insert({
        type: "ai_analyze", surface: "staff", user_id: role.userId, facility_id: me.facility_id, staff_id: me.id,
        params: ok ? { child: child.id, meal, model, sec, ok: true } : { child: child.id, meal, ok: false },
      }),
    ]);
  };

  try {
    // 組織全体で使える鍵（Workspace に属さない鍵）のときは、使う Workspace の ID を ANTHROPIC_WORKSPACE_ID で渡す
    const ws = process.env.ANTHROPIC_WORKSPACE_ID?.trim();
    const client = new Anthropic(ws ? { defaultHeaders: { "anthropic-workspace-id": ws } } : {});
    const res = await client.messages.create({
      model,
      // 速さを優先：考える時間を取らず、短い JSON だけを返させる
      max_tokens: 2000,
      // Haiku 5.5 は disabled、Sonnet 5.5 は disabled を受け付けないので between_tools（考える段階を省く）
      thinking: model === "claude-sonnet-5-5" ? { type: "between_tools" } : { type: "disabled" },
      output_config: { effort: "low", format: { type: "json_schema", schema: OUTPUT_SCHEMA as unknown as Record<string, unknown> } },
      messages: [{ role: "user", content }],
    });
    if (res.stop_reason === "refusal") { await record(false, null, null, res.usage); return fail("failed"); }
    const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const raw = parseJson(text);
    if (!raw) { await record(false, null, null, res.usage); return fail("failed"); }
    const result = { ...normalizeAi(raw, dishes), photo_path: after.storage_path };
    const sec = Math.round((Date.now() - t0) / 100) / 10;
    await record(true, result, sec, res.usage);
    return NextResponse.json({ ok: true, model, sec, result, created_at: new Date().toISOString() });
  } catch (e) {
    // 原因を追えるように、API が返した理由を Vercel のログと解析の記録に残す（写真や鍵は含まれない）
    const wsNote = process.env.ANTHROPIC_WORKSPACE_ID?.trim() ? "[Workspace指定あり] " : "[Workspace指定なし] ";
    const reason = wsNote + (e instanceof Error ? e.message.slice(0, 500) : String(e).slice(0, 500));
    console.error("[ai_analyze]", e instanceof Anthropic.APIError ? e.status : "-", reason);
    await record(false, { error: reason }, null);
    if (e instanceof Anthropic.BadRequestError && /credit balance/i.test(reason)) return fail("no_credit", 400);
    if (e instanceof Anthropic.PermissionDeniedError || e instanceof Anthropic.AuthenticationError) return fail("not_granted", e.status);
    if (e instanceof Anthropic.RateLimitError) return fail("rate_limited", 429);
    if (e instanceof Anthropic.APIError && typeof e.status === "number") return fail("server_error", e.status);
    return fail("failed");
  }
}
