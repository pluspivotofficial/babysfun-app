// 日付はすべて日本時間で扱う
const TZ = "Asia/Tokyo";
const WD = ["日", "月", "火", "水", "木", "金", "土"];

/** 今日（JST）の YYYY-MM-DD */
export function todayJST(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
export function nowTimeJST(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("ja-JP", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(now);
}
export const parseDay = (d: string) => new Date(d + "T00:00:00");
export const fmtDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export function addDays(d: string, n: number): string { const x = parseDay(d); x.setDate(x.getDate() + n); return fmtDay(x); }
export const dow = (d: string) => WD[parseDay(d).getDay()];
/** 11月10日（火） */
export const dateLabel = (d: string) => { const x = parseDay(d); return `${x.getMonth() + 1}月${x.getDate()}日（${dow(d)}）`; };
/** 11/10 */
export const md = (d: string) => { const x = parseDay(d); return `${x.getMonth() + 1}/${x.getDate()}`; };
/** その週の月曜日 */
export function mondayOf(d: string): string { const x = parseDay(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return fmtDay(x); }
/** HH:MM（タイムスタンプから、JST） */
export function timeOf(iso: string | null | undefined): string {
  if (!iso) return "";
  return nowTimeJST(new Date(iso));
}
/** ?date=YYYY-MM-DD があればそれ、なければ今日。デモ・確認用 */
export function pickDate(param: string | string[] | undefined): string {
  const v = Array.isArray(param) ? param[0] : param;
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : todayJST();
}
