import type { Metadata } from "next";

import { QuestionCmsNav } from "@/components/admin/question-cms-nav";
import { QuestionEditorForm } from "@/components/admin/question-editor-form";
import { prisma } from "@/lib/db";
import { listTaxonomy } from "@/services/cms-questions";

export const metadata: Metadata = { title: "Create Question" };
export const dynamic = "force-dynamic";

export default async function NewCmsQuestionPage() {
  const [subjects, institutions] = await Promise.all([
    listTaxonomy(),
    prisma.institution.findMany({
      where: { status: "ACTIVE" },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Create question</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Drafts stay private until reviewed and published. Choose explicit destinations
          for Learn Free, Learn Paid, or Campus.
        </p>
      </div>
      <QuestionCmsNav />
      <QuestionEditorForm subjects={subjects} institutions={institutions} />
    </div>
  );
}
