// ホーム・今日の園ごはんで使うカード（サーバーコンポーネント）。見た目は試作 prototype/index.html と同じ
import Link from "next/link";
import type { ReactNode } from "react";
import { md } from "@/lib/dates";
import type { ResolvedDish } from "@/lib/domain/types";
import type { ParentRecord } from "@/lib/parent/record";
import { callOf, lv, type Kid } from "./helpers";

export function Meter({ a }: { a: string | null | undefined }) {
  const n = lv(a);
  return <span className="meter" aria-hidden="true">{[1, 2, 3].map((i) => <i key={i} className={n >= i ? "on" : ""} />)}</span>;
}

/** 配信の状態バッジ */
export function RecBadge({ rec }: { rec: ParentRecord | null }) {
  return rec
    ? <span className="chip ok" style={{ fontWeight: 700, flexShrink: 0 }}>園から配信 {rec.sentTime}</span>
    : <span className="chip g" style={{ flexShrink: 0 }}>まだ配信されていません</span>;
}

/** 配信前の空の状態 */
export function NotSent({ compact }: { compact?: boolean }) {
  return (
    <div style={{ background: "var(--gray)", borderRadius: 14, padding: "12px 14px", display: "flex", flexDirection: "column", gap: 4 }}>
      <b style={{ fontSize: compact ? 14 : 15, color: "var(--sub2)" }}>まだ園から配信されていません</b>
      <span style={{ fontSize: 12, color: "var(--sub)", lineHeight: 1.6 }}>いつもはお迎え前（16:30ごろ）に届きます。お休みの日は配信されません。</span>
    </div>
  );
}

export function PhotoBox({ url, alt, label, height }: { url: string | null; alt: string; label: string; height: number }) {
  return url
    // eslint-disable-next-line @next/next/no-img-element -- 署名付きURL（1時間で切れる）なので next/image は使わない
    ? <img src={url} alt={alt} style={{ width: "100%", height, objectFit: "cover", borderRadius: 12 }} />
    : <div className="photo" style={{ height }}>{label}</div>;
}

/** 色の帯のセクション（案G）：＼ ey ／ の見出しと大きな見出し */
export function Band({ tone, ey, title, label, children }: { tone: "cream" | "sky" | "yel" | "wh" | "grn" | "pink"; ey?: string; title?: string; label?: string; children: ReactNode }) {
  return (
    <section className={`sec ${tone}`} aria-label={label ?? title}>
      {ey && <p className="ey" aria-hidden="true">{ey}</p>}
      {title && <h2 className="t">{title}</h2>}
      {children}
    </section>
  );
}

/** 今日の献立が流れる黄色のテープ（案G）。動きを減らす設定では止まる */
export function MenuTape({ names }: { names: string[] }) {
  if (!names.length) return null;
  const one = ["きょうの給食", ...names];
  return (
    <div className="tapebar" aria-label={`きょうの給食：${names.join("、")}`}>
      <div className="in" aria-hidden="true">
        {[0, 1].map((r) => one.map((n, i) => <span key={`${r}-${i}`} style={{ display: "inline-flex", gap: 22 }}>{n}<i>●</i></span>))}
      </div>
    </div>
  );
}

const DOW = ["日", "月", "火", "水", "木", "金", "土"];
const dateTag = (d: string) => { const [y, m, dd] = d.split("-").map(Number); return `${m}月${dd}日（${DOW[new Date(y, m - 1, dd).getDay()]}）`; };
/** 1食ぶんのまとめ（全部が完食・おかわり→完食、全部が3以上→ほぼ完食、それ以外はいちばん少ない量） */
function mealWord(ds: { a: string | null }[]) {
  const as = ds.map((d) => d.a).filter((x): x is string => !!x);
  if (!as.length) return "—";
  if (as.every((a) => a === "完食" || a === "おかわり" || a === "完飲")) return "完食";
  if (as.every((a) => lv(a) >= 3)) return "ほぼ完食";
  return as.reduce((m, a) => (lv(a) < lv(m) ? a : m), as[0]);
}

