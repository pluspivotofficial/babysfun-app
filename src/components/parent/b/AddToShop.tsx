"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { addShopItems } from "@/app/app/shop/actions";
import { useToast } from "./Toast";

/** 「材料を買い物リストに追加」：材料を買い物リストに入れて、買い物リストへ移動する */
export function AddToShop({ date, source, items, shopHref }: { date: string; source: string; items: [string, string][]; shopHref: string }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, start] = useTransition();
  return (
    <>
      <button type="button" className="btn block" disabled={busy}
        onClick={() => start(async () => {
          const r = await addShopItems(date, source, items);
          if (!r.ok) { toast.show("追加できませんでした"); return; }
          router.push(shopHref);
        })}>
        {busy ? "追加しています…" : "材料を買い物リストに追加"}
      </button>
      {toast.node}
    </>
  );
}
