import { cn } from "@/lib/utils";

/**
 * The method, in one line beside/under the auth card.
 *
 * Shows the product's actual thesis — pattern recognition — instead of stock
 * marketing copy, so the first thing a new user reads is what the platform
 * will teach them to do. Kept deliberately small: the form is the page.
 */
const STEPS = ["See", "Recognise", "Attempt", "Recall"] as const;

export function AuthAside({
  className,
  align = "center",
}: {
  className?: string;
  align?: "center" | "start";
}) {
  return (
    <aside
      aria-label="The method"
      className={cn(
        "mt-8 w-full max-w-md",
        align === "center" ? "text-center" : "text-left",
        className
      )}
    >
      <p className="text-sm font-medium text-balance text-foreground/90">
        Stop memorising problems. Start recognising patterns.
      </p>
      <ol
        className={cn(
          "mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground",
          align === "center" ? "justify-center" : "justify-start"
        )}
      >
        {STEPS.map((step, index) => (
          <li key={step} className="flex items-center gap-2">
            {index > 0 && (
              <span className="text-muted-foreground/40" aria-hidden="true">
                →
              </span>
            )}
            <span>
              <span className="mr-1 font-mono text-brand-400 tabular-nums">
                {String(index + 1).padStart(2, "0")}
              </span>
              {step}
            </span>
          </li>
        ))}
      </ol>
    </aside>
  );
}