/** お茶碗のキャラクター（飾り） */
function Bowl() {
  return (
    <svg width="112" height="94" viewBox="0 0 128 106" aria-hidden="true" style={{ position: "absolute", right: 18, top: 150 }}>
      <ellipse cx="64" cy="48" rx="46" ry="28" fill="#fff" stroke="#222" strokeWidth="2.5" />
      <path d="M10 48h108c0 30-24 50-54 50S10 78 10 48z" fill="#FFD239" stroke="#222" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="48" cy="68" r="5" fill="#222" /><circle cx="80" cy="68" r="5" fill="#222" />
      <ellipse cx="36" cy="80" rx="6" ry="3.5" fill="#FFB4A8" /><ellipse cx="92" cy="80" rx="6" ry="3.5" fill="#FFB4A8" />
      <path d="M57 80q7 7 14 0" fill="none" stroke="#222" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** 今日の様子（todaySimple）。案Gの「きょうは、ぜんぶ食べたよ。」の帯。中身（量・残した食材・写真）は前と同じ */
export function TodaySimple({ k, rec, compact, href }: { k: Kid; rec: ParentRecord | null; compact?: boolean; href: string }) {
  const call = callOf(k);
  const allHigh = !!rec && rec.rows.length > 0 && rec.rows.every((r) => lv(r.amount) >= 3);
  const [head, stamp] = !rec ? [null, null] : rec.allEaten ? [["きょうは、", "ぜんぶ", "食べたよ。"], "完食"] : allHigh ? [["きょうは、", "ほとんど", "食べたよ。"], "ほぼ完食"] : [["きょうの", "給食の", "きろく。"], null];
  const big = !compact && !!head;
  return (
    <section className="sec cream" aria-label={`${call}の今日の食べた量と残した食材`} style={big ? { minHeight: 300 } : undefined}>
      <span className="gtag">{rec ? `${dateTag(rec.date)}${call}の給食` : `${call}の今日`}</span>
      <span style={{ alignSelf: "flex-start" }}><RecBadge rec={rec} /></span>
      {head && <h2 style={{ margin: "4px 0 0", fontWeight: 700, fontSize: big ? 32 : 24, lineHeight: 1.45, letterSpacing: ".06em" }}>{head[0]}{big ? <br /> : null}{head[1]}{big ? <br /> : null}{head[2]}</h2>}
      {stamp && (
        <div className="gstamp" aria-hidden="true" style={{ position: "absolute", right: 20, top: 54, width: 84, height: 84, borderRadius: "50%", border: "3px solid var(--orange)", background: "#fff", color: "var(--orange)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", transform: "rotate(12deg)" }}>
          <b style={{ fontWeight: 900, fontSize: stamp === "完食" ? 22 : 17, lineHeight: 1.1, textAlign: "center" }}>{stamp === "完食" ? "完食" : <>ほぼ<br />完食</>}</b>
          <span style={{ fontSize: 11, fontWeight: 700 }}>{rec!.date.slice(5).replace("-", "/")}</span>
        </div>
      )}
      {big && <Bowl />}
      {!rec ? <NotSent compact={compact} /> : (
        <>
          <div className="trio" style={{ marginTop: big ? 40 : 4 }}>
            <div><span>昼食</span><b>{mealWord(rec.meals.lunch)}</b></div>
            <div><span>おやつ</span><b>{mealWord(rec.meals.snack)}</b></div>
            <div><span>ミルク</span><b>{rec.milkTotal ? <>{rec.milkTotal}<small style={{ fontSize: 12 }}>ml</small></> : "—"}</b></div>
          </div>
          <div className="card" style={{ gap: 10 }}>
            {rec.left.length ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <b style={{ fontSize: 12 }}>残した食材</b>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{rec.left.map((l) => <span key={l} className="gpill o" style={{ fontSize: 14, padding: "3px 12px" }}>{l}</span>)}</div>
              </div>
            ) : rec.allEaten ? (
              <b style={{ fontSize: 15, color: "var(--green-ink)" }}>今日は全部食べました</b>
            ) : (
              <span className="muted">残した食材の記録はありません</span>
            )}
            <div style={{ display: "flex", flexDirection: "column" }}>
              {rec.rows.map((r, i) => (
                <div key={i} className="row" style={{ borderTop: "1px solid var(--gray)", padding: "9px 0", gap: 8, alignItems: "center" }}>
                  <span style={{ minWidth: 0, fontSize: 15, lineHeight: 1.4 }}>{r.name.replace("おやつ：", "おやつ・")}{r.reason && <span style={{ display: "block", fontSize: 12, color: "var(--sub)" }}>理由：{r.reason}</span>}</span>
                  <span style={{ display: "flex", gap: 8, alignItems: "center", flexShrink: 0 }}><Meter a={r.amount} /><b style={{ fontSize: 14, minWidth: 60, textAlign: "right" }}>{r.amount.replace("（おかわり）", "")}</b></span>
                </div>
              ))}
            </div>
            {rec.comment && <p className="p" style={{ fontSize: 13, color: "var(--sub2)", borderTop: "1px solid var(--gray)", paddingTop: 10 }}>先生から：{rec.comment}</p>}
          </div>
          {rec.photoUrl && <PhotoBox url={rec.photoUrl} alt={`${call}の今日の給食（食べ終わったあと）`} label={k.type === "baby" ? "離乳食の写真（園から配信）" : "給食の写真（園から配信）"} height={compact ? 140 : 180} />}
        </>
      )}
      <Link className="btn block" href={href} style={{ marginTop: 4 }}>くわしく見る <span aria-hidden="true">→</span></Link>
    </section>
  );
}

/** きょう気づいたこと（案G）：園ではじめて食べたもの・すこし残した食材。どちらもなければ出さない */
export function Noticed({ rec }: { rec: ParentRecord | null }) {
  if (!rec) return null;
  const firsts = [...rec.meals.lunch, ...rec.meals.snack].filter((d) => d.first && d.a).map((d) => d.name);
  const items: { tag: string; cls: string; name: string; desc: string }[] = [
    ...firsts.slice(0, 2).map((n) => ({ tag: "はじめて", cls: "g", name: n, desc: "園ではじめて食べました" })),
    ...rec.left.slice(0, 2).map((n) => ({ tag: "すこし残した", cls: "o", name: n, desc: "くわしく見るに、食べさせ方のヒントがあります" })),
  ].slice(0, 4);
  if (!items.length) return null;
  return (
    <Band tone="sky" ey="Pick up" title="きょう気づいたこと">
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 12 }}>
        {items.map((x, i) => (
          <div key={i} className="card" style={{ gap: 6, padding: "16px 14px" }}>
            <span className={`gpill ${x.cls}`}>{x.tag}</span>
            <b style={{ fontSize: 18, lineHeight: 1.4 }}>{x.name}</b>
            <span style={{ fontSize: 12, lineHeight: 1.7, color: "var(--sub)" }}>{x.desc}</span>
          </div>
        ))}
      </div>
    </Band>
  );
}

