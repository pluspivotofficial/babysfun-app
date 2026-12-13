// アレルギー表記の読み取り（§5.4・§5.5）
import { ALLERGENS } from "../../domain/constants";

export const ALIAS: Record<string, string> = {
  鶏卵: "卵", たまご: "卵", 玉子: "卵", 牛乳: "乳", 乳製品: "乳", ピーナッツ: "落花生", キウイ: "キウイフルーツ",
  山芋: "やまいも", 鮭: "さけ", 鯖: "さば", 胡麻: "ごま",
};
const SEP = /[、,，・／/\s;；]+/;
const NONE = new Set(["なし", "無し", "-", "ー", "－", "無"]);
const LIST = new Set<string>(ALLERGENS);

/** CSV 取り込み用：一覧外の表記も残し unknown として返す */
export function parseAllergy(raw: string | null | undefined): { list: string[]; unknown: string[] } {
  let s = (raw ?? "").trim();
  if (!s || NONE.has(s)) return { list: [], unknown: [] };
  s = s.replace(/その他\s*[（(]([^）)]*)[）)]/g, (_, x: string) => `、${x}、`);
  const list: string[] = [];
  for (let t of s.split(SEP)) {
    t = t.trim();
    if (!t || t === "その他" || NONE.has(t)) continue;
    t = ALIAS[t] ?? t;
    if (!list.includes(t)) list.push(t);
  }
  return { list, unknown: list.filter((a) => !LIST.has(a)) };
}

/** 手入力用：一覧にあるもの、または keep（すでに登録済みの値）だけ可。それ以外は bad */
export function parseAl(raw: string | null | undefined, keep: string[] = []): { list: string[]; bad: string[] } {
  const list: string[] = [];
  const bad: string[] = [];
  for (let t of (raw ?? "").split(SEP)) {
    t = t.trim();
    if (!t || NONE.has(t)) continue;
    t = ALIAS[t] ?? t;
    if (list.includes(t)) continue;
    list.push(t);
    if (!LIST.has(t) && !keep.includes(t)) bad.push(t);
  }
  return { list, bad };
}
