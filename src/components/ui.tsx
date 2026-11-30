import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export function Button({
  variant = "primary",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
}) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold transition-transform duration-150 ease-out active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50",
        variant === "primary" && "bg-navy text-on-navy hover:bg-navy-2",
        variant === "secondary" && "border border-line bg-card text-ink hover:bg-sky",
        variant === "ghost" && "text-navy hover:bg-sky",
        variant === "danger" && "bg-bad text-on-navy hover:opacity-90",
        className,
      )}
      {...props}
    />
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-semibold text-ink">{label}</span>
      {children}
      {hint ? <span className="block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

const control =
  "min-h-11 w-full rounded-md border border-line bg-card px-3 text-base text-ink outline-none placeholder:text-muted focus:border-sky-2";

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(control, props.className)} />;
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cn(control, "min-h-28 py-2 leading-relaxed", props.className)} />;
}

export function SelectInput(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cn(control, props.className)} />;
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("rounded-lg border border-line bg-card p-4 sm:p-5", className)}>{children}</section>;
}

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "good" | "bad" | "warn" | "sky";
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        tone === "neutral" && "bg-sky text-navy",
        tone === "good" && "bg-sky text-good",
        tone === "bad" && "bg-sky text-bad",
        tone === "warn" && "bg-sky text-warn",
        tone === "sky" && "bg-navy text-on-navy",
      )}
    >
      {children}
    </span>
  );
}

export function PageIntro({
  kicker,
  title,
  lede,
}: {
  kicker?: string;
  title: string;
  lede?: string;
}) {
  return (
    <div className="mb-5 max-w-2xl">
      {kicker ? <p className="text-xs font-semibold tracking-[0.16em] text-sky-2 uppercase">{kicker}</p> : null}
      <h1 className="mt-1 text-2xl font-semibold tracking-tight text-navy sm:text-3xl">{title}</h1>
      {lede ? <p className="mt-2 text-sm text-muted sm:text-base">{lede}</p> : null}
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-line bg-sky px-3 py-2 text-sm text-bad">{children}</p>;
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-dashed border-line bg-card px-4 py-8 text-center text-sm text-muted">{children}</p>;
}

export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-card px-4 py-3">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-navy tabular-nums">{value}</p>
    </div>
  );
}
