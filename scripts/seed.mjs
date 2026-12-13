// デモデータを入れる（ひまわり保育園・園児16人+幼児2人・5家族・職員3人・献立4週分・配信済みの記録）。
// 使い方: node --env-file=.env.local scripts/seed.mjs   （本番DBには --allow-remote を付けたときだけ）
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL, KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !KEY) throw new Error("NEXT_PUBLIC_SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY が必要です");
if (!/127\.0\.0\.1|localhost/.test(URL) && !process.argv.includes("--allow-remote")) throw new Error("ローカル以外に入れるときは --allow-remote を付けてください");
const db = createClient(URL, KEY, { auth: { persistSession: false } });
const D = JSON.parse(fs.readFileSync(new globalThis.URL("../src/lib/content/data.json", import.meta.url)));
const PASSWORD = process.env.SEED_PASSWORD || "ouchigohan-demo";

const must = (r, what) => { if (r.error) { console.error(what, r.error); process.exit(1); } return r.data; };
const iso = (d) => d.toISOString().slice(0, 10);
const today = new Date(); today.setHours(0, 0, 0, 0);

function birthFromLabel(label) {
  const y = +(label.match(/(\d+)歳/)?.[1] ?? 0), m = +(label.match(/(\d+)ヶ月/)?.[1] ?? 0);
  const d = new Date(today); d.setMonth(d.getMonth() - (y * 12 + m)); d.setDate(1);
  return iso(d);
}

