// Server-side calls from the Next.js routes to the FastAPI backend (BACKEND_URL). One place for the
// timeout, error handling and response check, so every route falls back the same way: any failure
// returns null and the route answers with the built-in rules instead.
const BACKEND_URL = process.env.BACKEND_URL?.replace(/\/$/, "");

export const backendConfigured = () => !!BACKEND_URL;

/** POST `body` to the backend; the parsed answer if it looks right, else null (logged, never thrown). */
export async function forwardToBackend<T>(
  path: string,
  body: unknown,
  timeoutMs: number,
  looksRight: (j: unknown) => boolean = () => true,
): Promise<T | null> {
  if (!BACKEND_URL) return null;
  try {
    const res = await fetch(`${BACKEND_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      console.warn(`backend ${path} returned ${res.status}; using the built-in rules`);
      return null;
    }
    const j: unknown = await res.json();
    if (!looksRight(j)) {
      console.warn(`backend ${path} sent an unexpected shape; using the built-in rules`);
      return null;
    }
    return j as T;
  } catch (e) {
    console.warn(`backend ${path} unreachable or slow (${(e as Error).message}); using the built-in rules`);
    return null;
  }
}
