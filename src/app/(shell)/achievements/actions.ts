"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth/session";
import { ensureBadgeShareSlug, toggleFeaturedBadge } from "@/services/achievements";

export async function toggleFeaturedBadgeAction(slug: string) {
  const user = await requireUser("/achievements");
  const result = await toggleFeaturedBadge(user.id, slug);
  revalidatePath("/achievements");
  revalidatePath("/profile");
  return result;
}

export async function createBadgeShareLinkAction(slug: string) {
  const user = await requireUser("/achievements");
  const shareSlug = await ensureBadgeShareSlug(user.id, slug);
  revalidatePath("/achievements");
  return shareSlug;
}
