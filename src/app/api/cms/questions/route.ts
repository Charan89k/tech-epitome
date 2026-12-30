import { NextResponse, type NextRequest } from "next/server";

import { getCurrentUser } from "@/lib/auth/session";
import { createCmsQuestionSchema } from "@/lib/cms/questions";
import {
  CmsQuestionError,
  createCmsQuestion,
  listAdminCmsQuestions,
  listPublicLearnCmsQuestions,
} from "@/services/cms-questions";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  const sp = request.nextUrl.searchParams;
  const scope = sp.get("scope");

  if (scope === "admin") {
    if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    if (user.role !== "ADMIN") return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    const data = await listAdminCmsQuestions({
      q: sp.get("q") ?? undefined,
      page: Number.parseInt(sp.get("page") ?? "1", 10) || 1,
    });
    return NextResponse.json(data);
  }

  const data = await listPublicLearnCmsQuestions({
    user,
    page: Number.parseInt(sp.get("page") ?? "1", 10) || 1,
  });
  return NextResponse.json(data);
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (user.role !== "ADMIN") return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = createCmsQuestionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed.", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  try {
    const result = await createCmsQuestion(user, parsed.data);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof CmsQuestionError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to create question." }, { status: 500 });
  }
}
