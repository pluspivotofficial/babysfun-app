import { Suspense } from "react";
import { io } from "next/cache";
import { Loading } from "@/components/parent/b/Loading";
import Link from "next/link";
import { loadFamily } from "@/lib/parent/load";
import { recordable } from "@/lib/parent/labels";
import { pickDate } from "@/lib/dates";
import { NUTS, NUT_TIPS, TARGET, nutStatus, richFoods, summarize, type NutKey } from "@/lib/domain/nutrition";
import { loadMenuItems, loadRecord } from "@/lib/parent/record";
import { SubHeader, TabBar } from "@/components/parent/Shell";
import { KidTabs } from "@/components/parent/b/KidTabs";
import { ScreenView } from "@/components/parent/b/ScreenView";
import { loadFoods, loadHistory, nutChild, pickRecordKid } from "@/lib/parent/b/data";
import { NutriChart, NutriView } from "./NutriChart";
import s from "@/components/parent/b/b.module.css";

export const metadata = { title: "栄養レポート" };
const PERIODS = [7, 30] as const;

export default function NutriPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <Suspense fallback={<Loading />}><Inner searchParams={searchParams} /></Suspense>;
}

async function Inner({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await io();
  const sp = await searchParams;
  const ctx = await loadFamily();
  const date = pickDate(sp.date);
  const picked = pickRecordKid(ctx.children, sp.kid);
  const screen = <ScreenView screen="nutri" familyId={ctx.family.id} facilityId={ctx.family.facility_id} />;
  if (!picked) {
    return (
      <>
        <SubHeader title="栄養レポート" />
        <main className="content">
          {screen}
          <section className="card">
            <h2>栄養レポートは準備中です</h2>
            <p className="p">栄養レポートは、いまは0〜2歳のお子さまが対象です。3〜5歳のお子さまは、献立表で給食の栄養価をご覧いただけます。</p>
            <Link className="btn sm ghost" href="/app/from?tab=menu">献立表を見る</Link>
          </section>
        </main>
        <TabBar active="home" />
      </>
    );
  }
  const { child, index } = picked;
  const per = sp.per === "30" ? 30 : 7;
  const nk: NutKey = NUTS.some((x) => x.k === sp.nut) ? (sp.nut as NutKey) : "fe";
  const tgt = TARGET[child.type === "baby" ? "baby" : "infant"];
  const foods = await loadFoods();
  const [h, items] = await Promise.all([loadHistory(child, date, per, foods), loadMenuItems(child.facility_id, date, date)]);
  const rec = await loadRecord(child, date, items);
  const sum = summarize(h, tgt);
  const nn = NUTS.find((x) => x.k === nk)!;
  const low = sum.low;
  const lowN = low ? NUTS.find((x) => x.k === low.k)! : null;
  const sugg = low && low.r < 0.9 ? richFoods(nutChild(child), low.k, 3, foods) : [];
  const left = rec?.left ?? [];
  const href = (o: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const base = { date: sp.date, kid: String(index), per: per === 7 ? undefined : String(per), nut: nk === "fe" ? undefined : nk, ...o };
    for (const [k, v] of Object.entries(base)) if (v) p.set(k, v);
    return `/app/nutri?${p.toString()}`;
  };
  const r1 = (v: number) => Math.round(v * 10) / 10;

  return (
    <>
      <SubHeader title={`${child.call_name}の栄養レポート`} />
      <main className="content">
        {screen}
        <NutriView familyId={ctx.family.id} facilityId={ctx.family.facility_id} childId={child.id} nut={nk} />
        <KidTabs kids={ctx.children} show={recordable} current={index} basePath="/app/nutri" query={{ date: sp.date, per: sp.per, nut: sp.nut }} />

        <section className="card" style={{ gap: 10 }}>
          <div className="row">
            <h2>{per}日間の平均</h2>
            <span style={{ display: "flex", gap: 4 }} role="group" aria-label="期間">
              {PERIODS.map((p) => (
                <Link key={p} className={s.perBtn} aria-pressed={per === p} href={href({ per: p === 7 ? undefined : String(p) })} replace scroll={false}
                  style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }}>{p}日</Link>
              ))}
            </span>
          </div>
          {sum.recordedDays === 0 && (
            <div className="alert" role="note"><span>この{per}日間は、園の配信もおうちの記録もありません。記録がある日だけで平均を出します。</span></div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {NUTS.map((x) => {
              const r = sum.ratio[x.k], st = nutStatus(r), on = nk === x.k;
              return (
                <Link key={x.k} className={s.nutRow} aria-pressed={on} href={href({ nut: x.k === "fe" ? undefined : x.k })} replace scroll={false} style={{ textDecoration: "none" }}>
                  <span className="row" style={{ fontSize: 14 }}>
                    <b>{x.n}</b>
                    <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <span style={{ fontSize: 12, color: "#555" }}>{sum.recordedDays ? r1(sum.avg[x.k]) : "—"}/{tgt[x.k]}{x.u}</span>
                      {sum.recordedDays > 0 && <span style={{ color: st.color, fontWeight: 700, fontSize: 12 }}><span aria-hidden>{st.icon} </span>{st.label}</span>}
                    </span>
                  </span>
                  <span className={s.bar} aria-hidden><i style={{ width: `${Math.min(100, r * 100)}%`, background: st.color }} /></span>
                  <span style={{ fontSize: 11, color: "#555" }}>{sum.recordedDays ? `目安の${Math.round(r * 100)}%・うち園で${Math.round(sum.enShare[x.k] * 100)}%` : "記録なし"}</span>
                </Link>
              );
            })}
          </div>
        </section>

        <section className="card" style={{ gap: 8 }}>
          <h2 style={{ fontSize: 15 }}>日ごとの{nn.n}（{nn.u}）</h2>
          <div className={s.legend}>
            <span><i className={s.sw} style={{ background: "#1F7FB8" }} />園</span>
            <span><i className={s.sw} style={{ background: "#E8650A" }} />おうち</span>
            <span><i style={{ width: 14, borderTop: "2px dashed #555", display: "inline-block" }} />1日の目安</span>
            <span><i className={s.sw} style={{ background: "#DDD", height: 3 }} />記録なし</span>
          </div>
          <NutriChart days={h.map((d) => ({ label: d.label, date: d.date, en: d.en?.[nk] ?? 0, home: d.home[nk], recorded: d.recorded }))} target={tgt[nk]} name={nn.n} unit={nn.u} />
        </section>

        <section className="card" style={{ gap: 10, background: "#FFF5D4", boxShadow: "none" }}>
          <span className="chip ok" style={{ alignSelf: "flex-start" }}>栄養士からのひとこと（自動）</span>
          {low && lowN ? (
            <>
              <h2 style={{ lineHeight: 1.5 }}>
                {low.r < 0.9 ? <>{child.call_name}は、この{per}日間<b>{lowN.n}</b>が少なめです</> : <>{child.call_name}は、この{per}日間バランスよく食べられています</>}
              </h2>
              <p className="p">
                {low.r < 0.9 ? NUT_TIPS[low.k] : "今の食べ方を続けてみてください。"}
                {left.length > 0 && `今日は園で${left.join("・")}を残しています。おうちでは同じ食材を、切り方や味付けを変えて出してみるのもおすすめです。`}
              </p>
              {sugg.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <b style={{ fontSize: 13 }}>{child.call_name}が食べられる食材で、{lowN.n}が多いもの</b>
                  {sugg.map((f) => <div key={f.id} className={s.suggest}><span>{f.n}</span><span className="muted">1食分で {r1(f[low.k])}{lowN.u}</span></div>)}
                </div>
              )}
            </>
          ) : (
            <>
              <h2>記録がたまると、足りていない栄養をお知らせします</h2>
              <p className="p">園からの配信と、おうちごはんの記録を合わせて計算します。{left.length > 0 && `今日は園で${left.join("・")}を残しています。`}</p>
            </>
          )}
          <div className="grid2" style={{ gap: 8 }}>
            <Link className="btn sm" href="/app/plan">作り置きプランで補う</Link>
            <Link className="btn sm ghost" href={`/app/homelog?${new URLSearchParams({ ...(sp.date ? { date: sp.date } : {}), kid: String(index) })}`}>おうちごはんを記録</Link>
          </div>
        </section>

        <p className="muted" style={{ margin: "0 4px", fontSize: 11, lineHeight: 1.7 }}>
          栄養は「日本食品標準成分表」をもとにした概算で、目安は「日本人の食事摂取基準」の値です。食事の過不足は1日ではなく数週間〜1か月の平均で見るものです。
          {child.type === "baby" ? "母乳は計算に含めていません。" : ""}
          平均は記録のある日だけで出しています（記録のある日 {sum.recordedDays}日／{per}日。記録のない日は「記録なし」）。おうちの記録がない日は、園の分だけで計算しています。気になることは園の栄養士やかかりつけ医に相談してください。
        </p>
      </main>
      <TabBar active="home" />
    </>
  );
}
