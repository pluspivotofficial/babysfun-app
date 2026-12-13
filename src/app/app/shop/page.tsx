import { Suspense } from "react";
import { io } from "next/cache";
import { Loading } from "@/components/parent/b/Loading";
import CONTENT from "@/lib/content";
import { loadFamily } from "@/lib/parent/load";
import { pickDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { TabBar } from "@/components/parent/Shell";
import { ScreenView } from "@/components/parent/b/ScreenView";
import { headcount, loadPlanMode } from "@/lib/parent/b/data";
import { mdw, planDates, setPrice } from "@/lib/parent/b/plan";
import { ShopClient, type ShopGroup } from "./ShopClient";

export const metadata = { title: "買い物リスト" };

type Raw = { t: string; items: [string, string, string][] };

export default function ShopPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <Suspense fallback={<Loading />}><Inner searchParams={searchParams} /></Suspense>;
}

async function Inner({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await io();
  const sp = await searchParams;
  const ctx = await loadFamily();
  const date = pickDate(sp.date);
  const pd = planDates(date);
  const supabase = await createClient();
  const [mode, { data: checks }, { data: extras }] = await Promise.all([
    loadPlanMode(ctx.family.id, pd.weekStart),
    supabase.from("shopping_checks").select("item_id,checked").eq("family_id", ctx.family.id).eq("week_start", pd.weekStart),
    supabase.from("shopping_items").select("id,name,qty,source").eq("family_id", ctx.family.id).eq("week_start", pd.weekStart).order("created_at"),
  ]);
  const light = mode === "light";
  const raw = (light ? CONTENT.SHOP_LIGHT : CONTENT.SHOP) as Raw[];
  const groups: ShopGroup[] = raw.map((g) => ({ t: g.t, items: g.items.map(([id, n, q]) => ({ id, n, q })) }));
  // 今夜の1品・レシピから追加した材料は、料理ごとにまとめる
  for (const src of [...new Set((extras ?? []).map((x) => x.source))]) {
    groups.push({ t: src ? `${src}の材料` : "追加した材料", items: (extras ?? []).filter((x) => x.source === src).map((x) => ({ id: `x:${x.id}`, n: x.name, q: x.qty, extraId: x.id })) });
  }
  const n = headcount(ctx);
  const ppl = n.adults + n.kids;
  const price = setPrice(mode, ppl);
  return (
    <>
      <header className="hdr"><div><h1>買い物リスト</h1><small style={{ margin: "4px 0 0" }}>作り置き{light ? 2 : 5}品・大人{n.adults}人＋子ども{n.kids}人分</small></div></header>
      <main className="content">
        <ScreenView screen="shop" familyId={ctx.family.id} facilityId={ctx.family.facility_id} />
        <ShopClient
          weekStart={pd.weekStart} groups={groups} checked={Object.fromEntries((checks ?? []).map((c) => [c.item_id, c.checked]))}
          light={light} adults={n.adults} kids={n.kids} added={sp.added === "1"}
          set={{ ...price, delivery: mdw(pd.friday), mode }}
        />
      </main>
      <TabBar active="shop" />
    </>
  );
}
