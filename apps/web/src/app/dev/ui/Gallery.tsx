"use client";

import { useState, type ReactNode } from "react";
import type { ActivityItem } from "@proofmark/shared";
import { AnnouncementBar } from "@/components/AnnouncementBar";
import { AudienceCard } from "@/components/AudienceCard";
import { Badge, BadgeSnippet } from "@/components/BadgeSnippet";
import { Button, ButtonLink } from "@/components/Button";
import { CodeBlock } from "@/components/CodeBlock";
import { CopyCommand } from "@/components/CopyButton";
import { DeepDiveNav, Steps } from "@/components/DeepDiveNav";
import { StatusLine } from "@/components/Footer";
import { GapChip } from "@/components/GapChip";
import { GuardDialog, GuardModal, type GuardRow, type GuardState } from "@/components/GuardDialog";
import { Hands } from "@/components/Hands";
import { ProductCard, UiRow } from "@/components/ProductCard";
import { RebuildTerminal } from "@/components/RebuildTerminal";
import { RecentChecks } from "@/components/RecentChecks";
import { SearchBox } from "@/components/SearchBox";
import { Seal } from "@/components/Seal";
import { StatCard } from "@/components/StatCard";
import { Toast, notify } from "@/components/Toast";
import { VerdictBlock } from "@/components/VerdictBlock";
import { VerdictPill } from "@/components/VerdictPill";
import type { VerdictState } from "@/lib/verdict";

const STATES: VerdictState[] = ["MATCHED", "ATTESTED", "BUILT_IN", "NONE", "MISMATCH", "CHECKING"];
const HASH = "9d4e2b17c0a85f6e3b1d…a4f0";
const STEPS = ["fetch github.com/cage4d/orbit-vault @ 8f3c1a2", "use build image stellar/cli:30.0.1", "build contracts/orbit-vault"];
const NAV = [{ id: "Button", label: "Button" }, { id: "SearchBox", label: "Search box" }, { id: "GuardDialog", label: "Guard" }];

const id = (tail: string) => `C${"A".repeat(51)}${tail}`;
const usdc: GuardRow = { contractId: id("USDC"), name: "USDC", level: "BUILT_IN", isBuiltIn: true, reason: "This is Stellar's built-in token contract. It has no custom code." };
const vault: GuardRow = { contractId: id("7VQX"), name: "Orbit Vault", level: "MATCHED", isBuiltIn: false, reason: "We rebuilt this from cage4d/orbit-vault at 8f3c1a2 and got identical code." };
const copycat: GuardRow = { contractId: id("4MVA"), name: "Orbit Vault (copycat, for the demo)", level: "NONE", isBuiltIn: false, reason: "No build proof found for this code." };
const mismatch: GuardRow = { ...copycat, name: "orbit-token", level: "MISMATCH", reason: "The published source builds different code from what is on-chain." };
const longName: GuardRow = { ...copycat, contractId: id("L0NG"), name: "unverified/northwind-liquidity-router-and-settlement-vault-v12-final" };

const GUARD: Record<string, GuardState> = {
  "Stop: not verified": { status: "ready", decision: "WARN", summary: "1 contract in this transaction has no build proof.", contracts: [usdc, copycat] },
  "Allow: all verified": { status: "ready", decision: "OK", summary: "Every contract this transaction touches is verified.", contracts: [vault, usdc] },
  "Block: does not match": { status: "ready", decision: "BLOCK", summary: "A contract in this transaction does not match its published source.", contracts: [mismatch, usdc] },
  Checking: { status: "checking" },
  "Couldn't check": { status: "failed", message: "Stellar testnet isn't answering right now. Try again in a minute." },
  "Worst case: many contracts, long names": { status: "ready", decision: "WARN", summary: "8 contracts in this transaction have no build proof.", contracts: [vault, usdc, ...Array.from({ length: 8 }, (_, i) => ({ ...longName, contractId: id(`L0N${i}`) }))] },
};

