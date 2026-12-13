import Link from "next/link";
import { Suspense } from "react";
import { io } from "next/cache";
import { requireAdmin } from "@/lib/auth/roles";
import { dateLabel, pickDate, timeOf } from "@/lib/dates";
import { loadClassBars, loadOverview } from "@/lib/admin/load";
import { KPIS, pct } from "@/lib/admin/constants";
import { KpiTile, ClassBars } from "@/components/admin/Kpi";
import { TrendChart } from "@/components/admin/LineChart";
import { RefreshButton } from "@/components/admin/RefreshButton";

type SP = { searchParams: Promise<Record<string, string | string[] | undefined>> };
export default function Page(props: SP) {
  return <Suspense fallback={<p className="sub">集計しています…</p>}><Dashboard {...props} /></Suspense>;
}

async function Dashboard({ searchParams }: SP) {
  await io();
  await requireAdmin();
  const date = pickDate((await searchParams).date);
  const ov = await loadOverview(date);
  const p0 = ov.facs.filter((f) => f.fac.status === "p0");
  const bars = await loadClassBars(p0.map((f) => f.fac.id), date);
  const k = ov.p0.kpi;
  const fam = ov.p0.families;
  const funnel = [
    { label: "家族リンク発行", n: fam },
    { label: "初回ログイン", n: ov.p0.loggedIn },
    { label: "週1回以上ひらく", n: ov.p0.weekly },
    { label: "今日の記録を見た", n: ov.p0.viewedToday },
  ];
  const follow = p0.filter((f) => (f.m.kpi.input != null && f.m.kpi.input < 0.9) || (f.m.kpi.view != null && f.m.kpi.view < 0.45));
  const weeksOk = ov.p0.weeks.every((w) => w != null && w >= 0.95);
  const gate = [
    { label: "入力率95%以上を4週つづける", ok: weeksOk, val: `週平均 ${ov.p0.weeks.map((w) => pct(w)).join("・")}` },
    { label: "初回ログイン率70%以上", ok: k.login != null && k.login >= 0.7, val: pct(k.login) },
    { label: "4週継続率50%以上", ok: k.retain != null && k.retain >= 0.5, val: pct(k.retain) },
    { label: "1クラスの入力が5分以内（園ヒアリング）", ok: null, val: "計測中" },
    { label: "アレルギー表示の誤りゼロ", ok: null, val: "園からの報告で確認" },
  ];
  const noService = p0.length > 0 && p0.every((f) => !f.m.serviceDay);
  return (
    <>
      <div className="ph">
        <div>
          <h1>ダッシュボード</h1>
          <p>{dateLabel(date)} 時点・先行{p0.length}施設（0〜2歳児 {ov.p0.kids}人）　<span className="pill">フェーズ0：先行導入</span></p>
        </div>
        <div className="acts"><RefreshButton /></div>
      </div>
      {noService && <div className="note">この日は先行導入の施設で給食（献立・記録）がない日です。入力率・お迎え前配信率・食材単位の記録率・当日閲覧率は「データ待ち」になります。</div>}
      <section className="grid4" aria-label="KPI">
        {KPIS.map((x) => <KpiTile key={x.id} id={x.id} v={k[x.id]} />)}
      </section>
      <section className="card">
        <h2>入力率と当日閲覧率の推移（先行{p0.length}施設・30日）</h2>
        <TrendChart data={ov.p0.series} today={date} />
        <p className="sub" style={{ margin: 0 }}>各日の値は先行導入の施設の値を園児数で重みづけした平均です。給食がない日（日曜・祝日など）は線を切っています。園児数は現在の名簿で数えています。</p>
      </section>
      <section className="card">
        <h2>保護者の利用ファネル（先行{p0.length}施設の家庭数）</h2>
        <div className="funnel" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {funnel.map((s) => (
            <div key={s.label}>
              <span>{s.label}</span>
              <div className="bar" style={{ width: `${fam ? (s.n / fam) * 100 : 0}%` }} role="img" aria-label={`${s.label} ${s.n}家庭`} />
              <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}><b>{s.n}家庭</b> {pct(fam ? s.n / fam : null)}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="grid3">
        <div className="card">
          <div className="row"><h2>今日のクラス別</h2><span className="tag live">ライブ</span></div>
          {p0.length === 0 && <p className="sub">先行導入中の施設はありません。</p>}
          {p0.map((f) => (
            <div key={f.fac.id} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {p0.length > 1 && <h3>{f.fac.name}</h3>}
              <ClassBars bars={bars[f.fac.id] ?? []} last={timeOf(f.m.lastSent)} />
            </div>
          ))}
        </div>
        <div className="card">
          <h2>フェーズ1（50施設）に進む条件</h2>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 8 }}>
            {gate.map((g) => (
              <li key={g.label} className="row" style={{ fontSize: 13, alignItems: "flex-start" }}>
                <span>{g.label}<br /><span className="sub">{g.val}</span></span>
                <span className={`badge ${g.ok === true ? "ok" : g.ok === false ? "ng" : "wait"}`}>{g.ok === true ? "✓ OK" : g.ok === false ? "✕ まだ" : "確認中"}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="card">
          <h2>要フォロー</h2>
          <p className="sub" style={{ margin: 0 }}>入力率 90% 未満、または当日閲覧率 45% 未満の先行導入施設</p>
          {follow.length === 0 ? <p className="sub">該当する施設はありません</p> : (
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
              {follow.map((f) => <li key={f.fac.id} className="row" style={{ fontSize: 13 }}><b>{f.fac.name}</b><span>入力 {pct(f.m.kpi.input)}・閲覧 {pct(f.m.kpi.view)}</span></li>)}
            </ul>
          )}
          <Link className="btn" href="/admin/facilities">保育園管理を見る</Link>
        </div>
      </section>
    </>
  );
}
