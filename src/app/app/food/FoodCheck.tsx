"use client";
import { useRef, useState, useTransition } from "react";
import { pickFood, sendFoodList, setMemo, setReaction } from "./actions";

export type Tried = { key: string; label: string; date: string; reaction: string | null; memo: string; picked: boolean };
type Group = { t: string; items: { id: string; label: string; na: boolean }[] };
const REACTIONS = ["問題なし", "口のまわりが少し赤い", "食べなかった"];
const md = (d: string) => d.slice(5).replace("-", "/");

/** 食材チェック（選んだ食材・試した食材・反応・メモを food_checks に保存） */
export default function FoodCheck({ childId, stage, groups, initial, guide }: { childId: string; stage: string; groups: Group[]; initial: Tried[]; guide: React.ReactNode }) {
  const [rows, setRows] = useState<Tried[]>(initial);
  const [toast, setToast] = useState("");
  const [, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = (m: string) => { setToast(m); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setToast(""), 1800); };
  const total = groups.flatMap((g) => g.items).filter((x) => !x.na).length;
  const picked = new Set(rows.filter((r) => r.picked).map((r) => r.key));

  const toggle = (id: string, label: string) => {
    const on = !picked.has(id);
    const prev = rows;
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" });
    setRows(on
      ? [{ key: id, label, date: today, reaction: "問題なし", memo: rows.find((r) => r.key === id)?.memo ?? "", picked: true }, ...rows.filter((r) => r.key !== id)]
      : rows.map((r) => (r.key === id ? { ...r, picked: false } : r)));
    start(async () => {
      const r = await pickFood(childId, id, on);
      if (!r.ok) { setRows(prev); show(r.error); }
    });
  };
  const react = (key: string, reaction: string) => {
    const prev = rows;
    setRows(rows.map((r) => (r.key === key ? { ...r, reaction } : r)));
    start(async () => { const r = await setReaction(childId, key, reaction); if (!r.ok) { setRows(prev); show(r.error); } else show("園に伝えました"); });
  };
  const memo = (key: string, value: string) => {
    const before = initial.find((r) => r.key === key)?.memo;
    if (value === before) return;
    start(async () => { const r = await setMemo(childId, key, value); show(r.ok ? "メモを保存しました" : r.error); });
  };

  return (
    <section className="card" style={{ gap: 14 }}>
      <div className="row"><h2>{stage}の食材チェック</h2><b style={{ fontSize: 18 }}>{picked.size}<span style={{ fontSize: 13, color: "var(--sub2)" }}> / {total}</span></b></div>
      {guide}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <b style={{ fontSize: 14 }}>最近おうちで試した食材</b>
        {rows.length === 0 && <p className="muted" style={{ margin: 0 }}>まだ記録はありません。</p>}
        {rows.map((t) => (
          <div key={t.key} style={{ border: "1px solid var(--line)", borderRadius: 12, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 6 }}>
            <div className="row"><b style={{ fontSize: 14 }}>{t.label}</b><span className="muted">{md(t.date)} に試した</span></div>
            <div className="chips" role="group" aria-label={`${t.label}の反応`}>
              {REACTIONS.map((v) => <button key={v} className="food" aria-pressed={t.reaction === v} onClick={() => react(t.key, v)} style={{ minHeight: 44, fontSize: 12, padding: "2px 10px" }}>{v}</button>)}
            </div>
            <input className="text" type="text" aria-label={`${t.label}のメモ`} placeholder="メモ（量・様子など）" defaultValue={t.memo} maxLength={300}
              onBlur={(e) => memo(t.key, e.target.value)} style={{ minHeight: 44, padding: "0 10px", fontSize: 13 }} />
          </div>
        ))}
        <span className="muted" style={{ fontSize: 11 }}>下の食材を新しく選ぶと、今日の日付でここに追加されます。気になる反応は園と共有されます。</span>
      </div>
      <b style={{ fontSize: 14 }}>おうちで食べた食材をえらんでください</b>
      <div style={{ fontSize: 11, color: "var(--sub2)" }}>グレー：アレルギーで除去中</div>
      {groups.map((g) => (
        <div key={g.t} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <h3 style={{ margin: 0, fontSize: 13, color: "var(--sub2)" }}>{g.t}</h3>
          <div className="fgrid">{g.items.map((it) => <button key={it.id} className="food" aria-pressed={picked.has(it.id) && !it.na} disabled={it.na} onClick={() => toggle(it.id, it.label)}>{it.label}{it.na ? "（除去中）" : ""}</button>)}</div>
        </div>
      ))}
      <button className="btn block" onClick={() => start(async () => { const r = await sendFoodList(childId, stage); show(r.ok ? "園に送りました" : r.error); })}>更新して園に送る</button>
      {toast && <div className="toast" role="status">{toast}</div>}
    </section>
  );
}
