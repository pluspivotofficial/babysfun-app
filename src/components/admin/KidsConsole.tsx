"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ageLabel } from "@/lib/domain/age";
import { addChild, createSoloFamily, editChild, reissueInvite, setChildActive } from "@/lib/admin/actions/kids";
import { useToast } from "./Toast";

export interface KidRow {
  id: string; labo_child_id: string | null; name: string; call_name: string; sex: string | null; birth_date: string | null; age_label: string;
  type: string; stage: string | null; allergies: string[]; height_cm: number | null; weight_kg: number | null;
  class_id: string | null; family_id: string | null; active: boolean; sort: number;
}
export interface FamRow { id: string; invite_code: string; labo_family_id: string | null; last_name: string; linked: boolean }
type Cls = { id: string; name: string; age_label: string };

export function KidsConsole({ facilities, fac, classes, kids, families, today }: {
  facilities: { id: string; code: string; name: string }[]; fac: { id: string; code: string; name: string };
  classes: Cls[]; kids: KidRow[]; families: FamRow[]; today: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [cls, setCls] = useState<string>("all");
  const [retired, setRetired] = useState(false);
  const [panel, setPanel] = useState<{ kind: "add" } | { kind: "edit"; id: string } | null>(null);
  const on = new Date(today + "T00:00:00");
  const active = kids.filter((k) => k.active);
  const clsOf = (id: string | null) => classes.find((c) => c.id === id);
  const list = useMemo(() => (retired ? kids.filter((k) => !k.active) : active.filter((k) => cls === "all" || k.class_id === cls)), [kids, retired, cls]); // eslint-disable-line react-hooks/exhaustive-deps
  const famOf = (id: string | null) => families.find((f) => f.id === id);
  const editing = panel?.kind === "edit" ? kids.find((k) => k.id === panel.id) ?? null : null;

  const groups = useMemo(() => {
    const m = new Map<string, KidRow[]>();
    for (const k of active) { const key = k.family_id ?? `solo-${k.id}`; if (!m.has(key)) m.set(key, []); m.get(key)!.push(k); }
    return [...m.entries()];
  }, [kids]); // eslint-disable-line react-hooks/exhaustive-deps
  const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); toast("招待コードをコピーしました"); } catch { toast("コピーできませんでした"); } };

  return (
    <>
      <div className="ph">
        <div>
          <h1>園児管理</h1>
          <p>保育園ごとの園児と家族（招待コード）。献立Laboの取り込みで年1回まとめて更新し、途中の入園・退園・アレルギーの変更はここで直します。</p>
        </div>
        <div className="acts">
          <label className="f" style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>保育園
            <select value={fac.id} onChange={(e) => router.push(`/admin/kids?fac=${e.target.value}`)}>
              {facilities.map((f) => <option key={f.id} value={f.id}>{f.code}　{f.name}</option>)}
            </select>
          </label>
          <button className="btn pri" type="button" onClick={() => setPanel({ kind: "add" })}>＋ 園児を追加</button>
          <Link className="btn" href="/admin/import">CSVで取り込む</Link>
        </div>
      </div>
      <div className="sub" style={{ fontSize: 13 }}><code>{fac.code}</code>　{fac.name}・在園 {active.length}人</div>
      {kids.length === 0 && panel?.kind !== "add" ? (
        <div className="card"><p className="p">この保育園の園児データはまだありません。献立Laboから書き出したCSVを「データ取り込み」から取り込むと、ここに表示されます。</p></div>
      ) : (
        <>
          <div className="seg" role="tablist" aria-label="クラス">
            <button type="button" role="tab" className="btn sm" aria-selected={!retired && cls === "all"} onClick={() => { setCls("all"); setRetired(false); }}>すべて {active.length}</button>
            {classes.map((c) => {
              const n = active.filter((k) => k.class_id === c.id).length;
              return <button key={c.id} type="button" role="tab" className="btn sm" aria-selected={!retired && cls === c.id} onClick={() => { setCls(c.id); setRetired(false); }}>{c.name}{c.age_label && `（${c.age_label}）`} {n}</button>;
            })}
            <button type="button" className="btn sm" aria-pressed={retired} onClick={() => setRetired((r) => !r)}>退園 {kids.length - active.length}</button>
          </div>
          <div className="two">
            <div className="card" style={{ padding: 0 }}>
              <div className="tw" style={{ border: "none" }}>
                <table>
                  <thead><tr><th>名前</th><th>クラス</th><th>月齢</th><th className="n">身長</th><th className="n">体重</th><th>アレルギー</th><th>家族（招待コード）</th><th><span className="sr-only">操作</span></th></tr></thead>
                  <tbody>
                    {list.map((k) => {
                      const c = clsOf(k.class_id);
                      return (
                        <tr key={k.id} className="click" aria-selected={editing?.id === k.id} onClick={() => setPanel({ kind: "edit", id: k.id })}>
                          <td className="nw"><b>{k.call_name || k.name}</b><div className="sub">{k.labo_child_id ?? "—"}・{k.sex ?? "—"}</div></td>
                          <td className="nw">{c ? c.name : k.type === "toddler" ? "対象外" : "未設定"}</td>
                          <td className="nw">{ageLabel(k, on)}{k.type === "baby" && k.stage && <div className="sub">離乳食 {k.stage}</div>}</td>
                          <td className="n">{k.height_cm ?? "—"}</td>
                          <td className="n">{k.weight_kg ?? "—"}</td>
                          <td>{k.allergies.length ? <span className="tag al">{k.allergies.join("・")}</span> : <span className="sub">なし</span>}</td>
                          <td><code>{famOf(k.family_id)?.invite_code ?? "—"}</code></td>
                          <td><button type="button" className="btn sm" onClick={(e) => { e.stopPropagation(); setPanel({ kind: "edit", id: k.id }); }}>編集</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {list.length === 0 && <div className="empty">該当する園児はいません</div>}
              </div>
            </div>
            <div className="card">
              {panel?.kind === "add" ? (
                <AddPanel facId={fac.id} classes={classes} onClose={() => setPanel(null)} onDone={(id, name) => { toast(`${name}を追加しました`); setPanel({ kind: "edit", id }); router.refresh(); }} />
              ) : editing ? (
                <EditPanel key={editing.id} k={editing} classes={classes} fam={famOf(editing.family_id)} on={on} onClose={() => setPanel(null)} />
              ) : <p className="sub">園児を選ぶと編集できます。</p>}
            </div>
          </div>
        </>
      )}
      <section className="card">
        <h2>家族と招待コード <span className="sub">{groups.length}家族</span></h2>
        <p className="sub" style={{ margin: 0 }}>きょうだいごとに1つの招待コードです。保護者はアプリでアカウントを作ったあと、このコードを入れるときょうだいがまとめてつながります（祖父母など2人目以降も同じコード）。園で印刷して配ってください。再発行すると古いコードは使えなくなります（つながっている保護者はそのまま）。</p>
        <div className="tw">
          <table>
            <thead><tr><th>招待コード</th><th>お子さま</th><th>アプリ</th><th><span className="sr-only">操作</span></th></tr></thead>
            <tbody>
              {groups.map(([key, ks]) => {
                const f = famOf(ks[0].family_id);
                return (
                  <tr key={key}>
                    <td>{f ? <span className="row-g"><b style={{ fontVariantNumeric: "tabular-nums", letterSpacing: ".04em" }}>{f.invite_code}</b><button type="button" className="btn sm" onClick={() => copy(f.invite_code)}>コピー</button></span> : <span className="sub">未発行</span>}</td>
                    <td>{ks.map((k) => `${k.call_name || k.name}（${clsOf(k.class_id)?.name ?? "—"}）`).join("・")}</td>
                    <td>{f?.linked ? <span className="tag live">✓ 連携済み</span> : <span className="sub">まだ</span>}</td>
                    <td>{f ? (
                      <button type="button" className="btn sm" onClick={async () => {
                        if (!confirm(`${f.invite_code} を使えなくして、新しい招待コードを発行します。よろしいですか？`)) return;
                        const r = await reissueInvite(f.id);
                        toast(r.ok ? `新しい招待コード ${r.code} を発行しました` : r.error); router.refresh();
                      }}>再発行</button>
                    ) : (
                      <button type="button" className="btn sm" onClick={async () => { const r = await createSoloFamily(ks[0].id); toast(r.ok ? "招待コードを発行しました" : r.error); router.refresh(); }}>招待コードを発行</button>
                    )}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {groups.length === 0 && <div className="empty">在園の園児がいません</div>}
        </div>
      </section>
    </>
  );
}

function AddPanel({ facId, classes, onClose, onDone }: { facId: string; classes: Cls[]; onClose: () => void; onDone: (id: string, name: string) => void }) {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form method="post" style={{ display: "flex", flexDirection: "column", gap: 10 }} onSubmit={async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const v = (k: string) => String(fd.get(k) ?? "");
      setBusy(true); setErr("");
      const r = await addChild({ facilityId: facId, name: v("name"), classId: v("cls"), birth: v("birth"), sibling: v("sibling"), allergy: v("allergy") });
      setBusy(false);
      if (!r.ok) { setErr(r.error); return; }
      onDone(r.id, v("name").trim());
    }}>
      <h2>園児を追加</h2>
      <label className="f">名前（苗字なし）<input name="name" placeholder="例：ゆい" /></label>
      <label className="f">クラス<select name="cls">{classes.map((c) => <option key={c.id} value={c.id}>{c.name}{c.age_label && `（${c.age_label}）`}</option>)}<option value="">未設定</option></select></label>
      <label className="f">生年月<input name="birth" placeholder="例：2025/04" /></label>
      <label className="f">兄弟（同じ家族の子と同じ値。空欄なら1人で1家族）<input name="sibling" placeholder="例：tanaka" /></label>
      <label className="f">アレルギー（「・」区切り）<input name="allergy" placeholder="例：卵・乳" /></label>
      {err && <p className="msg-err" role="alert" style={{ margin: 0 }}>{err}</p>}
      <div className="row-g"><button className="btn pri" type="submit" disabled={busy}>追加する</button><button className="btn" type="button" onClick={onClose}>やめる</button></div>
    </form>
  );
}

function EditPanel({ k, classes, fam, on, onClose }: { k: KidRow; classes: Cls[]; fam?: FamRow; on: Date; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const birth = k.birth_date ? `${k.birth_date.slice(0, 4)}年${k.birth_date.slice(5, 7)}月生まれ` : "";
  return (
    <form method="post" style={{ display: "flex", flexDirection: "column", gap: 10 }} onSubmit={async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const fd = new FormData(form);
      const v = (x: string) => String(fd.get(x) ?? "");
      setBusy(true); setErr("");
      const r = await editChild({ id: k.id, classId: v("cls"), height: v("height"), weight: v("weight"), sibling: v("sibling"), allergy: v("allergy"), confirmed: fd.get("confirm") === "on" });
      setBusy(false);
      if (!r.ok) { if (r.error === "変更はありません") toast(r.error); else setErr(r.error); return; }
      (form.elements.namedItem("confirm") as HTMLInputElement).checked = false;
      toast(`${r.fields}を保存しました`); router.refresh();
    }}>
      <div>
        <h2>{k.call_name || k.name} <span className="sub">{k.labo_child_id ?? ""}</span></h2>
        <div className="sub">{k.sex ?? "—"}・{ageLabel(k, on)}{birth && `（${birth}）`}{!k.active && "・退園"}</div>
      </div>
      <label className="f">クラス<select name="cls" defaultValue={k.class_id ?? ""}>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}{c.age_label && `（${c.age_label}）`}</option>)}<option value="">未設定</option></select></label>
      <div className="form">
        <label className="f">身長（cm）<input name="height" inputMode="decimal" defaultValue={k.height_cm ?? ""} /></label>
        <label className="f">体重（kg）<input name="weight" inputMode="decimal" defaultValue={k.weight_kg ?? ""} /></label>
      </div>
      <label className="f">兄弟（家族ID。空欄なら1人で1家族）<input name="sibling" defaultValue={fam?.labo_family_id ?? ""} /></label>
      <label className="f">アレルギー（「・」区切り）<input name="allergy" defaultValue={k.allergies.join("・")} /></label>
      <label className="cb"><input type="checkbox" name="confirm" />アレルギーを変えたときは、園の除去食の登録と一致していることを確認しました</label>
      {err && <p className="msg-err" role="alert" style={{ margin: 0 }}>{err}</p>}
      <div className="row-g">
        <button className="btn pri" type="submit" disabled={busy}>保存</button>
        <button className={`btn${k.active ? " danger" : ""}`} type="button" onClick={async () => {
          const r = await setChildActive(k.id, !k.active);
          toast(r.ok ? (k.active ? `${k.call_name || k.name}を退園にしました（記録は残ります）` : `${k.call_name || k.name}を在園に戻しました`) : r.error);
          router.refresh();
        }}>{k.active ? "退園にする" : "在園に戻す"}</button>
        <button className="btn" type="button" onClick={onClose}>閉じる</button>
      </div>
    </form>
  );
}
