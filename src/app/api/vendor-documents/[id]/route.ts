import { eq } from "drizzle-orm";
import { db } from "@/db";
import { vendorDocuments } from "@/db/schema";
import { verifyDocumentSignature } from "@/lib/document-signing";

// Deliberately no session check here — access is controlled entirely by
// possessing a valid, unexpired signed link (see document-signing.ts),
// which is only ever handed out to an ADMIN or the owning VENDOR at page
// render time. That's what makes this safe to open in a new tab.
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const url = new URL(request.url);

  const valid = verifyDocumentSignature(
    id,
    url.searchParams.get("exp"),
    url.searchParams.get("sig"),
  );
  if (!valid) {
    return Response.json(
      { error: "This link is invalid or has expired" },
      { status: 403 },
    );
  }

  const doc = await db.query.vendorDocuments.findFirst({
    where: eq(vendorDocuments.id, id),
  });
  if (!doc) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  return new Response(new Uint8Array(doc.data), {
    headers: {
      "Content-Type": doc.mimeType,
      "Content-Disposition": `inline; filename="${doc.fileName.replace(/"/g, "")}"`,
      // Never cache a verification document — the signed link is
      // single-purpose and short-lived by design.
      "Cache-Control": "private, no-store",
    },
  });
}
