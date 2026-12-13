"use client";
import { useState } from "react";

/** 献立表：使っている食材（赤・黄・緑）を開いたり閉じたりする */
export default function Colors({ id, red, yellow, green }: { id: string; red: string; yellow: string; green: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn sm ghost" aria-expanded={open} aria-controls={`col-${id}`} onClick={() => setOpen(!open)} style={{ alignSelf: "flex-start", fontSize: 13 }}>{open ? "食材をとじる" : "使っている食材を見る"}</button>
      {open && (
        <div id={`col-${id}`} style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13, lineHeight: 1.6 }}>
          <div><span className="chip" style={{ background: "#FFE1E1", fontWeight: 700 }}>赤 体をつくる</span><p style={{ margin: "4px 0 0" }}>{red || "—"}</p></div>
          <div><span className="chip" style={{ background: "#FFF5D4", fontWeight: 700 }}>黄 エネルギーになる</span><p style={{ margin: "4px 0 0" }}>{yellow || "—"}</p></div>
          <div><span className="chip" style={{ background: "#EAF6E0", fontWeight: 700 }}>緑 体の調子を整える</span><p style={{ margin: "4px 0 0" }}>{green || "—"}</p></div>
        </div>
      )}
    </>
  );
}
