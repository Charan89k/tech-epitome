"use server";

import { revalidatePath } from "next/cache";

import { requireUserOrThrow } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { isGlobalEmailOtpRequired } from "@/services/email-otp";

export async function toggleTwoFactorAction(enable: boolean): Promise<void> {
  const user = await requireUserOrThrow();

  // Never allow disabling a mandatory global security policy from the client.
  if (!enable && isGlobalEmailOtpRequired()) {
    return;
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { twoFactorEnabled: enable },
    });
    await tx.auditLog.create({
      data: {
        actorId: user.id,
        actorEmail: user.email,
        action: enable ? "auth.2fa.enabled" : "auth.2fa.disabled",
        entity: "user",
        entityId: user.id,
        summary: enable
          ? "Enabled Email OTP two-factor authentication"
          : "Disabled Email OTP two-factor authentication",
      },
    });
  });

  revalidatePath("/settings/security");
}

export async function disconnectProviderAction(provider: "google" | "github"): Promise<void> {
  const user = await requireUserOrThrow();

  await prisma.$transaction(async (tx) => {
    const dbUser = await tx.user.findUniqueOrThrow({
      where: { id: user.id },
      select: {
        passwordHash: true,
        accounts: { select: { id: true, provider: true } },
      },
    });

    const target = dbUser.accounts.find((a) => a.provider === provider);
    if (!target) return;

    // Never allow removing the last remaining sign-in method.
    const remainingMethods =
      (dbUser.passwordHash ? 1 : 0) + (dbUser.accounts.length - 1);
    if (remainingMethods < 1) return;

    await tx.account.delete({ where: { id: target.id } });
    await tx.auditLog.create({
      data: {
        actorId: user.id,
        actorEmail: user.email,
        action: "auth.provider.disconnected",
        entity: "account",
        entityId: target.id,
        summary: `Disconnected ${provider} OAuth identity`,
      },
    });
  });

  revalidatePath("/settings/security");
}
