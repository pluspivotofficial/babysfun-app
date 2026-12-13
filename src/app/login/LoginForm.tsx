"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { sendMagicLink, signInWithPassword, signUp, verifyEmailCode } from "./actions";

type Mode = "password" | "link" | "signup";

export default function LoginForm({ next, initialMode, linkError }: { next?: string; initialMode: Mode; linkError?: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState(linkError ? "リンクの有効期限が切れているか、すでに使われています。もう一度メールを送ってください" : "");
  const [pending, start] = useTransition();

  const go = (to?: string) => { router.replace(to || "/"); router.refresh(); };
  const switchMode = (m: Mode) => { setMode(m); setError(""); setSent(false); setConfirm(false); };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    start(async () => {
      if (mode === "password") {
        const r = await signInWithPassword(email, password, next);
        return r.ok ? go(r.next) : setError(r.error);
      }
      if (mode === "signup") {
        const r = await signUp(email, password);
        if (!r.ok) return setError(r.error);
        return r.confirm ? setConfirm(true) : go(r.next);
      }
      if (!sent) {
        const r = await sendMagicLink(email, next);
        return r.ok ? setSent(true) : setError(r.error);
      }
      const r = await verifyEmailCode(email, code, next);
      return r.ok ? go(r.next) : setError(r.error);
    });
  };

  return (
    <>
      {mode !== "signup" && (
        <div className="tabs" role="tablist" aria-label="ログインの方法" style={{ gridTemplateColumns: "repeat(2,minmax(0,1fr))" }}>
          <button type="button" className="tab" role="tab" aria-selected={mode === "password"} onClick={() => switchMode("password")}>パスワード</button>
          <button type="button" className="tab" role="tab" aria-selected={mode === "link"} onClick={() => switchMode("link")}>メールでログイン</button>
        </div>
      )}
      {confirm ? (
        <div className="done" role="status">確認のメールを送りました。メールのリンクを開くと、招待コードの入力に進みます。</div>
      ) : (
        <form method="post" onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 12 }} noValidate>
          {mode === "signup" && <h2>アカウントを作る</h2>}
          <label className="field">メールアドレス
            <input className="text" type="email" inputMode="email" autoComplete="email" required value={email} disabled={sent}
              onChange={(e) => setEmail(e.target.value)} placeholder="example@mail.com" />
          </label>
          {mode !== "link" && (
            <label className="field">パスワード{mode === "signup" && <span className="muted" style={{ fontWeight: 400 }}>8文字以上</span>}
              <input className="text" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} required minLength={mode === "signup" ? 8 : undefined}
                value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
          )}
          {mode === "link" && !sent && <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>入力したメールアドレスに、ログイン用のリンクを送ります。パスワードはいりません。はじめての方は、そのままアカウントが作られます。</p>}
          {mode === "link" && sent && (
            <>
              <div className="done" role="status">メールを送りました。メールのリンクを開くとログインできます。</div>
              <label className="field">または、メールに書かれたコード
                <input className="text" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" />
              </label>
            </>
          )}
          {error && <div className="err" role="alert">{error}</div>}
          <button className="btn block" type="submit" disabled={pending}>
            {pending ? "お待ちください…" : mode === "password" ? "ログイン" : mode === "signup" ? "アカウントを作る" : sent ? "コードでログイン" : "ログイン用のメールを送る"}
          </button>
          {mode === "link" && sent && <button type="button" className="btn sm ghost" onClick={() => { setSent(false); setCode(""); }}>メールアドレスを変える・送り直す</button>}
        </form>
      )}
      {mode === "signup"
        ? <button type="button" className="btn sm ghost block" onClick={() => switchMode("password")}>アカウントをお持ちの方（ログイン）</button>
        : <button type="button" className="btn sm ghost block" onClick={() => switchMode("signup")}>はじめての方（アカウントを作る）</button>}
    </>
  );
}
