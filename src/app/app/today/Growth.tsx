"use client";
import { useState } from "react";
import CONTENT from "@/lib/content";

export type GrowthPoint = { date: string; h: number | null; w: number | null };

/** 成長曲線（園で測定した身長・体重）。帯はデザイン用のイメージ */
export default function Growth({ call, points }: { call: string; points: GrowthPoint[] }) {
  const [tab, setTab] = useState<"w" | "h">("w");
  const last = points[points.length - 1], prev = points[points.length - 2];
  const label = (d: string) => d.slice(5).replace("-", "/");
  const diff = (a: number | null | undefined, b: number | null | undefined) => (a != null && b != null ? `${a - b >= 0 ? "+" : ""}${(a - b).toFixed(1)}` : null);
  const BANDS = CONTENT.GROWTH_BANDS as Record<"w" | "h", { lo: number; hi: number; band: [number, number][] }>;

  const chart = (key: "w" | "h") => {
    const unit = key === "w" ? "kg" : "cm";
    const pts = points.filter((p) => p[key] != null) as (GrowthPoint & Record<"w" | "h", number>)[];
    if (pts.length < 2) return <p className="muted" style={{ margin: 0 }}>測定が2回以上になると、グラフを表示します。</p>;
    const B = BANDS[key];
    const vals = pts.map((p) => p[key]);
    const lo = Math.min(B.lo, Math.floor(Math.min(...vals))), hi = Math.max(B.hi, Math.ceil(Math.max(...vals)));
    const W = 320, H = 140, pl = 34, pr = 20, pt = 10, pb = 22, n = pts.length;
    const x = (i: number) => pl + (i * (W - pl - pr)) / (n - 1), y = (v: number) => pt + ((hi - v) * (H - pt - pb)) / (hi - lo);
    // 帯は試作の5点を、測定の点の数に合わせて当てはめる
    const band = pts.map((_, i) => B.band[Math.min(B.band.length - 1, Math.round((i * (B.band.length - 1)) / Math.max(1, n - 1)))]);
    const bandPath = band.map((b, i) => `${i ? "L" : "M"}${x(i)},${y(b[1])}`).join("") + band.slice().reverse().map((b, j) => `L${x(n - 1 - j)},${y(b[0])}`).join("") + "Z";
    const line = pts.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p[key])}`).join("");
    const ticks = [lo, (lo + hi) / 2, hi];
    return (
      <svg role="img" aria-label={`${key === "w" ? "体重" : "身長"}の推移：${pts.map((p) => `${label(p.date)} ${p[key]}${unit}`).join("、")}`} viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto" }}>
        {ticks.map((t) => <g key={t}><line x1={pl} x2={W - pr} y1={y(t)} y2={y(t)} stroke="#EEE" /><text x={pl - 6} y={y(t) + 4} textAnchor="end" fontSize="10" fill="#555">{t}</text></g>)}
        <path d={bandPath} fill="#EAF6E0" />
        <path d={line} fill="none" stroke="#FC700A" strokeWidth={2.5} />
        {pts.map((p, i) => <circle key={i} cx={x(i)} cy={y(p[key])} r={i === n - 1 ? 4.5 : 3} fill={i === n - 1 ? "#FC700A" : "#fff"} stroke="#FC700A" strokeWidth={2} />)}
        {pts.map((p, i) => <text key={"t" + i} x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fill="#555">{label(p.date)}</text>)}
      </svg>
    );
  };
  return (
    <section className="card" aria-label="成長の記録">
      <div className="row" style={{ alignItems: "baseline" }}><h2>{call}の成長曲線</h2><span className="muted">園で測定 {label(last.date)}</span></div>
      <div className="grid2">
        <div className="stat"><span className="muted">身長</span><b>{last.h != null ? `${last.h.toFixed(1)} cm` : "—"}</b>{diff(last.h, prev?.h) && <span className="muted" style={{ fontSize: 11 }}>前回 {diff(last.h, prev?.h)}cm</span>}</div>
        <div className="stat"><span className="muted">体重</span><b>{last.w != null ? `${last.w.toFixed(1)} kg` : "—"}</b>{diff(last.w, prev?.w) && <span className="muted" style={{ fontSize: 11 }}>前回 {diff(last.w, prev?.w)}kg</span>}</div>
      </div>
      <div className="tabs" role="tablist" aria-label="グラフの種類" style={{ gridTemplateColumns: "repeat(2,minmax(0,1fr))" }}>
        <button className="tab" role="tab" aria-selected={tab === "w"} onClick={() => setTab("w")}>体重</button>
        <button className="tab" role="tab" aria-selected={tab === "h"} onClick={() => setTab("h")}>身長</button>
      </div>
      {chart(tab)}
      <p className="muted" style={{ margin: 0, fontSize: 11, lineHeight: 1.6 }}>緑の帯：乳幼児身体発育曲線（厚生労働省）の目安の範囲。※帯はデザイン用のイメージです。「やせ・太りすぎ」の判定はアプリでは行いません。気になることは、かかりつけ医や健診でご相談ください。</p>
    </section>
  );
}
