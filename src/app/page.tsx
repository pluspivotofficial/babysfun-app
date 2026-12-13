import { redirect } from "next/navigation";
import { getRole } from "@/lib/auth/roles";

// 役割ごとの入口へ振り分ける
export default async function Root() {
  const r = await getRole();
  if (!r) redirect("/login");
  if (r.kind === "admin") redirect("/admin");
  if (r.kind === "staff") redirect("/staff");
  if (r.kind === "parent") redirect("/app");
  redirect("/join");
}
