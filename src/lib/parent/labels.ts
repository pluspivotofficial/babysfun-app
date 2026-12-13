import type { Child } from "@/lib/domain/types";
import { ageLabel } from "@/lib/domain/age";

export const recordable = (k: Pick<Child, "type">) => k.type !== "toddler";
export const portion = (k: Pick<Child, "type" | "stage">) =>
  k.type === "baby" ? `離乳食 ${k.stage ?? ""}` : k.type === "infant" ? "1〜2歳の量" : "3〜5歳の量";
export const typeLabel = (k: Child) => (k.type === "baby" ? `離乳${k.home_stage ?? k.stage ?? ""}` : ageLabel(k));
export const firstName = (k: Pick<Child, "name">) => k.name.split(/\s+/).slice(-1)[0];
export const allAllergy = (kids: Pick<Child, "allergies">[]) => [...new Set(kids.flatMap((k) => k.allergies))];
