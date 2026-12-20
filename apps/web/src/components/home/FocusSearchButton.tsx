"use client";

import { Button } from "../Button";
import { useFocusSearch } from "@/lib/useFocusSearch";

export function FocusSearchButton() {
  return <Button onClick={useFocusSearch()}>Look up a contract</Button>;
}
