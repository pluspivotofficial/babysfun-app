import { Suspense } from "react";
import { io } from "next/cache";
import { SubHeader, TabBar } from "@/components/parent/Shell";
import Loading from "@/components/parent/home/Loading";
import Track from "@/components/parent/home/Track";
import type { SP } from "@/components/parent/home/load";
import { loadFamily } from "@/lib/parent/load";
import { createClient } from "@/lib/supabase/server";
import Settings from "./Settings";

export const metadata = { title: "設定｜おうちごはん" };

export default function SettingsPage({ searchParams }: { searchParams: SP }) {
  return <Suspense fallback={<Loading />}><Inner searchParams={searchParams} /></Suspense>;
}

async function Inner({ searchParams }: { searchParams: SP }) {
  await io();
  const sp = await searchParams;
  const ctx = await loadFamily();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const date = typeof sp.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : "";
  const home = "/app" + (date ? `?date=${date}` : "");
  return (
    <>
      <SubHeader title="設定" back={home} />
      <Settings homeStyle={(ctx.prefs.homeStyle as string) ?? null} big={!!ctx.prefs.big} consent={ctx.consent} inviteCode={ctx.family.invite_code}
        last={ctx.family.last_name} email={user?.email ?? ""} homeHref={home} />
      <TabBar active="home" extra={date ? `date=${date}` : ""} />
      <Track key="track" screen="settings" familyId={ctx.family.id} facilityId={ctx.family.facility_id} />
    </>
  );
}
