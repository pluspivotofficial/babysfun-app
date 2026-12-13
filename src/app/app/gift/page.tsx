import { Suspense } from "react";
import { io } from "next/cache";
import { Loading } from "@/components/parent/b/Loading";
import { loadFamily } from "@/lib/parent/load";
import { ageLabel } from "@/lib/domain/age";
import { TabBar } from "@/components/parent/Shell";
import { ScreenView } from "@/components/parent/b/ScreenView";
import { GiftSurvey, OfferButton } from "./GiftSurvey";

export const metadata = { title: "プレゼント" };

// どこからもリンクしていない（/app/gift で直接だけ開ける）。回答は保存しない。
export default function GiftPage() {
  return <Suspense fallback={<Loading />}><Inner /></Suspense>;
}

async function Inner() {
  await io();
  const ctx = await loadFamily();
  const offers = ctx.children.flatMap((k) =>
    k.type === "baby" ? [{ who: `${k.call_name}（離乳食期）向け`, t: k.allergies.includes("卵") ? "卵不使用ベビーフードのモニター募集" : "ベビーフードのモニター募集" }]
      : k.type === "toddler" ? [{ who: `${k.call_name}（${ageLabel(k)}）向け`, t: k.allergies.includes("乳") ? "乳不使用おやつのお試しクーポン" : "幼児向け調味料のお試しクーポン" }]
        : []);
  return (
    <>
      <header className="hdr"><div><h1>プレゼント</h1><small style={{ margin: "4px 0 0" }}>アンケートやモニターに参加して、サンプルをもらおう</small></div></header>
      <main className="content">
        <ScreenView screen="gift" familyId={ctx.family.id} facilityId={ctx.family.facility_id} />
        <GiftSurvey />
        {offers.length > 0 && <h2 style={{ margin: "0 4px", fontSize: 16 }}>{ctx.family.last_name}さんちにおすすめ</h2>}
        {offers.map((o) => <OfferButton key={o.t + o.who} who={o.who} title={o.t} />)}
        <p className="muted" style={{ margin: "0 4px", fontSize: 11, lineHeight: 1.6 }}>掲載している企画は、baby&apos;s fun!と園が確認したものだけです。回答内容はお子さまが特定されない形でメーカーに共有されます。</p>
      </main>
      <TabBar active={null} />
    </>
  );
}
