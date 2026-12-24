"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { logEvent } from "@/lib/events";
import { logout } from "@/app/staff/login/actions";
import { dateLabel, nowTimeJST } from "@/lib/dates";
import DateCalendar from "./DateCalendar";
import { dishesFor } from "@/lib/domain/menu";
import { childState, needsMilk, type ChildState } from "@/lib/domain/records";
import { isFull, type Amount, type MealId } from "@/lib/domain/constants";
import type { Child, MealRecord, ResolvedDish } from "@/lib/domain/types";
import { blankRec, type AiResult, type AnalysisRow, type DishEntry, type PhotoRow, type Rec, type StaffCtx, type StaffMessage } from "@/lib/staff/types";
import { photoPath, resizeToJpeg } from "@/lib/staff/image";
import KidCard from "./KidCard";
import PhotoSheet from "./PhotoSheet";
import SendSheet from "./SendSheet";
import MessagesView from "./MessagesView";
import StaffView from "./StaffView";
import FoodCheckView from "./FoodCheckView";
import { isZeroClass } from "@/lib/domain/foodcheck";
import { Welcome, Tour } from "./Tour";
import s from "./staff.module.css";

export type Tab = MealId | "milk" | "comment";
/** 写真の種類：食後／クラス共通の配膳見本／この子だけの配膳見本（除去食など） */
export type PhotoKind = "after" | "sample" | "kidSample";
/** 写真まわりの進行状況（シートを閉じても続く） */
export type PhotoJob = { uploading: PhotoKind | null; analyzing: boolean; error: { code: string; status?: number } | null };
const NO_JOB: PhotoJob = { uploading: null, analyzing: false, error: null };
/** その解析が、いまの食後写真のものか（撮り直す前の結果は使わない） */
export const analysisFits = (a: AnalysisRow, after: PhotoRow | null) =>
  !after ? true : a.result.photo_path ? a.result.photo_path === after.storage_path : a.created_at >= after.created_at;
type View = "input" | "msgs" | "food" | "staff";
export type Ev = (type: string, params?: Record<string, unknown>) => void;

const TAB_NAME: Record<Tab, string> = { lunch: "昼食", snack: "おやつ", milk: "ミルク", comment: "ひとこと" };
const sameContent = (a: Rec, b: Rec) =>
  JSON.stringify([a.meals, a.milk, a.comment, a.absent, a.photo_show]) === JSON.stringify([b.meals, b.milk, b.comment, b.absent, b.photo_show]);

