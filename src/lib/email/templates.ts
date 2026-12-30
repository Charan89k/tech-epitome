import { site } from "@/lib/site";
import { sanitiseHeaderValue, type EmailMessage } from "./types";

/**
 * Email templates.
 *
 * Plain text first and always; HTML is the optional part. A text-only
 * mail arrives everywhere and is never mistaken for marketing, which is
 * the right register for the one thing Tech Epitome sends.
 *
 * No tracking pixel, no click wrapper, no unsubscribe-by-link-only: the
 * preference lives in settings, the mail says so, and there is nothing
 * to measure because nothing here is a campaign.
 *
 * Escaping matters in the HTML part because a learner's own name goes
 * into it.
 */

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function absolute(path: string): string {
  return new URL(path, site.url).toString();
}

export type ReviewReminderInput = {
  name: string | null;
  dueCount: number;
};

/**
 * The review reminder.
 *
 * The only email Tech Epitome sends. It says what is waiting, links to the
 * queue, and tells the reader exactly where to turn it off — in one
 * sentence, not in six-point grey text at the bottom.
 */
export function reviewReminderEmail(
  to: { email: string; name?: string },
  input: ReviewReminderInput
): EmailMessage {
  const greeting = input.name?.trim() ? `Hi ${input.name.trim()}` : "Hi";
  const count = input.dueCount === 1 ? "1 item is" : `${input.dueCount} items are`;

  const reviewUrl = absolute("/review");
  const settingsUrl = absolute("/settings");

  const text = [
    `${greeting},`,
    "",
    `${count} due for review on ${site.name}.`,
    "",
    "Recalling something just before you forget it is what makes it stick —",
    "that is the whole point of the schedule, and it only works if you come back.",
    "",
    `Review now: ${reviewUrl}`,
    "",
    "---",
    `You are getting this because review reminders are on for your account.`,
    `Turn them off any time: ${settingsUrl}`,
    `${site.name} is free. This is not marketing, and there is nothing to buy.`,
  ].join("\n");

  const html = [
    `<p>${escapeHtml(greeting)},</p>`,
    `<p><strong>${escapeHtml(count)}</strong> due for review on ${escapeHtml(
      site.name
    )}.</p>`,
    `<p>Recalling something just before you forget it is what makes it stick — that is the whole point of the schedule, and it only works if you come back.</p>`,
    `<p><a href="${escapeHtml(reviewUrl)}">Review now</a></p>`,
    `<hr>`,
    `<p style="font-size:12px;color:#666">You are getting this because review reminders are on for your account. <a href="${escapeHtml(
      settingsUrl
    )}">Turn them off any time</a>. ${escapeHtml(
      site.name
    )} is free — this is not marketing, and there is nothing to buy.</p>`,
  ].join("\n");

  return {
    to: { email: to.email, name: to.name },
    subject:
      input.dueCount === 1
        ? `1 review is due on ${site.name}`
        : `${input.dueCount} reviews are due on ${site.name}`,
    text,
    html,
  };
}

/**
 * A college invitation. The link is the only copy of the token; it works
 * once, expires, and only for an account signed in with this address.
 */
export function institutionInvitationEmail(
  to: { email: string },
  input: { institutionName: string; role: string; token: string; expiresAt: Date }
): EmailMessage {
  const url = absolute(`/campus/invite/${encodeURIComponent(input.token)}`);
  const role = input.role.toLowerCase().replace("_", " ");
  const expires = input.expiresAt.toUTCString();
  const text = [
    "Hi,",
    "",
    `You have been invited to join ${input.institutionName} on ${site.name} as ${role}.`,
    "",
    `Accept: ${url}`,
    "",
    `Sign in with ${to.email} to accept. The link works once and expires ${expires}.`,
    "If you were not expecting this, ignore it; nothing happens unless you accept.",
  ].join("\n");
  const html = [
    `<p>You have been invited to join <strong>${escapeHtml(input.institutionName)}</strong> on ${escapeHtml(site.name)} as ${escapeHtml(role)}.</p>`,
    `<p><a href="${escapeHtml(url)}">Accept the invitation</a></p>`,
    `<p>Sign in with ${escapeHtml(to.email)} to accept. The link works once and expires ${escapeHtml(expires)}.</p>`,
    `<p>If you were not expecting this, ignore it; nothing happens unless you accept.</p>`,
  ].join("");
  return {
    to,
    subject: sanitiseHeaderValue(
      `Invitation to ${input.institutionName} on ${site.name}`
    ),
    text,
    html,
  };
}

