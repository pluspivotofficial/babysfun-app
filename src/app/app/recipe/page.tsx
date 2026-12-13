import { Suspense } from "react";
import { io } from "next/cache";
import { Loading } from "@/components/parent/b/Loading";
import Link from "next/link";
import { loadFamily } from "@/lib/parent/load";
import { typeLabel } from "@/lib/parent/labels";
import { addDays, pickDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { SubHeader, TabBar } from "@/components/parent/Shell";
import { ScreenView } from "@/components/parent/b/ScreenView";
import { AddToShop } from "@/components/parent/b/AddToShop";
import { headcount, kidLite } from "@/lib/parent/b/data";
import { howFor, mdw } from "@/lib/parent/b/plan";

export const metadata = { title: "鶏そぼろ" };

const ING: [string, string][] = [
  ["鶏ひき肉", "300g"], ["しょうゆ", "小さじ2（約11g）"], ["みりん", "小さじ2/3（約4g）"], ["三温糖", "小さじ1強（約4g）"], ["サラダ油", "小さじ2"], ["彩りに：にんじん・いんげん", "各適量"],
];
const STEPS = [
  "にんじんは千切り、いんげんは1.5cmに切ってやわらかく蒸し、しょうゆ少々で下味をつける。",
  "鍋に油・ひき肉・みりん・三温糖・しょうゆを入れてから火にかけ、ほぐしながら中までしっかり火を通す。",
  "冷めたら小分けにして保存。ごはんにのせてそぼろ丼に。",
];

export default function RecipePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <Suspense fallback={<Loading />}><Inner searchParams={searchParams} /></Suspense>;
}

async function Inner({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await io();
  const sp = await searchParams;
  const ctx = await loadFamily();
  const date = pickDate(sp.date);
  const n = headcount(ctx);
  // 園の「そぼろ丼」が出る日（前後2週の近い日）
  const supabase = await createClient();
  const { data: soboro } = await supabase.from("menu_items").select("served_on").eq("facility_id", ctx.family.facility_id).eq("stage", "幼児")
    .like("name", "%そぼろ%").gte("served_on", addDays(date, -14)).lte("served_on", addDays(date, 14)).order("served_on");
  const dates = (soboro ?? []).map((r) => r.served_on as string);
  const enDay = dates.find((d) => d >= date) ?? dates.at(-1);
  const opts = [{ label: "大人", k: null }, ...ctx.children.map((k) => ({ label: `${k.name.replace(/^\S+\s+/, "")} ${typeLabel(k)}`, k: kidLite(k) }))];
  const n0 = Number(sp.tab);
  const tab = Number.isInteger(n0) && n0 >= 0 && n0 < opts.length ? n0 : opts.length - 1; // 最初はいちばん下の子
  const cur = howFor(opts[tab].k);
  const q = (t: number) => { const p = new URLSearchParams(); if (sp.date) p.set("date", sp.date); p.set("tab", String(t)); return `/app/recipe?${p}`; };
  const dq = sp.date ? `?date=${sp.date}` : "";

  return (
    <>
      <SubHeader title="鶏そぼろ" back={`/app/plan${dq}`} />
      <ScreenView screen="recipe" familyId={ctx.family.id} facilityId={ctx.family.facility_id} />
      <div className="photo" style={{ height: 200, borderRadius: 0 }}>料理写真</div>
      <main className="content" style={{ paddingTop: 16 }}>
        <div className="chips"><span className="chip y">園の味</span><span className="chip c">主菜</span><span className="chip c">15分</span><span className="chip ok">冷蔵4日・冷凍2週</span></div>
        <section className="card">
          <h2 style={{ fontSize: 14 }}>{enDay ? `${mdw(enDay)}の` : ""}園の「そぼろ丼」と同じ配合</h2>
          <div className="ratio"><div><span className="muted">しょうゆ</span><b>3</b></div><div><span className="muted">みりん</span><b>1</b></div><div><span className="muted">三温糖</span><b>1</b></div></div>
          <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>園では幼児1人分 鶏ひき肉40gに しょうゆ1.5g・みりん0.5g・三温糖0.5g・油1.0g。献立Laboの配合データから自動計算し、管理栄養士が確認します。</p>
        </section>
        <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>{ctx.family.last_name}さんちの取り分けかた</h2>
          <div className="tabs" role="tablist" aria-label="取り分ける人" style={{ gridTemplateColumns: `repeat(${opts.length},minmax(0,1fr))` }}>
            {opts.map((o, i) => <Link key={i} className="tab" role="tab" aria-selected={i === tab} href={q(i)} replace scroll={false}>{o.label}</Link>)}
          </div>
          <div className="card" style={{ gap: 8 }} role="tabpanel">
            <span style={{ fontSize: 13, fontWeight: 700, color: "#3D6B1E" }}>{cur.when}</span>
            <p className="p">{cur.how}</p>
          </div>
        </section>
        <section className="card">
          <div className="row" style={{ alignItems: "baseline" }}><h2>材料</h2><span className="muted">大人{n.adults}人＋子ども{n.kids}人分</span></div>
          <ul className="ing">{ING.map(([a, b]) => <li key={a}><span>{a}</span><span>{b}</span></li>)}</ul>
        </section>
        <section className="card">
          <h2>作り方</h2>
          <ol className="steps">{STEPS.map((x, i) => <li key={i}><span className="num">{i + 1}</span><span>{x}</span></li>)}</ol>
        </section>
        <AddToShop date={date} source="鶏そぼろ" items={[["鶏ひき肉", "300g"], ["にんじん", "適量"], ["いんげん", "適量"]]} shopHref={`/app/shop${dq ? dq + "&" : "?"}added=1`} />
      </main>
      <TabBar active="plan" />
    </>
  );
}
