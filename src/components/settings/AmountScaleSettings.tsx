"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/Button";
import { useAmountScale } from "@/contexts/AmountScaleContext";
import { usePerformanceSummary } from "@/hooks/usePerformance";
import { calculateAmountScale, formatScale, normalizeAmountScale, parseCapitalInput } from "@/lib/amount-scale";
import { formatCurrency, toFiniteNumber } from "@/lib/format";

import styles from "./AmountScaleSettings.module.css";

interface AmountScaleSettingsProps {
  onClose: () => void;
}

/** 金額倍率設定：直接輸入倍率，或輸入自己的總資金讓系統換算。以原生 dialog 呈現，焦點與 Esc 由瀏覽器處理。 */
export function AmountScaleSettings({ onClose }: AmountScaleSettingsProps) {
  const { scale, setScale } = useAmountScale();
  const { summary, error: summaryError, isLoading } = usePerformanceSummary();
  const [manualValue, setManualValue] = useState(String(scale));
  const [capitalValue, setCapitalValue] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const manualId = useId();
  const capitalId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const saveManualScale = (event: FormEvent) => {
    event.preventDefault();
    const nextScale = normalizeAmountScale(manualValue);
    if (nextScale === null || !setScale(nextScale)) {
      setMessage("請輸入大於 0 的有效倍率。");
      return;
    }
    setManualValue(String(nextScale));
    setMessage(`已套用 ${formatScale(nextScale)}× 金額倍率。`);
  };

  const calculateFromCapital = (event: FormEvent) => {
    event.preventDefault();
    const capital = parseCapitalInput(capitalValue);
    const liveEquity = toFiniteNumber(summary?.total_equity);

    if (capital === null) {
      setMessage("請輸入大於 0 的現有總資金。");
      return;
    }
    if (liveEquity === null || liveEquity <= 0) {
      setMessage("目前讀不到模擬帳本的總資產，請稍後再試，或直接輸入倍率。");
      return;
    }

    const calculated = calculateAmountScale(capital, liveEquity);
    if (calculated === null || !setScale(calculated)) {
      setMessage("計算結果無效，請檢查輸入金額。");
      return;
    }

    setManualValue(String(calculated));
    setMessage(`已依 ${formatCurrency(capital)} ÷ ${formatCurrency(liveEquity)}，套用 ${formatScale(calculated)}×。`);
  };

  const resetScale = () => {
    setScale(1);
    setManualValue("1");
    setMessage("已恢復原始金額（1×）。");
  };

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onMouseDown={(event) => {
        // 點在視窗外的背景才關閉；視窗內容包在 panel 裡，不會是事件目標。
        if (event.target === event.currentTarget) dialogRef.current?.close();
      }}
    >
      <div className={styles.panel}>
        <header className={styles.head}>
          <h2 id={titleId}>金額縮放倍率</h2>
          <button className={styles.close} type="button" onClick={() => dialogRef.current?.close()} aria-label="關閉設定">
            <svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M1.5 1.5l11 11M12.5 1.5l-11 11" />
            </svg>
          </button>
        </header>

        <p className={styles.intro}>
          把資產、成本、損益換算成你自己的資金規模。股價、股數、百分比和本金倍數不變。
          <span>
            目前 <b>{formatScale(scale)}×</b>
          </span>
        </p>

        <form className={styles.form} onSubmit={saveManualScale}>
          <label htmlFor={manualId}>手動設定倍率</label>
          <div className={styles.row}>
            <div className={styles.field}>
              <input
                id={manualId}
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={manualValue}
                onChange={(event) => setManualValue(event.target.value)}
              />
              <span aria-hidden="true">×</span>
            </div>
            <Button type="submit" variant="solid">
              套用
            </Button>
          </div>
        </form>

        <form className={styles.form} onSubmit={calculateFromCapital}>
          <label htmlFor={capitalId}>你目前可運用的總資金</label>
          <div className={styles.row}>
            <div className={styles.field}>
              <span aria-hidden="true">$</span>
              <input
                id={capitalId}
                type="text"
                inputMode="decimal"
                placeholder="例如 2,500,000"
                value={capitalValue}
                onChange={(event) => setCapitalValue(event.target.value)}
              />
            </div>
            <Button type="submit" variant="solid" disabled={isLoading || Boolean(summaryError)}>
              計算並套用
            </Button>
          </div>
          <p className={styles.help}>
            {isLoading
              ? "正在讀取模擬帳本的總資產…"
              : summaryError
                ? "暫時讀不到模擬帳本的總資產，仍可手動設定倍率。"
                : `用它除以模擬帳本的總資產 ${formatCurrency(summary?.total_equity)}。總資金輸入值不會被保存。`}
          </p>
        </form>

        <footer className={styles.footer}>
          <p role="status">{message}</p>
          <Button variant="quiet" size="sm" onClick={resetScale}>
            恢復 1×
          </Button>
        </footer>
      </div>
    </dialog>
  );
}
