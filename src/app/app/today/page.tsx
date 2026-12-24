import Link from "next/link";
import { Suspense } from "react";
import { IconChev } from "@/components/icons";
import { KidMenu, TabBar, BrandHeader } from "@/components/parent/Shell";
import { MenuOnlyCard, Meter, NotSent, PlanBanner, RecBadge, TonightBig } from "@/components/parent/home/cards";
import { callOf, kidTabs, needsFoodCheck, planDesc, protoDayFor, qs, talkFor, tonightInfo } from "@/components/parent/home/helpers";
import { kidIndex, leftByKid, loadDay, tonightFor, type SP } from "@/components/parent/home/load";
import Loading from "@/components/parent/home/Loading";
import Oyatsu from "@/components/parent/home/Oyatsu";
import Track from "@/components/parent/home/Track";
import CONTENT from "@/lib/content";
import { md } from "@/lib/dates";
import { ageLabel } from "@/lib/domain/age";
import { dishesFor } from "@/lib/domain/menu";
import { portion, recordable } from "@/lib/parent/labels";
import { loadIngredientHistory, nutFor } from "@/lib/parent/record";
import { createClient } from "@/lib/supabase/server";
import DishRows from "./DishRows";
import Growth, { type GrowthPoint } from "./Growth";
import NoteForm from "../daily/NoteForm";
import TipsCard from "./TipsCard";

export const metadata = { title: "今日の園ごはん｜おうちごはん" };

export default function TodayPage({ searchParams }: { searchParams: SP }) {
  return <Suspense fallback={<Loading />}><Today searchParams={searchParams} /></Suspense>;
}

