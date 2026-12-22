// 最先載入：全站的樣式分層順序在這裡宣告。
import "./globals.css";

import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";

import { Providers } from "@/components/shell/Providers";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { Disclaimer } from "@/components/ui/Page";
import { THEME_COLOR, THEME_SCRIPT } from "@/lib/theme";

/** 數字與拉丁字用的 Archivo（固定 88% 字寬的子集，授權見 src/fonts/OFL.txt）；中文用系統字型。 */
const figures = localFont({
  src: "../fonts/archivo-88.woff2",
  weight: "400 700",
  display: "swap",
  variable: "--font-figures",
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: {
    default: "長線股票模擬交易系統",
    template: "%s · 長線股票模擬交易系統",
  },
  description: "牛熊階梯策略的模擬帳本：每天買賣了什麼、為什麼、現在持有什麼，以及和買進持有相比的長期績效。",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLOR.light },
    { media: "(prefers-color-scheme: dark)", color: THEME_COLOR.dark },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // data-theme 由行內程式在 hydration 之前寫入，伺服器輸出沒有這個屬性。
    <html lang="zh-Hant-TW" className={figures.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <Providers>
          <SiteHeader />
          <main id="content">{children}</main>
          <Disclaimer />
        </Providers>
      </body>
    </html>
  );
}
