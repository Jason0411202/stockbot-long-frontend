import type { ReactNode } from "react";

export interface NavItem {
  href: string;
  label: string;
  /** 手機分頁列的短名稱。 */
  short: string;
  icon: ReactNode;
}

/** 20×20 的線條圖示；線寬與直角收尾和標誌一致。 */
function Icon({ children }: { children: ReactNode }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      {children}
    </svg>
  );
}

/** 全站導覽；順序由「現在怎麼樣」到「長期表現」。 */
export const NAV_ITEMS: readonly NavItem[] = [
  {
    href: "/",
    label: "總覽",
    short: "總覽",
    icon: (
      <Icon>
        <path d="M3 3.5h14v13H3zM3 8h14M9 8v8.5" />
      </Icon>
    ),
  },
  {
    href: "/strategy_monitor",
    label: "策略監控",
    short: "策略",
    icon: (
      <Icon>
        <path d="M2.5 4.5h5v4h5v4h5v4" />
      </Icon>
    ),
  },
  {
    href: "/unrealized_gains_losses",
    label: "未實現損益",
    short: "未實現",
    icon: (
      <Icon>
        <path d="M3 11.5h14v5H3zM5 7.5h10M7 3.5h6" />
      </Icon>
    ),
  },
  {
    href: "/realized_gains_losses",
    label: "已實現損益",
    short: "已實現",
    icon: (
      <Icon>
        <path d="M4 2.5h12v15l-3-2-3 2-3-2-3 2zM7 8.5l2.2 2.2L13.2 6.7" />
      </Icon>
    ),
  },
  {
    href: "/stock_statistic_data",
    label: "追蹤標的",
    short: "標的",
    icon: (
      <Icon>
        <path d="M2.5 13l4-5 3.5 3 3-6 4.5 4M2.5 17h15" />
      </Icon>
    ),
  },
  {
    href: "/performance",
    label: "策略績效",
    short: "績效",
    icon: (
      <Icon>
        <path d="M3 2.5v14.5h14.5M6 13.5l4.5-4 2 2 5-6.5" />
      </Icon>
    ),
  },
];

/** 目前路徑屬於哪個分頁；個股頁算在追蹤標的底下。 */
export function isActive(href: string, pathname: string): boolean {
  if (href === "/") return pathname === "/";
  if (href === "/stock_statistic_data" && pathname.startsWith("/stocks/")) return true;
  return pathname === href || pathname.startsWith(`${href}/`);
}
