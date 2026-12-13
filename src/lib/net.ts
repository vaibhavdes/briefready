// Requests go to an address the user typed, so refuse anything that points
// back into a private network.
export function safeBaseUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return null;
    const h = u.hostname.toLowerCase();
    if (
      h === "localhost" ||
      h.endsWith(".local") ||
      h.endsWith(".internal") ||
      /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
      h.startsWith("[")
    )
      return null;
    return u.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}
