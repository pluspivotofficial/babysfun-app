"use client";
import { useState } from "react";
import Link from "next/link";
import { lv } from "@/components/parent/home/helpers";

export type Row = { name: string; dish: string; ing: string[]; amount: string; left: string[]; reason: string; enrecHref?: string };
export type Hist = Record<string, { rows: { date: string; dish: string; amount: string }[]; sum: string }>;

function Meter({ a }: { a: string }) {
  const n = lv(a);
  return <span className="meter" aria-hidden="true">{[1, 2, 3].map((i) => <i key={i} className={n >= i ? "on" : ""} />)}</span>;
}

/** 今日の園ごはん（くわしく）の料理の行。残した食材を押すと「いつもは？」（直近4週）を開く */
export default function DishRows({ rows, hist }: { rows: Row[]; hist: Hist }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      {rows.map((r, ri) => {
        const hk = r.left.find((i) => open === `${ri}|${i}`);
        return (
          <div key={ri} style={{ borderTop: "1px solid var(--gray)", padding: "8px 0", display: "flex", flexDirection: "column", gap: 6 }}>
            <div className="row"><span style={{ fontSize: 14 }}>{r.name}</span><span style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}><Meter a={r.amount} /><b style={{ fontSize: 12, minWidth: 56, textAlign: "right" }}>{r.amount}</b></span></div>
            {r.reason && <span className="chip g" style={{ alignSelf: "flex-start" }}>残した理由：{r.reason}</span>}
            {r.ing.length > 0 && (
              <div className="chips">
                {r.ing.map((i) => r.left.includes(i)
                  ? hist[i]
                    ? <button key={i} className="chip al" aria-expanded={open === `${ri}|${i}`} onClick={() => setOpen(open === `${ri}|${i}` ? null : `${ri}|${i}`)} style={{ border: "none", cursor: "pointer", minHeight: 28 }}>{i} 残し ▾ いつもは？</button>
                    : <span key={i} className="chip al">{i} 残し</span>
                  : <span key={i} className="chip g">{i}</span>)}
              </div>
            )}
            {hk && hist[hk] && (
              <div style={{ background: "var(--cream)", borderRadius: 12, padding: "10px 12px", fontSize: 12, lineHeight: 1.7 }}>
                <b>{hk}のこれまで（直近4週）</b>
                {hist[hk].rows.map((h, j) => <div key={j} className="row"><span>{h.date.slice(5).replace("-", "/")} {h.dish}</span><b>{h.amount}</b></div>)}
                <div style={{ marginTop: 4 }}>{hist[hk].sum}</div>
              </div>
            )}
            {r.enrecHref && <Link className="btn xs ghost" href={r.enrecHref} style={{ alignSelf: "flex-start", minHeight: 44 }}>園の作り方を見る</Link>}
          </div>
        );
      })}
    </div>
  );
}
