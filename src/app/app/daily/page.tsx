import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SubHeader, TabBar } from "@/components/parent/Shell";
import { Meter, NotSent } from "@/components/parent/home/cards";
import { callOf, needsFoodCheck, qs } from "@/components/parent/home/helpers";
import { kidIndex, loadDay, type SP } from "@/components/parent/home/load";
import Loading from "@/components/parent/home/Loading";
import Track from "@/components/parent/home/Track";
import { dateLabel } from "@/lib/dates";
import { ageLabel } from "@/lib/domain/age";
import type { ParentDish } from "@/lib/parent/record";
import { createClient } from "@/lib/supabase/server";
import NoteForm from "./NoteForm";

export const metadata = { title: "今日の食事｜おうちごはん" };

export default function DailyPage({ searchParams }: { searchParams: SP }) {
  return <Suspense fallback={<Loading />}><Daily searchParams={searchParams} /></Suspense>;
}

type Item = { name: string; amount: string; first?: boolean; left?: string[]; reason?: string };

async function Daily({ searchParams }: { searchParams: SP }) {
  const { ctx, sp, date, dateQ, records } = await loadDay(searchParams);
  const kids = ctx.children;
  // 今の子が離乳食ならその子、そうでなければ最初の離乳食の子。いなければホームへ
  let ki = kidIndex(sp, kids);
  if (kids[ki]?.type !== "baby") ki = kids.findIndex((c) => c.type === "baby");
  if (ki < 0) redirect("/app" + (dateQ ? "?" + dateQ : ""));
  const k = kids[ki];
  const call = callOf(k);
  const rec = records[k.id];
  const supabase = await createClient();
  const { data: note } = await supabase.from("parent_messages").select("body").eq("child_id", k.id).eq("kind", "note").eq("ref_date", date).order("created_at").limit(1);
  const q = qs({ kid: ki || undefined, date: dateQ ? date : undefined });

  const meals: { t: string; time: string; items: Item[] }[] = [];
  if (rec) {
    const milk = (slot: string): Item[] => rec.milk.filter((m) => m.slot === slot).map((m) => ({ name: `ミルク ${m.ml}ml`, amount: "完飲" }));
    const dish = (d: ParentDish): Item => ({ name: d.name, amount: d.a === "おかわり" ? "完食" : d.a!, first: d.first, left: d.left, reason: d.reason });
    const am = milk("午前");
    if (am.length) meals.push({ t: "午前", time: "9:30", items: am });
    meals.push({ t: k.stage === "完了期" ? "昼食" : "昼食（離乳食）", time: "11:00", items: [...rec.meals.lunch.filter((d) => d.a).map(dish), ...milk("昼食後")] });
    const sn = [...rec.meals.snack.filter((d) => d.a).map(dish), ...milk("おやつ")];
    if (sn.length) meals.push({ t: "おやつ", time: "15:00", items: sn });
  }

  return (
    <>
      <SubHeader title={`${call}の今日の食事`} back={"/app" + q} />
      <main className="content">
        <section className="card" style={{ background: "var(--cream)", boxShadow: "none", flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <div><b style={{ fontSize: 16, display: "block" }}>{dateLabel(date)}</b><span style={{ fontSize: 12, color: "var(--sub2)" }}>{k.className}・{ageLabel(k)}</span></div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-end" }}>
            <span className="chip" style={{ background: "#fff" }}>園の提供：離乳食 {k.stage ?? ""}</span>
            {k.allergies.length > 0 && <span className="chip al">{k.allergies.join("・")} 除去中</span>}
          </div>
        </section>
        {!rec && <section className="card"><h2 style={{ fontSize: 15 }}>まだ園から届いていません</h2><NotSent /></section>}
        {meals.map((m) => (
          <section key={m.t} className="card" style={{ gap: 8 }}>
            <div className="row" style={{ alignItems: "baseline" }}><h2 style={{ fontSize: 15, display: "flex", alignItems: "center", gap: 8 }}><span className="dot" aria-hidden="true" />{m.t}</h2><span className="muted">{m.time}</span></div>
            {m.items.length === 0 && <p className="muted" style={{ margin: 0 }}>記録はありません</p>}
            {m.items.map((it, i) => {
              const extra = (it.left?.length ?? 0) > 0 || !!it.reason;
              return (
                <div key={i} style={{ borderTop: "1px solid var(--gray)", paddingTop: 8, display: "flex", flexDirection: "column", gap: 4 }}>
                  <div className="row" style={{ minHeight: 32 }}>
                    <span style={{ fontSize: 14, display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>{it.name}{it.first && <span className="chip" style={{ fontSize: 10, fontWeight: 700 }}>園で初めて</span>}</span>
                    <span style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}><Meter a={it.amount} /><b style={{ fontSize: 13, minWidth: 56, textAlign: "right" }}>{it.amount}</b></span>
                  </div>
                  {extra && <div className="chips">{(it.left ?? []).map((l) => <span key={l} className="chip al">{l} 残し</span>)}{it.reason && <span className="chip g">理由：{it.reason}</span>}</div>}
                </div>
              );
            })}
          </section>
        ))}
        {rec && (
          <section className="card" style={{ gap: 8 }}>
            <h2 style={{ fontSize: 15 }}>保育士・栄養士からのひとこと</h2>
            <p className="p" style={{ whiteSpace: "pre-wrap" }}>{rec.note}</p>
            <span className="muted">{k.className}</span>
          </section>
        )}
        {needsFoodCheck(k, ctx.facility) && <Link className="btn block ghost" href={"/app/food" + q}>食材チェックへ</Link>}
        <NoteForm key={k.id + date} childId={k.id} date={date} sentBody={note?.[0]?.body ?? null} />
      </main>
      <TabBar active="home" kid={ki} extra={dateQ} />
      <Track key="track" screen="daily" familyId={ctx.family.id} facilityId={ctx.family.facility_id} records={rec ? [k.id] : []} date={date} />
    </>
  );
}
