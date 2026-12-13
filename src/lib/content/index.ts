// 試作から移した固定データ（食品表・栄養の目安・作り置き・豆知識など）。docs/spec/parent.md §3.8
import data from "./data.json";
export const CONTENT = data as unknown as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export default CONTENT;
