"use client";

import { Toaster as Sonner, toast } from "sonner";
import { shortId } from "@/lib/format";
import { txUrl } from "@/lib/links";

export function Toast({ message, txHash }: { message: string; txHash?: string }) {
  return (
    <div className="pm-toast">
      {message}
      {txHash && (
        <a href={txUrl(txHash)} target="_blank" rel="noreferrer" aria-label="View transaction on Stellar Expert">
          {shortId(txHash)} ↗
        </a>
      )}
    </div>
  );
}

export const notify = (message: string, txHash?: string) =>
  toast.custom(() => <Toast message={message} txHash={txHash} />);

export const Toaster = () => <Sonner position="bottom-center" duration={4000} theme="dark" />;
