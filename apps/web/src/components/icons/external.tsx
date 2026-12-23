import type { ImgHTMLAttributes } from "react";
import { cn } from "@/lib/utils";
import externalSliders from "./external/sliders.svg";

// The setup help's picture of Chrome's View site information button, which shows what Chrome itself draws
// there. It's drawn as a black <img>, inverted where the background is dark.

/** An icon is hidden from screen readers unless it has an `aria-label`, its `alt` text, as Iconoir's are. */
export type ExternalIconProps = Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "alt">;

function ExternalIcon({ src, "aria-label": label, className, ...props }: ExternalIconProps & { src: string }) {
  return (
    <img
      src={src}
      alt={label ?? ""}
      aria-hidden={label === undefined || undefined}
      draggable={false}
      className={cn("select-none dark:invert", className)}
      {...props}
    />
  );
}

export function ExternalSliders(props: ExternalIconProps) {
  return <ExternalIcon src={externalSliders} {...props} />;
}
