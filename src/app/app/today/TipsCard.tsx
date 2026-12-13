"use client";
import { useState, useTransition } from "react";
import CONTENT from "@/lib/content";
import { toggleDislike } from "./actions";

type Tip = { tips: string[]; recipe: string };
type Alt = { nut: string; alt: string[]; recipe: string };

/** 苦手な食材のカード（食べさせ方のひと工夫／代わりの食材）。苦手な食材は child_dislikes に保存 */
export default function TipsCard({ childId, call, school, left, dislikes: initial }: { childId: string; call: string; school: string; left: string[]; dislikes: string[] }) {
  const TIPS = CONTENT.TIPS as Record<string, Tip>;
  const ALT = CONTENT.ALT as Record<string, Alt>;
  const OPTS = CONTENT.DISLIKE_OPTS as string[];
  const [tab, setTab] = useState<"tips" | "alt">("tips");
  const [dis, setDis] = useState<string[]>(initial);
  const [error, setError] = useState("");
  const [, start] = useTransition();

  const toggle = (o: string) => {
    const on = !dis.includes(o);
    const next = on ? [...dis, o] : dis.filter((x) => x !== o);
    setDis(next);
    setError("");
    start(async () => {
      const r = await toggleDislike(childId, o, on);
      if (!r.ok) { setDis(dis); setError("保存できませんでした。もう一度お試しください"); }
    });
  };
  const tipsLeft = left.filter((i) => TIPS[i]);
  return (
    <section className="card" aria-label="苦手な食材">
      <h2>{call}の苦手、どう食べる？</h2>
      <div className="tabs" role="tablist" style={{ gridTemplateColumns: "repeat(2,minmax(0,1fr))" }}>
        <button className="tab" role="tab" aria-selected={tab === "tips"} onClick={() => setTab("tips")}>食べさせ方のひと工夫</button>
        <button className="tab" role="tab" aria-selected={tab === "alt"} onClick={() => setTab("alt")}>代わりの食材</button>
      </div>
      {tab === "tips" ? (
        <>
          {left.length === 0 && <p className="p" style={{ fontSize: 13, color: "var(--sub)" }}>今日は残した食材はありません。</p>}
          {left.length > 0 && tipsLeft.length === 0 && <p className="p" style={{ fontSize: 13, color: "var(--sub)" }}>今日残した{left.join("・")}のひと工夫は、準備中です。</p>}
          {tipsLeft.map((ing) => (
            <div key={ing} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <b style={{ fontSize: 14 }}>{ing}を残したときのひと工夫</b>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.8 }}>{TIPS[ing].tips.map((x) => <li key={x}>{x}</li>)}</ul>
              <span className="chip ok" style={{ alignSelf: "flex-start" }}>味を変えて：{TIPS[ing].recipe}</span>
            </div>
          ))}
          <span className="muted" style={{ fontSize: 11 }}>{school}の保育士・栄養士のコツです</span>
        </>
      ) : (
        <>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <b style={{ fontSize: 13 }}>{call}の苦手な食材（タップで登録・解除）</b>
            <div className="chips">
              {OPTS.map((o) => <button key={o} className="food" aria-pressed={dis.includes(o)} onClick={() => toggle(o)} style={{ minHeight: 44, fontSize: 13, padding: "2px 12px" }}>{o}</button>)}
            </div>
          </div>
          {error && <div className="err" role="alert">{error}</div>}
          {dis.length ? OPTS.filter((o) => dis.includes(o)).map((o) => (
            <div key={o} style={{ background: "var(--green-bg)", borderRadius: 12, padding: 12, display: "flex", flexDirection: "column", gap: 4, fontSize: 13, lineHeight: 1.7 }}>
              <b>{o}が苦手 → {ALT[o].nut}が足りなくなりやすい</b>
              <span>代わりの食材：{ALT[o].alt.join("・")}</span>
              <span>おすすめ：<b>{ALT[o].recipe}</b></span>
            </div>
          )) : <p className="muted" style={{ margin: 0 }}>苦手な食材を登録すると、足りなくなりやすい栄養と代わりの食材・レシピを提案します。</p>}
        </>
      )}
    </section>
  );
}
