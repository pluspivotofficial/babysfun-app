// 食材チェック（0歳クラス）。献立Labo の食材マスタと、おうちで食べた記録から進み具合を出す純粋関数。

/** 月齢区分（献立Labo の表記）。この順に進む */
export const FC_STAGES = ["初期", "中期", "後期", "完了期", "乳児食"] as const;
export type FcStage = (typeof FC_STAGES)[number];
export const isFcStage = (s: string): s is FcStage => (FC_STAGES as readonly string[]).includes(s);

/** 保護者向けの段階の説明 */
export const FC_STAGE_INFO: Record<FcStage, { age: string; desc: string }> = {
  初期: { age: "5〜6か月ごろ", desc: "なめらかにすりつぶした状態" },
  中期: { age: "7〜8か月ごろ", desc: "舌でつぶせるかたさ" },
  後期: { age: "9〜11か月ごろ", desc: "歯ぐきでつぶせるかたさ" },
  完了期: { age: "12〜18か月ごろ", desc: "歯ぐきでかめるかたさ" },
  乳児食: { age: "1歳半ごろ〜", desc: "幼児食に近い食事" },
};

/** 食品群の短い呼び名（日本食品標準成分表の群名 → 保護者向け） */
const GROUP_SHORT: Record<string, string> = {
  穀類: "ごはん・パン・めん",
  いも及びでん粉類: "いも・でんぷん",
  砂糖及び甘味類: "砂糖・甘いもの",
  豆類: "豆・大豆製品",
  種実類: "ごま・木の実",
  野菜類: "野菜",
  果実類: "くだもの",
  きのこ類: "きのこ",
  藻類: "海そう",
  魚介類: "魚",
  肉類: "肉",
  卵類: "卵",
  乳類: "牛乳・乳製品",
  油脂類: "油・バター",
  菓子類: "おかし",
  し好飲料類: "飲みもの",
  調味料及び香辛料: "調味料",
  調理済み流通食品類: "そのほか",
};
export const groupLabel = (g: string) => GROUP_SHORT[g] ?? (g || "そのほか");

/** 0歳クラスか（食材チェックの対象）。クラスの年齢表示で決める */
export const isZeroClass = (ageLabel: string | null | undefined) => /^\s*0\s*[歳才]/.test((ageLabel ?? "").normalize("NFKC"));

/**
 * アレルギーで除去中の食材か。献立Labo の食材名から、よくある表記で判断する。
 * 判断できない加工品（ルウ・ソースなど）は、原材料の表示を確かめてもらう前提で除去にしない。
 */
const AL_RULES: Record<string, RegExp> = {
  卵: /^卵|鶏卵|たまご|玉子|マヨネーズ/,
  乳: /牛乳|乳製品|ヨーグルト|チーズ|バター|生クリーム|スキムミルク|脱脂粉乳|練乳|ホワイトシチュ/,
  小麦: /小麦|薄力粉|強力粉|中力粉|パン|うどん|そうめん|ひやむぎ|中華めん|マカロニ|スパゲッティ|パスタ|麩|ホットケーキミックス|ルウ|カレールウ|ハヤシルウ|ぎょうざの皮|しゅうまいの皮/,
  大豆: /大豆|豆腐|納豆|豆乳|きな粉|厚揚げ|油揚げ|おから|高野豆腐|湯葉|味噌|みそ/,
  ごま: /ごま|胡麻/,
  さけ: /^鮭|さけ|サーモン/,
  さば: /鯖|さば/,
  鶏肉: /鶏/,
  豚肉: /豚/,
  牛肉: /牛肉|牛ひき|牛もも/,
  バナナ: /バナナ/,
  りんご: /りんご/,
  もも: /^もも/,
  オレンジ: /オレンジ/,
  キウイフルーツ: /キウイ/,
  えび: /えび|海老/,
  かに: /かに|蟹/,
  いか: /いか/,
  やまいも: /やまいも|長いも|山芋/,
  ゼラチン: /ゼラチン/,
  そば: /そば(?!う)/,
  落花生: /落花生|ピーナッツ/,
  くるみ: /くるみ/,
  アーモンド: /アーモンド/,
};
export function blockedBy(name: string, allergies: string[]): string | null {
  for (const a of allergies) {
    const r = AL_RULES[a];
    if (r ? r.test(name) : name.includes(a)) return a;
  }
  return null;
}

export interface FcFood { id: string; name: string; stage: FcStage; group: string; sort: number; /** 園で無効にした（保育園の食材登録だけで読む） */ enabled?: boolean; /** 園で追加した */ added?: boolean }
export interface FcCheck { id: string; eaten: boolean; date: string | null; reaction: string | null; memo: string; /** 最後に変えた時刻（同じ日の並び順に使う） */ at?: string }
export interface FcItem extends FcFood { eaten: boolean; date: string | null; reaction: string | null; blocked: string | null }
export interface FcStageSum { stage: FcStage; total: number; eaten: number; blocked: number; groups: { group: string; label: string; items: FcItem[] }[] }

