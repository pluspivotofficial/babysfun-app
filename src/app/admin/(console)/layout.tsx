import { Suspense } from "react";
import { Sidebar } from "@/components/admin/Sidebar";

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="shell">
      <Sidebar />
      <main>
        <Suspense fallback={<p className="sub">読み込み中…</p>}>{children}</Suspense>
      </main>
    </div>
  );
}
