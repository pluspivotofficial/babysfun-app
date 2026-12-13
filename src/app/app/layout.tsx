import { loadFamily } from "@/lib/parent/load";

// 保護者アプリの枠（最大幅430px）。「文字を大きく」は設定の prefs.big
export default async function ParentLayout({ children }: { children: React.ReactNode }) {
  const ctx = await loadFamily();
  return <div className={`app${ctx.prefs.big ? " big" : ""}`}>{children}</div>;
}
