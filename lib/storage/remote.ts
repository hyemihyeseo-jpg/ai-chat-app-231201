export async function readJson(url: string): Promise<{ ok: true; value: unknown } | { ok: false }> {
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) return { ok: false };
    return { ok: true, value: (await response.json()) as unknown };
  } catch {
    return { ok: false };
  }
}

export async function writeJson(url: string, body: unknown, keepalive = false): Promise<boolean> {
  const payload = JSON.stringify(body);
  try {
    const response = await fetch(url, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: payload,
      keepalive: keepalive && payload.length <= 60_000,
      cache: "no-store",
    });
    return response.ok;
  } catch {
    return false;
  }
}
