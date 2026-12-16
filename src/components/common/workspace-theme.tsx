"use client";

import { useWorkspaceDark } from "@/hooks/use-workspace-dark";
import { cn } from "@/lib/utils";

/**
 * Keeps a workspace pane dark inside a light page, the way the problem
 * editor is. `.dark` re-declares the dark tokens, so everything inside
 * follows without per-component changes.
 */
export function WorkspaceTheme({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const dark = useWorkspaceDark();
  return (
    <div className={cn("text-foreground", dark && "dark", className)}>{children}</div>
  );
}
