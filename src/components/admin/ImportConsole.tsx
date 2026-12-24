"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { decodeBytes, guessMap, parseCSV } from "@/lib/admin/csv/parse";
import { ROSTER_FIELDS, ROSTER_TEMPLATE, type RosterResult, type RKind, type RRow } from "@/lib/admin/csv/roster";
import { MENU_TEMPLATE, type MenuResult } from "@/lib/admin/csv/menu";
import { commitMenu, commitRoster, previewMenu, previewRoster } from "@/lib/admin/actions/imports";
import { STAGE_LABEL, fmtDateTime } from "@/lib/admin/constants";
import { useToast } from "./Toast";
import { FoodMasterImport, type FoodMasterProps } from "./FoodMasterImport";

type Fac = { id: string; code: string; name: string; status: string };
type Hist = { id: string; imported_at: string; file_name: string; source: string; facility: string; new_count: number; update_count: number; retire_count: number; out_count: number };
type MenuImp = { id: string; facility_id: string; facility: string; year_month: string; file_name: string; imported_at: string; items: number };
type Loaded = { name: string; text: string; encoding: string; headers: string[]; rows: string[][] };

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob(["﻿" + text + "\r\n"], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readCsv(file: File, menu: boolean): Promise<Loaded | string> {
  if (!/\.csv$/i.test(file.name)) return menu ? "CSVファイル（.csv）を選んでください" : "CSVファイル（.csv）を選んでください。Excelの場合は『CSV』で保存し直してください";
  const { text, encoding } = decodeBytes(new Uint8Array(await file.arrayBuffer()));
  const all = parseCSV(text);
  if (all.length < 2) return "2行目以降にデータがありません";
  return { name: file.name, text, encoding, headers: all[0], rows: all.slice(1) };
}

export function Drop({ onFile, err }: { onFile: (f: File) => void; err: string }) {
  const [on, setOn] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <div className={`drop${on ? " on" : ""}`} role="button" tabIndex={0} aria-label="CSVファイルを選ぶ"
        onClick={() => input.current?.click()} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.current?.click(); } }}
        onDragOver={(e) => { e.preventDefault(); setOn(true); }} onDragLeave={() => setOn(false)}
        onDrop={(e) => { e.preventDefault(); setOn(false); const f = e.dataTransfer.files[0]; if (f) onFile(f); }}>
        <b>ここにCSVをドラッグ、またはクリックして選ぶ</b>
        <span className="sub">文字コードは UTF-8・Shift_JIS のどちらでも読めます。1行目は列名にしてください。</span>
        <input ref={input} type="file" accept=".csv,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
      </div>
      {err && <p className="msg-err" role="alert" style={{ margin: 0 }}>{err}</p>}
    </>
  );
}

export function Steps({ labels, cur }: { labels: string[]; cur: number }) {
  return <ol className="steps" aria-label="手順">{labels.map((l, i) => <li key={l} className={i < cur ? "ok" : ""} aria-current={i === cur ? "step" : undefined}>{i + 1} {l}</li>)}</ol>;
}

export function ImportConsole({ tab, facilities, history, lastCsv, activeKids, menus, nextUpdate, food }: {
  tab: "roster" | "menu" | "food"; facilities: Fac[]; history: Hist[]; lastCsv: Hist | null; activeKids: number; menus: MenuImp[]; nextUpdate: string; food: FoodMasterProps;
}) {
  const [t, setT] = useState(tab);
  return (
    <>
      <div className="ph"><div><h1>データ取り込み</h1><p>献立Laboから書き出したCSVを取り込みます。</p></div></div>
      <div className="seg" role="tablist" aria-label="取り込むデータ">
        <button type="button" role="tab" className="btn" aria-selected={t === "roster"} onClick={() => setT("roster")}>園児情報</button>
        <button type="button" role="tab" className="btn" aria-selected={t === "menu"} onClick={() => setT("menu")}>献立</button>
        <button type="button" role="tab" className="btn" aria-selected={t === "food"} onClick={() => setT("food")}>食材チェック</button>
      </div>
      {t === "roster" ? <RosterImport facilities={facilities} history={history} lastCsv={lastCsv} activeKids={activeKids} nextUpdate={nextUpdate} />
        : t === "menu" ? <MenuImport menus={menus} /> : <FoodMasterImport {...food} />}
    </>
  );
}

