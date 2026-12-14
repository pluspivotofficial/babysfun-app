"use client";
import { useState, useTransition } from "react";
import { sendHomeNote } from "./actions";

/** おうちでの様子を園に伝える */
export default function NoteForm({ childId, date, sentBody, placeholder = "例）夜はおかゆを完食。ミルク 200ml。" }: { childId: string; date: string; sentBody: string | null; placeholder?: string }) {
  const [text, setText] = useState("");
  const [sent, setSent] = useState<string | null>(sentBody);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const send = () => start(async () => {
    setError("");
    const r = await sendHomeNote(childId, date, text);
    if (r.ok) setSent(r.body); else setError(r.error);
  });
  return (
    <section className="card">
      <label htmlFor="homeNote" style={{ fontSize: 15, fontWeight: 700 }}>おうちでの様子を園に伝える</label>
      {sent ? (
        <>
          <p className="p" style={{ background: "var(--paper)", borderRadius: 12, padding: 12, whiteSpace: "pre-wrap" }}>{sent}</p>
          <div className="done" role="status">園に送りました（確認済み）</div>
        </>
      ) : (
        <>
          <textarea id="homeNote" rows={3} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} />
          {error && <div className="err" role="alert">{error}</div>}
          <button className="btn block" onClick={send} disabled={pending}>{pending ? "送っています…" : "確認して園に送る"}</button>
        </>
      )}
    </section>
  );
}
