import Link from "next/link";
import type { ReactNode } from "react";
import { IconBack, IconCal, IconCart, IconHome, IconPot } from "@/components/icons";

export type Tab = "home" | "from" | "plan" | "shop" | null;

/** 下のタブバー（ホーム／園から／作り置き／買い物）。extra は追加のクエリ（例 "date=2026-12-15"） */
export function TabBar({ active, kid, extra }: { active: Tab; kid?: number; extra?: string }) {
  const parts = [kid ? `kid=${kid}` : "", extra ?? ""].filter(Boolean);
  const q = parts.length ? `?${parts.join("&")}` : "";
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

/** ロゴのヘッダー（案G）。title は画面の見出し（小さく表示）、sub はその前に付ける園名など、right は右上のボタン */
export function BrandHeader({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <header className="bhdr" style={{ flexDirection: "column", alignItems: "stretch", gap: 4 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- 小さなSVGのロゴ */}
        <img className="logo" src="/brand/logo.svg" alt="baby's fun" width={148} height={26} />
        {right}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", fontSize: 11, color: "var(--sub)" }}>
        {sub && <span>{sub}・</span>}
        <h1 style={{ margin: 0, fontSize: 11, fontWeight: 700, color: "var(--sub2)", letterSpacing: ".04em" }}>{title}</h1>
      </div>
    </header>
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
export function KidSwitcher({ kids, current, basePath, family, extra }: {
  kids: { name: string; call: string; age: string; suffix?: string }[]; current: number; basePath: string; family?: boolean; extra?: string;
}) {
  if (kids.length < 2) return null;
  const x = extra ? `&${extra}` : "";
  return (
    <div className="kids" role="tablist" aria-label="お子さま">
      {family && (
        <Link className="kid" role="tab" aria-selected={current === -1} href={`${basePath}?kid=-1${x}`}>
          <span className="av" aria-hidden>家</span><span><b>家族全員</b><span className="s">{kids.length}人</span></span>
        </Link>
      )}
      {kids.map((k, i) => (
        <Link key={i} className="kid" role="tab" aria-selected={i === current} href={`${basePath}?kid=${i}${x}`}>
          <span className="av" aria-hidden>{k.name[0]}</span>
          <span><b>{k.call}{k.suffix ?? ""}</b><span className="s">{k.age}</span></span>
        </Link>
      ))}
    </div>
  );
}

/** 右上の子どもの切り替え（2人以上のときだけ）。押すと一覧が開く。family=true で「家族全員」 */
export function KidMenu({ kids, current, basePath, family, extra }: {
  kids: { name: string; call: string; age: string; suffix?: string }[]; current: number; basePath: string; family?: boolean; extra?: string;
}) {
  if (kids.length < 2) return null;
  const x = extra ? `&${extra}` : "";
  const cur = current === -1 ? { av: "家", label: "家族全員" } : { av: kids[current]?.name[0] ?? "", label: (kids[current]?.call ?? "") + (kids[current]?.suffix ?? "") };
  return (
    <details className="kidmenu">
      <summary aria-label={`お子さまの切り替え（いま：${cur.label}）`}><span className="av" aria-hidden="true">{cur.av}</span>{cur.label}</summary>
      <div className="menu" role="list">
        {family && (
          <Link role="listitem" href={`${basePath}?kid=-1${x}`} aria-current={current === -1 ? "true" : undefined}>
            <span className="av" aria-hidden="true">家</span><b>家族全員</b><span className="s">{kids.length}人</span>
          </Link>
        )}
        {kids.map((k, i) => (
          <Link key={i} role="listitem" href={`${basePath}?kid=${i}${x}`} aria-current={i === current ? "true" : undefined}>
            <span className="av" aria-hidden="true">{k.name[0]}</span><span>{k.call}{k.suffix ?? ""}</span><span className="s">{k.age}</span>
          </Link>
        ))}
      </div>
    </details>
  );
}
