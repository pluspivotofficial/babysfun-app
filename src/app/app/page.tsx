import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import Loading from "@/components/parent/home/Loading";
import { IconGear } from "@/components/icons";
import { KidSwitcher, TabBar } from "@/components/parent/Shell";
import { dishesFor } from "@/lib/domain/menu";
import { recordable } from "@/lib/parent/labels";
import {
  FoodCheckCard, HomeLogCard, MealOfDayCard, MenuOnlyCard, PickupCard, PlanBanner, TodaySimple, TonightSmall,
} from "@/components/parent/home/cards";
import Oyatsu from "@/components/parent/home/Oyatsu";
import Track from "@/components/parent/home/Track";
import { foodTotal, kidTabs, qs, slotNow, tonightInfo, type Slot } from "@/components/parent/home/helpers";
import { foodCheckSummary, homeLogSummary, kidIndex, leftByKid, loadDay, tonightFor, nextMenuDay, type SP } from "@/components/parent/home/load";

export const metadata = { title: "ホーム｜おうちごはん" };

const svg = (d: ReactNode, s = 24) => (
  <svg aria-hidden="true" width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">{d}</svg>
);
const I = {
  cal: (s?: number) => svg(<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>, s),
  pot: (s?: number) => svg(<><path d="M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" /><path d="M2 10h20" /></>, s),
  camera: (s?: number) => svg(<><rect x="3" y="6" width="18" height="14" rx="2" /><circle cx="12" cy="13" r="3.5" /><path d="M8 6l1.5-2h5L16 6" /></>, s),
  leaf: (s?: number) => svg(<path d="M12 21V11M12 11C12 7 9 4 5 4c0 4 3 7 7 7zM12 13c0-3 2.5-6 6-6 0 3.5-2.5 6-6 6z" />, s),
  cart: (s?: number) => svg(<><circle cx="9" cy="20" r="1.5" /><circle cx="18" cy="20" r="1.5" /><path d="M2 3h3l2.5 12h11L21 7H6.2" /></>, s),
  photo: (s?: number) => svg(<><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="12" cy="12" r="3" /></>, s),
};

export default function HomePage({ searchParams }: { searchParams: SP }) {
  return <Suspense fallback={<Loading />}><Home searchParams={searchParams} /></Suspense>;
}

