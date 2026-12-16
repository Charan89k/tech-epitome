"use client";

import { useTheme } from "next-themes";

import { useHydrated } from "@/hooks/use-hydrated";

/**
 * Whether a coding or design workspace pane should be dark.
 *
 * Workspaces are dark unless the person chose the light theme themselves. A
 * light operating-system setting is not that choice. The server cannot know
 * either, so the first render is dark and stays dark until hydration says
 * otherwise.
 */
export function useWorkspaceDark(): boolean {
  const { theme } = useTheme();
  const hydrated = useHydrated();
  return !(hydrated && theme === "light");
}