const ago = (s: number) => new Date(Date.now() - s * 1000).toISOString();
const ACTIVITY: ActivityItem[] = [
  { type: "check", at: ago(12), contractId: vault.contractId, displayName: "orbit-vault", level: "MATCHED", txHash: "a91f".padEnd(60, "0") + "0e03" },
  { type: "guard", at: ago(40), decision: "WARN", contractCount: 3, txHash: null },
  { type: "guard", at: ago(70), decision: "OK", contractCount: 1, txHash: "4b9e".padEnd(60, "0") + "c21f" },
  { type: "guard", at: ago(90), decision: "WARN", contractCount: 3, txHash: "77d0".padEnd(60, "0") + "0b18" },
  { type: "guard", at: ago(4000), decision: "BLOCK", contractCount: 2, txHash: null },
  { type: "check", at: ago(200000), contractId: copycat.contractId, displayName: null, level: "NONE" },
  { type: "check", at: ago(900000), contractId: longName.contractId, displayName: longName.name, level: "ATTESTED" },
];

function Specimen({ name, note, children }: { name: string; note: string; children: ReactNode }) {
  return <section className="specimen" id={name}><h2>{name} <small>{note}</small></h2>{children}</section>;
}
const Row = ({ children }: { children: ReactNode }) => <div className="specimen-row">{children}</div>;
const Grid = ({ children }: { children: ReactNode }) => <div className="specimen-grid">{children}</div>;
const State = ({ name, children }: { name: string; children: ReactNode }) => <div><p className="specimen-state">{name}</p>{children}</div>;

