import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { attachments } from "@/db/schema";
import { eq } from "drizzle-orm";
import { readFile } from "fs/promises";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const [attachment] = await db
      .select()
      .from(attachments)
      .where(eq(attachments.id, parseInt(id)))
      .limit(1);

    if (!attachment) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const fileBuffer = await readFile(attachment.filePath);

    // Sanitize filename for Content-Disposition header (must be Latin1-safe)
    // macOS screenshots use U+202F (NARROW NO-BREAK SPACE) which breaks HTTP headers
    const safeFilename = attachment.filename.replace(/[^\x20-\x7E]/g, "_");

    return new NextResponse(fileBuffer, {
      headers: {
        "Content-Type": attachment.mimeType,
        "Content-Disposition": `inline; filename="${safeFilename}"`,
      },
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to serve attachment";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
