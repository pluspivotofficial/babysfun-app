"use client";
/* eslint-disable @next/next/no-img-element -- 写真は署名付きURL・縮小済みの dataURL なので next/image を通さない */
import { useEffect, useRef, useState } from "react";
import type { MealId } from "@/lib/domain/constants";
import type { Child, ResolvedDish } from "@/lib/domain/types";
import { aiErrorText, PHOTO_AMOUNTS } from "@/lib/staff/ai";
import { isFull } from "@/lib/domain/constants";
import type { AiResult, PhotoRow, Rec } from "@/lib/staff/types";
import { firstName, KidChips } from "./KidCard";
import s from "./staff.module.css";

const CIRCLED = ["①", "②", "③"];

interface Props {
  child: Child; meal: MealId; date: string; index: number; total: number; nextKid?: Child;
  rec: Rec | null; dishes: ResolvedDish[]; after: PhotoRow | null; sample: PhotoRow | null;
  analysis: AiResult | null; ai: { connected: boolean; model: string };
  onUpload: (kind: "after" | "sample", f: File) => Promise<boolean>;
  onDelete: (kind: "after" | "sample") => Promise<boolean>;
  onAnalyze: () => Promise<{ ok: true } | { ok: false; error: string; status?: number }>;
  onApplyAmt: (r: AiResult) => void;
  onApplyCmt: (t: string) => void;
  onApplyBoth: (r: AiResult | null, t: string | null) => void;
  onTogglePhoto: () => void;
  onNext: () => void;
  onClose: () => void;
}

