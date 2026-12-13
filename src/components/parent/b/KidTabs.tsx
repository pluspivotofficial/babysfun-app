import Link from "next/link";
import { ageLabel } from "@/lib/domain/age";
import type { Child } from "@/lib/domain/types";

/**
 * きょうだいの切り替え（recordable の子だけなど、表示する子を絞れる）。
 * ?kid= は家族の子の番号のまま（ほかの画面と同じ）。ほかのクエリ（date など）は残す。
 */
export function KidTabs({ kids, show, current, basePath, query }: {
  kids: Child[]; show: (k: Child) => boolean; current: number; basePath: string; query?: Record<string, string | undefined>;
}) {
  const shown = kids.map((k, i) => ({ k, i })).filter(({ k }) => show(k));
  if (shown.length < 2) return null;
  const href = (i: number) => {
    const q = new URLSearchParams();
    for (const [key, v] of Object.entries(query ?? {})) if (v) q.set(key, v);
    q.set("kid", String(i));
    return `${basePath}?${q.toString()}`;
  };
  return (
    <div className="kids" role="tablist" aria-label="お子さま" style={{ padding: 0 }}>
      {shown.map(({ k, i }) => (
        <Link key={k.id} className="kid" role="tab" aria-selected={i === current} href={href(i)} replace>
          <span className="av" aria-hidden>{k.name.replace(/^\S+\s+/, "")[0]}</span>
          <span><b>{k.call_name}</b><span className="s">{ageLabel(k)}</span></span>
        </Link>
      ))}
    </div>
  );
}
