// ホーム・今日の園ごはんで使うカード（サーバーコンポーネント）。見た目は試作 prototype/index.html と同じ
import Link from "next/link";
import { IconChev } from "@/components/icons";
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

/** 今日の様子カード（todaySimple） */
export function TodaySimple({ k, rec, compact, href }: { k: Kid; rec: ParentRecord | null; compact?: boolean; href: string }) {
  const call = callOf(k);
  return (
    <section className="card" style={{ gap: 12, border: "3px solid var(--yellow)" }} aria-label={`${call}の今日の食べた量と残した食材`}>
      <span className="eyebrow l" aria-hidden="true">Today</span>
      <div className="row" style={{ alignItems: "flex-start", gap: 8 }}>
        <h2 style={{ fontSize: 19, lineHeight: 1.4 }}>{call}の今日<span style={{ display: "block", fontSize: 13, fontWeight: 500, color: "var(--sub)" }}>食べた量・残した食材</span></h2>
        <RecBadge rec={rec} />
      </div>
      {!rec ? <NotSent compact={compact} /> : (
        <>
          {rec.left.length ? (
            <div style={{ background: "var(--orange-bg)", borderRadius: 14, padding: "12px 14px", display: "flex", flexDirection: "column", gap: 8 }}>
              <b style={{ fontSize: 13, color: "#8A3A00" }}>残した食材</b>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{rec.left.map((l) => <span key={l} style={{ background: "#fff", border: "2px solid var(--orange)", borderRadius: 999, padding: "6px 16px", fontSize: 18, fontWeight: 700 }}>{l}</span>)}</div>
            </div>
          ) : rec.allEaten ? (
            <div style={{ background: "var(--green-bg)", borderRadius: 14, padding: "12px 14px", fontSize: 17, fontWeight: 700, color: "#2E5216" }}>今日は全部食べました</div>
          ) : (
            <div style={{ background: "var(--gray)", borderRadius: 14, padding: "12px 14px", fontSize: 15, fontWeight: 700, color: "var(--sub2)" }}>残した食材の記録はありません</div>
          )}
          <div style={{ display: "flex", flexDirection: "column" }}>
            {rec.rows.map((r, i) => (
              <div key={i} className="row" style={{ borderTop: "1px solid var(--gray)", padding: "10px 0", gap: 8, alignItems: "center" }}>
                <span style={{ minWidth: 0, fontSize: 16, lineHeight: 1.4 }}>{r.name.replace("おやつ：", "おやつ・")}{r.reason && <span style={{ display: "block", fontSize: 12, color: "var(--sub)" }}>理由：{r.reason}</span>}</span>
                <span style={{ display: "flex", gap: 8, alignItems: "center", flexShrink: 0 }}><Meter a={r.amount} /><b style={{ fontSize: 16, minWidth: 64, textAlign: "right" }}>{r.amount.replace("（おかわり）", "")}</b></span>
              </div>
            ))}
          </div>
          {rec.photoUrl && <PhotoBox url={rec.photoUrl} alt={`${call}の今日の給食（食べ終わったあと）`} label={k.type === "baby" ? "離乳食の写真（園から配信）" : "給食の写真（園から配信）"} height={rec.photoUrl ? (compact ? 140 : 180) : compact ? 110 : 140} />}
        </>
      )}
      <Link className="btn sm ghost" href={href} style={{ alignSelf: "flex-start" }}>くわしく見る</Link>
    </section>
  );
}

export interface TonightInfo { name: string; time: string; reason: string }

/** 今夜の1品（小） */
export function TonightSmall({ t, href }: { t: TonightInfo; href: string }) {
  return (
    <Link className="card" href={href} style={{ flexDirection: "row", alignItems: "center", gap: 12, textDecoration: "none", background: "var(--green-bg)", boxShadow: "none" }}>
      <span className="photo" style={{ width: 60, height: 60, flexShrink: 0, background: "#fff" }}>写真</span>
      <span style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1 }}><span style={{ fontSize: 12, fontWeight: 700, color: "var(--green-ink)" }}>今夜の1品・{t.time}</span><b style={{ fontSize: 16 }}>{t.name}</b></span>
      <IconChev />
    </Link>
  );
}