async function main() {
  // ---- 園・クラス ----
  const fac = must(await db.from("facilities").upsert({ code: "BF-0001", name: "ひまわり保育園", area: "東京都", status: "p0", labo_id: "K1001" }, { onConflict: "code" }).select().single(), "facility");
  await db.rpc("setval_facility_seq").then(() => {}, () => {});
  const classDefs = [...D.classesStaff, { id: "kuma", name: "くま組", age: "3歳" }, { id: "kirin", name: "きりん組", age: "4歳" }];
  const cls = {};
  for (const [i, c] of classDefs.entries()) {
    cls[c.id] = must(await db.from("classes").upsert({ facility_id: fac.id, name: c.name, age_label: c.age, sort: i }, { onConflict: "facility_id,name" }).select().single(), "class");
  }
  // ---- 家族 ----
  const fam = {};
  for (const [key, f] of Object.entries(D.families)) {
    const existing = (await db.from("families").select().eq("facility_id", fac.id).eq("labo_family_id", key).maybeSingle()).data;
    fam[key] = existing ?? must(await db.from("families").insert({ facility_id: fac.id, last_name: f.last, adults: f.adults, labo_family_id: key }).select().single(), "family");
  }
  // ---- 園児（名簿 + 保護者側にしかいない幼児） ----
  const kids = new Map();
  for (const c of D.rosterChildren) kids.set(c.id, { ...c });
  for (const [fkey, f] of Object.entries(D.families)) for (const k of f.kids) {
    const base = kids.get(k.id) ?? { id: k.id, name: `${f.last} ${k.name}`, call: k.call, age: k.age, type: k.type, allergy: k.allergy, family: fkey,
      cls: k.cls === "くま組" ? "kuma" : k.cls === "きりん組" ? "kirin" : null };
    if (k.type === "baby") { base.stage = k.enStage ?? base.stage; base.home_stage = k.stage; }
    kids.set(k.id, base);
  }
  const child = {};
  for (const [i, c] of [...kids.values()].entries()) {
    const row = { facility_id: fac.id, class_id: cls[c.cls]?.id ?? null, family_id: c.family ? fam[c.family].id : null, labo_child_id: c.id,
      name: c.name, call_name: c.call, birth_date: birthFromLabel(c.age), age_label: c.age, type: c.type, stage: c.type === "baby" ? c.stage : null,
      home_stage: c.type === "baby" ? (c.home_stage ?? c.stage) : null, allergies: c.allergy, sort: i };
    child[c.id] = must(await db.from("children").upsert(row, { onConflict: "facility_id,labo_child_id" }).select().single(), "child " + c.id);
  }
  for (const [cid, pts] of Object.entries(D.GROWTH)) for (const [md, h, w] of pts) {
    const [mm, dd] = md.split("/"); const y = +mm > today.getMonth() + 1 ? today.getFullYear() - 1 : today.getFullYear();
    await db.from("growth_measurements").upsert({ child_id: child[cid].id, measured_on: `${y}-${mm}-${dd}`, height_cm: h, weight_kg: w }, { onConflict: "child_id,measured_on" });
  }
  // ---- 職員（PIN：さとう1234 園長・たなか2222・すずき3333） ----
  for (const [name, role, pin] of [["さとう", "admin", "1234"], ["たなか", "staff", "2222"], ["すずき", "staff", "3333"]]) {
    const ex = (await db.from("staff_accounts").select("id").eq("facility_id", fac.id).eq("name", name).maybeSingle()).data;
    if (ex) continue;
    const hash = must(await db.rpc("hash_pin", { p_pin: pin }), "hash");
    must(await db.from("staff_accounts").insert({ facility_id: fac.id, name, role, pin_hash: hash }), "staff");
  }
  // ---- ログインできる利用者（デモ用） ----
  async function user(email, meta) {
    const list = must(await db.auth.admin.listUsers({ perPage: 1000 }), "users").users;
    const u = list.find((x) => x.email === email);
    if (u) return u;
    return must(await db.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: meta }), "createUser").user;
  }
  const admin = await user("admin@example.com", { name: "Sketchbook 管理者" });
  await db.from("app_admins").upsert({ user_id: admin.id, name: "Sketchbook 管理者" });
  for (const key of Object.keys(D.families)) {
    const u = await user(`${key}@example.com`, {});
    await db.from("family_members").upsert({ family_id: fam[key].id, user_id: u.id, consent_at: new Date().toISOString() });
  }
  // ---- 食品 ----
  must(await db.from("foods").upsert(D.FOOD_RAW.map(([id, n, cat, g, kcal, p, ca, fe, al, grp, st], i) => ({
    id, name: n, category: cat, portion_g: g, kcal: +(kcal * g / 100).toFixed(4), protein_g: +(p * g / 100).toFixed(4),
    calcium_mg: +(ca * g / 100).toFixed(4), iron_mg: +(fe * g / 100).toFixed(4), allergens: al ? al.split("・") : [], color_group: grp, min_stage: st, sort: i,
  }))), "foods");
  // ---- 献立：試作の2週間分を、先週から4週分にくり返して入れる ----
  const monday = new Date(today); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7) - 7);
  const src = D.KONDATE; const srcMonday = new Date(src[0].d + "T00:00:00");
  await db.from("menu_items").delete().eq("facility_id", fac.id);
  const items = [], days = [];
  for (let w = 0; w < 4; w++) for (const k of src) {
    const off = Math.round((new Date(k.d + "T00:00:00") - srcMonday) / 864e5) % 14;
    const d = new Date(monday); d.setDate(d.getDate() + w * 7 + (off % 7) + (w % 2 === 0 ? 0 : 0));
    if ((off >= 7) !== (w % 2 === 1)) continue;          // 偶数週は1週目、奇数週は2週目
    const date = iso(d);
    const subs = Object.fromEntries((D.SUBS[k.d] ?? []).map(([dish, , to, al]) => [dish, { [al]: to }]));
    const ing = (n) => D.DISH_ING[n] ?? [];
    const nut = (i) => ({ en: k.nut["エネルギー"][i], pr: k.nut["たんぱく質"][i], fat: k.nut["脂質"][i], salt: k.nut["塩分"][i] });
    // 栄養は日の合計を主菜に入れる（献立Labo の昼食合計）
    k.lunch.forEach((n, j) => items.push({ facility_id: fac.id, served_on: date, slot: "昼食", stage: "幼児", name: n, ingredients: ing(n), substitutes: subs[n] ?? {}, is_main: j === k.main, sort: j, ...(j === k.main ? nut(1) : {}) }));
    k.snack.forEach((n, j) => items.push({ facility_id: fac.id, served_on: date, slot: "おやつ", stage: "幼児", name: n, ingredients: ing(n), substitutes: subs[n] ?? {}, sort: 10 + j }));
    for (const st of ["中期", "後期", "完了期"]) {
      const b = babyMenu(k, st, k.d === "2026-11-10");
      b.lunch.forEach((x, j) => items.push({ facility_id: fac.id, served_on: date, slot: "昼食", stage: st, name: x.n, ingredients: x.ing, is_first: !!x.first, is_main: j === 1, sort: j }));
      b.snack.forEach((x, j) => items.push({ facility_id: fac.id, served_on: date, slot: "おやつ", stage: st, name: x.n, ingredients: x.ing, sort: 10 + j }));
    }
    days.push({ facility_id: fac.id, date, protein: k.protein, method: k.method, red: k.red, yellow: k.yellow, green: k.green, nutrition: { nut: k.nut, nutEgg: k.nutEgg, nutMilk: k.nutMilk } });
  }
  for (let i = 0; i < items.length; i += 500) must(await db.from("menu_items").insert(items.slice(i, i + 500), { defaultToNull: false }), "menu_items");
  must(await db.from("menu_days").upsert(days, { onConflict: "facility_id,date" }), "menu_days");
  // ---- お知らせ ----
  await db.from("facility_news").delete().eq("facility_id", fac.id);
  must(await db.from("facility_news").insert(D.NEWS.map((n, i) => { const d = new Date(today); d.setDate(d.getDate() - [0, 1, 4][i]); return { facility_id: fac.id, posted_on: iso(d), title: n.t, body: n.b, link: n.go ?? null }; })), "news");
  console.log(`OK: 園 ${fac.code} / 園児 ${Object.keys(child).length}人 / 献立 ${items.length}品 / ${days.length}日`);
  console.log(`ログイン: 管理 admin@example.com・保護者 tanaka@example.com など（パスワード ${PASSWORD}）・保育士 保育園ID BF-0001 さとう 1234`);
}

