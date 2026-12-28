export class ApiError extends Error {
  constructor(
    readonly status: number,
    url: string,
    /** What the server said about the failure. */
    readonly body: unknown,
  ) {
    super(`${status} ${url}`);
  }
}

/** Fetch used by the generated API client. */
export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const text = await response.text();
  if (!response.ok) throw new ApiError(response.status, url, text);
  return {
    data: text ? JSON.parse(text) : undefined,
    status: response.status,
    headers: response.headers,
  } as T;
}
