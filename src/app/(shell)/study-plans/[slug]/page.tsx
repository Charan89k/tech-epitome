import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, Circle, CircleDashed, Clock } from "lucide-react";

import { DifficultyBadge } from "@/components/common/difficulty-badge";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { getCurrentUser } from "@/lib/auth/session";
import { LEVEL_LABELS } from "@/lib/practice/metrics";
import { getStudyPlanBySlug } from "@/services/study-plans";
import { route } from "@/lib/utils";

export const metadata: Metadata = { title: "Study Plan" };
export const dynamic = "force-dynamic";

export default async function StudyPlanDetailPage({
  params,
}: PageProps<"/study-plans/[slug]">) {
  const { slug } = await params;
  const user = await getCurrentUser();
  const plan = await getStudyPlanBySlug(slug, user?.id);
  if (!plan) notFound();

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      <Link
        href="/study-plans"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        All study plans
      </Link>

      <PageHeader
        title={plan.title}
        description={plan.description}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{LEVEL_LABELS[plan.level]}</Badge>
            {plan.estimatedHours && (
              <Badge variant="outline" className="gap-1">
                <Clock className="size-3" aria-hidden="true" />~{plan.estimatedHours}h
              </Badge>
            )}
          </div>
        }
      />

      {plan.prerequisites.length > 0 && (
        <p className="mt-4 text-xs text-muted-foreground">
          <strong className="text-foreground">Prerequisites:</strong>{" "}
          {plan.prerequisites.join(" · ")}
        </p>
      )}

      {/* Overall progress */}
      <div className="mt-6 rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span>
            <strong>{plan.progress.solved}</strong> / {plan.progress.total} solved ·{" "}
            <span className="text-muted-foreground">
              {plan.difficulty.EASY}E · {plan.difficulty.MEDIUM}M ·{" "}
              {plan.difficulty.HARD}H
            </span>
          </span>
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {plan.progress.percent}%
          </span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${plan.progress.percent}%` }}
          />
        </div>
      </div>

      {/* Modules */}
      <div className="mt-8 space-y-6">
        {plan.modules.map((mod) => (
          <section
            key={mod.title}
            className="overflow-hidden rounded-xl border border-border bg-card"
          >
            <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/30 px-4 py-3">
              <h2 className="text-sm font-semibold">{mod.title}</h2>
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {mod.solved}/{mod.total}
              </span>
            </div>
            <ul className="divide-y divide-border">
              {mod.problems.map((p) => (
                <li key={p.id}>
                  <Link
                    href={route(`/problems/${p.slug}`)}
                    className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/40"
                  >
                    {p.status === "SOLVED" ? (
                      <CheckCircle2 className="size-4 shrink-0 text-success" aria-label="Solved" />
                    ) : p.status === "ATTEMPTED" ? (
                      <CircleDashed className="size-4 shrink-0 text-warning" aria-label="Attempted" />
                    ) : (
                      <Circle className="size-4 shrink-0 text-muted-foreground/35" aria-label="Unsolved" />
                    )}
                    <span className="w-8 shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                      {p.number}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">
                      {p.title}
                    </span>
                    <DifficultyBadge difficulty={p.difficulty} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
