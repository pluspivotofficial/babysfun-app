"use client";
import { useState } from "react";

/** 段取り表：時間のかかる料理から順に。煮ている間に次の下ごしらえをする */
export function ScheduleButton({ dishes, sat }: { dishes: { name: string; time: string }[]; sat: string }) {
  const [open, setOpen] = useState(false);
  const min = (t: string) => Number(t.replace(/\D/g, "")) || 0;
  const order = [...dishes].sort((a, b) => min(b.time) - min(a.time));
  const day = `${Number(sat.slice(5, 7))}/${Number(sat.slice(8, 10))}（土）`;
  return (
    <>
      <button type="button" className="btn ghost" onClick={() => setOpen(true)} aria-haspopup="dialog">段取り表</button>
      {open && (
        <div className="sheet-bg" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sched-t">
            <h2 id="sched-t" style={{ margin: 0, fontSize: 18 }}>{day}の段取り表</h2>
            <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>時間のかかる料理から火にかけて、煮ている間に次の料理の下ごしらえをします。離乳食の分は、味付けの前に取り分けてください。</p>
            <ol className="steps">
              <li><span className="num">0</span><span>野菜をまとめて洗って切る（にんじんは千切りと乱切りに分けておく）</span></li>
              {order.map((d, i) => <li key={d.name}><span className="num">{i + 1}</span><span>{d.name}（{d.time}）{i === 0 ? "：最初に火にかける" : "：前の料理を煮ている間に"}</span></li>)}
              <li><span className="num">{order.length + 1}</span><span>冷めたら小分けにして、日付を書いて冷蔵・冷凍する</span></li>
            </ol>
            <button type="button" className="btn block ghost" onClick={() => setOpen(false)}>閉じる</button>
          </div>
        </div>
      )}
    </>
  );
}