/** マスタと記録から、段階ごと・食品群ごとの一覧と数を作る（除去中の食材は数に入れない） */
export function summarize(foods: FcFood[], checks: FcCheck[], allergies: string[]): FcStageSum[] {
  const byId = new Map(checks.map((c) => [c.id, c]));
  return FC_STAGES.map((stage) => {
    const list = foods.filter((f) => f.stage === stage).sort((a, b) => a.sort - b.sort);
    const items: FcItem[] = list.map((f) => {
      const c = byId.get(f.id);
      return { ...f, eaten: !!c?.eaten, date: c?.date ?? null, reaction: c?.reaction ?? null, blocked: blockedBy(f.name, allergies) };
    });
    const groups: FcStageSum["groups"] = [];
    for (const it of items) {
      let g = groups.find((x) => x.group === it.group);
      if (!g) { g = { group: it.group, label: groupLabel(it.group), items: [] }; groups.push(g); }
      g.items.push(it);
    }
    const ok = items.filter((i) => !i.blocked);
    return { stage, total: ok.length, eaten: ok.filter((i) => i.eaten).length, blocked: items.length - ok.length, groups };
  }).filter((s) => s.total + s.blocked > 0);
}

/**
 * いま取り組む段階：園で出している段階（なければ初期）から見て、まだ食べていない食材が残っている最初の段階。
 * 園の段階より前に食べ残しがあれば、そちらを先に出す。全部そろっていれば最後の段階。
 */
export function focusStage(sums: FcStageSum[], nurseryStage: string | null | undefined): FcStage | null {
  if (!sums.length) return null;
  const open = sums.find((s) => s.eaten < s.total);
  if (open) return open.stage;
  const at = nurseryStage && isFcStage(nurseryStage) ? FC_STAGES.indexOf(nurseryStage) : 0;
  return (sums.find((s) => FC_STAGES.indexOf(s.stage) >= at) ?? sums.at(-1)!).stage;
}

/** 月齢から、その月齢で食べる段階（5〜6か月=初期・7〜8=中期・9〜11=後期・12〜17=完了期・18〜=乳児食） */
export function stageByMonths(m: number | null): FcStage | null {
  if (m == null) return null;
  if (m < 7) return "初期";
  if (m < 9) return "中期";
  if (m < 12) return "後期";
  if (m < 18) return "完了期";
  return "乳児食";
}
/** 次の段階（最後なら null） */
export const nextStage = (st: string | null | undefined): FcStage | null => {
  if (!st || !isFcStage(st)) return null;
  return FC_STAGES[FC_STAGES.indexOf(st) + 1] ?? null;
};

/** 全体の数（除去中を除く） */
export const totals = (sums: FcStageSum[]) => ({
  total: sums.reduce((a, s) => a + s.total, 0),
  eaten: sums.reduce((a, s) => a + s.eaten, 0),
});

/** 食材名の比べ方：カタカナ→ひらがな、かっこ書き・空白を外す */
const kana = (s: string) => s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
export const normFood = (s: string) => kana(s.replace(/[（(][^）)]*[）)]/g, "").replace(/[\s　・]/g, "")).toLowerCase();
/** 献立の食材の書き方と、食材マスタの書き方がちがう主なもの（ひらがなで） */
const ALIAS: Record<string, string> = {
  にんじん: "人参", こまつな: "こまつな", 小松菜: "こまつな", だいこん: "大根", たまねぎ: "玉ねぎ", 玉葱: "玉ねぎ", ほうれんそう: "ほうれん草",
  はくさい: "白菜", きゃべつ: "きゃべつ", おかゆ: "精白米", かゆ: "精白米", ごはん: "精白米", 米: "精白米", さけ: "鮭", たい: "鯛", かれい: "かれい",
  豆腐: "絹ごし豆腐", とうふ: "絹ごし豆腐", しらす: "しらす干し", ささみ: "鶏ささみ",
};

/**
 * 献立の食材名に当たる食材マスタの食材（なければ null）。同じ献立Labo の名前ならそのまま一致する。
 * ちがう書き方は、ひらがなにそろえる・よくある言いかえ・前方一致（2文字以上）で探す。
 */
export function matchFood<T extends { name: string }>(ing: string, foods: T[]): T | null {
  const n = normFood(ing);
  if (!n) return null;
  const by = new Map(foods.map((f) => [normFood(f.name), f]));
  const hit = by.get(n) ?? (ALIAS[n] || ALIAS[ing] ? by.get(normFood(ALIAS[n] ?? ALIAS[ing])) : undefined);
  if (hit) return hit;
  if (n.length < 2) return null;
  return foods.find((f) => { const m = normFood(f.name); return m.length >= 2 && (m.startsWith(n) || n.startsWith(m)); }) ?? null;
}
