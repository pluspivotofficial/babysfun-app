"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { adminLogin } from "@/lib/admin/actions/auth";

export function LoginForm() {
  const router = useRouter();
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      method="post"
      style={{ display: "flex", flexDirection: "column", gap: 12 }}
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setBusy(true); setErr("");
        const r = await adminLogin(String(fd.get("email") ?? ""), String(fd.get("password") ?? ""));
        setBusy(false);
        if (!r.ok) { setErr(r.error); return; }
        router.replace("/admin");
        router.refresh();
      }}
    >
      <label className="f">メールアドレス<input type="email" name="email" autoComplete="username" required /></label>
      <label className="f">パスワード<input type="password" name="password" autoComplete="current-password" required /></label>
      {err && <p className="msg-err" role="alert" style={{ margin: 0 }}>{err}</p>}
      <button className="btn pri" type="submit" disabled={busy}>{busy ? "確認しています…" : "ログイン"}</button>
    </form>
  );
}
