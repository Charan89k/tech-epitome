import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Coins, Route, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { LEVEL_LABELS, VERIFICATION_LABELS } from "@/lib/practice/metrics";
import { adminListCompanies } from "@/services/companies";
import { getEpiBitsConfig } from "@/services/epibits";
import { adminListStudyPlans } from "@/services/study-plans";

import {
  addCompanyProblemAction,
  addStudyPlanProblemAction,
  createCompanyAction,
  createStudyPlanAction,
  deleteCompanyAction,
  deleteStudyPlanAction,
  toggleStudyPlanStatusAction,
  updateEpiBitsConfigAction,
} from "./actions";

export const metadata: Metadata = { title: "Practice CMS" };
export const dynamic = "force-dynamic";

export default async function AdminPracticePage() {
  const [plans, companies, epibitsConfig] = await Promise.all([
    adminListStudyPlans(),
    adminListCompanies(),
    getEpiBitsConfig(),
  ]);

  return (
    <div className="space-y-10">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">
          Study plans &amp; company collections
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Curate structured Learn study plans and company-wise interview preparation
          sets using existing published problems — no fabricated frequencies or code
          edits required.
        </p>
      </div>

      {/* Study Plans */}
      <section className="space-y-5">
        <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
          <h3 className="flex items-center gap-2 text-base font-semibold">
            <Route className="size-4 text-primary" aria-hidden="true" />
            Study plans ({plans.length})
          </h3>
          <Button asChild variant="outline" size="sm">
            <Link href="/study-plans">View public page</Link>
          </Button>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <form
            action={createStudyPlanAction}
            className="space-y-3 rounded-xl border border-border bg-card p-5"
          >
            <p className="text-sm font-semibold">Create study plan</p>
            <div className="space-y-1">
              <Label htmlFor="sp-title" className="text-xs">Title</Label>
              <Input id="sp-title" name="title" required placeholder="DSA Beginner Roadmap" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="sp-desc" className="text-xs">Description</Label>
              <Textarea id="sp-desc" name="description" rows={2} required placeholder="Ordered core problems from arrays to dynamic programming." />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="sp-level" className="text-xs">Level</Label>
                <NativeSelect id="sp-level" name="level" defaultValue="BEGINNER">
                  <option value="BEGINNER">Beginner</option>
                  <option value="INTERMEDIATE">Intermediate</option>
                  <option value="ADVANCED">Advanced</option>
                </NativeSelect>
              </div>
              <div className="space-y-1">
                <Label htmlFor="sp-hours" className="text-xs">Est. hours</Label>
                <Input id="sp-hours" name="estimatedHours" type="number" min={1} max={500} placeholder="25" />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="sp-prereq" className="text-xs">Prerequisites (comma-separated)</Label>
              <Input id="sp-prereq" name="prerequisites" placeholder="Basic loops, functions" />
            </div>
            <Button type="submit" size="sm">Create study plan</Button>
          </form>

          <form
            action={addStudyPlanProblemAction}
            className="space-y-3 rounded-xl border border-border bg-card p-5"
          >
            <p className="text-sm font-semibold">Add problem to study plan</p>
            <div className="space-y-1">
              <Label htmlFor="sp-plan" className="text-xs">Plan</Label>
              <NativeSelect id="sp-plan" name="planId" required defaultValue={plans[0]?.id ?? ""}>
                {plans.length === 0 ? (
                  <option value="">Create a plan first</option>
                ) : (
                  plans.map((p) => (
                    <option key={p.id} value={p.id}>{p.title}</option>
                  ))
                )}
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label htmlFor="sp-problem" className="text-xs">Problem number or slug</Label>
              <Input id="sp-problem" name="problem" required placeholder="1 or two-sum" />
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_7rem]">
              <div className="space-y-1">
                <Label htmlFor="sp-mod" className="text-xs">Module title</Label>
                <Input id="sp-mod" name="moduleTitle" defaultValue="Arrays & Hashing" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sp-order" className="text-xs">Module #</Label>
                <Input id="sp-order" name="moduleOrder" type="number" defaultValue={1} min={0} />
              </div>
            </div>
            <Button type="submit" size="sm" disabled={plans.length === 0}>
              Add to plan
            </Button>
          </form>
        </div>

        {plans.length > 0 && (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <ul className="divide-y divide-border text-sm">
              {plans.map((plan) => (
                <li key={plan.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <p className="font-medium">{plan.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {LEVEL_LABELS[plan.level]} · {plan._count.items} problem
                      {plan._count.items === 1 ? "" : "s"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{plan.status}</Badge>
                    <form
                      action={toggleStudyPlanStatusAction.bind(
                        null,
                        plan.id,
                        plan.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED"
                      )}
                    >
                      <Button type="submit" variant="outline" size="sm">
                        {plan.status === "PUBLISHED" ? "Unpublish" : "Publish"}
                      </Button>
                    </form>
                    <form action={deleteStudyPlanAction.bind(null, plan.id)}>
                      <Button
                        type="submit"
                        variant="ghost"
                        size="icon"
                        className="size-8 text-muted-foreground hover:text-destructive"
                        aria-label={`Delete ${plan.title}`}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Company Collections */}
      <section className="space-y-5">
        <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
          <h3 className="flex items-center gap-2 text-base font-semibold">
            <Building2 className="size-4 text-primary" aria-hidden="true" />
            Company collections ({companies.length})
          </h3>
          <Button asChild variant="outline" size="sm">
            <Link href="/companies">View public page</Link>
          </Button>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <form
            action={createCompanyAction}
            className="space-y-3 rounded-xl border border-border bg-card p-5"
          >
            <p className="text-sm font-semibold">Create company collection</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="co-name" className="text-xs">Company name</Label>
                <Input id="co-name" name="name" required placeholder="Amazon" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="co-kind" className="text-xs">Source label</Label>
                <NativeSelect id="co-kind" name="verificationKind" defaultValue="CURATED">
                  <option value="CURATED">Editorial curation</option>
                  <option value="COMMUNITY_REPORTED">Community reported</option>
                  <option value="VERIFIED">Verified</option>
                </NativeSelect>
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="co-desc" className="text-xs">Description</Label>
              <Input id="co-desc" name="description" placeholder="Core patterns relevant to SWE interviews." />
            </div>
            <div className="space-y-1">
              <Label htmlFor="co-src" className="text-xs">Source note</Label>
              <Input id="co-src" name="sourceNote" placeholder="Curated by Tech Epitome editors" />
            </div>
            <Button type="submit" size="sm">Create collection</Button>
          </form>

          <form
            action={addCompanyProblemAction}
            className="space-y-3 rounded-xl border border-border bg-card p-5"
          >
            <p className="text-sm font-semibold">Link problem to company</p>
            <div className="space-y-1">
              <Label htmlFor="co-id" className="text-xs">Company</Label>
              <NativeSelect id="co-id" name="companyId" required defaultValue={companies[0]?.id ?? ""}>
                {companies.length === 0 ? (
                  <option value="">Create a company first</option>
                ) : (
                  companies.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))
                )}
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label htmlFor="co-prob" className="text-xs">Problem number or slug</Label>
              <Input id="co-prob" name="problem" required placeholder="1 or two-sum" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="co-note" className="text-xs">Editorial note (optional)</Label>
              <Input id="co-note" name="note" placeholder="Good warm-up for hash map tradeoffs" />
            </div>
            <Button type="submit" size="sm" disabled={companies.length === 0}>
              Link problem
            </Button>
          </form>
        </div>

        {companies.length > 0 && (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <ul className="divide-y divide-border text-sm">
              {companies.map((company) => (
                <li key={company.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div>
                    <p className="font-medium">{company.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {VERIFICATION_LABELS[company.verificationKind]} ·{" "}
                      {company._count.problems} problem
                      {company._count.problems === 1 ? "" : "s"}
                    </p>
                  </div>
                  <form action={deleteCompanyAction.bind(null, company.id)}>
                    <Button
                      type="submit"
                      variant="ghost"
                      size="icon"
                      className="size-8 text-muted-foreground hover:text-destructive"
                      aria-label={`Delete ${company.name}`}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* EpiBits & Progressive Hint Economy */}
      <section className="space-y-5">
        <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
          <h3 className="flex items-center gap-2 text-base font-semibold">
            <Coins className="size-4 text-primary" aria-hidden="true" />
            EpiBits (EB) &amp; hint economy
          </h3>
        </div>
        <form
          action={updateEpiBitsConfigAction}
          className="space-y-4 rounded-xl border border-border bg-card p-5"
        >
          <p className="text-xs text-muted-foreground">
            Server-authoritative rewards and progressive hint costs. Changes apply
            immediately to future awards and unlocks without modifying existing
            ledger records.
          </p>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="eb-solve" className="text-xs">Solve reward (EB)</Label>
              <Input
                id="eb-solve"
                name="solveReward"
                type="number"
                min={0}
                defaultValue={epibitsConfig.solveReward}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="eb-daily" className="text-xs">Daily challenge bonus (EB)</Label>
              <Input
                id="eb-daily"
                name="dailyChallengeBonus"
                type="number"
                min={0}
                defaultValue={epibitsConfig.dailyChallengeBonus}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="eb-weekly" className="text-xs">Weekly quest bonus (EB)</Label>
              <Input
                id="eb-weekly"
                name="weeklyQuestBonus"
                type="number"
                min={0}
                defaultValue={epibitsConfig.weeklyQuestBonus}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="eb-h1" className="text-xs">Hint 1 cost (Gentle Nudge)</Label>
              <Input
                id="eb-h1"
                name="hint1Cost"
                type="number"
                min={0}
                defaultValue={epibitsConfig.hint1Cost}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="eb-h2" className="text-xs">Hint 2 cost (Approach)</Label>
              <Input
                id="eb-h2"
                name="hint2Cost"
                type="number"
                min={0}
                defaultValue={epibitsConfig.hint2Cost}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="eb-h3" className="text-xs">Hint 3 cost (Detailed Guidance)</Label>
              <Input
                id="eb-h3"
                name="hint3Cost"
                type="number"
                min={0}
                defaultValue={epibitsConfig.hint3Cost}
              />
            </div>
          </div>
          <Button type="submit" size="sm">Save EpiBits settings</Button>
        </form>
      </section>
    </div>
  );
}
