import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { io } from "next/cache";
import { getRole } from "@/lib/auth/roles";
import { IconPot } from "@/components/icons";
import JoinForm from "./JoinForm";
import SignOutButton from "./SignOutButton";

export const metadata = { title: "招待コード｜おうちごはん" };

export default function JoinPage() {
  return (
    <main className="center-page">
      <section className="card" style={{ gap: 16 }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, textAlign: "center" }}>
          <div style={{ width: 64, height: 64, borderRadius: 22, background: "var(--yellow)", display: "flex", alignItems: "center", justifyContent: "center" }}><IconPot /></div>
          <h1 style={{ margin: 0, fontSize: 22 }}>招待コードを入れる</h1>
          <p className="muted" style={{ margin: 0 }}>お子さまの園とつなげます</p>
        </div>
        <Suspense fallback={<p className="muted">読み込み中…</p>}>
          <Gate />
        </Suspense>
      </section>
    </main>
  );
}

async function Gate() {
  await io();
  const role = await getRole();
  if (!role) redirect("/login?next=/join");
  if (role.kind === "staff" || role.kind === "admin") redirect("/login?next=/join");
  return (
    <>
      {role.kind === "parent" ? <AlreadyJoined /> : <JoinForm />}
      <SignOutButton />
    </>
  );
}

function AlreadyJoined() {
  // すでにつながっている人が別の家族のコードを入れるとき（祖父母が2家族を見るなど）も、このまま入力できる
  return (
    <>
      <div className="done">すでに家族とつながっています</div>
      <Link className="btn block" href="/app">アプリをひらく</Link>
      <details>
        <summary className="muted" style={{ cursor: "pointer", minHeight: 44, display: "flex", alignItems: "center" }}>ほかの家族の招待コードを入れる</summary>
        <JoinForm />
      </details>
    </>
  );
}
