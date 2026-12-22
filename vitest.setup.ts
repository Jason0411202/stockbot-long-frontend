// 只有在 DOM 環境才需要 jest-dom 的比對方法；純邏輯測試略過，啟動快得多。
if (typeof document !== "undefined") {
  await import("@testing-library/jest-dom/vitest");
}

export {};
