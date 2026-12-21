import "server-only";
import { timingSafeEqual } from "node:crypto";

/** Vercel manda "Authorization: Bearer <CRON_SECRET>" a los cron jobs. Nadie más lo tiene. */
export function isCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
