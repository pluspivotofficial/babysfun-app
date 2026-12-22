// 保育士が AI の推定を直したときに、直した内容に合わせて「ひとこと」を作り直す（AI を呼ばずにその場で作る）

export interface CmtDish { name: string; amount: string | null; left: string[] }

const isDrink = (n: string) => /牛乳|ミルク|お茶|麦茶|豆乳|ジュース/.test(n);

function phrase(d: CmtDish): string {
  const n = d.name;
  const left = d.left.length ? `${d.left.join("・")}を` : "";
  const drink = isDrink(n);
  switch (d.amount) {
    case "おかわり": return `${n}はおかわりしました`;
    case "完食": return drink ? `${n}は全部飲みました` : `${n}はきれいに食べました`;
    case "ほぼ完食": return left ? `${n}は${left}少し残しましたが、ほとんど食べました` : `${n}はほとんど食べました`;
    case "半分": return left ? `${n}は${left}残して、半分ほど${drink ? "飲みました" : "食べました"}` : `${n}は半分ほど${drink ? "飲みました" : "食べました"}`;
    case "少し": return left ? `${n}は${left}残して、少しだけ${drink ? "飲みました" : "食べました"}` : `${n}は少しだけ${drink ? "飲みました" : "食べました"}`;
    case "食べず": return drink ? `${n}は今日は飲みませんでした` : `${n}は今日は食べませんでした`;
    default: return "";
  }
}

/** 直した量・残した食材から、保護者へのひとこと（1〜2文、です・ます調）を作る */
export function commentFor(mealName: string, dishes: CmtDish[]): string {
  const ds = dishes.filter((d) => d.amount);
  if (!ds.length) return "";
  const full = (a: string | null) => a === "完食" || a === "おかわり";
  if (ds.every((d) => full(d.amount))) {
    return ds.length === 1 ? `${phrase(ds[0])}。おいしく食べられてよかったです。` : `${mealName}は全部きれいに食べました。おいしく食べられてよかったです。`;
  }
  // 残しのある料理を先に、多く残した順に。完食の料理はまとめて触れる
  const order: Record<string, number> = { 食べず: 0, 少し: 1, 半分: 2, ほぼ完食: 3 };
  const notFull = ds.filter((d) => !full(d.amount)).sort((a, b) => (order[a.amount!] ?? 9) - (order[b.amount!] ?? 9));
  const fullOnes = ds.filter((d) => full(d.amount));
  const first = notFull.slice(0, 2).map(phrase).join("。");
  const rest = fullOnes.length ? `${fullOnes.slice(0, 2).map((d) => d.name).join("・")}はきれいに${fullOnes.every((d) => isDrink(d.name)) ? "飲みました" : "食べました"}。` : "";
  const low = notFull.some((d) => d.amount === "食べず" || d.amount === "少し" || d.amount === "半分");
  const close = low ? "ご家庭でも様子を見ていただけると助かります。" : "よく食べていました。";
  return `${first}。${rest || close}`;
}
