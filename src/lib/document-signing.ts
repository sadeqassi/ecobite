import crypto from "node:crypto";

// Signs short-lived access to a private vendor document without needing a
// dedicated third-party object store or a new secret: it reuses
// AUTH_SECRET (already required and already set in Production for
// NextAuth) as the HMAC key. A link is only valid for DOCUMENT_URL_TTL_MS
// and only for the exact document id it was issued for — tampering with
// either invalidates the signature.
const DOCUMENT_URL_TTL_MS = 5 * 60 * 1000;

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET is not set — cannot sign document URLs");
  return s;
}

function sign(documentId: string, expiresAt: number): string {
  return crypto
    .createHmac("sha256", secret())
    .update(`${documentId}.${expiresAt}`)
    .digest("hex");
}

/** Build a fresh, expiring URL for GET /api/vendor-documents/[id]. */
export function signedDocumentPath(documentId: string): string {
  const expiresAt = Date.now() + DOCUMENT_URL_TTL_MS;
  const signature = sign(documentId, expiresAt);
  return `/api/vendor-documents/${documentId}?exp=${expiresAt}&sig=${signature}`;
}

/** Verify a (documentId, exp, sig) triple pulled off an incoming request. */
export function verifyDocumentSignature(
  documentId: string,
  expiresAtRaw: string | null,
  signatureRaw: string | null,
): boolean {
  const expiresAt = Number(expiresAtRaw);
  if (!signatureRaw || !Number.isFinite(expiresAt)) return false;
  if (Date.now() > expiresAt) return false;

  const expected = sign(documentId, expiresAt);
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(signatureRaw, "hex");
  // Different lengths would throw inside timingSafeEqual rather than just
  // returning false, so check that first.
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
