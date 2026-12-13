"use client";
import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { STL, STATUS_ORDER, pct, type KpiId } from "@/lib/admin/constants";
import type { ClassBar } from "@/lib/admin/load";
import { createFacility, createPrincipal, resetPrincipalPin, saveLabo, setFacilityStatus } from "@/lib/admin/actions/facilities";
import { ClassBars, KpiList } from "./Kpi";
import { InputBars } from "./LineChart";
import { useToast } from "./Toast";

export interface FacView {
  id: string; code: string; name: string; area: string; status: string; labo_id: string | null; created_at: string;
  m: { kids: number; families: number; kpi: Record<KpiId, number | null> }; last: string;
  series: { date: string; input: number | null; view: number | null }[]; bars: ClassBar[];
  staff: { id: string; name: string; role: string }[];
  setup: { imported: boolean; families: number; linked: number; tutorial: boolean };
}
type SortKey = "code" | "name" | "status" | "kids" | "input" | "pickup" | "login" | "view" | "last";
const COLS: { k: SortKey; label: string; n?: boolean }[] = [
  { k: "code", label: "保育園ID" }, { k: "name", label: "保育園" }, { k: "status", label: "状況" }, { k: "kids", label: "0〜2歳児", n: true },
  { k: "input", label: "入力率", n: true }, { k: "pickup", label: "お迎え前配信", n: true }, { k: "login", label: "初回ログイン", n: true },
  { k: "view", label: "当日閲覧", n: true }, { k: "last", label: "最終配信" },
];
const ASC_FIRST: SortKey[] = ["name", "status", "last", "code"];