/** 写真で入力（M2） */
export default function PhotoSheet(p: Props) {
  const { child, meal, rec, analysis, ai } = p;
  const [uploading, setUploading] = useState<"after" | "sample" | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<{ code: string; status?: number } | null>(null);
  const [doneAmt, setDoneAmt] = useState(false);
  const [doneCmt, setDoneCmt] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  // AIの推定を保育士が直した内容（料理ごと）。反映するときはこちらを使う
  const [fix, setFix] = useState<Record<string, { amount?: string | null; left?: string[] }>>({});
  const [confirm, setConfirm] = useState<null | "amt" | "both">(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.scrollTo({ top: 0 });
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") p.onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async () => {
    setAnalyzing(true);
    setError(null);
    setDoneAmt(false);
    setDoneCmt(false);
    setDraft(null);
    setFix({});
    const r = await p.onAnalyze();
    setAnalyzing(false);
    if (!r.ok) setError({ code: r.error, status: r.status });
  };
  const pick = async (kind: "after" | "sample", f: File | undefined) => {
    if (!f) return;
    setUploading(kind);
    const ok = await p.onUpload(kind, f);
    setUploading(null);
    if (ok && kind === "after") {
      setError(null);
      setDoneAmt(false);
      setDoneCmt(false);
      setDraft(null);
      setFix({});
      if (ai.connected) void run();
    }
  };

  const del = async (kind: "after" | "sample") => {
    const msg = kind === "sample"
      ? "配膳見本の写真を削除しますか？\nこのクラスのほかの子の見本としても使われなくなります。"
      : "食べ終わったあとの写真を削除しますか？\nAIの推定も消えます。配信済みなら、保護者の画面からも写真が消えます。";
    if (!window.confirm(msg)) return;
    setUploading(kind);
    setDeleting(true);
    const ok = await p.onDelete(kind);
    setDeleting(false);
    setUploading(null);
    if (ok && kind === "after") { setError(null); setDoneAmt(false); setDoneCmt(false); setDraft(null); setFix({}); }
  };

  const edited = analysis ? {
    ...analysis,
    dishes: analysis.dishes.map((d) => {
      const f = fix[d.key];
      const amount = f && "amount" in f ? f.amount ?? null : d.amount;
      const left = amount && amount === "完食" ? [] : f?.left ?? d.left;
      return { ...d, amount, left, aiAmount: d.amount };
    }),
  } : null;
  const setAmt = (key: string, a: string) => { setFix((x) => ({ ...x, [key]: { ...x[key], amount: a } })); setDoneAmt(false); };
  const dropLeft = (key: string, cur: string[], ing: string) => { setFix((x) => ({ ...x, [key]: { ...x[key], left: cur.filter((v) => v !== ing) } })); setDoneAmt(false); };

  const mealName = meal === "lunch" ? "昼食" : "おやつ";
  const draftVal = draft ?? analysis?.comment ?? "";
  const hasCmt = !!analysis?.comment;
  // 手入力の量を上書きしてしまう料理
  const overwrite = (edited?.dishes ?? []).filter((d) => {
    const e = rec?.meals?.[meal]?.[d.key];
    return d.amount && e?.a && !e.ai && e.a !== d.amount;
  });
  const applyAmt = () => {
    if (!edited) return;
    if (overwrite.length && confirm !== "amt") { setConfirm("amt"); return; }
    setConfirm(null);
    p.onApplyAmt(edited);
    setDoneAmt(true);
  };
  const applyBoth = () => {
    if (!edited) return;
    if (!doneAmt && overwrite.length && confirm !== "both") { setConfirm("both"); return; }
    setConfirm(null);
    p.onApplyBoth(doneAmt ? null : edited, hasCmt && !doneCmt ? draftVal : null);
    setDoneAmt(true);
    if (hasCmt) setDoneCmt(true);
  };
  const photoNo = analysis ? (hasCmt ? 2 : 1) : -1;

  return (
    <div className={s.sheetBg} onClick={p.onClose}>
      <div ref={ref} className={s.sheet} role="dialog" aria-modal="true" aria-labelledby="phTitle" onClick={(e) => e.stopPropagation()}>
        <div className={s.sheetHead}>
          <h2 id="phTitle" className={s.h2}>{child.name}・{mealName}</h2>
          <button className={`${s.ghost} ${s.small}`} onClick={p.onClose}>閉じる</button>
        </div>
        <div className={s.chips}>
          <KidChips child={child} date={p.date} />
          {p.index > 0 && <span className={s.chipG}>{p.index}/{p.total}人目</span>}
        </div>

        {!ai.connected && (
          <p className={s.warn}>AI解析は未接続です。写真の保存と保護者への表示はできます。量は、この画面を閉じてから入力欄で選んでください。（管理者が解析の設定をすると、自動で推定します）</p>
        )}

        <div className={s.photos2}>
          <div className={s.slot}>
            <b>配膳見本（クラスで1枚・任意）</b>
            <div className={s.slotImg}>{p.sample?.url ? <img src={p.sample.url} alt="配膳見本" /> : "あると精度が上がります"}</div>
            <label className={`${s.fileBtn} ${p.sample ? s.fileBtnGhost : ""}`}>
              {uploading === "sample" ? (deleting ? "削除しています…" : "保存しています…") : p.sample ? "撮り直す" : "見本を撮る"}
              <input type="file" accept="image/*" capture="environment" aria-label="配膳見本の写真" disabled={!!uploading}
                onChange={(e) => { void pick("sample", e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            <label className={`${s.fileBtn} ${s.fileBtnGhost}`}>
              写真フォルダから選ぶ
              <input type="file" accept="image/*" aria-label="配膳見本の写真を写真フォルダから選ぶ" disabled={!!uploading}
                onChange={(e) => { void pick("sample", e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            {p.sample && (
              <button type="button" className={`${s.ghost} ${s.small}`} disabled={!!uploading} onClick={() => void del("sample")}>
                写真を削除
              </button>
            )}
          </div>
          <div className={s.slot}>
            <b>食べ終わったあと</b>
            <div className={s.slotImg}>{p.after?.url ? <img src={p.after.url} alt="食べ終わったあとの写真" /> : <>トレーを真上から<br />顔や名札が写らないように</>}</div>
            <label className={`${s.fileBtn} ${p.after ? s.fileBtnGhost : ""}`}>
              {uploading === "after" ? (deleting ? "削除しています…" : "保存しています…") : p.after ? "撮り直す" : "📷 撮影する"}
              <input type="file" accept="image/*" capture="environment" aria-label="食べ終わったあとの写真" disabled={!!uploading}
                onChange={(e) => { void pick("after", e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            <label className={`${s.fileBtn} ${s.fileBtnGhost}`}>
              写真フォルダから選ぶ
              <input type="file" accept="image/*" aria-label="食べ終わったあとの写真を写真フォルダから選ぶ" disabled={!!uploading}
                onChange={(e) => { void pick("after", e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            {p.after && (
              <button type="button" className={`${s.ghost} ${s.small}`} disabled={!!uploading} onClick={() => void del("after")}>
                写真を削除
              </button>
            )}
          </div>
        </div>

        {p.after && ai.connected && !analysis && !analyzing && !error && (
          <button className={s.primary} onClick={() => void run()}>AIで解析する</button>
        )}
        {analyzing && <p className={s.ok} role="status">写真を解析しています…（10秒ほど）</p>}
        {error && !analyzing && (
          <div className={s.err} role="alert" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {aiErrorText(error.code, error.status)}
            <button className={`${s.ghost} ${s.small}`} onClick={() => void run()}>もう一度解析する</button>
          </div>
        )}

        {analysis && !analyzing && (
          <div className={s.aiBox}>
            <div className={s.chips}><b style={{ fontSize: 14 }}>AIの推定</b><span className={s.chipAl}>違うところはタップして直せます</span></div>
            {(edited?.dishes ?? []).map((d) => (
              <div key={d.key} className={s.aiEdit}>
                <div className={s.aiEditName}>
                  {d.name}
                  {d.left.map((ing) => (
                    <button key={ing} type="button" className={s.aiLeft} aria-label={`${ing}の残しを取り消す`} onClick={() => dropLeft(d.key, d.left, ing)}>{ing} 残し ×</button>
                  ))}
                </div>
                <div className={s.amts} style={{ gridTemplateColumns: `repeat(${PHOTO_AMOUNTS.length},minmax(0,1fr))` }} role="group" aria-label={`${d.name}の食べた量`}>
                  {PHOTO_AMOUNTS.map((a) => (
                    <button key={a} type="button" className={`${s.amt} ${isFull(a) ? s.amtFull : s.amtLow}`} aria-pressed={d.amount === a} onClick={() => setAmt(d.key, a)}>{a}</button>
                  ))}
                </div>
                {!d.amount && <small className={s.hint}>写真から判断できませんでした。選んでください</small>}
              </div>
            ))}
            <div className={s.applyRow}>
              <div>① 食べた量・残した食材<small>上の内容を入力欄に入れます。反映したあとも入力欄で直せます</small></div>
              {doneAmt ? <span className={s.donePill}>反映済み</span> : <button className={`${s.ghost} ${s.small}`} onClick={applyAmt}>反映する</button>}
            </div>
            {confirm && (
              <div className={s.warn} role="alert" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                手入力した量（{overwrite.map((d) => d.name).join("・")}）を、AIの推定で上書きします。よろしいですか？
                <div className={s.row}>
                  <button className={`${s.ghost} ${s.small}`} onClick={confirm === "amt" ? applyAmt : applyBoth}>上書きして反映する</button>
                  <button className={s.linkBtn} onClick={() => setConfirm(null)}>やめる</button>
                </div>
              </div>
            )}
            {hasCmt && (
              <div className={s.applyRow} style={{ flexDirection: "column", alignItems: "stretch" }}>
                <div>② ひとこと<small>（AIの下書き・直せます）</small></div>
                <textarea className={s.ta} rows={3} value={draftVal} onChange={(e) => setDraft(e.target.value)} aria-label="ひとことの下書き" />
                {doneCmt ? <span className={s.donePill} style={{ alignSelf: "flex-end" }}>反映済み</span>
                  : <button className={`${s.ghost} ${s.small}`} style={{ alignSelf: "flex-end" }} onClick={() => { p.onApplyCmt(draftVal); setDoneCmt(true); }}>ひとことに反映する</button>}
              </div>
            )}
          </div>
        )}

        {p.after && (
          <div className={s.applyRow}>
            <div>{photoNo >= 0 ? CIRCLED[photoNo] + " " : ""}写真を保護者に見せる<small>食べ終わったあとの写真が、保護者アプリに表示されます</small></div>
            <button className={`${s.tog}`} aria-pressed={!!rec?.photo_show} onClick={p.onTogglePhoto}>{rec?.photo_show ? "表示する ✓" : "表示しない"}</button>
          </div>
        )}

        {analysis && !analyzing && (!doneAmt || (hasCmt && !doneCmt)) && (
          <button className={s.primary} onClick={applyBoth}>まとめて反映</button>
        )}
        <button className={s.ghost} onClick={p.onNext}>{p.nextKid ? `次の子（${firstName(p.nextKid.name)}）へ` : "このクラスは終わり"}</button>
      </div>
    </div>
  );
}
