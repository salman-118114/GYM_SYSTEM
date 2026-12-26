import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";

// Random letters without look-alikes such as 0/O and 1/I. A member's QR contains only this.
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const newCode = (length = 12) => Array.from({ length }, () => LETTERS[randomInt(LETTERS.length)]).join("");
export const newToken = () => randomBytes(24).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const stretch = (text: string, salt: Buffer) => new Promise<Buffer>((done, fail) => scrypt(text, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, key) => (e ? fail(e) : done(key))));
export async function hashSecret(text: string) {
  const salt = randomBytes(16);
  return `${salt.toString("base64")}.${(await stretch(text, salt)).toString("base64")}`;
}
export async function checkSecret(text: string, saved: string | null | undefined) {
  // Do the same work when there is nothing to compare with, so timing doesn't show which emails exist.
  const [salt, key] = (saved || "AAAAAAAAAAAAAAAAAAAAAA==.AAAA").split(".").map((p) => Buffer.from(p, "base64"));
  const got = await stretch(text, salt);
  return Boolean(saved) && got.length === key.length && timingSafeEqual(got, key);
}
export const sameText = (a: string, b: string) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
