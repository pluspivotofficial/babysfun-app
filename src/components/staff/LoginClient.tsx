"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { lookupFacility, loginWithPin, type FacilityLookup } from "@/app/staff/login/actions";
import s from "./staff.module.css";

type Fac = Extract<FacilityLookup, { ok: true }>;
const LAST_FAC = "bf_staff_fac"; // 前回入力した保育園ID（入力欄の初期値にだけ使う。ログイン状態はセッションで持つ）

export default function LoginClient({ initialFac, date, showTestHint }: { initialFac: string; date: string; showTestHint: boolean }) {
  const router = useRouter();
  const [code, setCode] = useState(initialFac);
  const [fac, setFac] = useState<Fac | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [locked, setLocked] = useState<Record<string, boolean>>({});
  const pinRef = useRef<HTMLInputElement>(null);

  async function doLookup(c: string) {
    setBusy(true);
    setErr("");
    const r = await lookupFacility(c);
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    try { localStorage.setItem(LAST_FAC, r.facility.code); } catch { /* 無視 */ }
    setFac(r);
    setSel(null);
    setPin("");
    setLocked(Object.fromEntries(r.staff.map((x) => [x.id, x.locked])));
  }

  // 初期値：?fac=（入力者の切り替え）→ URL の #BF-0001 → 前回入力値
  useEffect(() => {
    if (initialFac) { void doLookup(initialFac); return; } // eslint-disable-line react-hooks/set-state-in-effect
    const h = decodeURIComponent(location.hash.replace(/^#/, "")).trim();
    let v = h;
    if (!v) { try { v = localStorage.getItem(LAST_FAC) ?? ""; } catch { v = ""; } }
    if (v) setCode(v);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function start() {
    if (!sel || busy) return;
    if (locked[sel]) return;
    setBusy(true);
    setErr("");
    const r = await loginWithPin(sel, pin);
    if (!r.ok) {
      setBusy(false);
      setErr(r.error);
      setPin("");
      if (r.locked) setLocked((l) => ({ ...l, [sel]: true }));
      else setTimeout(() => pinRef.current?.focus(), 0);
      return;
    }
    router.replace(date ? `/staff?date=${encodeURIComponent(date)}` : "/staff");
    router.refresh();
  }

  if (!fac) {
    return (
      <main className={s.page}>
        <div className={s.wrapLogin}>
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element -- 小さなSVGのロゴ */}
            <img src="/brand/logo.svg" alt="baby's fun!" width={150} height={35} style={{ display: "block", marginBottom: 10 }} />
            <p className={s.eyebrow}>おうちごはん</p>
            <h1 className={s.h1}>保育園の管理画面</h1>
          </div>
          <form method="post" className={s.card} onSubmit={(e) => { e.preventDefault(); void doLookup(code); }}>
            <label htmlFor="facId" className={s.label}>保育園ID（献立Laboの園IDでも入れます）</label>
            <input id="facId" className={s.bigInput} value={code} onChange={(e) => setCode(e.target.value)} placeholder="例：BF-0001"
              autoCapitalize="characters" autoComplete="off" spellCheck={false} inputMode="text" />
            {err && <p className={s.err} role="alert">{err}</p>}
            <button className={s.primary} disabled={busy}>{busy ? "確認しています…" : "ログイン"}</button>
            <p className={s.note}>保育園IDは、Sketchbook（baby&apos;s fun!）からお知らせしています。</p>
          </form>
        </div>
      </main>
    );
  }

  const person = fac.staff.find((x) => x.id === sel);
  const isLocked = !!(sel && locked[sel]);
  return (
    <main className={s.page}>
      <div className={s.wrapLogin}>
        <div>
          <p className={s.eyebrow}>{fac.facility.name}（{fac.facility.code}）</p>
          <h1 className={s.h1}>だれが入力しますか？</h1>
        </div>
        <div className={s.card}>
          {fac.staff.length === 0 ? (
            <p className={s.warn}>保育士さんのアカウントがまだありません。Sketchbookに園長のアカウントの発行を依頼してください。</p>
          ) : (
            <div className={s.staffGrid} role="group" aria-label="入力する人">
              {fac.staff.map((x) => (
                <button key={x.id} type="button" className={s.staffBtn} aria-pressed={sel === x.id}
                  onClick={() => { setSel(x.id); setErr(""); setPin(""); setTimeout(() => pinRef.current?.focus(), 0); }}>
                  {x.name}{x.role === "admin" && <small>園長</small>}
                </button>
              ))}
            </div>
          )}
          {person && (
            <form method="post" onSubmit={(e) => { e.preventDefault(); void start(); }} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <label htmlFor="pin" className={s.label}>{person.name}さんのPIN（4桁）</label>
              <input id="pin" ref={pinRef} className={s.pinInput} type="password" inputMode="numeric" maxLength={4} autoComplete="off"
                value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} disabled={isLocked} aria-describedby="pinMsg" />
              <div id="pinMsg" aria-live="polite">
                {isLocked
                  ? <p className={s.err} role="alert">5回まちがえたため、しばらく入力できません（15分間）。園長にPINを確認してください</p>
                  : err && <p className={s.err} role="alert">{err}</p>}
              </div>
              <button className={s.primary} disabled={busy || isLocked || pin.length !== 4}>{busy ? "確認しています…" : "はじめる"}</button>
            </form>
          )}
          <p className={s.note}>
            PINを忘れたときは園長に再発行してもらってください。
            {showTestHint && fac.facility.code === "BF-0001" && <><br />テスト用：さとう（園長）1234／たなか 2222／すずき 3333</>}
          </p>
        </div>
        <button type="button" className={s.ghost} onClick={() => { setFac(null); setErr(""); setSel(null); router.replace("/staff/login"); }}>
          保育園IDを入れなおす
        </button>
      </div>
    </main>
  );
}
