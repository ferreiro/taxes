import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { processedEmails } from "@/db/schema";
import { eq } from "drizzle-orm";

// GET: Full email content by ID
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const [email] = await db
      .select()
      .from(processedEmails)
      .where(eq(processedEmails.id, parseInt(id)))
      .limit(1);

    if (!email) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return NextResponse.json({ email });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch email";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
