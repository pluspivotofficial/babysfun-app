"use client";
/* eslint-disable @next/next/no-img-element -- 写真は署名付きURL・縮小済みの dataURL なので next/image を通さない */
import { AMOUNTS, isFull, MILK_ML, MILK_SLOTS, PHRASES, REASONS, type Amount, type MealId } from "@/lib/domain/constants";
import { ageLabel } from "@/lib/domain/age";
import type { ChildState } from "@/lib/domain/records";
import type { Child, ResolvedDish } from "@/lib/domain/types";
import type { PhotoRow, Rec } from "@/lib/staff/types";
import type { Tab } from "./StaffApp";
import s from "./staff.module.css";

const AI_TEXT = { uploading: "写真を保存中…", analyzing: "AIが解析中…", error: "AI解析できず・もう一度", result: "AIの結果あり・未反映", applied: "AIの結果を反映済み" } as const;

export const STATE_TEXT: Record<ChildState, string> = {
  absent: "欠席", sent: "配信済み", edited: "修正あり・再配信待ち", ready: "入力済み・未配信", todo: "未入力",
};
const LEFT_AMTS = new Set(["ほぼ完食", "半分", "少し", "食べず"]);
export const firstName = (n: string) => { const p = n.trim().split(/\s+/); return p[p.length - 1] ?? n; };

export function KidChips({ child, date }: { child: Child; date: string }) {
  return (
    <div className={s.chips}>
      <span className={s.chipG}>{ageLabel(child, new Date(date + "T12:00:00"))}</span>
      {child.type === "baby" && child.stage && <span className={s.chipB}>離乳食 {child.stage}</span>}
      {child.allergies.map((a) => <span key={a} className={s.chipAl}>{a}除去</span>)}
    </div>
  );
}

interface Props {
  child: Child; rec: Rec | null; state: ChildState; tab: Tab; date: string; dishes: ResolvedDish[]; photo: PhotoRow | null;
  /** 写真・AIの状態（シートを閉じても続く処理の様子） */
  ai?: "uploading" | "analyzing" | "error" | "result" | "applied" | null;
  onAmt: (meal: MealId, key: string, a: Amount) => void;
  onLeft: (meal: MealId, key: string, ing: string) => void;
  onReason: (meal: MealId, key: string, r: string) => void;
  onAbsent: () => void;
  onMilk: (slot: string, ml: number) => void;
  onDelMilk: (i: number) => void;
  onComment: (v: string) => void;
  onPhrase: (p: string) => void;
  onPhoto: () => void;
  onSendOne: () => void;
}

