"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AI_MODELS, EVENTS, SURFACE_LABEL, fmtDateTime, type Surface } from "@/lib/admin/constants";
import { setAiModel } from "@/lib/admin/actions/settings";
import { useToast } from "./Toast";

type Log = { id: number; t: string; type: string; surface: Surface; params: Record<string, unknown> };
const kv = (p: Record<string, unknown>) => Object.entries(p).filter(([, v]) => v != null && v !== "").map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : v}`).join("　");

export function MeasureConsole({ model, analyze, apply, logs }: { model: string; analyze: number; apply: number; logs: Log[] }) {
  const router = useRouter();
  const toast = useToast();
  const [f, setF] = useState<"all" | Surface>("all");
  const list = logs.filter((l) => f === "all" || l.surface === f);
  return (
    <>
      <section className="card">
        <h2>写真のAI解析</h2>
        <p className="sub" style={{ margin: 0 }}>園の入力画面の「写真で入力」で使うモデルです。APIキーはサーバー側だけで管理しています。</p>
        <div className="seg" role="group" aria-label="解析モデル">
          {AI_MODELS.map((m) => (
            <button key={m.id} type="button" className="btn" aria-pressed={model === m.id} onClick={async () => {
              if (m.id === model) return;
              const r = await setAiModel(m.id);
              toast(r.ok ? "解析モデルを切り替えました" : r.error); router.refresh();
            }}>{m.name}　<span style={{ fontWeight: 400 }}>{m.note}</span></button>
          ))}
        </div>
        <div className="sub">1回あたりの目安：Haiku 約0.05円／Sonnet 約1円　・　解析 {analyze}回・反映 {apply}回</div>
      </section>
      <section className="card">
        <div className="row">
          <h2>イベントログ <span className="sub">最新 {logs.length}件</span></h2>
          <div className="seg" role="group" aria-label="画面で絞り込む">
            {(["all", "staff", "parent", "admin"] as const).map((s) => <button key={s} type="button" className="btn sm" aria-pressed={f === s} onClick={() => setF(s)}>{s === "all" ? "すべて" : SURFACE_LABEL[s]}</button>)}
          </div>
        </div>
        <div className="tw"><table>
          <thead><tr><th>時刻</th><th>画面</th><th>イベント</th><th>内容</th></tr></thead>
          <tbody>{list.map((l) => (
            <tr key={l.id}><td style={{ whiteSpace: "nowrap" }}>{fmtDateTime(l.t)}</td><td>{SURFACE_LABEL[l.surface]}</td>
              <td><code>{l.type}</code>{!EVENTS.some((e) => e.name === l.type) && <span className="sub">（定義外）</span>}</td><td style={{ fontSize: 12 }}>{kv(l.params)}</td></tr>
          ))}</tbody>
        </table>{list.length === 0 && <div className="empty">まだイベントがありません。園の入力画面や保護者画面を操作すると記録されます。</div>}</div>
      </section>
    </>
  );
}
