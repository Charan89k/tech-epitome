import Link from "next/link";

import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { marketingNav } from "@/lib/navigation";
import { route } from "@/lib/utils";

/**
 * The public header. Same height, blur and right-hand controls as the app's
 * `SiteHeader`, so stepping from the landing page into the product does not
 * change the frame around it — only the links in the middle differ.
 */
export function SiteHeader({ signedIn }: { signedIn: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-3 sm:px-6">
        {/* Mobile nav */}
        <Sheet>
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-9 lg:hidden"
              aria-label="Open menu"
            >
              <MenuGlyph />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72">
            <SheetHeader>
              <SheetTitle>
                <Logo />
              </SheetTitle>
            </SheetHeader>
            <nav aria-label="Mobile" className="space-y-4 px-4">
              <ul className="space-y-0.5">
                {marketingNav.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={route(item.href)}
                      className="block rounded-md px-2.5 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
                    >
                      {item.title}
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="border-t border-border pt-4">
                {signedIn ? (
                  <Button asChild size="sm" className="w-full">
                    <Link href="/dashboard">Open Dashboard</Link>
                  </Button>
                ) : (
                  <div className="space-y-2">
                    <Button asChild size="sm" className="w-full">
                      <Link href="/explore">Explore Learn</Link>
                    </Button>
                    <Button asChild variant="outline" size="sm" className="w-full">
                      <Link href="/login">Sign in</Link>
                    </Button>
                  </div>
                )}
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Learn Free is ad-supported · Campus is permanently ad-free.
              </p>
            </nav>
          </SheetContent>
        </Sheet>

        <Link href="/" className="mr-2 flex shrink-0 items-center rounded-md px-1 py-1">
          <Logo wordmarkClassName="text-[1.05rem]" />
        </Link>

        <nav aria-label="Main" className="hidden lg:block">
          <ul className="flex items-center gap-0.5">
            {marketingNav.map((item) => (
              <li key={item.href}>
                <Link
                  href={route(item.href)}
                  className="flex h-9 items-center rounded-md px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
                >
                  {item.title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <ThemeToggle />
          {signedIn ? (
            <Button asChild size="sm">
              <Link href="/dashboard">Dashboard</Link>
            </Button>
          ) : (
            <>
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="hidden sm:inline-flex"
              >
                <Link href="/login">Sign in</Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/explore">Explore Learn</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

function MenuGlyph() {
  return (
    <svg viewBox="0 0 16 16" className="size-5" aria-hidden="true" fill="none">
      <path
        d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}