export default function KidCard(p: Props) {
  const { child, rec, state, tab } = p;
  const absent = !!rec?.absent;
  const isMeal = tab === "lunch" || tab === "snack";
  const cls = `${s.kid} ${state === "todo" ? s.kidTodo : ""} ${absent ? s.kidAbsent : ""}`;
  const milkTotal = (rec?.milk ?? []).reduce((a, m) => a + m.ml, 0);
  return (
    <article className={cls} aria-label={child.name}>
      <div className={s.kidHead}>
        <div className={s.av} aria-hidden>{firstName(child.name).slice(0, 1)}</div>
        <div className={s.kidName}>
          <b>{child.name}</b>
          <KidChips child={child} date={p.date} />
        </div>
        <div className={s.kidRight}>
          <span className={`${s.pill} ${s["st_" + state]}`}>{STATE_TEXT[state]}</span>
          <button className={s.absBtn} onClick={p.onAbsent} aria-pressed={absent}>{absent ? "出席に戻す" : "欠席"}</button>
        </div>
      </div>

      {!absent && isMeal && (
        <div className={s.photoRow}>
          {p.photo?.url && <img className={s.thumb} src={p.photo.url} alt="食べ終わったあとの写真" />}
          <div className={s.photoInfo}>
            {p.ai && <span className={`${s.aiPill} ${s["ai_" + p.ai]}`} role="status">{AI_TEXT[p.ai]}</span>}
            {p.photo && <span>{rec?.photo_show ? "保護者に表示する" : "保護者には非表示"}</span>}
            {rec?.comment && <span>ひとこと：{rec.comment.length > 24 ? rec.comment.slice(0, 24) + "…" : rec.comment}</span>}
            {!p.photo && !rec?.comment && !p.ai && <span>写真はまだありません</span>}
          </div>
          <button className={s.camBtn} onClick={p.onPhoto}>{p.photo ? "📷 写真・AIの結果を見る" : "📷 写真で入力"}</button>
          {(state === "ready" || state === "edited") && <button className={s.oneBtn} onClick={p.onSendOne}>この子だけ配信</button>}
        </div>
      )}

      {!absent && isMeal && (
        <div>
          {p.dishes.length === 0 && <p className={s.hint}>この食事の献立がありません。</p>}
          {p.dishes.map((d) => {
            const e = rec?.meals?.[tab]?.[d.key];
            const a = e?.a ?? null;
            return (
              <div key={d.key} className={s.dish}>
                <div className={s.dishName}>
                  {d.name}
                  {e?.ai && <span className={s.chipB}>AI推定</span>}
                  {d.sub && <span className={s.chipAl}>{d.sub.al}除去：{d.sub.to}</span>}
                  {d.first && <span className={s.chipB}>園で初めて</span>}
                </div>
                <div className={s.amts} role="group" aria-label={`${d.name}の食べた量`}>
                  {AMOUNTS.map((x) => (
                    <button key={x} className={`${s.amt} ${isFull(x) ? s.amtFull : s.amtLow}`} aria-pressed={a === x} onClick={() => p.onAmt(tab, d.key, x)}>{x}</button>
                  ))}
                </div>
                {a && LEFT_AMTS.has(a) && (
                  <div className={s.extra}>
                    {d.ing.length > 0 && (
                      <>
                        <p className={s.extraLabel}>残した食材（わかれば・任意）→ 保護者に「〇〇残し」と届きます</p>
                        <div className={s.toggles}>
                          {d.ing.map((ing) => (
                            <button key={ing} className={s.tog} aria-pressed={!!e?.left?.includes(ing)} onClick={() => p.onLeft(tab, d.key, ing)}>{ing}</button>
                          ))}
                        </div>
                      </>
                    )}
                    {a !== "ほぼ完食" && (
                      <>
                        <p className={s.extraLabel}>理由（任意）</p>
                        <div className={s.toggles}>
                          {REASONS.map((r) => (
                            <button key={r} className={s.tog} aria-pressed={e?.reason === r} onClick={() => p.onReason(tab, d.key, r)}>{r}</button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {!absent && tab === "milk" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div className={s.milkList}>
            {(rec?.milk ?? []).length === 0 ? <span className={s.hint}>まだありません</span> : (
              <>
                {rec!.milk.map((m, i) => (
                  <span key={i} className={s.milkPill}>{m.slot} {m.ml}ml
                    <button className={s.milkX} aria-label={`${m.slot} ${m.ml}ml を消す`} onClick={() => p.onDelMilk(i)}>×</button>
                  </span>
                ))}
                <b>合計 {milkTotal}ml</b>
              </>
            )}
          </div>
          {MILK_SLOTS.map((slot) => (
            <div key={slot} className={s.milkRow}>
              <span>{slot}</span>
              <div className={s.milkBtns}>
                {MILK_ML.map((ml) => <button key={ml} className={s.milkBtn} onClick={() => p.onMilk(slot, ml)} aria-label={`${slot} ${ml}ml を追加`}>{ml}</button>)}
              </div>
            </div>
          ))}
        </div>
      )}

      {!absent && tab === "comment" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <textarea className={s.ta} rows={2} placeholder="例）よく食べました" aria-label={`${child.name}さんへのひとこと`}
            value={rec?.comment ?? ""} onChange={(e) => p.onComment(e.target.value)} />
          <div className={s.toggles}>
            {PHRASES.map((ph) => <button key={ph} className={s.tog} onClick={() => p.onPhrase(ph)}>＋{ph}</button>)}
          </div>
        </div>
      )}
    </article>
  );
}
