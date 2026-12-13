import "server-only";
import { createClient } from "@/lib/supabase/server";

/** 自分の家族の子か確かめて、家族・園のidを返す（RLS で他の家族の子は読めない） */
export async function childIds(childId: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: c } = await supabase.from("children").select("id,family_id,facility_id,allergies").eq("id", childId).maybeSingle();
  if (!user || !c?.family_id) return null;
  return { supabase, userId: user.id, childId: c.id as string, familyId: c.family_id as string, facilityId: c.facility_id as string, allergies: (c.allergies ?? []) as string[] };
}