export function FacilityConsole({ facs, nextCode, initialSel }: { facs: FacView[]; nextCode: string; initialSel?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [filter, setFilter] = useState<string>(initialSel ? "all" : "p0");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ k: SortKey; asc: boolean }>({ k: "input", asc: false });
  const [sel, setSel] = useState<string | null>(initialSel ?? facs.find((f) => f.status === "p0")?.id ?? facs[0]?.id ?? null);
  const [pin, setPin] = useState<{ fac: string; name: string; pin: string } | null>(null);
  const [form, setForm] = useState(false);

  const val = (f: FacView, k: SortKey): string | number | null => {
    switch (k) {
      case "code": return f.code; case "name": return f.name; case "status": return STATUS_ORDER.indexOf(f.status as never);
      case "kids": return f.m.kids; case "last": return f.last || null;
      default: return f.m.kpi[k as KpiId];
    }
  };
  const counts = Object.fromEntries(["all", ...STATUS_ORDER].map((s) => [s, s === "all" ? facs.length : facs.filter((f) => f.status === s).length]));
  const list = useMemo(() => {
    const qq = q.trim().toUpperCase();
    const l = facs.filter((f) => (filter === "all" || f.status === filter) && (!qq || [f.name, f.area, f.code, f.labo_id ?? ""].join(" ").toUpperCase().includes(qq)));
    return l.sort((a, b) => {
      const x = val(a, sort.k), y = val(b, sort.k);
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "ja");
      return sort.asc ? c : -c;
    });
  }, [facs, filter, q, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = facs.find((f) => f.id === sel) ?? null;
  const pick = (id: string) => { setSel(id); setPin(null); };

  return (
    <>
      <div className="ph">
        <div>
          <h1>保育園管理</h1>
          <p>Sketchbook契約の保育園と、おうちごはんの導入状況。保育園IDは園の管理画面へのログインに使います。</p>
        </div>
        <div className="acts">
          <button className="btn pri" type="button" onClick={() => setForm(true)}>＋ 保育園を登録</button>
        </div>
      </div>
      {form && (
        <RegisterForm nextCode={nextCode} onClose={() => setForm(false)} onDone={(r) => {
          setForm(false); setFilter("all"); setSel(r.id);
          setPin(r.pin ? { fac: r.id, name: r.principal ?? "", pin: r.pin } : null);
          toast(`${r.name}に保育園ID ${r.code} を発番しました`);
          router.refresh();
        }} />
      )}
      <div className="row-g">
        <div className="seg" role="group" aria-label="状況で絞り込む">
          {["all", ...STATUS_ORDER].map((s) => (
            <button key={s} type="button" className="btn sm" aria-pressed={filter === s} onClick={() => setFilter(s)}>
              {s === "all" ? "すべて" : STL[s as keyof typeof STL]} {counts[s]}
            </button>
          ))}
        </div>
        <input type="search" aria-label="保育園を検索" placeholder="保育園名・地域・ID で検索" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 240 }} />
      </div>
      <div className="two">
        <div className="card" style={{ padding: 0 }}>
          <div className="tw" style={{ border: "none" }}>
            <table>
              <thead>
                <tr>
                  {COLS.map((c) => (
                    <th key={c.k} className={c.n ? "n" : ""} aria-sort={sort.k === c.k ? (sort.asc ? "ascending" : "descending") : "none"}>
                      <button type="button" onClick={() => setSort((s) => (s.k === c.k ? { k: c.k, asc: !s.asc } : { k: c.k, asc: ASC_FIRST.includes(c.k) }))}>
                        {c.label}{sort.k === c.k ? (sort.asc ? " ▲" : " ▼") : ""}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.map((f) => (
                  <tr key={f.id} className="click" aria-selected={f.id === sel} onClick={() => pick(f.id)} tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") pick(f.id); }}>
                    <td><code>{f.code}</code></td>
                    <td><b>{f.name}</b>{f.status === "p0" && <> <span className="tag live">ライブ</span></>}<div className="sub">{f.area || "—"}</div></td>
                    <td><span className={`tag ${f.status}`}>{STL[f.status as keyof typeof STL]}</span></td>
                    <td className="n">{f.m.kids}</td>
                    <td className="n">{pct(f.m.kpi.input)}</td>
                    <td className="n">{pct(f.m.kpi.pickup)}</td>
                    <td className="n">{pct(f.m.kpi.login)}</td>
                    <td className="n">{pct(f.m.kpi.view)}</td>
                    <td>{f.last || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {list.length === 0 && <div className="empty">該当する保育園はありません</div>}
          </div>
        </div>
        <div className="card">
          {!cur ? <p className="sub">保育園を選ぶと詳細が表示されます</p> : (
            <FacDetail key={cur.id} f={cur} pin={pin?.fac === cur.id ? pin : null} onPin={(name, p) => setPin({ fac: cur.id, name, pin: p })} />
          )}
        </div>
      </div>
    </>
  );
}

function RegisterForm({ nextCode, onClose, onDone }: { nextCode: string; onClose: () => void; onDone: (r: { id: string; code: string; name: string; pin?: string; principal?: string }) => void }) {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form className="card" ref={ref} aria-label="保育園を登録" onSubmit={async (e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const v = (k: string) => String(fd.get(k) ?? "");
      setBusy(true); setErr("");
      const r = await createFacility({ name: v("name"), area: v("area"), labo: v("labo"), principal: v("principal"), status: v("status") });
      setBusy(false);
      if (!r.ok) { setErr(r.error); return; }
      onDone({ id: r.id, code: r.code, name: v("name").trim(), pin: r.pin, principal: r.principal });
    }}>
      <h2>保育園を登録</h2>
      <p className="sub" style={{ margin: 0 }}>登録すると保育園IDを発番します。園長の名前を入れると、園長のアカウント（4桁のPIN）も作ります。園は保育園ID（または献立Laboの園ID）＋PINで「保育園の管理画面」にログインします。保育士さんのアカウントは園長が追加します。</p>
      <div className="form">
        {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
        <label className="f">保育園名（必須）<input name="name" placeholder="例：さくら保育園" autoFocus /></label>
        <label className="f">地域<input name="area" placeholder="例：東京都 世田谷区" /></label>
        <label className="f">献立Laboの園ID<input name="labo" placeholder="例：K1002" /></label>
        <label className="f">園長の名前（ひらがな）<input name="principal" placeholder="例：やまだ" /></label>
        <label className="f">状況
          <select name="status" defaultValue="ready">{STATUS_ORDER.map((s) => <option key={s} value={s}>{STL[s]}</option>)}</select>
        </label>
      </div>
      {err && <p className="msg-err" role="alert" style={{ margin: 0 }}>{err}</p>}
      <div className="row-g">
        <button className="btn pri" type="submit" disabled={busy}>登録してIDを発番（{nextCode}）</button>
        <button className="btn" type="button" onClick={() => { ref.current?.reset(); setErr(""); onClose(); }}>やめる</button>
      </div>
    </form>
  );
}

function FacDetail({ f, pin, onPin }: { f: FacView; pin: { name: string; pin: string } | null; onPin: (name: string, pin: string) => void }) {
  const router = useRouter();
  const toast = useToast();
  const [labo, setLabo] = useState(f.labo_id ?? "");
  const [pname, setPname] = useState("");
  const live = f.status === "p0";
  const url = `/staff/login#${f.code}`;
  const copy = async (t: string, msg: string) => { try { await navigator.clipboard.writeText(t); toast(msg); } catch { toast("コピーできませんでした"); } };
  const admins = f.staff.filter((s) => s.role === "admin");
  const steps = [
    { label: "説明会", ok: ["brief", "ready", "p0"].includes(f.status) },
    { label: "契約", ok: ["ready", "p0"].includes(f.status) },
    { label: "保育園IDの発番", ok: true, note: `${f.code}（${f.created_at.slice(0, 10).replace(/-/g, "/")}）` },
    { label: "園児データの取り込み（献立Labo）", ok: f.setup.imported, note: `在園の0〜2歳児 ${f.m.kids}人` },
    { label: "招待コードの配布", ok: f.setup.linked > 0, note: `${f.setup.families}家庭中 ${f.setup.linked}家庭がアプリにつながっています` },
    { label: "園の入力チュートリアル", ok: f.setup.tutorial },
  ];
  return (
    <>
      <div>
        <h2>{f.name} {live && <span className="tag live">ライブ</span>}</h2>
        <div className="sub">{f.area || "—"}・0〜2歳児 {f.m.kids}人・{f.m.families}家庭</div>
      </div>
      <div className="idbox">
        <div className="row"><div><div className="sub">保育園ID</div><div className="code">{f.code}</div></div>
          <button className="btn sm" type="button" onClick={() => copy(f.code, "保育園IDをコピーしました")}>コピー</button></div>
        <div className="row-g"><span className="sub">保育園の管理画面</span>
          <a className="btn sm" href={url} target="_blank" rel="noreferrer">このIDで開く</a>
          <button className="btn sm" type="button" onClick={() => copy(location.origin + url, "URLをコピーしました")}>URLをコピー</button></div>
        <div>
          <label className="f">献立Laboの園ID
            <span className="row-g">
              <input value={labo} placeholder="未設定" onChange={(e) => setLabo(e.target.value)} style={{ flex: 1 }} />
              <button className="btn sm" type="button" onClick={async () => {
                const r = await saveLabo(f.id, labo);
                if (!r.ok) { toast(r.error); return; }
                setLabo(labo.trim().toUpperCase()); toast("献立Laboの園IDを保存しました"); router.refresh();
              }}>保存</button>
            </span>
          </label>
          <span className="sub">CSVの「施設ID」列とログインに使います</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <b style={{ fontSize: 13 }}>保育士アカウント {f.staff.length}人{admins.length ? `（園長 ${admins.map((a) => a.name).join("・")}）` : ""}</b>
          {pin && (
            <div className="pinbox" role="status">
              <span>{pin.name}さんのPIN</span><b>{pin.pin}</b>
              <small>この画面を閉じると二度と表示しません。園長に直接お伝えください。</small>
            </div>
          )}
          {admins.length > 0 ? admins.map((a) => (
            <button key={a.id} className="btn sm" type="button" onClick={async () => {
              const r = await resetPrincipalPin(a.id);
              if (!r.ok) { toast(r.error); return; }
              onPin(a.name, r.pin); toast("PINを再発行しました");
            }}>{a.name}さんのPINを再発行</button>
          )) : (
            <span className="row-g">
              <input aria-label="園長の名前" placeholder="園長の名前（ひらがな）" value={pname} onChange={(e) => setPname(e.target.value)} style={{ flex: 1 }} />
              <button className="btn sm" type="button" onClick={async () => {
                if (!pname.trim()) { toast("園長の名前を入れてください"); return; }
                const r = await createPrincipal(f.id, pname);
                if (!r.ok) { toast(r.error); return; }
                onPin(pname.trim(), r.pin); setPname(""); toast("園長のアカウントを作りました"); router.refresh();
              }}>園長のアカウントを作る</button>
            </span>
          )}
          <span className="sub">保育士さんのアカウントは、園長が保育園の管理画面の「職員」から追加します。</span>
        </div>
        <label className="f">状況
          <select value={f.status} onChange={async (e) => {
            const r = await setFacilityStatus(f.id, e.target.value);
            toast(r.ok ? "状況を変更しました" : r.error); router.refresh();
          }}>{STATUS_ORDER.map((s) => <option key={s} value={s}>{STL[s]}</option>)}</select>
        </label>
      </div>
      {live ? (
        <>
          <h3>今日のクラス別</h3>
          <ClassBars bars={f.bars} last={f.last} />
          <h3>入力率（直近14日）</h3>
          <InputBars data={f.series} />
          <KpiList kpi={f.m.kpi} />
          <Link className="btn" href={`/admin/kids?fac=${f.id}`}>園児管理</Link>
        </>
      ) : (
        <>
          <p className="p" style={{ fontSize: 13 }}>状況：{STL[f.status as keyof typeof STL]}。導入前のため、計測データはまだありません。</p>
          <h3>導入チェックリスト</h3>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
            {steps.map((s) => (
              <li key={s.label} className="row" style={{ fontSize: 13, alignItems: "flex-start" }}>
                <span>{s.label}{s.note && <><br /><span className="sub">{s.note}</span></>}</span>
                <span className={`badge ${s.ok ? "ok" : "wait"}`}>{s.ok ? "✓ 済" : "まだ"}</span>
              </li>
            ))}
          </ul>
          <Link className="btn" href={`/admin/kids?fac=${f.id}`}>園児管理</Link>
        </>
      )}
    </>
  );
}
