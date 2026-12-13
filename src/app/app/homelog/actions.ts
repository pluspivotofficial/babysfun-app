"use server";
import { createClient } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { loadFamily } from "@/lib/parent/load";
import { recordable } from "@/lib/parent/labels";
import { foodOK } from "@/lib/domain/nutrition";
import { loadFoods, nutChild } from "@/lib/parent/b/data";

// おうちごはんの記録（home_logs）。RLS で自分の家族の子だけ書ける。ここでも子・日付・量・食材を確かめる。
const SLOTS = ["朝", "間食", "夕"] as const;
const AMOUNTS = [1, 0.5, 0.25];
const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);
type Result = { ok: true } | { ok: false; error: string };

async function ctxFor(childId: string) {
  const ctx = await loadFamily();
  const child = ctx.children.find((k) => k.id === childId && recordable(k));
  if (!child) throw new Error("この子の記録はできません");
  return { ctx, child, ids: { family_id: ctx.family.id, facility_id: ctx.family.facility_id } };
}

export async function addHomeLog(childId: string, date: string, slot: string, foodId: string, amount: number): Promise<Result> {
  if (!isDate(date) || !SLOTS.includes(slot as (typeof SLOTS)[number]) || !AMOUNTS.includes(amount)) return { ok: false, error: "入力が正しくありません" };
  const { ctx, child, ids } = await ctxFor(childId);
  const food = (await loadFoods()).find((f) => f.id === foodId);
  if (!food || !foodOK(nutChild(child), food)) return { ok: false, error: "この食材は選べません" };
  const supabase = await createClient();
  const { error } = await supabase.from("home_logs").insert({ child_id: childId, date, slot, food_id: foodId, amount, created_by: ctx.userId });
  if (error) return { ok: false, error: "保存できませんでした" };
  await logEvent("home_log", "parent", { family: ctx.family.id, child: childId, slot, food: foodId, amt: amount }, ids);
  return { ok: true };
}

/** 今夜の1品をまとめて記録（夕・量1。foodOK な食材だけ）。home_log の food は 'tonight' */
export async function addTonightLog(childId: string, date: string, foodIds: string[]): Promise<Result> {
  if (!isDate(date)) return { ok: false, error: "入力が正しくありません" };
  const { ctx, child, ids } = await ctxFor(childId);
  const foods = await loadFoods();
  const rows = foodIds.map((id) => foods.find((f) => f.id === id)).filter((f) => f && foodOK(nutChild(child), f))
    .map((f) => ({ child_id: childId, date, slot: "夕", food_id: f!.id, amount: 1, created_by: ctx.userId }));
  if (!rows.length) return { ok: false, error: "記録できる食材がありません" };
  const supabase = await createClient();
  const { error } = await supabase.from("home_logs").insert(rows);
  if (error) return { ok: false, error: "保存できませんでした" };
  await logEvent("home_log", "parent", { family: ctx.family.id, child: childId, slot: "夕", food: "tonight" }, ids);
  return { ok: true };
}

export async function deleteHomeLog(id: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.from("home_logs").delete().eq("id", id).not("food_id", "is", null);
  return error ? { ok: false, error: "消せませんでした" } : { ok: true };
}

/** 写真（Storage home-photos に上げたあと）を記録する。同じ子・日・時間帯・前後の古い写真は消す */
export async function saveHomePhoto(childId: string, date: string, slot: string, kind: "before" | "after", path: string): Promise<Result> {
  if (!isDate(date) || !SLOTS.includes(slot as (typeof SLOTS)[number]) || !["before", "after"].includes(kind) || !path.startsWith(`${childId}/${date}/`))
    return { ok: false, error: "入力が正しくありません" };
  const { ctx, ids } = await ctxFor(childId);
  const supabase = await createClient();
  const { data: old } = await supabase.from("home_logs").select("id,photo_path").eq("child_id", childId).eq("date", date).eq("slot", slot).eq("photo_kind", kind);
  const { error } = await supabase.from("home_logs").insert({ child_id: childId, date, slot, photo_path: path, photo_kind: kind, amount: 0, created_by: ctx.userId });
  if (error) return { ok: false, error: "保存できませんでした" };
  if (old?.length) {
    await supabase.from("home_logs").delete().in("id", old.map((o) => o.id));
    const paths = old.map((o) => o.photo_path).filter((p): p is string => !!p && p !== path);
    if (paths.length) await supabase.storage.from("home-photos").remove(paths);
  }
  await logEvent("home_photo", "parent", { family: ctx.family.id, child: childId, slot, kind }, ids);
  return { ok: true };
}

export async function deleteHomePhoto(childId: string, date: string, slot: string, kind: "before" | "after"): Promise<Result> {
  await ctxFor(childId);
  const supabase = await createClient();
  const { data: old } = await supabase.from("home_logs").select("id,photo_path").eq("child_id", childId).eq("date", date).eq("slot", slot).eq("photo_kind", kind);
  if (!old?.length) return { ok: true };
  const { error } = await supabase.from("home_logs").delete().in("id", old.map((o) => o.id));
  if (error) return { ok: false, error: "消せませんでした" };
  const paths = old.map((o) => o.photo_path).filter((p): p is string => !!p);
  if (paths.length) await supabase.storage.from("home-photos").remove(paths);
  return { ok: true };
}
