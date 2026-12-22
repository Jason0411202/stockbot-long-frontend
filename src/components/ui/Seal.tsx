import styles from "./Seal.module.css";

const SIDE_TEXT = { buy: "買", sell: "賣" } as const;

/** 買／賣章：紅底「買」、綠底「賣」（台股慣例），用在交易清單。 */
export function SideSeal({ side }: { side: "buy" | "sell" }) {
  return (
    <span className={styles.side} data-side-seal={side}>
      {SIDE_TEXT[side]}
    </span>
  );
}

/** 多空標籤：多頭紅框、空頭綠框；當天沒有行情時為灰框「無法評估」。 */
export function RegimeTag({ bull }: { bull: boolean | null }) {
  const regime = bull === null ? "none" : bull ? "bull" : "bear";
  return (
    <span className={styles.regime} data-regime={regime}>
      {bull === null ? "無法評估" : bull ? "多頭" : "空頭"}
    </span>
  );
}
