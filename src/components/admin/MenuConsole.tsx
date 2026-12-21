"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { NUT_KEYS, NUT_LABELS, expandItems } from "@/lib/domain/menu";
import type { MenuItem } from "@/lib/domain/types";
import { AL_WORDS, MENU_STAGES, SLOTS, STAGE_LABEL, fmtDateTime as dt } from "@/lib/admin/constants";
import { md, dow } from "@/lib/dates";

type Item = MenuItem & { note?: string };
const fmt = (v: number | null | undefined, d: number) => (v == null ? "—" : v.toFixed(d));

/** 献立名・食材名の文字で、除去品目にあたりそうなものを探す（参考） */
function alHits(items: Item[], kids: { name: string; allergies: string[] }[]) {
  const out: { kid: string; al: string; dishes: string[] }[] = [];
  for (const k of kids) for (const al of k.allergies) {
    const words = AL_WORDS[al] ?? [al];
    const dishes = [...new Set(items.filter((i) => words.some((w) => i.name.includes(w) || (i.ingredients ?? []).some((g) => g.includes(w)))).map((i) => i.name))];
    if (dishes.length) out.push({ kid: k.name, al, dishes });
  }
  return out;
}

export function MenuConsole({ facilities, fac, months, ym, items, imported, kids }: {
  facilities: { id: string; code: string; name: string }[]; fac: { id: string; code: string; name: string }; months: string[]; ym: string;
  items: MenuItem[]; imported: { at: string; file: string } | null; kids: { name: string; allergies: string[] }[];
}) {
  const router = useRouter();
  const all = useMemo(() => expandItems(items, { milk: true }) as Item[], [items]);
  const stages = MENU_STAGES.filter((s) => all.some((i) => i.stage === s));
  const [stage, setStage] = useState<string>(stages.includes("幼児") ? "幼児" : stages[0] ?? "幼児");
  const [day, setDay] = useState<string | null>(null);
  const mine = all.filter((i) => i.stage === stage);
  const dates = [...new Set(mine.map((i) => i.served_on))].sort();
  const slots = SLOTS.filter((s) => mine.some((i) => i.slot === s));
  const total = (list: Item[], k: string) => list.reduce((a, i) => a + (Number(i[k]) || 0), 0);
  const tot = (list: Item[], k: string) => (list.some((i) => i[k] != null) ? total(list, k) : null);
  const avg = (k: string) => (dates.length && mine.some((i) => i[k] != null) ? dates.reduce((a, d) => a + total(mine.filter((i) => i.served_on === d), k), 0) / dates.length : null);
  const hitsByDay = useMemo(() => {
    const m = new Map<string, ReturnType<typeof alHits>>();
    if (!kids.length) return m;
    for (const d of new Set(all.map((i) => i.served_on))) m.set(d, alHits(all.filter((i) => i.served_on === d), kids));
    return m;
  }, [all, kids]);
  const go = (f: string, y: string) => router.push(`/admin/menu?fac=${f}&ym=${y}`);
  const ymLabel = (s: string) => `${s.slice(0, 4)}年${s.slice(5, 7)}月`;
  const dayItems = day ? mine.filter((i) => i.served_on === day) : [];
  const hits = day ? hitsByDay.get(day) ?? [] : [];
  return (
    <>
      <div className="row-g">
        <label className="f" style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>保育園
          <select value={fac.id} onChange={(e) => router.push(`/admin/menu?fac=${e.target.value}`)}>{facilities.map((f) => <option key={f.id} value={f.id}>{f.code}　{f.name}</option>)}</select>
        </label>
        <label className="f" style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>月
          <select value={ym} onChange={(e) => go(fac.id, e.target.value)}>{months.map((m) => <option key={m} value={m}>{ymLabel(m)}</option>)}</select>
        </label>
        <div className="seg" role="group" aria-label="月齢区分">
          {stages.map((s) => <button key={s} type="button" className="btn sm" aria-pressed={s === stage} onClick={() => { setStage(s); }}>{STAGE_LABEL[s]}</button>)}
        </div>
      </div>
      {stage === "乳児" && <div className="note">乳児の昼食とおやつは幼児と同じ献立で、栄養価は0.8倍にしています。牛乳は平日に1日1本として数えています（土曜は献立のとおり）。</div>}
      <div className="sub" style={{ fontSize: 13 }}><code>{fac.code}</code>　{fac.name}・{ymLabel(ym)}{imported ? `・取り込み ${dt(imported.at)}（${imported.file || "ファイル名なし"}）` : "・取り込み履歴なし（初期データ）"}</div>
      <section className="grid4">
        {(["en", "pr", "ca", "salt"] as const).map((k) => (
          <div key={k} className="kpi">
            <div className="top"><span>1日あたりの平均 {NUT_LABELS[k].n}</span></div>
            <div className="val">{fmt(avg(k), NUT_LABELS[k].d)}<small style={{ fontSize: 14, marginLeft: 4 }}>{NUT_LABELS[k].u}</small></div>
            <div className="desc">{STAGE_LABEL[stage]}・{dates.length}日分</div>
          </div>
        ))}
      </section>
      <div className="two">
        <div className="card" style={{ padding: 0 }}>
          <div className="tw" style={{ border: "none" }}>
            <table>
              <thead><tr><th>提供日</th>{slots.map((s) => <th key={s}>{s}</th>)}<th className="n">kcal</th><th className="n">たんぱく質(g)</th><th className="n">食塩(g)</th>{kids.length > 0 && <th>除去品目</th>}</tr></thead>
              <tbody>
                {dates.map((d) => {
                  const its = mine.filter((i) => i.served_on === d);
                  const h = hitsByDay.get(d) ?? [];
                  const n = new Set(h.map((x) => x.kid)).size;
                  return (
                    <tr key={d} className="click" aria-selected={d === day} tabIndex={0} onClick={() => setDay(d)} onKeyDown={(e) => { if (e.key === "Enter") setDay(d); }}>
                      <td style={{ whiteSpace: "nowrap" }}>{md(d)}（{dow(d)}）</td>
                      {slots.map((s) => <td key={s} style={{ whiteSpace: "pre-line" }}>{its.filter((i) => i.slot === s).map((i) => i.name).join("\n") || "—"}</td>)}
                      <td className="n">{fmt(tot(its, "en"), 0)}</td><td className="n">{fmt(tot(its, "pr"), 1)}</td><td className="n">{fmt(tot(its, "salt"), 1)}</td>
                      {kids.length > 0 && <td>{n ? <span className="tag al">要確認 {n}人</span> : ""}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {dates.length === 0 && <div className="empty">この区分の献立はありません</div>}
          </div>
        </div>
        <div className="card">
          {!day ? <p className="sub">日付を選ぶと、献立ごとの食材と栄養価が見られます。</p> : (
            <>
              <div className="row"><h2>{day.replace(/-/g, "/")}（{dow(day)}）{STAGE_LABEL[stage]}</h2><button className="btn sm" type="button" onClick={() => setDay(null)}>閉じる</button></div>
              {slots.filter((s) => dayItems.some((i) => i.slot === s)).map((s) => (
                <div key={s} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <h3>{s}</h3>
                  {dayItems.filter((i) => i.slot === s).map((i) => (
                    <div key={i.id} style={{ border: "1px solid #EEE", borderRadius: 10, padding: 10, fontSize: 13, display: "flex", flexDirection: "column", gap: 4 }}>
                      <div><b>{i.name}</b> {i.note && <span className="tag">{i.note}</span>}</div>
                      <div className="sub">{i.ingredients?.length ? i.ingredients.join("、") : "食材の記載なし"}</div>
                      <div className="sub">{fmt(i.en as number, 0)}kcal・たんぱく質 {fmt(i.pr as number, 1)}g・食塩 {fmt(i.salt as number, 1)}g</div>
                    </div>
                  ))}
                </div>
              ))}
              <h3>この日の合計</h3>
              <table><tbody>
                {NUT_KEYS.map((k) => <tr key={k}><td>{NUT_LABELS[k].n}</td><td className="n">{fmt(dayItems.some((i) => i[k] != null) ? total(dayItems, k) : null, NUT_LABELS[k].d)} {NUT_LABELS[k].u}</td></tr>)}
              </tbody></table>
              <h3>除去品目の参考チェック（この日の全区分の献立）</h3>
              {kids.length === 0 ? <p className="sub">この保育園に、除去品目のある在園児はいません。</p> : hits.length ? (
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>{hits.map((h) => <li key={h.kid + h.al}><b>{h.kid}</b>（{h.al}）：{h.dishes.join("・")}</li>)}</ul>
              ) : <p className="sub">食材名からは、登録されている除去品目は見つかりませんでした。</p>}
              <p className="sub" style={{ margin: 0 }}>食材名と献立名の文字で照合した参考の表示です。調味料や加工品の原材料までは分からないため、必ず園の除去食の手順で確認してください。</p>
            </>
          )}
        </div>
      </div>
    </>
  );
}
