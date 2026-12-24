import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireStaff } from "@/lib/auth/roles";
import { expandItems } from "@/lib/domain/menu";
import type { Child, MenuItem } from "@/lib/domain/types";
import { addDays, todayJST } from "@/lib/dates";
import { pickModel } from "./ai";
import { isZeroClass } from "@/lib/domain/foodcheck";
import { loadChecks, loadMaster } from "@/lib/parent/foodcheck";
import type { AnalysisRow, PhotoRow, Rec, StaffCtx, StaffMember, StaffMessage } from "./types";

/** 入力画面に必要なものを、ログイン中の職員の権限でまとめて読む */
export async function loadStaff(date: string): Promise<StaffCtx> {
  const role = await requireStaff();
  const me = role.staff;
  const db = await createClient();
  const fid = me.facility_id;
  // 前後30日のうち献立がある日（1回に取れる行数に上限があるので分けて取る。ほかの読み込みと並べて進める）
  const today = todayJST();
  const from = addDays(today, -30), to = addDays(today, 30);
  const menuDatesP = (async () => {
    const set = new Set<string>();
    for (let a = 0; a < 20000; a += 1000) {
      const { data } = await db.from("menu_items").select("served_on").eq("facility_id", fid).gte("served_on", from).lte("served_on", to).order("served_on").order("id").range(a, a + 999);
      for (const r of data ?? []) set.add(r.served_on as string);
      if (!data || data.length < 1000) break;
    }
    return [...set];
  })();
  const [fac, cls, kids, items, recs, photos, analyses, msgs, staff, setting] = await Promise.all([
    db.from("facilities").select("id,code,name,food_master").eq("id", fid).single(),
    db.from("classes").select("id,name,age_label,sort").eq("facility_id", fid).order("sort"),
    db.from("children").select("*").eq("facility_id", fid).eq("active", true).neq("type", "toddler").order("sort"),
    db.from("menu_items").select("*").eq("facility_id", fid).eq("served_on", date).order("sort"),
    db.from("meal_records").select("id,child_id,meals,milk,comment,absent,status,photo_show,sent_at").eq("facility_id", fid).eq("date", date),
    db.from("meal_photos").select("id,kind,meal,child_id,class_id,child_type,storage_path,created_at").eq("facility_id", fid).eq("date", date),
    db.from("ai_analyses").select("child_id,meal,created_at,model,result").eq("facility_id", fid).eq("date", date).eq("ok", true).order("created_at", { ascending: false }),
    db.from("parent_messages").select("id,kind,body,created_at,read_at,child_id,family_id").eq("facility_id", fid).order("created_at", { ascending: false }).limit(200),
    me.role === "admin"
      ? db.from("staff_accounts").select("id,name,role,active").eq("facility_id", fid).order("created_at")
      : Promise.resolve({ data: [] as StaffMember[] }),
    db.from("settings").select("value").eq("key", "ai_model").maybeSingle(),
  ]);

  const children = (kids.data ?? []) as Child[];
  const usedClassIds = new Set(children.map((c) => c.class_id));
  const classes = (cls.data ?? []).filter((c) => usedClassIds.has(c.id)).map(({ id, name, age_label }) => ({ id, name, age_label }));

  // 食材チェック（0歳クラスの子・園に献立Laboの食材マスタがあるとき）
  const master = (fac.data?.food_master as string | null) ?? null;
  const zeroIds = new Set(classes.filter((c) => isZeroClass(c.age_label)).map((c) => c.id));
  const zeroKids = children.filter((c) => c.class_id && zeroIds.has(c.class_id)).map((c) => c.id);
  let food: StaffCtx["food"] = null;
  if (master && zeroKids.length) {
    // 0歳クラスを終えた子（記録が残っている子）も「完了した園児」で見られるように、園の子の記録をまとめて読む
    const fams = [...new Set(children.filter((c) => c.class_id && zeroIds.has(c.class_id)).map((c) => c.family_id).filter((x): x is string => !!x))];
    const [foods, checks, members] = await Promise.all([
      loadMaster(db, master, { all: true }),
      loadChecks(db, master, children.map((c) => c.id)),
      // 保護者アプリにつながっている人数だけ（だれかは出さない）。保育士は家族の一覧を読めないのでサーバー側で数える
      fams.length ? createAdminClient().from("family_members").select("family_id").in("family_id", fams) : Promise.resolve({ data: [] as { family_id: string }[] }),
    ]);
    const accounts: Record<string, number> = {};
    for (const m of members.data ?? []) accounts[m.family_id] = (accounts[m.family_id] ?? 0) + 1;
    const done = children.filter((c) => !(c.class_id && zeroIds.has(c.class_id)) && (checks.get(c.id) ?? []).some((x) => x.eaten)).map((c) => c.id);
    for (const id of checks.keys()) if (!zeroKids.includes(id) && !done.includes(id)) checks.delete(id);
    food = { foods, checks: Object.fromEntries(checks), accounts, done };
  }

  const records: Record<string, Rec> = {};
  for (const r of recs.data ?? []) {
    records[r.child_id] = {
      id: r.id, meals: { lunch: r.meals?.lunch ?? {}, snack: r.meals?.snack ?? {} }, milk: r.milk ?? [], comment: r.comment ?? "",
      absent: r.absent, status: r.status, photo_show: r.photo_show, sent_at: r.sent_at,
    };
  }

  const photoRows = (photos.data ?? []) as Omit<PhotoRow, "url">[];
  let urls: (string | null)[] = [];
  if (photoRows.length) {
    const { data } = await db.storage.from("meal-photos").createSignedUrls(photoRows.map((p) => p.storage_path), 60 * 60 * 6);
    urls = photoRows.map((p) => data?.find((d) => d.path === p.storage_path)?.signedUrl ?? null);
  }

  // 連絡に園児名・クラス名・家族名を付ける
  const allKids = new Map(children.map((c) => [c.id, c]));
  const fams = new Map<string, string>();
  const famIds = [...new Set((msgs.data ?? []).map((m) => m.family_id))];
  const missingKids = [...new Set((msgs.data ?? []).map((m) => m.child_id).filter((x): x is string => !!x && !allKids.has(x)))];
  const [famRes, kidRes] = await Promise.all([
    famIds.length ? db.from("families").select("id,last_name").in("id", famIds) : Promise.resolve({ data: [] as { id: string; last_name: string }[] }),
    missingKids.length ? db.from("children").select("*").in("id", missingKids) : Promise.resolve({ data: [] as Child[] }),
  ]);
  for (const f of famRes.data ?? []) fams.set(f.id, f.last_name);
  for (const k of (kidRes.data ?? []) as Child[]) allKids.set(k.id, k);
  const clsName = new Map((cls.data ?? []).map((c) => [c.id, c.name]));
  const messages: StaffMessage[] = (msgs.data ?? []).map((m) => {
    const k = m.child_id ? allKids.get(m.child_id) : undefined;
    return {
      id: m.id, kind: m.kind, body: m.body, created_at: m.created_at, read_at: m.read_at, child_id: m.child_id,
      childName: k?.name ?? `${fams.get(m.family_id) ?? ""}さん`, className: (k?.class_id && clsName.get(k.class_id)) || "",
    };
  });

  return {
    me: { id: me.id, name: me.name, role: me.role, tutorial_done: me.tutorial_done },
    facility: fac.data ? { id: fac.data.id, code: fac.data.code, name: fac.data.name } : { id: fid, code: "", name: "" },
    food,
    date,
    classes,
    children,
    items: expandItems((items.data ?? []) as MenuItem[]),
    records,
    photos: photoRows.map((p, i) => ({ ...p, url: urls[i] ?? null })),
    analyses: (analyses.data ?? []) as AnalysisRow[],
    messages,
    staff: (staff.data ?? []) as StaffMember[],
    ai: { connected: !!process.env.ANTHROPIC_API_KEY, model: pickModel(setting.data?.value) },
    dateRange: { from, to, today, menuDates: await menuDatesP },
  };
}