/** A one-time link to choose a new password. */
export function passwordResetEmail(
  to: { email: string },
  input: { token: string }
): EmailMessage {
  const url = absolute(`/reset-password/${encodeURIComponent(input.token)}`);
  const text = [
    "Hi,",
    "",
    `Choose a new password for your ${site.name} account: ${url}`,
    "",
    "The link works once and expires in 1 hour. If you did not ask for it, ignore this email; your password has not changed.",
  ].join("\n");
  const html = [
    `<p>Choose a new password for your ${escapeHtml(site.name)} account.</p>`,
    `<p><a href="${escapeHtml(url)}">Reset my password</a></p>`,
    `<p>The link works once and expires in 1 hour. If you did not ask for it, ignore this email; your password has not changed.</p>`,
  ].join("");
  return {
    to,
    subject: sanitiseHeaderValue(`Reset your ${site.name} password`),
    text,
    html,
  };
}

/** Confirms the learner controls their account address. */
export function emailVerificationEmail(
  to: { email: string },
  input: { token: string }
): EmailMessage {
  const url = absolute(`/campus/verify-email/${encodeURIComponent(input.token)}`);
  const text = [
    "Hi,",
    "",
    `Confirm this address for your ${site.name} account: ${url}`,
    "",
    "The link expires in 24 hours. If you did not ask for it, ignore this email.",
  ].join("\n");
  const html = [
    `<p>Confirm this address for your ${escapeHtml(site.name)} account.</p>`,
    `<p><a href="${escapeHtml(url)}">Confirm my email</a></p>`,
    `<p>The link expires in 24 hours. If you did not ask for it, ignore this email.</p>`,
  ].join("");
  return {
    to,
    subject: sanitiseHeaderValue(`Confirm your email for ${site.name}`),
    text,
    html,
  };
}

/**
 * Six-digit email OTP for two-factor authentication (sent from info@techepitome.in).
 * Includes both plain-text and clean branded HTML alternatives.
 */
export function loginOtpEmail(
  to: { email: string; name?: string | null },
  input: { code: string; expiresMinutes: number }
): EmailMessage {
  const greeting = to.name?.trim() ? `Hello ${to.name.trim()},` : "Hello,";
  const mins = Math.max(1, Math.round(input.expiresMinutes));

  const text = [
    greeting,
    "",
    `You are attempting to sign in to your ${site.name} account.`,
    "",
    "Your verification code is:",
    "",
    `    ${input.code}`,
    "",
    `This code expires in ${mins} minute${mins === 1 ? "" : "s"}.`,
    "",
    "If you did not attempt to sign in, you can ignore this email and consider securing your account.",
    "",
    "Regards,",
    `${site.name} Security Team`,
    "info@techepitome.in",
  ].join("\n");

  const html = [
    `<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;background:#ffffff;color:#111827">`,
    `<p style="margin:0 0 8px;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#4f46e5">${escapeHtml(site.name)} Security</p>`,
    `<h1 style="margin:0 0 16px;font-size:20px;font-weight:700">Your verification code</h1>`,
    `<p style="margin:0 0 12px;font-size:14px;line-height:1.5">${escapeHtml(greeting)}</p>`,
    `<p style="margin:0 0 16px;font-size:14px;line-height:1.5">You are attempting to sign in to your ${escapeHtml(site.name)} account. Enter this one-time code to finish signing in:</p>`,
    `<div style="margin:0 0 16px;padding:16px;border-radius:8px;background:#f3f4f6;text-align:center;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:0.25em;color:#111827">${escapeHtml(input.code)}</div>`,
    `<p style="margin:0 0 16px;font-size:13px;color:#4b5563">This code expires in <strong>${mins} minute${mins === 1 ? "" : "s"}</strong> and can be used only once.</p>`,
    `<p style="margin:0 0 20px;font-size:13px;color:#6b7280">If you did not attempt to sign in, you can safely ignore this email and consider securing your account.</p>`,
    `<hr style="border:none;border-top:1px solid #e5e7eb;margin:16px 0">`,
    `<p style="margin:0;font-size:12px;color:#6b7280">Regards,<br>Tech-Epitome Security Team · <a href="mailto:info@techepitome.in" style="color:#4f46e5">info@techepitome.in</a></p>`,
    `</div>`,
  ].join("\n");

  return {
    to: { email: to.email, name: to.name ?? undefined },
    subject: sanitiseHeaderValue("Your Tech-Epitome verification code"),
    text,
    html,
  };
}

