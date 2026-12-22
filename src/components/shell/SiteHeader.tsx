"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { AmountScaleSettings } from "@/components/settings/AmountScaleSettings";
import { useAmountScale } from "@/contexts/AmountScaleContext";
import { formatScale } from "@/lib/amount-scale";

import { Logo } from "./Logo";
import { isActive, NAV_ITEMS } from "./nav";
import styles from "./SiteHeader.module.css";
import { ThemeToggle } from "./ThemeToggle";

/**
 * 頁首（帳冊書脊）：桌機的分頁像索引標籤一樣接在頁面上；
 * 手機把分頁移到螢幕底部。兩份導覽同時只顯示一份，另一份以 display:none 移出無障礙樹。
 */
export function SiteHeader() {
  const pathname = usePathname();
  const { scale } = useAmountScale();
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <>
      <a href="#content" className={styles.skip}>
        跳到內容
      </a>
      <header className={styles.band}>
        <div className={styles.inner}>
          <Link href="/" className={styles.brand}>
            <Logo />
            長線股票模擬交易系統
          </Link>
          <nav className={styles.tabs} aria-label="主導覽">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={styles.tab}
                aria-current={isActive(item.href, pathname) ? "page" : undefined}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className={styles.tools}>
            <button
              type="button"
              className={styles.tool}
              data-changed={scale !== 1 || undefined}
              onClick={() => setSettingsOpen(true)}
              title="設定金額倍率"
            >
              金額 <span>{formatScale(scale)}×</span>
            </button>
            <ThemeToggle className={styles.tool} />
          </div>
        </div>
      </header>

      <nav className={styles.bar} aria-label="主導覽">
        {NAV_ITEMS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={styles.barItem}
            aria-label={item.label}
            aria-current={isActive(item.href, pathname) ? "page" : undefined}
          >
            {item.icon}
            <span>{item.short}</span>
          </Link>
        ))}
      </nav>

      {settingsOpen ? <AmountScaleSettings onClose={() => setSettingsOpen(false)} /> : null}
    </>
  );
}
