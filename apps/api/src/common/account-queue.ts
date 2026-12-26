const tails = new Map<string, Promise<unknown>>();

/**
 * Runs `task` after every earlier task for the same Stellar account has finished.
 *
 * Each transaction must carry its account's next sequence number, so two built at the same moment
 * get the same number and one is refused. Verdict records and demo payments can share an account.
 */
export function inAccountOrder<T>(account: string, task: () => Promise<T>): Promise<T> {
  const previous = tails.get(account) ?? Promise.resolve();
  const run = previous.then(task, task);
  const tail = run.then(
    () => undefined,
    () => undefined,
  );
  tails.set(account, tail);
  void tail.then(() => {
    if (tails.get(account) === tail) tails.delete(account);
  });
  return run;
}
