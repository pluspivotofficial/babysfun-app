// 生年月・提供日の読み取り（§5.3）

const z = (n: number) => String(n).padStart(2, "0");
const toHalf = (s: string) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[／]/g, "/").replace(/[－ー]/g, "-").trim();

/** 生年月 → "YYYY-MM"（読めなければ null）。後ろに日があっても年月だけ使う */
export function parseMonth(raw: string | null | undefined): string | null {
  const s = toHalf(raw ?? "");
  if (!s) return null;
  let y: number, m: number;
  let r = s.match(/^(\d{4})\s*[/.\-年]\s*(\d{1,2})\s*(?:月)?(?:\s*[/.\-]?\s*\d{1,2}\s*日?)?$/);
  if (r) { y = +r[1]; m = +r[2]; }
  else if ((r = s.match(/^(\d{4})(\d{2})(\d{2})?$/))) { y = +r[1]; m = +r[2]; }
  else return null;
  if (m < 1 || m > 12 || y < 1900 || y > 2100) return null;
  return `${y}-${z(m)}`;
}

/** 提供日 → "YYYY-MM-DD"（実在する日付だけ） */
export function parseDate(raw: string | null | undefined): string | null {
  const s = toHalf(raw ?? "");
  let r = s.match(/^(\d{4})\s*[/.\-年]\s*(\d{1,2})\s*[/.\-月]\s*(\d{1,2})\s*日?$/);
  if (!r) r = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (!r) return null;
  const y = +r[1], m = +r[2], d = +r[3];
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${z(m)}-${z(d)}`;
}

/** 生年月（YYYY-MM）から基準日（YYYY-MM-DD）までの月齢。1日生まれとみなす */
export function monthsBetween(ym: string, today: string): number {
  const [y, m] = ym.split("-").map(Number);
  const [ty, tm] = today.split("-").map(Number);
  return (ty - y) * 12 + (tm - m);
}

/** 12ヶ月未満「Nヶ月」、ちょうど「N歳」、他「N歳Mヶ月」 */
export function ageLabelOf(months: number): string {
  if (months < 12) return `${months}ヶ月`;
  const y = Math.floor(months / 12), r = months % 12;
  return r ? `${y}歳${r}ヶ月` : `${y}歳`;
}
