"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useToast } from "./Toast";

/** 「最新にする」：サーバーで計算し直して描き直す */
export function RefreshButton() {
  const router = useRouter();
  const toast = useToast();
  const [busy, start] = useTransition();
  return (
    <button type="button" className="btn" disabled={busy} onClick={() => start(() => { router.refresh(); toast("最新のデータにしました"); })}>
      {busy ? "計算しています…" : "最新にする"}
    </button>
  );
}
