"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/roles";
import { logEvent } from "@/lib/events";
import { AI_MODELS } from "../constants";
import type { Res } from "./facilities";

/** 写真のAI解析のモデルを切り替える（settings.ai_model） */
export async function setAiModel(model: string): Promise<Res> {
  await requireAdmin();
  if (!AI_MODELS.some((m) => m.id === model)) return { ok: false, error: "このモデルは選べません" };
  const db = await createClient();
  const { error } = await db.from("settings").upsert({ key: "ai_model", value: model });
  if (error) return { ok: false, error: "保存できませんでした" };
  await logEvent("ai_model_change", "admin", { model });
  revalidatePath("/admin", "layout");
  return { ok: true };
}
