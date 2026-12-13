"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { AMT } from "@/lib/domain/nutrition";
import { useToast } from "@/components/parent/b/Toast";
import s from "@/components/parent/b/b.module.css";
import { addHomeLog, addTonightLog, deleteHomeLog, deleteHomePhoto, saveHomePhoto } from "./actions";

export type SlotCode = "morning" | "snack" | "dinner";
type Kind = "before" | "after";
const CATS = ["主食", "主菜", "副菜", "乳製品", "果物", "汁物"];
const amtLabel = (a: number) => AMT.find(([, v]) => v === a)?.[0] ?? String(a);

/** 長い辺を max px までに縮めて JPEG（品質0.7）にする */
function compress(file: File, max: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const sc = Math.min(1, max / Math.max(img.width, img.height));
      const cv = document.createElement("canvas");
      cv.width = Math.round(img.width * sc);
      cv.height = Math.round(img.height * sc);
      cv.getContext("2d")!.drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      cv.toBlob((b) => (b ? resolve(b) : reject(new Error("画像を読み込めませんでした"))), "image/jpeg", 0.7);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("画像を読み込めませんでした")); };
    img.src = url;
  });
}

export function HomeLogClient(props: {
  childId: string; date: string; slot: string; slotCode: SlotCode; slotLabel: string; dayLabel: string;
  photos: Record<Kind, string | null>;
  logs: { id: string; food: string; amount: number }[];
  foods: { id: string; n: string; cat: string; ng: string | null }[];
  tonight: { name: string; foods: string[] } | null;
  nutriHref: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [busy, start] = useTransition();
  const [pick, setPick] = useState<string | null>(null);
  const [uploading, setUploading] = useState<Kind | null>(null);

  const done = (msg: string) => { toast.show(msg); router.refresh(); };

  async function onFile(kind: Kind, file: File | undefined) {
    if (!file) return;
    setUploading(kind);
    try {
      let blob: Blob;
      try { blob = await compress(file, 720); } catch { toast.show("画像を読み込めませんでした"); return; }
      const path = `${props.childId}/${props.date}/${props.slotCode}-${kind}-${Date.now()}.jpg`;
      const { error } = await createClient().storage.from("home-photos").upload(path, blob, { contentType: "image/jpeg" });
      if (error) {
        toast.show(/size|quota|large|exceed/i.test(error.message) ? "保存できる容量がいっぱいです" : "保存できませんでした");
        return;
      }
      const r = await saveHomePhoto(props.childId, props.date, props.slot, kind, path);
      if (!r.ok) { toast.show(r.error); return; }
      done(kind === "before" ? "食べる前の写真を保存しました" : "食べた後の写真を保存しました");
    } finally {
      setUploading(null);
    }
  }

  const shot = (kind: Kind) => {
    const u = props.photos[kind];
    const lab = kind === "before" ? "食べる前" : "食べた後";
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <b style={{ fontSize: 13 }}>{lab}</b>
        {u
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={u} alt={`${props.slotLabel}（${lab}）`} className={s.shot} />
          : <div className={`photo ${s.shotEmpty}`}>{kind === "before" ? <>よそった状態を<br />真上から</> : <>食べ終わったら<br />同じ向きで</>}</div>}
        <label className={`btn sm${u ? " ghost" : ""}`} style={{ minHeight: 44, cursor: "pointer" }} aria-busy={uploading === kind}>
          {uploading === kind ? "保存しています…" : u ? "撮り直す" : "撮影する"}
          <input type="file" accept="image/*" capture="environment" hidden disabled={!!uploading}
            aria-label={`${props.slotLabel}の${lab}の写真を${u ? "撮り直す" : "撮影する"}`}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void onFile(kind, f); }} />
        </label>
        {u && (
          <button type="button" className={s.smallBtn} disabled={busy}
            onClick={() => start(async () => { const r = await deleteHomePhoto(props.childId, props.date, props.slot, kind); if (r.ok) done("写真を消しました"); else toast.show(r.error); })}>
            写真を消す
          </button>
        )}
      </div>
    );
  };

  const add = (foodId: string, amt: number) => start(async () => {
    const r = await addHomeLog(props.childId, props.date, props.slot, foodId, amt);
    if (!r.ok) { toast.show(r.error); return; }
    setPick(null);
    done(`${props.foods.find((f) => f.id === foodId)?.n ?? ""}を記録しました`);
  });

  return (
    <>
      <section className="card" style={{ gap: 10, border: "2px solid #FFD239" }}>
        <div className="row"><h2>{props.slotLabel}の写真</h2><span className="muted">{props.dayLabel}</span></div>
        <div className="grid2" style={{ gap: 10, alignItems: "start" }}>{shot("before")}{shot("after")}</div>
        <span className="muted" style={{ fontSize: 11, lineHeight: 1.6 }}>写真はご家族だけが見られるように保存します。顔が写らないよう、お皿を真上から撮ってください。</span>
      </section>

      <section className="card" style={{ gap: 10 }}>
        <div className="row"><h2>{props.slotLabel}に食べたもの</h2><span className="muted">{props.logs.length ? `${props.logs.length}品` : "まだ記録がありません"}</span></div>
        {props.logs.length > 0 && (
          <div>
            {props.logs.map((l) => (
              <div key={l.id} className={s.logRow}>
                <b>{l.food}</b><span className="chip c">{amtLabel(l.amount)}</span>
                <button type="button" className={s.smallBtn} disabled={busy} aria-label={`${l.food}の記録を消す`}
                  onClick={() => start(async () => { const r = await deleteHomeLog(l.id); if (r.ok) done("記録を消しました"); else toast.show(r.error); })}>消す</button>
              </div>
            ))}
          </div>
        )}
        {props.tonight && (
          <button type="button" className="btn sm ghost" disabled={busy}
            onClick={() => start(async () => { const r = await addTonightLog(props.childId, props.date, props.tonight!.foods); if (r.ok) done("今夜の1品を記録しました"); else toast.show(r.error); })}>
            今夜の1品（{props.tonight.name}）を記録
          </button>
        )}
        <p className="muted" style={{ margin: 0 }}>食材を選んで、食べた量（全部・半分・少し）を記録します。アレルギーや離乳食の段階で出せない食材は選べません。</p>
        {CATS.map((cat) => {
          const list = props.foods.filter((f) => f.cat === cat);
          if (!list.length) return null;
          const open = list.find((f) => f.id === pick);
          return (
            <div key={cat} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <h3 className={s.catTitle}>{cat}</h3>
              <div className="fgrid">
                {list.map((f) => (
                  <button key={f.id} type="button" className="food" aria-pressed={pick === f.id} disabled={!!f.ng || busy}
                    onClick={() => setPick(pick === f.id ? null : f.id)}>
                    <span>{f.n}{f.ng && <span className={s.foodNote}>（{f.ng}）</span>}</span>
                  </button>
                ))}
              </div>
              {open && (
                <div className={s.amtRow} role="group" aria-label={`${open.n}を食べた量`}>
                  {AMT.map(([l, v]) => <button key={l} type="button" className="btn xs" disabled={busy} onClick={() => add(open.id, v)}>{l}</button>)}
                </div>
              )}
            </div>
          );
        })}
      </section>

      <Link className="btn block ghost" href={props.nutriHref}>栄養レポートを見る</Link>
      {toast.node}
    </>
  );
}
