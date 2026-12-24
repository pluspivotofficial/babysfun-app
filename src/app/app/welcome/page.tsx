import { Suspense } from "react";
import Loading from "@/components/parent/home/Loading";
import { io } from "next/cache";
import { loadFamily } from "@/lib/parent/load";
import { callOf, needsFoodCheck } from "@/components/parent/home/helpers";
import Track from "@/components/parent/home/Track";
import Welcome from "./Welcome";

export const metadata = { title: "ようこそ｜おうちごはん" };

// 初回：ホームの形を選ぶ（タブバーは出さない）
export default function WelcomePage() {
  return <Suspense fallback={<Loading />}><Inner /></Suspense>;
}

async function Inner() {
  await io();
  const ctx = await loadFamily();
  const kids = ctx.children;
  return (
    <>
      <Welcome
        school={ctx.facility.name}
        last={ctx.family.last_name}
        calls={kids.map(callOf)}
        babies={kids.filter((k) => needsFoodCheck(k, ctx.facility)).map(callOf)}
        big={!!ctx.prefs.big}
      />
      <Track screen="welcome" familyId={ctx.family.id} facilityId={ctx.family.facility_id} />
    </>
  );
}
