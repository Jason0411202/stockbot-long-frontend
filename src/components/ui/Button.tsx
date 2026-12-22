import type { ButtonHTMLAttributes } from "react";

import styles from "./Button.module.css";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** outline 一般按鈕；solid 主要動作；quiet 沒有外框的次要動作。 */
  variant?: "outline" | "solid" | "quiet";
  size?: "sm" | "md";
}

export function Button({ variant = "outline", size = "md", type = "button", className, ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={className ? `${styles.button} ${className}` : styles.button}
      data-variant={variant}
      data-size={size}
      {...props}
    />
  );
}
