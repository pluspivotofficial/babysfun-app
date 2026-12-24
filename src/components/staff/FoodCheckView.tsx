"use client";
import { useMemo, useState, useTransition } from "react";
import { dishesFor } from "@/lib/domain/menu";
import { ageMonths } from "@/lib/domain/age";
import { FC_STAGES, FC_STAGE_INFO, isFcStage, matchFood, nextStage, stageByMonths, summarize, totals, type FcCheck, type FcFood, type FcStage, type FcStageSum } from "@/lib/domain/foodcheck";
import type { Child, MenuItem } from "@/lib/domain/types";
import { addFood, searchFoods, setFoodEnabled, type FoodHit } from "@/app/staff/foodActions";
import f from "./fc.module.css";

const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
const ymd = (d: string | null) => (d ? d.slice(0, 10).replaceAll("-", "/") : "—");
type Sub = "kids" | "foods" | "child" | "all";

interface Row {
  c: Child; cls: string; months: number | null; ageStage: FcStage | null; served: FcStage | null;
  sums: FcStageSum[]; all: { total: number; eaten: number }; checks: FcCheck[];
  notYet: { food: string; dish: string }[]; accounts: number;
}

/**
 * 食材チェック（0歳クラス）。献立Labo の食材チェック画面と同じ並び：
 * 園児一覧／月齢ごとの食材登録／園児別閲覧／全体の一覧表。iPad は表、iPhone はカードで出す。
 */
export default function FoodCheckView({ kids, classNames, items, food, dateLabel, canEdit, toast }: {
  kids: Child[]; classNames: Record<string, string>; items: MenuItem[];
  food: { foods: FcFood[]; checks: Record<string, FcCheck[]>; accounts: Record<string, number>; done: string[] };
  dateLabel: string; canEdit: boolean; toast: (m: string) => void;
}) {
  const [sub, setSub] = useState<Sub>("kids");
  const [foods, setFoods] = useState(food.foods);
  const [childId, setChildId] = useState(kids.find((k) => !food.done.includes(k.id))?.id ?? "");
  const on = useMemo(() => foods.filter((x) => x.enabled !== false), [foods]);

  const rows = useMemo<Row[]>(() => kids.map((c) => {
    const checks = food.checks[c.id] ?? [];
    const sums = summarize(on, checks, c.allergies ?? []);
    const eaten = new Set(checks.filter((x) => x.eaten).map((x) => x.id));
    const months = ageMonths(c.birth_date);
    // その日の献立の食材のうち、マスタにあって、おうちでまだのもの（除去中は除く）
    const notYet = new Map<string, { food: string; dish: string }>();
    const list = sums.flatMap((x) => x.groups.flatMap((g) => g.items));
    for (const meal of ["lunch", "snack"] as const) {
      for (const d of dishesFor(c, items, meal)) {
        for (const ing of d.ing) {
          const hit = matchFood(ing, on);
          const it = hit && list.find((i) => i.id === hit.id);
          if (hit && it && !it.blocked && !eaten.has(hit.id) && !notYet.has(hit.id)) notYet.set(hit.id, { food: hit.name, dish: d.name });
        }
      }
    }
    return {
      c, cls: (c.class_id && classNames[c.class_id]) || "", months, ageStage: stageByMonths(months),
      served: c.stage && isFcStage(c.stage) ? c.stage : null, sums, all: totals(sums), checks,
      notYet: [...notYet.values()], accounts: c.family_id ? food.accounts[c.family_id] ?? 0 : 0,
    };
  }), [kids, food, on, items, classNames]);
  const now = rows.filter((r) => !food.done.includes(r.c.id));
  const done = rows.filter((r) => food.done.includes(r.c.id));
  const open = (id: string) => { setChildId(id); setSub("child"); window.scrollTo({ top: 0 }); };

  return (
    <div style={{ marginTop: 8 }}>
      <div className={f.tabs} role="tablist" aria-label="食材チェック">
        {([["kids", "園児一覧"], ["foods", "月齢ごとの食材登録"], ["child", "園児別閲覧"], ["all", "全体の一覧表"]] as const).map(([k, l]) => (
          <button key={k} role="tab" className={f.tab} aria-selected={sub === k} onClick={() => setSub(k)}>{l}</button>
        ))}
      </div>
      <div className={f.panel}>
        {sub === "kids" && <KidsTab now={now} done={done} open={open} />}
        {sub === "foods" && <FoodsTab foods={foods} setFoods={setFoods} canEdit={canEdit} toast={toast} />}
        {sub === "child" && <ChildTab rows={[...now, ...done]} id={childId} setId={setChildId} foods={on} dateLabel={dateLabel} />}
        {sub === "all" && <AllTab rows={now} open={open} dateLabel={dateLabel} />}
      </div>
    </div>
  );
}

