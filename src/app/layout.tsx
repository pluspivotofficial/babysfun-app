import type { Metadata, Viewport } from "next";
import { Zen_Kaku_Gothic_New } from "next/font/google";
import "./globals.css";

const zen = Zen_Kaku_Gothic_New({ weight: ["400", "500", "700"], subsets: ["latin"], display: "swap", preload: false });

export const metadata: Metadata = {
  title: "おうちごはん",
  description: "保育園の給食とおうちのごはんをつなぐアプリ",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#FFFDF6" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja" className={zen.className}>
      <body>{children}</body>
    </html>
  );
}
