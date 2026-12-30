import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, Circle, CircleDashed } from "lucide-react";

import { DifficultyBadge } from "@/components/common/difficulty-badge";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { getCurrentUser } from "@/lib/auth/session";
import { VERIFICATION_LABELS } from "@/lib/practice/metrics";
import { getCompanyBySlug } from "@/services/companies";
import { route } from "@/lib/utils";

export const metadata: Metadata = { title: "Company Preparation" };
export const dynamic = "force-dynamic";

export default async function CompanyDetailPage({
  params,
}: PageProps<"/companies/[slug]">) {
  const { slug } = await params;
  const user = await getCurrentUser();
  const company = await getCompanyBySlug(slug, user?.id);
  if (!company) notFound();

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      <Link
        href="/companies"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        All companies
      </Link>

      <PageHeader
        title={company.name}
        description={company.description ?? undefined}
        actions={
          <Badge variant="outline">
            {VERIFICATION_LABELS[company.verificationKind]}
          </Badge>
        }
      />

      {company.sourceNote && (
        <p className="mt-4 rounded-lg border border-border bg-card px-4 py-2.5 text-xs text-muted-foreground">
          <strong className="text-foreground">Source note:</strong>{" "}
          {company.sourceNote}
        </p>
      )}

      {/* Real distribution & progress */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-xs text-muted-foreground">Difficulty distribution</p>
          <p className="mt-2 font-mono text-sm">
            <span className="text-difficulty-easy">{company.difficulty.EASY} Easy</span>
            {" · "}
            <span className="text-difficulty-medium">{company.difficulty.MEDIUM} Medium</span>
            {" · "}
            <span className="text-difficulty-hard">{company.difficulty.HARD} Hard</span>
          </p>
          <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
            <span>
              {company.progress.solved} / {company.progress.total} solved
            </span>
            <span className="font-mono tabular-nums">{company.progress.percent}%</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${company.progress.percent}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-xs text-muted-foreground">Topics covered</p>
          {company.topics.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Topics appear as problems are added to this collection.
            </p>
          ) : (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {company.topics.map((topic) => (
                <Badge key={topic.slug} variant="outline" className="text-xs font-normal">
                  {topic.name} ({topic.count})
                </Badge>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Problem list */}
      <div className="mt-6 overflow-hidden rounded-xl border border-border bg-card">
        {company.problems.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-muted-foreground">
            No problems linked yet.
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {company.problems.map((p) => (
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
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{p.title}</p>
                    {p.note && (
                      <p className="truncate text-xs text-muted-foreground">{p.note}</p>
                    )}
                  </div>
                  <DifficultyBadge difficulty={p.difficulty} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
