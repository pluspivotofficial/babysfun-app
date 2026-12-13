"use client";
import { useOptimistic, useTransition } from "react";
import { setPlanMode } from "./actions";

export function PlanTabs({ weekStart, mode }: { weekStart: string; mode: "full" | "light" }) {
  const [cur, setCur] = useOptimistic(mode);
  const [, start] = useTransition();
  const choose = (m: "full" | "light") => start(async () => { setCur(m); await setPlanMode(weekStart, m); });
  return (
    <div className="tabs" role="tablist" aria-label="プランの量" style={{ gridTemplateColumns: "repeat(2,minmax(0,1fr))" }}>
      <button type="button" className="tab" role="tab" aria-selected={cur === "full"} onClick={() => choose("full")}>しっかり5品</button>
      <button type="button" className="tab" role="tab" aria-selected={cur === "light"} onClick={() => choose("light")}>軽く2品</button>
    </div>
  );
}
