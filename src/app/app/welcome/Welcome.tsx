"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import CONTENT from "@/lib/content";
import { IconPot } from "@/components/icons";
import { savePrefs } from "../settings/actions";

const ICONS: Record<string, React.ReactNode> = {
  a: <><rect x="4" y="3" width="16" height="9" rx="2" /><path d="M4 16h16M4 20h10" /></>,
  b: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  c: <><rect x="3" y="3" width="8" height="8" rx="2" /><rect x="13" y="3" width="8" height="8" rx="2" /><rect x="3" y="13" width="8" height="8" rx="2" /><rect x="13" y="13" width="8" height="8" rx="2" /></>,
};

export default function Welcome({ school, last, calls, babies, big: big0 }: { school: string; last: string; calls: string[]; babies: string[]; big: boolean }) {
  const router = useRouter();
  const opts = CONTENT.HOME_OPTS as { id: string; title: string; sub: string }[];
  const [pick, setPick] = useState<string | null>(null);
  const [big, setBig] = useState(big0);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const begin = (later: boolean) => start(async () => {
    const r = await savePrefs({ homeStyle: later ? "ab" : pick || "ab", homeChoice: later ? "later" : pick || "recommended", big });
    if (!r.ok) return setError("保存できませんでした。もう一度お試しください");
    router.replace("/app");
    router.refresh();
  });

  return (
    <main className="content" style={{ paddingTop: 28, gap: 18, zoom: big === big0 ? undefined : big ? 1.15 : 1 / 1.15 }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, textAlign: "center" }}>
        <div style={{ width: 64, height: 64, borderRadius: 22, background: "var(--yellow)", display: "flex", alignItems: "center", justifyContent: "center" }}><IconPot /></div>
        <small className="muted">{school}</small>
        <h1 style={{ margin: 0, fontSize: 22 }}>{last}さんち、ようこそ</h1>
        <p className="p" style={{ fontSize: 14, color: "var(--sub2)" }}>{calls.join("・")}の園での情報が届いています。<br />どんなふうに使いたいですか？</p>
        {babies.length > 0 && <span className="chip c" style={{ fontSize: 12 }}>{babies.join("・")}の「食材チェック」（0歳クラス）は、どのホームでも表示されます</span>}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }} role="radiogroup" aria-label="ホームの使い方">
        {opts.map((o) => {
          const on = pick === o.id;
          return (
            <button key={o.id} type="button" className="card" role="radio" aria-checked={on} onClick={() => setPick(o.id)}
              style={{ flexDirection: "row", alignItems: "center", gap: 14, textAlign: "left", cursor: "pointer", border: `2px solid ${on ? "#222" : "#EEE"}`, boxShadow: "none" }}>
              <span style={{ width: 52, height: 52, flexShrink: 0, borderRadius: 14, background: on ? "var(--yellow)" : "var(--cream)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">{ICONS[o.id]}</svg>
              </span>
              <span style={{ display: "flex", flexDirection: "column", gap: 2 }}><b style={{ fontSize: 15 }}>{o.title}</b><span className="muted">{o.sub}</span></span>
            </button>
          );
        })}
      </div>
      <label className="check" style={{ border: "none", minHeight: "auto", gap: 10 }}>
        <input type="checkbox" checked={big} onChange={(e) => setBig(e.target.checked)} /><span style={{ fontSize: 14 }}>おじいちゃん・おばあちゃんも見る（文字を大きくする）</span>
      </label>
      {error && <div className="err" role="alert">{error}</div>}
      <button className="btn block" disabled={pending} onClick={() => begin(false)}>{pick ? "このホームではじめる" : "おすすめのホームではじめる"}</button>
      <button className="btn block ghost" disabled={pending} onClick={() => begin(true)}>あとで決める</button>
      <p className="muted" style={{ margin: 0, textAlign: "center", fontSize: 11 }}>ホームの形は、右上の設定からいつでも変えられます。</p>
    </main>
  );
}
