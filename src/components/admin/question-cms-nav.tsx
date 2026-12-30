"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Download } from "lucide-react";

import { cn, route } from "@/lib/utils";

const LINKS = [
  { href: "/admin/questions", label: "Overview & Questions", exact: true },
  { href: "/admin/questions/new", label: "Create Question", exact: true },
  { href: "/admin/questions/collections", label: "Collections", exact: false },
  { href: "/admin/questions/taxonomy", label: "Topics & Categories", exact: false },
  { href: "/admin/questions/imports", label: "Bulk Imports", exact: false },
] as const;

export function QuestionCmsNav() {
  const pathname = usePathname();
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
      <nav aria-label="Question CMS" className="flex flex-wrap gap-1.5">
        {LINKS.map((link) => {
          const active = link.exact
            ? pathname === link.href
            : pathname.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={route(link.href)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                active
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
      <a
        href="/api/cms/export"
        className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Download className="size-3.5" aria-hidden="true" />
        Export JSON
      </a>
    </div>
  );
}
