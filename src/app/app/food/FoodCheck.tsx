"use client";
import { useMemo, useRef, useState, useTransition } from "react";
import { FC_STAGE_INFO, focusStage, summarize, type FcCheck, type FcFood, type FcStage } from "@/lib/domain/foodcheck";
import { sendToNursery, setEaten, setMemo, setReaction } from "./actions";

const REACTIONS = ["問題なし", "口のまわりが少し赤い", "食べなかった"];
const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" });

/**
 * 0歳クラスの食材チェック。献立Labo の食材を月齢区分（初期→中期→後期→完了期→乳児食）ごとに並べ、
 * おうちで食べた食材に「食べた」をつける。記録は food_checks（食材ID）に保存し、献立Labo に書き出す。
 */
export default function FoodCheck({ childId, call, foods, initial, allergies, nurseryStage }: {
  childId: string; call: string; foods: FcFood[]; initial: FcCheck[]; allergies: string[]; nurseryStage: string | null;
}) {
  const [checks, setChecks] = useState<FcCheck[]>(initial);
  const sums = useMemo(() => summarize(foods, checks, allergies), [foods, checks, allergies]);
  const [stage, setStage] = useState<FcStage | null>(() => focusStage(summarize(foods, initial, allergies), nurseryStage));
  const [onlyTodo, setOnlyTodo] = useState(false);
  const [toast, setToast] = useState("");
  const [, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = (m: string) => { setToast(m); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setToast(""), 2000); };

  const cur = sums.find((s) => s.stage === stage) ?? sums[0];
  const total = sums.reduce((a, s) => a + s.total, 0), eaten = sums.reduce((a, s) => a + s.eaten, 0);
  const byId = new Map(foods.map((f) => [f.id, f]));
  const recent = checks.filter((c) => c.eaten && c.date).sort((a, b) => `${b.date}|${b.at ?? ""}`.localeCompare(`${a.date}|${a.at ?? ""}`)).slice(0, 5);

  const toggle = (id: string, on: boolean) => {
    const prev = checks;
    const old = checks.find((c) => c.id === id);
    setChecks(on
      ? [...checks.filter((c) => c.id !== id), { id, eaten: true, date: today(), reaction: "問題なし", memo: old?.memo ?? "", at: new Date().toISOString() }]
      : checks.map((c) => (c.id === id ? { ...c, eaten: false } : c)));
    start(async () => {
      const r = await setEaten(childId, id, on);
      if (!r.ok) { setChecks(prev); show(r.error); }
    });
  };
  const react = (id: string, reaction: string) => {
    const prev = checks;
    setChecks(checks.map((c) => (c.id === id ? { ...c, reaction } : c)));
    start(async () => {
      const r = await setReaction(childId, id, reaction);
      if (!r.ok) { setChecks(prev); show(r.error); } else show(reaction === "問題なし" ? "保存しました" : "園に知らせました");
    });
  };
  const memo = (id: string, value: string) => {
    if (value === (checks.find((c) => c.id === id)?.memo ?? "")) return;
    setChecks(checks.map((c) => (c.id === id ? { ...c, memo: value } : c)));
    start(async () => { const r = await setMemo(childId, id, value); show(r.ok ? "メモを保存しました" : r.error); });
  };

  if (!cur) {
    return <section className="card"><h2 style={{ fontSize: 15 }}>食材の一覧はまだありません</h2><p className="muted" style={{ margin: 0 }}>園で準備ができると、ここに食材が表示されます。</p></section>;
  }
  const info = FC_STAGE_INFO[cur.stage];
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

  return (
    <>
      {/* 全体の進み具合 */}
      <section className="card" style={{ gap: 10 }}>
        <div className="row" style={{ alignItems: "flex-end" }}>
          <div><b style={{ fontSize: 15, display: "block" }}>おうちで食べた食材</b><span className="muted" style={{ fontSize: 12 }}>ぜんぶで {total} 食材</span></div>
          <b style={{ fontSize: 28, lineHeight: 1 }}>{eaten}<span style={{ fontSize: 14, color: "var(--sub2)" }}> / {total}</span></b>
        </div>
        <div role="tablist" aria-label="月齢区分" style={{ display: "grid", gridTemplateColumns: `repeat(${sums.length}, minmax(0,1fr))`, gap: 6 }}>
          {sums.map((s) => {
            const done = s.total > 0 && s.eaten >= s.total;
            const sel = s.stage === cur.stage;
            return (
              <button key={s.stage} role="tab" aria-selected={sel} onClick={() => setStage(s.stage)}
                aria-label={`${s.stage}：${s.total}食材中${s.eaten}食材${done ? "（そろいました）" : ""}${nurseryStage === s.stage ? "・いま園で提供中" : ""}`}
                style={{
                  minHeight: 64, borderRadius: 12, cursor: "pointer", padding: "6px 2px", display: "flex", flexDirection: "column", alignItems: "center", gap: 2,
                  border: sel ? "2px solid var(--ink)" : "1.5px solid var(--line2)", background: done ? "var(--green-bg)" : sel ? "var(--cream)" : "#fff", color: "var(--ink)",
                }}>
                <b style={{ fontSize: 13 }}>{s.stage}</b>
                <span style={{ fontSize: 11, color: done ? "var(--green-ink)" : "var(--sub2)", fontWeight: done ? 700 : 400 }}>{done ? "✓ そろった" : `${s.eaten}/${s.total}`}</span>
                {nurseryStage === s.stage && <span style={{ fontSize: 9, background: "var(--yellow)", borderRadius: 6, padding: "0 4px", fontWeight: 700 }}>いま園</span>}
              </button>
            );
          })}
        </div>
      </section>

      {/* えらんだ段階の食材 */}
      <section className="card" style={{ gap: 12 }} aria-label={`${cur.stage}の食材`}>
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <div className="row"><h2 style={{ fontSize: 17 }}>{cur.stage}の食材</h2><b>{cur.eaten}<span style={{ fontSize: 12, color: "var(--sub2)" }}> / {cur.total}</span></b></div>
          <span className="muted" style={{ fontSize: 12 }}>{info.age}・{info.desc}</span>
          <span className="gbar" aria-hidden="true" style={{ marginTop: 4, background: "var(--gray)" }}><i style={{ width: `${pct(cur.eaten, cur.total)}%`, background: "var(--green)" }} /></span>
        </div>
        {cur.total > 0 && cur.eaten >= cur.total && <div className="done">{cur.stage}の食材がそろいました。園と相談しながら次の段階へ進めます。</div>}
        <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13, minHeight: 44 }}>
          <input type="checkbox" checked={onlyTodo} onChange={(e) => setOnlyTodo(e.target.checked)} style={{ width: 20, height: 20 }} />
          まだ食べていない食材だけ表示
        </label>
        {cur.groups.map((g) => {
          const items = onlyTodo ? g.items.filter((i) => !i.eaten && !i.blocked) : g.items;
          if (!items.length) return null;
          return (
            <div key={g.group} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: 13, color: "var(--sub2)" }}>{g.label}<span style={{ fontWeight: 400 }}>{g.items.every((i) => i.blocked) ? "（除去中）" : `（${g.items.filter((i) => i.eaten && !i.blocked).length}/${g.items.filter((i) => !i.blocked).length}）`}</span></h3>
              <div className="fgrid">
                {items.map((it) => (
                  <button key={it.id} className="food" aria-pressed={it.eaten && !it.blocked} disabled={!!it.blocked} onClick={() => toggle(it.id, !it.eaten)}
                    aria-label={`${it.name}${it.blocked ? `（${it.blocked}アレルギーで除去中）` : it.eaten ? "：食べた" : "：まだ"}`}
                    style={{ flexDirection: "column", alignItems: "flex-start", justifyContent: "center", textAlign: "left", minHeight: 56, gap: 2, padding: "6px 10px" }}>
                    <span style={{ lineHeight: 1.3 }}>{it.name}</span>
                    <span aria-hidden="true" style={{ fontSize: 11, fontWeight: 700, whiteSpace: "nowrap", color: it.blocked ? "#666" : it.eaten ? "var(--green-ink)" : "var(--sub)" }}>
                      {it.blocked ? "除去中" : it.eaten ? `✓ 食べた${it.date ? ` ${md(it.date)}` : ""}` : "まだ"}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
        {onlyTodo && cur.eaten >= cur.total && <p className="muted" style={{ margin: 0 }}>この段階で、まだの食材はありません。</p>}
        {cur.blocked > 0 && <span className="muted" style={{ fontSize: 11 }}>「除去中」はアレルギー（{allergies.join("・")}）で食べない食材です。数には入れていません。加工品は原材料の表示も確かめてください。</span>}
      </section>

      {/* 最近食べた食材の様子 */}
      <section className="card" style={{ gap: 8 }}>
        <h2 style={{ fontSize: 15 }}>最近おうちで食べた食材</h2>
        {recent.length === 0 && <p className="muted" style={{ margin: 0 }}>まだ記録はありません。上の食材をタップすると、今日の日付でここに出ます。</p>}
        {recent.map((c) => {
          const f = byId.get(c.id);
          if (!f) return null;
          return (
            <div key={c.id} style={{ border: "1px solid var(--line)", borderRadius: 12, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 6 }}>
              <div className="row"><b style={{ fontSize: 14 }}>{f.name}<span className="muted" style={{ fontWeight: 400, fontSize: 11 }}>（{f.stage}）</span></b><span className="muted">{md(c.date!)} に食べた</span></div>
              <div className="chips" role="group" aria-label={`${f.name}を食べたときの様子`}>
                {REACTIONS.map((v) => <button key={v} className="food" aria-pressed={c.reaction === v} onClick={() => react(c.id, v)} style={{ minHeight: 44, fontSize: 12, padding: "2px 10px" }}>{v}</button>)}
              </div>
              <input className="text" type="text" aria-label={`${f.name}のメモ`} placeholder="メモ（量・様子など）" defaultValue={c.memo} maxLength={300}
                onBlur={(e) => memo(c.id, e.target.value)} style={{ minHeight: 44, padding: "0 10px", fontSize: 13 }} />
            </div>
          );
        })}
        <span className="muted" style={{ fontSize: 11 }}>「口のまわりが少し赤い」「食べなかった」を選ぶと、すぐ園に知らせます。</span>
      </section>

      <button className="btn block" style={{ minHeight: 52 }} onClick={() => start(async () => { const r = await sendToNursery(childId); show(r.ok ? "園に知らせました" : r.error); })}>
        {call}の記録を園に知らせる
      </button>
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}

