// Per-address limits that protect the shared AI keys and the store.
// Kept per server instance: enough to stop a loop or a script, not a determined attacker.

const buckets = new Map<string, number[]>();

export function clientIp(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
}

/** True when this address has made more than `max` calls to `name` in the last `windowMs`. */
export function overLimit(name: string, request: Request, max: number, windowMs = 60_000) {
  const key = `${name}:${clientIp(request)}`;
  const now = Date.now();
  const recent = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  buckets.set(key, recent);
  if (buckets.size > 10_000) buckets.clear();
  return recent.length > max;
}