export interface TonightInfo { name: string; time: string; reason: string }

/** 今夜の1品（小）。案Gのオレンジ枠の「おすすめ」カード */
export function TonightSmall({ t, href }: { t: TonightInfo; href: string }) {
  return (
    <Link className="card" href={href} style={{ gap: 12, textDecoration: "none", border: "3px solid var(--orange)", borderRadius: 16 }} aria-label={`今夜の1品：${t.name}（${t.time}）`}>
      <span className="gpill o" style={{ color: "var(--orange)" }}>おすすめ</span>
      <span style={{ display: "flex", gap: 14, alignItems: "center" }}>
        <span className="photo" style={{ width: 80, height: 80, flexShrink: 0, background: "var(--orange-bg)", color: "#8A4A1A" }}>料理の写真</span>
        <span style={{ display: "flex", flexDirection: "column", gap: 4 }}><b style={{ fontSize: 17, lineHeight: 1.5 }}>{t.name}</b><span style={{ fontSize: 12, color: "var(--sub)" }}>{t.time}・取り分け付き</span></span>
      </span>
      <span className="btn o" style={{ minHeight: 48 }}>作りかたを見る<span aria-hidden="true">→</span></span>
    </Link>
  );
}

/** 今夜の1品（大）。理由の文つき */
export function TonightBig({ t, href }: { t: TonightInfo; href: string }) {
  return (
    <Link className="card" href={href} style={{ gap: 12, textDecoration: "none", border: "3px solid var(--orange)", borderRadius: 16 }}>
      <span className="row"><span className="gpill o" style={{ color: "var(--orange)" }}>今夜の1品</span><span className="chip c">{t.time}・取り分け付き</span></span>
      <span style={{ display: "flex", gap: 14, alignItems: "center" }}>
        <span className="photo" style={{ width: 80, height: 80, flexShrink: 0, background: "var(--orange-bg)", color: "#8A4A1A" }}>料理の写真</span>
        <span style={{ display: "flex", flexDirection: "column", gap: 4 }}><b style={{ fontSize: 17, lineHeight: 1.5 }}>{t.name}</b><span style={{ fontSize: 12, lineHeight: 1.6, color: "var(--sub2)" }}>{t.reason}</span></span>
      </span>
      <span className="btn o" style={{ minHeight: 48 }}>作りかたを見る<span aria-hidden="true">→</span></span>
    </Link>
  );
}