export function Gallery() {
  const [ack, setAck] = useState(false);
  const [modal, setModal] = useState<GuardState | null>(null);

  return (
    <main className="wrap gallery">
      <h1 className="pm-heading">Components. <em>Every part in every state, with made-up data. Development only.</em></h1>

      <Specimen name="Button" note="White is the one main action; cyan is only Don't sign">
        <Row>
          <Button variant="primary">Try the before-you-sign check</Button>
          <ButtonLink href="/how">How we verify</ButtonLink>
          <Button variant="accent">Don&apos;t sign</Button>
          <Button variant="ghost">Sign anyway</Button>
          <CopyCommand command="npm i @proofmark/guard" />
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

      <Specimen name="SearchBox" note="Idle with chips, busy, error">
        <Grid>
          <SearchBox id="search-idle" examples={[{ label: "orbit-vault", q: "orbit-vault" }, { label: "Orbit Vault (copycat)", href: "/search" }]} />
          <SearchBox id="search-busy" defaultValue="orbit-vault" busy />
          <SearchBox id="search-error" defaultValue="what is this?" error="That doesn't look like a Registry name, contract ID or code fingerprint." />
        </Grid>
      </Specimen>

      <Specimen name="AnnouncementBar" note="News on the home page, banner on the demo">
        <AnnouncementBar link={{ href: "/demo", label: "Try the demo" }}><b>Proofmark is live on Stellar testnet.</b> Watch the Guard stop a copycat deposit.</AnnouncementBar>
      </Specimen>

      <Specimen name="ProductCard" note="Hero strip card">
        <Grid>
          <ProductCard title="The Guard." text="Checks every contract a transaction touches, before you sign." href="/demo">
            <UiRow label="Orbit Vault"><VerdictPill verdict="NONE" short /></UiRow>
            <UiRow label="USDC token"><VerdictPill verdict="BUILT_IN" short /></UiRow>
          </ProductCard>
        </Grid>
      </Specimen>

      <Specimen name="GuardDialog" note="Every decision, checking and failed. Open one as a modal to test focus and Escape">
        <Grid>
          {Object.entries(GUARD).map(([name, state]) => (
            <State key={name} name={name}>
              <GuardDialog state={state} acknowledged={ack} onAcknowledge={setAck} />
              <div className="specimen-open"><Button small onClick={() => setModal(state)}>Open as modal</Button></div>
            </State>
          ))}
        </Grid>
        {modal && <GuardModal state={modal} acknowledged={ack} onAcknowledge={setAck} onCancel={() => setModal(null)} onRetry={() => setModal(null)} onSign={() => setModal(null)} />}
      </Specimen>

      <Specimen name="VerdictBlock" note="The verdict as a headline">
        <Grid>{STATES.map((s) => <VerdictBlock key={s} name="Orbit Vault" verdict={s} />)}</Grid>
      </Specimen>

      <Specimen name="GapChip" note="Press it to rerun the check"><GapChip /></Specimen>

      <Specimen name="RecentChecks" note="List, loading, empty, error">
        <RecentChecks items={ACTIVITY} />
        <div className="specimen-grid specimen-gap">
          <State name="Loading"><RecentChecks loading /></State>
          <State name="Empty"><RecentChecks items={[]} /></State>
          <State name="Error"><RecentChecks error onRetry={() => notify("Retrying")} /></State>
        </div>
      </Specimen>

      <Specimen name="StatCard" note="Sample and live">
        <Grid>
          <StatCard source="Checked on testnet" sample value={38} of={1204}><p>contract codes we&apos;ve checked have build proof.</p></StatCard>
          <StatCard source="Guard, last 24 hours" value={12847}><p>transactions checked before signing. 9 stopped.</p></StatCard>
        </Grid>
      </Specimen>

      <Specimen name="BadgeSnippet" note="Badge for every verdict, and the box">
        <Row>{STATES.map((s) => <Badge key={s} verdict={s} />)}</Row>
        <BadgeSnippet verdict="MATCHED" markdown="[![Proofmark](badge.svg)](page)" display="[![Proofmark](https://proofmark.dev/badge/testnet/CAOR…7VQX.svg)](https://proofmark.dev/c/testnet/CAOR…7VQX)" />
      </Specimen>

      <Specimen name="CodeBlock" note="With a label, and with Copy">
        <Grid>
          <CodeBlock title="Add the check to your app" aside="@proofmark/guard" code={"// before you ask the wallet to sign\nimport { inspectTransaction } from '@proofmark/guard'"} />
          <CodeBlock title="Install" copy code="npm i @proofmark/guard" />
        </Grid>
      </Specimen>

      <Specimen name="RebuildTerminal" note="Matched, running, didn't match. Only on the ice band">
        <div className="pm-ice specimen-ice">
          <RebuildTerminal title="rebuild: orbit-vault @ 8f3c1a2" duration="2m 41s" steps={STEPS} result="matched" rebuilt={HASH} onchain={HASH} />
          <RebuildTerminal title="rebuild: orbit-vault @ 8f3c1a2" steps={STEPS} result="running" progress={0.4} onchain={HASH} />
          <RebuildTerminal title="rebuild: orbit-vault @ 8f3c1a2" duration="2m 41s" steps={STEPS} result="mismatch" rebuilt="77b01c…09ee" onchain={HASH} />
        </div>
      </Specimen>

      <Specimen name="DeepDiveNav" note="Sticky list and the numbered steps">
        <div className="pm-ice specimen-ice"><DeepDiveNav items={NAV} label="Example" /><Steps steps={["We find the code a contract runs.", "We check it against its published source.", "Wallets and apps show you the result before you sign."]} /></div>
      </Specimen>

      <Specimen name="AudienceCard" note="Dot icons">
        <div className="audience">
          <AudienceCard icon="person" title="People signing">See whether a contract runs its published source before you approve anything.</AudienceCard>
          <AudienceCard icon="wallet" title="Wallets">Run the Guard in your confirm screen and stop unproven contracts by default.</AudienceCard>
          <AudienceCard icon="code" title="App teams">Publish with build proof and show the badge, so users can check you in one click.</AudienceCard>
          <AudienceCard icon="eye" title="Explorers">Show the same plain verdict next to every contract page.</AudienceCard>
        </div>
      </Specimen>

      <Specimen name="Toast" note="Press to see them in place">
        <Row><Toast message="Deposited 10 USDC" txHash={"4b9e".padEnd(60, "0") + "c21f"} /><Toast message="Copied" /></Row>
        <Row><Button small onClick={() => notify("Not signed. Nothing left your account.")}>Show a toast</Button></Row>
      </Specimen>

      <Specimen name="Footer" note="Status line: running, delayed, reading. The footer itself is below">
        <Row><StatusLine ok /><StatusLine ok={false} /><StatusLine /></Row>
      </Specimen>

      <Specimen name="Art" note="Hands, the 404 crop and the seal"><Hands /><Grid><Hands part="code" /><Seal /></Grid></Specimen>
    </main>
  );
}
