"use client";
import { useMemo, useState } from "react";
import { dishesFor } from "@/lib/domain/menu";
import { FC_STAGES, matchFood, summarize, totals, type FcCheck, type FcFood } from "@/lib/domain/foodcheck";
import type { Child, MenuItem } from "@/lib/domain/types";
import s from "./staff.module.css";

const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;

/**
 * 食材チェック（0歳クラス）。保護者がおうちで食べた食材を、園児ごとに月齢区分別で見る。
 * その日の献立に、おうちでまだ食べていない食材があれば先に出す。
 */
export default function FoodCheckView({ classes, kids: children, items, food, dateLabel }: {
  classes: { id: string; name: string }[]; kids: Child[]; items: MenuItem[];
  food: { foods: FcFood[]; checks: Record<string, FcCheck[]> }; dateLabel: string;
}) {
  const [clsId, setClsId] = useState(classes[0]?.id ?? "");
  const [open, setOpen] = useState<string | null>(null);
  const kids = children.filter((c) => c.class_id === clsId);
  const rows = useMemo(() => kids.map((c) => {
    const checks = food.checks[c.id] ?? [];
    const sums = summarize(food.foods, checks, c.allergies ?? []);
    const eaten = new Set(checks.filter((x) => x.eaten).map((x) => x.id));
    // その日の献立の食材のうち、マスタにあって、おうちでまだのもの（除去中は除く）
    const notYet = new Map<string, { food: string; dish: string }>();
    for (const meal of ["lunch", "snack"] as const) {
      for (const d of dishesFor(c, items, meal)) {
        for (const ing of d.ing) {
          const f = matchFood(ing, food.foods);
          const item = f && sums.flatMap((x) => x.groups.flatMap((g) => g.items)).find((i) => i.id === f.id);
          if (f && item && !item.blocked && !eaten.has(f.id) && !notYet.has(f.id)) notYet.set(f.id, { food: f.name, dish: d.name });
        }
      }
    }
    const flags = checks.filter((x) => x.eaten && x.reaction && x.reaction !== "問題なし");
    return { c, sums, all: totals(sums), notYet: [...notYet.values()], flags, last: checks.filter((x) => x.eaten && x.date).map((x) => x.date!).sort().at(-1) ?? null };
  }), [kids, food, items]);
  const name = (id: string) => food.foods.find((f) => f.id === id)?.name ?? id;

  return (
    <div className={s.stack}>
      <p className={s.hintBox}>
        0歳クラスの保護者が、保護者アプリで「おうちで食べた」とチェックした食材です。{dateLabel}の献立に、おうちでまだ食べていない食材があると、オレンジで出ます。
      </p>
      {classes.length > 1 && (
        <div className={s.clsTabs} role="tablist" aria-label="クラス">
          {classes.map((c) => (
            <button key={c.id} role="tab" className={s.clsTab} aria-selected={clsId === c.id} onClick={() => { setClsId(c.id); setOpen(null); }}>
              <b>{c.name}</b><span>{children.filter((k) => k.class_id === c.id).length}人</span>
            </button>
          ))}
        </div>
      )}
      {rows.length === 0 && <p className={s.hintBox}>このクラスに園児がいません。</p>}
      {rows.map(({ c, sums, all, notYet, flags, last }) => {
        const isOpen = open === c.id;
        return (
          <article key={c.id} className={s.card} aria-label={`${c.name}の食材チェック`} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <b style={{ fontSize: 15 }}>{c.name}</b>
                <span style={{ fontSize: 12, color: "#555" }}>
                  {[c.stage ? `園の提供：${c.stage}` : "", c.allergies?.length ? `${c.allergies.join("・")}除去` : "", last ? `最終更新 ${md(last)}` : "まだ記録なし"].filter(Boolean).join("・")}
                </span>
              </div>
              <b style={{ fontSize: 20, whiteSpace: "nowrap" }}>{all.eaten}<span style={{ fontSize: 12, color: "#555" }}> / {all.total}</span></b>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${sums.length || 1}, minmax(0,1fr))`, gap: 4 }} aria-label="月齢区分ごとの進み具合">
              {sums.map((x) => {
                const p = x.total ? Math.round((x.eaten / x.total) * 100) : 0;
                return (
                  <div key={x.stage} style={{ display: "flex", flexDirection: "column", gap: 3, fontSize: 11 }} aria-label={`${x.stage} ${x.total}中${x.eaten}`}>
                    <span style={{ fontWeight: c.stage === x.stage ? 700 : 400 }}>{x.stage}{c.stage === x.stage ? "（園）" : ""}</span>
                    <span style={{ height: 6, borderRadius: 3, background: "#EEE", overflow: "hidden" }}><i style={{ display: "block", height: "100%", width: `${p}%`, background: p >= 100 ? "#7EC946" : "#FFD239" }} /></span>
                    <span style={{ color: "#555" }}>{x.eaten}/{x.total}</span>
                  </div>
                );
              })}
            </div>
            {notYet.length > 0 && (
              <div style={{ background: "#FFEDE2", borderRadius: 10, padding: "8px 10px", fontSize: 13, lineHeight: 1.6 }}>
                <b>{dateLabel}の献立で、おうちでまだの食材</b>
                <div>{notYet.map((n) => `${n.food}（${n.dish}）`).join("、")}</div>
              </div>
            )}
            {flags.length > 0 && (
              <div style={{ background: "#FFF5D4", borderRadius: 10, padding: "8px 10px", fontSize: 13, lineHeight: 1.6 }}>
                <b>おうちで気になった様子</b>
                {flags.map((f) => <div key={f.id}>{name(f.id)}：{f.reaction}{f.date ? `（${md(f.date)}）` : ""}{f.memo ? `　${f.memo}` : ""}</div>)}
              </div>
            )}
            <button className={`${s.ghost} ${s.small}`} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : c.id)} style={{ alignSelf: "flex-start" }}>
              {isOpen ? "食材の一覧を閉じる" : "食材の一覧を見る"}
            </button>
            {isOpen && FC_STAGES.map((st) => {
              const x = sums.find((y) => y.stage === st);
              if (!x) return null;
              const list = x.groups.flatMap((g) => g.items);
              const yet = list.filter((i) => !i.eaten && !i.blocked), done = list.filter((i) => i.eaten && !i.blocked), bl = list.filter((i) => i.blocked);
              return (
                <div key={st} style={{ borderTop: "1px solid #EEE", paddingTop: 8, display: "flex", flexDirection: "column", gap: 4, fontSize: 13, lineHeight: 1.6 }}>
                  <b>{st}（{x.eaten}/{x.total}）</b>
                  {yet.length > 0 && <div><span className={s.chipB} style={{ marginRight: 6 }}>まだ</span>{yet.map((i) => i.name).join("、")}</div>}
                  {done.length > 0 && <div><span className={s.chipOk} style={{ marginRight: 6 }}>食べた</span>{done.map((i) => i.name).join("、")}</div>}
                  {bl.length > 0 && <div style={{ color: "#555" }}><span className={s.chipAl} style={{ marginRight: 6 }}>除去中</span>{bl.map((i) => i.name).join("、")}</div>}
                </div>
              );
            })}
          </article>
        );
      })}
    </div>
  );
}
