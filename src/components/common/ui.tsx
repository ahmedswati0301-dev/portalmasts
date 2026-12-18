import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";

export function PageTitle({ icon: Icon, children, actions }: { icon: LucideIcon; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="flex min-w-0 items-center gap-2.5 font-display text-2xl font-semibold uppercase text-navy">
        <Icon className="size-5 shrink-0 text-primary" />
        <span className="truncate">{children}</span>
      </h1>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** White card with the orange-bar heading used across the app. */
export function SectionCard({ title, actions, children, className }: { title?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-md border border-border bg-card shadow-card", className)}>
      {title && (
        <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <h2 className="border-l-4 border-primary pl-2.5 font-display text-base font-semibold uppercase leading-5 text-navy">
            {title}
          </h2>
          {actions}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Field({ label, htmlFor, hint, children, className }: { label: string; htmlFor: string; hint?: string | undefined; children: ReactNode; className?: string | undefined }) {
  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      <Label htmlFor={htmlFor} className="text-[13px] font-semibold text-muted-foreground">
        {label}
      </Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "good" | "bad" | "blue" | "orange" | "violet" | "green";
}) {
  const toneClasses = {
    blue: "border-sky-200 bg-gradient-to-br from-sky-50 to-white text-[#24558A]",
    orange: "border-orange-200 bg-gradient-to-br from-orange-50 to-white text-[#94360F]",
    violet: "border-violet-200 bg-gradient-to-br from-violet-50 to-white text-[#5141A5]",
    green: "border-emerald-200 bg-gradient-to-br from-emerald-50 to-white text-[#08775E]",
  } as const;

  return (
    <div
      className={cn(
        "rounded-md border border-border bg-card px-5 py-5 shadow-card",
        tone && tone in toneClasses && toneClasses[tone as keyof typeof toneClasses],
      )}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-3 font-display text-[26px] font-semibold leading-none text-navy",
          tone === "good" && "text-success",
          tone === "bad" && "text-destructive",
          tone === "blue" && "text-[#24558A]",
          tone === "orange" && "text-[#94360F]",
          tone === "violet" && "text-[#5141A5]",
          tone === "green" && "text-[#08775E]",
        )}
      >
        {value}
      </p>
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">{children}</p>;
}
