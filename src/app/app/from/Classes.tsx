"use client";
import { useState } from "react";

export type ClassMeal = { meal: string; items: string[]; nut?: (string | number)[] | null; subs?: { name: string; to: string; al: string }[]; subsTitle?: string };
export type ClassBox = { id: string; label: string; kids: string[]; meals: ClassMeal[]; empty?: string };

const NUT_LABELS = ["エネルギー kcal", "たんぱく質 g", "カルシウム mg", "鉄 mg", "食塩相当量 g"];

/** 毎日の給食：クラス（区分）ごとの開閉カード。最初は今の子のクラスだけ開く */
export default function Classes({ boxes, mine }: { boxes: ClassBox[]; mine: string }) {
  const [open, setOpen] = useState<Record<string, boolean>>({ [mine]: true });
  const toggle = (id: string) => setOpen((o) => ({ ...o, [id]: !o[id] }));
  return (
    <>
      {boxes.map((c) => {
        const isOpen = !!open[c.id];
        return (
          <section key={c.id} className="card" style={{ gap: 0, padding: 0, overflow: "hidden" }}>
            <button aria-expanded={isOpen} aria-controls={`cls-${c.id}`} onClick={() => toggle(c.id)}
              style={{ minHeight: 56, border: "none", background: c.id === mine ? "var(--cream)" : "#fff", padding: "0 16px", display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer", width: "100%" }}>
              <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}><b style={{ fontSize: 16 }}>{c.label}</b>{c.kids.map((n) => <span key={n} className="chip y">{n}</span>)}</span>
              <span aria-hidden="true" style={{ fontSize: 18 }}>{isOpen ? "−" : "＋"}</span>
            </button>
            {isOpen && (
              <div id={`cls-${c.id}`} style={{ padding: "4px 16px 16px", display: "flex", flexDirection: "column", gap: 14 }}>
                {c.meals.length === 0 && <p className="p" style={{ color: "var(--sub)" }}>{c.empty ?? "この日の献立はありません。"}</p>}
                {c.meals.map((m) => (
                  <div key={m.meal} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <h3 style={{ margin: 0, fontSize: 14, display: "flex", alignItems: "center", gap: 8 }}><span className="dot" aria-hidden="true" />{m.meal}</h3>
                    <div className="photo" style={{ height: m.meal === "昼食" ? 150 : 100 }}>{c.label}の{m.meal}の写真</div>
                    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.8 }}>{m.items.map((it, i) => <li key={i}>{it}</li>)}</ul>
                    {m.nut && (
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(5,minmax(0,1fr))", gap: 4, textAlign: "center", borderTop: "1px solid var(--line)", paddingTop: 10 }}>
                        {m.nut.map((v, i) => <div key={i}><b style={{ display: "block", fontSize: 15 }}>{v}</b><span style={{ fontSize: 10, color: "var(--sub)" }}>{NUT_LABELS[i]}</span></div>)}
                      </div>
                    )}
                    {m.subs && m.subs.length > 0 && (
                      <div style={{ background: "var(--orange-bg)", borderRadius: 12, padding: "10px 12px", fontSize: 12, lineHeight: 1.7 }}>
                        <b>{m.subsTitle}</b>{m.subs.map((s) => <div key={s.name}>{s.name} → <b>{s.to}</b>（{s.al}）</div>)}
                      </div>
                    )}
                  </div>
                ))}
                <button className="btn sm ghost" onClick={() => toggle(c.id)} style={{ alignSelf: "center" }}>閉じる</button>
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}
