"use client";
import { useEffect, useState } from "react";
import type { Child } from "@/lib/domain/types";
import type { Rec } from "@/lib/staff/types";
import { firstName } from "./KidCard";
import s from "./staff.module.css";

/** 配信確認シート（M1） */
export default function SendSheet({ clsName, ready, todo, recs, onClose, onSend }: {
  clsName: string; ready: Child[]; todo: Child[]; recs: Record<string, Rec>; onClose: () => void; onSend: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  let leftCount = 0;
  for (const c of ready) {
    const m = recs[c.id]?.meals;
    for (const meal of ["lunch", "snack"] as const) for (const e of Object.values(m?.[meal] ?? {})) if (e?.left?.length) leftCount++;
  }
  return (
    <div className={s.sheetBg} onClick={onClose}>
      <div className={s.sheet} role="dialog" aria-modal="true" aria-labelledby="sendTitle" onClick={(e) => e.stopPropagation()}>
        <h2 id="sendTitle" className={s.h2}>{clsName} {ready.length}人分を保護者に配信します</h2>
        <p className={s.greenBox}>
          保護者アプリの「今日の園ごはん」に、食べた量・{leftCount > 0 ? `残した食材（${leftCount}件）・` : ""}ひとことが表示されます。
        </p>
        {todo.length > 0 && (
          <p className={s.warn}>未入力の {todo.map((c) => firstName(c.name)).join("・")} は配信されません。あとで入力して、もう一度配信できます。</p>
        )}
        <button className={s.primary} disabled={busy} onClick={async () => { setBusy(true); await onSend(); }}>{busy ? "配信しています…" : "配信する"}</button>
        <button className={s.ghost} onClick={onClose}>戻る</button>
      </div>
    </div>
  );
}
