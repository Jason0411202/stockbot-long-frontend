/** 淺色／深色主題：預設跟著系統，使用者切換後記在 cookie；切回和系統相同時就恢復跟隨。 */

export type Theme = "light" | "dark";

export const THEME_COOKIE = "theme";

/** 瀏覽器工具列的顏色，和頁首一致。 */
export const THEME_COLOR: Readonly<Record<Theme, string>> = { light: "#16243a", dark: "#080c12" };

/** 使用者選過的主題；沒選過或值不正確時為 null（跟隨系統）。 */
export function parseTheme(value: string | null): Theme | null {
  return value === "light" || value === "dark" ? value : null;
}

/** 切換後要寫進 cookie 的值：和系統相同時存空字串，之後繼續跟隨系統。 */
export function themeToStore(next: Theme, system: Theme): string {
  return next === system ? "" : next;
}

/**
 * 放在 <head> 最前面的行內程式：第一次繪製前就決定主題，避免深色使用者先看到一閃的白底。
 * 內容是固定字串，不含任何使用者輸入。
 */
export const THEME_SCRIPT = `(function(){try{var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(light|dark)/);var t=m?m[1]:matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t}catch(e){}})()`;
