import type { Metadata } from "next";
import "./admin.css";
import { ToastProvider } from "@/components/admin/Toast";

export const metadata: Metadata = { title: "管理画面｜baby's fun! おうちごはん（Sketchbook）" };

export default function AdminRoot({ children }: { children: React.ReactNode }) {
  return <div className="adm"><ToastProvider>{children}</ToastProvider></div>;
}
