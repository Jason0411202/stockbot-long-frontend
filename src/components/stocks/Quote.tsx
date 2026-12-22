import { Trend } from "@/components/ui/Trend";
import { dayLabel } from "@/lib/dates";
import { formatNumber, formatPercent } from "@/lib/format";
import type { DailyMove, YearRange } from "@/lib/stock-stats";

import styles from "./Quote.module.css";

interface QuoteProps {
  price: number;
  move: DailyMove | null;
  /** 價格是哪一天的收盤；還沒載入走勢時不標。 */
  date?: string;
  today: string;
}

/** 收盤價與當日漲跌。 */
export function Quote({ price, move, date, today }: QuoteProps) {
  return (
    <p className={styles.quote}>
      <span className={`${styles.price} num`}>{formatNumber(price)}</span>
      {move ? (
        <Trend of={move.amount}>
          {move.amount > 0 ? "+" : ""}
          {formatNumber(move.amount)}（{formatPercent(move.rate)}）
        </Trend>
      ) : null}
      {date && today ? <span className={styles.when}>{dayLabel(date, today)}收盤</span> : null}
    </p>
  );
}

/** 近一年收盤價區間：左端最低、右端最高，圓點是目前價格的位置。 */
export function YearRangeBar({ range, today }: { range: YearRange; today: string }) {
  const { low, high, position } = range;
  const percent = Math.round(position * 100);
  return (
    <div>
      <div
        className={styles.track}
        role="img"
        aria-label={`近一年收盤價介於 ${formatNumber(low.price)} 與 ${formatNumber(high.price)}，現在的位置在區間的 ${percent}%`}
      >
        <i style={{ left: `${percent}%` }} />
      </div>
      <div className={styles.ends}>
        <span>
          最低 <b className="num">{formatNumber(low.price)}</b> <span className="num">{dayLabel(low.date, today)}</span>
        </span>
        <span>
          最高 <b className="num">{formatNumber(high.price)}</b> <span className="num">{dayLabel(high.date, today)}</span>
        </span>
      </div>
    </div>
  );
}
