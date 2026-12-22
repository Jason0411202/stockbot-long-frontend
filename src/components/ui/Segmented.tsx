"use client";

import Link from "next/link";

import styles from "./Segmented.module.css";

interface SegmentedProps<T extends string> {
  /** 整組按鈕的名稱（讀屏用）。 */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** 單選按鈕組：時間範圍、股票篩選、座標方式都用同一種外觀。 */
export function Segmented<T extends string>({ label, options, value, onChange }: SegmentedProps<T>) {
  return (
    <div className={styles.group} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={styles.option}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

interface SegmentedLinksProps {
  label: string;
  options: readonly { href: string; label: string; current: boolean }[];
}

/** 外觀和單選按鈕組相同，但每個選項是另一頁的連結。 */
export function SegmentedLinks({ label, options }: SegmentedLinksProps) {
  return (
    <nav className={styles.group} aria-label={label}>
      {options.map((option) => (
        <Link key={option.href} href={option.href} className={styles.option} aria-current={option.current ? "page" : undefined}>
          {option.label}
        </Link>
      ))}
    </nav>
  );
}
