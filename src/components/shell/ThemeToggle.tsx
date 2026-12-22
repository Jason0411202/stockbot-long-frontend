"use client";

import { useCallback, useEffect, useState } from "react";

import { readCookie, writeCookie } from "@/lib/cookie";
import { parseTheme, THEME_COLOR, THEME_COOKIE, themeToStore, type Theme } from "@/lib/theme";

const DARK_QUERY = "(prefers-color-scheme: dark)";

const systemTheme = (): Theme => (window.matchMedia(DARK_QUERY).matches ? "dark" : "light");

/** 套用主題到整份文件，並同步瀏覽器工具列顏色。 */
function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => meta.setAttribute("content", THEME_COLOR[theme]));
}

/** 淺色／深色切換；第一次繪製前的主題由 <head> 的行內程式決定，這裡只負責之後的切換與跟隨系統。 */
export function ThemeToggle({ className }: { className?: string }) {
  // 伺服器端不知道主題，掛載後才顯示正確的圖示，避免 hydration 不一致。
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    const sync = () => {
      const next = parseTheme(readCookie(THEME_COOKIE)) ?? systemTheme();
      applyTheme(next);
      setTheme(next);
    };
    sync();
    const media = window.matchMedia(DARK_QUERY);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  const toggle = useCallback(() => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    writeCookie(THEME_COOKIE, themeToStore(next, systemTheme()));
    applyTheme(next);
    setTheme(next);
  }, [theme]);

  const label = theme === "dark" ? "切換為淺色" : "切換為深色";
  return (
    <button type="button" className={className} onClick={toggle} aria-label={label} title={label}>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="9" cy="9" r="6.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d={theme === "dark" ? "M9 2.4a6.6 6.6 0 0 1 0 13.2z" : "M9 2.4a6.6 6.6 0 0 0 0 13.2z"} fill="currentColor" />
      </svg>
    </button>
  );
}
