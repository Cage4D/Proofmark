/** Tries again after a short wait. For reads and other steps that are safe to repeat. */
export async function retry<T>(run: () => Promise<T>, { tries = 3, waitMs = 1500 } = {}): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (attempt >= tries) throw error;
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }
}
