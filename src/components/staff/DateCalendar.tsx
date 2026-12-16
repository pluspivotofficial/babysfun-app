"use client";
import { useEffect } from "react";
import { parseDay } from "@/lib/dates";
import s from "./staff.module.css";

const WD = ["日", "月", "火", "水", "木", "金", "土"];

interface Props {
  date: string;
  range: { from: string; to: string; today: string; menuDates: string[] };
  onPick: (d: string) => void;
  onClose: () => void;
}

/** 入力する日をカレンダーで選ぶ（今日の前後30日）。献立がある日に印を付ける */
export default function DateCalendar({ date, range, onPick, onClose }: Props) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  const menu = new Set(range.menuDates);
  // 範囲にかかる月を並べる
  const months: { y: number; m: number }[] = [];
  const a = parseDay(range.from), b = parseDay(range.to);
  for (let y = a.getFullYear(), m = a.getMonth(); y < b.getFullYear() || (y === b.getFullYear() && m <= b.getMonth()); m === 11 ? (y++, m = 0) : m++) months.push({ y, m });

  return (
    <div className={s.sheetBg} onClick={onClose}>
      <div className={s.sheet} role="dialog" aria-modal="true" aria-labelledby="calTitle" onClick={(e) => e.stopPropagation()}>
        <div className={s.sheetHead}>
          <h2 id="calTitle" className={s.h2}>入力する日を選ぶ</h2>
          <button className={`${s.ghost} ${s.small}`} onClick={onClose}>閉じる</button>
        </div>
        <p className={s.calNote}>
          今日の前後30日から選べます。<span className={s.calDotSample} aria-hidden="true" />は献立がある日です。
          {date !== range.today && <> <button className={s.calToday} onClick={() => onPick(range.today)}>今日にもどる</button></>}
        </p>
        {months.map(({ y, m }) => {
          const first = new Date(y, m, 1);
          const days = new Date(y, m + 1, 0).getDate();
          const cells: (string | null)[] = Array.from({ length: first.getDay() }, () => null);
          for (let d = 1; d <= days; d++) cells.push(`${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
          return (
            <section key={`${y}-${m}`} className={s.calMonth} aria-label={`${y}年${m + 1}月`}>
              <h3 className={s.calTitle}>{y}年{m + 1}月</h3>
              <div className={s.calGrid}>
                {WD.map((w, i) => <span key={w} className={`${s.calWd} ${i === 0 ? s.calSun : i === 6 ? s.calSat : ""}`}>{w}</span>)}
                {cells.map((d, i) => {
                  if (!d) return <span key={`e${i}`} />;
                  const inRange = d >= range.from && d <= range.to;
                  const dayNum = Number(d.slice(8));
                  const wd = parseDay(d).getDay();
                  const cls = [s.calDay, d === date ? s.calSel : "", d === range.today ? s.calTodayCell : "", wd === 0 ? s.calSun : wd === 6 ? s.calSat : ""].join(" ");
                  return (
                    <button key={d} type="button" className={cls} disabled={!inRange} aria-pressed={d === date}
                      aria-label={`${m + 1}月${dayNum}日${d === range.today ? "（今日）" : ""}${menu.has(d) ? "・献立あり" : ""}`}
                      onClick={() => onPick(d)}>
                      {dayNum}
                      {menu.has(d) && <span className={s.calDot} aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