const monthsLabel = (r: Row) => (r.months == null ? "—" : `${r.months < 24 ? `${r.months}ヶ月` : `${Math.floor(r.months / 12)}歳`}${r.ageStage ? `（${r.ageStage}）` : ""}`);

/* 園児一覧 */
function KidsTab({ now, done, open }: { now: Row[]; done: Row[]; open: (id: string) => void }) {
  const [seg, setSeg] = useState<"now" | "done">("now");
  const list = seg === "now" ? now : done;
  return (
    <>
      <div className={f.bar}>
        <div className={f.seg} role="tablist" aria-label="園児">
          <button role="tab" aria-selected={seg === "now"} onClick={() => setSeg("now")}>在籍中（食材チェック中）<small>{now.length}人</small></button>
          <button role="tab" aria-selected={seg === "done"} onClick={() => setSeg("done")}>完了した園児<small>{done.length}人</small></button>
        </div>
      </div>
      {list.length === 0 ? <p className={f.empty}>{seg === "now" ? "0歳クラスの園児がいません。" : "0歳クラスを終えた園児はまだいません。"}</p> : (
        <table className={f.table}>
          <thead><tr><th>園児名</th><th>生年月日</th><th>クラス</th><th>月齢</th><th>提供月齢</th><th>アカウント</th><th>食べた食材</th><th><span className="sr-only">操作</span></th></tr></thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.c.id}>
                <td className={f.head} data-label=""><b>{r.c.name}</b></td>
                <td data-label="生年月日" className={f.nowrap}>{ymd(r.c.birth_date)}</td>
                <td data-label="クラス" className={f.nowrap}>{r.cls}</td>
                <td data-label="月齢" className={f.nowrap}>{monthsLabel(r)}</td>
                <td data-label="提供月齢">{r.served ?? "—"}</td>
                <td data-label="アカウント">{r.accounts ? <span className={f.ok}>✓ 登録済み{r.accounts > 1 ? `（${r.accounts}人）` : ""}</span> : <span className={f.sub}>未登録</span>}</td>
                <td data-label="食べた食材" className={f.nowrap}><b>{r.all.eaten}</b><span className={f.sub}> / {r.all.total}</span></td>
                <td data-label=""><button className={f.line} onClick={() => open(r.c.id)}>食材を見る</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className={f.note}>
        「提供月齢」は園で出している段階です（献立Labo の園児情報から）。「アカウント」は、保護者アプリにつながっているかです。未登録の家庭には、招待コードを渡してください。
        {seg === "done" && " 完了した園児は、0歳クラスを終えて、記録が残っている園児です。"}
      </p>
    </>
  );
}

/* 月齢ごとの食材登録 */
function FoodsTab({ foods, setFoods, canEdit, toast }: { foods: FcFood[]; setFoods: (u: (x: FcFood[]) => FcFood[]) => void; canEdit: boolean; toast: (m: string) => void }) {
  const stages = FC_STAGES.filter((st) => foods.some((x) => x.stage === st));
  const [st, setSt] = useState<FcStage>(stages[0] ?? "初期");
  const [adding, setAdding] = useState(false);
  const [, start] = useTransition();
  const list = foods.filter((x) => x.stage === st).sort((a, b) => a.sort - b.sort);
  const toggle = (x: FcFood) => {
    const next = x.enabled === false;
    setFoods((all) => all.map((y) => (y.stage === x.stage && y.id === x.id ? { ...y, enabled: next } : y)));
    start(async () => {
      const r = await setFoodEnabled(x.stage, x.id, next);
      if (!r.ok) { setFoods((all) => all.map((y) => (y.stage === x.stage && y.id === x.id ? { ...y, enabled: !next } : y))); toast(r.error); }
      else toast(`${x.name}を${next ? "有効" : "無効"}にしました`);
    });
  };
  return (
    <>
      <div className={f.bar}>
        <div className={f.seg} role="tablist" aria-label="月齢区分">
          {FC_STAGES.map((s) => <button key={s} role="tab" aria-selected={st === s} onClick={() => setSt(s)}>{s}</button>)}
        </div>
        <span className={f.grow} />
        {canEdit && <button className={f.dark} onClick={() => setAdding(true)}>食材追加</button>}
      </div>
      <p className={f.note} style={{ marginTop: -4 }}>{FC_STAGE_INFO[st].age}・{FC_STAGE_INFO[st].desc}　有効 {list.filter((x) => x.enabled !== false).length} / {list.length}食材</p>
      {list.length === 0 ? <p className={f.empty}>この段階の食材はありません。</p> : (
        <table className={`${f.table} ${f.compact}`}>
          <thead><tr><th>食材名</th><th>食品群</th><th>有効・無効</th></tr></thead>
          <tbody>
            {list.map((x) => (
              <tr key={`${x.stage}|${x.id}`} className={x.enabled === false ? f.off : undefined}>
                <td className={f.head} data-label="">{x.name}{x.added && <span className={f.tag}>園で追加</span>}</td>
                <td data-label="食品群">{x.group || "—"}</td>
                <td data-label="有効・無効">
                  <button className={f.sw} role="switch" aria-checked={x.enabled !== false} aria-label={`${x.name}を保護者アプリに出す`} disabled={!canEdit} onClick={() => toggle(x)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className={f.note}>
        無効にした食材は、保護者アプリのチェックに出ず、数にも入りません。献立Labo の食材マスタを取り込み直しても、ここでの有効・無効と追加した食材は残ります。
        {!canEdit && " 有効・無効の切り替えと食材の追加は、園長のアカウントでできます。"}
      </p>
      {adding && <AddModal stage={st} onClose={() => setAdding(false)} onAdd={(x) => { setFoods((all) => [...all.filter((y) => !(y.stage === x.stage && y.id === x.id)), x]); toast(`${st}に${x.name}を追加しました`); }} />}
    </>
  );
}

function AddModal({ stage, onClose, onAdd }: { stage: FcStage; onClose: () => void; onAdd: (x: FcFood) => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<FoodHit[] | null>(null);
  const [pick, setPick] = useState<FoodHit | null>(null);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const search = () => start(async () => {
    setErr(""); setPick(null);
    const r = await searchFoods(q);
    if (r.ok) setHits(r.hits); else setErr(r.error);
  });
  const decide = () => pick && start(async () => {
    const r = await addFood(stage, pick);
    if (r.ok) { onAdd(r.food); onClose(); } else setErr(r.error);
  });
  return (
    <div className={f.back} role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={f.modal} role="dialog" aria-modal="true" aria-labelledby="fc-add">
        <h2 id="fc-add">食材追加（{stage}）</h2>
        <form className={f.search} onSubmit={(e) => { e.preventDefault(); search(); }}>
          <input className={f.input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="食材名（例：もも）" aria-label="食材名" autoFocus enterKeyHint="search" />
          <button className={f.dark} type="submit" disabled={pending || !q.trim()}>検索</button>
        </form>
        {err && <p className={f.alert} role="alert" style={{ margin: 0 }}>{err}</p>}
        {hits && (hits.length === 0
          ? <p className={f.note} style={{ textAlign: "center" }}>見つかりませんでした。献立Labo から取り込んだ食材の中から選べます。</p>
          : <>
            <p className={f.note} style={{ textAlign: "center" }}>食材を選択してください。</p>
            <div className={f.hits}>
              {hits.map((h) => {
                const here = h.stages.includes(stage);
                return (
                  <button key={`${h.id}|${h.name}`} type="button" className={f.hit} aria-pressed={pick === h} disabled={here} onClick={() => setPick(h)}>
                    <span>{h.name}</span>
                    <small>{here ? "この段階にあります" : h.stages.length ? `${h.stages.join("・")}にあり` : h.group}</small>
                  </button>
                );
              })}
            </div>
          </>)}
        <div className={f.foot}>
          <button type="button" className={f.line} onClick={onClose}>キャンセル</button>
          <button type="button" className={f.dark} disabled={!pick || pending} onClick={decide}>決定</button>
        </div>
      </div>
    </div>
  );
}

/* 園児別閲覧 */
function ChildTab({ rows, id, setId, foods, dateLabel }: { rows: Row[]; id: string; setId: (id: string) => void; foods: FcFood[]; dateLabel: string }) {
  const r = rows.find((x) => x.c.id === id) ?? rows[0];
  const start = (r?.served && r.sums.some((s) => s.stage === r.served) ? r.served : r?.sums[0]?.stage) ?? "初期";
  const [st, setSt] = useState<{ id: string; stage: FcStage }>({ id: r?.c.id ?? "", stage: start });
  if (!r) return <p className={f.empty}>0歳クラスの園児がいません。</p>;
  const stage = st.id === r.c.id ? st.stage : start;
  const sum = r.sums.find((s) => s.stage === stage);
  const name = (fid: string) => foods.find((x) => x.id === fid)?.name ?? fid;
  const flags = r.checks.filter((x) => x.eaten && x.reaction && x.reaction !== "問題なし");
  return (
    <>
      <div className={f.bar}>
        <select className={f.select} value={r.c.id} onChange={(e) => setId(e.target.value)} aria-label="園児">
          {rows.map((x) => <option key={x.c.id} value={x.c.id}>{x.c.name}（{x.months == null ? "" : `${x.months}か月・`}{x.cls}）</option>)}
        </select>
        <div className={f.seg} role="tablist" aria-label="月齢区分">
          {FC_STAGES.map((s) => {
            const x = r.sums.find((y) => y.stage === s);
            return <button key={s} role="tab" aria-selected={stage === s} onClick={() => setSt({ id: r.c.id, stage: s })}>{s}{x && <small>{x.eaten}/{x.total}</small>}</button>;
          })}
        </div>
      </div>
      <p className={f.note} style={{ marginTop: -4 }}>
        {[r.served ? `園の提供：${r.served}` : "", r.c.allergies?.length ? `${r.c.allergies.join("・")}除去` : "", `ぜんぶで ${r.all.eaten} / ${r.all.total}食材`, r.accounts ? "" : "保護者アプリ未登録"].filter(Boolean).join("　")}
      </p>
      {r.notYet.length > 0 && (
        <div className={f.alert}><b>{dateLabel}の献立で、おうちでまだの食材</b><div>{r.notYet.map((n) => `${n.food}（${n.dish}）`).join("、")}</div></div>
      )}
      {flags.length > 0 && (
        <div className={f.flag}><b>おうちで気になった様子</b>{flags.map((x) => <div key={x.id}>{name(x.id)}：{x.reaction}{x.date ? `（${md(x.date)}）` : ""}{x.memo ? `　${x.memo}` : ""}</div>)}</div>
      )}
      {!sum ? <p className={f.empty}>この段階の食材はありません。</p> : (
        <div>
          {sum.groups.map((g) => (
            <div key={g.group} className={f.grp}>
              <b>{g.label}</b>
              <div className={f.chips}>
                {g.items.map((i) => (
                  <span key={i.id} className={`${f.chip} ${i.eaten && !i.blocked ? f.on : ""} ${i.blocked ? f.bl : ""}`}
                    aria-label={`${i.name}：${i.blocked ? "除去中" : i.eaten ? `食べた${i.date ? ` ${md(i.date)}` : ""}` : "まだ"}`}>
                    <i aria-hidden>{i.eaten && !i.blocked ? "✓" : ""}</i>{i.name}{i.eaten && !i.blocked && i.date && <small>{md(i.date)}</small>}
                  </span>
                ))}
              </div>
            </div>
          ))}
          <p className={f.note} style={{ borderTop: "1px solid #EEE", paddingTop: 10 }}>緑のチェックが、保護者がおうちで食べたと記録した食材です。取り消し線は、アレルギーで除去中の食材です（数に入りません）。</p>
        </div>
      )}
    </>
  );
}

/* 全体の一覧表 */
function Minis({ names, max = 4 }: { names: string[]; max?: number }) {
  if (!names.length) return <span>未食なし</span>;
  return (
    <span className={f.minis}>
      {names.slice(0, max).map((n) => <span key={n} className={f.mini}>{n}</span>)}
      {names.length > max && <span className={f.mini}>他{names.length - max}件</span>}
    </span>
  );
}
const yet = (r: Row, st: FcStage | null) => {
  const s = st && r.sums.find((x) => x.stage === st);
  return s ? s.groups.flatMap((g) => g.items).filter((i) => !i.eaten && !i.blocked).map((i) => i.name) : null;
};

function AllTab({ rows, open, dateLabel }: { rows: Row[]; open: (id: string) => void; dateLabel: string }) {
  const menu = rows.filter((r) => r.notYet.length);
  return (
    <>
      <h2 style={{ margin: 0, fontSize: 16 }}>在籍中の園児のみ</h2>
      {menu.length > 0 && (
        <div className={f.alert}>
          <b>{dateLabel}の献立で、おうちでまだの食材</b>
          {menu.map((r) => <div key={r.c.id}>{r.c.name}：{r.notYet.map((n) => `${n.food}（${n.dish}）`).join("、")}</div>)}
        </div>
      )}
      {rows.length === 0 ? <p className={f.empty}>0歳クラスの園児がいません。</p> : (
        <table className={f.table}>
          <thead><tr><th>園児名</th><th>クラス</th><th>月齢</th><th>提供月齢</th><th>提供中月齢での未食食材</th><th>次の月齢での未食食材</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const now = yet(r, r.served), next = yet(r, nextStage(r.served));
              return (
                <tr key={r.c.id} onClick={() => open(r.c.id)} style={{ cursor: "pointer" }}>
                  <td className={f.head} data-label=""><b>{r.c.name}</b></td>
                  <td data-label="クラス" className={f.nowrap}>{r.cls}</td>
                  <td data-label="月齢" className={f.nowrap}>{monthsLabel(r)}</td>
                  <td data-label="提供月齢">{r.served ?? "—"}</td>
                  <td data-label="提供中の未食">{now ? <Minis names={now} /> : <span className={f.sub}>—</span>}</td>
                  <td data-label="次の月齢の未食">{next ? <Minis names={next} /> : <span className={f.sub}>—</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <p className={f.note}>「未食」は、保護者アプリでおうちで食べたと記録されていない食材です（除去中の食材は入れていません）。行を押すと、その子の食材を見られます。</p>
    </>
  );
}
