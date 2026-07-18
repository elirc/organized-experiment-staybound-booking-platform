import clsx from "clsx";
import type { ButtonHTMLAttributes } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost";
};

export function Button({
  className,
  variant = "primary",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      className={clsx(
        "inline-flex items-center justify-center rounded-full px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50",
        {
          "bg-tide text-white hover:bg-[#1e4d48]": variant === "primary",
          "bg-sand text-ink hover:bg-[#c9b08c]": variant === "secondary",
          "border border-white/20 bg-white/10 text-white hover:bg-white/20": variant === "ghost",
        },
        className,
      )}
      type={type}
      {...props}
    />
  );
}
