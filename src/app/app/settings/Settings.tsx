"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import CONTENT from "@/lib/content";
import { logout, savePrefs, setConsent } from "./actions";

/** 設定：ホームの形・文字を大きく・データ活用の同意・招待コード・ログアウト */
export default function Settings({ homeStyle, big: big0, consent: consent0, inviteCode, last, email, homeHref }: {
  homeStyle: string | null; big: boolean; consent: boolean; inviteCode: string; last: string; email: string; homeHref: string;
}) {
  const router = useRouter();
  const opts = [{ id: "ab", title: "おすすめ", sub: "今日の様子＋時間帯で変わる1枠" }, ...(CONTENT.HOME_OPTS as { id: string; title: string; sub: string }[])];
  const [cur, setCur] = useState(homeStyle === "d" ? "ab" : homeStyle);
  const [big, setBig] = useState(big0);
  const [consent, setCons] = useState(consent0);
  const [toast, setToast] = useState("");
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = (m: string) => { setToast(m); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => setToast(""), 1800); };
  const fail = () => show("保存できませんでした。もう一度お試しください");

  const setHome = (id: string) => { const prev = cur; setCur(id); start(async () => { const r = await savePrefs({ homeStyle: id }); if (r.ok) { show("ホームを変更しました"); router.refresh(); } else { setCur(prev); fail(); } }); };
  const setBigText = (v: boolean) => { setBig(v); start(async () => { const r = await savePrefs({ big: v }); if (r.ok) router.refresh(); else { setBig(!v); fail(); } }); };
  const setAgree = (v: boolean) => { setCons(v); start(async () => { const r = await setConsent(v); if (r.ok) show(v ? "データ活用に同意しました" : "同意を取り消しました"); else { setCons(!v); fail(); } }); };
  const rewelcome = () => start(async () => { const r = await savePrefs({ homeStyle: null }); if (r.ok) { router.push(homeHref); router.refresh(); } else fail(); });
  const signOut = () => start(async () => { await logout(); router.replace("/login"); router.refresh(); });

  return (
    <main className="content">
      <section className="card">
        <h2>ホームの形</h2>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {opts.map((o) => (
            <button key={o.id} aria-pressed={cur === o.id} onClick={() => setHome(o.id)} disabled={pending && cur !== o.id}
              style={{ minHeight: 52, borderRadius: 12, border: `2px solid ${cur === o.id ? "#222" : "#EEE"}`, background: cur === o.id ? "var(--cream)" : "#fff", textAlign: "left", padding: "8px 12px", cursor: "pointer", display: "flex", flexDirection: "column", gap: 2 }}>
              <b style={{ fontSize: 14 }}>{o.title}</b><span className="muted">{o.sub}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="card">
        <label className="check" style={{ border: "none" }}><input type="checkbox" checked={big} onChange={(e) => setBigText(e.target.checked)} /><span style={{ fontSize: 14 }}>文字を大きくする</span></label>
        <button className="btn sm ghost" onClick={rewelcome} style={{ alignSelf: "flex-start" }}>最初の質問をもう一度見る</button>
      </section>
      <section className="card" style={{ gap: 8 }}>
        <h2>データの活用</h2>
        <label className="check" style={{ border: "none", alignItems: "flex-start" }}>
          <input type="checkbox" checked={consent} onChange={(e) => setAgree(e.target.checked)} style={{ marginTop: 3 }} />
          <span style={{ fontSize: 13, lineHeight: 1.7 }}>個人が特定されない統計データ（年齢・地域ごとの食べた量や食材の傾向など）を、商品開発・研究のために提供することに同意します（任意）</span>
        </label>
        <span className="muted" style={{ fontSize: 11, lineHeight: 1.6 }}>お名前・園名・写真は提供しません。いつでも取り消せます。</span>
      </section>
      <section className="card" style={{ gap: 8 }}>
        <h2>家族の招待コード</h2>
        <div style={{ background: "var(--cream)", borderRadius: 14, padding: 12, textAlign: "center" }}><b style={{ fontSize: 24, letterSpacing: ".12em" }}>{inviteCode}</b></div>
        <span className="muted" style={{ lineHeight: 1.6 }}>{last}さんちの家族（祖父母など）がアプリを使うときは、アカウントを作ってこのコードを入れてください。きょうだいはまとめてつながります。</span>
      </section>
      <section className="card" style={{ gap: 8 }}>
        <h2>アカウント</h2>
        <span className="muted">{email}</span>
        <button className="btn sm ghost" onClick={signOut} disabled={pending} style={{ alignSelf: "flex-start" }}>ログアウト</button>
      </section>
      {toast && <div className="toast" role="status">{toast}</div>}
    </main>
  );
}
