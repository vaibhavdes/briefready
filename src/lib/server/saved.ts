import { createHash } from "node:crypto";

export const MAX_SAVED = 600_000;
/** The write secret is stored only as a hash. */
export const hashOf = (w: string) => createHash("sha256").update(w).digest("hex");
