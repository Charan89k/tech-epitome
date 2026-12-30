import { NextResponse, type NextRequest } from "next/server";

import { getCurrentUser } from "@/lib/auth/session";
import { CSV_IMPORT_TEMPLATE, JSON_IMPORT_TEMPLATE } from "@/lib/cms/import-export";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ format: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (user.role !== "ADMIN") return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const { format } = await context.params;
  if (format === "csv") {
    return new NextResponse(CSV_IMPORT_TEMPLATE, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="tech-epitome-questions-template.csv"',
      },
    });
  }
  if (format === "json") {
    return new NextResponse(JSON_IMPORT_TEMPLATE, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="tech-epitome-questions-template.json"',
      },
    });
  }
  return NextResponse.json({ error: "Unsupported template format." }, { status: 404 });
}
