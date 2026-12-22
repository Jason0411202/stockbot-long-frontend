/** 估算文字寬度，用來替座標軸與提示框預留空間（不必等瀏覽器排版完才量）。 */

/** 中日韓文字與全形標點佔一個字寬，其餘以 Archivo 88% 字寬的平均值估算。 */
export function textWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const char of text) units += char.charCodeAt(0) >= 0x2e80 ? 1 : /[.,\s·|]/.test(char) ? 0.28 : 0.56;
  return Math.ceil(units * fontSize);
}
