import Link from "next/link";
import { Suspense } from "react";
import { IconBack, IconChev } from "@/components/icons";
import { TabBar, BrandHeader } from "@/components/parent/Shell";
import { callOf, needsFoodCheck, protoDayFor, qs } from "@/components/parent/home/helpers";
import { kidIndex, loadDay, type SP } from "@/components/parent/home/load";
import Loading from "@/components/parent/home/Loading";
import Track from "@/components/parent/home/Track";
import CONTENT from "@/lib/content";
import { addDays, dow, fmtDay, md, mondayOf, parseDay } from "@/lib/dates";
import { dishesFor } from "@/lib/domain/menu";
import type { Child, MenuItem, Publication } from "@/lib/domain/types";
import { LEVEL } from "@/lib/domain/constants";
import { portion } from "@/lib/parent/labels";
import { loadMenuDays, loadMenuItems, nutFor, type MenuDay } from "@/lib/parent/record";
import { createClient } from "@/lib/supabase/server";
import Classes, { type ClassBox } from "./Classes";
import Colors from "./Colors";

export const metadata = { title: "園からの配信｜おうちごはん" };

type Tab = "daily" | "menu" | "news";
const isDate = (v: string | undefined): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);

export default function FromPage({ searchParams }: { searchParams: SP }) {
  return <Suspense fallback={<Loading />}><From searchParams={searchParams} /></Suspense>;
}

async function From({ searchParams }: { searchParams: SP }) {
  const d = await loadDay(searchParams);
  const { ctx, sp, date, dateQ, one } = d;
  const kids = ctx.children;
  const ki = kidIndex(sp, kids);
  const k = kids[ki];
  const tabP = one(sp.tab);
  const tab: Tab = tabP === "menu" || tabP === "news" ? tabP : "daily";
  const base = { kid: ki || undefined, date: dateQ ? date : undefined };
  const link = (extra: Record<string, string | number | undefined>) => "/app/from" + qs({ ...base, ...extra });
  const ids = { familyId: ctx.family.id, facilityId: ctx.family.facility_id };

  const seg = (
    <div className="tabs" role="tablist" aria-label="配信の種類" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))", padding: "0 16px 12px" }}>
      {([["daily", "毎日の給食"], ["menu", "献立表"], ["news", "お知らせ"]] as const).map(([id, l]) => (
        <Link key={id} className="tab" role="tab" aria-selected={tab === id} href={link({ tab: id === "daily" ? undefined : id })} scroll={false}>{l}</Link>
      ))}
    </div>
  );
  let body: React.ReactNode;
  if (!k) body = <p className="p">お子さまの情報がまだ届いていません。</p>;
  else if (tab === "daily") body = await DailyTab({ ctx, kids, k, ki, base: date, sel: isDate(one(sp.d)) ? one(sp.d)! : date, dq: base.date, link });
  else if (tab === "menu") body = await MenuTab({ ctx, kids, base: date, week: Number(one(sp.week) ?? 0), ws: one(sp.ws), mP: one(sp.m), kindP: one(sp.kind), link, food: `/app/food${qs(base)}` });
  else body = await NewsTab({ facilityId: ctx.family.facility_id, hasBaby: kids.some((c) => needsFoodCheck(c, ctx.facility)), link, food: `/app/food${qs(base)}` });

  return (
    <>
      <BrandHeader sub={ctx.facility.name} title="園からの配信" />
      {seg}
      <main className="content">{body}</main>
      <TabBar active="from" kid={ki} extra={dateQ} />
      <Track key="track" screen="from" {...ids} />
    </>
  );
}

type Kid = Child & { className: string };
type Ctx = Awaited<ReturnType<typeof loadDay>>["ctx"];
const WD = ["日", "月", "火", "水", "木", "金", "土"];

/** 子どもの献立の区分（毎日の給食のクラス） */
const classOf = (c: Pick<Child, "type" | "stage">) => (c.type === "toddler" ? "幼児" : c.type === "infant" ? "乳児" : c.stage ?? "後期");