/** 今夜の1品（大） */
export function TonightBig({ t, href }: { t: TonightInfo; href: string }) {
  return (
    <Link className="card" href={href} style={{ gap: 10, textDecoration: "none" }}>
      <span className="row"><span style={{ fontSize: 12, fontWeight: 700, color: "var(--green-ink)" }}>今夜の1品</span><span className="chip c">{t.time}・取り分け付き</span></span>
      <span style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <span className="photo" style={{ width: 72, height: 72, flexShrink: 0 }}>写真</span>
        <span style={{ display: "flex", flexDirection: "column", gap: 4 }}><b style={{ fontSize: 16 }}>{t.name}</b><span style={{ fontSize: 12, lineHeight: 1.6, color: "var(--sub2)" }}>{t.reason}</span></span>
      </span>
      <span style={{ fontSize: 13, fontWeight: 700, textDecoration: "underline" }}>作り方を見る</span>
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

/** 食材チェックのカード（baby） */
export function FoodCheckCard({ k, picked, total, last, href }: { k: Kid; picked: number; total: number; last: { label: string; date: string; reaction: string | null } | null; href: string }) {
  const stage = k.home_stage ?? k.stage ?? "";
  return (
    <section className="card" style={{ gap: 10, border: "3px solid var(--orange)" }}>
      <span className="eyebrow l" aria-hidden="true">Food check</span>
      <h2 style={{ fontSize: 16 }}>{callOf(k)}の食材チェック</h2>
      <div style={{ background: "var(--cream)", borderRadius: 14, padding: "12px 14px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <b style={{ fontSize: 15 }}>{stage}の食材チェック</b>
        <b style={{ fontSize: 26, lineHeight: 1, color: "var(--orange)" }}>{picked}<span style={{ fontSize: 15, color: "var(--sub2)" }}> / {total}</span></b>
      </div>
      {last && <span className="muted">最近試した食材：{last.label}（{md(last.date)}{last.reaction ? `・${last.reaction}` : ""}）</span>}
      <Link className="btn sm" href={href} style={{ alignSelf: "flex-start" }}>おうちで試した食材を記録する</Link>
    </section>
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

/** おうちごはんのカード（recordable） */
export function HomeLogCard({ k, count, before, after, low, logHref, nutriHref }: {
  k: Kid; count: number; before: string | null; after: string | null; low: string | null; logHref: string; nutriHref: string;
}) {
  const hasPhoto = !!(before || after);
  return (
    <section className="card" style={{ gap: 10 }}>
      <span className="eyebrow l" aria-hidden="true">Home</span>
      <div className="row"><h2 style={{ fontSize: 16 }}>{callOf(k)}のおうちごはん</h2><span className={`chip${hasPhoto || count ? " ok" : ""}`}>{hasPhoto ? "今夜の写真あり" : count ? `今日 ${count}品 記録` : "今日はまだ"}</span></div>
      {hasPhoto && (
        <div className="grid2" style={{ gap: 8 }}>
          {([["食べる前", before], ["食べた後", after]] as const).map(([l, u]) => u
            // eslint-disable-next-line @next/next/no-img-element -- 署名付きURL
            ? <img key={l} src={u} alt={`夜ごはん（${l}）`} style={{ width: "100%", aspectRatio: "4/3", objectFit: "cover", borderRadius: 10 }} />
            : <div key={l} className="photo" style={{ aspectRatio: "4/3", fontSize: 12 }}>{l}<br />まだ</div>)}
        </div>
      )}
      <p className="p" style={{ fontSize: 13, color: "var(--sub2)", margin: 0 }}>
        夜ごはんの写真（食べる前・食べた後）を残せます。園の記録と合わせて、1週間の栄養もまとめます。{low && <>この1週間は<b>{low}</b>が少なめです。</>}
      </p>
      <div className="grid2" style={{ gap: 8 }}><Link className="btn sm" href={logHref}>夜ごはんを写真で記録</Link><Link className="btn sm ghost" href={nutriHref}>栄養レポート</Link></div>
    </section>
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
