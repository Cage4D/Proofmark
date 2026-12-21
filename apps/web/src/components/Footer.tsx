"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "./ExternalLink";
import { Logo } from "./Logo";
import { api } from "@/lib/api";
import { shortId } from "@/lib/format";
import { EXPLORER, GITHUB_REPO, GUARD_PACKAGE, VERDICT_CONTRACT_ID, contractUrl } from "@/lib/links";

const SEP = "https://github.com/stellar/stellar-protocol/blob/master/ecosystem";

export function StatusLine({ ok }: { ok?: boolean }) {
  return (
    <span className={`pm-net${ok ? "" : " net-quiet"}`} role="status">
      {ok === undefined ? "Reading status…" : ok ? "All checks running on Stellar testnet" : "Some checks are delayed"}
    </span>
  );
}

export function Footer() {
  const health = useQuery({ queryKey: ["health"], queryFn: api.health, refetchInterval: 60_000 });
  return (
    <footer className="pm-footer">
      <div className="wrap">
        <div className="pm-footer__grid">
          <div className="foot-about">
            <Logo />
            <p>Before-you-sign checks for Stellar contracts. Built for Stellar Hacks: Full Orbit.</p>
          </div>
          <div>
            <h5>Product</h5>
            <ul>
              <li><Link href="/search">Search</Link></li>
              <li><Link href="/demo">Try the demo</Link></li>
              <li><Link href="/how">How we verify</Link></li>
              <li><Link href="/docs">Docs</Link></li>
              <li><Link href="/docs#badge">Badge guide</Link></li>
            </ul>
          </div>
          <div>
            <h5>Standards</h5>
            <ul>
              <li><ExternalLink href={`${SEP}/sep-0058.md`}>Reproducible builds (SEP-58)</ExternalLink></li>
              <li><ExternalLink href={`${SEP}/sep-0055.md`}>GitHub build records (SEP-55)</ExternalLink></li>
              <li><ExternalLink href={`${SEP}/sep-0046.md`}>Contract metadata (SEP-46)</ExternalLink></li>
              <li><ExternalLink href="https://stellar.rgstry.xyz">Stellar Registry</ExternalLink></li>
            </ul>
          </div>
          <div>
            <h5>On Stellar</h5>
            <ul>
              <li>Verdict contract</li>
              <li className="foot-id">
                {VERDICT_CONTRACT_ID
                  ? <ExternalLink href={contractUrl(VERDICT_CONTRACT_ID)}>{shortId(VERDICT_CONTRACT_ID)} ↗</ExternalLink>
                  : "Not deployed yet"}
              </li>
              <li><ExternalLink href={EXPLORER}>Testnet explorer</ExternalLink></li>
            </ul>
          </div>
          <div>
            <h5>Project</h5>
            <ul>
              <li><ExternalLink href={GITHUB_REPO}>GitHub</ExternalLink></li>
              <li><ExternalLink href={GUARD_PACKAGE}>@proofmark/guard</ExternalLink></li>
              <li><Link href="/docs#api">API reference</Link></li>
              <li><Link href="/health-check">Status</Link></li>
            </ul>
          </div>
        </div>
        <div className="pm-footer__bar">
          <StatusLine ok={health.isError ? false : health.data?.ok} />
          <span>Open source under the MIT licence.</span>
        </div>
      </div>
    </footer>
  );
}