async function Home({ searchParams }: { searchParams: SP }) {
  const d = await loadDay(searchParams);
  const { ctx, sp, date, dateQ, items, records, one } = d;
  if (!ctx.prefs.homeStyle || one(sp.home) === "welcome") redirect(`/app/welcome${dateQ ? "?" + dateQ : ""}`);
  const style = ctx.prefs.homeStyle === "d" ? "ab" : String(ctx.prefs.homeStyle);
  const kids = ctx.children;
  const ids = { familyId: ctx.family.id, facilityId: ctx.family.facility_id };
  const header = (
    <header className="hdr">
      <div><small>{ctx.facility.name}</small><h1>{ctx.family.last_name}さんちのおうちごはん</h1></div>
      <Link className="iconbtn" aria-label="設定" href={`/app/settings${dateQ ? "?" + dateQ : ""}`}><IconGear /></Link>
    </header>
  );
  if (!kids.length) {
    return (
      <>
        {header}
        <main className="content"><section className="card"><h2>お子さまの情報がまだ届いていません</h2><p className="p">園で名簿の登録が終わると、ここに給食の記録や献立が表示されます。</p></section></main>
        <TabBar active="home" extra={dateQ} />
        <Track key="track" screen="home" {...ids} />
      </>
    );
  }
  const ki = kidIndex(sp, kids);
  const k = kids[ki];
  const rec = records[k.id];
  const dq = dateQ ? date : undefined;
  const href = (path: string, extra: Record<string, string | number | undefined> = {}) => path + qs({ kid: ki || undefined, ...extra, date: dq });
  const t = await tonightFor(ctx, date, tonightInfo(kids, leftByKid(records), d.day?.protein));
  const lunch = dishesFor(k, items, "lunch"), snack = dishesFor(k, items, "snack");
  const slotParam = one(sp.slot);
  const slot: Slot = slotParam && ["morning", "pickup", "night", "friday"].includes(slotParam) ? (slotParam as Slot) : slotNow();

  const todayHref = href("/app/today");
  const tonightHref = href("/app/tonight");
  const fromHref = href("/app/from", { tab: "daily" });

  const slotCard = async (withToday: boolean): Promise<ReactNode> => {
    if (slot === "morning") return <MealOfDayCard k={k} label="朝 7:00" title="今日の給食" date={lunch.length ? date : null} lunch={lunch} snack={snack} />;
    if (slot === "pickup") return <>{!withToday && <PickupCard k={k} rec={rec} href={todayHref} />}<TonightSmall t={t} href={tonightHref} /></>;
    if (slot === "night") {
      const n = await nextMenuDay(ctx.family.facility_id, d.days, date);
      return <MealOfDayCard k={k} label="夜 20:00" title="明日の給食" date={n.date} lunch={dishesFor(k, n.items, "lunch")} snack={dishesFor(k, n.items, "snack")} />;
    }
    return (
      <>
        <PlanBanner title={`${ctx.family.last_name}さんちの週末作り置き`} desc="来週の園ごはんと被らない作り置きです。" href={href("/app/plan")} />
        <Oyatsu />
      </>
    );
  };

  let body: ReactNode[];
  if (!recordable(k)) {
    body = [<MenuOnlyCard key="m" k={k} lunch={lunch} snack={snack} href={fromHref} />, <TonightSmall key="t" t={t} href={tonightHref} />];
  } else if (style === "a") {
    const sc: [string, string, ReactNode][] = [[href("/app/from", { tab: "menu" }), "献立表", I.cal()], [href("/app/plan"), "作り置き", I.pot()], [href("/app/homelog"), "ごはん記録", I.camera()], [href("/app/shokuiku"), "豆知識", I.leaf()]];
    body = [
      <TodaySimple key="s" k={k} rec={rec} href={todayHref} />,
      <TonightSmall key="t" t={t} href={tonightHref} />,
      <nav key="sc" aria-label="ショートカット" style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 8, textAlign: "center" }}>
        {sc.map(([h, l, i]) => <Link key={l} href={h} style={{ minHeight: 64, borderRadius: 14, background: "#fff", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, fontSize: 12, textDecoration: "none" }}>{i}{l}</Link>)}
      </nav>,
    ];
  } else if (style === "c") {
    const tiles: [string, string, ReactNode][] = [[tonightHref, "今夜なにつくる", I.pot(36)], [href("/app/from", { tab: "menu" }), "献立表", I.cal(36)], [href("/app/homelog"), "ごはん記録", I.camera(36)], [href("/app/shokuiku"), "豆知識", I.leaf(36)], [href("/app/plan"), "作り置き", I.cart(36)], [todayHref, "今日の様子", I.photo(36)]];
    body = [
      <TodaySimple key="s" k={k} rec={rec} compact href={todayHref} />,
      <nav key="tiles" aria-label="メニュー" style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 12 }}>
        {tiles.map(([h, l, i]) => <Link key={l} href={h} style={{ minHeight: 120, borderRadius: 20, background: "#fff", boxShadow: "0 2px 8px rgba(0,0,0,.05)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, fontSize: 17, fontWeight: 700, textDecoration: "none" }}>{i}{l}</Link>)}
      </nav>,
    ];
  } else {
    // ab（おすすめ）と b（コンパクト）：今日の様子＋時間帯で変わる枠
    body = [<TodaySimple key="s" k={k} rec={rec} compact={style === "b"} href={todayHref} />, <div key="slot" style={{ display: "contents" }}>{await slotCard(true)}</div>];
  }

  // 最初のカードのすぐ後ろに、食材チェックのカード（babyのときだけ）
  if (k.type === "baby") {
    const fc = await foodCheckSummary(k.id);
    body.splice(1, 0, <FoodCheckCard key="fc" k={k} picked={fc.picked} total={foodTotal(k)} last={fc.last} href={href("/app/food")} />);
  }
  // いちばん下に、おうちごはんのカード（recordableのときだけ）
  if (recordable(k)) {
    const hl = await homeLogSummary(k, date);
    body.push(<HomeLogCard key="hl" k={k} count={hl.count} before={hl.before} after={hl.after} low={hl.low} logHref={href("/app/homelog", { slot: "夕" })} nutriHref={href("/app/nutri")} />);
  }

  return (
    <>
      {header}
      <KidSwitcher kids={kidTabs(kids, true)} current={ki} basePath="/app" extra={dateQ} />
      <main className="content">{body}</main>
      <TabBar active="home" kid={ki} extra={dateQ} />
      <Track key="track" screen="home" {...ids} records={rec ? [k.id] : []} date={date} />
    </>
  );
}
