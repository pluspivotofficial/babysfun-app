"use client";
import { useState } from "react";
import { md } from "@/lib/dates";
import { pct } from "@/lib/admin/constants";

type Pt = { date: string; input: number | null; view: number | null };
const W = 1000, H = 280, L = 44, R = 140, T = 12, B = 28;
const SER = [
  { key: "input" as const, name: "園の入力率", color: "var(--c-input)", target: 95 },
  { key: "view" as const, name: "保護者の当日閲覧率", color: "var(--c-view)", target: 50 },
];

/** 入力率と当日閲覧率の推移（SVG・ホバーで縦線とツールチップ） */
export function TrendChart({ data, today }: { data: Pt[]; today: string }) {
  const [hi, setHi] = useState<number | null>(null);
  const n = data.length;
  const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, n - 1);
  const y = (v: number) => T + (1 - v) * (H - T - B);
  const path = (k: "input" | "view") => {
    let d = "", pen = false;
    data.forEach((p, i) => {
      const v = p[k];
      if (v == null) { pen = false; return; }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const lastIdx = (k: "input" | "view") => { for (let i = n - 1; i >= 0; i--) if (data[i][k] != null) return i; return -1; };
  const onMove = (e: React.PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * (W - L - R);
    setHi(Math.max(0, Math.min(n - 1, Math.round((px / (W - L - R)) * (n - 1)))));
  };
  const p = hi != null ? data[hi] : null;
  return (
    <div>
      <div className="legend" style={{ marginBottom: 6 }}>
        {SER.map((s) => <span key={s.key}><i className="line" style={{ background: s.color }} />{s.name}</span>)}
        <span><i className="line" style={{ background: "repeating-linear-gradient(90deg,#555 0 6px,transparent 6px 10px)" }} />目標</span>
      </div>
      <div className="chart">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`入力率と当日閲覧率の推移（${data.length}日）。最終日 入力率 ${pct(data[n - 1]?.input)}・当日閲覧率 ${pct(data[n - 1]?.view)}`}
          tabIndex={0} onKeyDown={(e) => { if (e.key === "ArrowLeft") setHi((h) => Math.max(0, (h ?? n) - 1)); if (e.key === "ArrowRight") setHi((h) => Math.min(n - 1, (h ?? -1) + 1)); }}
          onBlur={() => setHi(null)}>
          {[0, 0.25, 0.5, 0.75, 1].map((g) => (
            <g key={g}>
              <line x1={L} x2={W - R} y1={y(g)} y2={y(g)} stroke="var(--grid)" strokeWidth={1} />
              <text x={L - 6} y={y(g) + 4} fontSize={11} textAnchor="end" fill="#555">{g * 100}%</text>
            </g>
          ))}
          {data.map((d, i) => (i === 0 || i % 5 === 0 || i === n - 1) && (
            <text key={d.date} x={x(i)} y={H - 8} fontSize={11} textAnchor="middle" fill="#555">{md(d.date)}</text>
          ))}
          {SER.map((s) => (
            <g key={s.key}>
              <line x1={L} x2={W - R} y1={y(s.target / 100)} y2={y(s.target / 100)} stroke="#555" strokeWidth={1.5} strokeDasharray="6 4" />
              <text x={W - R + 6} y={y(s.target / 100) + 4} fontSize={11} fill="#444">目標 {s.target}%（{s.key === "input" ? "入力" : "閲覧"}）</text>
            </g>
          ))}
          {hi != null && <line x1={x(hi)} x2={x(hi)} y1={T} y2={H - B} stroke="#999" strokeWidth={1} />}
          {SER.map((s) => <path key={s.key} d={path(s.key)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />)}
          {SER.map((s) => {
            const i = lastIdx(s.key);
            return i >= 0 && <circle key={s.key} cx={x(i)} cy={y(data[i][s.key]!)} r={4} fill={s.color} stroke="#fff" strokeWidth={2} />;
          })}
          {hi != null && SER.map((s) => data[hi][s.key] != null && <circle key={s.key + "h"} cx={x(hi)} cy={y(data[hi][s.key]!)} r={4} fill={s.color} stroke="#fff" strokeWidth={2} />)}
          <rect x={L} y={T} width={W - L - R} height={H - T - B} fill="transparent" onPointerMove={onMove} onPointerLeave={() => setHi(null)} />
        </svg>
        {p && (
          <div className="tip" style={{ left: `${(x(hi!) / W) * 100}%`, top: 0, transform: `translateX(${hi! > n / 2 ? "-105%" : "8px"})` }}>
            <div style={{ marginBottom: 4 }}>{md(p.date)}{p.date === today ? "（今日）" : ""}</div>
            {SER.map((s) => <div key={s.key}><span className="k" style={{ background: s.color }} /><b>{pct(p[s.key])}</b> <span className="sub">{s.name}</span></div>)}
          </div>
        )}
      </div>
      <details className="tv">
        <summary>表で見る</summary>
        <div className="tw" style={{ maxHeight: 240 }}>
          <table>
            <thead><tr><th>日付</th><th className="n">入力率</th><th className="n">当日閲覧率</th></tr></thead>
            <tbody>{data.map((d) => <tr key={d.date}><td>{md(d.date)}</td><td className="n">{pct(d.input)}</td><td className="n">{pct(d.view)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

/** 入力率（直近14日）の縦棒。95%以上は緑 */
export function InputBars({ data }: { data: Pt[] }) {
  const W2 = 420, H2 = 140, Lp = 30, Bp = 20, bw = Math.min(24, (W2 - Lp) / data.length - 2);
  const y = (v: number) => 6 + (1 - v) * (H2 - 6 - Bp);
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W2} ${H2}`} role="img" aria-label={`入力率（直近${data.length}日）`}>
        {[0, 0.5, 1].map((g) => <g key={g}><line x1={Lp} x2={W2} y1={y(g)} y2={y(g)} stroke="var(--grid)" /><text x={Lp - 4} y={y(g) + 4} fontSize={10} textAnchor="end" fill="#555">{g * 100}%</text></g>)}
        {data.map((d, i) => {
          const cx = Lp + ((i + 0.5) * (W2 - Lp)) / data.length;
          const v = d.input;
          return (
            <g key={d.date}>
              {v != null && v > 0 && (
                <path d={`M${cx - bw / 2},${y(0)} V${y(v) + 4} q0,-4 4,-4 H${cx + bw / 2 - 4} q4,0 4,4 V${y(0)} Z`} fill={v >= 0.95 ? "var(--ok)" : "var(--c-input)"}>
                  <title>{`${md(d.date)} ${pct(v)}`}</title>
                </path>
              )}
              {(i % 3 === 0 || i === data.length - 1) && <text x={cx} y={H2 - 6} fontSize={10} textAnchor="middle" fill="#555">{md(d.date)}</text>}
            </g>
          );
        })}
        <line x1={Lp} x2={W2} y1={y(0.95)} y2={y(0.95)} stroke="#555" strokeWidth={1.5} strokeDasharray="6 4" />
      </svg>
    </div>
  );
}