async function Today({ searchParams }: { searchParams: SP }) {
  const d = await loadDay(searchParams);
  const { ctx, sp, date, dateQ, items, records, day } = d;
  const kids = ctx.children;
  const ids = { familyId: ctx.family.id, facilityId: ctx.family.facility_id };
  const ki = kidIndex(sp, kids, true);
  const dq = dateQ ? date : undefined;
  const href = (path: string, kid: number, extra: Record<string, string | undefined> = {}) => path + qs({ kid: kid > 0 ? kid : undefined, ...extra, date: dq });
  const header = <BrandHeader sub={ctx.facility.name} title={`${ctx.family.last_name}さんちのおうちごはん`}
    right={<KidMenu kids={kidTabs(kids)} current={ki} basePath="/app/today" family extra={dateQ} />} />;
  if (!kids.length) return <>{header}<main className="content"><p className="p">お子さまの情報がまだ届いていません。</p></main><TabBar active="home" extra={dateQ} /></>;

  const t = await tonightFor(ctx, date, tonightInfo(kids, leftByKid(records), day?.protein));
  const tonightHref = href("/app/tonight", Math.max(ki, 0));
  const tonight = <TonightBig t={t} href={tonightHref} />;
  const plan = <PlanBanner title={`${ctx.family.last_name}さんちの週末作り置きプラン`} desc={planDesc(kids)} href={href("/app/plan", Math.max(ki, 0))} />;

  // ---- 家族全員 ----
  if (ki === -1) {
    const shown = kids.filter((c) => records[c.id]).map((c) => c.id);
    return (
      <>
        {header}
        <main className="content">
          <h2 style={{ margin: "0 4px", fontSize: 16 }}>今日の園ごはん（{md(date)}）</h2>
          {kids.map((c, i) => {
            const head = (
              <span className="row">
                <span style={{ display: "flex", gap: 8, alignItems: "center" }}><span className="av" aria-hidden="true">{c.name.split(/\s+/).slice(-1)[0][0]}</span><b style={{ fontSize: 15 }}>{callOf(c)}</b><span className="muted">{c.className}・{ageLabel(c)}</span></span>
                {recordable(c) ? <IconChev /> : <span className="chip c">献立のみ</span>}
              </span>
            );
            const r = records[c.id];
            return (
              <Link key={c.id} className="card" href={href("/app/today", i) || "/app/today"} style={{ textDecoration: "none", gap: 8 }}>
                {head}
                {!recordable(c) ? <span className="muted">食べた量の記録は準備中です</span>
                  : !r ? <span className="muted">まだ園から配信されていません</span>
                    : (
                      <>
                        {r.rows.slice(0, 3).map((x, j) => (
                          <span key={j} className="row" style={{ fontSize: 13 }}><span>{x.name}</span><span style={{ display: "flex", gap: 6, alignItems: "center" }}><Meter a={x.amount} /><b style={{ fontSize: 12, minWidth: 48, textAlign: "right" }}>{x.amount.replace("（おかわり）", "")}</b></span></span>
                        ))}
                        {r.left.length ? <span className="chips">{r.left.map((l) => <span key={l} className="chip al">{l} 残し</span>)}</span> : r.allEaten ? <span className="chips"><span className="chip ok">残しなし</span></span> : null}
                      </>
                    )}
              </Link>
            );
          })}
          {tonight}{plan}<Oyatsu />
        </main>
        <TabBar active="home" extra={dateQ} />
        <Track key="track" screen="today" {...ids} records={shown} date={date} />
      </>
    );
  }

  // ---- 子どもを1人選んだとき ----
  const k = kids[ki];
  const call = callOf(k);
  const lunch = dishesFor(k, items, "lunch"), snack = dishesFor(k, items, "snack");
  if (!recordable(k)) {
    return (
      <>
        {header}
        <main className="content">
          <MenuOnlyCard k={k} lunch={lunch} snack={snack} href={href("/app/from", ki, { tab: "daily" })} />
          {tonight}{plan}<Oyatsu />
        </main>
        <TabBar active="home" kid={ki} extra={dateQ} />
        <Track key="track" screen="today" {...ids} />
      </>
    );
  }

  const rec = records[k.id];
  const supabase = await createClient();
  const baby = k.type === "baby";
  const [hist, { data: dis }, { data: growth }, { data: note }] = await Promise.all([
    rec ? loadIngredientHistory(k, ctx.family.facility_id, date, rec.left) : Promise.resolve({}),
    supabase.from("child_dislikes").select("food").eq("child_id", k.id),
    supabase.from("growth_measurements").select("measured_on,height_cm,weight_kg").eq("child_id", k.id).order("measured_on"),
    // 1〜2歳は「今日の食事」画面がないので、園へのメモはこの画面から送る
    baby ? Promise.resolve({ data: null }) : supabase.from("parent_messages").select("body").eq("child_id", k.id).eq("kind", "note").eq("ref_date", date).order("created_at").limit(1),
  ]);
  const ENREC = CONTENT.ENREC as Record<string, unknown>;
  const rows = (rec?.rows ?? []).map((r) => ({ ...r, enrecHref: ENREC[r.dish] ? href("/app/enrecipe", ki, { dish: r.dish }) : undefined }));
  const n = baby ? null : nutFor(day, k);
  const subs = baby ? [] : [...lunch, ...snack].filter((x) => x.sub);
  const main = (lunch.find((x) => x.main) ?? lunch[0])?.name;
  const protoDay = protoDayFor(dishesFor({ type: "toddler", stage: null, allergies: [] }, items, "lunch").map((x) => x.name));
  let points: GrowthPoint[] = (growth ?? []).map((g) => ({ date: g.measured_on, h: g.height_cm == null ? null : Number(g.height_cm), w: g.weight_kg == null ? null : Number(g.weight_kg) }));
  if (!points.length && k.measured_on && (k.height_cm != null || k.weight_kg != null)) points = [{ date: k.measured_on, h: k.height_cm, w: k.weight_kg }];

  return (
    <>
      {header}
      <main className="content">
        <section className="card" aria-label="今日の園ごはん" style={{ padding: 0, overflow: "hidden", gap: 0 }}>
          {rec?.photoUrl
            // eslint-disable-next-line @next/next/no-img-element -- 署名付きURL
            ? <img src={rec.photoUrl} alt={`${call}の今日の給食（食べ終わったあと）`} style={{ width: "100%", height: 190, objectFit: "cover", display: "block" }} />
            : null}
          <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ background: "var(--blue-bg)", borderRadius: 12, padding: "10px 12px", fontSize: 13, lineHeight: 1.6 }}><b style={{ fontSize: 12, display: "block" }}>写真を見ながら、おはなししてみよう</b>{talkFor(k.type, main, protoDay)}</div>
            <div className="row"><h2 style={{ display: "flex", alignItems: "center", gap: 8 }}><span className="dot" aria-hidden="true" />{call}の今日の園ごはん</h2><RecBadge rec={rec} /></div>
            <Link href={href("/app/from", ki, { tab: "daily" })} style={{ alignSelf: "flex-start", fontSize: 12, minHeight: 24 }}>園の「毎日の給食」を見る</Link>
            <div className="chips">{k.className && <span className="chip">{k.className}</span>}<span className="chip">{portion(k)}</span>{k.allergies.length > 0 && <span className="chip al">{k.allergies.join("・")} 除去中</span>}</div>
            {rec ? <DishRows rows={rows} hist={hist} /> : <NotSent />}
            {rec && (
              <div style={{ background: "var(--cream)", borderRadius: 12, padding: 12, display: "flex", flexDirection: "column", gap: 4 }}>
                <span style={{ fontSize: 12, fontWeight: 700 }}>保育士からのひとこと</span><p className="p" style={{ fontSize: 13, whiteSpace: "pre-wrap" }}>{rec.note}</p>
              </div>
            )}
            {n && <div className="nutr" aria-label="今日の昼食の栄養"><div><b>{n.kcal}</b><span>kcal</span></div><div><b>{n.p}</b><span>たんぱく質 g</span></div><div><b>{n.f}</b><span>脂質 g</span></div><div><b>{n.s}</b><span>塩分 g</span></div></div>}
            {subs.length > 0 && (
              <div style={{ background: "var(--orange-bg)", borderRadius: 12, padding: "10px 12px", fontSize: 12, lineHeight: 1.7 }}>
                <b>{k.allergies.join("・")}除去食の置き換え</b>
                {subs.map((x) => <div key={x.key}>{x.name} → <b>{x.sub!.to}</b>（{x.sub!.al}）</div>)}
              </div>
            )}
            {baby && (
              <div className={needsFoodCheck(k, ctx.facility) ? "grid2" : undefined} style={{ gap: 8, display: "grid" }}>
                <Link className="btn sm" href={href("/app/daily", ki)}>今日の食事の詳細</Link>
                {needsFoodCheck(k, ctx.facility) && <Link className="btn sm ghost" href={href("/app/food", ki)}>食材チェック</Link>}
              </div>
            )}
          </div>
        </section>
        {!baby && <NoteForm key={k.id + date} childId={k.id} date={date} sentBody={note?.[0]?.body ?? null} placeholder="例）夜ごはんはカレーを完食。少しせきが出ています。" />}
        {tonight}
        {!baby && <TipsCard childId={k.id} call={call} school={ctx.facility.name} left={rec?.left ?? []} dislikes={(dis ?? []).map((x) => x.food)} />}
        {plan}
        <Oyatsu />
        {points.length ? <Growth call={call} points={points} /> : (
          <section className="card" aria-label="成長の記録">
            <div className="row" style={{ alignItems: "baseline" }}><h2>{call}の成長の記録</h2><span className="muted">園で測定</span></div>
            <p className="p" style={{ fontSize: 13, color: "var(--sub)" }}>園の身体測定データと連携すると、身長・体重の成長曲線がここに表示されます。</p>
          </section>
        )}
        <Link className="card" href={href("/app/recipe", ki)} style={{ flexDirection: "row", alignItems: "center", gap: 14, textDecoration: "none" }}>
          <span className="photo" style={{ width: 72, height: 72, flexShrink: 0, background: "var(--green-bg)", color: "var(--green-ink)" }}>写真</span>
          <span style={{ display: "flex", flexDirection: "column", gap: 4 }}><span style={{ fontSize: 12, color: "var(--green-ink)", fontWeight: 700 }}>園のあの味をおうちで</span><b style={{ fontSize: 15 }}>土曜の園ごはん「そぼろ丼」</b><span style={{ fontSize: 13, textDecoration: "underline" }}>園の配合でつくる</span></span>
        </Link>
      </main>
      <TabBar active="home" kid={ki} extra={dateQ} />
      <Track key="track" screen="today" {...ids} records={rec ? [k.id] : []} date={date} />
    </>
  );
}

