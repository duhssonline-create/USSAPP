import { useEffect, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Figure } from "@/components/figure";
import { Shell } from "@/components/shell";
import { Button, ErrorNote } from "@/components/ui";
import { openAttempt, saveAnswer, submitAttempt } from "@/lib/uss/api";
import { formatDay } from "@/lib/uss/school";
import type { AttemptPaper, Medium, OptionKey } from "@/lib/uss/types";

export const Route = createFileRoute("/exam/$examId")({ component: ExamPage });

function ExamPage() {
  const { examId } = Route.useParams();
  return (
    <Shell allow={["STUDENT"]}>
      {({ profile }) => <Paper examId={Number(examId)} medium={profile.medium} />}
    </Shell>
  );
}

function Paper({ examId, medium }: { examId: number; medium: Medium }) {
  const navigate = useNavigate();
  const [paper, setPaper] = useState<AttemptPaper | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string | null>>({});
  const [error, setError] = useState<string | null>(null);
  const [review, setReview] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const skew = useRef(0);
  const submitting = useRef(false);

  useEffect(() => {
    let cancel = false;
    openAttempt({ data: examId })
      .then((next) => {
        if (cancel) return;
        if (next.submitted) {
          void navigate({ to: "/result/$attemptId", params: { attemptId: String(next.attemptId) } });
          return;
        }
        setPaper(next);
        setAnswers(next.answers);
        skew.current = new Date(next.serverNow).getTime() - Date.now();
      })
      .catch((e: unknown) => {
        const message = e instanceof Error ? e.message : "Could not open the paper.";
        if (message.includes("already submitted") || message.includes("Time is up")) {
          setError(message);
          return;
        }
        setError(message);
      });
    return () => {
      cancel = true;
    };
  }, [examId, medium, navigate]);

  useEffect(() => {
    if (!paper) return;
    const tick = () => {
      const remain = new Date(paper.deadlineAt).getTime() - (Date.now() + skew.current);
      setLeft(Math.max(0, remain));
      if (remain <= 0) void finish(true);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [paper]);

  async function choose(questionId: string, option: OptionKey) {
    if (!paper) return;
    setAnswers((prev) => ({ ...prev, [questionId]: option }));
    try {
      const clock = await saveAnswer({ data: { attemptId: paper.attemptId, questionId, option } });
      skew.current = new Date(clock.serverNow).getTime() - Date.now();
      setPaper((prev) => (prev ? { ...prev, deadlineAt: clock.deadlineAt } : prev));
    } catch (e) {
      const message = e instanceof Error ? e.message : "Could not save that answer.";
      setError(message);
      if (message.includes("Time is up") || message.includes("submitted")) {
        void navigate({ to: "/result/$attemptId", params: { attemptId: String(paper.attemptId) } });
      }
    }
  }

  async function finish(auto = false) {
    if (!paper || submitting.current) return;
    submitting.current = true;
    try {
      await submitAttempt({ data: { attemptId: paper.attemptId, auto } });
      window.location.assign(`/result/${paper.attemptId}`);
    } catch (e) {
      submitting.current = false;
      setError(e instanceof Error ? e.message : "Could not submit.");
    }
  }

  if (error && !paper) {
    return (
      <div className="space-y-3">
        <ErrorNote>{error}</ErrorNote>
        <Button onClick={() => window.location.assign("/student")}>Back to today</Button>
      </div>
    );
  }
  if (!paper || left == null) return <div className="h-64 animate-pulse rounded-lg bg-card" />;

  const question = paper.questions[index];
  const unanswered = paper.questions.filter((q) => !answers[q.id]).length;
  const minutes = Math.floor(left / 60000);
  const seconds = Math.floor((left % 60000) / 1000);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-sky-2 uppercase">{formatDay(paper.examDate)}</p>
          <h1 className="text-2xl font-semibold text-navy">{paper.title}</h1>
        </div>
        <p className={`rounded-md bg-navy px-4 py-2 text-lg font-semibold text-on-navy tabular-nums ${left < 60_000 ? "bg-bad" : ""}`}>
          {minutes}:{String(seconds).padStart(2, "0")}
        </p>
      </div>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      {review ? (
        <section className="rounded-lg border border-line bg-card p-5">
          <h2 className="text-xl font-semibold text-navy">Check before you submit</h2>
          <p className="mt-1 text-sm text-muted">
            {unanswered ? `${unanswered} still unanswered.` : "Every question has an answer."} You can still go back and change them.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {paper.questions.map((q, i) => (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  setIndex(i);
                  setReview(false);
                }}
                className={
                  answers[q.id]
                    ? "min-h-11 min-w-11 rounded-md bg-navy px-3 text-sm font-semibold text-on-navy"
                    : "min-h-11 min-w-11 rounded-md border border-bad px-3 text-sm font-semibold text-bad"
                }
              >
                {i + 1}
              </button>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setReview(false)}>
              Keep working
            </Button>
            <Button onClick={() => void finish(false)}>Submit paper</Button>
          </div>
        </section>
      ) : (
        <article className="rounded-lg border border-line bg-card p-4 sm:p-6" dir={question.rtl ? "rtl" : "ltr"}>
          <p className="text-sm font-semibold text-muted">
            Question {question.number} of {paper.questions.length}
          </p>
          <h2 lang={question.rtl ? "ar" : medium} className={`mt-3 text-xl font-semibold text-ink ${question.rtl ? "text-right" : medium === "ml" ? "font-ml" : ""}`}>
            {question.prompt || "This question has no text yet."}
          </h2>
          {question.hasImage ? <Figure questionId={question.id} /> : null}
          <div className="mt-5 space-y-2">
            {question.options.map((option) => {
              const selected = answers[question.id] === option.key;
              return (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => void choose(question.id, option.key)}
                  className={
                    selected
                      ? `flex min-h-14 w-full items-start gap-3 rounded-md border border-navy bg-sky px-3 py-3 ${question.rtl ? "text-right" : "text-left"}`
                      : `flex min-h-14 w-full items-start gap-3 rounded-md border border-line bg-card px-3 py-3 hover:border-sky-2 ${question.rtl ? "text-right" : "text-left"}`
                  }
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-navy text-sm font-semibold text-on-navy">
                    {option.key}
                  </span>
                  <span lang={question.rtl ? "ar" : medium} className={`pt-1 text-base ${question.rtl ? "text-right" : medium === "ml" ? "font-ml" : ""}`}>
                    {option.text}
                  </span>
                </button>
              );
            })}
          </div>
        </article>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <Button variant="secondary" disabled={index === 0 || review} onClick={() => setIndex((n) => Math.max(0, n - 1))}>
            Previous
          </Button>
          <Button
            variant="secondary"
            disabled={index >= paper.questions.length - 1 || review}
            onClick={() => setIndex((n) => Math.min(paper.questions.length - 1, n + 1))}
          >
            Next
          </Button>
        </div>
        {!review ? (
          <Button onClick={() => setReview(true)}>Review and submit</Button>
        ) : null}
      </div>
      {!review ? (
        <div className="flex flex-wrap gap-2">
          {paper.questions.map((q, i) => (
            <button
              key={q.id}
              type="button"
              onClick={() => setIndex(i)}
              className={
                i === index
                  ? "min-h-11 min-w-11 rounded-md bg-sky-2 px-2 text-sm font-semibold text-on-navy"
                  : answers[q.id]
                    ? "min-h-11 min-w-11 rounded-md bg-navy px-2 text-sm font-semibold text-on-navy"
                    : "min-h-11 min-w-11 rounded-md border border-line bg-card px-2 text-sm font-semibold text-muted"
              }
            >
              {i + 1}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
