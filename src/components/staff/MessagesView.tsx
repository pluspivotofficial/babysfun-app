"use client";
import { timeOf, md } from "@/lib/dates";
import type { StaffMessage } from "@/lib/staff/types";
import s from "./staff.module.css";

const KIND: Record<string, { label: string; bg: string }> = {
  food: { label: "食材チェック", bg: "#E3F7FE" },
  note: { label: "おうちの様子", bg: "#FFF5D4" },
  question: { label: "栄養士への質問", bg: "#EAF6E0" },
};

/** 保護者から（D2） */
export default function MessagesView({ messages, onRead }: { messages: StaffMessage[]; onRead: (m: StaffMessage) => void }) {
  if (!messages.length) {
    return (
      <div className={s.stack}>
        <p className={s.hintBox}>保護者からの連絡はまだありません。保護者アプリで「食材チェック」「おうちでの様子」「栄養士に質問」を送ると、ここに届きます。</p>
      </div>
    );
  }
  return (
    <div className={s.stack}>
      {messages.map((m) => {
        const k = KIND[m.kind] ?? { label: m.kind, bg: "#F2F3F5" };
        const d = new Date(m.created_at);
        const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(d);
        return (
          <article key={m.id} className={`${s.msg} ${m.read_at ? "" : s.msgUnread}`} aria-label={`${m.childName}さんの連絡${m.read_at ? "" : "（未読）"}`}>
            <div className={s.msgHead}>
              <span className={s.pill} style={{ background: k.bg, color: "#222" }}>{k.label}</span>
              <b>{m.childName}</b>
              {m.className && <span className={s.chipG}>{m.className}</span>}
              <span className={s.msgTime}>{md(day)} {timeOf(m.created_at)}</span>
            </div>
            <p className={s.msgBody}>{m.body}</p>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              {m.read_at ? <span className={s.readTxt}>既読</span> : <button className={`${s.ghost} ${s.small}`} onClick={() => onRead(m)}>確認しました</button>}
            </div>
          </article>
        );
      })}
    </div>
  );
}
