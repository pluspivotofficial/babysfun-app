// 作り置き・買い物・今夜の1品・園のレシピの計算（純粋関数。docs/spec/parent.md §4.6〜4.8）
import { foodOK, type Food, type NutChild } from "@/lib/domain/nutrition";

const WD = ["日", "月", "火", "水", "木", "金", "土"];
function shift(d: string, n: number): string {
  const x = new Date(d + "T00:00:00Z");
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}
const wday = (d: string) => new Date(d + "T00:00:00Z").getUTCDay();
export const mdw = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}（${WD[wday(d)]}）`;
export const mdOnly = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

export interface PlanDates {
  friday: string;    // カット食材セットのお届け日（作る週末の前の金曜）
  sat: string; sun: string;   // 作る日
  weekStart: string; weekEnd: string; // 食べる週（月〜土）。買い物チェックのキーにも使う
}
/**
 * 次の週末に作って、その次の週（月〜土）に食べる。お届けはその週末の前の金曜。
 * 土曜（お届け日を過ぎている）なら、次の週末にする。
 */
export function planDates(today: string): PlanDates {
  let sat = shift(today, (6 - wday(today) + 7) % 7);
  if (shift(sat, -1) < today) sat = shift(sat, 7);
  return { friday: shift(sat, -1), sat, sun: shift(sat, 1), weekStart: shift(sat, 2), weekEnd: shift(sat, 7) };
}
/** 「12/19（土）・20（日）に作って、来週 12/21〜26 の夕ごはんに。」 */
export function planLead(p: PlanDates): string {
  const sunDay = Number(p.sun.slice(8, 10));
  const endLabel = p.weekEnd.slice(5, 7) === p.weekStart.slice(5, 7) ? String(Number(p.weekEnd.slice(8, 10))) : mdOnly(p.weekEnd);
  return `${mdw(p.sat)}・${p.sun.slice(5, 7) === p.sat.slice(5, 7) ? sunDay : mdOnly(p.sun)}（日）に作って、来週 ${mdOnly(p.weekStart)}〜${endLabel} の夕ごはんに。`;
}

export type PlanMode = "full" | "light";

/** カット食材セットの価格（テスト用の仮価格） */
export function setPrice(mode: PlanMode, ppl: number) {
  const light = mode === "light";
  const price = light ? 1280 + 300 * ppl : 1980 + 600 * ppl;
  const meals = ppl * (light ? 2 : 3);
  return { price, meals, perMeal: Math.round(price / meals), days: light ? 2 : 3 };
}

/** 園のレシピの材料を家族の人数で（baby は含めない）。row = [名前, 乳児g, 幼児g, 職員g] */
export function enrecAmount(row: [string, number, number, number], n: { infant: number; toddler: number; adults: number }): number {
  return Math.round((row[1] * n.infant + row[2] * n.toddler + row[3] * n.adults) * 10) / 10;
}

// ---- 作り置きの料理（アレルギーで差し替え） ----
export interface PlanDish { name: string; en?: boolean; kind: string; time: string; keep: string; go?: string; swapped?: string }
interface PlanDef extends PlanDish { al: string[]; alt?: Omit<PlanDish, "kind" | "time" | "keep"> & { al: string[] } }
const PLAN_DEFS: PlanDef[] = [
  { name: "鶏そぼろ", en: true, kind: "主菜", time: "15分", keep: "冷蔵4日", go: "recipe", al: ["鶏肉"], alt: { name: "豚そぼろ", al: ["豚肉"] } },
  { name: "さばの味噌煮", kind: "主菜", time: "20分", keep: "冷蔵3日", al: ["さば", "大豆"], alt: { name: "鶏ささみのやわらか煮", al: ["鶏肉"] } },
  { name: "ひじきと大豆の煮もの", kind: "副菜", time: "20分", keep: "冷蔵4日", al: ["大豆"], alt: { name: "ひじきとにんじんの煮もの", al: [] } },
  { name: "にんじんしりしり", kind: "副菜", time: "10分", keep: "冷蔵3日", al: ["卵"], alt: { name: "にんじんしりしり（卵なし）", al: [] } },
  { name: "里いもの煮っころがし", kind: "副菜", time: "20分", keep: "冷蔵3日", al: [] },
];
/** しっかり5品／軽く2品（1品目と3品目）。家族のアレルギーに当たる料理は差し替える（卵 → しりしりは卵なし） */
export function planDishes(mode: PlanMode, familyAllergies: string[]): PlanDish[] {
  const hit = (al: string[]) => al.some((a) => familyAllergies.includes(a));
  const all = PLAN_DEFS.map(({ al, alt, ...d }) => {
    if (!hit(al)) return d;
    if (alt && !hit(alt.al)) return { ...d, name: alt.name, en: false, go: undefined, swapped: d.name };
    return null; // 差し替えも食べられないときは出さない
  });
  const picked = mode === "light" ? [all[0], all[2]] : all;
  return picked.filter((d): d is PlanDish => !!d);
}

/** 来週の献立の主なたんぱく源・調理法のうち少ないものを「おうちで補うもの」にする（例：魚・大豆／煮もの） */
const PROTEINS = ["魚", "大豆製品", "鶏", "豚"];
const METHODS = ["煮もの", "焼きもの", "蒸しもの", "炒めもの", "揚げもの"];
const PLABEL: Record<string, string> = { 魚: "魚", 大豆製品: "大豆", 鶏: "鶏肉", 豚: "豚肉" };
export function supplement(days: { protein: string | null; method: string | null }[]): { text: string; detail: string } | null {
  if (!days.length) return null;
  const count = (list: string[], key: "protein" | "method") =>
    list.map((v, i) => ({ v, i, n: days.filter((d) => d[key] === v).length })).sort((a, b) => a.n - b.n || a.i - b.i);
  const ps = count(PROTEINS, "protein"), ms = count(METHODS, "method");
  const pick = ps.filter((p) => p.n <= ps[1].n).slice(0, 2).sort((a, b) => a.i - b.i).map((p) => PLABEL[p.v]);
  const m = ms[0].v;
  const top = [...ps].sort((a, b) => b.n - a.n || a.i - b.i).filter((p) => p.n >= 2 && !pick.includes(PLABEL[p.v])).slice(0, 2).map((p) => PLABEL[p.v]);
  return { text: `${pick.join("・")}／${m}`, detail: top.length ? `来週の園ごはんは${top.join("・")}が中心です。` : "" };
}

// ---- 取り分け（§4.7） ----
export interface KidLite { call: string; type: "baby" | "infant" | "toddler"; stage: string | null; age: string; allergies: string[] }

/** レシピ（鶏そぼろ）の取り分け。stage はおうちの段階 */
export function howFor(k: KidLite | null): { when: string; how: string } {
  if (!k) return { when: "仕上げのあとに", how: "お皿に取ったあと、好みでしょうゆや七味を足してください。子どもと同じ鍋のままで大丈夫です。" };
  if (k.type === "toddler") return { when: "そのまま", how: `${k.call}は園と同じ味付けなので、そのまま取り分けてOK。ごはんにのせて、そぼろ丼にすると食べやすくなります。` };
  if (k.type === "infant") return { when: "仕上げの前に", how: `${k.call}は園の1〜2歳と同じく、幼児の8割の量が目安。ひき肉が固まりやすいので、お湯を少し足してしっとりさせます。` };
  const st = k.stage === "中期" ? "舌でつぶせるやわらかさに。すりつぶしてとろみをつけ" : k.stage === "完了期" ? "歯ぐきでかめるやわらかさに。1cm角くらいにして、手づかみしやすい形に。" : "園の後期食と同じ大きさに刻み、おかゆに混ぜるのがおすすめ。";
  return { when: "味付けの前に", how: `${k.call}（${k.age}・${k.stage ?? ""}）は、調味料を入れる前に取り分け、だしで煮てとろみをつけます。${st}${k.allergies.length ? k.allergies.join("・") + "は使っていません。" : ""}` };
}

// ---- 今夜の1品の候補とすすめ方 ----
export interface TonightDish {
  id: string; name: string; time: string; kind: string;
  protein: "魚" | "鶏" | "豚" | "大豆製品";
  uses: string[];                 // 使う食材（園の「残した食材」と照らし合わせる名前）
  allergens: string[];            // 家族のアレルギーに当たれば出さない
  babyFoods: string[];            // 離乳食の分に使う foods の id（baby の段階で foodOK であること）
  logFoods: string[];             // 「今夜の1品を記録」で記録する foods の id
  leftHow: string;                // 残した食材を使うときの理由の文
  how: { adult: string; toddler: string; infant: string; babyLate: string; baby: string };
  ing: [string, string][];
  steps: string[];
}
export const TONIGHT_DISHES: TonightDish[] = [
  {
    id: "salmon-carrot", name: "鮭とにんじんのまぜごはん", time: "15分", kind: "主食", protein: "魚",
    uses: ["にんじん", "鮭"], allergens: ["さけ"], babyFoods: ["salmon", "carrot", "kayu"], logFoods: ["rice", "salmon", "carrot"],
    leftHow: "細かく刻んでごはんに混ぜました",
    how: {
      adult: "しょうゆ・いりごまを足して、大人の味に。",
      toddler: "そのまま取り分けてOK。おにぎりにすると食べやすい。",
      infant: "鮭の骨と皮を取り、少し小さめにほぐして。",
      babyLate: "味付けの前に取り分け、ほぐした鮭とやわらかいにんじんを軟飯に混ぜて小さなおにぎりに（{stage}）。",
      baby: "味付けの前に、鮭とにんじんを取り分け、すりつぶしておかゆに混ぜて（{stage}）。",
    },
    ing: [["生鮭（切り身）", "2切れ"], ["にんじん", "1/2本"], ["ごはん", "2合分"], ["しょうゆ", "小さじ1"], ["大人用：いりごま・しょうゆ", "適量"]],
    steps: ["にんじんはみじん切りにして、耐熱皿でラップをかけてレンジで2分。", "鮭を焼いて骨と皮を取り、ほぐす。ここで離乳食の分を取り分ける。", "ごはんに鮭・にんじん・しょうゆを混ぜて完成。"],
  },
  {
    id: "tofu-pumpkin", name: "豆腐とかぼちゃのやわらか煮", time: "15分", kind: "主菜", protein: "大豆製品",
    uses: ["かぼちゃ", "豆腐"], allergens: ["大豆"], babyFoods: ["tofu", "pumpkin", "carrot"], logFoods: ["tofu", "pumpkin", "carrot"],
    leftHow: "やわらかく煮て甘みを出しました",
    how: {
      adult: "しょうゆを少し足して、七味やしょうがで大人の味に。",
      toddler: "そのまま取り分けてOK。ごはんにかけても食べやすい。",
      infant: "かぼちゃの皮を取り、ひと口大に切って。",
      babyLate: "味付けの前に取り分け、1cm角くらいにして手づかみしやすく（{stage}）。",
      baby: "味付けの前に取り分け、豆腐とかぼちゃをつぶしてとろとろに（{stage}）。",
    },
    ing: [["絹ごし豆腐", "1丁"], ["かぼちゃ", "1/8個"], ["にんじん", "1/3本"], ["だし", "300ml"], ["しょうゆ・みりん", "各小さじ2"], ["片栗粉", "小さじ1"]],
    steps: ["かぼちゃ・にんじんは小さめに切り、だしでやわらかく煮る。", "豆腐を加えて温め、ここで離乳食の分を取り分ける。", "しょうゆ・みりんで味をつけ、水溶き片栗粉でとろみをつける。"],
  },
  {
    id: "chicken-komatsuna", name: "鶏ささみと小松菜のおじや", time: "15分", kind: "主食", protein: "鶏",
    uses: ["小松菜", "ほうれん草", "鶏肉"], allergens: ["鶏肉"], babyFoods: ["chicken", "komatsuna", "kayu"], logFoods: ["rice", "chicken", "komatsuna"],
    leftHow: "細かく刻んでおじやに入れました",
    how: {
      adult: "みそやしょうゆを足して、大人の味に。",
      toddler: "そのまま取り分けてOK。少し冷ましてから。",
      infant: "ささみを細かくほぐして、やわらかめに。",
      babyLate: "味付けの前に取り分け、ごはんをやわらかく煮て軟飯くらいに（{stage}）。",
      baby: "味付けの前に取り分け、ささみと小松菜をすりつぶしておかゆに混ぜて（{stage}）。",
    },
    ing: [["鶏ささみ", "2本"], ["小松菜", "1/2束"], ["にんじん", "1/3本"], ["ごはん", "1.5合分"], ["だし", "600ml"], ["しょうゆ", "小さじ1"]],
    steps: ["にんじんはみじん切り、小松菜は細かく刻む。ささみは筋を取る。", "だしでささみと野菜を煮て、ささみをほぐす。ここで離乳食の分を取り分ける。", "ごはんを加えてやわらかく煮て、しょうゆで味をととのえる。"],
  },
  {
    id: "pork-broccoli", name: "豚肉とブロッコリーのうま煮", time: "20分", kind: "主菜", protein: "豚",
    uses: ["ブロッコリー", "豚肉"], allergens: ["豚肉"], babyFoods: ["pork", "broccoli"], logFoods: ["pork", "broccoli"],
    leftHow: "小さく切ってやわらかく煮ました",
    how: {
      adult: "しょうゆとしょうがを足して、大人の味に。",
      toddler: "そのまま取り分けてOK。ごはんにのせると食べやすい。",
      infant: "豚肉を細かく刻み、ブロッコリーは穂先だけに。",
      babyLate: "味付けの前に取り分け、豚肉は細かく刻み、ブロッコリーは穂先をやわらかく（{stage}）。",
      baby: "味付けの前に取り分け、すりつぶしておかゆに混ぜて（{stage}）。",
    },
    ing: [["豚ひき肉（または薄切り）", "200g"], ["ブロッコリー", "1/2株"], ["にんじん", "1/3本"], ["だし", "200ml"], ["しょうゆ・みりん", "各小さじ2"], ["片栗粉", "小さじ1"]],
    steps: ["ブロッコリーは小房に分け、にんじんは薄切りにしてやわらかくゆでる。", "豚肉をだしで煮て火を通し、ここで離乳食の分を取り分ける。", "野菜を加えてしょうゆ・みりんで味をつけ、水溶き片栗粉でとろみをつける。"],
  },
];

const PROTEIN_NAME: Record<string, string> = { 魚: "魚", 鶏: "鶏肉", 豚: "豚肉", 大豆製品: "大豆製品" };

export interface TonightPick { dish: TonightDish; reason: string; leftKids: string[] }
/**
 * §4.7 のすすめ方：
 * 1) 家族全員のアレルギーに当たる料理は出さない
 * 2) baby がいれば、離乳食の分の食材がその子の段階（おうちの段階）で foodOK なものだけ
 * 3) 園で残した食材を使う料理を優先（+3）、今日の昼のたんぱく源と違うものを優先（+2）
 * 同点なら日付で順番を回す（毎日同じにならないように）。
 */
export function pickTonight(input: {
  date: string;
  kids: (KidLite & { recordable: boolean })[];
  familyAllergies: string[];
  lunchProtein: string | null;
  left: { call: string; foods: string[] }[];   // 子どもごとの、今日園で残した食材
  foods: Pick<Food, "id" | "al" | "stage">[];
}): TonightPick | null {
  const babies = input.kids.filter((k) => k.type === "baby");
  const findFood = (id: string) => input.foods.find((f) => f.id === id);
  const ok = TONIGHT_DISHES.filter((d) =>
    !d.allergens.some((a) => input.familyAllergies.includes(a)) &&
    babies.every((b) => d.babyFoods.every((id) => { const f = findFood(id); return !f || foodOK(b as NutChild, f); })));
  if (!ok.length) return null;
  const seed = Number(input.date.replaceAll("-", "")) % ok.length;
  const scored = ok.map((d, i) => {
    const leftKids = input.left.filter((l) => l.foods.some((f) => d.uses.includes(f)));
    const usedLeft = [...new Set(input.left.flatMap((l) => l.foods.filter((f) => d.uses.includes(f))))];
    const score = (leftKids.length ? 3 : 0) + (input.lunchProtein && d.protein !== input.lunchProtein ? 2 : 0);
    return { d, i, leftKids, usedLeft, score, order: (i - seed + ok.length) % ok.length };
  }).sort((a, b) => b.score - a.score || a.order - b.order);
  const top = scored[0];
  let reason = top.leftKids.length
    ? `${top.leftKids.map((l) => l.call).join("・")}が園で${top.usedLeft.join("・")}を残したので、${top.d.leftHow}。`
    : "園で食べた野菜をおうちでも。";
  if (input.lunchProtein && input.lunchProtein !== top.d.protein && PROTEIN_NAME[input.lunchProtein]) {
    reason += `園の昼は${PROTEIN_NAME[input.lunchProtein]}だったので、夜は${PROTEIN_NAME[top.d.protein]}に。`;
  }
  return { dish: top.d, reason, leftKids: top.leftKids.map((l) => l.call) };
}

/** 今夜の1品の取り分け（memberHow）。stage はおうちの段階 */
export function memberHow(d: TonightDish, k: KidLite | null): string {
  if (!k) return d.how.adult;
  if (k.type === "toddler") return d.how.toddler;
  if (k.type === "infant") return d.how.infant;
  return (k.stage === "完了期" ? d.how.babyLate : d.how.baby).replace("{stage}", k.stage ?? "");
}
