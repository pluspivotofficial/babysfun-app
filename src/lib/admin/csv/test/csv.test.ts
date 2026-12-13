// 実行: node --experimental-strip-types --import ./src/lib/admin/csv/test/register.mjs --test src/lib/admin/csv/test/csv.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeBytes, guessMap, parseCSV, toCSV } from "../parse";
import { parseDate, parseMonth, monthsBetween, ageLabelOf } from "../dates";
import { parseAl, parseAllergy } from "../allergy";
import { ROSTER_FIELDS, analyzeRoster, type RChild } from "../roster";
import { analyzeMenu } from "../menu";

test("decodeBytes: UTF-8（BOM付き）と Shift_JIS", () => {
  const u = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode("名前,卵")]);
  assert.deepEqual(decodeBytes(u), { text: "名前,卵", encoding: "UTF-8" });
  // 「名前」の Shift_JIS: 96BC 914F
  const s = new Uint8Array([0x96, 0xbc, 0x91, 0x4f, 0x2c, 0x41]);
  assert.deepEqual(decodeBytes(s), { text: "名前,A", encoding: "Shift_JIS" });
});

test("parseCSV: 引用・エスケープ・改行・空行", () => {
  const rows = parseCSV('a,b,c\r\n"x,1","he said ""hi""","line1\nline2"\n\n , ,\r3, 4 ,5');
  assert.deepEqual(rows, [["a", "b", "c"], ["x,1", 'he said "hi"', "line1\nline2"], ["3", "4", "5"]]);
  assert.equal(parseCSV(toCSV([["a", 'b"c']])).at(0)?.[1], 'b"c');
});

