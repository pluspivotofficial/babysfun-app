import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SubHeader, TabBar } from "@/components/parent/Shell";
import { callOf, foodGroups, homeStage, qs } from "@/components/parent/home/helpers";
import { kidIndex, loadDay, type SP } from "@/components/parent/home/load";
import Loading from "@/components/parent/home/Loading";
import Track from "@/components/parent/home/Track";
import { createClient } from "@/lib/supabase/server";
import FoodCheck, { type Tried } from "./FoodCheck";

export const metadata = { title: "食材チェック｜おうちごはん" };

export default function FoodPage({ searchParams }: { searchParams: SP }) {
  return <Suspense fallback={<Loading />}><Food searchParams={searchParams} /></Suspense>;
}

const GUIDE: Record<string, [string, string, string]> = {
  中期: ["中期（7〜8か月）の目安", "かたさ：舌でつぶせるかたさ（豆腐くらい）", "大きさ：2〜3mm角のみじん切りが目安"],
  後期: ["後期（9〜11か月）の目安", "かたさ：歯ぐきでつぶせるかたさ（バナナくらい）", "大きさ：5〜8mm角が目安"],
  完了期: ["完了期（12〜18か月）の目安", "かたさ：歯ぐきでかめるかたさ（肉だんごくらい）", "大きさ：1cm角くらい・手づかみ食べも"],
};

async function Food({ searchParams }: { searchParams: SP }) {
  const { ctx, sp, date, dateQ } = await loadDay(searchParams);
  const kids = ctx.children;
  let ki = kidIndex(sp, kids);
  if (kids[ki]?.type !== "baby") ki = kids.findIndex((c) => c.type === "baby");
  if (ki < 0) redirect("/app" + (dateQ ? "?" + dateQ : ""));
  const k = kids[ki];
  const stage = homeStage(k);
  const supabase = await createClient();
  const { data } = await supabase.from("food_checks").select("food_key,label,tried_on,reaction,memo,picked").eq("child_id", k.id)
    .order("tried_on", { ascending: false }).order("updated_at", { ascending: false });
  const tried: Tried[] = (data ?? []).map((r) => ({ key: r.food_key, label: r.label, date: r.tried_on, reaction: r.reaction, memo: r.memo ?? "", picked: !!r.picked }));
  const g = GUIDE[stage] ?? GUIDE["中期"];
  const q = qs({ kid: ki || undefined, date: dateQ ? date : undefined });
  const box = (l: string, v: string) => (
    <div style={{ display: "flex", border: "1px solid var(--line2)", borderRadius: 8, overflow: "hidden" }}><span style={{ background: "var(--gray)", padding: "8px 10px", color: "var(--sub)" }}>{l}</span><b style={{ padding: "8px 10px" }}>{v}</b></div>
  );
  return (
    <>
      <SubHeader title={`${callOf(k)}の食材チェック`} back={"/app/daily" + q} />
      <main className="content" style={{ background: "var(--cream)", paddingTop: 12 }}>
        <section className="card" style={{ border: "2px solid var(--orange)", gap: 10 }}>
          <h2 style={{ fontSize: 14 }}>現在の提供情報</h2>
          <div className="grid2" style={{ gap: 8, fontSize: 13 }}>{box("園の提供", k.stage ?? "—")}{box("おうち", stage)}</div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.6, color: "var(--sub2)" }}>おうちで食べた食材がそろうと、園でも次の段階の献立に進めます。</p>
        </section>
        <FoodCheck key={k.id} childId={k.id} stage={stage} groups={foodGroups(k)} initial={tried}
          guide={<div style={{ background: "var(--gray)", borderRadius: 12, padding: "12px 14px", fontSize: 13, lineHeight: 1.6, display: "flex", flexDirection: "column", gap: 2 }}><b>{g[0]}</b><span>{g[1]}</span><span>{g[2]}</span></div>} />
      </main>
      <TabBar active="home" kid={ki} extra={dateQ} />
      <Track key="track" screen="food" familyId={ctx.family.id} facilityId={ctx.family.facility_id} />
    </>
  );
}
