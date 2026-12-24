// 実行: node --experimental-strip-types --import ./src/lib/admin/csv/test/register.mjs --test src/lib/admin/csv/test/foodcheck.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCSV } from "../parse";
import { analyzeFoodMaster, normStage } from "../foodcheck";
import { blockedBy, focusStage, isZeroClass, nextStage, stageByMonths, summarize, totals, type FcFood } from "../../../domain/foodcheck";

test("normStage: 表記ゆれ", () => {
  assert.equal(normStage("初期"), "初期");
  assert.equal(normStage("離乳食中期"), "中期");
  assert.equal(normStage("後期 "), "後期");
  assert.equal(normStage("完了期"), "完了期");
  assert.equal(normStage("乳児食"), "乳児食");
  assert.equal(normStage("幼児"), "乳児食");
  assert.equal(normStage("?"), null);
});

test("analyzeFoodMaster: 読み取り・重複・読めない行・保育園のひもづけ", () => {
  const csv = [
    "施設ID,施設名,月齢区分,食品群,食材ID,食材名",
    "1,プロプラン,初期,穀類,45,精白米",
    "1,プロプラン,中期,魚介類,200,鮭",
    "1,プロプラン,中期,魚介類,200,鮭",
    "1,プロプラン,なぞ,野菜類,9,x",
    "2,別プラン,後期,野菜類,10,トマト",
  ];
  const all = parseCSV(csv.join("\n"));
  const r = analyzeFoodMaster(all[0], all.slice(1), [{ id: "F1", labo_id: "1" }, { id: "F2", labo_id: null }]);
  assert.deepEqual(r.missingCols, []);
  assert.equal(r.foods.length, 3);
  assert.deepEqual(r.errors.map((e) => e.line), [4, 5]);
  assert.deepEqual(r.masters.map((m) => [m.laboId, m.name, m.count, m.facilityIds]), [["1", "プロプラン", 2, ["F1"]], ["2", "別プラン", 1, []]]);
  assert.deepEqual(r.masters[0].byStage, { 初期: 1, 中期: 1 });
  assert.deepEqual(analyzeFoodMaster(["施設ID", "食材名"], [], []).missingCols, ["月齢区分", "食材ID"]);
});

test("blockedBy: アレルギーの除去", () => {
  assert.equal(blockedBy("卵", ["卵"]), "卵");
  assert.equal(blockedBy("マヨネーズ", ["卵"]), "卵");
  assert.equal(blockedBy("豆乳", ["乳"]), null);
  assert.equal(blockedBy("ヨーグルト", ["乳"]), "乳");
  assert.equal(blockedBy("食パン", ["小麦"]), "小麦");
  assert.equal(blockedBy("絹ごし豆腐", ["大豆"]), "大豆");
  assert.equal(blockedBy("鶏ささみ", ["卵"]), null);
  assert.equal(blockedBy("人参", []), null);
});

test("isZeroClass", () => {
  assert.ok(isZeroClass("0歳"));
  assert.ok(isZeroClass(" 0 歳児"));
  assert.ok(!isZeroClass("1歳"));
  assert.ok(!isZeroClass(""));
});

test("summarize / focusStage", () => {
  const foods: FcFood[] = [
    { id: "a", name: "精白米", stage: "初期", group: "穀類", sort: 0 },
    { id: "b", name: "人参", stage: "初期", group: "野菜類", sort: 1 },
    { id: "c", name: "卵", stage: "乳児食", group: "卵類", sort: 2 },
    { id: "d", name: "鮭", stage: "中期", group: "魚介類", sort: 3 },
  ];
  const s = summarize(foods, [{ id: "a", eaten: true, date: "2026-12-01", reaction: "問題なし", memo: "" }], ["卵"]);
  assert.deepEqual(s.map((x) => [x.stage, x.eaten, x.total, x.blocked]), [["初期", 1, 2, 0], ["中期", 0, 1, 0], ["乳児食", 0, 0, 1]]);
  assert.equal(s[0].groups[1].label, "野菜");
  assert.equal(focusStage(s, "中期"), "初期");
  assert.deepEqual(totals(s), { total: 3, eaten: 1 });
  const all = summarize(foods, ["a", "b", "d"].map((id) => ({ id, eaten: true, date: null, reaction: null, memo: "" })), ["卵"]);
  assert.equal(focusStage(all, "中期"), "中期");
});

test("matchFood: 献立の食材名と食材マスタ", async () => {
  const { matchFood } = await import("../../../domain/foodcheck");
  const foods = [{ name: "人参" }, { name: "こまつな" }, { name: "キャベツ" }, { name: "ツナ(缶/水煮)" }, { name: "精白米" }, { name: "鶏ささみ" }];
  assert.equal(matchFood("人参", foods)?.name, "人参");
  assert.equal(matchFood("にんじん", foods)?.name, "人参");
  assert.equal(matchFood("小松菜", foods)?.name, "こまつな");
  assert.equal(matchFood("きゃべつ", foods)?.name, "キャベツ");
  assert.equal(matchFood("ツナ", foods)?.name, "ツナ(缶/水煮)");
  assert.equal(matchFood("おかゆ", foods)?.name, "精白米");
  assert.equal(matchFood("ささみ", foods)?.name, "鶏ささみ");
  assert.equal(matchFood("りんご", foods), null);
});

test("fiscalAge: 年度はじめ（4/1）の年齢", async () => {
  const { fiscalAge } = await import("../dates");
  assert.equal(fiscalAge("2025-04", "2026-12-24"), 0);
  assert.equal(fiscalAge("2025-04-01", "2026-12-24"), 1); // 4/1生まれは上の学年
  assert.equal(fiscalAge("2025-06", "2026-12-24"), 0);
  assert.equal(fiscalAge("2026-02", "2026-12-24"), 0);
  assert.equal(fiscalAge("2025-03", "2026-12-24"), 1);
  assert.equal(fiscalAge("2025-04", "2026-03-10"), 0);
  assert.equal(fiscalAge("2024-08", "2026-12-24"), 1);
});

test("stageByMonths / nextStage：月齢から段階、次の段階", () => {
  assert.equal(stageByMonths(null), null);
  assert.equal(stageByMonths(5), "初期");
  assert.equal(stageByMonths(7), "中期");
  assert.equal(stageByMonths(9), "後期");
  assert.equal(stageByMonths(12), "完了期");
  assert.equal(stageByMonths(18), "乳児食");
  assert.equal(nextStage("中期"), "後期");
  assert.equal(nextStage("乳児食"), null);
  assert.equal(nextStage(null), null);
});
