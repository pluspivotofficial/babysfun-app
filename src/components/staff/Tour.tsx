"use client";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import s from "./staff.module.css";

/** はじめての方へ（M3） */
export function Welcome({ onTour, onLater }: { onTour: () => void; onLater: () => void }) {
  return (
    <div className={s.sheetBg}>
      <div className={s.sheet} role="dialog" aria-modal="true" aria-labelledby="wTitle">
        <div className={s.chips}><span className={s.chipOk}>はじめての方へ</span></div>
        <h2 id="wTitle" className={s.h2} style={{ fontSize: 19 }}>1クラス 約3分で入力できます</h2>
        <ol className={s.steps}>
          {["クラスと食事を選ぶ", "「まとめて完食」を押す", "違う子だけタップして直す（残した食材は任意）", "「保護者に配信」を押す"].map((t, i) => (
            <li key={t}><span className={s.num}>{i + 1}</span><span>{t}</span></li>
          ))}
        </ol>
        <p className={s.note} style={{ fontSize: 13 }}>紙の連絡帳と同じ内容を、保護者のスマホに届けます。順番どおりに画面で案内します（約1分）。</p>
        <button className={s.primary} onClick={onTour} autoFocus>画面で案内を見る</button>
        <button className={s.ghost} onClick={onLater}>あとで見る</button>
      </div>
    </div>
  );
}

const STEPS = [
  { t: "cls", h: "① クラスを選ぶ", b: "「配信 0/5人」は、配信できた子の数です。0〜2歳のクラスだけが対象です。" },
  { t: "meal", h: "② 食事を順番に", b: "昼食 → おやつ →（0歳は）ミルク → ひとこと。昼食だけ入力して、先に配信してもかまいません。" },
  { t: "bulk", h: "③ まず全員を「完食」に", b: "ほとんどの子はこれで終わりです。違う子だけ、あとから直します。" },
  { t: "kid", h: "④ 違う子だけタップして直す", b: "「半分」「少し」などを選ぶと、残した食材と理由を選べます（任意）。保護者には「にんじん残し」のように届きます。" },
  { t: "send", h: "⑤ 最後に「配信」", b: "押すまで保護者には見えません。配信後に直したときは、もう一度配信します。お迎え前（16:30）が目安です。" },
];

type Box = { top: number; left: number; width: number; height: number };

/** 画面ツアー（M4・5ステップのスポットライト） */
export function Tour({ step, onStep, onClose, onDone }: { step: number; onStep: (n: number) => void; onClose: () => void; onDone: () => void }) {
  const [box, setBox] = useState<Box | null>(null);
  const [bubble, setBubble] = useState<{ top: number; left: number }>({ top: 0, left: 16 });
  const cur = STEPS[step];

  const place = useCallback((scroll: boolean) => {
    const el = (document.querySelector(`[data-tour="${cur.t}"]`) ?? document.querySelector('[data-tour="cls"]')) as HTMLElement | null;
    if (!el) return;
    if (scroll && cur.t !== "send") {
      // 固定ヘッダーの下に、要素の頭が来るようにスクロールする
      const hdr = (document.querySelector("header")?.getBoundingClientRect().height ?? 0) + 12;
      const top = el.getBoundingClientRect().top + window.scrollY - hdr;
      window.scrollTo({ top: Math.max(0, top), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
    const r = el.getBoundingClientRect();
    const pad = 6;
    const h = Math.min(r.height + pad * 2, window.innerHeight * 0.5);
    const b = { top: r.top - pad, left: r.left - pad, width: r.width + pad * 2, height: h };
    setBox(b);
    const bw = Math.min(340, window.innerWidth - 32);
    const left = Math.max(16, Math.min(window.innerWidth - bw - 16, r.left));
    const below = b.top + b.height + 12;
    const est = 190;
    setBubble({ top: below + est < window.innerHeight ? below : Math.max(12, b.top - est - 12), left });
  }, [cur.t]);

  useLayoutEffect(() => {
    const f = requestAnimationFrame(() => place(true));
    const t = setTimeout(() => place(false), 400); // スクロールが終わってから合わせ直す
    return () => { cancelAnimationFrame(f); clearTimeout(t); };
  }, [place]);
  useEffect(() => {
    const h = () => place(false);
    window.addEventListener("resize", h);
    window.addEventListener("scroll", h, { passive: true });
    return () => { window.removeEventListener("resize", h); window.removeEventListener("scroll", h); };
  }, [place]);

  const last = step === STEPS.length - 1;
  return (
    <>
      <div className={s.tourBlock} onClick={(e) => e.stopPropagation()} />
      {box && <div className={s.spot} style={box} aria-hidden />}
      <div className={s.bubble} style={bubble} role="dialog" aria-modal="true" aria-labelledby="tourH">
        <h3 id="tourH">{cur.h}</h3>
        <p>{cur.b}</p>
        <div className={s.row} style={{ justifyContent: "space-between" }}>
          <div className={s.dots} aria-label={`${step + 1} / ${STEPS.length}`}>{STEPS.map((_, i) => <i key={i} className={i === step ? s.on : ""} />)}</div>
          <div className={s.row}>
            <button className={s.linkBtn} onClick={onClose}>閉じる</button>
            <button className={`${s.ghost} ${s.small}`} onClick={() => (last ? onDone() : onStep(step + 1))} autoFocus>{last ? "はじめる" : "次へ"}</button>
          </div>
        </div>
      </div>
    </>
  );
}