const BABY_VEG = D.BABY_VEG;
function babyMenu(day, st, isToday) {
  if (isToday) {
    const L = D.menusToday.baby.lunch.map((x) => ({ n: x.alt?.[st] ?? x.n, ing: x.ing, first: x.first }));
    return { lunch: L, snack: D.menusToday.baby.snack.map((x) => ({ n: x.n, ing: x.ing })) };
  }
  const staple = st === "中期" ? "7倍がゆ" : st === "後期" ? "5倍がゆ" : "軟飯";
  const p = day.protein;
  const prot = p === "魚" ? "白身魚" : p === "鶏" ? "鶏ささみ" : p === "豚" ? (st === "完了期" ? "豚ひき肉" : "豆腐") : "豆腐";
  const veg = (day.green + "," + day.yellow).split(",").map((v) => v.replace("人参", "にんじん").replace("こまつな", "小松菜")).filter((v) => BABY_VEG.includes(v));
  const v1 = veg[0] || "にんじん", v2 = veg.find((v) => v !== v1) || "かぼちゃ";
  const cook = st === "中期" ? "とろとろ煮" : st === "後期" ? "やわらか煮" : "煮もの";
  const soup = st === "完了期" ? `${v2}のみそ汁（うす味）` : `${v2}のスープ`;
  const fruit = ["りんご", "バナナ", "みかん"][+day.d.slice(-1) % 3];
  const snack = st === "完了期" ? `${fruit}・ふかしいも` : `${fruit}${st === "中期" ? "のすりおろし" : ""}`;
  return { lunch: [{ n: staple, ing: ["おかゆ"] }, { n: `${prot}と${v1}の${cook}`, ing: [prot, v1] }, { n: soup, ing: [v2] }], snack: [{ n: snack, ing: [fruit] }] };
}
main();
