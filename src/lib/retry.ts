type RetryOptions = {
  /** Total attempts including the first. */
  attempts?: number;
  /** First wait in ms; doubles each time (with a little jitter). */
  baseDelayMs?: number;
  /** Return false for errors that will not get better by retrying (bad input, no permission). */
  shouldRetry?: (error: unknown) => boolean;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Runs an idempotent async action again after transient failures, with exponential backoff. */
export async function withRetry<T>(action: () => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const { attempts = 3, baseDelayMs = 600, shouldRetry = () => true } = options;
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await action();
    } catch (error) {
      lastError = error;
      if (attempt === attempts || !shouldRetry(error)) break;
      await sleep(baseDelayMs * 2 ** (attempt - 1) + Math.random() * 200);
    }
  }
  throw lastError;
}

/**
 * True for network failures and server-side hiccups (no HTTP status, 408, 429, 5xx);
 * false for definite client errors such as 400, 401, 403, 404, 413.
 */
export function isTransientError(error: unknown): boolean {
  const status = (error as { status?: number; statusCode?: number | string } | null) ?? {};
  const code = Number(status.status ?? status.statusCode);
  if (!Number.isFinite(code) || code === 0) return true; // fetch failed before a response arrived
  return code === 408 || code === 429 || code >= 500;
}