async function DailyTab({ ctx, kids, k, ki, base, sel, dq, link }: { ctx: Ctx; kids: Kid[]; k: Kid; ki: number; base: string; sel: string; dq: string | undefined; link: (e: Record<string, string | number | undefined>) => string }) {
  const fac = ctx.family.facility_id;
  const [days, items] = await Promise.all([loadMenuDays(fac, addDays(sel, -42), addDays(sel, 42)), loadMenuItems(fac, sel)]);
  const dates = days.map((x) => x.date);
  const day = days.find((x) => x.date === sel);
  const prev = [...dates].reverse().find((x) => x < sel), next = dates.find((x) => x > sel);
  const sun = addDays(sel, -parseDay(sel).getDay());
  const week = Array.from({ length: 7 }, (_, j) => { const iso = addDays(sun, j); return { iso, dow: WD[j], n: parseDay(iso).getDate(), has: dates.includes(iso) }; });
  const dt = parseDay(sel);
  const mine = classOf(k);

  // クラス（区分）：乳児・幼児と、離乳食の段階（その日に献立があるか、家族の子がいる段階）
  const stagesWithItems = new Set(items.map((i) => i.stage));
  const classIds = ["乳児", "幼児", ...["中期", "後期", "完了期", "初期"].filter((s) => stagesWithItems.has(s) || kids.some((c) => c.type === "baby" && classOf(c) === s))];
  const nutOf = (cls: string) => {
    const n = day?.nutrition?.nut;
    if (!n) return null;
    const j = cls === "幼児" ? 1 : 0;
    const sum = (key: "ca" | "fe") => {
      const v = items.filter((i) => i.stage === cls && i.slot === "昼食" && i[key] != null).reduce((a, i) => a + Number(i[key]), 0);
      return v ? (key === "ca" ? Math.round(v) : v.toFixed(1)) : "—";
    };
    const f = (key: string, dgt: number) => (n[key] ? Number(n[key][j]).toFixed(dgt) : "—");
    return [n["エネルギー"]?.[j] ?? "—", f("たんぱく質", 1), sum("ca"), sum("fe"), f("塩分", 1)];
  };
  const boxes: ClassBox[] = classIds.map((cls) => {
    const baby = !["乳児", "幼児"].includes(cls);
    const ofSlot = (slot: string) => items.filter((i) => i.stage === cls && i.slot === slot).sort((a, b) => a.sort - b.sort).map((i) => i.name);
    const meals: ClassBox["meals"] = [];
    const am = ofSlot("午前食");
    if (am.length) meals.push({ meal: "午前食", items: am }); // 午前食はデータがある日だけ出す（試作の undefined 表示を直す）
    const lunch = ofSlot("昼食");
    if (lunch.length) {
      const subs = cls === mine && k.allergies.length ? [...dishesFor(k, items, "lunch"), ...dishesFor(k, items, "snack")].filter((x) => x.sub).map((x) => ({ name: x.name, to: x.sub!.to, al: x.sub!.al })) : [];
      meals.push({ meal: "昼食", items: lunch, nut: baby ? null : nutOf(cls), subs, subsTitle: `${k.allergies.join("・")}除去食の置き換え` });
    }
    const snack = ofSlot("おやつ");
    if (snack.length) meals.push({ meal: "おやつ", items: snack });
    return { id: cls, label: baby ? `離乳食 ${cls}` : cls, kids: kids.filter((c) => classOf(c) === cls).map((c) => c.name.split(/\s+/).slice(-1)[0]), meals, empty: "この日の献立はありません。" };
  });

  const protoDay = protoDayFor(items.filter((i) => i.stage === "幼児" && i.slot === "昼食").sort((a, b) => a.sort - b.sort).map((i) => i.name));
  const RECO = CONTENT.RECO as Record<string, { dish: string; ing: [string, string][]; steps: string[]; enrec?: string; go?: string }>;
  const KITCHEN = CONTENT.KITCHEN as Record<string, string>;
  const reco = protoDay ? RECO[protoDay] : undefined;
  const kitchen = protoDay ? KITCHEN[protoDay] : undefined;
  const kq = qs({ kid: ki || undefined, date: dq }, "&");

  return (
    <>
      <section className="card" style={{ gap: 12 }}>
        <div className="row">
          {prev ? <Link className="iconbtn back" href={link({ d: prev })} scroll={false} aria-label="前の日"><IconBack /></Link> : <span className="iconbtn back" aria-hidden="true" style={{ opacity: .3 }}><IconBack /></span>}
          <h2 style={{ fontSize: 17, textAlign: "center" }}>{dt.getFullYear()}年{dt.getMonth() + 1}月{dt.getDate()}日（{dow(sel)}）</h2>
          {next ? <Link className="iconbtn back" href={link({ d: next })} scroll={false} aria-label="次の日" style={{ transform: "scaleX(-1)" }}><IconBack /></Link> : <span className="iconbtn back" aria-hidden="true" style={{ opacity: .3, transform: "scaleX(-1)" }}><IconBack /></span>}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7,minmax(0,1fr))", gap: 4, textAlign: "center" }}>
          {week.map((w) => {
            const st: React.CSSProperties = { minHeight: 52, borderRadius: 12, background: w.iso === sel ? "#222" : w.iso === base ? "var(--yellow)" : "var(--gray)", color: w.iso === sel ? "#fff" : w.has ? "#222" : "#999", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2, fontSize: 11, textDecoration: "none" };
            const inner = <><span>{w.dow}</span><b style={{ fontSize: 15 }}>{w.n}</b></>;
            return w.has
              ? <Link key={w.iso} href={link({ d: w.iso })} scroll={false} aria-current={w.iso === sel ? "date" : undefined} aria-label={`${md(w.iso)}（${w.dow}）`} style={st}>{inner}</Link>
              : <span key={w.iso} aria-disabled="true" style={st}>{inner}</span>;
          })}
        </div>
      </section>
      {!day && <p className="p" style={{ margin: "0 4px", color: "var(--sub)" }}>この日の給食はありません。</p>}
      <Classes key={sel + mine} boxes={boxes} mine={mine} />
      <p className="muted" style={{ margin: "0 4px", fontSize: 11, lineHeight: 1.6 }}>カルシウム・鉄は献立Labo連携後に表示します（単位はmg）。</p>
      <section className="card">
        <h2>おすすめレシピ</h2>
        {reco ? (
          <>
            <div className="photo" style={{ height: 140 }}>{reco.dish}の写真</div>
            <b style={{ fontSize: 16 }}>{reco.dish}</b>
            <span className="muted">材料（幼児1人分）</span>
            <ul className="ing">{reco.ing.map((x) => <li key={x[0]}><span>{x[0]}</span><span>{x[1]}</span></li>)}</ul>
            <ol className="steps">{reco.steps.map((s, j) => <li key={j}><span className="num">{j + 1}</span><span>{s}</span></li>)}</ol>
            <Link className="btn sm" style={{ alignSelf: "flex-start" }} href={reco.enrec ? `/app/enrecipe?dish=${encodeURIComponent(reco.enrec)}${kq}` : `/app/recipe${qs({ kid: ki || undefined, date: dq })}`}>{ctx.family.last_name}さんちの人数で作る</Link>
          </>
        ) : <p className="p" style={{ fontSize: 13, color: "var(--sub)" }}>この日のおすすめレシピは、献立Labo連携後に表示されます。</p>}
      </section>
      <section className="card" style={{ gap: 8 }}>
        <h2>給食室からのコメント</h2>
        <p className="p">{kitchen ?? (day ? "給食室からのコメントは、まだ届いていません。" : "この日の給食はありません。")}</p>
      </section>
      <section className="card" style={{ gap: 10 }}>
        <h2>食育やイベント</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 6 }}>{[1, 2, 3].map((n) => <div key={n} className="photo" style={{ height: 84, fontSize: 11 }}>写真{n}</div>)}</div>
        <p className="p" style={{ fontSize: 13 }}>園からの食育やイベントの写真は、配信されるとここに表示されます。</p>
        <span className="muted" style={{ fontSize: 11 }}>子どもの写真は、アプリにログインした保護者だけに表示します。</span>
      </section>
    </>
  );
}

