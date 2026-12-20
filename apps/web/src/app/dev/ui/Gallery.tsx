"use client";

import type { ReactNode } from "react";
import { Button, ButtonLink } from "@/components/Button";
import { VerdictPill } from "@/components/VerdictPill";
import type { VerdictState } from "@/lib/verdict";

const STATES: VerdictState[] = ["MATCHED", "ATTESTED", "BUILT_IN", "NONE", "MISMATCH", "CHECKING"];

function Specimen({ name, note, children }: { name: string; note: string; children: ReactNode }) {
  return (
    <section className="specimen" id={name}>
      <h2>{name} <small>{note}</small></h2>
      {children}
    </section>
  );
}

const Row = ({ children }: { children: ReactNode }) => <div className="specimen-row">{children}</div>;

export function Gallery() {
  return (
    <main className="wrap gallery">
      <h1 className="pm-heading">Components. <em>Every part in every state. Development only.</em></h1>
      <Specimen name="Button" note="White is the one main action; cyan is only Don't sign">
        <Row>
          <Button variant="primary">Try the before-you-sign check</Button>
          <ButtonLink href="/how">How we verify</ButtonLink>
          <Button variant="accent">Don&apos;t sign</Button>
          <Button variant="ghost">Sign anyway</Button>
        </Row>
        <Row>
          <Button variant="primary" disabled>Continue to sign</Button>
          <Button variant="ghost" disabled>Sign anyway</Button>
          <Button variant="primary" small>Try the demo</Button>
          <Button variant="outline" square>Cancel</Button>
        </Row>
      </Specimen>
      <Specimen name="VerdictPill" note="Full, short, large and Guard outcomes">
        <Row>{STATES.map((s) => <VerdictPill key={s} verdict={s} />)}</Row>
        <Row>{STATES.map((s) => <VerdictPill key={s} verdict={s} short />)}</Row>
        <Row>{STATES.map((s) => <VerdictPill key={s} verdict={s} large />)}</Row>
        <Row><VerdictPill guard="allow" /><VerdictPill guard="stop" /></Row>
      </Specimen>
    </main>
  );
}
