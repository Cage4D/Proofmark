"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnnouncementBar } from "./AnnouncementBar";
import { ButtonLink } from "./Button";
import { Logo } from "./Logo";
import { GITHUB_REPO } from "@/lib/links";
import { useHealth } from "@/lib/queries";
import { useFocusSearch } from "@/lib/useFocusSearch";

/** "Live" is a claim, so it stays hidden until the API answers. It keeps its place, so nothing jumps. */
function HomeBar() {
  const health = useHealth();
  if (health.isError) {
    return (
      <AnnouncementBar link={{ href: "/how", label: "How we verify" }}>
        <b>Checks are offline right now.</b> You can still read how a verdict is made.
      </AnnouncementBar>
    );
  }
  return (
    <AnnouncementBar link={{ href: "/demo", label: "Try the demo" }}>
      <b className={health.data?.ok ? undefined : "announce-later"}>Proofmark is live on Stellar testnet. </b>
      Watch the Guard stop a copycat deposit.
    </AnnouncementBar>
  );
}

function PageBar({ pathname }: { pathname: string }) {
  if (pathname === "/") return <HomeBar />;
  if (pathname === "/demo") {
    return (
      <AnnouncementBar>
        Orbit Vault is a demo app on Stellar testnet. Proofmark checks every transaction before you sign it.
      </AnnouncementBar>
    );
  }
  return null;
}

export function Nav() {
  const pathname = usePathname();
  const focusSearch = useFocusSearch();
  const current = (href: string) => (pathname === href ? "page" : undefined);

  return (
    <>
      <PageBar pathname={pathname} />
      <header className="pm-nav site-nav">
        <div className="wrap">
          <Logo />
          <nav aria-label="Main">
            <ul>
              <li><button type="button" onClick={focusSearch}>Search</button></li>
              <li><Link href="/check" aria-current={current("/check")}>Check a transaction</Link></li>
              <li><Link href="/how" aria-current={current("/how")}>How we verify</Link></li>
              <li><Link href="/docs" aria-current={current("/docs")}>Docs</Link></li>
              <li><a href={GITHUB_REPO} target="_blank" rel="noreferrer">GitHub</a></li>
            </ul>
          </nav>
          <div className="pm-nav__right">
            <span className="pm-net">Stellar {pathname === "/check" ? "testnet and mainnet" : /^\/[cw]\/mainnet\//.test(pathname) ? "mainnet" : "testnet"}</span>
            {/* On the demo itself the white button belongs to the deposit. */}
            {pathname !== "/demo" && <ButtonLink href="/demo" variant="primary" small>Try the demo</ButtonLink>}
          </div>
        </div>
      </header>
    </>
  );
}
