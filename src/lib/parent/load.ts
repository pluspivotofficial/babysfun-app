import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { requireParent } from "@/lib/auth/roles";
import type { Child, ClassRow, Facility } from "@/lib/domain/types";

export interface FamilyCtx {
  userId: string;
  family: { id: string; last_name: string; adults: number; facility_id: string; invite_code: string };
  facility: Facility;
  children: (Child & { className: string; classAge: string })[];
  prefs: { homeStyle?: string; big?: boolean; [k: string]: unknown };
  consent: boolean;
}

/** ログイン中の保護者の家族・子ども・園をまとめて読む（1リクエストで1回） */
export const loadFamily = cache(async (): Promise<FamilyCtx> => {
  const role = await requireParent();
  const supabase = await createClient();
  const familyId = role.familyIds[0];
  const [{ data: family }, { data: kids }, { data: member }] = await Promise.all([
    supabase.from("families").select("id,last_name,adults,facility_id,invite_code").eq("id", familyId).single(),
    supabase.from("children").select("*").eq("family_id", familyId).eq("active", true).order("birth_date", { ascending: true }),
    supabase.from("family_members").select("prefs,consent_at").eq("family_id", familyId).eq("user_id", role.userId).single(),
  ]);
  if (!family) throw new Error("家族の情報が読めませんでした");
  const [{ data: facility }, { data: classes }] = await Promise.all([
    supabase.from("facilities").select("*").eq("id", family.facility_id).single(),
    supabase.from("classes").select("*").eq("facility_id", family.facility_id),
  ]);
  const cmap = new Map((classes as ClassRow[] | null ?? []).map((c) => [c.id, c]));
  // 上の子から（生年月日が早い順）
  const children = ((kids ?? []) as Child[]).map((k) => {
    const c = k.class_id ? cmap.get(k.class_id) : undefined;
    return { ...k, className: c?.name ?? "", classAge: c?.age_label ?? "" };
  });
  return { userId: role.userId, family, facility: facility as Facility, children, prefs: (member?.prefs ?? {}) as FamilyCtx["prefs"], consent: !!member?.consent_at };
});

/** ?kid=N の子（範囲外は0） */
export function pickKid<T>(children: T[], kid: string | string[] | undefined): { index: number; child: T | undefined } {
  const n = Number(Array.isArray(kid) ? kid[0] : kid);
  const index = Number.isInteger(n) && n >= 0 && n < children.length ? n : 0;
  return { index, child: children[index] };
}
