import { NextResponse, type NextRequest } from "next/server";

import { getCurrentUser } from "@/lib/auth/session";
import { createCmsQuestionSchema } from "@/lib/cms/questions";
import {
  CmsQuestionError,
  getSafeCmsQuestionForViewer,
  updateCmsQuestionVersion,
} from "@/services/cms-questions";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();

  try {
    const question = await getSafeCmsQuestionForViewer({ user, questionIdOrSlug: id });
    return NextResponse.json(question);
  } catch (err) {
    if (err instanceof CmsQuestionError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: "Unable to load question." }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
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
    const result = await updateCmsQuestionVersion(user, id, parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof CmsQuestionError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: "Failed to update question." }, { status: 500 });
  }
}
