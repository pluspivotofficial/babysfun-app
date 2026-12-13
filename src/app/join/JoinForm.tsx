"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { joinWithCode, type JoinResult } from "./actions";
import { setConsent } from "@/app/app/settings/actions";

const ALLOWED = /[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]/;
const format = (v: string) => {
  const s = v.toUpperCase().split("").filter((c) => ALLOWED.test(c)).join("").slice(0, 8);
  return s.length > 4 ? `${s.slice(0, 4)}-${s.slice(4)}` : s;
};

export default function JoinForm() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [joined, setJoined] = useState<Extract<JoinResult, { ok: true }> | null>(null);
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    start(async () => {
      const r = await joinWithCode(code);
      if (r.ok) setJoined(r); else setError(r.error);
    });
  };
  const finish = () => start(async () => {
    const r = await setConsent(agree);
    if (!r.ok) return setError("保存できませんでした。もう一度お試しください");
    router.replace("/app");
    router.refresh();
  });

  if (joined) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div className="done" role="status">{joined.lastName}さんちにつながりました</div>
        <p className="p">{joined.school}から、{joined.kids.join("・")}の給食の記録や献立が届きます。</p>
        <section style={{ background: "var(--cream)", borderRadius: 14, padding: 14, display: "flex", flexDirection: "column", gap: 8 }}>
          <b style={{ fontSize: 15 }}>データの活用（任意）</b>
          <label className="check" style={{ border: "none", alignItems: "flex-start" }}>
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ marginTop: 3 }} />
            <span style={{ fontSize: 13, lineHeight: 1.7 }}>個人が特定されない統計データ（年齢・地域ごとの食べた量や食材の傾向など）を、商品開発・研究のために提供することに同意します（任意）</span>
          </label>
          <span className="muted" style={{ fontSize: 11, lineHeight: 1.6 }}>お名前・園名・写真は提供しません。同意しなくても、すべての機能を使えます。設定からいつでも変えられます。</span>
        </section>
        {error && <div className="err" role="alert">{error}</div>}
        <button className="btn block" onClick={finish} disabled={pending}>{pending ? "お待ちください…" : "はじめる"}</button>
      </div>
    );
  }
  return (
    <form method="post" onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 12 }} noValidate>
      <label className="field">招待コード
        <input className="text" value={code} onChange={(e) => setCode(format(e.target.value))} placeholder="XXXX-XXXX" autoComplete="off" autoCapitalize="characters"
          spellCheck={false} inputMode="text" maxLength={9} aria-describedby="code-help" style={{ fontSize: 22, letterSpacing: ".12em", textAlign: "center", fontWeight: 700 }} />
      </label>
      <span id="code-help" className="muted" style={{ lineHeight: 1.6 }}>園から配られた紙に書かれている8文字のコードです。きょうだいは1つのコードでまとめてつながります。祖父母など2人目以降の方も同じコードを使えます。</span>
      {error && <div className="err" role="alert">{error}</div>}
      <button className="btn block" type="submit" disabled={pending || code.length < 9}>{pending ? "確かめています…" : "つなげる"}</button>
    </form>
  );
}
