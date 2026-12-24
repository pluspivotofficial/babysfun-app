import { Suspense } from "react";
import { io } from "next/cache";
import { Loading } from "@/components/parent/b/Loading";
import Link from "next/link";
import { loadFamily } from "@/lib/parent/load";
import { SubHeader, TabBar } from "@/components/parent/Shell";
import { ScreenView } from "@/components/parent/b/ScreenView";
import { needsFoodCheck } from "@/components/parent/home/helpers";

export const metadata = { title: "離乳食・幼児食の豆知識" };

export default function ShokuikuPage() {
  return <Suspense fallback={<Loading />}><Inner /></Suspense>;
}

async function Inner() {
  await io();
  const ctx = await loadFamily();
  const bi = ctx.children.findIndex((k) => k.type === "baby");
  const b = bi >= 0 ? ctx.children[bi] : null;
  const st = b ? b.home_stage ?? b.stage : null;
  return (
    <>
      <SubHeader title="離乳食・幼児食の豆知識" />
      <main className="content">
        <ScreenView screen="shokuiku" familyId={ctx.family.id} facilityId={ctx.family.facility_id} />
        {b ? (
          <section className="card" style={{ gap: 8 }}>
            <span className="chip ok" style={{ alignSelf: "flex-start" }}>離乳食の豆知識</span>
            <h2>来週はじめての「しらす」は塩抜きしてから</h2>
            <p className="p" style={{ color: "#444" }}>しらすは塩分が多いので、熱湯をかけるか、さっとゆでて塩抜きしてから使います。{b.call_name}（{st}）は、{st === "中期" ? "すりつぶしておかゆに混ぜる" : st === "完了期" ? "軟飯やおやきに混ぜる" : "刻んでおかゆや野菜と混ぜる"}のがおすすめです。</p>
            {needsFoodCheck(b, ctx.facility) && <Link className="btn sm ghost" href={`/app/food?kid=${bi}`} style={{ alignSelf: "flex-start", minHeight: 44 }}>食材チェックへ</Link>}
          </section>
        ) : (
          <section className="card" style={{ gap: 8 }}>
            <span className="chip ok" style={{ alignSelf: "flex-start" }}>1〜2歳の豆知識</span>
            <h2>手づかみ食べは「自分で食べたい」のサイン</h2>
            <p className="p" style={{ color: "#444" }}>スティック状の野菜や小さなおにぎりにすると、つかみやすくなります。汚れても大丈夫な日をつくるのがコツです。</p>
          </section>
        )}
        <section className="card" style={{ gap: 8 }}>
          <span className="chip ok" style={{ alignSelf: "flex-start" }}>栄養士コラム</span>
          <h2>寒くなる季節の水分補給</h2>
          <p className="p" style={{ fontSize: 13, color: "#444" }}>冬は汗をかかないので水分をとる量が減りがちです。スープやみそ汁でも水分がとれます。</p>
        </section>
        <section className="card" style={{ gap: 8 }}>
          <span className="chip ok" style={{ alignSelf: "flex-start" }}>栄養士コラム</span>
          <h2>1〜2歳の朝ごはん、パンが続くときは</h2>
          <p className="p" style={{ fontSize: 13, color: "#444" }}>パンの日はきなこやチーズ、果物を添えると、たんぱく質やビタミンを足せます。</p>
        </section>
      </main>
      <TabBar active="home" />
    </>
  );
}
