// CSV の読み込み（§5.1）。ブラウザ・サーバー・Node のテストで同じものを使う純粋関数。

/** バイト列を文字列に。UTF-8（厳格）で読めなければ Shift_JIS。先頭の BOM は外す */
export function decodeBytes(bytes: Uint8Array): { text: string; encoding: "UTF-8" | "Shift_JIS" } {
  let text: string;
  let encoding: "UTF-8" | "Shift_JIS" = "UTF-8";
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder("shift_jis").decode(bytes);
    encoding = "Shift_JIS";
  }
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  return { text, encoding };
}

/** RFC4180 相当。"…" で囲む・"" でエスケープ・囲みの中の改行とカンマ可・改行は LF/CRLF/CR。各セルは trim、全部空の行は捨てる */
export function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const pushRow = () => {
    row.push(cell);
    cell = "";
    const r = row.map((c) => c.trim());
    if (r.some((c) => c !== "")) rows.push(r);
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\r") { if (text[i + 1] === "\n") i++; pushRow(); }
    else if (ch === "\n") pushRow();
    else cell += ch;
  }
  if (cell !== "" || row.length) pushRow();
  return rows;
}

/** 列名の正規化：空白・全角空白・丸かっこ（半角/全角）を除いて小文字 */
export const normHeader = (h: string) => h.replace(/[\s　()（）]/g, "").toLowerCase();

export interface FieldDef { key: string; label: string; req?: boolean; cands: string[]; note?: string }

/** 列の自動対応：候補名と完全一致を優先、なければ部分一致（列名が候補を含む）。見つからなければ -1 */
export function guessMap(headers: string[], fields: FieldDef[]): Record<string, number> {
  const H = headers.map(normHeader);
  const used = new Set<number>();
  const out: Record<string, number> = {};
  for (const pass of ["exact", "part"] as const) {
    for (const f of fields) {
      if (out[f.key] != null && out[f.key] >= 0) continue;
      let idx = -1;
      for (const c of f.cands.map(normHeader)) {
        idx = H.findIndex((h, i) => !used.has(i) && (pass === "exact" ? h === c : h.includes(c)));
        if (idx >= 0) break;
      }
      if (idx >= 0) { out[f.key] = idx; used.add(idx); } else out[f.key] = -1;
    }
  }
  return out;
}

/** CSV の1セルを書き出し用に囲む */
export const csvCell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
export const toCSV = (rows: unknown[][]) => "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
