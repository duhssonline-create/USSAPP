import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Figure } from "@/components/figure";
import { MathText } from "@/components/math-text";
import { Shell } from "@/components/shell";
import { Badge, Stat } from "@/components/ui";
import { getResult } from "@/lib/uss/api";
import { formatDay, formatWhen } from "@/lib/uss/school";
import type { AttemptResult, Role } from "@/lib/uss/types";

export const Route = createFileRoute("/result/$attemptId")({ component: ResultPage });

function ResultPage() {
  const { attemptId } = Route.useParams();
  return (
    <Shell allow={["STUDENT", "ADMIN"]}>
      {({ profile }) => <ResultBody attemptId={Number(attemptId)} role={profile.role} />}
    </Shell>
  );
}

function ResultBody({ attemptId, role }: { attemptId: number; role: Role }) {
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getResult({ data: { attemptId } })
      .then(setResult)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not load the result."));
  }, [attemptId]);

  if (error) return <p className="text-sm text-bad">{error}</p>;
  if (!result) return <div className="h-64 animate-pulse rounded-lg bg-card" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-sky-2 uppercase">{formatDay(result.examDate)}</p>
          <h1 className="text-3xl font-semibold text-navy">{result.title}</h1>
          <p className="mt-1 text-sm text-muted">
            {result.studentName}
            {result.submittedAt ? ` · submitted ${formatWhen(result.submittedAt)}` : ""}
            {result.autoSubmitted ? " · submitted when time ran out" : ""}
          </p>
        </div>
        <Link to={role === "ADMIN" ? "/reports" : "/student"} className="text-sm font-semibold text-navy underline no-print">
          Back
        </Link>
      </div>
      <div className={`grid grid-cols-2 gap-3 ${role === "STUDENT" ? "sm:grid-cols-3" : "sm:grid-cols-4"}`}>
        <Stat label="Marks" value={`${result.marks}/${result.maxMarks}`} />
        <Stat label="Percentage" value={`${result.percentage}%`} />
        <Stat label="Correct" value={String(result.correct)} />
        {role === "STUDENT" ? null : (
          <Stat label="Rank" value={result.rank ? `${result.rank}/${result.cohort}` : "—"} />
        )}
      </div>
      <div className="grid grid-cols-3 gap-3 text-center text-sm">
        <p className="rounded-md bg-card px-2 py-3 text-bad">Incorrect {result.incorrect}</p>
        <p className="rounded-md bg-card px-2 py-3 text-warn">Unanswered {result.unanswered}</p>
        <p className="rounded-md bg-card px-2 py-3 text-navy">Total {result.total}</p>
      </div>
      <section>
        <h2 className="text-lg font-semibold text-navy">Subject-wise</h2>
        <ul className="mt-2 divide-y divide-line rounded-lg border border-line bg-card">
          {result.bySubject.map((row) => (
            <li key={row.nameEn} className="flex items-center justify-between px-4 py-3 text-sm">
              <span>
                <span className="font-semibold text-navy">{row.nameEn}</span>
                <span className="font-ml ml-2 text-muted">{row.nameMl}</span>
              </span>
              <span className="tabular-nums">
                {row.correct}/{row.total}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-navy">Paper</h2>
        {!result.reveal ? (
          <p className="text-sm text-muted">Correct answers stay hidden until the administrator allows them.</p>
        ) : null}
        {result.questions.map((q) => (
          <article key={q.id} className="rounded-lg border border-line bg-card p-4">
            <div className="flex items-center justify-between gap-2" dir="ltr">
              <p className="text-sm font-semibold text-muted">Question {q.number}</p>
              {q.counted === false ? (
                <Badge>Not counted</Badge>
              ) : result.reveal ? (
                <Badge tone={q.isCorrect ? "good" : q.selected ? "bad" : "warn"}>
                  {q.isCorrect ? "Correct" : q.selected ? "Incorrect" : "Unanswered"}
                </Badge>
              ) : (
                <Badge>{q.selected ? `Your answer ${q.selected}` : "Unanswered"}</Badge>
              )}
            </div>
            <p dir={q.rtl ? "rtl" : "ltr"} className={`mt-2 text-lg leading-relaxed whitespace-pre-line text-ink ${q.rtl ? "font-ar text-start" : "font-ml"}`}><MathText text={q.prompt} /></p>
            {q.hasImage ? <Figure questionId={q.id} /> : null}
            <ul className="mt-3 space-y-1 text-sm">
              {q.options.map((option) => {
                const yours = q.selected === option.key;
                const key = result.reveal && q.correctOption === option.key;
                return (
                  <li
                    key={option.key}
                    className={
                      key
                        ? "rounded-md bg-sky px-3 py-2 text-good"
                        : yours
                          ? "rounded-md bg-sky px-3 py-2 text-navy"
                          : "px-3 py-2 text-ink"
                    }
                    dir={q.rtl ? "rtl" : "ltr"}
                  >
                    <span className="font-semibold">{option.key}. </span>
                    <span className={`whitespace-pre-line ${q.rtl ? "font-ar" : ""}`}><MathText text={option.text} /></span>
                    {yours ? " · your answer" : ""}
                    {key ? " · correct" : ""}
                  </li>
                );
              })}
            </ul>
            {q.explanation ? <p className="font-ml mt-3 text-sm leading-relaxed whitespace-pre-line text-muted"><MathText text={q.explanation} /></p> : null}
          </article>
        ))}
      </section>
    </div>
  );
}
