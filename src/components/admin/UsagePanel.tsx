import { AI_MODELS, aiYen, USD_JPY } from "@/lib/admin/constants";

export interface Usage {
  ai_models: { model: string; n: number; ok: number; sec: number | null; input_tokens: number; output_tokens: number; no_tokens: number }[];
  ai_facilities: { code: string; name: string; n: number; ok: number; input_tokens: number; output_tokens: number }[];
  ai_days: { d: string; n: number; ok: number }[];
  labo_facilities: { code: string; name: string; calls: number; records: number; bytes: number; last_at: string }[];
  labo_days: { d: string; calls: number }[];
  db_bytes: number;
  storage: { bucket: string; files: number; bytes: number }[];
}

const num = (n: number) => n.toLocaleString("ja-JP");
const yen = (n: number) => (n < 10 ? `${n.toFixed(2)}円` : `${Math.round(n).toLocaleString("ja-JP")}円`);
const size = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(2)} GB` : b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(0, Math.round(b / 1e3))} KB`);
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
const modelName = (id: string) => AI_MODELS.find((m) => m.id === id)?.name ?? id;
const BUCKET: Record<string, string> = { "meal-photos": "食事の写真（園）", "home-photos": "おうちの写真（保護者）" };

/** 日ごとの棒（期間の毎日。値がない日は0） */
function Bars({ from, to, values, label }: { from: string; to: string; values: Record<string, number>; label: string }) {
  const days: string[] = [];
  for (let d = new Date(from + "T00:00:00Z"); d <= new Date(to + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 1)) days.push(d.toISOString().slice(0, 10));
  const max = Math.max(1, ...days.map((d) => values[d] ?? 0));
  return (
    <div role="img" aria-label={`${label}（日ごと）`} style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 64, padding: "4px 0", borderBottom: "1px solid #DDD" }}>
      {days.map((d) => {
        const v = values[d] ?? 0;
        return <span key={d} title={`${+d.slice(5, 7)}/${+d.slice(8)}：${v}`} style={{ flex: 1, minWidth: 2, maxWidth: 18, height: `${(v / max) * 100}%`, background: v ? "#222" : "transparent", borderRadius: "2px 2px 0 0" }} />;
      })}
    </div>
  );
}

