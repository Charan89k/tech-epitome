import { NextResponse } from "next/server";

import { getCurrentUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (user.role !== "ADMIN") return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const rows = await prisma.cmsQuestion.findMany({
    orderBy: { updatedAt: "desc" },
    take: 500,
    include: {
      subject: { select: { slug: true, name: true } },
      topic: { select: { slug: true, name: true } },
      versions: { orderBy: { version: "desc" }, take: 1 },
      testCases: { orderBy: { sortOrder: "asc" } },
    },
  });

  const payload = {
    exportedAt: new Date().toISOString(),
    count: rows.length,
    questions: rows.map((q) => {
      const latest = q.versions[0];
      return {
        code: q.code,
        slug: q.slug,
        type: q.type,
        title: q.title,
        difficulty: q.difficulty,
        status: q.status,
        destinations: q.destinations,
        subject: q.subject?.name ?? null,
        topic: q.topic?.name ?? null,
        tags: q.tags,
        marks: q.marks,
        negativeMarks: Number(q.negativeMarks),
        version: q.currentVersion,
        statement: latest?.statement ?? "",
        codeSnippet: latest?.codeSnippet ?? null,
        payload: latest?.payload ?? {},
        explanation: latest?.explanation ?? null,
        testCases: q.testCases
          .filter((tc) => tc.version === (latest?.version ?? q.currentVersion))
          .map((tc) => ({
            input: tc.input,
            expectedOutput: tc.expectedOutput,
            isHidden: tc.isHidden,
            weight: tc.weight,
          })),
      };
    }),
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="tech-epitome-cms-questions.json"',
      "Cache-Control": "no-store",
    },
  });
}
