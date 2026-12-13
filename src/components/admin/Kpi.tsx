import { KPIS, judge, pct, type KpiId } from "@/lib/admin/constants";
import type { ClassBar } from "@/lib/admin/load";

export function Badge({ v, target }: { v: number | null; target: number }) {
  const j = judge(v, target);
  return <span className={`badge ${j.key}`}>{j.label}</span>;
}

/** KPI タイル（値・判定・メーター・目標） */
export function KpiTile({ id, v, parts }: { id: KpiId; v: number | null; parts?: [number, number] | null }) {
  const k = KPIS.find((x) => x.id === id)!;
  const ok = v != null && v * 100 >= k.target;
  return (
    <div className="kpi">
      <div className="top"><span>{k.name}</span><Badge v={v} target={k.target} /></div>
      <div className="val">{pct(v)}</div>
      <div className="meter2" role="img" aria-label={`${k.name} ${pct(v)}、目標 ${k.target}%`}>
        <i className={ok ? "ok" : ""} style={{ width: `${Math.min(100, Math.max(0, (v ?? 0) * 100))}%` }} />
        <b style={{ left: `${k.target}%` }} />
      </div>
      <div className="desc"><b>目標 {k.target}%</b>　{k.desc}{parts ? `（${parts[0]}/${parts[1]}）` : ""}</div>
    </div>
  );
}

/** クラス別の積み上げ棒（配信済み・入力済み未配信） */
export function ClassBars({ bars, last }: { bars: ClassBar[]; last?: string }) {
  if (!bars.length) return <p className="sub">在園の0〜2歳児がいるクラスはありません。</p>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {bars.map((c) => {
        const base = Math.max(c.present, 1);
        return (
          <div key={c.id} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div className="row" style={{ fontSize: 13 }}>
              <span><b>{c.name}</b> <span className="sub">{c.age}</span></span>
              <span style={{ fontVariantNumeric: "tabular-nums" }}>{c.sent}/{c.present}人</span>
            </div>
            <div className="stack" role="img" aria-label={`${c.name}：配信済み ${c.sent}人・入力済み未配信 ${c.ready}人・出席 ${c.present}人`}>
              {c.sent > 0 && <span title={`配信済み ${c.sent}人`} style={{ width: `${(c.sent / base) * 100}%`, background: "var(--c-sent)" }} />}
              {c.ready > 0 && <span title={`入力済み・未配信 ${c.ready}人`} style={{ width: `${(c.ready / base) * 100}%`, background: "var(--c-ready)" }} />}
            </div>
          </div>
        );
      })}
      <div className="legend">
        <span><i style={{ background: "var(--c-sent)" }} />配信済み</span>
        <span><i style={{ background: "var(--c-ready)" }} />入力済み・未配信</span>
        {last !== undefined && <span style={{ marginLeft: "auto" }}>最終配信 {last || "—"}</span>}
      </div>
    </div>
  );
}

/** 8KPI の値と判定の一覧 */
export function KpiList({ kpi }: { kpi: Record<KpiId, number | null> }) {
  return (
    <div className="kv">
      {KPIS.map((k) => (
        <div key={k.id}><span>{k.name}<span className="sub">（目標{k.target}%）</span></span><span className="row-g"><b>{pct(kpi[k.id])}</b><Badge v={kpi[k.id]} target={k.target} /></span></div>
      ))}
    </div>
  );
}
