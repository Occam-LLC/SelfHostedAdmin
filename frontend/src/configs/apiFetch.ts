/** Fetch used by the generated API client. */
export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return { data: await response.json(), status: response.status, headers: response.headers } as T;
}