async function MenuTab({ ctx, kids, base, week, ws, mP, kindP, link }: {
  ctx: Ctx; kids: Kid[]; base: string; week: number; ws: string | undefined; mP: string | undefined; kindP: string | undefined; link: (e: Record<string, string | number | undefined>) => string; food: string;
}) {
  const fac = ctx.family.facility_id;
  const babies = kids.filter((c) => c.type === "baby"), others = kids.filter((c) => c.type !== "baby");
  const kind = others.length ? (kindP === "baby" && babies.length ? "baby" : "general") : "baby";
  const b = babies[0], gk = others.find((c) => c.type === "infant") ?? others[0];
  const wk = week === 1 || week === 2 ? week : 0;
  const mon0 = mondayOf(base);
  // カレンダー：今月から12か月前までの月を選べる（今月より先は「来週」で見る）
  const thisM = base.slice(0, 7);
  const minM = monthAdd(thisM, -12);
  const calM = mP && /^\d{4}-\d{2}$/.test(mP) && mP <= thisM && mP >= minM ? mP : thisM;
  const start = wk === 2 ? calM + "-01" : isDate(ws) ? mondayOf(ws) : addDays(mon0, wk * 7);
  const end = wk === 2 ? fmtDay(new Date(parseDay(start).getFullYear(), parseDay(start).getMonth() + 1, 0)) : addDays(start, 5);
  const [days, items] = await Promise.all([loadMenuDays(fac, start, end), loadMenuItems(fac, start, end)]);
  // カレンダー（案G）：配信済みの記録がある日に「よく食べた／残しあり」の色を付ける。記録は配信済みのものを読むだけ
  const done: Record<string, "ok" | "part"> = {};
  const calKid = kind === "baby" ? b : gk;
  if (wk === 2 && calKid && calKid.type !== "toddler") {
    const supabase = await createClient();
    const { data: pubs } = await supabase.from("meal_record_publications").select("date,payload").eq("child_id", calKid.id).gte("date", start).lte("date", end);
    for (const p of (pubs ?? []) as Pick<Publication, "date" | "payload">[]) {
      const as = Object.values(p.payload?.meals ?? {}).flatMap((m) => Object.values(m ?? {}).map((v) => v?.a as string | null | undefined)).filter((x): x is string => !!x);
      if (as.length) done[p.date] = as.every((x) => (LEVEL[x] ?? 0) >= 3) ? "ok" : "part";
    }
  }
  const selTab = wk === 2 ? 2 : start === mon0 ? 0 : start === addDays(mon0, 7) ? 1 : -1;
  const kindQ = kind === "baby" && others.length ? "baby" : undefined;
  const tabLink = (w: number) => link({ tab: "menu", week: w || undefined, kind: kindQ });
  const monLink = (m: string) => link({ tab: "menu", week: 2, m: m === thisM ? undefined : m, kind: kindQ });
  const of = (dd: string) => items.filter((i) => i.served_on === dd);
  const title = wk === 2 ? `${parseDay(start).getFullYear()}年${parseDay(start).getMonth() + 1}月の献立` : `${selTab === 1 ? "来週" : selTab === 0 ? "今週" : ""} ${md(start)}〜${parseDay(end).getDate()}`.trim();

  return (
    <>
      <div className="tabs" role="tablist" aria-label="期間" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
        {(["今週", "来週", "カレンダー"] as const).map((l, i) => <Link key={l} className="tab" role="tab" aria-selected={selTab === i} href={tabLink(i)} scroll={false}>{l}</Link>)}
      </div>
      {kind === "baby" ? (
        <section className="card" style={{ gap: 8, background: "var(--blue-bg)", boxShadow: "none" }}>
          <div className="row"><h2 style={{ fontSize: 16 }}>離乳食献立表</h2><span className="chip" style={{ background: "#fff" }}>{callOf(b)}・{b.stage ?? ""}</span></div>
          {others.length > 0 && <Link className="btn sm ghost" href={link({ tab: "menu", week: wk || undefined, ws })} style={{ alignSelf: "flex-start" }}>乳幼児の献立表に戻る</Link>}
        </section>
      ) : (
        <section className="card" style={{ gap: 8, background: "var(--cream)", boxShadow: "none" }}>
          <div className="row"><h2 style={{ fontSize: 16 }}>乳幼児の献立表</h2><span className="chip" style={{ background: "#fff" }}>{portion(gk)}</span></div>
          {babies.length > 0 && <Link className="btn sm" href={link({ tab: "menu", week: wk || undefined, ws, kind: "baby" })} style={{ alignSelf: "flex-start" }}>{babies.map(callOf).join("・")}の離乳食献立表を見る</Link>}
        </section>
      )}
      <h2 style={{ margin: "0 4px", fontSize: 15 }}>{title}</h2>
      {days.length === 0 && <p className="p" style={{ margin: "0 4px", color: "var(--sub)" }}>この期間の献立は、まだ届いていません。</p>}
      {wk === 2 ? (
        <>
          <MonthCalendar month={calM} today={base} menuDates={days.map((x) => x.date)} done={done}
            prev={calM > minM ? monLink(monthAdd(calM, -1)) : null} next={calM < thisM ? monLink(monthAdd(calM, 1)) : null}
            dayHref={(dd) => link({ tab: "menu", ws: mondayOf(dd), kind: kindQ }) + `#day-${dd}`} />
          <section className="card" style={{ gap: 0, padding: "6px 16px" }}>
            {days.map((x) => {
              const main = kind === "baby" ? dishesFor(b, of(x.date), "lunch")[1]?.name : (dishesFor(gk, of(x.date), "lunch").find((i) => i.main) ?? dishesFor(gk, of(x.date), "lunch")[0])?.name;
              const today = x.date === base;
              return (
                <Link key={x.date} href={link({ tab: "menu", ws: mondayOf(x.date), kind: kindQ }) + `#day-${x.date}`} style={{ display: "flex", gap: 12, alignItems: "center", borderTop: "1px solid var(--gray)", padding: "10px 0", minHeight: 44, textDecoration: "none", fontWeight: today ? 700 : 400 }}>
                  <span style={{ minWidth: 72, fontSize: 13 }}>{md(x.date)}（{dow(x.date)}）{today && <span className="chip y" style={{ marginLeft: 4, fontSize: 10 }}>今日</span>}</span>
                  <span style={{ flex: 1, fontSize: 14 }}>{main ?? "—"}</span><IconChev />
                </Link>
              );
            })}
          </section>
          <p className="muted" style={{ margin: "0 4px", fontSize: 11, lineHeight: 1.6 }}>いまは献立Laboから届いている日だけを表示しています。</p>
        </>
      ) : days.map((x) => <DayCard key={`${x.date}-${wk}-${start}`} x={x} items={of(x.date)} kind={kind} b={b} gk={gk} today={x.date === base} />)}
      <p className="muted" style={{ margin: "0 4px", fontSize: 11, lineHeight: 1.6 }}>
        {kind === "baby" ? "離乳食の献立は、園で提供している段階に合わせて表示しています。" : "栄養価は献立Laboの計算値（昼食）です。お子さまの年齢・アレルギーの献立に合わせて表示しています。"}
      </p>
    </>
  );
}

