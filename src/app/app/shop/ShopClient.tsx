"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/parent/b/Toast";
import { removeShopItem, setShopCheck, shopClick } from "./actions";

export interface ShopGroup { t: string; items: { id: string; n: string; q: string; extraId?: string }[] }

export function ShopClient({ weekStart, groups, checked: initial, light, adults, kids, added, set }: {
  weekStart: string; groups: ShopGroup[]; checked: Record<string, boolean>; light: boolean; adults: number; kids: number; added: boolean;
  set: { price: number; meals: number; perMeal: number; days: number; delivery: string; mode: string };
}) {
  const router = useRouter();
  const toast = useToast();
  const [checks, setChecks] = useState(initial);
  const [sheet, setSheet] = useState(false);
  const [, start] = useTransition();
  const all = groups.flatMap((g) => g.items);
  const remain = all.filter((i) => !checks[i.id]);

  useEffect(() => { if (added) toast.show("買い物リストに追加しました"); }, [added]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setSheet(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheet]);

  const toggle = (id: string, v: boolean) => {
    setChecks((c) => ({ ...c, [id]: v }));
    start(async () => {
      const r = await setShopCheck(weekStart, id, v);
      if (!r.ok) { setChecks((c) => ({ ...c, [id]: !v })); toast.show("保存できませんでした"); }
    });
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(remain.map((i) => `・${i.n} ${i.q}`.trim()).join("\n"));
      toast.show("買い物リストをコピーしました");
    } catch {
      toast.show("コピーできませんでした");
    }
  };

  return (
    <>
      <p className="muted" style={{ margin: "0 4px", lineHeight: 1.6 }}>すべて近所のスーパーで買える食材です。にんじんは{light ? 2 : 3}品で使い回します。買ったものにチェックを入れてください。</p>
      <div className="row" style={{ padding: "0 4px" }}>
        <span className="muted" aria-live="polite">まだ買っていない食材：{remain.length}品</span>
        <button type="button" className="btn sm ghost" style={{ minHeight: 44 }} onClick={copy}>リストをコピー</button>
      </div>
      {groups.map((g) => (
        <section key={g.t} className="card" style={{ gap: 0, padding: "8px 16px" }}>
          <h2 style={{ fontSize: 13, color: "#555", margin: "8px 0 4px" }}>{g.t}</h2>
          {g.items.map((i) => (
            <div key={i.id} className={`check${checks[i.id] ? " done" : ""}`}>
              <input type="checkbox" id={`c_${i.id}`} checked={!!checks[i.id]} onChange={(e) => toggle(i.id, e.target.checked)} />
              <label htmlFor={`c_${i.id}`} className="n">
                <span>{i.n}</span>
                <span style={{ color: "#555", whiteSpace: "nowrap" }}>{i.q}</span>
              </label>
              {i.extraId && (
                <button type="button" className="iconbtn" style={{ width: "auto", padding: "0 10px", fontSize: 12 }} aria-label={`${i.n}をリストから消す`}
                  onClick={() => start(async () => { await removeShopItem(i.extraId!); router.refresh(); })}>消す</button>
              )}
            </div>
          ))}
        </section>
      ))}
      <section className="card" style={{ flexDirection: "row", alignItems: "center", gap: 12, boxShadow: "none", border: "1px solid #EEE" }}>
        <span className="photo" style={{ width: 56, height: 56, flexShrink: 0 }}>セット</span>
        <span style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1 }}>
          <span className="muted" style={{ fontSize: 11 }}>baby&apos;s fun! の商品</span>
          <b style={{ fontSize: 14 }}>下ごしらえ済みのカット食材セット</b>
          <span className="muted">買い物も下ごしらえも省きたいときに</span>
        </span>
        <button type="button" className="btn sm ghost" style={{ minHeight: 44, fontSize: 12, padding: "0 12px" }} aria-haspopup="dialog" onClick={() => setSheet(true)}>くわしく</button>
      </section>
      {sheet && (
        <div className="sheet-bg" onClick={(e) => { if (e.target === e.currentTarget) setSheet(false); }}>
          <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sh-t">
            <h2 id="sh-t" style={{ margin: 0, fontSize: 18 }}>{light ? 2 : 5}品のカット食材セット</h2>
            <div className="chips"><span className="chip ok">国産中心</span><span className="chip ok">添加物不使用</span><span className="chip ok">必要な分だけ</span></div>
            <p className="p">大人{adults}人＋子ども{kids}人分・{set.days}日分（{set.meals}食）<br />お届け：{set.delivery}</p>
            <b style={{ fontSize: 20 }}>{set.price.toLocaleString()}円（税込）<span style={{ fontSize: 13, fontWeight: 500 }}>・1食あたり約{set.perMeal}円</span></b>
            <p className="muted" style={{ margin: 0, lineHeight: 1.6 }}>テスト用の仮価格です。実際には注文されません。</p>
            <button type="button" className="btn block" onClick={() => {
              setSheet(false);
              void shopClick(`cut_set_${set.mode}`, { price: set.price, meals: set.meals, delivery: set.delivery });
              toast.show("テスト版のため、注文はされません");
            }}>注文する</button>
            <button type="button" className="btn block ghost" autoFocus onClick={() => setSheet(false)}>閉じる</button>
          </div>
        </div>
      )}
      {toast.node}
    </>
  );
}
