import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { memberForRoute } from "@/lib/tenancy/context";
import {
  CmsQuestionError,
  copyCmsQuestionToCollegeBank,
} from "@/services/cms-questions";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  institutionSlug: z.string().min(1).max(120),
  bankId: z.string().min(1).max(120),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const ctxOrRes = await memberForRoute(parsed.data.institutionSlug, "banks.manage");
  if (ctxOrRes instanceof Response) return ctxOrRes;

  const { id } = await context.params;
  try {
    const result = await copyCmsQuestionToCollegeBank(ctxOrRes, id, parsed.data.bankId);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof CmsQuestionError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: "Unable to copy question." }, { status: 500 });
  }
}
