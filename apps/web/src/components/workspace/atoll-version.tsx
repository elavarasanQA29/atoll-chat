import { PRODUCT_NAME, type ReleaseCheck } from "@atoll/protocol";

// General shows administrators the installed version.

const NOTE = "text-[0.8em] text-muted-foreground max-md:text-[12px]";

/** What the card says of updating. */
export const HOW_ATOLL_UPDATES = `Your administrator manages updates to ${PRODUCT_NAME}.`;

/** A release's full version, such as "0.7.0" for "0.7" or "0.7.0 beta 1" for "0.7 beta 1", as the Worker shortens it (releaseNameOf). */
export const fullVersionOf = (release: string) => release.replace(/^(\d+\.\d+)(?=$| beta )/, "$1.0");

interface Props {
  check: ReleaseCheck | null;
  /** Unused here, as the card has no Check for updates: kept so General's call stays Atoll's. */
  onCheckForUpdates: () => Promise<void>;
  /** Unused here too. */
  onFailed: (error: unknown) => void;
}

/** Which Atoll release this is based on, once the Worker has said, as it does only for administrators. */
export function AtollVersion({ check }: Props) {
  if (!check?.release) return null;
  return (
    <section aria-labelledby="atoll-version-heading" className="flex flex-col gap-3 rounded-[10px] border bg-surface px-[2ch] py-4 text-start max-md:px-3">
      <div>
        <h2 id="atoll-version-heading" className="text-base font-semibold">
          {`${PRODUCT_NAME} v${fullVersionOf(check.release)}`}
        </h2>
        <p className={NOTE}>{HOW_ATOLL_UPDATES}</p>
      </div>
    </section>
  );
}
