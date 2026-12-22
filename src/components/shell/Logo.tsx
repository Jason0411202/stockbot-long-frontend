/** 標誌：往上的階梯，最高一階是紅色的印記（牛熊階梯策略）。 */
export function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M2 22v-5.2h5v-5h5v-5h4.4V22z" />
      <path fill="var(--color-seal, #e5484d)" d="M17.6 2H22v20h-4.4z" />
    </svg>
  );
}
