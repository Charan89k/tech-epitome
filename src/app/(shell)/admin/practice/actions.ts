"use server";

import { revalidatePath } from "next/cache";

import type {
  CompanyVerificationKind,
  ContentStatus,
  CourseLevel,
} from "@/generated/prisma/enums";
import { requireAdmin } from "@/lib/auth/session";
import {
  adminAddCompanyProblem,
  adminCreateCompany,
  adminDeleteCompany,
} from "@/services/companies";
import { adminUpdateEpiBitsConfig } from "@/services/epibits";
import {
  adminAddStudyPlanItem,
  adminCreateStudyPlan,
  adminDeleteStudyPlan,
  adminToggleStudyPlanStatus,
} from "@/services/study-plans";

export async function createStudyPlanAction(formData: FormData) {
  await requireAdmin();
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const level = (String(formData.get("level") ?? "BEGINNER") as CourseLevel);
  const hoursRaw = Number.parseInt(String(formData.get("estimatedHours") ?? ""), 10);
  const prereqs = String(formData.get("prerequisites") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (title.length < 2 || description.length < 5) return;
  await adminCreateStudyPlan({
    title,
    description,
    level,
    estimatedHours: Number.isFinite(hoursRaw) && hoursRaw > 0 ? hoursRaw : null,
    prerequisites: prereqs,
    status: "PUBLISHED",
  });
  revalidatePath("/admin/practice");
  revalidatePath("/study-plans");
}

export async function addStudyPlanProblemAction(formData: FormData) {
  await requireAdmin();
  const planId = String(formData.get("planId") ?? "");
  const problem = String(formData.get("problem") ?? "");
  const moduleTitle = String(formData.get("moduleTitle") ?? "Core Problems");
  const moduleOrder = Number.parseInt(String(formData.get("moduleOrder") ?? "0"), 10) || 0;
  if (!planId || !problem) return;

  await adminAddStudyPlanItem({
    planId,
    problemNumberOrSlug: problem,
    moduleTitle,
    moduleOrder,
  });
  revalidatePath("/admin/practice");
  revalidatePath("/study-plans");
}

export async function toggleStudyPlanStatusAction(id: string, next: ContentStatus) {
  await requireAdmin();
  await adminToggleStudyPlanStatus(id, next);
  revalidatePath("/admin/practice");
  revalidatePath("/study-plans");
}

export async function deleteStudyPlanAction(id: string) {
  await requireAdmin();
  await adminDeleteStudyPlan(id);
  revalidatePath("/admin/practice");
  revalidatePath("/study-plans");
}

export async function createCompanyAction(formData: FormData) {
  await requireAdmin();
  const name = String(formData.get("name") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const verificationKind = String(
    formData.get("verificationKind") ?? "CURATED"
  ) as CompanyVerificationKind;
  const sourceNote = String(formData.get("sourceNote") ?? "").trim();
  if (name.length < 2) return;

  await adminCreateCompany({
    name,
    description: description || null,
    verificationKind,
    sourceNote: sourceNote || null,
    status: "PUBLISHED",
  });
  revalidatePath("/admin/practice");
  revalidatePath("/companies");
}

export async function addCompanyProblemAction(formData: FormData) {
  await requireAdmin();
  const companyId = String(formData.get("companyId") ?? "");
  const problem = String(formData.get("problem") ?? "");
  const note = String(formData.get("note") ?? "").trim();
  if (!companyId || !problem) return;

  await adminAddCompanyProblem({
    companyId,
    problemNumberOrSlug: problem,
    note: note || null,
  });
  revalidatePath("/admin/practice");
  revalidatePath("/companies");
}

export async function deleteCompanyAction(id: string) {
  await requireAdmin();
  await adminDeleteCompany(id);
  revalidatePath("/admin/practice");
  revalidatePath("/companies");
}

export async function updateEpiBitsConfigAction(formData: FormData) {
  await requireAdmin();
  const toNonNegInt = (key: string) => {
    const raw = Number.parseInt(String(formData.get(key) ?? ""), 10);
    return Number.isFinite(raw) && raw >= 0 ? raw : undefined;
  };
  await adminUpdateEpiBitsConfig({
    solveReward: toNonNegInt("solveReward"),
    dailyChallengeBonus: toNonNegInt("dailyChallengeBonus"),
    weeklyQuestBonus: toNonNegInt("weeklyQuestBonus"),
    hint1Cost: toNonNegInt("hint1Cost"),
    hint2Cost: toNonNegInt("hint2Cost"),
    hint3Cost: toNonNegInt("hint3Cost"),
  });
  revalidatePath("/admin/practice");
  revalidatePath("/problems");
  revalidatePath("/achievements");
}
