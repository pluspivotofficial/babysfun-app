"use client";
/* eslint-disable @next/next/no-img-element -- 写真は署名付きURL・縮小済みの dataURL なので next/image を通さない */
import { useEffect, useRef, useState } from "react";
import type { MealId } from "@/lib/domain/constants";
import type { Child, ResolvedDish } from "@/lib/domain/types";
import { aiErrorText, PHOTO_AMOUNTS } from "@/lib/staff/ai";
import { commentFor } from "@/lib/staff/comment";
import { isFull } from "@/lib/domain/constants";
import type { AiResult, PhotoRow, Rec } from "@/lib/staff/types";
import type { PhotoJob, PhotoKind } from "./StaffApp";
import { firstName, KidChips } from "./KidCard";
import s from "./staff.module.css";

type KidStatus = "uploading" | "analyzing" | "error" | "result" | "applied" | null;
const STATUS_TEXT: Record<Exclude<KidStatus, null>, string> = {
  uploading: "保存中", analyzing: "解析中", error: "解析できず", result: "結果あり", applied: "反映済み",
};

interface Props {
  child: Child; meal: MealId; date: string; index: number; total: number; nextKid?: Child;
  rec: Rec | null; dishes: ResolvedDish[]; after: PhotoRow | null; sample: PhotoRow | null; kidSample: PhotoRow | null;
  analysis: AiResult | null; analysisAt: string | null; ai: { connected: boolean; model: string }; job: PhotoJob;
  kids: { id: string; name: string; status: KidStatus }[];
  onPick: (childId: string) => void;
  onUpload: (kind: PhotoKind, f: File) => void;
  onDelete: (kind: PhotoKind) => void;
  onAnalyze: () => void;
  onApplyAmt: (r: AiResult) => void;
  onApplyCmt: (t: string) => void;
  onApplyBoth: (r: AiResult | null, t: string | null) => void;
  onTogglePhoto: () => void;
  onNext: () => void;
  onClose: () => void;
}

