// The server is optional: without VITE_API_URL the app works as before (local only, no device check, no sync).
const configuredUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim().replace(/\/+$/, '');

export const isServerEnabled = Boolean(configuredUrl);

export class NetworkError extends Error {}

// sends JSON to the server; a network problem (offline, server down, timeout) throws NetworkError
export async function postJson<Body = Record<string, unknown>>(path: string, body: unknown, token?: string): Promise<{ httpStatus: number; body: Body }> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(`${configuredUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    return { httpStatus: response.status, body: (await response.json().catch(() => ({}))) as Body };
  } catch (error) {
    throw new NetworkError(error instanceof Error ? error.message : 'Could not reach the server.');
  } finally {
    window.clearTimeout(timeoutId);
  }
}