/**
 * Welcome message sent once after a learner completes their first sign-in /
 * account creation (from info@techepitome.in). Uses an idempotency key per
 * user so retries never send duplicates.
 */
export function welcomeEmail(
  to: { email: string; name?: string | null },
  input?: { name?: string | null }
): EmailMessage {
  const displayName = (input?.name ?? to.name)?.trim() || null;
  const greeting = displayName ? `Welcome, ${displayName}!` : "Welcome to Tech Epitome!";
  const dashboardUrl = absolute("/dashboard");
  const securityUrl = absolute("/settings/security");

  const text = [
    greeting,
    "",
    `Your ${site.name} account is ready. Here is where to start:`,
    "",
    `- Dashboard: ${dashboardUrl}`,
    `- Explore courses & visualizers: ${absolute("/explore")}`,
    `- Manage sign-in & 2FA: ${securityUrl}`,
    "",
    "Learn Free includes courses, problems, and spaced revision with restrained ads on approved reading pages. Campus is always permanently ad-free.",
    "",
    "If you have any questions, reply to info@techepitome.in.",
    "",
    "Regards,",
    `The ${site.name} Team`,
    "info@techepitome.in",
  ].join("\n");

  const html = [
    `<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;background:#ffffff;color:#111827">`,
    `<p style="margin:0 0 8px;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#4f46e5">${escapeHtml(site.name)}</p>`,
    `<h1 style="margin:0 0 14px;font-size:22px;font-weight:700">${escapeHtml(greeting)}</h1>`,
    `<p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#374151">Your ${escapeHtml(site.name)} account is ready. Pick up courses, coding problems, and the live execution visualizer right away.</p>`,
    `<p style="margin:0 0 20px"><a href="${escapeHtml(dashboardUrl)}" style="display:inline-block;padding:10px 18px;border-radius:6px;background:#4f46e5;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none">Open your dashboard</a></p>`,
    `<ul style="margin:0 0 18px;padding-left:18px;font-size:13px;line-height:1.7;color:#4b5563">`,
    `<li><a href="${escapeHtml(absolute("/explore"))}" style="color:#4f46e5;text-decoration:none">Browse Learn courses &amp; patterns</a></li>`,
    `<li><a href="${escapeHtml(securityUrl)}" style="color:#4f46e5;text-decoration:none">Review sign-in &amp; Email OTP 2FA settings</a></li>`,
    `</ul>`,
    `<p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:#6b7280">Learn Free stays open to everyone with restrained ads on approved reading pages. Campus is always permanently ad-free.</p>`,
    `<hr style="border:none;border-top:1px solid #e5e7eb;margin:16px 0">`,
    `<p style="margin:0;font-size:12px;color:#6b7280">Regards,<br>The ${escapeHtml(site.name)} Team · <a href="mailto:info@techepitome.in" style="color:#4f46e5">info@techepitome.in</a></p>`,
    `</div>`,
  ].join("\n");

  return {
    to: { email: to.email, name: displayName ?? undefined },
    subject: sanitiseHeaderValue(`Welcome to ${site.name}`),
    text,
    html,
  };
}