/** 写真で入力（M2）。保存と解析は StaffApp 側で動くので、このシートを閉じても止まらない */
export default function PhotoSheet(p: Props) {
  const { child, meal, rec, analysis, ai, job } = p;
  const [draft, setDraft] = useState<string | null>(null);
  // AIの推定を保育士が直した内容（料理ごと）。反映するときはこちらを使う
  const [fix, setFix] = useState<Record<string, { amount?: string | null; left?: string[] }>>({});
  const [confirm, setConfirm] = useState<null | "amt" | "both" | "next">(null);
  const [editPhotos, setEditPhotos] = useState(false);
  const [wantKidSample, setWantKidSample] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.scrollTo({ top: 0 });
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") p.onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const del = (kind: PhotoKind) => {
    const msg = kind === "sample"
      ? "配膳見本の写真を削除しますか？\nこのクラスのほかの子の見本としても使われなくなります。"
      : kind === "kidSample"
        ? "この子の配膳見本を削除しますか？\nこのあとは、クラスの配膳見本を使います。"
        : "食べ終わったあとの写真を削除しますか？\nAIの推定も消えます。配信済みなら、保護者の画面からも写真が消えます。";
    if (window.confirm(msg)) p.onDelete(kind);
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
  const setAmt = (key: string, a: string) => setFix((x) => ({ ...x, [key]: { ...x[key], amount: a } }));
  const dropLeft = (key: string, cur: string[], ing: string) => setFix((x) => ({ ...x, [key]: { ...x[key], left: cur.filter((v) => v !== ing) } }));

  const mealName = meal === "lunch" ? "昼食" : "おやつ";
  // 保育士が量や残した食材を直したら、ひとことも直した内容に合わせて作り直す（自分で書き換えたあとは触らない）
  const fixed = !!edited && edited.dishes.some((d) => d.amount !== d.aiAmount || (fix[d.key]?.left !== undefined));
  const autoCmt = fixed && edited ? commentFor(mealName, edited.dishes) : "";
  const draftVal = draft ?? (autoCmt || analysis?.comment || "");
  const hasCmt = !!(analysis?.comment || autoCmt);
  const m = rec?.meals?.[meal];
  // 反映済みかどうかは、入力欄の中身から決める（閉じて開き直しても分かるように）
  const doneAmt = !!edited && edited.dishes.some((d) => d.amount) && edited.dishes.every((d) => !d.amount || (m?.[d.key]?.ai && m[d.key].a === d.amount));
  const doneCmt = !hasCmt || (rec?.comment ?? "") === draftVal.trim();
  // 手入力の量を上書きしてしまう料理
  const overwrite = (edited?.dishes ?? []).filter((d) => {
    const e = m?.[d.key];
    return d.amount && e?.a && !e.ai && e.a !== d.amount;
  });
  const applyAmt = () => {
    if (!edited) return;
    if (overwrite.length && confirm !== "amt") { setConfirm("amt"); return; }
    setConfirm(null);
    p.onApplyAmt(edited);
  };
  const applyBoth = (thenNext: boolean) => {
    if (!edited) return;
    const mode = thenNext ? "next" : "both";
    if (!doneAmt && overwrite.length && confirm !== mode) { setConfirm(mode); return; }
    setConfirm(null);
    if (!doneAmt || !doneCmt) p.onApplyBoth(doneAmt ? null : edited, hasCmt && !doneCmt ? draftVal : null);
    if (thenNext) p.onNext();
  };

  // この子だけの配膳見本：除去・差し替えのある子はいつも出す。ほかの子は「別の見本を撮る」を押したときだけ
  const special = child.allergies.length > 0 || p.dishes.some((d) => d.sub);
  const showKid = special || !!p.kidSample || wantKidSample;
  const compact = !!p.after && !editPhotos;
  const nextLabel = p.nextKid ? `次の子（${firstName(p.nextKid.name)}）へ` : "このクラスは終わり";

  const slot = (kind: PhotoKind, title: string, photo: PhotoRow | null, empty: React.ReactNode) => {
    const busy = job.uploading === kind;
    const first = kind === "after" ? "📷 撮影する" : "見本を撮る";
    return (
      <div className={s.slot} key={kind}>
        <b>{title}</b>
        <div className={s.slotImg}>{photo?.url ? <img src={photo.url} alt={title} /> : empty}</div>
        <label className={`${s.fileBtn} ${photo ? s.fileBtnGhost : ""}`}>
          {busy ? "保存しています…" : photo ? "撮り直す" : first}
          <input type="file" accept="image/*" capture="environment" aria-label={`${title}の写真`} disabled={!!job.uploading}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) p.onUpload(kind, f); e.target.value = ""; }} />
        </label>
        <label className={`${s.fileBtn} ${s.fileBtnGhost}`}>
          写真フォルダから
          <input type="file" accept="image/*" aria-label={`${title}の写真を写真フォルダから選ぶ`} disabled={!!job.uploading}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) p.onUpload(kind, f); e.target.value = ""; }} />
        </label>
        {photo && <button type="button" className={`${s.ghost} ${s.small}`} disabled={!!job.uploading} onClick={() => del(kind)}>削除</button>}
      </div>
    );
  };

  const slots = [
    ...(showKid ? [slot("kidSample", "この子の配膳見本", p.kidSample, special ? <>除去・差し替えの<br />お皿を撮ると精度が上がります</> : "この子に出したもの")] : []),
    slot("sample", showKid ? "クラスの配膳見本" : "配膳見本（クラスで1枚）", p.sample, "あると精度が上がります"),
    slot("after", "食べ終わったあと", p.after, <>トレーを真上から<br />顔や名札が写らないように</>),
  ];

  const thumbs: [string, PhotoRow | null][] = [
    ...(showKid ? [["この子の見本", p.kidSample] as [string, PhotoRow | null]] : []),
    [showKid ? "クラスの見本" : "配膳見本", p.sample],
    ["食べ終わったあと", p.after],
  ];

  return (
    <div className={s.sheetBg} onClick={p.onClose}>
      <div ref={ref} className={s.sheet} role="dialog" aria-modal="true" aria-labelledby="phTitle" onClick={(e) => e.stopPropagation()}>
        <div className={s.phHead}>
          <h2 id="phTitle" className={s.h2}>{mealName}の写真<small className={s.phCount}>{p.index}/{p.total}人目</small></h2>
          <label className={s.kidSelect}>
            <span className="sr-only">入力する子を選ぶ</span>
            <select value={child.id} onChange={(e) => p.onPick(e.target.value)}>
              {p.kids.map((k) => <option key={k.id} value={k.id}>{firstName(k.name)}{k.status ? `・${STATUS_TEXT[k.status]}` : ""}</option>)}
            </select>
          </label>
          <button className={`${s.ghost} ${s.small}`} onClick={p.onClose}>閉じる</button>
        </div>
        <div className={s.chips}><KidChips child={child} date={p.date} /></div>

        {!ai.connected && (
          <p className={s.warn}>AI解析は未接続です。写真の保存と保護者への表示はできます。量は、この画面を閉じてから入力欄で選んでください。（管理者が解析の設定をすると、自動で推定します）</p>
        )}

        {compact ? (
          <div className={s.thumbRow}>
            {thumbs.map(([l, ph]) => (
              <figure key={l} className={s.thumbFig}>
                {ph?.url ? <img src={ph.url} alt={l} /> : <span>なし</span>}
                <figcaption>{l}</figcaption>
              </figure>
            ))}
            <button type="button" className={`${s.ghost} ${s.small}`} onClick={() => setEditPhotos(true)}>写真を変える</button>
          </div>
        ) : (
          <>
            <div className={s.photos2} style={{ gridTemplateColumns: `repeat(${slots.length},minmax(0,1fr))` }}>{slots}</div>
            {!showKid && (
              <button type="button" className={s.linkBtn} style={{ alignSelf: "flex-start" }} onClick={() => setWantKidSample(true)}>
                この子だけ別の配膳見本を撮る（除去食・食事の配慮など）
              </button>
            )}
            {p.after && editPhotos && <button type="button" className={`${s.ghost} ${s.small}`} onClick={() => setEditPhotos(false)}>写真を閉じて結果を見る</button>}
          </>
        )}

        {job.uploading === "after" && <p className={s.ok} role="status">写真を保存しています…　閉じても、次の子へ進んでも続きます</p>}
        {job.analyzing && <p className={s.ok} role="status">AIが解析しています…（10秒ほど）　閉じても、次の子へ進んでも続きます</p>}
        {p.after && ai.connected && !analysis && !job.analyzing && !job.uploading && !job.error && (
          <button className={s.primary} onClick={p.onAnalyze}>AIで解析する</button>
        )}
        {job.error && !job.analyzing && (
          <div className={s.err} role="alert" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {aiErrorText(job.error.code, job.error.status)}
            <button className={`${s.ghost} ${s.small}`} onClick={p.onAnalyze}>もう一度解析する</button>
          </div>
        )}

        {analysis && !job.analyzing && (
          <div className={s.aiBox}>
            <div className={s.aiTop}><b>AIの推定</b><span>違うところはタップして直せます</span></div>
            {(edited?.dishes ?? []).map((d) => (
              <div key={d.key} className={s.aiEdit}>
                <div className={s.aiEditName}>
                  <span>{d.name}</span>
                  {d.left.map((ing) => (
                    <button key={ing} type="button" className={s.aiLeft} aria-label={`${ing}の残しを取り消す`} onClick={() => dropLeft(d.key, d.left, ing)}>{ing} 残し ×</button>
                  ))}
                </div>
                {d.seen && <small className={s.aiSeen}>写真：{d.seen}</small>}
                <div className={`${s.amts} ${s.amtsTight}`} style={{ gridTemplateColumns: `repeat(${PHOTO_AMOUNTS.length},minmax(0,1fr))` }} role="group" aria-label={`${d.name}の食べた量`}>
                  {PHOTO_AMOUNTS.map((a) => (
                    <button key={a} type="button" className={`${s.amt} ${isFull(a) ? s.amtFull : s.amtLow}`} aria-pressed={d.amount === a} onClick={() => setAmt(d.key, a)}>{a}</button>
                  ))}
                </div>
                {!d.amount && <small className={s.hint}>写真から判断できませんでした。選んでください</small>}
              </div>
            ))}
            {hasCmt && (
              <label className={s.cmtRow}>
                <span>{draft == null && autoCmt ? "ひとこと（直した内容に合わせて書き換えました・直せます）" : "ひとこと（AIの下書き・直せます）"}{doneCmt && <b className={s.donePill}>反映済み</b>}</span>
                <textarea className={s.ta} rows={2} value={draftVal} onChange={(e) => setDraft(e.target.value)} />
              </label>
            )}
          </div>
        )}

        {confirm && (
          <div className={s.warn} role="alert" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            手入力した量（{overwrite.map((d) => d.name).join("・")}）を、AIの推定で上書きします。よろしいですか？
            <div className={s.row}>
              <button className={`${s.ghost} ${s.small}`} onClick={() => (confirm === "amt" ? applyAmt() : applyBoth(confirm === "next"))}>上書きして反映する</button>
              <button className={s.linkBtn} onClick={() => setConfirm(null)}>やめる</button>
            </div>
          </div>
        )}

        {analysis && !job.analyzing ? (
          <div className={s.phActions}>
            {doneAmt && doneCmt
              ? <span className={s.donePill} style={{ alignSelf: "center" }}>入力欄に反映済み</span>
              : <button className={`${s.ghost} ${s.small}`} onClick={() => applyBoth(false)}>反映する</button>}
            <button className={s.primary} onClick={() => applyBoth(true)}>{doneAmt && doneCmt ? nextLabel : `反映して${nextLabel}`}</button>
          </div>
        ) : (
          <button className={s.ghost} onClick={p.onNext}>{nextLabel}</button>
        )}

        {analysis && !job.analyzing && !doneAmt && (
          <button type="button" className={s.linkBtn} style={{ alignSelf: "flex-start" }} onClick={applyAmt}>食べた量だけ反映する（ひとことは入れない）</button>
        )}

        {p.after && (
          <div className={s.applyRow}>
            <div>写真を保護者に見せる<small>食べ終わったあとの写真が、保護者アプリに表示されます</small></div>
            <button className={`${s.tog}`} aria-pressed={!!rec?.photo_show} onClick={p.onTogglePhoto}>{rec?.photo_show ? "表示する ✓" : "表示しない"}</button>
          </div>
        )}
        {analysis && !job.analyzing && ai.connected && (
          <button type="button" className={s.linkBtn} style={{ alignSelf: "flex-start" }} onClick={() => { setFix({}); setDraft(null); p.onAnalyze(); }}>
            もう一度AIで解析する（見本を撮り直したときなど）
          </button>
        )}
      </div>
    </div>
  );
}