// ================= 園児情報 =================
const KIND_LABEL: Record<RKind, string> = { new: "新規", update: "更新", same: "変更なし", error: "エラー", out: "対象外" };
const KIND_TAG: Record<RKind, string> = { new: "new", update: "update", same: "", error: "err", out: "" };

function RosterImport({ facilities, history, lastCsv, activeKids, nextUpdate }: { facilities: Fac[]; history: Hist[]; lastCsv: Hist | null; activeKids: number; nextUpdate: string }) {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [err, setErr] = useState("");
  const [file, setFile] = useState<Loaded | null>(null);
  const [map, setMap] = useState<Record<string, number>>({});
  const [target, setTarget] = useState(facilities.find((f) => f.status === "p0")?.id ?? facilities[0]?.id ?? "");
  const [res, setRes] = useState<RosterResult | null>(null);
  const [filter, setFilter] = useState<RKind | "all">("all");
  const [retire, setRetire] = useState(true);
  const [confirmAl, setConfirmAl] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ n: { new: number; update: number; retire: number; out: number }; names: string; fac: string } | null>(null);
  const facName = (k: string) => (k.startsWith("new:") ? res?.newFacs.find((n) => `new:${n.laboId}` === k)?.name || `施設ID ${k.slice(4)}` : facilities.find((f) => f.id === k)?.name ?? "—");
  const missingReq = ROSTER_FIELDS.filter((f) => f.req && !(map[f.key] >= 0)).map((f) => f.label);
  const rows = res ? res.rows.filter((r) => filter === "all" || r.kind === filter) : [];

  return (
    <>
      <section className="card">
        <h2>園児情報（献立Labo）</h2>
        <p className="sub" style={{ margin: 0 }}>献立Laboの園児情報（施設ID・施設名・園児ID・クラス・氏名・性別・生年月・身長・体重・きょうだい・アレルギー）を取り込みます。年1回（4月の進級時）の更新を想定しています。</p>
        <div><button type="button" className="btn" onClick={() => download("園児情報_ひな形.csv", ROSTER_TEMPLATE)}>CSVのひな形をダウンロード</button></div>
        <div className="grid3">
          <div className="kpi"><div className="top">最終取り込み</div>{lastCsv ? <><b>{fmtDateTime(lastCsv.imported_at).slice(0, 10)}</b><span className="sub">{lastCsv.file_name}</span></> : <><b>まだありません</b><span className="sub">管理画面で登録・初期データの名簿を使っています</span></>}</div>
          <div className="kpi"><div className="top">次回の更新の目安</div><b>{nextUpdate}</b><span className="sub">進級・クラス替えのあと</span></div>
          <div className="kpi"><div className="top">取り込み済みの園児（在園）</div><b>{activeKids}人</b><span className="sub">全施設</span></div>
        </div>
      </section>
      <Steps labels={["ファイルを選ぶ", "列を対応づける", "内容を確認", "完了"]} cur={step} />
      {step === 0 && (
        <section className="card">
          <Drop err={err} onFile={async (f) => {
            const r = await readCsv(f, false);
            if (typeof r === "string") { setErr(r); return; }
            setErr(""); setFile(r); setMap(guessMap(r.headers, ROSTER_FIELDS)); setConfirmAl(false); setRetire(true); setFilter("all"); setStep(1);
          }} />
          <label className="f">取り込み先の施設
            <select value={target} onChange={(e) => setTarget(e.target.value)}>{facilities.map((f) => <option key={f.id} value={f.id}>{f.name}（{f.code}）</option>)}</select>
          </label>
          <span className="sub">CSVに「施設ID」の列があれば、施設IDで保育園に振り分けます（この選択は使いません）。</span>
          <h3>取り込みの履歴</h3>
          <div className="tw"><table>
            <thead><tr><th>日時</th><th>ファイル</th><th>施設</th><th className="n">新規</th><th className="n">更新</th><th className="n">退園</th><th className="n">対象外</th></tr></thead>
            <tbody>{history.map((h) => <tr key={h.id}><td>{fmtDateTime(h.imported_at)}</td><td>{h.file_name}</td><td>{h.facility}</td><td className="n">{h.new_count}</td><td className="n">{h.update_count}</td><td className="n">{h.retire_count}</td><td className="n">{h.out_count}</td></tr>)}</tbody>
          </table>{history.length === 0 && <div className="empty">まだ取り込みはありません</div>}</div>
        </section>
      )}
      {step === 1 && file && (
        <section className="card">
          <p className="p" style={{ fontSize: 13 }}>{file.name}（{file.encoding}・{file.rows.length}行）。列名から自動で対応づけました。違っていれば選び直してください。</p>
          <div className="tw"><table>
            <thead><tr><th>アプリの項目</th><th>CSVの列</th><th>1行目の値</th></tr></thead>
            <tbody>{ROSTER_FIELDS.map((f) => (
              <tr key={f.key}>
                <td><b>{f.label}</b> {f.req && <span className="tag al">必須</span>}{f.note && <div className="sub">{f.note}</div>}</td>
                <td><select aria-label={`${f.label}の列`} value={map[f.key] ?? -1} onChange={(e) => setMap({ ...map, [f.key]: Number(e.target.value) })}>
                  <option value={-1}>（使わない）</option>{file.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}</select></td>
                <td>{map[f.key] >= 0 ? file.rows[0][map[f.key]] : ""}</td>
              </tr>
            ))}</tbody>
          </table></div>
          {missingReq.length > 0 && <p className="msg-err" style={{ margin: 0 }}>必須の項目（{missingReq.join("・")}）の列を選んでください</p>}
          <div className="row-g">
            <button className="btn" type="button" onClick={() => setStep(0)}>ファイルを選び直す</button>
            <button className="btn pri" type="button" disabled={missingReq.length > 0 || busy} onClick={async () => {
              setBusy(true); const r = await previewRoster(file.text, map, target); setBusy(false);
              setRes(r); setStep(2);
            }}>内容を確認する</button>
          </div>
        </section>
      )}
      {step === 2 && file && res && (
        <section className="card">
          <p className="sub" style={{ margin: 0 }}>{file.name}・{[...new Set([...res.facilityIds, ...res.newFacs.map((n) => `new:${n.laboId}`)])].map(facName).join("・") || facName(target)}{res.excludedOther ? `（ほかの施設の ${res.excludedOther}行は除外）` : ""}</p>
          {res.newFacs.length > 0 && (
            <div className="note">{res.newFacs.map((n) => <div key={n.laboId}>施設ID {n.laboId}：{n.name || "（施設名なし）"}</div>)}取り込むと、新しい保育園として登録して保育園ID（BF-xxxx）を発番します。</div>
          )}
          <div className="seg" role="group" aria-label="判定で絞り込む">
            {(["all", "new", "update", "same", "error", "out"] as const).map((k) => (
              <button key={k} type="button" className="btn sm" aria-pressed={filter === k} onClick={() => setFilter(k)}>{k === "all" ? "すべて" : KIND_LABEL[k]} {k === "all" ? res.rows.length : res.counts[k]}</button>
            ))}
          </div>
          {res.counts.error > 0 && <div className="warn">エラーの {res.counts.error}行は取り込みません。献立Labo側で直して、もう一度書き出すこともできます。</div>}
          <div className="tw"><table>
            <thead><tr><th>行</th><th>判定</th><th>園児ID</th><th>名前</th><th>年齢・クラス</th><th>アレルギー</th><th className="n">身長</th><th className="n">体重</th><th>きょうだい</th><th>メモ</th></tr></thead>
            <tbody>{rows.map((r) => <RosterRowView key={r.line} r={r} />)}</tbody>
          </table>{rows.length === 0 && <div className="empty">該当する行はありません</div>}</div>
          {res.missing.length > 0 && (
            <div className="card" style={{ background: "#FAFAF7" }}>
              <h3>今回のCSVにない園児 {res.missing.length}人</h3>
              <p className="p" style={{ fontSize: 13 }}>{res.missing.map((m) => m.name).join("・")}</p>
              <label className="cb"><input type="checkbox" checked={retire} onChange={(e) => setRetire(e.target.checked)} />退園・転園として、アプリの対象から外す（記録は残ります）</label>
            </div>
          )}
          {res.alChanges.length > 0 && (
            <div className="warn">
              <b>アレルギーが変わる園児が {res.alChanges.length}人います</b>
              <ul style={{ margin: "6px 0", paddingLeft: 18 }}>{res.alChanges.map((a) => <li key={a.name}>{a.name}：{a.from.join("・") || "なし"} → <b>{a.to.join("・") || "なし"}</b></li>)}</ul>
              <label className="cb"><input type="checkbox" checked={confirmAl} onChange={(e) => setConfirmAl(e.target.checked)} />園の除去食の登録と一致していることを確認しました</label>
            </div>
          )}
          <div className="row-g">
            <button className="btn" type="button" onClick={() => setStep(1)}>列の対応に戻る</button>
            <button className="btn pri" type="button" disabled={busy || (res.alChanges.length > 0 && !confirmAl) || res.counts.new + res.counts.update + res.counts.same === 0} onClick={async () => {
              setBusy(true);
              const r = await commitRoster({ text: file.text, map, targetFacilityId: target, fileName: file.name, retire, confirmAl });
              setBusy(false);
              if (!r.ok) { toast(r.error); return; }
              setDone({ n: r.n, names: r.names.join("・"), fac: r.facilities[0] ?? target });
              setStep(3); toast("取り込みました"); router.refresh();
            }}>取り込む（新規 {res.counts.new}・更新 {res.counts.update}・退園 {retire ? res.missing.length : 0}）</button>
          </div>
        </section>
      )}
      {step === 3 && done && (
        <section className="card">
          <h2>取り込みました</h2>
          <p className="p">新規 {done.n.new}人・更新 {done.n.update}人・退園 {done.n.retire}人を反映しました（{done.names || "—"}）。{done.n.out ? `3歳以上の ${done.n.out}人はアプリの対象外のため取り込んでいません。` : ""}</p>
          <div className="row-g">
            <Link className="btn pri" href={`/admin/kids?fac=${done.fac}`}>園児管理で見る</Link>
            <button className="btn" type="button" onClick={() => { setStep(0); setFile(null); setRes(null); setDone(null); }}>別のファイルを取り込む</button>
          </div>
        </section>
      )}
    </>
  );
}