function DayCard({ x, items, kind, b, gk, today }: { x: MenuDay; items: MenuItem[]; kind: string; b: Kid; gk: Kid; today: boolean }) {
  const head = <div className="row"><h2 style={{ fontSize: 15, display: "flex", alignItems: "center", gap: 8 }}>{md(x.date)}（{dow(x.date)}）{today && <span className="chip y">今日</span>}</h2>{kind === "baby" && <span className="chip c">{b.stage}</span>}</div>;
  const st: React.CSSProperties = { gap: 10, scrollMarginTop: 12, ...(today ? { border: "2px solid var(--yellow)" } : {}) };
  if (kind === "baby") {
    const lunch = dishesFor(b, items, "lunch"), snack = dishesFor(b, items, "snack");
    return (
      <section className="card" style={st} id={`day-${x.date}`}>
        {head}
        <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 4, fontSize: 14 }}>{lunch.map((it, i) => <li key={it.key} style={i === 1 ? { fontWeight: 700 } : undefined}>{it.name}</li>)}</ul>
        {lunch.length === 0 && <p className="p" style={{ margin: 0, fontSize: 13, color: "var(--sub)" }}>この日の離乳食（{b.stage ?? ""}）の献立は、まだ届いていません。</p>}
        {snack.length > 0 && <p style={{ margin: 0, fontSize: 13, color: "var(--green-ink)", fontWeight: 500 }}>おやつ：{snack.map((s) => s.name).join("・")}</p>}
        {b.allergies.length > 0 && <span className="chip al" style={{ alignSelf: "flex-start" }}>{b.allergies.join("・")} 除去で提供</span>}
      </section>
    );
  }
  const lunch = dishesFor(gk, items, "lunch"), snack = dishesFor(gk, items, "snack");
  const n = nutFor(x, gk);
  const subs = [...lunch, ...snack].filter((d) => d.sub);
  return (
    <section className="card" style={st} id={`day-${x.date}`}>
      {head}
      <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 4, fontSize: 14 }}>{lunch.map((it) => <li key={it.key} style={it.main ? { fontWeight: 700 } : undefined}>{it.name}</li>)}</ul>
      {snack.length > 0 && <p style={{ margin: 0, fontSize: 13, color: "var(--green-ink)", fontWeight: 500 }}>おやつ：{snack.map((s) => s.name).join("・")}</p>}
      {n && (
        <div className="row" style={{ borderTop: "1px solid var(--line)", paddingTop: 10, fontSize: 12, color: "var(--sub2)", flexWrap: "wrap" }}>
          <span><b style={{ fontSize: 14, color: "#222" }}>{n.kcal}</b> kcal</span><span>たんぱく質 <b style={{ color: "#222" }}>{n.p}</b>g</span><span>脂質 <b style={{ color: "#222" }}>{n.f}</b>g</span><span>塩分 <b style={{ color: "#222" }}>{n.s}</b>g</span>
        </div>
      )}
      {subs.length > 0 && (
        <div style={{ background: "var(--orange-bg)", borderRadius: 12, padding: "10px 12px", fontSize: 12, lineHeight: 1.7 }}>
          <b>{gk.allergies.join("・")}除去食の置き換え</b>{subs.map((s) => <div key={s.key}>{s.name} → <b>{s.sub!.to}</b>（{s.sub!.al}）</div>)}
        </div>
      )}
      <Colors id={x.date} red={x.red ?? ""} yellow={x.yellow ?? ""} green={x.green ?? ""} />
    </section>
  );
}

