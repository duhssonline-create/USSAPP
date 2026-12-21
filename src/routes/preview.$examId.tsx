import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Figure } from "@/components/figure";
import { MathText } from "@/components/math-text";
import { Shell } from "@/components/shell";
import { Button, ErrorNote } from "@/components/ui";
import { previewExam } from "@/lib/uss/api";
import { formatDay } from "@/lib/uss/school";
import type { Medium, PreviewPaper } from "@/lib/uss/types";

export const Route = createFileRoute("/preview/$examId")({ component: PreviewPage });

function PreviewPage() {
  const { examId } = Route.useParams();
  return (
    <Shell allow={["ADMIN", "TEACHER"]}>
      {({ profile }) => (
        <Checker
          examId={Number(examId)}
          role={profile.role === "TEACHER" ? "TEACHER" : "ADMIN"}
          medium={profile.medium}
        />
      )}
    </Shell>
  );
}

function Checker({ examId, role, medium }: { examId: number; role: "ADMIN" | "TEACHER"; medium: Medium }) {
  const [paper, setPaper] = useState<PreviewPaper | null>(null);
  const [view, setView] = useState<Medium>(medium);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const back = role === "ADMIN" ? "/schedule" : "/teacher";

  useEffect(() => {
    setError(null);
    previewExam({ data: { examId, medium: view } })
      .then(setPaper)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not open this paper."));
  }, [examId, view]);

  if (error) {
    return (
      <div className="space-y-3">
        <ErrorNote>{error}</ErrorNote>
        <Link to={back} className="text-sm font-semibold text-navy underline">Back</Link>
      </div>
    );
  }
  if (!paper) return <div className="h-64 animate-pulse rounded-lg bg-card" />;

  const question = paper.questions[index];
  if (!question) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted">This paper has no questions yet.</p>
        <Link to={back} className="text-sm font-semibold text-navy underline">Back</Link>
      </div>
    );
  }
  const picked = answers[question.id];
  const reveal = Boolean(shown[question.id]);

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-semibold tracking-[0.14em] text-sky-2 uppercase">Check only · not saved</p>
        <h1 className="mt-1 text-2xl font-semibold text-navy">{paper.title}</h1>
        <p className="text-sm text-muted">{formatDay(paper.examDate)} · {paper.status}</p>
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => setView("en")}
            className={view === "en" ? "min-h-11 rounded-md bg-navy px-4 text-sm font-semibold text-on-navy" : "min-h-11 rounded-md border border-line bg-card px-4 text-sm font-semibold text-navy"}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setView("ml")}
            className={view === "ml" ? "font-ml min-h-11 rounded-md bg-navy px-4 text-sm font-semibold text-on-navy" : "font-ml min-h-11 rounded-md border border-line bg-card px-4 text-sm font-semibold text-navy"}
          >
            മലയാളം
          </button>
        </div>
      </div>
      <article className="rounded-lg border border-line bg-card p-4 sm:p-6">
        <p className="text-sm font-semibold text-muted" dir="ltr">
          Question {question.number} of {paper.questions.length}
        </p>
        <div dir={question.rtl ? "rtl" : "ltr"} className={`mt-3 text-lg leading-relaxed whitespace-pre-line text-ink ${question.rtl ? "font-ar text-start" : view === "ml" ? "font-ml" : ""}`}>
          <MathText text={question.prompt || "This question has no text yet."} />
        </div>
        {question.hasImage ? <Figure questionId={question.id} /> : null}
        <div className="mt-5 space-y-2">
          {question.options.map((option) => {
            const selected = picked === option.key;
            const correct = reveal && option.key === question.correctOption;
            const wrong = reveal && selected && option.key !== question.correctOption;
            return (
              <button
                key={option.key}
                type="button"
                onClick={() => setAnswers((prev) => ({ ...prev, [question.id]: option.key }))}
                className={`flex min-h-14 w-full items-start gap-3 rounded-md border px-3 py-3 ${
                  correct ? "border-good bg-sky" : wrong ? "border-bad bg-card" : selected ? "border-navy bg-sky" : "border-line bg-card"
                }`}
                dir={question.rtl ? "rtl" : "ltr"}
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-navy text-sm font-semibold text-on-navy">
                  {option.key}
                </span>
                <span className={`min-w-0 flex-1 pt-1 text-start text-base whitespace-pre-line ${question.rtl ? "font-ar" : view === "ml" ? "font-ml" : ""}`}><MathText text={option.text} /></span>
              </button>
            );
          })}
        </div>
      </article>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => setIndex((n) => Math.max(0, n - 1))} disabled={index === 0}>
          Previous
        </Button>
        <Button variant="secondary" onClick={() => setShown((prev) => ({ ...prev, [question.id]: true }))}>
          Show answer
        </Button>
        <Button onClick={() => setIndex((n) => Math.min(paper.questions.length - 1, n + 1))} disabled={index >= paper.questions.length - 1}>
          Next
        </Button>
        <Link to={back} className="inline-flex min-h-11 items-center px-3 text-sm font-semibold text-navy underline">
          Back
        </Link>
      </div>
    </div>
  );
}
