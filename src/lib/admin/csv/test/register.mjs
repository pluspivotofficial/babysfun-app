// テスト用：拡張子なしの相対 import と "@/..." を .ts に解決する（node --experimental-strip-types と一緒に使う）
import { register } from "node:module";
register("./resolve.mjs", import.meta.url);
