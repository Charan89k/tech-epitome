import type { Metadata } from "next";
import Link from "next/link";
import { Lock } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/session";
import { QUESTION_TYPE_LABELS } from "@/lib/cms/questions";
import { listPublicLearnCmsQuestions } from "@/services/cms-questions";

export const metadata: Metadata = {
  title: "Question Bank",
  description:
    "Curated MCQ, coding, aptitude, and SQL practice questions published through the Tech Epitome Question CMS.",
};
export const dynamic = "force-dynamic";

export default async function LearnQuestionsPage({
  searchParams,
}: PageProps<"/questions">) {
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(String(sp.page ?? "1"), 10) || 1);
  const user = await getCurrentUser();
  const data = await listPublicLearnCmsQuestions({ user, page });

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <PageHeader
        eyebrow="Practice"
        title="Question bank"
        description="Published MCQ, aptitude, SQL, and coding questions. Free questions are open to everyone; Learn Pro unlocks pro-only practice sets."
        actions={
          !data.isPaid && (
            <Button asChild size="sm" variant="outline">
              <Link href="/pricing">Go ad-free &amp; unlock Pro</Link>
            </Button>
          )
        }
      />

      {data.items.length === 0 ? (
        <div className="mt-8 rounded-xl border border-border bg-card px-6 py-12 text-center">
          <p className="text-sm font-medium">No CMS questions published yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Explore the 150+ coding problems in{" "}
            <Link href="/problems" className="text-primary hover:underline">
              Problems
            </Link>{" "}
            or aptitude sets in{" "}
            <Link href="/aptitude" className="text-primary hover:underline">
              Aptitude
            </Link>
            .
          </p>
        </div>
      ) : (
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {data.items.map((item) => (
            <article
              key={item.id}
              className="flex flex-col justify-between rounded-xl border border-border bg-card p-4 transition-all hover:border-primary/40 hover:shadow-sm"
            >
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="outline" className="text-[0.65rem]">
                    {QUESTION_TYPE_LABELS[item.type]}
                  </Badge>
                  <Badge variant="outline" className="text-[0.65rem]">
                    {item.difficulty}
                  </Badge>
                  <Badge
                    variant={item.access === "FREE" ? "secondary" : "default"}
                    className="text-[0.65rem]"
                  >
                    {item.access === "FREE" ? "Free" : "Learn Pro"}
                  </Badge>
                </div>
                <h2 className="mt-2.5 text-base font-semibold">{item.title}</h2>
                <p className="mt-1 font-mono text-[0.65rem] text-muted-foreground">
                  {item.code}
                  {item.topic ? ` · ${item.topic.name}` : ""}
                </p>
              </div>
              <div className="mt-4">
                {item.locked ? (
                  <Button asChild size="sm" variant="outline">
                    <Link href="/pricing">
                      <Lock className="size-3.5" aria-hidden="true" />
                      Unlock with Learn Pro
                    </Link>
                  </Button>
                ) : (
                  <Button asChild size="sm">
                    <Link href={`/questions/${item.slug}`}>Open question</Link>
                  </Button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