function DishList({ lunch, mainBold, size = 15 }: { lunch: ResolvedDish[]; mainBold?: boolean; size?: number }) {
  return (
    <ul style={{ margin: 0, paddingLeft: 18, fontSize: size, lineHeight: 1.8 }}>
      {lunch.map((d) => <li key={d.key} style={mainBold && d.main ? { fontWeight: 700 } : undefined}>{d.name}{d.sub && <span className="chip al" style={{ marginLeft: 6, fontSize: 10 }}>{d.sub.al}除去：{d.sub.to}</span>}</li>)}
    </ul>
  );
}
const snackLine = (snack: ResolvedDish[]) => snack.map((d) => d.name).join("・");

/** 献立だけのカード（3〜5歳） */
export function MenuOnlyCard({ k, lunch, snack, href }: { k: Kid; lunch: ResolvedDish[]; snack: ResolvedDish[]; href: string }) {
  return (
    <section className="card" style={{ padding: 0, overflow: "hidden", gap: 0 }}>
      <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 10 }}>
        <div className="row"><h2 style={{ fontSize: 18 }}>{callOf(k)}の今日の給食</h2><span className="chip c">献立のみ</span></div>
        {lunch.length ? <DishList lunch={lunch} /> : <p className="p" style={{ color: "var(--sub)" }}>この日の給食はありません。</p>}
        {snack.length > 0 && <span style={{ fontSize: 13, color: "var(--green-ink)" }}>おやつ：{snackLine(snack)}</span>}
        <div style={{ background: "var(--gray)", borderRadius: 12, padding: "10px 12px", fontSize: 13, lineHeight: 1.6 }}>3歳以上の「食べた量・残した食材」の記録は準備中です。献立と栄養価はご覧いただけます。</div>
        <Link className="btn sm ghost" href={href} style={{ alignSelf: "flex-start" }}>毎日の給食を見る</Link>
      </div>
    </section>
  );
}

/** その日の給食カード（朝：今日の給食／夜：明日の給食） */
export function MealOfDayCard({ k, label, title, date, lunch, snack }: { k: Kid; label: string; title: string; date: string | null; lunch: ResolvedDish[]; snack: ResolvedDish[] }) {
  const baby = k.type === "baby";
  return (
    <section className="card" style={{ gap: 8 }}>
      <span className="chip y" style={{ alignSelf: "flex-start" }}>{label}</span>
      <h2>{title}{date ? `（${md(date)}）` : ""}{baby && <span className="chip c" style={{ marginLeft: 6, fontSize: 11 }}>離乳食 {k.stage ?? ""}</span>}</h2>
      {lunch.length ? <DishList lunch={lunch} /> : <p className="p" style={{ color: "var(--sub)" }}>この日の給食の献立はまだ届いていません。</p>}
      {snack.length > 0 && <span style={{ fontSize: 13, color: "var(--green-ink)" }}>おやつ：{snackLine(snack)}</span>}
    </section>
  );
}

