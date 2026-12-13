"use client";
import { useEffect, useRef, useState } from "react";
import { logEvent } from "@/lib/events";
import s from "@/components/parent/b/b.module.css";

const EN = "#1F7FB8", HOME = "#E8650A", REF = "#555", GRID = "#DDD", NONE = "#DDD";

/** 表示した子と栄養素の組み合わせが変わったら nutri_view を記録する */
export function NutriView({ familyId, facilityId, childId, nut }: { familyId: string; facilityId: string; childId: string; nut: string }) {
  const last = useRef("");
  useEffect(() => {
    const key = childId + nut;
    if (last.current === key) return;
    last.current = key;
    void logEvent("nutri_view", "parent", { family: familyId, child: childId, nut }, { family_id: familyId, facility_id: facilityId });
  }, [familyId, facilityId, childId, nut]);
  return null;
}

/** 上だけ角を丸めた棒（下は基準線に接して四角） */
function topRounded(x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h));
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}
/** 端ではみ出さないように、左寄せ・右寄せを切り替える */
const tipPos = (leftPct: number, topPct: number) => ({
  left: `${leftPct}%`, top: `${topPct}%`,
  transform: `translate(${leftPct > 65 ? "-100%" : leftPct < 35 ? "0" : "-50%"}, -100%)`,
});
const fmt = (v: number) => (v >= 100 ? String(Math.round(v)) : String(Math.round(v * 10) / 10));

/** 日ごとの積み上げ棒グラフ（園＋おうち）。記録のない日は棒を出さず「記録なし」の印だけ */
export function NutriChart({ days, target, name, unit }: {
  days: { label: string; date: string; en: number; home: number; recorded: boolean }[]; target: number; name: string; unit: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 340, H = 180, pl = 8, pr = 52, pt = 14, pb = 24, iw = W - pl - pr, ih = H - pt - pb;
  const max = Math.max(target * 1.3, ...days.map((d) => d.en + d.home)) || 1;
  const y = (v: number) => pt + ih - (v / max) * ih;
  const band = iw / days.length;
  const bw = Math.min(24, Math.max(4, band - 2));
  const step = days.length > 7 ? 5 : 1;
  const recorded = days.filter((d) => d.recorded);
  const aria = `日ごとの${name}（${unit}）。1日の目安は${target}${unit}。` +
    (recorded.length ? recorded.map((d) => `${d.label} 園${fmt(d.en)}・おうち${fmt(d.home)}`).join("、") : "記録のある日はありません");
  const h = hover != null ? days[hover] : null;

  return (
    <>
      <div className={s.chartWrap}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={aria} onMouseLeave={() => setHover(null)}>
          <line x1={pl} x2={W - pr} y1={pt + ih} y2={pt + ih} stroke={GRID} strokeWidth={1} />
          {days.map((d, i) => {
            const cx = pl + i * band + band / 2, x = cx - bw / 2;
            const showLabel = (days.length - 1 - i) % step === 0;
            const eTop = y(d.en), hTop = y(d.en + d.home);
            const enH = pt + ih - eTop;
            const homeH = Math.max(0, eTop - hTop - (d.en > 0 ? 2 : 0));
            const dim = hover != null && hover !== i ? 0.45 : 1;
            return (
              <g key={d.date} opacity={dim}>
                {d.recorded ? (
                  <>
                    {d.en > 0 && <path d={d.home > 0 ? `M${x},${pt + ih}V${eTop}H${x + bw}V${pt + ih}Z` : topRounded(x, eTop, bw, enH, 4)} fill={EN} />}
                    {d.home > 0 && <path d={topRounded(x, hTop, bw, homeH, 4)} fill={HOME} />}
                  </>
                ) : (
                  <rect x={x} y={pt + ih - 3} width={bw} height={3} fill={NONE} rx={1} />
                )}
                {showLabel && <text x={cx} y={H - 8} fontSize={10} fill="#555" textAnchor="middle">{d.label}</text>}
                {/* ホバー・タップの当たり判定（棒より大きく） */}
                <rect x={pl + i * band} y={pt} width={band} height={ih} fill="transparent"
                  onMouseEnter={() => setHover(i)} onClick={() => setHover(hover === i ? null : i)} />
              </g>
            );
          })}
          <line x1={pl} x2={W - pr} y1={y(target)} y2={y(target)} stroke={REF} strokeWidth={1.5} strokeDasharray="6 4" pointerEvents="none" />
          <text x={W - pr + 4} y={y(target) - 2} fontSize={10} fill="#555">目安</text>
          <text x={W - pr + 4} y={y(target) + 10} fontSize={10} fill="#555">{fmt(target)}{unit}</text>
        </svg>
        {h && (
          <div className={s.tip} role="status" style={tipPos(((pl + (hover! + 0.5) * band) / W) * 100, (Math.min(y(h.en + h.home), y(target)) / H) * 100)}>
            <b>{h.label}</b><br />
            {h.recorded ? <>園 {fmt(h.en)}{unit}・おうち {fmt(h.home)}{unit}<br />合計 {fmt(h.en + h.home)}{unit}</> : "記録なし"}
          </div>
        )}
      </div>
      <details className={s.details}>
        <summary>表で見る</summary>
        <table className={s.table}>
          <thead><tr><th scope="col">日付</th><th scope="col">園</th><th scope="col">おうち</th><th scope="col">合計（{unit}）</th></tr></thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.date}>
                <td>{d.label}</td>
                {d.recorded ? <><td>{fmt(d.en)}</td><td>{fmt(d.home)}</td><td>{fmt(d.en + d.home)}</td></> : <td colSpan={3} style={{ color: "#666" }}>記録なし</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}
