import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role =
  | { kind: "admin"; userId: string }
  | { kind: "staff"; userId: string; staff: { id: string; name: string; role: "admin" | "staff"; facility_id: string; tutorial_done: boolean } }
  | { kind: "parent"; userId: string; familyIds: string[] }
  | { kind: "none"; userId: string }
  | null;

/** ログイン中の人の役割を調べる（1回の表示の中では結果を使い回す） */
export const getRole = cache(async (): Promise<Role> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (!sub) return null;
  const user = { id: sub };
  const [{ data: admin }, { data: staff }, { data: fams }] = await Promise.all([
    supabase.from("app_admins").select("user_id").eq("user_id", user.id).maybeSingle(),
    supabase.from("staff_accounts").select("id,name,role,facility_id,tutorial_done").eq("user_id", user.id).eq("active", true).maybeSingle(),
    supabase.from("family_members").select("family_id").eq("user_id", user.id),
  ]);
  if (admin) return { kind: "admin", userId: user.id };
  if (staff) return { kind: "staff", userId: user.id, staff };
  if (fams && fams.length) return { kind: "parent", userId: user.id, familyIds: fams.map((f) => f.family_id) };
  return { kind: "none", userId: user.id };
});

export async function requireStaff() {
  const r = await getRole();
  if (r?.kind !== "staff") redirect("/staff/login");
  return r;
}
export async function requireAdmin() {
  const r = await getRole();
  if (r?.kind !== "admin") redirect("/admin/login");
  return r;
}
export async function requireParent() {
  const r = await getRole();
  if (!r) redirect("/login");
  if (r.kind === "none") redirect("/join");
  if (r.kind !== "parent") redirect("/login");
  return r;
}