/** 食材チェックのカード（baby）。案Gの黒いカード（帯はホームで付ける） */
export function FoodCheckCard({ k, picked, total, last, href }: { k: Kid; picked: number; total: number; last: { label: string; date: string; reaction: string | null } | null; href: string }) {
  const stage = k.home_stage ?? k.stage ?? "";
  const pct = total ? Math.min(100, Math.round((picked / total) * 100)) : 0;
  return (
    <>
      <div className="gdark" aria-label={`${callOf(k)}の${stage}の食材チェック：${total}こ中${picked}こ`}>
        <span className="lab">{callOf(k)}・{stage}の食材</span>
        <span className="big" aria-hidden="true">{picked}<small> / {total}</small></span>
        <span className="gbar" aria-hidden="true" style={{ marginTop: 8 }}><i style={{ width: `${pct}%` }} /></span>
        {last && <span style={{ fontSize: 12, marginTop: 6 }}>最近おうちで試した：{last.label}（{md(last.date)}{last.reaction ? `・${last.reaction}` : ""}）</span>}
      </div>
      <Link className="btn ghost block" href={href} style={{ minHeight: 48 }}>おうちで試した食材を記録する</Link>
    </>
  );
}

/** 作り置きのバナー */
export function PlanBanner({ title, desc, href }: { title: string; desc: string; href: string }) {
  return (
    <Link className="banner" href={href}>
      <span className="chip k" style={{ alignSelf: "flex-start" }}>金曜のおとどけ</span>
      <span className="t">{title}</span>
      <span className="d">{desc}</span>
      <span className="btn sm" style={{ alignSelf: "flex-start" }}>プランを見る</span>
    </Link>
  );
}

/** おうちごはんのカード（recordable）。帯はホームで付ける */
export function HomeLogCard({ k, count, before, after, low, logHref, nutriHref }: {
  k: Kid; count: number; before: string | null; after: string | null; low: string | null; logHref: string; nutriHref: string;
}) {
  const hasPhoto = !!(before || after);
  return (
    <>
      <span className={`gpill${hasPhoto || count ? " g" : ""}`} style={{ alignSelf: "center" }}>{callOf(k)}・{hasPhoto ? "今夜の写真あり" : count ? `今日 ${count}品 記録` : "今日はまだ"}</span>
      <div className="grid2" style={{ gap: 10 }}>
        {([["食べる前", before], ["食べた後", after]] as const).map(([l, u]) => u
          // eslint-disable-next-line @next/next/no-img-element -- 署名付きURL
          ? <img key={l} src={u} alt={`夜ごはん（${l}）`} style={{ width: "100%", aspectRatio: "4/3", objectFit: "cover", borderRadius: 16, border: "2px solid var(--green)" }} />
          : <div key={l} className="photo" style={{ aspectRatio: "4/3", fontSize: 12, background: "#fff", border: "2px dashed var(--green)", borderRadius: 16 }}>{l}</div>)}
      </div>
      <p className="p" style={{ fontSize: 13, textAlign: "center" }}>
        {low ? <>この1週間は <b style={{ background: "var(--yellow)", padding: "0 6px" }}>{low}</b> が少なめです</> : "夜ごはんの写真と、園の記録を合わせて1週間の栄養をまとめます"}
      </p>
      <div className="grid2" style={{ gap: 10 }}><Link className="btn sm" href={logHref}>夜ごはんを写真で記録</Link><Link className="btn sm ghost" href={nutriHref}>栄養レポート</Link></div>
    </>
  );
}

/** お迎え前（今日の様子カードがないホーム用） */
export function PickupCard({ k, rec, href }: { k: Kid; rec: ParentRecord | null; href: string }) {
  return (
    <section className="card">
      <span className="chip y" style={{ alignSelf: "flex-start" }}>お迎え前 16:30</span>
      <h2>{callOf(k)}の今日</h2>
      <p className="p">{!rec ? "まだ園から配信されていません。" : rec.left.length ? `ほぼ完食。${rec.left.join("・")}を残しました。` : "ほぼ完食でした。"}</p>
      <Link className="btn sm ghost" href={href} style={{ alignSelf: "flex-start" }}>くわしく見る</Link>
    </section>
  );
}
