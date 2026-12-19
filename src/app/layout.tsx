import type { Metadata, Viewport } from "next";
import { Zen_Maru_Gothic } from "next/font/google";
import "./globals.css";

// baby's fun! の書体（秀英丸ゴシック）に近い丸ゴシック。Adobe Fonts のキットを入れたら --brand-font を差し替える
const zen = Zen_Maru_Gothic({ weight: ["400", "500", "700"], subsets: ["latin"], display: "swap", preload: false });

export const metadata: Metadata = {
  title: "おうちごはん",
  description: "保育園の給食とおうちのごはんをつなぐアプリ",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#FFF5D4" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja" className={zen.className}>
      <body>{children}</body>
    </html>
  );
}
