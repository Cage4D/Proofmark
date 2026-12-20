import Link from "next/link";
import type { ReactNode } from "react";

export function AnnouncementBar({ children, link }: { children: ReactNode; link?: { href: string; label: string } }) {
  return (
    <div className="pm-announce" role="region" aria-label="Announcement">
      {children}
      {link && <Link href={link.href}>{link.label}</Link>}
    </div>
  );
}
