"use client";

import { LineKey } from "@/components/charts/LineChart";
import { Button } from "@/components/ui/Button";
import { DEFAULT_SELECTED, FAMILIES, SERIES } from "@/lib/performance-series";

import styles from "./SeriesPicker.module.css";

interface SeriesPickerProps {
  id: string;
  selected: readonly string[];
  onChange: (keys: string[]) => void;
}

/** 指標勾選面板：一族一組，勾了哪一族就多畫一張圖；線段顏色和圖上相同。 */
export function SeriesPicker({ id, selected, onChange }: SeriesPickerProps) {
  const chosen = new Set(selected);
  const toggle = (key: string) => onChange(chosen.has(key) ? selected.filter((item) => item !== key) : [...selected, key]);
  return (
    <div id={id} className={styles.picker} role="group" aria-label="要顯示的指標">
      <div className={styles.groups}>
        {FAMILIES.map((family) => (
          <fieldset key={family.id} className={styles.group}>
            <legend>{family.title}</legend>
            {SERIES.filter((series) => series.family === family.id).map((series) => (
              <label key={series.key} className={styles.option}>
                <input type="checkbox" checked={chosen.has(series.key)} onChange={() => toggle(series.key)} />
                <LineKey color={series.color} dash={series.dash} />
                {series.label}
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      <p className={styles.actions}>
        <Button size="sm" onClick={() => onChange([...DEFAULT_SELECTED])}>
          恢復預設
        </Button>
        <Button size="sm" variant="quiet" onClick={() => onChange([])} disabled={selected.length === 0}>
          全部取消
        </Button>
      </p>
    </div>
  );
}