function RosterRowView({ r }: { r: RRow }) {
  const c = (k: string) => (r.changed.includes(k) ? "chg" : undefined);
  const cls = r.cls ? ("id" in r.cls ? r.cls.name : `${r.cls.newName}（新しいクラス）`) : "—";
  return (
    <tr>
      <td className="n">{r.line}</td>
      <td><span className={`tag ${KIND_TAG[r.kind]}`}>{KIND_LABEL[r.kind]}</span></td>
      <td>{r.laboId || "—"}</td>
      <td className={c("name")}>{r.name || "—"}{r.sex && <span className="sub">（{r.sex}）</span>}</td>
      <td className={c("cls")}>{r.ageLabel || "—"}・{cls}{r.stage && <div className="sub">離乳食 {r.stage}</div>}</td>
      <td className={c("allergy")}>{r.allergies.join("・") || "なし"}{r.prevAllergies && <div className="sub">前回：{r.prevAllergies.join("・") || "なし"}</div>}</td>
      <td className={`n ${c("height") ?? ""}`}>{r.height ?? "—"}</td>
      <td className={`n ${c("weight") ?? ""}`}>{r.weight ?? "—"}</td>
      <td className={c("sibling")}>{r.sibNames.join("・") || "—"}</td>
      <td style={{ fontSize: 12 }}>
        {r.errors.map((e) => <div key={e} style={{ color: "var(--ng)" }}>{e}</div>)}
        {r.warnings.map((w) => <div key={w} style={{ color: "var(--near)" }}>{w}</div>)}
        {r.kind === "out" && <div className="sub">3歳以上はアプリの対象外です</div>}
        {r.kind === "update" && <div>{r.firstMeasure ? "身長・体重を初めて登録。" : ""}{r.changes.join("・")}が変わります</div>}
      </td>
    </tr>
  );
}

