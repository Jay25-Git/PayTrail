export const OFFLINE_MESSAGE = "You're offline. Reconnect and try again.";
export const NETWORK_MESSAGE = "Could not reach the server. Check your connection and try again.";

export function isOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/**
 * Turns an unknown failure into something a person can act on. Browser network errors
 * ("Failed to fetch") become a connection message; our own errors keep their text.
 */
export function friendlyMessage(error: unknown, fallback = "Something went wrong. Try again."): string {
  if (isOffline()) return OFFLINE_MESSAGE;
  if (error instanceof TypeError) return NETWORK_MESSAGE;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}