async function NewsTab({ facilityId, hasBaby, link, food }: { facilityId: string; hasBaby: boolean; link: (e: Record<string, string | number | undefined>) => string; food: string }) {
  const supabase = await createClient();
  const { data } = await supabase.from("facility_news").select("id,posted_on,title,body,link").eq("facility_id", facilityId).order("posted_on", { ascending: false }).order("created_at", { ascending: false }).limit(50);
  if (!data?.length) return <p className="p" style={{ margin: "0 4px", color: "var(--sub)" }}>お知らせはまだありません。</p>;
  return (
    <>
      {data.map((n) => (
        <section key={n.id} className="card" style={{ gap: 8 }}>
          <span className="muted">{md(n.posted_on)}</span>
          <h2 style={{ fontSize: 15 }}>{n.title}</h2>
          {n.body && <p className="p" style={{ fontSize: 13, color: "var(--sub2)", whiteSpace: "pre-wrap" }}>{n.body}</p>}
          {n.link === "menu" && <Link className="btn sm ghost" href={link({ tab: "menu" })} style={{ alignSelf: "flex-start" }}>献立表を見る</Link>}
          {n.link === "food" && hasBaby && <Link className="btn sm ghost" href={food} style={{ alignSelf: "flex-start" }}>食材チェックへ</Link>}
        </section>
      ))}
    </>
  );
}

