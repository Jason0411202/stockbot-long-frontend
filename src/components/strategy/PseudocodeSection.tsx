"use client";

import { useMemo, type CSSProperties } from "react";

import { Button } from "@/components/ui/Button";
import type { StrategyDefinition, StrategyMonitorStock } from "@/lib/api/strategy-types";
import {
  ALL_STOCKS,
  buildPseudocodeRows,
  MARK_GLYPH,
  MARK_LABEL,
  type PseudocodeMark,
} from "@/lib/strategy-path";

import styles from "./PseudocodeSection.module.css";

interface PseudocodeSectionProps {
  definition: StrategyDefinition;
  /** 當天各檔股票的路徑；尚無快照時為空，虛擬碼只顯示規則本身。 */
  stocks: StrategyMonitorStock[];
  filter: string;
}

/** 虛擬碼區塊：先寫簡介，再依縮排逐行列出規則；每條規則右側標示各檔的結果，下方列出說明。 */
export function PseudocodeSection({ definition, stocks, filter }: PseudocodeSectionProps) {
  const rows = useMemo(
    () => buildPseudocodeRows(definition.lines, stocks, filter),
    [definition.lines, stocks, filter],
  );
  const hasData = stocks.length > 0;

  return (
    <div className={styles.block}>
      <div className={styles.intro}>
        {definition.intro.map((text) => (
          <p key={text}>{text}</p>
        ))}
      </div>
      {hasData ? (
        <p className={styles.legend}>
          <span>
            <b className={styles.legendYes}>✓</b> 成立
          </span>
          <span>
            <b>✗</b> 不成立
          </span>
          <span>
            <b>—</b> 略過或沒走到
          </span>
          <span>
            <b className={styles.legendBuy}>✓</b>
            <b className={styles.legendSell}>✓</b> 觸發當天的買進／賣出
          </span>
          <span>變暗的規則＝這天沒有股票走到</span>
        </p>
      ) : null}
      <ul className={styles.lines}>
        {rows.map((row, index) => (
          <li
            key={`${index}-${row.line.id || row.line.text}`}
            className={styles.line}
            style={{ "--depth": row.line.depth } as CSSProperties}
            data-depth={row.line.depth}
            data-action={row.action || undefined}
            data-reached={row.reached}
            data-fired={row.fired ?? undefined}
            data-rule={row.line.id || undefined}
          >
            <div className={styles.lineMain}>
              <span className={styles.text}>{row.line.text}</span>
              {row.marks.length > 0 ? (
                <span className={styles.marks}>
                  {row.marks.map((mark) => (
                    <Mark key={mark.stockId} mark={mark} />
                  ))}
                </span>
              ) : null}
            </div>
            {row.details.length > 0 ? (
              <ul className={styles.details}>
                {row.details.map((detail) => (
                  <li key={detail.stockId}>
                    <span className={`${styles.detailId} num`}>{detail.stockId}</span>
                    {detail.text}
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 單檔標記：股票代號 + ✓／✗／—；委託由這條規則觸發時依買賣上色。 */
function Mark({ mark }: { mark: PseudocodeMark }) {
  return (
    <span
      className={styles.mark}
      role="img"
      aria-label={`${mark.stockId}：${MARK_LABEL[mark.mark]}`}
      data-mark={mark.mark}
      data-fired={mark.fired ?? undefined}
    >
      <span className="num">{mark.stockId}</span>
      <span className={styles.glyph} aria-hidden="true">
        {MARK_GLYPH[mark.mark]}
      </span>
    </span>
  );
}

interface StockFilterProps {
  stocks: string[];
  value: string;
  onChange: (value: string) => void;
}

/** 股票篩選（全部／各檔）：只影響虛擬碼的標記與說明。 */
export function StockFilter({ stocks, value, onChange }: StockFilterProps) {
  return (
    <div className={styles.filter} role="group" aria-label="股票篩選">
      {[ALL_STOCKS, ...stocks].map((id) => (
        <Button key={id} size="sm" active={value === id} aria-pressed={value === id} onClick={() => onChange(id)}>
          {id === ALL_STOCKS ? "全部" : id}
        </Button>
      ))}
    </div>
  );
}
