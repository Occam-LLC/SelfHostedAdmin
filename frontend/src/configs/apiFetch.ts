export class ApiError extends Error {
  constructor(
    readonly status: number,
    url: string,
  ) {
    super(`${status} ${url}`);
  }
}

/** Fetch used by the generated API client. */
export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) throw new ApiError(response.status, url);
  return { data: await response.json(), status: response.status, headers: response.headers } as T;
}