/** "YYYY-MM" を n か月ずらす */
function monthAdd(m: string, n: number): string {
  const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

const CAL_WD = ["日", "月", "火", "水", "木", "金", "土"];

/** 献立のカレンダー（1か月）。献立がある日は押すとその週の献立へ */
function MonthCalendar({ month, today, menuDates, done, prev, next, dayHref }: {
  month: string; today: string; menuDates: string[]; done: Record<string, "ok" | "part">; prev: string | null; next: string | null; dayHref: (d: string) => string;
}) {
  const y = Number(month.slice(0, 4)), m = Number(month.slice(5, 7)) - 1;
  const first = new Date(y, m, 1).getDay();
  const last = new Date(y, m + 1, 0).getDate();
  const has = new Set(menuDates);
  const cells: (string | null)[] = Array.from({ length: first }, () => null);
  for (let d = 1; d <= last; d++) cells.push(`${month}-${String(d).padStart(2, "0")}`);
  const nav: React.CSSProperties = { minWidth: 44, minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 12, border: "1.5px solid var(--line2)", background: "#fff", textDecoration: "none", fontSize: 13 };
  return (
    <section className="card" style={{ gap: 8 }} aria-label={`${y}年${m + 1}月の献立カレンダー`}>
      <div className="row" style={{ alignItems: "center" }}>
        {prev ? <Link href={prev} scroll={false} style={nav} aria-label="前の月">‹ 前月</Link> : <span style={{ ...nav, opacity: 0.3 }} aria-hidden="true">‹ 前月</span>}
        <b style={{ fontSize: 16 }}>{y}年{m + 1}月</b>
        {next ? <Link href={next} scroll={false} style={nav} aria-label="次の月">次月 ›</Link> : <span style={{ ...nav, opacity: 0.3 }} aria-hidden="true">次月 ›</span>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7,minmax(0,1fr))", gap: 4 }}>
        {CAL_WD.map((w, i) => <span key={w} style={{ textAlign: "center", fontSize: 11, color: i === 0 ? "#C2410C" : i === 6 ? "#1D4ED8" : "var(--sub)" }}>{w}</span>)}
        {cells.map((d, i) => {
          if (!d) return <span key={`e${i}`} />;
          const n = Number(d.slice(8));
          const isToday = d === today;
          const base: React.CSSProperties = { minHeight: 44, borderRadius: 10, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2, fontSize: 14, textDecoration: "none", color: "var(--ink)", ...(isToday ? { boxShadow: "inset 0 0 0 2px var(--ink)" } : {}) };
          if (!has.has(d)) return <span key={d} style={{ ...base, color: "#B8B5AD" }}>{n}</span>;
          return (
            <Link key={d} href={dayHref(d)} style={{ ...base, background: "var(--cream)", fontWeight: 700 }} aria-label={`${m + 1}月${n}日の献立${done[d] === "ok" ? "・よく食べた" : done[d] === "part" ? "・残しあり" : ""}${isToday ? "（今日）" : ""}`}>
              {n}<span aria-hidden="true" style={{ width: 14, height: 14, borderRadius: "50%", border: "2px solid var(--ink)", background: done[d] === "ok" ? "var(--green)" : done[d] === "part" ? "var(--yellow)" : "#fff" }} />
            </Link>
          );
        })}
      </div>
      <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap", fontSize: 11, fontWeight: 700 }} aria-hidden="true">
        {([["var(--green)", "完食・ほぼ完食"], ["var(--yellow)", "残しあり"], ["#fff", "記録なし・これからの献立"]] as const).map(([c, l]) => <span key={l} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><i style={{ width: 12, height: 12, borderRadius: 6, border: "2px solid var(--ink)", background: c, display: "inline-block" }} />{l}</span>)}
      </div>
      <span className="muted" style={{ fontSize: 11 }}>丸のある日に献立があります。押すとその日の献立を見られます。</span>
    </section>
  );
}
