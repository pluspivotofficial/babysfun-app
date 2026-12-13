// 栄養計算と作り置きの計算のテスト（仕様 docs/spec/parent.md §4.4〜4.8 の数値と一致するか）
// 実行：node --experimental-strip-types --test src/lib/domain/nutrition.test.mjs
import { register } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// "@/..." と拡張子なしの import を src/*.ts に解決する
const SRC = new URL("../../", import.meta.url).href;
register("data:text/javascript," + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  if (spec.startsWith("@/")) spec = ${JSON.stringify(SRC)} + spec.slice(2);
  try { return await next(spec, ctx); } catch (e) { if (/\\.[mc]?[jt]s$/.test(spec)) throw e; return next(spec + ".ts", ctx); }
}`));

const N = await import("./nutrition.ts");
const P = await import("../parent/b/plan.ts");
const data = JSON.parse(readFileSync(new URL("../content/data.json", import.meta.url), "utf8"));
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

test("定数が parent-data.json と同じ", () => {
  assert.deepEqual(N.TARGET, data.TARGET);
  assert.deepEqual(N.EN_FULL, data.EN_FULL);
  assert.deepEqual(N.RATIO, data.RATIO);
  assert.deepEqual(N.AMT, data.AMT);
  assert.deepEqual(N.STAGE_ORDER, data.STAGE_ORDER);
  assert.deepEqual(N.NUTS, data.NUTS);
  assert.deepEqual(N.FOOD_RAW, data.FOOD_RAW);
});

test("FOODS は 100gあたり × g / 100（1食分）", () => {
  assert.equal(N.FOODS.length, 25);
  for (const f of N.FOODS) {
    const e = data.FOODS_per_portion.find((x) => x.id === f.id);
    for (const k of ["kcal", "p", "ca", "fe"]) near(f[k], e[k], 1e-6);
    assert.deepEqual(f.al, e.al);
    assert.equal(f.stage, e.stage);
  }
  const rice = N.FOODS.find((f) => f.id === "rice");
  near(rice.kcal, 124.8, 1e-9);
});

test("portionScale", () => {
  assert.equal(N.portionScale({ type: "baby", stage: "初期" }), 0.3);
  assert.equal(N.portionScale({ type: "baby", stage: "中期" }), 0.5);
  assert.equal(N.portionScale({ type: "baby", stage: "後期" }), 0.7);
  assert.equal(N.portionScale({ type: "baby", stage: "完了期" }), 0.85);
  assert.equal(N.portionScale({ type: "baby", stage: null }), 0.85);
  assert.equal(N.portionScale({ type: "infant" }), 1);
});

test("foodOK：アレルギーと段階", () => {
  const yui = { type: "baby", stage: "中期", allergies: ["卵"] };
  const F = (id) => N.FOODS.find((f) => f.id === id);
  assert.equal(N.foodOK(yui, F("egg")), false);      // 卵アレルギー
  assert.equal(N.foodOK(yui, F("natto")), false);    // 後期から
  assert.equal(N.foodOK(yui, F("kayu")), true);
  assert.equal(N.foodOK(yui, F("salmon")), true);    // 中期
  assert.equal(N.foodOK(yui, F("rice")), false);     // 完了期から
  const hana = { type: "infant", stage: null, allergies: [] };
  assert.equal(N.foodOK(hana, F("rice")), true);     // baby 以外は段階を見ない
  const sota = { type: "toddler", allergies: ["乳"] };
  assert.equal(N.foodOK(sota, F("milk")), false);
  assert.equal(N.foodNGReason(yui, F("egg")), "卵 除去中");
  assert.equal(N.foodNGReason(yui, F("natto")), "後期から");
});

test("homeNut：1食分 × 量 × 倍率、育児用ミルクは倍率なし", () => {
  const yui = { type: "baby", stage: "中期", allergies: ["卵"] };
  const h = N.homeNut(yui, [{ food_id: "kayu", amount: 1 }, { food_id: "formula", amount: 1 }, { food_id: "carrot", amount: 0.5 }]);
  near(h.kcal, 52 * 0.5 + 99 + 7 * 0.5 * 0.5, 1e-9);
  near(h.fe, 0 + 1.17 + 0.04 * 0.25, 1e-9);
});

test("enNut：EN_FULL × RATIO の平均 ＋ ミルク", () => {
  const hana = { type: "infant", allergies: [] };
  const pub = { meals: { lunch: { a: { a: "完食" }, b: { a: "半分" } }, snack: { c: { a: "おかわり" } } }, milk: [] };
  const e = N.enNut(hana, pub);
  const r = (1 + 0.5 + 1.1) / 3;
  near(e.kcal, 406 * r, 1e-9);
  near(e.p, 16.4 * r, 1e-9);
  // 出した料理のキーを指定したときは、それだけを数える
  const e2 = N.enNut(hana, pub, { lunch: ["a"], snack: [] });
  near(e2.kcal, 406, 1e-9);
  const yui = { type: "baby", stage: "中期", allergies: [] };
  const e3 = N.enNut(yui, { meals: { lunch: { x: { a: "完食" } }, snack: {} }, milk: [{ slot: "午前", ml: 160 }, { slot: "おやつ", ml: 140 }] });
  near(e3.kcal, 180 + 99 * 2, 1e-9); // 300ml = 150g × 2
  assert.equal(N.enNut(hana, null), null);
});

test("history：サンプルで埋めない／平均は記録のある日だけ", () => {
  const hana = { type: "infant", allergies: [] };
  const pubs = new Map([["2026-12-15", { meals: { lunch: { a: { a: "完食" } }, snack: {} }, milk: [] }]]);
  const logs = new Map([["2026-12-14", [{ food_id: "rice", amount: 1 }]], ["2026-12-15", [{ food_id: "tofu", amount: 1 }]]]);
  const h = N.history(hana, "2026-12-15", 7, { pubs, logs });
  assert.equal(h.length, 7);
  assert.equal(h[0].date, "2026-12-09");
  assert.equal(h[6].label, "12/15");
  assert.deepEqual(h.map((d) => d.recorded), [false, false, false, false, false, true, true]);
  assert.equal(h[0].en, null);
  assert.equal(h[0].home.kcal, 0);
  const s = N.summarize(h, N.TARGET.infant);
  assert.equal(s.recordedDays, 2);
  near(s.avg.kcal, (124.8 + 406 + 29.2) / 2, 1e-9);
  near(s.enShare.kcal, 406 / (124.8 + 406 + 29.2), 1e-9);
  near(s.ratio.kcal, s.avg.kcal / 925, 1e-9);
  // 記録がないとき
  const empty = N.summarize(N.history(hana, "2026-12-15", 7, { pubs: new Map(), logs: new Map() }), N.TARGET.infant);
  assert.equal(empty.recordedDays, 0);
  assert.equal(empty.low, null);
  assert.equal(N.weekLow(N.history(hana, "2026-12-15", 7, { pubs: new Map(), logs: new Map() }), N.TARGET.infant), null);
  assert.equal(N.weekLow(h, N.TARGET.infant).k, "kcal"); // 280/925 = 0.30 がいちばん低い
});

test("状態の閾値（0.9 / 0.7）", () => {
  assert.equal(N.nutStatus(0.9).label, "足りています");
  assert.equal(N.nutStatus(0.9).color, "#2E6B14");
  assert.equal(N.nutStatus(0.89).label, "やや少なめ");
  assert.equal(N.nutStatus(0.7).color, "#9A4A00");
  assert.equal(N.nutStatus(0.69).label, "少なめ");
  assert.equal(N.nutStatus(0).color, "#B3261E");
});

test("nutLabels", () => {
  assert.deepEqual(N.nutLabels({ kcal: 406, p: 16.4, fat: 8.7, salt: 1.5 }, "infant").map((x) => x.t), ["たんぱく質しっかり", "塩分ひかえめ"]);
  assert.deepEqual(N.nutLabels({ kcal: 552, p: 26.1, fat: 14.8, salt: 2.3 }, "toddler").map((x) => x.t), ["たんぱく質しっかり", "塩分やや多め", "エネルギー多め"]);
});

test("richFoods：食べられる食材で多い順（ミルク除く）", () => {
  const yui = { type: "baby", stage: "中期", allergies: ["卵"] };
  assert.deepEqual(N.richFoods(yui, "fe").map((f) => f.id), ["tofu", "komatsuna", "chicken"]);
});

test("カット食材セットの価格（田中家5人・full）", () => {
  assert.deepEqual(P.setPrice("full", 5), { price: 4980, meals: 15, perMeal: 332, days: 3 });
  assert.deepEqual(P.setPrice("light", 5), { price: 2780, meals: 10, perMeal: 278, days: 2 });
});

test("作り置きの日付とお届け日（曜日が合う）", () => {
  const p = P.planDates("2026-12-15"); // 火
  assert.deepEqual(p, { friday: "2026-12-18", sat: "2026-12-19", sun: "2026-12-20", weekStart: "2026-12-21", weekEnd: "2026-12-26" });
  assert.equal(P.mdw(p.friday), "12/18（金）");
  assert.equal(P.planLead(p), "12/19（土）・20（日）に作って、来週 12/21〜26 の夕ごはんに。");
  assert.equal(P.planDates("2026-12-13").sat, "2026-12-19"); // 日曜 → 次の土曜
  assert.equal(P.planDates("2026-12-18").friday, "2026-12-18"); // 金曜はその日
  assert.equal(P.planDates("2026-12-19").sat, "2026-12-26"); // 土曜はお届けを過ぎているので次の週末
  assert.equal(P.planLead(P.planDates("2026-12-29")), "1/2（土）・3（日）に作って、来週 1/4〜9 の夕ごはんに。");
});

test("園のレシピの人数計算（baby は含めない）", () => {
  // 田中家：大人2、infant1、toddler1
  assert.equal(P.enrecAmount(["スパゲッティ", 32, 40, 80], { infant: 1, toddler: 1, adults: 2 }), 232);
  assert.equal(P.enrecAmount(["玉ねぎ", 9.6, 12, 24], { infant: 1, toddler: 1, adults: 2 }), 69.6);
});

test("作り置きの料理：卵アレルギーでしりしりは卵なし・軽く2品", () => {
  assert.equal(P.planDishes("full", ["卵"])[3].name, "にんじんしりしり（卵なし）");
  assert.equal(P.planDishes("full", [])[3].name, "にんじんしりしり");
  assert.deepEqual(P.planDishes("light", []).map((d) => d.name), ["鶏そぼろ", "ひじきと大豆の煮もの"]);
  assert.equal(P.planDishes("full", ["大豆"])[2].name, "ひじきとにんじんの煮もの");
});

test("おうちで補うもの", () => {
  const days = [["豚", "炒めもの"], ["豚", "蒸しもの"], ["魚", "焼きもの"], ["鶏", "焼きもの"], ["豚", "焼きもの"], ["豚", "焼きもの"]].map(([protein, method]) => ({ protein, method }));
  assert.equal(P.supplement(days).text, "魚・大豆／煮もの");
  assert.equal(P.supplement(days).detail, "来週の園ごはんは豚肉が中心です。");
});

test("今夜の1品：残した食材・昼のたんぱく源・アレルギー", () => {
  const kids = [
    { call: "ゆいちゃん", type: "baby", stage: "後期", age: "9ヶ月", allergies: ["卵"], recordable: true },
    { call: "はなちゃん", type: "infant", stage: null, age: "2歳", allergies: [], recordable: true },
  ];
  const t = P.pickTonight({ date: "2026-12-15", kids, familyAllergies: ["卵"], lunchProtein: "鶏", left: [{ call: "はなちゃん", foods: ["にんじん"] }], foods: N.FOODS });
  assert.equal(t.dish.name, "鮭とにんじんのまぜごはん");
  assert.equal(t.reason, "はなちゃんが園でにんじんを残したので、細かく刻んでごはんに混ぜました。園の昼は鶏肉だったので、夜は魚に。");
  const t2 = P.pickTonight({ date: "2026-12-15", kids, familyAllergies: ["さけ"], lunchProtein: "魚", left: [], foods: N.FOODS });
  assert.notEqual(t2.dish.protein, "魚");
  assert.ok(!t2.dish.allergens.includes("さけ"));
  // 中期の baby には後期の食材（豚肉）を使う料理は出さない
  const t3 = P.pickTonight({ date: "2026-12-15", kids: [{ ...kids[0], stage: "中期" }], familyAllergies: ["さけ", "大豆", "鶏肉"], lunchProtein: "魚", left: [], foods: N.FOODS });
  assert.equal(t3, null);
  assert.equal(P.memberHow(t.dish, kids[0]), "味付けの前に、鮭とにんじんを取り分け、すりつぶしておかゆに混ぜて（後期）。");
});

test("howFor（鶏そぼろ）", () => {
  const yui = { call: "ゆいちゃん", type: "baby", stage: "後期", age: "9ヶ月", allergies: ["卵"] };
  assert.equal(P.howFor(yui).when, "味付けの前に");
  assert.match(P.howFor(yui).how, /園の後期食と同じ大きさに刻み.*卵は使っていません。$/);
  assert.equal(P.howFor(null).when, "仕上げのあとに");
});
