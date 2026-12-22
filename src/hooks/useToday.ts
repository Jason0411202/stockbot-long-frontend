"use client";

import { useEffect, useState } from "react";

import { taipeiToday } from "@/lib/dates";

/** 台北時間的今天；掛載後才有值（伺服器輸出與瀏覽器可能不是同一天），回到分頁時重新確認。 */
export function useToday(): string {
  const [today, setToday] = useState("");
  useEffect(() => {
    const sync = () => setToday(taipeiToday());
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);
  return today;
}
