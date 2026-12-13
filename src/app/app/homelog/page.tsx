import { Suspense } from "react";
import { io } from "next/cache";
import { Loading } from "@/components/parent/b/Loading";
import Link from "next/link";
import { loadFamily } from "@/lib/parent/load";
import { recordable } from "@/lib/parent/labels";
import { addDays, md, pickDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { foodNGReason } from "@/lib/domain/nutrition";
import { SubHeader, TabBar } from "@/components/parent/Shell";
import { KidTabs } from "@/components/parent/b/KidTabs";
import { ScreenView } from "@/components/parent/b/ScreenView";
import { loadFoods, loadTonight, nutChild, pickRecordKid } from "@/lib/parent/b/data";
import { HomeLogClient, type SlotCode } from "./HomeLogClient";
import s from "@/components/parent/b/b.module.css";

export const metadata = { title: "おうちごはん記録" };

const SLOT_CODES: Record<SlotCode, { slot: string; label: string }> = {
  morning: { slot: "朝", label: "朝ごはん" },
  snack: { slot: "間食", label: "おやつ" },
  dinner: { slot: "夕", label: "夜ごはん" },
};

export default function HomeLogPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <Suspense fallback={<Loading />}><Inner searchParams={searchParams} /></Suspense>;
}

async function Inner({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await io();
  const sp = await searchParams;
  const ctx = await loadFamily();
  const today = pickDate(sp.date);
  const yesterday = addDays(today, -1);
  const day = sp.day === yesterday ? yesterday : today;
  // ?slot=morning|snack|dinner（朝|間食|夕 でもよい）。既定は夜ごはん
  const slotCode: SlotCode = sp.slot === "morning" || sp.slot === "朝" ? "morning" : sp.slot === "snack" || sp.slot === "間食" ? "snack" : "dinner";
  const picked = pickRecordKid(ctx.children, sp.kid);
  const screen = <ScreenView screen="homelog" familyId={ctx.family.id} facilityId={ctx.family.facility_id} />;

  if (!picked) {
    return (
      <>
        <SubHeader title="おうちごはん" />
        <main className="content">
          {screen}
          <section className="card">
            <h2>おうちごはんの記録は準備中です</h2>
            <p className="p">おうちごはんの記録と栄養レポートは、いまは0〜2歳のお子さまが対象です。3〜5歳のお子さまの記録は準備中です。</p>
            <Link className="btn sm ghost" href="/app">ホームへ戻る</Link>
          </section>
        </main>
        <TabBar active="home" />
      </>
    );
  }
  const { child, index } = picked;
  const slot = SLOT_CODES[slotCode].slot;
  const supabase = await createClient();
  const [{ data: rows }, foods, tonight] = await Promise.all([
    supabase.from("home_logs").select("id,slot,food_id,amount,photo_path,photo_kind,created_at").eq("child_id", child.id).eq("date", day).order("created_at"),
    loadFoods(),
    loadTonight(ctx, today),
  ]);
  const photoRows = (rows ?? []).filter((r) => r.photo_path && r.slot === slot);
  const paths = photoRows.map((r) => r.photo_path as string);
  const urls: Record<string, string> = {};
  if (paths.length) {
    const { data: signed } = await supabase.storage.from("home-photos").createSignedUrls(paths, 3600);
    for (const x of signed ?? []) if (x.path && x.signedUrl) urls[x.path] = x.signedUrl;
  }
  const photo = (kind: "before" | "after") => {
    const r = photoRows.filter((x) => x.photo_kind === kind).at(-1);
    return r && urls[r.photo_path as string] ? urls[r.photo_path as string] : null;
  };
  const nc = nutChild(child);
  const logs = (rows ?? []).filter((r) => r.food_id && r.slot === slot).map((r) => ({
    id: r.id as string, food: foods.find((f) => f.id === r.food_id)?.n ?? String(r.food_id), amount: Number(r.amount),
  }));
  const t = tonight.pick?.dish;
  const tonightFoods = t ? t.logFoods.filter((id) => { const f = foods.find((x) => x.id === id); return f && !foodNGReason(nc, f); }) : [];
  const q = (o: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const base = { date: sp.date, kid: String(index), day: day === today ? undefined : day, slot: slotCode === "dinner" ? undefined : slotCode, ...o };
    for (const [k, v] of Object.entries(base)) if (v) p.set(k, v);
    return `/app/homelog?${p.toString()}`;
  };

  return (
    <>
      <SubHeader title={`${child.call_name}のおうちごはん`} />
      <main className="content">
        {screen}
        <KidTabs kids={ctx.children} show={recordable} current={index} basePath="/app/homelog" query={{ date: sp.date, day: sp.day, slot: slotCode === "dinner" ? undefined : slotCode }} />
        <section className="card" style={{ gap: 10 }}>
          <div className={s.seg} role="tablist" aria-label="日付" style={{ gridTemplateColumns: "repeat(2,minmax(0,1fr))" }}>
            {[[today, "今日"], [yesterday, "きのう"]].map(([d, l]) => (
              <Link key={d} role="tab" aria-selected={day === d} className={s.segBtn} replace scroll={false}
                href={q({ day: d === today ? undefined : d })}>{l} {md(d)}</Link>
            ))}
          </div>
          <div className={s.seg} role="tablist" aria-label="時間帯" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
            {(Object.keys(SLOT_CODES) as SlotCode[]).map((c) => (
              <Link key={c} role="tab" aria-selected={slotCode === c} className={s.segBtn} replace scroll={false}
                href={q({ slot: c === "dinner" ? undefined : c })}>{SLOT_CODES[c].label}</Link>
            ))}
          </div>
        </section>
        <HomeLogClient
          key={`${child.id}|${day}|${slot}`}
          childId={child.id} date={day} slot={slot} slotCode={slotCode} slotLabel={SLOT_CODES[slotCode].label}
          dayLabel={`${day === today ? "今日" : "きのう"} ${md(day)}`}
          photos={{ before: photo("before"), after: photo("after") }}
          logs={logs}
          foods={foods.map((f) => ({ id: f.id, n: f.n, cat: f.cat, ng: foodNGReason(nc, f) }))}
          tonight={slot === "夕" && t && tonightFoods.length ? { name: t.name, foods: tonightFoods } : null}
          nutriHref={`/app/nutri?${new URLSearchParams({ ...(sp.date ? { date: sp.date } : {}), kid: String(index) })}`}
        />
      </main>
      <TabBar active="home" />
    </>
  );
}
