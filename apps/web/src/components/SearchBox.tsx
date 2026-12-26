"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { IconSearch } from "@tabler/icons-react";
import { Button } from "./Button";
import { INVALID_QUERY, parseQuery } from "@/lib/query";
import { handOffTransaction, looksLikeTransaction } from "@/lib/transactions";
import { SEARCH_INPUT_ID } from "@/lib/useFocusSearch";

/** A chip either searches for `q` or opens a known page. */
export type SearchExample = { label: string; q: string } | { label: string; href: string };

export function SearchBox({ defaultValue = "", examples, busy, error, autoFocus, id = SEARCH_INPUT_ID }: {
  defaultValue?: string;
  examples?: SearchExample[];
  busy?: boolean;
  error?: string;
  autoFocus?: boolean;
  id?: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState(defaultValue);
  const [invalid, setInvalid] = useState(false);
  useEffect(() => setValue(defaultValue), [defaultValue]);

  function submit(input: string) {
    if (!input.trim()) return;
    if (looksLikeTransaction(input)) {
      handOffTransaction(input);
      return router.push("/check");
    }
    const q = parseQuery(input);
    setInvalid(!q);
    if (q) router.push(`/search?q=${encodeURIComponent(q)}`);
  }

  const message = invalid ? INVALID_QUERY : error;

  return (
    <div>
      <form className="pm-search" role="search" onSubmit={(e) => { e.preventDefault(); submit(value); }}>
        <IconSearch size={18} stroke={1.5} color="var(--muted)" aria-hidden="true" />
        <input
          id={id}
          name="q"
          value={value}
          onChange={(e) => { setValue(e.target.value); setInvalid(false); }}
          placeholder="Registry name, contract ID or code fingerprint"
          aria-label="Search contracts"
          aria-invalid={message ? true : undefined}
          aria-describedby={message ? `${id}-error` : undefined}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus={autoFocus}
        />
        <kbd aria-hidden="true">/</kbd>
        <Button type="submit" variant="primary" disabled={busy}>{busy ? "Checking…" : "Check"}</Button>
      </form>
      <p className="search-error" id={`${id}-error`} role="alert">{message}</p>
      {examples && (
        <div className="pm-chips">
          Try{" "}
          {examples.map((ex) => "href" in ex
            ? <Link key={ex.label} className="pm-chip" href={ex.href}>{ex.label}</Link>
            : <button key={ex.label} type="button" className="pm-chip" onClick={() => submit(ex.q)}>{ex.label}</button>)}
        </div>
      )}
    </div>
  );
}
