// Sketchbook 管理画面の定数（docs/spec/admin.md）

export const STL = { p0: "先行導入中", ready: "契約済・準備中", brief: "説明会済", none: "未接触" } as const;
export type FacStatusKey = keyof typeof STL;
export const STATUS_ORDER: FacStatusKey[] = ["p0", "ready", "brief", "none"];

export type KpiId = "input" | "pickup" | "ing" | "login" | "wau" | "view" | "retain" | "food";
export interface KpiDef { id: KpiId; name: string; target: number; desc: string; source: string; formula: string }

/** 8つの KPI。formula は本番の計算式（試作の不具合を直した定義）。計測タブの「KPIの計算式」にそのまま出す */
export const KPIS: KpiDef[] = [
  { id: "input", name: "園の入力率", target: 95, desc: "出席した0〜2歳児のうち、その日に記録を配信できた割合", source: "meal_records（status・absent）",
    formula: "その日に記録を配信した（配信済み・配信後に修正を含む）園児数 ÷ 出席した在園の0〜2歳児の数（欠席の記録がある子を除く）。給食がない日（献立も記録もない日）は計算しない。" },
  { id: "pickup", name: "お迎え前の配信率", target: 80, desc: "16:30 までに配信できた割合", source: "meal_records.sent_at",
    formula: "配信した園児のうち、配信時刻（日本時間）が 16:30 以前の人数 ÷ その日に配信した園児数。分母は出席数ではなく配信数（試作の不具合を修正）。" },
  { id: "ing", name: "食材単位の記録率", target: 50, desc: "「完食」以外のうち、残した食材まで入力された割合", source: "meal_record_publications（配信時のスナップショット）",
    formula: "その日に配信した記録の料理のうち、量が「半分・少し・食べず」のものを分母、そのうち残した食材が1つ以上入力されたものを分子。おかわり・完食・ほぼ完食は「完食」として分母に入れない（試作ではほぼ完食も分母に入っていた）。" },
  { id: "login", name: "初回ログイン率", target: 70, desc: "家族リンクを発行した家庭のうち、1回以上開いた割合", source: "families・family_members・events（保護者）",
    formula: "在園の0〜2歳児がいる家庭（招待コード発行済み）のうち、招待コードでアプリにつないだ（family_members がある）か、保護者画面のイベントが1回以上ある家庭 ÷ 家庭数。期間は全期間。" },
  { id: "wau", name: "週次アクティブ率", target: 60, desc: "直近7日に1回以上開いた家庭の割合", source: "events（保護者）",
    formula: "基準日を含む直近7日（日本時間）に、保護者画面のイベント（app_open など）が1回以上ある家庭 ÷ 家庭数。試作では初回ログイン率と同じ計算になっていたのを修正。" },
  { id: "view", name: "当日閲覧率", target: 50, desc: "記録が配信された家庭のうち、その日に見た割合", source: "events.record_view",
    formula: "その日に記録が配信された子のいる家庭のうち、同じ日（日本時間）に record_view がある家庭 ÷ その家庭数。試作では日付を見ていなかったのを修正。" },
  { id: "retain", name: "4週継続率", target: 50, desc: "初回ログインから4週目にも開いている家庭の割合", source: "events（保護者）・family_members",
    formula: "初回ログイン日（最初の保護者イベント、またはアプリにつないだ日）から27日以上たった家庭のうち、22〜28日目（4週目）に保護者画面のイベントがある家庭 ÷ その家庭数。試作では未実装。" },
  { id: "food", name: "食材チェック利用率", target: 40, desc: "0歳クラスの家庭のうち、食材チェックを使った割合", source: "events.food_check・food_checks",
    formula: "在園の0歳クラスの子がいる家庭のうち、food_check イベントまたは食材チェック（献立Laboの食材）の記録がある家庭 ÷ その家庭数。期間は全期間。" },
];
export const KPI_BY_ID = Object.fromEntries(KPIS.map((k) => [k.id, k])) as Record<KpiId, KpiDef>;