/** 計測：使用量（AI解析・献立Labo API・Supabase の容量）。Vercel・Supabase・Claude の請求は各サービスの Usage で見る */
export function UsagePanel({ u, from, to, month, months, supabaseUrl }: { u: Usage; from: string; to: string; month: string; months: { key: string; label: string }[]; supabaseUrl: string | null }) {
  const ai = u.ai_models.reduce((a, m) => ({ n: a.n + m.n, ok: a.ok + m.ok, yen: a.yen + aiYen(m.model, m.input_tokens, m.output_tokens, m.no_tokens), noTok: a.noTok + m.no_tokens }), { n: 0, ok: 0, yen: 0, noTok: 0 });
  const labo = u.labo_facilities.reduce((a, f) => ({ calls: a.calls + f.calls, records: a.records + f.records, bytes: a.bytes + f.bytes }), { calls: 0, records: 0, bytes: 0 });
  const storage = u.storage.reduce((a, s) => a + s.bytes, 0);
  const aiDays = Object.fromEntries(u.ai_days.map((d) => [d.d, d.n]));
  const laboDays = Object.fromEntries(u.labo_days.map((d) => [d.d, d.calls]));
  const facYen = (f: Usage["ai_facilities"][number]) => {
    // 施設ごとはモデルを分けていないので、期間で多く使ったモデルの価格で目安を出す
    const main = [...u.ai_models].sort((a, b) => b.n - a.n)[0]?.model ?? "claude-haiku-5-5";
    return aiYen(main, f.input_tokens, f.output_tokens);
  };
  return (
    <section className="card">
      <div className="row-g" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
        <h2 style={{ margin: 0 }}>使用量 <span className="sub">{from.replaceAll("-", "/")}〜{to.replaceAll("-", "/")}</span></h2>
        <div className="seg" role="group" aria-label="期間">
          {months.map((m) => <a key={m.key} className="btn sm" aria-current={m.key === month ? "page" : undefined} href={`/admin/measure?m=${m.key}`} style={m.key === month ? { background: "var(--ink, #222)", color: "#fff", borderColor: "var(--ink, #222)" } : undefined}>{m.label}</a>)}
        </div>
      </div>
      <div className="grid4">
        <div className="kpi"><div className="top">AI解析</div><div className="val">{num(ai.n)}<span className="sub" style={{ fontSize: 13 }}>回</span></div><div className="desc">成功 {pct(ai.ok, ai.n)}</div></div>
        <div className="kpi"><div className="top">AI解析の料金（目安）</div><div className="val">{yen(ai.yen)}</div><div className="desc">1ドル={USD_JPY}円で換算{ai.noTok ? `・トークン数のない${ai.noTok}回は1回の目安で計算` : ""}</div></div>
        <div className="kpi"><div className="top">献立Labo API</div><div className="val">{num(labo.calls)}<span className="sub" style={{ fontSize: 13 }}>回</span></div><div className="desc">返した記録 {num(labo.records)}件・{size(labo.bytes)}</div></div>
        <div className="kpi"><div className="top">Supabase の容量（いま）</div><div className="val">{size(u.db_bytes + storage)}</div><div className="desc">データベース {size(u.db_bytes)}・写真など {size(storage)}</div></div>
      </div>

      <h3 style={{ margin: "8px 0 0", fontSize: 14 }}>AI解析（写真で入力）</h3>
      <Bars from={from} to={to} values={aiDays} label="AI解析の回数" />
      <div className="tw"><table>
        <thead><tr><th>モデル</th><th className="n">回数</th><th className="n">成功</th><th className="n">平均秒</th><th className="n">入力トークン</th><th className="n">出力トークン</th><th className="n">料金（目安）</th></tr></thead>
        <tbody>
          {u.ai_models.length === 0 && <tr><td colSpan={7} className="sub">この期間の解析はありません</td></tr>}
          {u.ai_models.map((m) => <tr key={m.model}><td>{modelName(m.model)}</td><td className="n">{num(m.n)}</td><td className="n">{pct(m.ok, m.n)}</td><td className="n">{m.sec ?? "—"}</td><td className="n">{num(m.input_tokens)}</td><td className="n">{num(m.output_tokens)}</td><td className="n">{yen(aiYen(m.model, m.input_tokens, m.output_tokens, m.no_tokens))}</td></tr>)}
        </tbody>
      </table></div>
      {u.ai_facilities.length > 0 && (
        <div className="tw"><table>
          <thead><tr><th>施設</th><th className="n">回数</th><th className="n">成功</th><th className="n">料金（目安）</th></tr></thead>
          <tbody>{u.ai_facilities.map((f) => <tr key={f.code}><td>{f.code}　{f.name}</td><td className="n">{num(f.n)}</td><td className="n">{pct(f.ok, f.n)}</td><td className="n">{yen(facYen(f))}</td></tr>)}</tbody>
        </table></div>
      )}

      <h3 style={{ margin: "8px 0 0", fontSize: 14 }}>献立Labo API（食材チェックの取り込み）</h3>
      <Bars from={from} to={to} values={laboDays} label="献立Labo API の回数" />
      <div className="tw"><table>
        <thead><tr><th>施設</th><th className="n">呼ばれた回数</th><th className="n">返した記録</th><th className="n">データ量</th><th>最後に呼ばれた</th></tr></thead>
        <tbody>
          {u.labo_facilities.length === 0 && <tr><td colSpan={5} className="sub">この期間に呼ばれていません</td></tr>}
          {u.labo_facilities.map((f) => <tr key={f.code}><td>{f.code}　{f.name}</td><td className="n">{num(f.calls)}</td><td className="n">{num(f.records)}</td><td className="n">{size(f.bytes)}</td><td>{new Date(f.last_at).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</td></tr>)}
        </tbody>
      </table></div>

      <h3 style={{ margin: "8px 0 0", fontSize: 14 }}>Supabase の容量（いま）</h3>
      <div className="tw"><table>
        <thead><tr><th>中身</th><th className="n">ファイル数</th><th className="n">容量</th></tr></thead>
        <tbody>
          <tr><td>データベース</td><td className="n">—</td><td className="n">{size(u.db_bytes)}</td></tr>
          {u.storage.map((s) => <tr key={s.bucket}><td>{BUCKET[s.bucket] ?? s.bucket}</td><td className="n">{num(s.files)}</td><td className="n">{size(s.bytes)}</td></tr>)}
        </tbody>
      </table></div>

      <p className="note" style={{ margin: 0 }}>
        ここに出ているのは、このアプリが自分で記録した量です。請求の金額や、Vercel のサーバーの使用量（呼び出し回数・処理時間・通信量）は、それぞれのサービスの Usage で確かめてください：
        {" "}<a href="https://vercel.com/dashboard" target="_blank" rel="noreferrer">Vercel</a>
        {supabaseUrl && <>・<a href={supabaseUrl} target="_blank" rel="noreferrer">Supabase</a></>}
        ・<a href="https://console.anthropic.com/" target="_blank" rel="noreferrer">Claude Console</a>
      </p>
    </section>
  );
}
