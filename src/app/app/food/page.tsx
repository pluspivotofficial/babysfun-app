import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SubHeader, TabBar } from "@/components/parent/Shell";
import { callOf, needsFoodCheck, qs } from "@/components/parent/home/helpers";
import { kidIndex, loadDay, type SP } from "@/components/parent/home/load";
import Loading from "@/components/parent/home/Loading";
import Track from "@/components/parent/home/Track";
import { createClient } from "@/lib/supabase/server";
import { loadChecks, loadMaster } from "@/lib/parent/foodcheck";
import FoodCheck from "./FoodCheck";

export const metadata = { title: "食材チェック｜おうちごはん" };

export default function FoodPage({ searchParams }: { searchParams: SP }) {
  return <Suspense fallback={<Loading />}><Food searchParams={searchParams} /></Suspense>;
}

/** 0歳クラスの子の食材チェック（献立Labo の食材マスタ） */
async function Food({ searchParams }: { searchParams: SP }) {
  const { ctx, sp, date, dateQ } = await loadDay(searchParams);
  const kids = ctx.children;
  const ok = (i: number) => !!kids[i] && needsFoodCheck(kids[i], ctx.facility);
  let ki = kidIndex(sp, kids);
  if (!ok(ki)) ki = kids.findIndex((_, i) => ok(i));
  if (ki < 0) redirect("/app" + (dateQ ? "?" + dateQ : ""));
  const k = kids[ki];
  const master = ctx.facility.food_master!;
  const db = await createClient();
  const [foods, checks] = await Promise.all([loadMaster(db, master), loadChecks(db, master, [k.id])]);
  const q = qs({ kid: ki || undefined, date: dateQ ? date : undefined });
  return (
    <>
      <SubHeader title={`${callOf(k)}の食材チェック`} back={"/app" + q} />
      <main className="content" style={{ background: "var(--cream)", paddingTop: 12 }}>
        <section className="card" style={{ border: "2px solid var(--orange)", gap: 8 }}>
          <span className="chip y" style={{ alignSelf: "flex-start" }}>{k.className || "0歳クラス"}</span>
          <h2 style={{ fontSize: 15, lineHeight: 1.5 }}>はじめての食材は、まずおうちで</h2>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.7, color: "var(--sub2)" }}>
            おうちで食べて問題がなかった食材をタップして「食べた」にしてください。園では、おうちで食べたことのある食材から給食に使います。
          </p>
          <ol style={{ margin: 0, paddingLeft: 20, fontSize: 13, lineHeight: 1.8 }}>
            <li>段階（初期・中期…）をえらぶ</li>
            <li>食べた食材をタップ（もう一度タップで取り消し）</li>
            <li>様子が気になったら「最近おうちで食べた食材」で選ぶ</li>
          </ol>
          {k.allergies.length > 0 && <span className="chip al" style={{ alignSelf: "flex-start" }}>{k.allergies.join("・")} 除去中</span>}
        </section>
        <FoodCheck key={k.id} childId={k.id} call={callOf(k)} foods={foods} initial={checks.get(k.id) ?? []} allergies={k.allergies} nurseryStage={k.stage} />
      </main>
      <TabBar active="home" kid={ki} extra={dateQ} />
      <Track key="track" screen="food" familyId={ctx.family.id} facilityId={ctx.family.facility_id} />
    </>
  );
}
