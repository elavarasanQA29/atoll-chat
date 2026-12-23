import { PRODUCT_NAME } from "@atoll/protocol";
import { cn } from "@/lib/utils";

/**
 * "Atoll version" and this deployment's version in a badge, shown under
 * the sign-in and join cards.
 */
export function Version({ version, className }: { version: string; className?: string }) {
  return (
    <div className={cn("text-muted-foreground", className)}>
      {PRODUCT_NAME} version <span className="rounded-[0.3em] border border-muted-foreground px-[0.5ch] py-[0.1em]">{version}</span>
    </div>
  );
}
