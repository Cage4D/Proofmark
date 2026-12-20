"use client";

import { SearchBox } from "./SearchBox";
import { searchExamples } from "@/lib/examples";
import { useDemoConfig } from "@/lib/queries";

/** The search box with the three example chips filled in from the demo config. */
export function ContractSearch(props: Omit<Parameters<typeof SearchBox>[0], "examples">) {
  const demo = useDemoConfig();
  return <SearchBox {...props} examples={searchExamples(demo.data)} />;
}
