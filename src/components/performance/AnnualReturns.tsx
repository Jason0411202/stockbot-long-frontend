import type { AnnualReturn } from "@/lib/api/types";
import { shortDate } from "@/lib/dates";
import { formatPercent } from "@/lib/format";

import styles from "./AnnualReturns.module.css";

interface AnnualReturnsProps {
  years: readonly AnnualReturn[];
  /** 回測的起訖日，用來標出不滿一年的頭尾。 */
  spanStart: string;
  spanEnd: string;
}

/**
 * 逐年報酬：每年一列，中間兩條長條從 0 往左右長，看得出哪幾年賺、哪幾年賠，以及誰比較好。
 * 頭尾兩年通常不滿一年，另外標示。
 */
export function AnnualReturns({ years, spanStart, spanEnd }: AnnualReturnsProps) {
  const values = years.flatMap(({ strategy, buy_hold: benchmark }) => [strategy ?? 0, benchmark ?? 0]);
  const high = Math.max(0, ...values);
  const low = Math.min(0, ...values);
  const width = high - low || 1;
  const zero = (-low / width) * 100;
  // 年初與年底的休市最多幾天；超過就是那一年只有部分資料。
  const partial = new Map<number, string>();
  if (spanStart.slice(5) > "01-08") partial.set(Number(spanStart.slice(0, 4)), `從 ${shortDate(spanStart)} 開始`);
  if (spanEnd.slice(5) < "12-29") {
    const year = Number(spanEnd.slice(0, 4));
    partial.set(year, [partial.get(year), `到 ${shortDate(spanEnd)} 為止`].filter(Boolean).join("、"));
  }
  const notes = [...partial].map(([year, text]) => `${year} 年${text}`);

  return (
    <>
      <table className={styles.table}>
        <caption className="visually-hidden">策略與買進持有的逐年報酬率</caption>
        <thead>
          <tr>
            <th scope="col">年</th>
            <td aria-hidden="true" />
            <th scope="col">
              <i className={styles.key} data-arm="strategy" aria-hidden="true" />
              策略
            </th>
            <th scope="col">
              <i className={styles.key} data-arm="benchmark" aria-hidden="true" />
              買進持有
            </th>
          </tr>
        </thead>
        <tbody>
          {[...years].reverse().map(({ year, strategy, buy_hold: benchmark }) => {
            const comparable = strategy !== null && benchmark !== null && strategy !== benchmark;
            return (
              <tr key={year}>
                <th scope="row" className="num">
                  {year}
                  {partial.has(year) ? <sup>＊</sup> : null}
                </th>
                <td className={styles.plot} aria-hidden="true">
                  <span className={styles.zero} style={{ left: `${zero}%` }} />
                  <Bar arm="strategy" value={strategy} zero={zero} width={width} />
                  <Bar arm="benchmark" value={benchmark} zero={zero} width={width} />
                </td>
                <td className="num" data-better={(comparable && strategy > benchmark) || undefined}>
                  {percent(strategy)}
                </td>
                <td className="num" data-better={(comparable && benchmark > strategy) || undefined}>
                  {percent(benchmark)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {notes.length > 0 ? <p className={styles.note}>＊ 不滿一年：{notes.join("，")}。</p> : null}
    </>
  );
}

const percent = (value: number | null) => (value === null ? "—" : formatPercent(value * 100, 1));

/** 一條從 0 往右（賺）或往左（賠）的長條。 */
function Bar({ arm, value, zero, width }: { arm: "strategy" | "benchmark"; value: number | null; zero: number; width: number }) {
  if (value === null) return null;
  const size = (Math.abs(value) / width) * 100;
  return (
    <span
      className={styles.bar}
      data-arm={arm}
      data-sign={value < 0 ? "minus" : "plus"}
      style={{ left: `${value < 0 ? zero - size : zero}%`, width: `${size}%` }}
    />
  );
}
