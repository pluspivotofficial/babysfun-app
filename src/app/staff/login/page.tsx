import type { Metadata } from "next";
import { Suspense } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { getRole } from "@/lib/auth/roles";
import LoginClient from "@/components/staff/LoginClient";

export const metadata: Metadata = { title: "保育園の管理画面｜baby's fun! おうちごはん" };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function StaffLogin({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<p style={{ padding: 24, fontSize: 13, color: "#555" }}>読み込み中…</p>}>
      <Main searchParams={searchParams} />
    </Suspense>
  );
}

async function Main({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  await io();
  const fac = typeof sp.fac === "string" ? sp.fac : "";
  const date = typeof sp.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : "";
  const r = await getRole();
  // ログイン済みの職員はそのまま入力画面へ（入力者の切り替えは ?fac= 付きで来る）
  if (r?.kind === "staff" && !fac) redirect(date ? `/staff?date=${date}` : "/staff");
  return <LoginClient initialFac={fac} date={date} showTestHint={process.env.NODE_ENV !== "production"} />;
}
