export async function api(path: string, method = "GET", body?: unknown) {
  const response = await fetch(`/api/${path}`, {
    method,
    headers:
      body instanceof FormData ? {} : { "Content-Type": "application/json" },
    body:
      body instanceof FormData
        ? body
        : body === undefined
          ? undefined
          : JSON.stringify(body),
  });
  const unavailable =
    "The server is temporarily unavailable or your preview session has expired. Refresh this page and try again.";
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw new Error(unavailable);
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error(unavailable);
  }
  if (!result || typeof result !== "object") throw new Error(unavailable);
  if (!response.ok) throw new Error(result.error ?? "Request failed.");
  return result;
}
