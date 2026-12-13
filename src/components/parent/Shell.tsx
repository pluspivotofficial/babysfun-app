import Link from "next/link";
import type { ReactNode } from "react";
import { IconBack, IconCal, IconCart, IconHome, IconPot } from "@/components/icons";

export type Tab = "home" | "from" | "plan" | "shop" | null;

/** 下のタブバー（ホーム／園から／作り置き／買い物） */
export function TabBar({ active, kid }: { active: Tab; kid?: number }) {
  const q = kid ? `?kid=${kid}` : "";
  const t = (id: Exclude<Tab, null>, href: string, label: string, icon: ReactNode) => (
    <Link href={href + q} aria-current={active === id ? "page" : undefined}>{icon}{label}</Link>
  );
  return (
    <nav className="tabbar" aria-label="メインメニュー">
      {t("home", "/app", "ホーム", <IconHome />)}
      {t("from", "/app/from", "園から", <IconCal />)}
      {t("plan", "/app/plan", "作り置き", <IconPot />)}
      {t("shop", "/app/shop", "買い物", <IconCart />)}
    </nav>
  );
}

/** 戻るボタン付きのヘッダー */
export function SubHeader({ title, back = "/app" }: { title: string; back?: string }) {
  return (
    <header className="subhdr">
      <Link className="iconbtn back" href={back} aria-label="戻る"><IconBack /></Link>
      <h1>{title}</h1>
    </header>
  );
}

/** きょうだいの切り替え（2人以上のときだけ）。family=true で「家族全員」 */
export function KidSwitcher({ kids, current, basePath, family }: {
  kids: { name: string; call: string; age: string; suffix?: string }[]; current: number; basePath: string; family?: boolean;
}) {
  if (kids.length < 2) return null;
  return (
    <div className="kids" role="tablist" aria-label="お子さま">
      {family && (
        <Link className="kid" role="tab" aria-selected={current === -1} href={`${basePath}?kid=-1`}>
          <span className="av" aria-hidden>家</span><span><b>家族全員</b><span className="s">{kids.length}人</span></span>
        </Link>
      )}
      {kids.map((k, i) => (
        <Link key={i} className="kid" role="tab" aria-selected={i === current} href={`${basePath}?kid=${i}`}>
          <span className="av" aria-hidden>{k.name[0]}</span>
          <span><b>{k.call}{k.suffix ?? ""}</b><span className="s">{k.age}</span></span>
        </Link>
      ))}
    </div>
  );
}