export type Judge = { key: "wait" | "ok" | "near" | "ng"; label: string };
export function judge(v: number | null | undefined, target: number): Judge {
  if (v == null) return { key: "wait", label: "データ待ち" };
  if (v * 100 >= target) return { key: "ok", label: "✓ 達成" };
  if (v * 100 >= target * 0.85) return { key: "near", label: "! もう少し" };
  return { key: "ng", label: "✕ 未達" };
}
export const pct = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v * 100)}%`);

export const SLOTS = ["午前食", "昼食", "おやつ", "補食", "夕食"] as const;
export const MENU_STAGES = ["初期", "中期", "後期", "完了期", "乳児", "幼児"] as const;
export const STAGE_LABEL: Record<string, string> = {
  初期: "離乳食 初期", 中期: "離乳食 中期", 後期: "離乳食 後期", 完了期: "離乳食 完了期", 乳児: "乳児（1〜2歳）", 幼児: "幼児（3〜5歳）",
};

/** 献立とアレルギーの照合語（§4.6） */
export const AL_WORDS: Record<string, string[]> = {
  卵: ["卵", "たまご", "玉子", "マヨネーズ"],
  乳: ["牛乳", "乳", "チーズ", "ヨーグルト", "バター", "生クリーム", "スキムミルク", "ミルク"],
  小麦: ["小麦", "パン", "うどん", "麩", "パスタ", "マカロニ", "スパゲッティ", "そうめん", "薄力粉", "強力粉", "ホットケーキ", "ぎょうざの皮", "餃子の皮", "しゅうまいの皮", "パン粉", "カレールウ", "シチュールウ"],
  えび: ["えび", "エビ", "海老", "桜えび"], かに: ["かに", "カニ", "蟹"], そば: ["そば", "蕎麦"], 落花生: ["落花生", "ピーナッツ"],
  大豆: ["大豆", "豆腐", "納豆", "きな粉", "豆乳", "油揚げ", "厚揚げ", "味噌", "みそ", "しょうゆ", "醤油"],
  ごま: ["ごま", "胡麻"], キウイフルーツ: ["キウイ"], さけ: ["さけ", "鮭", "サーモン"], さば: ["さば", "鯖"], いか: ["いか", "イカ"],
  牛肉: ["牛"], 豚肉: ["豚"], 鶏肉: ["鶏", "とり肉", "ささみ"], りんご: ["りんご", "リンゴ"], バナナ: ["バナナ"], もも: ["もも", "桃"],
  オレンジ: ["オレンジ"], やまいも: ["やまいも", "山芋", "長芋"], ゼラチン: ["ゼラチン"],
};

export type Surface = "staff" | "parent" | "admin";
export const SURFACE_LABEL: Record<Surface, string> = { staff: "園", parent: "保護者", admin: "管理" };
export interface EventDef { name: string; surface: Surface; trigger: string; params: string; kpi: string }
/** 分析イベント定義（§8）。ai_model_change は試作では定義外だったので追加 */
export const EVENTS: EventDef[] = [
  { name: "staff_login", surface: "staff", trigger: "保育園ID＋保育士PINでログインした", params: "facility, staff", kpi: "—" },
  { name: "staff_account", surface: "staff", trigger: "保育士アカウントを追加・PIN再発行・停止した（管理画面からの園長アカウント作成・PIN再発行も）", params: "facility, action", kpi: "—" },
  { name: "staff_open", surface: "staff", trigger: "入力画面を開いた", params: "class", kpi: "—" },
  { name: "tutorial_complete", surface: "staff", trigger: "チュートリアルを最後まで見た", params: "step数", kpi: "導入時のつまずき" },
  { name: "record_bulk", surface: "staff", trigger: "「まとめて完食」を押した", params: "class, meal, 人数", kpi: "入力時間" },
  { name: "record_input", surface: "staff", trigger: "量・残した食材・理由を入力した", params: "child, meal, dish, 量", kpi: "食材単位の記録率" },
  { name: "photo_upload", surface: "staff", trigger: "食後（または配膳見本）の写真を撮った", params: "child, meal, 種類", kpi: "写真入力の利用率" },
  { name: "ai_analyze", surface: "staff", trigger: "写真をAIで解析した", params: "child, meal, 秒数, 成否", kpi: "入力時間・解析の成功率" },
  { name: "ai_apply", surface: "staff", trigger: "AIの結果を反映した（量／ひとこと／写真）", params: "child, 反映した項目, 直した料理数", kpi: "AIの一致率（直された割合）" },
  { name: "record_send", surface: "staff", trigger: "保護者に配信した", params: "class, 人数, 時刻", kpi: "入力率・お迎え前配信率" },
  { name: "msg_read", surface: "staff", trigger: "保護者からの連絡を既読にした", params: "kind", kpi: "—" },
  { name: "app_open", surface: "parent", trigger: "家族リンクからアプリを開いた", params: "family, 初回か", kpi: "初回ログイン率・週次アクティブ率・4週継続率" },
  { name: "screen_view", surface: "parent", trigger: "画面を切り替えた", params: "family, screen", kpi: "エンゲージメント" },
  { name: "record_view", surface: "parent", trigger: "園が配信した今日の記録を見た", params: "family, child", kpi: "当日閲覧率" },
  { name: "food_check", surface: "parent", trigger: "食材チェックを記録した", params: "family, child, 食材", kpi: "食材チェック利用率" },
  { name: "home_note", surface: "parent", trigger: "おうちの様子を園に送った", params: "family, kind", kpi: "園との往復" },
  { name: "home_log", surface: "parent", trigger: "おうちの食事を記録した", params: "family, child, 時間帯, 食材, 量", kpi: "家庭の食事記録率（データ販売の基礎）" },
  { name: "home_photo", surface: "parent", trigger: "おうちごはんの写真（食べる前・後）を撮った", params: "family, child, 時間帯, 前/後", kpi: "家庭の食事記録率" },
  { name: "nutri_view", surface: "parent", trigger: "栄養レポートを見た", params: "family, child, 栄養素", kpi: "エンゲージメント" },
  { name: "shop_click", surface: "parent", trigger: "Green Beans へ遷移した", params: "family, 商品", kpi: "送客（Phase2以降）" },
  { name: "fac_issue", surface: "admin", trigger: "保育園を登録してIDを発番した（CSV取り込みでの自動登録も）", params: "facility, code", kpi: "—" },
  { name: "child_edit", surface: "admin", trigger: "園児を追加・編集・退園にした", params: "child, fields", kpi: "データ鮮度" },
  { name: "roster_import", surface: "admin", trigger: "献立Laboの園児CSVを取り込んだ", params: "facility, new, update, retire", kpi: "データ鮮度（年1回）" },
  { name: "menu_import", surface: "admin", trigger: "献立Laboの献立CSVを取り込んだ", params: "facility, rows, months", kpi: "データ鮮度（毎月）" },
  { name: "ai_model_change", surface: "admin", trigger: "写真のAI解析のモデルを切り替えた", params: "model", kpi: "—" },
];

export const AI_MODELS = [
  { id: "claude-haiku-5-5", name: "Haiku 5.5", note: "フェーズ1（〜50施設）" },
  { id: "claude-sonnet-5-5", name: "Sonnet 5.5", note: "フェーズ2以降" },
] as const;

/** "YYYY/MM/DD HH:MM"（日本時間） */
export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
    .formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}/${p.month}/${p.day} ${p.hour === "24" ? "00" : p.hour}:${p.minute}`;
}

/**
 * AI解析の料金の目安（1M トークンあたり米ドル・入力／出力）。Claude API の公表価格（Haiku 5.5 は 100K トークン以下の入力の価格）。
 * 円は USD_JPY で換算した目安。実際の請求は Claude Console の Usage で確かめる。
 */
export const AI_PRICE: Record<string, { input: number; output: number; perCallYen: number }> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5, perCallYen: 0.05 },
  "claude-sonnet-5-5": { input: 2, output: 10, perCallYen: 1 },
};
export const USD_JPY = 155;
/** トークン数から円の目安（トークン数が記録されていない回は1回あたりの目安で数える） */
export function aiYen(model: string, input: number, output: number, noTokens = 0): number {
  const p = AI_PRICE[model] ?? AI_PRICE["claude-sonnet-5-5"];
  return ((input * p.input + output * p.output) / 1e6) * USD_JPY + noTokens * p.perCallYen;
}
