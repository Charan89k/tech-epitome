import Link from "next/link";
import { BookOpen, Building2, ShieldCheck } from "lucide-react";

import { AuthAside } from "@/components/auth/auth-aside";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";

// The (auth) group is a route group, so this layout sits at the root
// segment and its generated props key is "/".
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between border-b border-border bg-background/90 px-3 backdrop-blur-md sm:px-6">
        <Link href="/" className="flex items-center rounded-md px-1 py-1">
          <Logo wordmarkClassName="text-[1.05rem]" />
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href="/pricing"
            className="hidden rounded-md px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground sm:inline-flex"
          >
            Pricing
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main
        id="main"
        className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:items-center lg:gap-16 lg:py-12"
      >
        <section
          aria-label="About Tech Epitome"
          className="hidden flex-col justify-between gap-10 lg:flex"
        >
          <div className="max-w-lg space-y-5">
            <h2 className="display text-4xl xl:text-[2.75rem]">
              One account for self-paced mastery and your college workspace.
            </h2>
            <p className="text-base leading-relaxed text-pretty text-muted-foreground">
              Work through dependency-ordered courses, real coding sandboxes, and a
              live execution visualizer. When your college is on Campus, your classes,
              exams, and mock interviews stay completely separate and ad-free.
            </p>
          </div>

          <ul className="max-w-lg divide-y divide-border border-y border-border">
            <li className="flex items-start gap-3 py-4">
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-card text-primary">
                <BookOpen className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-medium text-foreground">Learn Free &amp; Learn Pro</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Open courses, problems, and spaced revision. Go ad-free anytime with
                  Learn Pro.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3 py-4">
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-card text-primary">
                <Building2 className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-medium text-foreground">Campus Edition</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  College-sponsored classes, timed assessments, and mock interviews —
                  permanently ad-free.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3 py-4">
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-card text-primary">
                <ShieldCheck className="size-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-medium text-foreground">Protected sign-in</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Argon2id passwords, OAuth providers, and optional Email OTP
                  two-factor verification.
                </p>
              </div>
            </li>
          </ul>

          <AuthAside className="mt-0 max-w-lg text-left" align="start" />
        </section>

        <div className="w-full max-w-md lg:max-w-none">
          <div className="w-full rounded-xl border border-border bg-card p-6 shadow-raised sm:p-8">
            {children}
          </div>
          <AuthAside className="lg:hidden" />
        </div>
      </main>
    </div>
  );
}
