"use client";
import { useState } from "react";
import CONTENT from "@/lib/content";

/** 親子おやつ（今週末、親子でつくろう）。作り方を開いたり閉じたりする */
export default function Oyatsu() {
  const o = CONTENT.OYATSU as { name: string; time: string; kid: string; ing: string; steps: string[] };
  const [open, setOpen] = useState(false);
  return (
    <section className="card" aria-label="親子でつくるおやつ" style={{ border: "2px dashed var(--yellow)" }}>
      <div className="row"><span style={{ fontSize: 12, fontWeight: 700 }}>今週末、親子でつくろう</span><span className="chip c">{o.time}</span></div>
      <b style={{ fontSize: 16 }}>{o.name}</b>
      <span style={{ fontSize: 13, color: "var(--sub2)" }}>子どもができること：{o.kid}</span>
      {open && (
        <div id="oyatsu-steps" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <p className="p" style={{ fontSize: 13 }}>材料：{o.ing}</p>
          <ol className="steps">{o.steps.map((s, i) => <li key={i}><span className="num">{i + 1}</span><span>{s}</span></li>)}</ol>
        </div>
      )}
      <button className="btn sm ghost" style={{ alignSelf: "flex-start" }} aria-expanded={open} aria-controls="oyatsu-steps" onClick={() => setOpen(!open)}>{open ? "とじる" : "作り方を見る"}</button>
    </section>
  );
}
