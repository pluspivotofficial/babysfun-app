import { Suspense } from "react";
import { io } from "next/cache";
import { loadFamily } from "@/lib/parent/load";
import AppOpen from "@/components/parent/home/AppOpen";

// 保護者アプリの枠（最大幅430px）。「文字を大きく」は設定の prefs.big（.app.big で全体を拡大）
// cacheComponents のため、ログイン情報を読む部分は Suspense の中に置く
export default function ParentLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="app"><p className="muted" style={{ padding: 24 }}>読み込み中…</p></div>}>
      <Frame>{children}</Frame>
    </Suspense>
  );
}

async function Frame({ children }: { children: React.ReactNode }) {
  await io(); // ここから下はリクエストごとに動く（Supabase が時刻を読むため）
  const ctx = await loadFamily();
  return (
    <div className={`app${ctx.prefs.big ? " big" : ""}`}>
      <AppOpen familyId={ctx.family.id} facilityId={ctx.family.facility_id} />
      {children}
    </div>
  );
}
