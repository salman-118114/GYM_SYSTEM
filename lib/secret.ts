// Locks the keys gyms give us for outside services, so a copy of the database alone can't be used to read them.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { Stop } from "./store";
function key() {
  const k = process.env.SECRETS_KEY ?? "";
  if (k.length < 32) throw new Stop("Connecting isn't set up on the server yet. SECRETS_KEY needs 32 characters or more.");
  return createHash("sha256").update(k).digest();
}
export function seal(text: string) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key(), iv), body = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString("base64url")).join(".");
}
export function unseal(saved: string) {
  const [iv, tag, body] = saved.split(".").map((p) => Buffer.from(p, "base64url")), d = createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(body), d.final()]).toString("utf8");
}
