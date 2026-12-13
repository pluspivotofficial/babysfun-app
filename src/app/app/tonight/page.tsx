import { Suspense } from "react";
import { io } from "next/cache";
import { Loading } from "@/components/parent/b/Loading";
import { loadFamily } from "@/lib/parent/load";
import { pickDate } from "@/lib/dates";
import { typeLabel } from "@/lib/parent/labels";
import { SubHeader, TabBar } from "@/components/parent/Shell";
import { ScreenView } from "@/components/parent/b/ScreenView";
import { AddToShop } from "@/components/parent/b/AddToShop";
import { headcount, kidLite, loadTonight } from "@/lib/parent/b/data";
import { memberHow } from "@/lib/parent/b/plan";

export const metadata = { title: "今夜の1品" };

export default function TonightPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <Suspense fallback={<Loading />}><Inner searchParams={searchParams} /></Suspense>;
}

async function Inner({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await io();
  const sp = await searchParams;
  const ctx = await loadFamily();
  const date = pickDate(sp.date);
  const { pick, allergies } = await loadTonight(ctx, date);
  const n = headcount(ctx);
  const dq = sp.date ? `?date=${sp.date}` : "";
  const screen = <ScreenView screen="tonight" familyId={ctx.family.id} facilityId={ctx.family.facility_id} />;
  if (!pick) {
    return (
      <>
        <SubHeader title="今夜の1品" />
        <main className="content">
          {screen}
          <section className="card">
            <h2>今夜おすすめできる1品が見つかりませんでした</h2>
            <p className="p">ご家族のアレルギー（{allergies.join("・") || "なし"}）と離乳食の段階に合う料理が、いまの候補にありません。作り置きプランもご覧ください。</p>
          </section>
        </main>
        <TabBar active="home" />
      </>
    );
  }
  const t = pick.dish;
  const members = [{ label: "大人", k: null }, ...ctx.children.map((k) => ({ label: `${k.call_name}（${typeLabel(k)}）`, k: kidLite(k) }))];
  return (
    <>
      <SubHeader title="今夜の1品" />
      {screen}
      <div className="photo" style={{ height: 190, borderRadius: 0 }}>料理写真</div>
      <main className="content" style={{ paddingTop: 16 }}>
        <div className="chips">
          <span className="chip c">{t.kind}</span><span className="chip c">{t.time}</span>
          {allergies.length > 0 && <span className="chip ok">{allergies.join("・")}除去に対応</span>}
        </div>
        <h2 style={{ margin: 0, fontSize: 22 }}>{t.name}</h2>
        {allergies.length > 0 && <span className="muted" style={{ fontSize: 11 }}>しょうゆなど調味料の原材料は、お使いの商品の表示をご確認ください。</span>}
        <p className="p" style={{ fontSize: 13, color: "#444" }}>{pick.reason}</p>
        <section className="card" style={{ gap: 10 }}>
          <h2>{ctx.family.last_name}さんちの取り分け</h2>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {members.map((m) => (
              <div key={m.label} style={{ borderTop: "1px solid #F2F3F5", padding: "10px 0", display: "flex", flexDirection: "column", gap: 4 }}>
                <b style={{ fontSize: 14 }}>{m.label}</b>
                <span style={{ fontSize: 13, lineHeight: 1.6, color: "#444" }}>{memberHow(t, m.k)}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="card">
          <div className="row" style={{ alignItems: "baseline" }}><h2>材料</h2><span className="muted">大人{n.adults}人＋子ども{n.kids}人分</span></div>
          <ul className="ing">{t.ing.map(([a, b]) => <li key={a}><span>{a}</span><span>{b}</span></li>)}</ul>
        </section>
        <section className="card">
          <h2>作り方</h2>
          <ol className="steps">{t.steps.map((x, i) => <li key={i}><span className="num">{i + 1}</span><span>{x}</span></li>)}</ol>
        </section>
        <AddToShop date={date} source={t.name} items={t.ing.filter(([a]) => !a.startsWith("大人用"))} shopHref={`/app/shop${dq ? dq + "&" : "?"}added=1`} />
      </main>
      <TabBar active="home" />
    </>
  );
}