test("guessMap: 完全一致を優先、なければ部分一致", () => {
  const m = guessMap(["施設ID", "施設名", "園児ID", "クラス", "氏名", "性別", "生年月", "身長(cm)", "体重（kg）", "きょうだい(園児ID)", "アレルギー"], ROSTER_FIELDS);
  assert.deepEqual([m.facId, m.facName, m.id, m.cls, m.name, m.sex, m.birth, m.height, m.weight, m.sibling, m.allergy], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const m2 = guessMap(["児童番号ID", "クラス名称"], ROSTER_FIELDS);
  assert.equal(m2.id, 0);
  assert.equal(m2.cls, 1);
  assert.equal(m2.name, -1);
});

test("parseMonth / parseDate", () => {
  assert.equal(parseMonth("2025/4"), "2025-04");
  assert.equal(parseMonth("2025年4月12日"), "2025-04");
  assert.equal(parseMonth("20250412"), "2025-04");
  assert.equal(parseMonth("2025-13"), null);
  assert.equal(parseDate("2026/12/1"), "2026-12-01");
  assert.equal(parseDate("2026年2月30日"), null);
  assert.equal(parseDate("20261201"), "2026-12-01");
  assert.equal(monthsBetween("2025-04", "2026-12-13"), 20);
  assert.equal(ageLabelOf(20), "1歳8ヶ月");
  assert.equal(ageLabelOf(24), "2歳");
});

test("parseAllergy / parseAl", () => {
  assert.deepEqual(parseAllergy("えび、かに、その他（キウイ）"), { list: ["えび", "かに", "キウイフルーツ"], unknown: [] });
  assert.deepEqual(parseAllergy("なし"), { list: [], unknown: [] });
  assert.deepEqual(parseAllergy("鶏卵・牛乳・マンゴー"), { list: ["卵", "乳", "マンゴー"], unknown: ["マンゴー"] });
  assert.deepEqual(parseAl("卵・マンゴー"), { list: ["卵", "マンゴー"], bad: ["マンゴー"] });
  assert.deepEqual(parseAl("卵・マンゴー", ["マンゴー"]).bad, []);
});

const fac = { id: "F1", code: "BF-0001", name: "ひまわり保育園", labo_id: "K1001" };
const classes = [
  { id: "c0", facility_id: "F1", name: "ひよこ組", age_label: "0歳" },
  { id: "c1", facility_id: "F1", name: "りす組", age_label: "1歳" },
  { id: "c2", facility_id: "F1", name: "うさぎ組", age_label: "2歳" },
];
const kid = (o: Partial<RChild>): RChild => ({ id: "x", facility_id: "F1", labo_child_id: null, name: "", call_name: "", sex: null, birth_date: null,
  allergies: [], height_cm: null, weight_kg: null, class_id: null, family_id: null, active: true, ...o });

test("analyzeRoster: 判定・きょうだい・退園候補・未登録施設", () => {
  const csv = [
    "施設ID,施設名,園児ID,クラス,氏名,性別,生年月,身長(cm),体重(kg),きょうだい(園児ID),アレルギー",
    "K1001,ひまわり保育園,1,ひよこ組,ゆい,女児,2026/03,70,8,2,卵",        // 既存（アレルギー変更・身長初登録）
    "K1001,ひまわり保育園,2,うさぎ組,はな,女,2024/06,,,,",                // 既存・変更なし（片方向のきょうだい）
    "K1001,ひまわり保育園,3,0歳クラス,そら,男児,2026/05,,,,",            // 新規（クラスは月齢で ひよこ組）
    "K1001,ひまわり保育園,4,くま組,れお,男児,2022/01,,,,",               // 3歳以上
    "K1001,ひまわり保育園,5,りす組,,男児,2025/xx,200,,,",                 // エラー
    "904,〇〇保育園,7,1歳クラス,はなこ,女児,2025/01,80,11,8,えび、その他（キウイ）",
    "904,〇〇保育園,8,0歳クラス,たけし,男児,2026/01,,,,マンゴー",
  ];
  const all = parseCSV(csv.join("\n"));
  const map = guessMap(all[0], ROSTER_FIELDS);
  const children = [
    kid({ id: "a", labo_child_id: "1", name: "ゆい", call_name: "ゆいちゃん", sex: "女児", birth_date: "2026-03-01", class_id: "c0", family_id: "famT" }),
    kid({ id: "b", labo_child_id: "2", name: "はな", sex: "女児", birth_date: "2024-06-01", class_id: "c2", family_id: "famT" }),
    kid({ id: "z", labo_child_id: "99", name: "やめた子", birth_date: "2025-01-01", class_id: "c1" }),
  ];
  const r = analyzeRoster({ rows: all.slice(1), map, targetFacilityId: "F1", today: "2026-12-13", facilities: [fac], classes,
    families: [{ id: "famT", facility_id: "F1", labo_family_id: "tanaka" }], children });
  const by = (id: string) => r.rows.find((x) => x.laboId === id)!;
  assert.equal(by("1").kind, "update");
  assert.deepEqual(by("1").changes, ["アレルギー", "身長", "体重"]);
  assert.equal(by("1").firstMeasure, true);
  assert.deepEqual(by("1").family, { familyId: "famT" });
  assert.equal(by("2").kind, "same");
  assert.deepEqual(by("2").sibNames, ["ゆい"]);
  assert.equal(by("3").kind, "new");
  assert.deepEqual(by("3").cls, { id: "c0", name: "ひよこ組" });
  assert.equal(by("4").kind, "out");
  assert.equal(by("5").kind, "error");
  assert.deepEqual(by("5").errors, ["氏名が空です", "生年月を読めません（例：2025/02）", "身長が範囲外です（40〜130cm）"]);
  assert.equal(by("7").facKey, "new:904");
  assert.deepEqual(by("7").family, { newKey: "new:904|g|new:904|7", laboFamilyId: "fam-7" });
  assert.deepEqual(by("8").family, by("7").family);
  assert.deepEqual(by("7").cls, { newName: "1歳クラス" });
  assert.ok(by("8").warnings[0].includes("マンゴー"));
  assert.deepEqual(r.newFacs, [{ laboId: "904", name: "〇〇保育園" }]);
  assert.deepEqual(r.missing.map((m) => m.id), ["z"]);
  assert.deepEqual(r.alChanges, [{ name: "ゆい", from: [], to: ["卵"] }]);
  assert.deepEqual(r.counts, { new: 3, update: 1, same: 1, error: 1, out: 1 });
});

test("analyzeRoster: 施設ID列がなく施設名が違う行は除外", () => {
  const all = parseCSV("施設名,園児ID,クラス,氏名,生年月\nひまわり保育園,1,ひよこ組,ゆい,2026/03\nさくら保育園,2,ひよこ組,あお,2026/03\n,3,りす組,けん,2025/05");
  const r = analyzeRoster({ rows: all.slice(1), map: guessMap(all[0], ROSTER_FIELDS), targetFacilityId: "F1", today: "2026-12-13",
    facilities: [fac], classes, families: [], children: [] });
  assert.equal(r.excludedOther, 1);
  assert.equal(r.rows.length, 2);
  assert.equal(r.byLaboId, false);
  assert.ok(r.rows.every((x) => x.facKey === "F1" && x.kind === "new"));
});

test("analyzeMenu: 検証・展開後の平均・上書き警告", () => {
  const csv = [
    "施設ID,施設名,提供日,提供時間帯,月齢区分,献立名,食材名,エネルギー,タンパク質,食塩相当量",
    "K1001,ひまわり保育園,2027/01/05,昼食,幼児,カレー,豚肉、にんじん,400,15,1.5",
    "K1001,ひまわり保育園,2027/01/05,おやつ,幼児,おにぎり,米,100,2,0.5",
    "K1001,ひまわり保育園,2027/01/05,昼食,乳児,牛乳,牛乳,80,4,0.1",
    "K1001,ひまわり保育園,2027/01/06,ひるごはん,中期,7倍がゆ,米,50,1,0",
    "K1001,ひまわり保育園,2027/01/07,夜食,幼児,x,,1,1,1",
    "K1001,ひまわり保育園,2027/02/30,昼食,幼児,y,,abc,1,1",
  ];
  const all = parseCSV(csv.join("\n"));
  const r = analyzeMenu(all[0], all.slice(1), [fac], [{ facility_id: "F1", ym: "2027-01" }]);
  assert.deepEqual(r.missingCols, []);
  assert.equal(r.items.length, 4);
  assert.equal(r.errors.length, 2);
  assert.equal(r.errors[1].msgs.length, 2);
  assert.ok(r.noNut.includes("脂質"));
  assert.deepEqual(r.facs.map((f) => [f.facilityId, f.months]), [["F1", ["2027-01"]]]);
  assert.deepEqual(r.overwrite, [{ facility: "ひまわり保育園", ym: "2027-01" }]);
  assert.equal(r.counts["昼食"]["幼児"], 1);
  assert.equal(r.items[3].slot, "昼食");
  const nyuji = r.averages.find((a) => a.stage === "乳児")!;
  // 乳児：幼児(400+100)×0.8 = 400。その日の乳児行に牛乳があるので配布牛乳は足さない（expandItems の現行ルール、§5.7【注】）
  assert.equal(nyuji.days, 1);
  assert.equal(Math.round(nyuji.en), 400);
  // 乳児の牛乳が午前食にある日（昼食・おやつに牛乳なし）は、平日なら配布牛乳を足す
  const r2 = analyzeMenu(all[0], parseCSV([csv[1], csv[2], "K1001,ひまわり保育園,2027/01/05,午前食,乳児,牛乳,牛乳,80,4,0.1"].join("\n")), [fac], []);
  assert.equal(Math.round(r2.averages.find((a) => a.stage === "乳児")!.en), 400 + 80 + 80);
  const missing = analyzeMenu(["施設ID", "献立名"], [], [], []);
  assert.deepEqual(missing.missingCols, ["提供日", "提供時間帯", "月齢区分"]);
});
