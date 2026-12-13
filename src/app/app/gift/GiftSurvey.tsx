"use client";
import { useState } from "react";
import { IconChev } from "@/components/icons";
import { useToast } from "@/components/parent/b/Toast";

/** アンケート（回答は保存しない。送ったら完了表示） */
export function GiftSurvey() {
  const [sent, setSent] = useState(false);
  return (
    <section className="card">
      <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12, color: "#555" }}>
        <span className="prtag">PR</span>[メーカー名]<span className="chip ok" style={{ marginLeft: "auto" }}>約2分</span>
      </div>
      <div className="photo" style={{ height: 110 }}>商品画像</div>
      <h2 style={{ fontSize: 17 }}>朝ごはんのヨーグルト、どう使っていますか？</h2>
      <p className="p" style={{ fontSize: 13, color: "#444" }}>回答した方の中から[人数]名に、新商品のサンプルをお届けします。</p>
      {sent ? <div className="done" role="status">ご応募ありがとうございました</div> : (
        <form method="post" onSubmit={(e) => { e.preventDefault(); setSent(true); }} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <fieldset style={{ margin: 0, padding: 0, border: "none", display: "flex", flexDirection: "column", gap: 8 }}>
            <legend style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>Q1. お子さまが食べる頻度は？</legend>
            {["ほぼ毎日", "週に数回", "ほとんど食べない"].map((o) => <label key={o} className="opt"><input type="radio" name="q1" value={o} />{o}</label>)}
          </fieldset>
          <fieldset style={{ margin: 0, padding: 0, border: "none", display: "flex", flexDirection: "column", gap: 8 }}>
            <legend style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>Q2. どんな食べ方をしますか？（複数選択）</legend>
            <div className="grid2" style={{ gap: 8 }}>{["そのまま", "果物と", "料理に使う", "おやつに"].map((o) => <label key={o} className="opt" style={{ fontSize: 13 }}><input type="checkbox" name="q2" value={o} />{o}</label>)}</div>
          </fieldset>
          <button type="submit" className="btn block">回答してサンプルに応募</button>
        </form>
      )}
    </section>
  );
}

export function OfferButton({ who, title }: { who: string; title: string }) {
  const toast = useToast();
  return (
    <>
      <button type="button" className="dish" onClick={() => toast.show("企画の詳細は準備中です")}>
        <span className="photo" style={{ width: 56, height: 56, flexShrink: 0 }} />
        <span style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1 }}>
          <span style={{ fontSize: 11, color: "#555" }}>PR・[メーカー名]・{who}</span>
          <b style={{ fontSize: 14, marginBottom: 0 }}>{title}</b>
        </span>
        <IconChev />
      </button>
      {toast.node}
    </>
  );
}
