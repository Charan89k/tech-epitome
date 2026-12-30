import type { Metadata } from "next";
import Link from "next/link";
import { Clock, Route } from "lucide-react";

import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/session";
import { LEVEL_LABELS } from "@/lib/practice/metrics";
import { listPublishedStudyPlans } from "@/services/study-plans";
import { route } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Study Plans",
  description:
    "Structured coding roadmaps ordered by module and difficulty, tracked against your real solved submissions.",
};
export const dynamic = "force-dynamic";

export default async function StudyPlansPage() {
  const user = await getCurrentUser();
  const plans = await listPublishedStudyPlans(user?.id);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <PageHeader
        title="Study plans"
        description="Structured, original Tech Epitome roadmaps organised into ordered modules. Progress updates automatically as you solve problems."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/problems">All problems</Link>
          </Button>
        }
      />

      {plans.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            icon={Route}
            title="No study plans published yet"
            description="Platform administrators can create structured plans in Admin → Practice. Meanwhile, practise directly by pattern in Problems."
            action={
              <Button asChild size="sm">
                <Link href="/problems">Browse problems</Link>
              </Button>
            }
          />
        </div>
      ) : (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan) => (
            <Link
              key={plan.id}
              href={route(`/study-plans/${plan.slug}`)}
              className="group flex flex-col justify-between rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/40"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className="text-[0.65rem]">
                    {LEVEL_LABELS[plan.level]}
                  </Badge>
                  {plan.estimatedHours && (
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock className="size-3" aria-hidden="true" />~
                      {plan.estimatedHours}h
                    </span>
                  )}
                </div>
                <h2 className="mt-3 text-lg font-semibold group-hover:text-primary">
                  {plan.title}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {plan.description}
                </p>
              </div>

              <div className="mt-6 space-y-2 border-t border-border pt-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    {plan.moduleCount} module{plan.moduleCount === 1 ? "" : "s"} ·{" "}
                    {plan.solvedCount}/{plan.problemCount} solved
                  </span>
                  <span className="font-mono tabular-nums">{plan.percent}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${plan.percent}%` }}
                  />
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
