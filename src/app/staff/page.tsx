import type { Metadata } from "next";
import { Suspense } from "react";
import { io } from "next/cache";
import { pickDate } from "@/lib/dates";
import { loadStaff } from "@/lib/staff/load";
import StaffApp from "@/components/staff/StaffApp";

export const metadata: Metadata = { title: "保育園の管理画面｜baby's fun! おうちごはん" };

type SP = Promise<Record<string, string | string[] | undefined>>;

// cacheComponents のため、ログイン情報・日付を読む部分は Suspense の中に置く
export default function StaffPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<p style={{ padding: 24, fontSize: 13, color: "#555" }}>読み込み中…</p>}>
      <Main searchParams={searchParams} />
    </Suspense>
  );
}

async function Main({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  await io();
  const ctx = await loadStaff(pickDate(sp.date));
  // 日付・職員が変わったら状態を作り直す
  return <StaffApp key={`${ctx.facility.id}|${ctx.date}|${ctx.me.id}`} ctx={ctx} />;
}
