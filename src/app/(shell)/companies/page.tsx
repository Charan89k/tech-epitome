import type { Metadata } from "next";
import Link from "next/link";
import { Building2 } from "lucide-react";

import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/session";
import { VERIFICATION_LABELS } from "@/lib/practice/metrics";
import { listPublishedCompanies } from "@/services/companies";
import { route } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Company Preparation",
  description:
    "Curated interview preparation collections by company, clearly labelled as editorial curation, community reported, or verified.",
};
export const dynamic = "force-dynamic";

export default async function CompaniesPage() {
  const user = await getCurrentUser();
  const companies = await listPublishedCompanies(user?.id);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <PageHeader
        title="Company preparation"
        description="Practice collections curated for interview loops. We never display fabricated question frequencies or synthetic interview statistics — every collection labels its source."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/problems">All problems</Link>
          </Button>
        }
      />

      {companies.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            icon={Building2}
            title="No company collections published yet"
            description="Platform administrators can add curated company collections under Admin → Practice. Explore patterns or study plans in the meantime."
            action={
              <Button asChild size="sm">
                <Link href="/study-plans">Browse study plans</Link>
              </Button>
            }
          />
        </div>
      ) : (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {companies.map((company) => (
            <Link
              key={company.id}
              href={route(`/companies/${company.slug}`)}
              className="group flex flex-col justify-between rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/40"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-lg font-semibold group-hover:text-primary">
                    {company.name}
                  </h2>
                  <Badge variant="outline" className="shrink-0 text-[0.65rem]">
                    {VERIFICATION_LABELS[company.verificationKind]}
                  </Badge>
                </div>
                {company.description && (
                  <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">
                    {company.description}
                  </p>
                )}
              </div>

              <div className="mt-6 space-y-2 border-t border-border pt-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    {company.difficulty.EASY}E · {company.difficulty.MEDIUM}M ·{" "}
                    {company.difficulty.HARD}H
                  </span>
                  <span className="font-mono tabular-nums">
                    {company.progress.solved}/{company.progress.total}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${company.progress.percent}%` }}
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
