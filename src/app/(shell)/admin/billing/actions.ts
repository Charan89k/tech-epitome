"use server";

import { revalidatePath } from "next/cache";

import { requireAdminOrThrow } from "@/lib/auth/session";
import { adminUpdatePlan, BillingError } from "@/services/billing";

export type UpdatePlanState = {
  ok: boolean;
  message: string;
};

export async function updatePlanAction(
  _prev: UpdatePlanState,
  formData: FormData
): Promise<UpdatePlanState> {
  const admin = await requireAdminOrThrow();

  const rawPrice = String(formData.get("priceMinor") ?? "").trim();
  const parsedPrice = rawPrice === "" ? null : Number.parseInt(rawPrice, 10);
  if (rawPrice !== "" && (!Number.isInteger(parsedPrice) || (parsedPrice ?? 0) <= 0)) {
    return { ok: false, message: "Price must be a positive integer in minor units (paise)." };
  }

  try {
    await adminUpdatePlan(admin, {
      planId: String(formData.get("planId") ?? ""),
      name: String(formData.get("name") ?? ""),
      description: String(formData.get("description") ?? ""),
      priceMinor: parsedPrice,
      currency: String(formData.get("currency") ?? "INR"),
      providerPlanId: String(formData.get("providerPlanId") ?? "").trim() || null,
      active: formData.get("active") === "on",
    });

    revalidatePath("/admin/billing");
    revalidatePath("/pricing");
    return { ok: true, message: "Plan updated and recorded in audit log." };
  } catch (err) {
    if (err instanceof BillingError) {
      return { ok: false, message: err.message };
    }
    return { ok: false, message: "Failed to update plan." };
  }
}
