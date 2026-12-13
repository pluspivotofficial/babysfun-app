import { Suspense } from "react";
import { io } from "next/cache";
import { Loading } from "@/components/parent/b/Loading";
import Link from "next/link";
import CONTENT from "@/lib/content";
import { loadFamily } from "@/lib/parent/load";
import { allAllergy } from "@/lib/parent/labels";
import { pickDate, todayJST } from "@/lib/dates";
import { IconInfo } from "@/components/icons";
import { SubHeader, TabBar } from "@/components/parent/Shell";
import { ScreenView } from "@/components/parent/b/ScreenView";
import { AddToShop } from "@/components/parent/b/AddToShop";
import { loadMenuItems } from "@/lib/parent/record";
import { headcount } from "@/lib/parent/b/data";
import { enrecAmount, mdw } from "@/lib/parent/b/plan";

export const metadata = { title: "園の作り方" };

type EnRec = { ing: [string, number, number, number][]; subs: Record<string, string>; steps: string[] };
const ENREC = CONTENT.ENREC as Record<string, EnRec>;

export default function EnRecipePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <Suspense fallback={<Loading />}><Inner searchParams={searchParams} /></Suspense>;
}

async function Inner({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await io();
  const sp = await searchParams;
  const ctx = await loadFamily();
  const date = pickDate(sp.date);
  const items = await loadMenuItems(ctx.family.facility_id, date, date);
  const served = [...new Set(items.map((i) => i.name))];
  // ?dish= があればその料理、なければその日の献立にある最初の園レシピ
  const name = sp.dish && ENREC[sp.dish] ? sp.dish : served.find((x) => ENREC[x]);
  const n = headcount(ctx);
  const dq = sp.date ? `?date=${sp.date}` : "";
  const screen = <ScreenView screen="enrecipe" familyId={ctx.family.id} facilityId={ctx.family.facility_id} />;
  if (!name) {
    return (
      <>
        <SubHeader title="園の作り方" />
        <main className="content">
          {screen}
          <section className="card">
            <h2>この料理の作り方は、まだ届いていません</h2>
            <p className="p">献立Laboから園のレシピが届いた料理だけ、ご家族の人数で分量を計算して表示します。</p>
            <Link className="btn sm ghost" href={`/app/from${dq}`}>毎日の給食を見る</Link>
          </section>
        </main>
        <TabBar active="home" />
      </>
    );
  }
  const r = ENREC[name];
  const al = allAllergy(ctx.children);
  const subs = Object.entries(r.subs).filter(([a]) => al.includes(a));
  const onDay = served.includes(name);
  const amounts = r.ing.map((row) => [row[0], `${enrecAmount(row, { infant: n.infant, toddler: n.toddler, adults: n.adults })}g`] as [string, string]);
  return (
    <>
      <SubHeader title="園の作り方" />
      {screen}
      <div className="photo" style={{ height: 170, borderRadius: 0 }}>{onDay ? "給食の写真" : "料理写真"}</div>
      <main className="content" style={{ paddingTop: 16 }}>
        <div className="chips">
          {onDay && <span className="chip y">{date === todayJST() ? "今日の給食" : "この日の給食"}</span>}
          {onDay && <span className="chip c">{mdw(date)}</span>}
        </div>
        <h2 style={{ margin: 0, fontSize: 20, lineHeight: 1.4 }}>{name}</h2>
        <p className="p" style={{ fontSize: 13, color: "#444" }}>「おいしかった！」と言われたら、園と同じ配合でおうちでも。献立Laboの園のレシピを、{ctx.family.last_name}さんちの人数に計算しています。</p>
        {subs.length > 0 && <div className="alert"><IconInfo /><span>除去食の置き換え：{subs.map(([, x]) => x).join("、")}</span></div>}
        <section className="card">
          <div className="row" style={{ alignItems: "baseline" }}><h2>材料</h2><span className="muted">大人{n.adults}人＋子ども{n.infant + n.toddler}人分</span></div>
          <ul className="ing">{amounts.map(([a, b]) => <li key={a}><span>{a}</span><span>{b}</span></li>)}</ul>
          <span className="muted" style={{ fontSize: 11 }}>園の1人分：1〜2歳・3〜5歳・大人の量から計算（0歳の離乳食分は別に取り分け）</span>
        </section>
        <section className="card"><h2>作り方</h2><ol className="steps">{r.steps.map((x, i) => <li key={i}><span className="num">{i + 1}</span><span>{x}</span></li>)}</ol></section>
        <AddToShop date={date} source={name} items={amounts} shopHref={`/app/shop${dq ? dq + "&" : "?"}added=1`} />
      </main>
      <TabBar active="home" />
    </>
  );
}
