import { useState } from "react";
import { PRODUCT_NAME, type WorkspaceSettings } from "@atoll/protocol";
import { Switch } from "@/components/ui/switch";
import { useMounted } from "@/hooks/use-mounted";
import { forgetAssistant, isSignedOut } from "@/lib/api";
import { BUTTON } from "./email-settings";

// The gateway connects custom agents. Outside AI has separate controls.

/** What an agent sends its model as it answers, which the card says while Atoll AI is on. */
export const WHAT_AGENTS_SEND =
  "Mention an agent, or write to it directly, and it answers, sending the thread, or the room's latest messages, through Cloudflare to its model.";

/** What the card says while Atoll AI is off. */
export const ASSISTANT_EXPLAINED =
  "Connect your Cloudflare account to create custom agents and choose a model for each one.";

/** What it says while it's on. */
export const AGENTS_ANSWER = "Your custom agents use Cloudflare AI Gateway.";

/** What turning Atoll AI off asks first. */
export const CONFIRM_STOP_ASSISTANT =
  `Disconnect Cloudflare AI Gateway? All agents will leave their rooms. ${PRODUCT_NAME} will forget the API token and model choices but keep the agents for when you reconnect.`;

const NOTE = "text-[0.8em] text-muted-foreground max-md:text-[12px]";

interface Props {
  assistant: WorkspaceSettings["assistant"];
  /** Opens Set up Atoll AI. */
  onSetUp: () => void;
  /** Shows that Atoll AI is off, once turning it off has. */
  onStopped: () => void;
  /** Says why turning it off failed, as the workspace's alerts do. */
  onFailed: (error: unknown) => void;
}

/** Whether Atoll's agents run on models, for administrators, or else what Atoll AI would add. */
export function AssistantSettings({ assistant, onSetUp, onStopped, onFailed }: Props) {
  const [stopping, setStopping] = useState(false);
  const mounted = useMounted();

  const stop = () => {
    if (!confirm(CONFIRM_STOP_ASSISTANT)) return;
    setStopping(true);
    forgetAssistant().then(
      () => {
        onStopped();
        if (mounted.current) setStopping(false);
      },
      (error: unknown) => {
        if (!mounted.current && !isSignedOut(error)) return;
        setStopping(false);
        onFailed(error);
      },
    );
  };

  return (
    <section aria-labelledby="assistant-heading" className="flex flex-col gap-3 rounded-[10px] border bg-surface px-[2ch] py-4 text-start max-md:px-3">
      <div className="flex items-center gap-x-[1ch] gap-y-4">
        <div className="min-w-0 flex-1">
          <h2 id="assistant-heading" className="text-base font-semibold">
            Cloudflare AI Gateway
          </h2>
          <p id="assistant-description" className={NOTE}>
            {assistant === null ? ASSISTANT_EXPLAINED : AGENTS_ANSWER}
          </p>
        </div>
        <Switch
          checked={assistant !== null && !stopping}
          onCheckedChange={(on) => (on ? onSetUp() : stop())}
          disabled={stopping}
          aria-labelledby="assistant-heading"
          aria-describedby="assistant-description"
        />
      </div>
      {assistant !== null && (
        <>
          <p className={NOTE}>{WHAT_AGENTS_SEND}</p>
          <div>
            <button type="button" onClick={onSetUp} disabled={stopping} className={BUTTON}>
              Change
            </button>
          </div>
        </>
      )}
    </section>
  );
}
