import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getRole } from "@/lib/auth/roles";
import { IconPot } from "@/components/icons";
import LoginForm from "./LoginForm";

export const metadata = { title: "ログイン｜おうちごはん" };

type SP = Promise<{ next?: string; mode?: string; error?: string }>;

export default function LoginPage({ searchParams }: { searchParams: SP }) {
  return (
    <main className="center-page">
      <section className="card" style={{ gap: 16 }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, textAlign: "center" }}>
          <div style={{ width: 64, height: 64, borderRadius: 22, background: "var(--yellow)", display: "flex", alignItems: "center", justifyContent: "center" }}><IconPot /></div>
          <h1 style={{ margin: 0, fontSize: 22 }}>おうちごはん</h1>
          <p className="muted" style={{ margin: 0 }}>保育園の給食とおうちのごはんをつなぐアプリ</p>
        </div>
        <Suspense fallback={<p className="muted">読み込み中…</p>}>
          <Form searchParams={searchParams} />
        </Suspense>
        <p className="muted" style={{ margin: 0, fontSize: 11, lineHeight: 1.6, textAlign: "center" }}>
          アカウントを作ったあと、園から配られた招待コードを入れると、お子さまの情報が届きます。<br />
          保育士の方は <Link href="/staff/login">園の入力画面</Link> からログインしてください。
        </p>
      </section>
    </main>
  );
}

async function Form({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const role = await getRole();
  if (role) {
    // すでにログインしている
    if (role.kind === "parent") redirect(sp.next?.startsWith("/app") ? sp.next : "/app");
    if (role.kind === "none") redirect("/join");
    redirect("/");
  }
  const mode = sp.mode === "signup" ? "signup" : sp.mode === "link" ? "link" : "password";
  return <LoginForm next={sp.next} initialMode={mode} linkError={sp.error === "link"} />;
}
