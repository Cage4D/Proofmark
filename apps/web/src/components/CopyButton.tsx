"use client";

import { IconCopy } from "@tabler/icons-react";
import { Button } from "./Button";
import { notify } from "./Toast";

async function copy(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    notify("Copied");
  } catch {
    notify("Your browser blocked copying. Select the text and copy it instead.");
  }
}

export function CopyButton({ value, label }: { value: string; label?: string }) {
  return <Button small onClick={() => copy(value)} aria-label={label ? `Copy ${label}` : undefined}>Copy</Button>;
}

/** An install command shown as a pill; it copies on click. */
export function CopyCommand({ command }: { command: string }) {
  return <button type="button" className="pm-cli" onClick={() => copy(command)} aria-label={`Copy ${command}`}>{command}</button>;
}

/** A shortened id or hash with an icon that copies the full value. */
export function CopyField({ value, display, label }: { value: string; display: string; label: string }) {
  return (
    <span className="copy-field">
      <span title={value}>{display}</span>
      <button type="button" onClick={() => copy(value)} aria-label={`Copy ${label}`}>
        <IconCopy size={16} stroke={1.5} aria-hidden="true" />
      </button>
    </span>
  );
}
