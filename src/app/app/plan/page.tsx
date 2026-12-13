import { Suspense } from "react";
import { io } from "next/cache";
import { Loading } from "@/components/parent/b/Loading";
import Link from "next/link";
import { loadFamily } from "@/lib/parent/load";
import { allAllergy, typeLabel } from "@/lib/parent/labels";
import { pickDate } from "@/lib/dates";
import { IconChev, IconInfo } from "@/components/icons";
import { SubHeader, TabBar } from "@/components/parent/Shell";
import { ScreenView } from "@/components/parent/b/ScreenView";
import { loadMenuDays } from "@/lib/parent/record";
import { headcount, loadPlanMode } from "@/lib/parent/b/data";
import { planDates, planDishes, planLead, supplement } from "@/lib/parent/b/plan";
import { PlanTabs } from "./PlanTabs";
import { ScheduleButton } from "./ScheduleButton";
import s from "@/components/parent/b/b.module.css";

export const metadata = { title: "作り置きプラン" };

export default function PlanPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <Suspense fallback={<Loading />}><Inner searchParams={searchParams} /></Suspense>;
}

async function Inner({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await io();
  const sp = await searchParams;
  const ctx = await loadFamily();
  const date = pickDate(sp.date);
  const pd = planDates(date);
  const [mode, nextWeek] = await Promise.all([loadPlanMode(ctx.family.id, pd.weekStart), loadMenuDays(ctx.family.facility_id, pd.weekStart, pd.weekEnd)]);
  const al = allAllergy(ctx.children);
  const n = headcount(ctx);
  const dishes = planDishes(mode, al);
  const sup = supplement(nextWeek);
  const alKids = ctx.children.filter((k) => k.allergies.length);
  const dq = sp.date ? `?date=${sp.date}` : "";
  const members = [{ n: "大人", s: `${n.adults}人`, bg: "#F2F3F5" }, ...ctx.children.map((k) => ({ n: k.name.replace(/^\S+\s+/, ""), s: typeLabel(k), bg: k.type === "baby" ? "#FFD239" : "#FFF5D4" }))];
  const light = mode === "light";

  return (
    <>
      <SubHeader title={`${ctx.family.last_name}さんちの作り置きプラン`} />
      <main className="content">
        <ScreenView screen="plan" familyId={ctx.family.id} facilityId={ctx.family.facility_id} />
        <p className="p" style={{ fontSize: 13, color: "#444", margin: "0 4px" }}>{planLead(pd)}</p>
        <section className="card">
          <h2 style={{ fontSize: 14 }}>1回の調理で、家族全員分に取り分け</h2>
          <div className={s.members} style={{ gridTemplateColumns: `repeat(${members.length},minmax(0,1fr))` }}>
            {members.map((m, i) => <div key={i} style={{ background: m.bg }}><b>{m.n}</b><span>{m.s}</span></div>)}
          </div>
        </section>
        <section className="card" style={{ gap: 8 }}>
          <h2 style={{ fontSize: 15 }}>来週の園ごはんと被らないように</h2>
          <div className="stat" style={{ gap: 6, background: "#EAF6E0" }}>
            <span style={{ fontSize: 12, color: "#3D6B1E" }}>おうちで補うもの</span>
            <b style={{ fontSize: 16, lineHeight: 1.5 }}>{sup ? sup.text : "来週の献立が届いたら表示します"}</b>
            {sup?.detail && <span style={{ fontSize: 12, color: "#3D6B1E" }}>{sup.detail}</span>}
          </div>
        </section>
        {al.length > 0 && (
          <div className="alert"><IconInfo /><span>{alKids.map((k) => `${k.call_name}の「${k.allergies.join("・")}」`).join("、")}除去に合わせて、{al.join("・")}を使わない食材を選んでいます（園の登録情報と連動）。しょうゆなど調味料の原材料は、お使いの商品の表示をご確認ください。</span></div>
        )}
        <section className="card" style={{ gap: 8, background: "#EAF6E0", boxShadow: "none" }}>
          <h2 style={{ fontSize: 14, color: "#3D6B1E" }}>近所のスーパーで買える食材だけ・使い回しでムダなし</h2>
          {light
            ? <span style={{ fontSize: 13 }}>にんじん：{dishes[0]?.name}の彩り・{dishes[1]?.name}（2品で使用）</span>
            : <><span style={{ fontSize: 13 }}>にんじん：{dishes[0]?.name}の彩り・{dishes[2]?.name}・{dishes[3]?.name}（3品で使用）</span><span style={{ fontSize: 13 }}>しょうが：{dishes[0]?.name}・{dishes[1]?.name}（2品で使用）</span></>}
          <span className="muted" style={{ fontSize: 11 }}>めずらしい食材は使いません。手に入りにくいときの代わりの食材もレシピに載せています。</span>
        </section>
        <PlanTabs weekStart={pd.weekStart} mode={mode} />
        <div className="row" style={{ padding: "0 4px", alignItems: "baseline" }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>{light ? "2品・まとめて約35分" : "5品・まとめて約90分"}</h2>
          <span className="muted">大人{n.adults}人＋子ども{n.kids}人分</span>
        </div>
        <div className="list">
          {dishes.map((d) => {
            const body = (
              <>
                <span className="photo ph">写真</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b>{d.name}</b>
                  <span className="chips">
                    {d.en && <span className="chip y">園の味</span>}
                    <span className="chip">スーパーで買える</span>
                    <span className="chip c">{d.kind}</span><span className="chip c">{d.time}</span><span className="chip ok">{d.keep}</span>
                    {d.swapped && <span className="chip al">{d.swapped}から変更</span>}
                  </span>
                </span>
              </>
            );
            return d.go === "recipe"
              ? <Link key={d.name} className="dish" href={`/app/recipe${dq}`}>{body}<IconChev /></Link>
              : <div key={d.name} className={`dish ${s.dishStatic}`}>{body}</div>;
          })}
        </div>
        <p className="muted" style={{ margin: "0 4px" }}>{dishes.some((d) => d.go === "recipe") ? "鶏そぼろのレシピを見られます。" : ""}ほかの料理のレシピは準備中です。</p>
        <div className="grid2">
          <ScheduleButton dishes={dishes.map((d) => ({ name: d.name, time: d.time }))} sat={pd.sat} />
          <Link className="btn" href={`/app/shop${dq}`}>買い物リストへ</Link>
        </div>
      </main>
      <TabBar active="plan" />
    </>
  );
}
