import type { TokenMove } from "@proofmark/shared";
import { shortId } from "@/lib/format";

const NOBODY = "nobody";

/** What changes hands, in the words of the person signing. `names` maps contract IDs to names already on screen. */
export function TokenMoves({ moves, unexpected = [], account, names }: {
  moves: TokenMove[];
  unexpected?: TokenMove[];
  account?: string;
  names: Map<string, string>;
}) {
  const who = (id: string | null) => (id === null ? NOBODY : id === account ? "your account" : names.get(id) ?? shortId(id));
  const isUnexpected = (move: TokenMove) => unexpected.some((u) => u.to === move.to);
  return (
    <section className="moves">
      <h3>What it moves</h3>
      {moves.length === 0 ? (
        <p>No Stellar assets move in this transaction.</p>
      ) : (
        <ul>
          {moves.map((move, i) => (
            <li key={i} className="pm-row">
              <span className="pm-who">
                <span>From {who(move.from)} to <span title={move.to ?? undefined}>{who(move.to)}</span></span>
                {isUnexpected(move) && <small className="moves__unnamed">This call doesn&apos;t name that address.</small>}
              </span>
              <b>{move.amount} {move.asset}</b>
            </li>
          ))}
        </ul>
      )}
      <p>From a test run on Stellar. Tokens with their own custom code aren&apos;t included.</p>
    </section>
  );
}