export default function StaffApp({ ctx }: { ctx: StaffCtx }) {
  const router = useRouter();
  const supa = useMemo(() => createClient(), []);
  const { me, facility, date, classes, children, items } = ctx;
  const zeroClasses = ctx.food ? classes.filter((c) => isZeroClass(c.age_label)) : [];

  const [view, setView] = useState<View>("input");
  const [clsId, setClsId] = useState(classes[0]?.id ?? "");
  const [tab, setTab] = useState<Tab>("lunch");
  const [recs, setRecs] = useState<Record<string, Rec>>(ctx.records);
  const recsRef = useRef(recs);
  const [photos, setPhotos] = useState<PhotoRow[]>(ctx.photos);
  const [analyses, setAnalyses] = useState<AnalysisRow[]>(ctx.analyses);
  const [jobs, setJobs] = useState<Record<string, PhotoJob>>({});
  const jobKey = (cid: string, meal: MealId) => `${cid}|${meal}`;
  const setJob = useCallback((cid: string, meal: MealId, patch: Partial<PhotoJob>) => {
    setJobs((j) => ({ ...j, [`${cid}|${meal}`]: { ...(j[`${cid}|${meal}`] ?? NO_JOB), ...patch } }));
  }, []);
  const jobOf = (cid: string, meal: MealId): PhotoJob => jobs[jobKey(cid, meal)] ?? NO_JOB;
  // 写真の保存・解析の途中でページを離れようとしたら確認する（シートを閉じるのは大丈夫）
  const busy = Object.values(jobs).some((j) => j.uploading || j.analyzing);
  useEffect(() => {
    if (!busy) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [busy]);
  const [messages, setMessages] = useState<StaffMessage[]>(ctx.messages);
  const [sheet, setSheet] = useState<null | { kind: "send" } | { kind: "photo"; childId: string; meal: MealId }>(null);
  const [welcome, setWelcome] = useState(!me.tutorial_done);
  const [tour, setTour] = useState<number | null>(null);
  const [toastMsg, setToastMsg] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toast = useCallback((m: string) => {
    setToastMsg(m);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(""), 2200);
  }, []);
  const ev: Ev = useCallback((type, params = {}) => { void logEvent(type, "staff", params, { facility_id: facility.id, staff_id: me.id }); }, [facility.id, me.id]);

  // ---- 献立と状態 ----
  const dishMap = useMemo(() => {
    const m = new Map<string, ResolvedDish[]>();
    for (const c of children) for (const meal of ["lunch", "snack"] as const) m.set(`${c.id}|${meal}`, dishesFor(c, items, meal));
    return m;
  }, [children, items]);
  const dishes = useCallback((c: Child, meal: MealId) => dishMap.get(`${c.id}|${meal}`) ?? [], [dishMap]);
  const stateOf = useCallback((c: Child): ChildState => {
    const r = recs[c.id];
    return childState(c, r ? ({ ...r, child_id: c.id } as unknown as MealRecord) : null, items);
  }, [recs, items]);

  const kids = useMemo(() => children.filter((c) => c.class_id === clsId), [children, clsId]);
  const present = kids.filter((c) => !recs[c.id]?.absent);
  const hasMilk = kids.some(needsMilk);
  const tabs: Tab[] = ["lunch", "snack", ...(hasMilk ? (["milk"] as Tab[]) : []), "comment"];
  const counts = (list: Child[]) => {
    const st = list.map(stateOf);
    return {
      present: st.filter((x) => x !== "absent").length, sent: st.filter((x) => x === "sent").length,
      ready: st.filter((x) => x === "ready" || x === "edited").length, todo: st.filter((x) => x === "todo").length, absent: st.filter((x) => x === "absent").length,
    };
  };
  const cnt = counts(kids);
  const tabDone = (t: Tab) => {
    if (t === "milk" || !present.length) return false;
    if (t === "comment") return present.every((c) => (recs[c.id]?.comment ?? "").trim() !== "");
    return present.every((c) => { const ds = dishes(c, t); return ds.length > 0 && ds.every((d) => recs[c.id]?.meals?.[t]?.[d.key]?.a); });
  };
  const unread = messages.filter((m) => !m.read_at).length;

  // ---- 保存（即時・子どもごとに順番に） ----
  const queue = useRef(new Map<string, Promise<void>>());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const persist = useCallback((childId: string, forceEdited = false) => {
    const prev = queue.current.get(childId) ?? Promise.resolve();
    const run = prev.then(async () => {
      const r = recsRef.current[childId];
      if (!r) return;
      const row: Record<string, unknown> = {
        child_id: childId, facility_id: facility.id, date, meals: r.meals, milk: r.milk, comment: r.comment,
        absent: r.absent, photo_show: r.photo_show, updated_by: me.id,
      };
      if (forceEdited && r.status !== "draft") row.status = "edited";
      const { data, error } = await supa.from("meal_records").upsert(row, { onConflict: "child_id,date" }).select("id,status,sent_at").single();
      if (error || !data) { toast("保存できませんでした。通信を確かめてください"); return; }
      const cur = recsRef.current[childId] ?? r;
      recsRef.current = { ...recsRef.current, [childId]: { ...cur, id: data.id, status: data.status, sent_at: data.sent_at } };
      setRecs(recsRef.current);
    });
    queue.current.set(childId, run);
    return run;
  }, [date, facility.id, me.id, supa, toast]);
  const flushAll = useCallback(async () => {
    for (const [id, t] of timers.current) { clearTimeout(t); void persist(id); }
    timers.current.clear();
    await Promise.all([...queue.current.values()]);
  }, [persist]);

  /** 記録を変える（配信済みなら「修正あり」にする）。debounce はひとこと入力用 */
  const update = useCallback((childId: string, fn: (r: Rec) => Rec, opts: { debounce?: boolean; forceEdited?: boolean } = {}) => {
    const cur = recsRef.current[childId] ?? blankRec();
    const next = fn(structuredClone(cur));
    const changed = !sameContent(cur, next);
    if (!changed && !opts.forceEdited && cur.id) return;
    if ((changed || opts.forceEdited) && next.status === "sent") next.status = "edited";
    recsRef.current = { ...recsRef.current, [childId]: next };
    setRecs(recsRef.current);
    if (opts.debounce) {
      const t = timers.current.get(childId);
      if (t) clearTimeout(t);
      timers.current.set(childId, setTimeout(() => { timers.current.delete(childId); void persist(childId); }, 500));
    } else {
      void persist(childId, opts.forceEdited);
    }
  }, [persist]);

  // ---- 入力操作 ----
  const setAmt = (c: Child, meal: MealId, key: string, a: Amount) => {
    update(c.id, (r) => {
      const old = (r.meals[meal][key] ?? {}) as DishEntry & { ai_a?: string };
      const keepLeft = a !== "おかわり" && a !== "完食";
      const entry: DishEntry & { ai_a?: string } = { ai: false, a, left: keepLeft ? old.left ?? [] : [], reason: isFull(a) ? "" : old.reason ?? "" };
      if (old.ai_a) entry.ai_a = old.ai_a; // AI の推定値（一致率の計測用）
      r.meals[meal][key] = entry;
      return r;
    });
    ev("record_input", { child: c.id, meal, dish: key, amount: a });
  };
  const toggleLeft = (c: Child, meal: MealId, key: string, ing: string) => {
    update(c.id, (r) => {
      const e = r.meals[meal][key] ?? {};
      const l = e.left ?? [];
      r.meals[meal][key] = { ...e, left: l.includes(ing) ? l.filter((x) => x !== ing) : [...l, ing] };
      return r;
    });
    ev("record_input", { child: c.id, meal, dish: key, left: ing });
  };
  const toggleReason = (c: Child, meal: MealId, key: string, reason: string) =>
    update(c.id, (r) => { const e = r.meals[meal][key] ?? {}; r.meals[meal][key] = { ...e, reason: e.reason === reason ? "" : reason }; return r; });
  const toggleAbsent = (c: Child) => update(c.id, (r) => ({ ...r, absent: !r.absent }));
  const addMilk = (c: Child, slot: string, ml: number) => update(c.id, (r) => ({ ...r, milk: [...r.milk, { slot, ml }] }));
  const delMilk = (c: Child, i: number) => update(c.id, (r) => ({ ...r, milk: r.milk.filter((_, j) => j !== i) }));
  const setComment = (c: Child, v: string) => update(c.id, (r) => ({ ...r, comment: v }), { debounce: true });
  const addPhrase = (c: Child, p: string) => update(c.id, (r) => {
    const cur = r.comment.trim();
    return { ...r, comment: cur ? `${/[。.!！?？]$/.test(cur) ? cur : cur + "。"}${p}。` : `${p}。` };
  });

  const bulk = () => {
    if (tab !== "lunch" && tab !== "snack") return;
    let n = 0;
    for (const c of present) {
      const ds = dishes(c, tab);
      const m = recsRef.current[c.id]?.meals?.[tab] ?? {};
      const missing = ds.filter((d) => !m[d.key]?.a);
      if (!missing.length) continue;
      n++;
      update(c.id, (r) => { for (const d of missing) r.meals[tab][d.key] = { a: "完食", left: [], reason: "", ai: false }; return r; });
    }
    ev("record_bulk", { class: clsId, className: clsName, meal: tab, count: n });
    toast(`${n}人を「完食」にしました。違う子だけ直してください`);
  };

  // ---- 配信 ----
  const cls = classes.find((c) => c.id === clsId);
  const clsName = cls?.name ?? "";
  const send = async (list: Child[], single: boolean) => {
    await flushAll();
    const ids = list.map((c) => recsRef.current[c.id]?.id).filter((x): x is string => !!x);
    if (!ids.length) return;
    const { error } = await supa.rpc("send_records", { p_record_ids: ids });
    if (error) { toast("配信できませんでした。通信を確かめてください"); return; }
    const { data } = await supa.from("meal_records").select("id,child_id,status,sent_at").in("id", ids);
    const next = { ...recsRef.current };
    for (const r of data ?? []) if (next[r.child_id]) next[r.child_id] = { ...next[r.child_id], status: r.status, sent_at: r.sent_at };
    recsRef.current = next;
    setRecs(next);
    const time = nowTimeJST();
    ev("record_send", { class: clsId, className: clsName, count: ids.length, time, single });
    toast(single ? `${list[0].name}さんに配信しました（${time}）` : `${clsName} ${ids.length}人に配信しました（${time}）`);
  };

  // ---- 写真 ----
  const photoFor = (c: Child, meal: MealId) => ({
    after: photos.find((p) => p.kind === "after" && p.child_id === c.id && p.meal === meal) ?? null,
    sample: photos.find((p) => p.kind === "sample" && !p.child_id && p.class_id === c.class_id && p.child_type === c.type && p.meal === meal) ?? null,
    kidSample: photos.find((p) => p.kind === "sample" && p.child_id === c.id && p.meal === meal) ?? null,
  });
  const uploadPhoto = async (c: Child, meal: MealId, kind: PhotoKind, file: File): Promise<boolean> => {
    let img: { blob: Blob; dataUrl: string };
    try { img = await resizeToJpeg(file); } catch { toast("画像を読み込めませんでした"); return false; }
    const dbKind = kind === "after" ? "after" : "sample";
    const path = photoPath({ facilityId: facility.id, date, kind: dbKind, meal, childId: c.id, classId: c.class_id ?? "", childType: c.type, forKid: kind === "kidSample" });
    const up = await supa.storage.from("meal-photos").upload(path, img.blob, { contentType: "image/jpeg", upsert: true });
    if (up.error) { toast("写真を保存できませんでした。通信を確かめてください"); return false; }
    const old = photoFor(c, meal)[kind];
    const now = new Date().toISOString();
    let row: PhotoRow | null = null;
    if (old) {
      const { data, error } = await supa.from("meal_photos").update({ storage_path: path, created_by: me.id, created_at: now }).eq("id", old.id).select("id,kind,meal,child_id,class_id,child_type,storage_path,created_at").single();
      if (!error && data) { row = { ...(data as PhotoRow), url: img.dataUrl }; void supa.storage.from("meal-photos").remove([old.storage_path]); }
    } else {
      const ins: Record<string, unknown> = kind === "after"
        ? { facility_id: facility.id, date, meal, kind: "after", child_id: c.id, storage_path: path, created_by: me.id }
        : kind === "kidSample"
          ? { facility_id: facility.id, date, meal, kind: "sample", child_id: c.id, storage_path: path, created_by: me.id }
          : { facility_id: facility.id, date, meal, kind: "sample", class_id: c.class_id, child_type: c.type, storage_path: path, created_by: me.id };
      const { data, error } = await supa.from("meal_photos").insert(ins).select("id,kind,meal,child_id,class_id,child_type,storage_path,created_at").single();
      if (!error && data) row = { ...(data as PhotoRow), url: img.dataUrl };
    }
    if (!row) { toast("写真を保存できませんでした"); return false; }
    const saved = row;
    setPhotos((ps) => [...ps.filter((p) => p.id !== saved.id), saved]);
    if (kind === "after") {
      // 食後写真を撮り直したら前回のAI結果は使わない。記録に触れて「修正あり」にする
      setAnalyses((as) => as.filter((a) => !(a.child_id === c.id && a.meal === meal)));
      update(c.id, (r) => r, { forceEdited: true });
    }
    ev("photo_upload", { child: c.id, meal, kind });
    return true;
  };
  const deletePhoto = async (c: Child, meal: MealId, kind: PhotoKind): Promise<boolean> => {
    const old = photoFor(c, meal)[kind];
    if (!old) return true;
    const { error } = await supa.from("meal_photos").delete().eq("id", old.id);
    if (error) { toast("写真を削除できませんでした。通信を確かめてください"); return false; }
    void supa.storage.from("meal-photos").remove([old.storage_path]);
    setPhotos((ps) => ps.filter((x) => x.id !== old.id));
    if (kind === "after") {
      // 食後写真がなくなったら、その写真のAI結果も使わない。記録は「修正あり」にする
      setAnalyses((as) => as.filter((a) => !(a.child_id === c.id && a.meal === meal)));
      update(c.id, (r) => r, { forceEdited: true });
    }
    ev("photo_delete", { child: c.id, meal, kind });
    toast("写真を削除しました");
    return true;
  };
  const analyze = async (c: Child, meal: MealId): Promise<{ ok: true } | { ok: false; error: string; status?: number }> => {
    try {
      const res = await fetch("/api/staff/analyze", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ childId: c.id, date, meal }) });
      const j = await res.json();
      if (!j.ok) return { ok: false, error: j.error ?? "failed", status: j.status };
      setAnalyses((as) => [{ child_id: c.id, meal, created_at: j.created_at, model: j.model, result: j.result as AiResult }, ...as]);
      return { ok: true };
    } catch {
      return { ok: false, error: "failed" };
    }
  };
  /** 解析をはじめる。シートを閉じても、次の子へ進んでも、ここで最後まで動く */
  const startAnalyze = async (c: Child, meal: MealId) => {
    setJob(c.id, meal, { analyzing: true, error: null });
    const r = await analyze(c, meal);
    setJob(c.id, meal, { analyzing: false, error: r.ok ? null : { code: r.error, status: r.status } });
    if (!r.ok) toast(`${c.name}さんの写真を解析できませんでした`);
  };
  /** 写真を保存する。食後の写真なら、そのまま解析まで進める */
  const pickPhoto = async (c: Child, meal: MealId, kind: PhotoKind, file: File) => {
    setJob(c.id, meal, { uploading: kind, ...(kind === "after" ? { error: null } : {}) });
    const ok = await uploadPhoto(c, meal, kind, file);
    setJob(c.id, meal, { uploading: null });
    if (ok && kind === "after" && ctx.ai.connected) await startAnalyze(c, meal);
  };
  const removePhoto = async (c: Child, meal: MealId, kind: PhotoKind) => {
    setJob(c.id, meal, { uploading: kind });
    const ok = await deletePhoto(c, meal, kind);
    setJob(c.id, meal, { uploading: null, ...(ok && kind === "after" ? { error: null } : {}) });
  };
  /** 園児カードに出す写真・AIの状態 */
  const aiStatus = (c: Child, meal: MealId): "uploading" | "analyzing" | "error" | "result" | "applied" | null => {
    const j = jobOf(c.id, meal);
    if (j.uploading === "after") return "uploading";
    if (j.analyzing) return "analyzing";
    if (j.error) return "error";
    const after = photoFor(c, meal).after;
    const a = analyses.find((x) => x.child_id === c.id && x.meal === meal && analysisFits(x, after));
    if (!a) return null;
    const m = recs[c.id]?.meals?.[meal];
    const applied = a.result.dishes.some((d) => d.amount) && a.result.dishes.every((d) => !d.amount || m?.[d.key]?.ai);
    return applied ? "applied" : "result";
  };
  const applyAmt = (c: Child, meal: MealId, res: AiResult) => {
    const ds = res.dishes.filter((d) => d.amount);
    update(c.id, (r) => {
      for (const d of ds) {
        const a = d.amount as Amount;
        r.meals[meal][d.key] = { a, left: a === "完食" || a === "おかわり" ? [] : d.left, reason: "", ai: true, ai_a: (d.aiAmount !== undefined ? d.aiAmount : a) ?? a } as DishEntry;
      }
      return r;
    });
    ev("ai_apply", { child: c.id, meal, item: "amount", dishes: ds.length });
    toast("食べた量を入力欄に反映しました");
  };
  const applyCmt = (c: Child, meal: MealId, text: string) => {
    update(c.id, (r) => ({ ...r, comment: text.trim() }));
    ev("ai_apply", { child: c.id, meal, item: "comment" });
  };
  const togglePhotoShow = (c: Child, meal: MealId) => {
    const on = !(recsRef.current[c.id]?.photo_show ?? false);
    update(c.id, (r) => ({ ...r, photo_show: on }));
    ev("ai_apply", { child: c.id, meal, item: on ? "photo_on" : "photo_off" });
  };

  // ---- 保護者から ----
  const markRead = async (m: StaffMessage) => {
    const now = new Date().toISOString();
    const { error } = await supa.from("parent_messages").update({ read_at: now, read_by: me.id }).eq("id", m.id);
    if (error) { toast("更新できませんでした"); return; }
    setMessages((ms) => ms.map((x) => (x.id === m.id ? { ...x, read_at: now } : x)));
    ev("msg_read", { kind: m.kind });
  };
  // 保護者からの新しい連絡は、届いたらすぐ表示する（Supabase Realtime）。
  // つながらない場合に備えて、5分ごとと画面に戻ったときにも確かめる。
  useEffect(() => {
    const kidMap = new Map(children.map((c) => [c.id, c]));
    const clsMap = new Map(classes.map((c) => [c.id, c.name]));
    const refresh = async () => {
      const { data } = await supa.from("parent_messages").select("id,kind,body,created_at,read_at,child_id").eq("facility_id", facility.id).order("created_at", { ascending: false }).limit(200);
      if (!data) return;
      setMessages((old) => {
        const known = new Map(old.map((m) => [m.id, m]));
        return data.map((m) => {
          const k = m.child_id ? kidMap.get(m.child_id) : undefined;
          return known.get(m.id) ? { ...known.get(m.id)!, read_at: m.read_at } : {
            ...m, childName: k?.name ?? "保護者", className: (k?.class_id && clsMap.get(k.class_id)) || "",
          };
        });
      });
    };
    const ch = supa
      .channel(`parent_messages:${facility.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "parent_messages", filter: `facility_id=eq.${facility.id}` }, () => { void refresh(); })
      .subscribe((status) => { if (status === "SUBSCRIBED") void refresh(); });
    const t = setInterval(refresh, 5 * 60_000);
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
      void supa.removeChannel(ch);
    };
  }, [children, classes, facility.id, supa]);

  // ---- 起動・クラス切替 ----
  useEffect(() => { ev("staff_open", { class: clsId }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const pickClass = (id: string) => {
    setClsId(id);
    const ks = children.filter((c) => c.class_id === id);
    if (tab === "milk" && !ks.some(needsMilk)) setTab("lunch");
    ev("staff_open", { class: id });
  };
  const pickTab = (t: Tab) => { setTab(t); window.scrollTo({ top: 0 }); };
  const pickView = (v: View) => { setView(v); window.scrollTo({ top: 0 }); };

  const finishTutorial = async (complete: boolean) => {
    setTour(null);
    await supa.from("staff_accounts").update({ tutorial_done: true }).eq("id", me.id);
    if (complete) { ev("tutorial_complete", { steps: 5 }); toast("準備OK。まず「まとめて完食」から始めましょう"); }
  };

  // 日付の切り替え（今日の前後30日をカレンダーから）。保存を流してから、その日の画面を開き直す
  const [calOpen, setCalOpen] = useState(false);
  const closeCal = useCallback(() => setCalOpen(false), []);
  const pickDate = async (d: string) => {
    setCalOpen(false);
    if (d === date) return;
    await flushAll();
    router.push(d === ctx.dateRange.today ? "/staff" : `/staff?date=${encodeURIComponent(d)}`);
  };

  const doLogout = async (switchOnly: boolean) => {
    await flushAll();
    await logout();
    const d = new URLSearchParams(window.location.search).get("date");
    const q = d ? `date=${encodeURIComponent(d)}` : "";
    router.replace(switchOnly ? `/staff/login?fac=${encodeURIComponent(facility.code)}${q ? "&" + q : ""}` : `/staff/login${q ? "?" + q : ""}`);
    router.refresh();
  };

  // 画面を離れる前に保存を流す
  useEffect(() => {
    const h = () => { for (const [id, t] of timers.current) { clearTimeout(t); void persist(id); } };
    window.addEventListener("pagehide", h);
    return () => window.removeEventListener("pagehide", h);
  }, [persist]);

  // ---- 園児データなし ----
  if (!children.length) {
    return (
      <main className={s.page}>
        <div className={s.wrapLogin}>
          <div className={s.card}>
            <p className={s.eyebrow}>{facility.name}（{facility.code}）</p>
            <p className={s.hint} style={{ fontSize: 14 }}>園児のデータがまだありません。Sketchbookが献立Laboのデータを取り込むと、ここで食べた量を入力できるようになります。</p>
            <button className={s.primary} onClick={() => doLogout(false)}>ログアウト</button>
          </div>
        </div>
      </main>
    );
  }

  const isMeal = tab === "lunch" || tab === "snack";
  const pending = isMeal ? present.filter((c) => dishes(c, tab).some((d) => !recs[c.id]?.meals?.[tab]?.[d.key]?.a)).length : 0;
  const readyKids = kids.filter((c) => { const st = stateOf(c); return st === "ready" || st === "edited"; });
  const todoKids = kids.filter((c) => stateOf(c) === "todo");
  const noMenu = !items.length;
  const shownKids = tab === "milk" ? kids.filter(needsMilk) : kids;
  const photoSheet = sheet?.kind === "photo" ? children.find((c) => c.id === sheet.childId) : undefined;
  const phOrder = photoSheet ? children.filter((x) => x.class_id === photoSheet.class_id && !recs[x.id]?.absent) : [];
  const phIdx = photoSheet ? phOrder.findIndex((x) => x.id === photoSheet.id) : -1;
  const phNext = phIdx >= 0 ? phOrder[phIdx + 1] : undefined;
  const phFor = photoSheet && sheet?.kind === "photo" ? photoFor(photoSheet, sheet.meal) : null;
  const phAn = photoSheet && sheet?.kind === "photo"
    ? analyses.find((a) => a.child_id === photoSheet.id && a.meal === sheet.meal && analysisFits(a, phFor?.after ?? null)) ?? null
    : null;

  return (
    <main className={s.page}>
      <div className={s.wrap} style={view === "food" ? { maxWidth: 1180 } : undefined}>
        <header className={s.hdr}>
          <div className={s.hdrTop}>
            <div style={{ minWidth: 0 }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- 小さなSVGのロゴ */}
              <img className={s.hdrLogo} src="/brand/logo.svg" alt="baby's fun" width={125} height={22} />
              <p className={s.hdrSub}>おうちごはん｜保育園の管理画面・園ID {facility.code}・入力：{me.name}さん</p>
              <p className={s.hdrName}>{facility.name}</p>
            </div>
            <div className={s.hdrRight}>
              <button type="button" className={s.datePill} aria-haspopup="dialog" aria-label={`入力する日：${dateLabel(date)}。押すとカレンダーで選べます`} onClick={() => setCalOpen(true)}>
                {dateLabel(date)} ▾
              </button>
              <button className={s.howBtn} onClick={() => setWelcome(true)}>使い方</button>
            </div>
          </div>
          <div className={s.viewTabs} role="tablist" aria-label="画面の切り替え">
            <button role="tab" className={s.viewTab} aria-selected={view === "input"} onClick={() => pickView("input")}>食べた量の入力</button>
            <button role="tab" className={s.viewTab} aria-selected={view === "msgs"} onClick={() => pickView("msgs")}>
              保護者から{unread > 0 && <span className={s.badge} aria-label={`未読 ${unread}件`}>{unread}</span>}
            </button>
            {zeroClasses.length > 0 && <button role="tab" className={s.viewTab} aria-selected={view === "food"} onClick={() => pickView("food")}>食材チェック</button>}
            {me.role === "admin" && <button role="tab" className={s.viewTab} aria-selected={view === "staff"} onClick={() => pickView("staff")}>職員</button>}
          </div>
        </header>

        {view === "input" && (
          <div className={s.stack}>
            <div className={s.clsTabs} role="tablist" aria-label="クラス" data-tour="cls">
              {classes.map((c) => {
                const k = counts(children.filter((x) => x.class_id === c.id));
                return (
                  <button key={c.id} role="tab" className={s.clsTab} aria-selected={clsId === c.id} onClick={() => pickClass(c.id)}>
                    <b>{c.name}</b><span>{c.age_label}・配信 {k.sent}/{k.present}人</span>
                  </button>
                );
              })}
            </div>
            <div className={s.mealTabs} role="tablist" aria-label="食事" data-tour="meal">
              {tabs.map((t, i) => {
                const done = tabDone(t);
                return (
                  <button key={t} role="tab" className={s.mealTab} aria-selected={tab === t} onClick={() => pickTab(t)}>
                    <span className={`${s.num} ${done ? s.numDone : ""}`} aria-label={done ? "全員入力済み" : undefined}>{done ? "✓" : i + 1}</span>
                    {TAB_NAME[t]}{(t === "milk" || t === "comment") && <small>任意</small>}
                  </button>
                );
              })}
            </div>
            <div className={s.prog}>
              <div className={s.progTop}>
                <b>配信 {cnt.sent}／{cnt.present}人</b>
                <span>入力済み {cnt.ready}・未入力 {cnt.todo}{cnt.absent ? `・欠席 ${cnt.absent}` : ""}</span>
              </div>
              <div className={s.bar} aria-hidden>
                <i className={s.barSent} style={{ width: `${cnt.present ? (cnt.sent / cnt.present) * 100 : 0}%` }} />
                <i className={s.barReady} style={{ width: `${cnt.present ? (cnt.ready / cnt.present) * 100 : 0}%` }} />
              </div>
              <p className={s.hint}>目安：お迎え前（16:30）までに配信</p>
            </div>
            {noMenu && <p className={s.warn}>{dateLabel(date)}の献立がまだ取り込まれていません。献立が入ると、料理ごとに量を入力できます。</p>}
            {tab === "milk" && <p className={s.hintBox}>ミルクは任意です。量をタップすると追加されます（離乳食 完了期の子は表示していません）。</p>}
            {tab === "comment" && <p className={s.hintBox}>任意です。定型文をタップすると追記されます。保護者アプリの「保育士からのひとこと」に表示されます。</p>}
            {isMeal && (
              <button className={s.bulk} data-tour="bulk" disabled={pending === 0} onClick={bulk}>
                {pending > 0
                  ? <>まだの子 {pending}人を「完食」にする<small>そのあと、違う子だけタップして直します</small></>
                  : <>{TAB_NAME[tab]}は全員入力済みです<small>直したい子は量をタップ</small></>}
              </button>
            )}
            {shownKids.map((c, i) => (
              <div key={c.id} data-tour={i === 0 ? "kid" : undefined}>
                <KidCard
                  child={c} rec={recs[c.id] ?? null} state={stateOf(c)} tab={tab} date={date}
                  dishes={isMeal ? dishes(c, tab) : []} photo={isMeal ? photoFor(c, tab).after : null}
                  ai={isMeal ? aiStatus(c, tab) : null}
                  onAmt={(meal, key, a) => setAmt(c, meal, key, a)} onLeft={(meal, key, ing) => toggleLeft(c, meal, key, ing)}
                  onReason={(meal, key, r) => toggleReason(c, meal, key, r)} onAbsent={() => toggleAbsent(c)}
                  onMilk={(slot, ml) => addMilk(c, slot, ml)} onDelMilk={(i2) => delMilk(c, i2)}
                  onComment={(v) => setComment(c, v)} onPhrase={(p) => addPhrase(c, p)}
                  onPhoto={() => setSheet({ kind: "photo", childId: c.id, meal: tab === "snack" ? "snack" : "lunch" })}
                  onSendOne={() => void send([c], true)}
                />
              </div>
            ))}
          </div>
        )}
        {view === "msgs" && <MessagesView messages={messages} onRead={markRead} />}
        {view === "food" && ctx.food && zeroClasses.length > 0 && (
          <FoodCheckView
            kids={children.filter((c) => zeroClasses.some((z) => z.id === c.class_id) || ctx.food!.done.includes(c.id))}
            classNames={Object.fromEntries(classes.map((c) => [c.id, c.name]))} items={items} food={ctx.food}
            dateLabel={dateLabel(date)} canEdit={me.role === "admin"} toast={toast} />
        )}
        {view === "staff" && me.role === "admin" && <StaffView me={me} initial={ctx.staff} toast={toast} />}

        <div className={s.bottomLinks}>
          <button className={s.linkBtn} onClick={() => doLogout(true)}>入力する人を切り替える</button>
          <button className={s.linkBtn} onClick={() => doLogout(false)}>ログアウト（園ID {facility.code}）</button>
        </div>
      </div>

      {view === "input" && (
        <div className={s.footer}>
          <div className={s.footerIn}>
            <div className={s.footerTxt}>
              {clsName}　配信できる子 {readyKids.length}人
              {todoKids.length > 0 && <><br /><span>未入力 {todoKids.length}人は配信されません</span></>}
            </div>
            <button className={s.sendBtn} data-tour="send" disabled={!readyKids.length} onClick={() => setSheet({ kind: "send" })}>
              保護者に配信（{readyKids.length}人）
            </button>
          </div>
        </div>
      )}

      {sheet?.kind === "send" && (
        <SendSheet clsName={clsName} ready={readyKids} todo={todoKids} recs={recs}
          onClose={() => setSheet(null)} onSend={async () => { setSheet(null); await send(readyKids, false); }} />
      )}
      {calOpen && <DateCalendar date={date} range={ctx.dateRange} onPick={(d) => void pickDate(d)} onClose={closeCal} />}
      {sheet?.kind === "photo" && photoSheet && (
        <PhotoSheet key={`${photoSheet.id}|${sheet.meal}|${phAn?.created_at ?? ""}`}
          child={photoSheet} meal={sheet.meal} date={date} index={phIdx + 1} total={phOrder.length} nextKid={phNext}
          rec={recs[photoSheet.id] ?? null} dishes={dishes(photoSheet, sheet.meal)} after={phFor?.after ?? null} sample={phFor?.sample ?? null}
          kidSample={phFor?.kidSample ?? null}
          analysis={phAn?.result ?? null} analysisAt={phAn?.created_at ?? null} ai={ctx.ai} job={jobOf(photoSheet.id, sheet.meal)}
          kids={phOrder.map((x) => ({ id: x.id, name: x.name, status: aiStatus(x, sheet.meal) }))}
          onPick={(id) => setSheet({ kind: "photo", childId: id, meal: sheet.meal })}
          onUpload={(kind, f) => void pickPhoto(photoSheet, sheet.meal, kind, f)}
          onDelete={(kind) => void removePhoto(photoSheet, sheet.meal, kind)}
          onAnalyze={() => void startAnalyze(photoSheet, sheet.meal)}
          onApplyAmt={(r) => applyAmt(photoSheet, sheet.meal, r)}
          onApplyCmt={(t) => { applyCmt(photoSheet, sheet.meal, t); toast("ひとことに反映しました"); }}
          onApplyBoth={(r, t) => { if (r) applyAmt(photoSheet, sheet.meal, r); if (t !== null) applyCmt(photoSheet, sheet.meal, t); toast("まとめて反映しました"); }}
          onTogglePhoto={() => togglePhotoShow(photoSheet, sheet.meal)}
          onNext={() => (phNext ? setSheet({ kind: "photo", childId: phNext.id, meal: sheet.meal }) : setSheet(null))}
          onClose={() => setSheet(null)}
        />
      )}

      {welcome && (
        <Welcome
          onTour={() => { setWelcome(false); setView("input"); setTab("lunch"); window.scrollTo({ top: 0 }); setTour(0); }}
          onLater={() => { setWelcome(false); void finishTutorial(false); }}
        />
      )}
      {tour !== null && <Tour step={tour} onStep={setTour} onClose={() => void finishTutorial(false)} onDone={() => void finishTutorial(true)} />}
      {toastMsg && <div className={s.toast} role="status">{toastMsg}</div>}
    </main>
  );
}
