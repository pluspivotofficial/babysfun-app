"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { adminLogout } from "@/lib/admin/actions/auth";

const NAV = [
  { href: "/admin", label: "ダッシュボード" },
  { href: "/admin/facilities", label: "保育園管理" },
  { href: "/admin/kids", label: "園児管理" },
  { href: "/admin/menu", label: "献立" },
  { href: "/admin/import", label: "データ取り込み" },
  { href: "/admin/measure", label: "計測" },
];

export function Sidebar() {
  const path = usePathname();
  const router = useRouter();
  return (
    <aside className="side">
      <div className="logo">
        {/* eslint-disable-next-line @next/next/no-img-element -- 小さなSVGのロゴ */}
        <img src="/brand/logo.svg" alt="baby's fun!" width={150} height={35} />
        <small>Sketchbook 管理画面</small><b>おうちごはん</b>
      </div>
      <nav aria-label="管理メニュー">
        {NAV.map((n) => {
          const cur = n.href === "/admin" ? path === "/admin" : path.startsWith(n.href);
          return <Link key={n.href} href={n.href} aria-current={cur ? "page" : undefined}>{n.label}</Link>;
        })}
      </nav>
      <div className="links">
        <span>ほかの画面</span>
        <a href="/app" target="_blank" rel="noreferrer">保護者アプリ</a>
        <a href="/staff/login" target="_blank" rel="noreferrer">保育園の管理画面</a>
      </div>
      <div className="foot">
        フェーズ0（先行導入）の運用画面です。数字はすべてデータベースの記録から計算しています。
        <br />
        <button type="button" onClick={async () => { await adminLogout(); router.replace("/admin/login"); }}>ログアウト</button>
      </div>
    </aside>
  );
}
