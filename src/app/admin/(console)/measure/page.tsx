import { Suspense } from "react";
import { io } from "next/cache";
import { requireAdmin } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { EVENTS, KPIS, SURFACE_LABEL, type Surface } from "@/lib/admin/constants";
import { MeasureConsole } from "@/components/admin/MeasureConsole";
import { UsagePanel, type Usage } from "@/components/admin/UsagePanel";
import { todayJST } from "@/lib/dates";

type SP = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default function Page(props: SP) {
  return <Suspense fallback={<p className="sub">読み込み中…</p>}><Measure {...props} /></Suspense>;
}

/** 「YYYY-MM」の月の初日・末日（今月は今日まで） */
function monthRange(m: string, today: string) {
  const [y, mo] = m.split("-").map(Number);
  const last = new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10);
  return { from: `${m}-01`, to: last < today ? last : today };
}

async function Measure({ searchParams }: SP) {
  await io();
  await requireAdmin();
  const db = await createClient();
  const sp = await searchParams;
  const today = todayJST();
  const months = [0, 1, 2].map((i) => {
    const d = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1 - i, 1));
    const key = d.toISOString().slice(0, 7);
    return { key, label: i === 0 ? "今月" : i === 1 ? "先月" : `${+key.slice(5)}月` };
  });
  const m = typeof sp.m === "string" && months.some((x) => x.key === sp.m) ? sp.m : months[0].key;
  const range = monthRange(m, today);
  const ref = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").match(/^https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1];
  const [{ data: usage }, { data: counts }, { data: setting }, { data: events }, { data: staff }] = await Promise.all([
    db.rpc("admin_usage", { p_from: range.from, p_to: range.to }),
    db.from("admin_event_counts").select("*"),
    db.from("settings").select("value").eq("key", "ai_model").maybeSingle(),
    db.from("events").select("id,t,type,surface,staff_id,params").order("t", { ascending: false }).order("id", { ascending: false }).limit(120),
    db.from("staff_accounts").select("id,name"),
  ]);
  const cnt = Object.fromEntries((counts ?? []).map((c) => [c.type, c.n as number]));
  const staffName = Object.fromEntries((staff ?? []).map((s) => [s.id, s.name]));
  const known = new Set(EVENTS.map((e) => e.name));
  const extra = Object.keys(cnt).filter((t) => !known.has(t));
  return (
    <>
      <div className="ph">
        <div><h1>計測</h1><p>イベントの定義と、KPIの計算式。下のログは、園・保護者・管理の画面で記録された実データです。</p></div>
        <div className="acts"><a className="btn" href="/admin/events.csv">ログをCSVで書き出す</a></div>
      </div>
      {usage && <UsagePanel u={usage as Usage} from={range.from} to={range.to} month={m} months={months} supabaseUrl={ref ? `https://supabase.com/dashboard/project/${ref}` : null} />}
      <MeasureConsole model={typeof setting?.value === "string" ? setting.value : "claude-haiku-5-5"} analyze={cnt.ai_analyze ?? 0} apply={cnt.ai_apply ?? 0}
        logs={(events ?? []).map((e) => ({ id: e.id, t: e.t, type: e.type, surface: e.surface as Surface,
          params: { ...(e.params as Record<string, unknown>), ...(e.staff_id ? { staff: e.staff_id, staffName: staffName[e.staff_id] } : {}) } }))} />
      <section className="card">
        <h2>イベントの定義</h2>
        <div className="tw"><table>
          <thead><tr><th>イベント名</th><th>画面</th><th>いつ送るか</th><th>パラメータ</th><th>使うKPI</th><th className="n">件数</th></tr></thead>
          <tbody>
            {EVENTS.map((e) => <tr key={e.name}><td><code>{e.name}</code></td><td>{SURFACE_LABEL[e.surface]}</td><td>{e.trigger}</td><td>{e.params}</td><td>{e.kpi}</td><td className="n">{cnt[e.name] ?? 0}</td></tr>)}
            {extra.map((t) => <tr key={t}><td><code>{t}</code></td><td>—</td><td className="sub">定義にないイベント</td><td /><td /><td className="n">{cnt[t]}</td></tr>)}
          </tbody>
        </table></div>
      </section>
      <section className="card">
        <h2>KPIの計算式</h2>
        <p className="sub" style={{ margin: 0 }}>先行導入の施設全体の値は、施設ごとの値を在園の0〜2歳児の数で重みづけした平均です（値がない施設は除く）。「家庭」は在園の0〜2歳児がいる家族（招待コード）。日付はすべて日本時間です。</p>
        <div className="tw" style={{ maxHeight: "none" }}><table>
          <thead><tr><th>KPI</th><th className="n">目標</th><th>説明</th><th>計算式</th><th>元データ</th></tr></thead>
          <tbody>{KPIS.map((k) => <tr key={k.id}><td style={{ whiteSpace: "nowrap" }}><b>{k.name}</b></td><td className="n">{k.target}%</td><td>{k.desc}</td><td style={{ minWidth: 320 }}>{k.formula}</td><td>{k.source}</td></tr>)}</tbody>
        </table></div>
      </section>
    </>
  );
}
