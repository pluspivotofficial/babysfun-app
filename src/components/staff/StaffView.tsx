"use client";
import { useState } from "react";
import { addStaff, resetPin, setStaffActive } from "@/app/staff/actions";
import type { StaffMe, StaffMember } from "@/lib/staff/types";
import s from "./staff.module.css";

/** 職員（D3・園長のみ） */
export default function StaffView({ me, initial, toast }: { me: StaffMe; initial: StaffMember[]; toast: (m: string) => void }) {
  const [list, setList] = useState(initial);
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const [pinShow, setPinShow] = useState<{ name: string; pin: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const add = async () => {
    if (busy) return;
    setErr("");
    setPinShow(null);
    if (!name.trim()) { setErr("名前を入れてください"); return; }
    setBusy(true);
    const r = await addStaff(name);
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    setList((l) => [...l, { id: r.id!, name: name.trim(), role: "staff", active: true }]);
    setPinShow({ name: name.trim(), pin: r.pin! });
    setName("");
  };
  const reset = async (m: StaffMember) => {
    setPinShow(null);
    const r = await resetPin(m.id);
    if (!r.ok) { toast(r.error); return; }
    setPinShow({ name: m.name, pin: r.pin! });
  };
  const toggle = async (m: StaffMember) => {
    setPinShow(null);
    const r = await setStaffActive(m.id, !m.active);
    if (!r.ok) { toast(r.error); return; }
    setList((l) => l.map((x) => (x.id === m.id ? { ...x, active: !m.active } : x)));
  };

  return (
    <div className={s.stack}>
      <section className={s.card}>
        <h2 className={s.h2}>保育士さんを追加</h2>
        <form method="post" className={s.row} onSubmit={(e) => { e.preventDefault(); void add(); }}>
          <input className={s.textIn} value={name} onChange={(e) => setName(e.target.value)} placeholder="名前（例：やまだ）" aria-label="追加する保育士さんの名前" maxLength={20} />
          <button className={`${s.ghost}`} disabled={busy}>追加してPINを発行</button>
        </form>
        {err && <p className={s.err} role="alert">{err}</p>}
      </section>
      {pinShow && (
        <div className={s.pinShow} role="status">
          <b>{pinShow.name}さんのPIN：<strong>{pinShow.pin}</strong></b>
          <span className={s.note} style={{ color: "#222" }}>この画面を離れると二度と表示しません。本人に直接伝えてください。</span>
        </div>
      )}
      <section className={s.card}>
        {list.map((m) => (
          <div key={m.id} className={`${s.staffRow} ${m.active ? "" : s.inactive}`}>
            <b>{m.name}<small>{[m.role === "admin" ? "園長" : "", m.active ? "" : "停止中", m.id === me.id ? "（あなた）" : ""].filter(Boolean).join("・")}</small></b>
            {m.active ? (
              <>
                <button className={`${s.ghost} ${s.small}`} onClick={() => void reset(m)}>PIN再発行</button>
                {m.id !== me.id && <button className={`${s.ghost} ${s.small}`} onClick={() => void toggle(m)}>停止</button>}
              </>
            ) : (
              <button className={`${s.ghost} ${s.small}`} onClick={() => void toggle(m)}>再開</button>
            )}
          </div>
        ))}
      </section>
      <p className={s.note}>食べた量の入力・配信は、だれがいつ行ったかを記録しています。退職した方は「停止」にしてください。</p>
    </div>
  );
}
