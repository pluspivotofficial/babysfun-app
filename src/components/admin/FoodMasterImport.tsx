"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { FOOD_MASTER_TEMPLATE, type MasterResult } from "@/lib/admin/csv/foodcheck";
import { commitFoodMaster, previewFoodMaster, setClassAge, setFoodMaster } from "@/lib/admin/actions/imports";
import { FC_STAGES } from "@/lib/domain/foodcheck";
import { fmtDateTime } from "@/lib/admin/constants";
import { Drop, Steps, download, readCsv } from "./ImportConsole";
import { useToast } from "./Toast";

type Loaded = Exclude<Awaited<ReturnType<typeof readCsv>>, string>;
export interface FoodMasterProps {
  facilities: { id: string; code: string; name: string; food_master: string | null; zeroKids: number; checked: number; classes: { id: string; name: string; age: string; kids: number }[] }[];
  masters: { laboId: string; name: string; count: number; byStage: Record<string, number>; importedAt: string | null }[];
}

/** 食材チェックの食材マスタの取り込みと、献立Labo への書き出し */
export function FoodMasterImport({ facilities, masters }: FoodMasterProps) {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<Loaded | null>(null);
  const [res, setRes] = useState<MasterResult | null>(null);
  const [links, setLinks] = useState<Record<string, string[]>>({});
  const [done, setDone] = useState<{ laboId: string; name: string; count: number; facilities: number }[] | null>(null);
  const masterName = (id: string | null) => (id ? masters.find((m) => m.laboId === id)?.name || `施設ID ${id}` : "使わない");

  const start = (r: MasterResult) => {
    // 施設IDが同じ保育園と、いまこのマスタを使っている保育園を最初から選んでおく。マスタが1つだけなら、まだ何も使っていない保育園も選ぶ
    const l: Record<string, string[]> = {};
    for (const m of r.masters) {
      const ids = new Set([...m.facilityIds, ...facilities.filter((f) => f.food_master === m.laboId).map((f) => f.id)]);
      if (r.masters.length === 1) for (const f of facilities) if (!f.food_master && f.zeroKids > 0) ids.add(f.id);
      l[m.laboId] = [...ids];
    }
    setLinks(l);
  };

  return (
    <>
      <section className="card">
        <h2>食材チェック（献立Labo）</h2>
        <p className="sub" style={{ margin: 0 }}>
          0歳クラスの家庭が「おうちで食べた食材」をチェックする一覧です。献立Laboの食材マスタ（施設ID・施設名・月齢区分・食品群・食材ID・食材名）を取り込みます。
          同じ施設IDのマスタは置き換えます。保護者がチェックした記録は食材IDで残るので、取り込み直しても消えません。
        </p>
        <div className="row-g">
          <button type="button" className="btn" onClick={() => download("食材チェック_ひな形.csv", FOOD_MASTER_TEMPLATE)}>CSVのひな形をダウンロード</button>
          <a className="btn pri" href="/admin/food-checks.csv">献立Labo用に書き出す（全園）</a>
        </div>
      </section>

      <Steps labels={["ファイルを選ぶ", "内容と保育園を確認", "完了"]} cur={step} />

      {step === 0 && (
        <section className="card">
          <Drop err={err} onFile={async (f) => {
            const r = await readCsv(f, true);
            if (typeof r === "string") { setErr(r); return; }
            setBusy(true); const a = await previewFoodMaster(r.text); setBusy(false);
            if (a.missingCols.length) { setErr(`必要な列（${a.missingCols.join("・")}）が見つかりません。献立Laboの食材チェック用のCSVか確認してください`); return; }
            if (!a.foods.length) { setErr("取り込める食材がありません"); return; }
            setErr(""); setFile(r); setRes(a); start(a); setStep(1);
          }} />
          {busy && <p className="sub">読み込んでいます…</p>}
          <h3>保育園ごとの食材チェック</h3>
          <div className="tw"><table>
            <thead><tr><th>保育園</th><th>使う食材マスタ</th><th>クラスの年齢（0歳クラスが対象）</th><th className="n">0歳クラスの園児</th><th className="n">チェックした園児</th><th><span className="sr-only">書き出し</span></th></tr></thead>
            <tbody>{facilities.map((f) => (
              <tr key={f.id}>
                <td>{f.name}<div className="sub">{f.code}</div></td>
                <td>
                  <select aria-label={`${f.name}の食材マスタ`} value={f.food_master ?? ""} onChange={async (e) => {
                    const r = await setFoodMaster(f.id, e.target.value || null);
                    toast(r.ok ? "保存しました" : r.error); router.refresh();
                  }}>
                    <option value="">使わない</option>
                    {masters.map((m) => <option key={m.laboId} value={m.laboId}>{m.name || "（施設名なし）"}（施設ID {m.laboId}）</option>)}
                  </select>
                </td>
                <td>
                  <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    {f.classes.map((c) => (
                      <label key={c.id} style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 12, whiteSpace: "nowrap" }}>
                        <select aria-label={`${f.name}の${c.name}の年齢`} value={/^[0-5]歳$/.test(c.age) ? c.age : ""} onChange={async (e) => {
                          const r = await setClassAge(c.id, e.target.value); toast(r.ok ? "保存しました" : r.error); router.refresh();
                        }}>
                          <option value="">—</option>
                          {[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={`${n}歳`}>{n}歳</option>)}
                        </select>
                        {c.name}<span className="sub">{c.kids}人</span>
                      </label>
                    ))}
                    {f.classes.length === 0 && <span className="sub">クラスなし</span>}
                  </div>
                </td>
                <td className="n">{f.zeroKids}</td>
                <td className="n">{f.checked}</td>
                <td>{f.food_master && <a className="btn sm" href={`/admin/food-checks.csv?fac=${f.id}`}>書き出す</a>}</td>
              </tr>
            ))}</tbody>
          </table>{facilities.length === 0 && <div className="empty">保育園がありません</div>}</div>
          <h3>取り込み済みの食材マスタ</h3>
          <div className="tw"><table>
            <thead><tr><th>マスタ（献立Laboの施設）</th>{FC_STAGES.map((s) => <th key={s} className="n">{s}</th>)}<th className="n">合計</th><th>取り込み日時</th></tr></thead>
            <tbody>{masters.map((m) => (
              <tr key={m.laboId}><td>{m.name || "（施設名なし）"}<div className="sub">施設ID {m.laboId}</div></td>
                {FC_STAGES.map((s) => <td key={s} className="n">{m.byStage[s] ?? "—"}</td>)}<td className="n">{m.count}</td><td>{m.importedAt ? fmtDateTime(m.importedAt) : "—"}</td></tr>
            ))}</tbody>
          </table>{masters.length === 0 && <div className="empty">まだ取り込みはありません</div>}</div>
          <p className="sub" style={{ margin: 0 }}>
            クラスの年齢が「0歳」のクラスの園児が対象です。クラス名に「0歳」がないクラス（ひよこ組など）は、ここで年齢を選んでください。書き出しのCSVは、取り込んだCSVと同じ6列（施設ID・施設名・月齢区分・食品群・食材ID・食材名）のあとに、園児ID・園児名・食べた（1/0）・食べた日・様子が付きます。0歳クラスの園児×食材ごとに1行です。
          </p>
        </section>
      )}

      {step === 1 && file && res && (
        <section className="card">
          <p className="sub" style={{ margin: 0 }}>{file.name}（{file.encoding}・{file.rows.length}行）</p>
          <div className="tw"><table>
            <thead><tr><th>マスタ（献立Laboの施設）</th>{FC_STAGES.map((s) => <th key={s} className="n">{s}</th>)}<th className="n">合計</th></tr></thead>
            <tbody>{res.masters.map((m) => (
              <tr key={m.laboId}><td>{m.name || "（施設名なし）"}<div className="sub">施設ID {m.laboId}{masters.some((x) => x.laboId === m.laboId) ? "・取り込み済みを置き換えます" : ""}</div></td>
                {FC_STAGES.map((s) => <td key={s} className="n">{m.byStage[s] ?? "—"}</td>)}<td className="n">{m.count}</td></tr>
            ))}</tbody>
          </table></div>
          {res.errors.length > 0 && (
            <div className="warn"><b>読めない行（取り込みません）</b>
              <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{res.errors.slice(0, 50).map((e) => <li key={e.line}>{e.line}行目：{e.msgs.join("／")}</li>)}</ul>
            </div>
          )}
          {res.masters.map((m) => (
            <fieldset key={m.laboId} style={{ border: "1px solid var(--line)", borderRadius: 12, padding: "10px 14px", display: "flex", flexDirection: "column", gap: 6 }}>
              <legend style={{ fontWeight: 700, fontSize: 13 }}>「{m.name || `施設ID ${m.laboId}`}」を使う保育園</legend>
              {facilities.map((f) => (
                <label key={f.id} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
                  <input type="checkbox" checked={(links[m.laboId] ?? []).includes(f.id)}
                    onChange={(e) => setLinks({ ...links, [m.laboId]: e.target.checked ? [...(links[m.laboId] ?? []), f.id] : (links[m.laboId] ?? []).filter((x) => x !== f.id) })} />
                  {f.name}（{f.code}）<span className="sub">0歳クラス {f.zeroKids}人・いま：{masterName(f.food_master)}</span>
                </label>
              ))}
              <span className="sub">選んだ保育園の0歳クラスの保護者に、この食材の一覧が出ます。</span>
            </fieldset>
          ))}
          <div className="row-g">
            <button className="btn" type="button" onClick={() => setStep(0)}>ファイルを選び直す</button>
            <button className="btn pri" type="button" disabled={busy || !res.foods.length} onClick={async () => {
              setBusy(true); const r = await commitFoodMaster({ text: file.text, fileName: file.name, links }); setBusy(false);
              if (!r.ok) { toast(r.error); return; }
              setDone(r.masters); setStep(2); toast("食材マスタを取り込みました"); router.refresh();
            }}>取り込む（{res.foods.length}件）</button>
          </div>
        </section>
      )}

      {step === 2 && done && (
        <section className="card">
          <h2>食材マスタを取り込みました。</h2>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.8 }}>
            {done.map((d) => <li key={d.laboId}>{d.name || `施設ID ${d.laboId}`}：{d.count}食材・{d.facilities}園で使います</li>)}
          </ul>
          <p className="p">0歳クラスの保護者アプリの「食材チェック」と、保育園の画面の「食材チェック」に、この一覧が使われます。</p>
          <div className="row-g">
            <button className="btn" type="button" onClick={() => { setStep(0); setFile(null); setRes(null); setDone(null); }}>戻る</button>
          </div>
        </section>
      )}
    </>
  );
}