// ================= 献立 =================
function MenuImport({ menus }: { menus: MenuImp[] }) {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [err, setErr] = useState("");
  const [file, setFile] = useState<Loaded | null>(null);
  const [res, setRes] = useState<MenuResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ id: string; name: string; months: string[] }[] | null>(null);
  const ymL = (s: string) => `${s.slice(0, 4)}年${s.slice(5, 7)}月`;
  const stages = res ? [...new Set(Object.values(res.counts).flatMap((o) => Object.keys(o)))] : [];
  return (
    <>
      <section className="card">
        <h2>献立（献立Labo）</h2>
        <p className="sub" style={{ margin: 0 }}>翌月の献立（提供日・時間帯・月齢区分ごとの献立名・食材・栄養価）を取り込みます。毎月、翌月分が決まったら取り込んでください。施設×月ごとに置き換えます。</p>
        <div><button type="button" className="btn" onClick={() => download("献立_ひな形.csv", MENU_TEMPLATE)}>CSVのひな形をダウンロード</button></div>
      </section>
      <Steps labels={["ファイルを選ぶ", "内容を確認", "完了"]} cur={step} />
      {step === 0 && (
        <section className="card">
          <Drop err={err} onFile={async (f) => {
            const r = await readCsv(f, true);
            if (typeof r === "string") { setErr(r); return; }
            setBusy(true); const a = await previewMenu(r.text); setBusy(false);
            if (a.missingCols.length) { setErr(`必要な列（${a.missingCols.join("・")}）が見つかりません。献立Laboの『献立情報』のCSVか確認してください`); return; }
            setErr(""); setFile(r); setRes(a); setStep(1);
          }} />
          {busy && <p className="sub">読み込んでいます…</p>}
          <h3>取り込み済みの献立</h3>
          <div className="tw"><table>
            <thead><tr><th>保育園</th><th>月</th><th className="n">献立件数</th><th>取り込み日時</th><th>ファイル</th><th><span className="sr-only">操作</span></th></tr></thead>
            <tbody>{menus.map((m) => <tr key={m.id}><td>{m.facility}</td><td>{ymL(m.year_month)}</td><td className="n">{m.items}</td><td>{fmtDateTime(m.imported_at)}</td><td>{m.file_name}</td>
              <td><Link className="btn sm" href={`/admin/menu?fac=${m.facility_id}&ym=${m.year_month}`}>見る</Link></td></tr>)}</tbody>
          </table>{menus.length === 0 && <div className="empty">まだ取り込みはありません</div>}</div>
        </section>
      )}
      {step === 1 && file && res && (
        <section className="card">
          <p className="sub" style={{ margin: 0 }}>{file.name}（{file.encoding}・{file.rows.length}行）</p>
          <div className="grid3">
            <div className="kpi"><div className="top">保育園</div>{res.facs.map((f) => <div key={f.laboId}><b>{f.name || "（施設名なし）"}</b><div className="sub">{f.code ? `${f.code}（施設ID ${f.laboId}）` : `施設ID ${f.laboId}・新しく登録します`}</div></div>)}</div>
            <div className="kpi"><div className="top">期間</div><b>{res.range ? `${res.range.from.replace(/-/g, "/")}〜${res.range.to.slice(5).replace("-", "/")}` : "—"}</b><span className="sub">提供日 {res.days}日</span></div>
            <div className="kpi"><div className="top">献立</div><b>{res.items.length}件</b><span className="sub">{res.errors.length ? `読めない行 ${res.errors.length}行` : "すべて読めました"}</span></div>
          </div>
          {res.facs.some((f) => !f.facilityId) && <div className="note">{res.facs.filter((f) => !f.facilityId).map((f) => `施設ID ${f.laboId}：${f.name || "（施設名なし）"}`).join("・")}　取り込むと、新しい保育園として登録して保育園ID（BF-xxxx）を発番します。</div>}
          {res.overwrite.map((o) => <div key={o.facility + o.ym} className="warn">{o.facility}の{ymL(o.ym)}の献立はすでに取り込み済みです。取り込むと、今回のCSVで置き換えます。</div>)}
          {res.noNut.length > 0 && <div className="warn">栄養価の列（{res.noNut.join("・")}）が見つかりません。その項目は空のまま取り込みます。</div>}
          <h3>時間帯 × 月齢区分ごとの献立の数</h3>
          <div className="tw"><table>
            <thead><tr><th>時間帯</th>{stages.map((s) => <th key={s} className="n">{s}</th>)}</tr></thead>
            <tbody>{Object.entries(res.counts).map(([slot, o]) => <tr key={slot}><td>{slot}</td>{stages.map((s) => <td key={s} className="n">{o[s] ?? "—"}</td>)}</tr>)}</tbody>
          </table></div>
          <h3>月齢区分ごとの1日あたりの平均</h3>
          <div className="tw"><table>
            <thead><tr><th>区分</th><th className="n">提供日数</th><th className="n">エネルギー(kcal)</th><th className="n">たんぱく質(g)</th><th className="n">食塩相当量(g)</th></tr></thead>
            <tbody>{res.averages.map((a) => <tr key={a.stage}><td>{STAGE_LABEL[a.stage]}</td><td className="n">{a.days}</td><td className="n">{a.en.toFixed(0)}</td><td className="n">{a.pr.toFixed(1)}</td><td className="n">{a.salt.toFixed(1)}</td></tr>)}</tbody>
          </table></div>
          <p className="sub" style={{ margin: 0 }}>乳児の昼食・おやつは幼児と同じ献立で栄養価0.8倍、牛乳は平日に1日1本として数えています。</p>
          {res.errors.length > 0 && (
            <div className="warn"><b>読めない行（取り込みません）</b>
              <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{res.errors.slice(0, 50).map((e) => <li key={e.line}>{e.line}行目：{e.msgs.join("／")}</li>)}</ul>
            </div>
          )}
          <div className="row-g">
            <button className="btn" type="button" onClick={() => setStep(0)}>ファイルを選び直す</button>
            <button className="btn pri" type="button" disabled={busy || !res.items.length} onClick={async () => {
              setBusy(true); const r = await commitMenu({ text: file.text, fileName: file.name }); setBusy(false);
              if (!r.ok) { toast(r.error); return; }
              setDone(r.facilities); setStep(2); toast("献立を取り込みました"); router.refresh();
            }}>取り込む（{res.items.length}件）</button>
          </div>
        </section>
      )}
      {step === 2 && done && (
        <section className="card">
          <h2>{done.map((d) => d.name).join("・")}の献立を反映しました。</h2>
          <p className="p">管理画面の「献立」で確認できます。保育園の入力画面と保護者アプリの献立表にも、この献立が使われます。</p>
          <div className="row-g">
            <Link className="btn pri" href={`/admin/menu?fac=${done[0]?.id}&ym=${done[0]?.months.at(-1) ?? ""}`}>献立を見る</Link>
            <button className="btn" type="button" onClick={() => { setStep(0); setFile(null); setRes(null); setDone(null); }}>別のファイルを取り込む</button>
          </div>
        </section>
      )}
    </>
  );
}
