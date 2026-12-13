"use server";
import { createClient } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { getRole } from "@/lib/auth/roles";

type Ids = { family_id: string; facility_id: string };

async function seen(type: string, familyId: string, match: Record<string, unknown> = {}) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("parent_event_seen", { p_type: type, p_family: familyId, p_match: match });
  return !!data;
}

/** アプリを開いたとき（ブラウザのセッションごとに1回）。その家族で初めてなら first:true */
export async function trackAppOpen(ids: Ids) {
  const role = await getRole();
  if (role?.kind !== "parent" || !role.familyIds.includes(ids.family_id)) return;
  const first = !(await seen("app_open", ids.family_id));
  await logEvent("app_open", "parent", { family: ids.family_id, first }, ids);
}

/** 画面を開いたとき（1回） */
export async function trackScreen(screen: string, ids: Ids, extra: Record<string, unknown> = {}) {
  await logEvent("screen_view", "parent", { family: ids.family_id, screen, ...extra }, ids);
}

/** 配信済みの記録がある子が表示されたとき。家族・子・日付ごとに1回 */
export async function trackRecordView(childIds: string[], date: string, ids: Ids) {
  for (const child of childIds) {
    if (await seen("record_view", ids.family_id, { child, date })) continue;
    await logEvent("record_view", "parent", { family: ids.family_id, child, date }, ids);
  }
}
