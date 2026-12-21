import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";
import { Badge, Button, EmptyNote, PageIntro, Stat } from "@/components/ui";
import { getResult, getStudentHome } from "@/lib/uss/api";
import { downloadAnswerPdf, downloadCertificate } from "@/lib/uss/download";
import { formatDay, formatWhen } from "@/lib/uss/school";
import type { StudentHome } from "@/lib/uss/types";

export const Route = createFileRoute("/student")({ component: StudentPage });

function StudentPage() {
  return (
    <Shell allow={["STUDENT"]}>
      {({ profile }) => <StudentDesk mediumLabel={profile.medium === "ml" ? "മലയാളം" : "English"} />}
    </Shell>
  );
}

function StudentDesk({ mediumLabel }: { mediumLabel: string }) {
  const [home, setHome] = useState<StudentHome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    getStudentHome()
      .then(setHome)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not load today."));
  }, []);

  useEffect(() => {
    if (!home) return;
    const waits = home.cards
      .filter((card) => card.attemptStatus === "submitted" && card.answersAt && !card.answersOpen)
      .map((card) => new Date(card.answersAt!).getTime() - Date.now() + 800)
      .filter((wait) => wait > 0);
    if (!waits.length) return;
    const id = window.setTimeout(() => {
      getStudentHome().then(setHome).catch(() => undefined);
    }, Math.min(...waits, 2_140_000_000));
    return () => window.clearTimeout(id);
  }, [home]);

  async function saveFile(attemptId: number, kind: "certificate" | "answers") {
    setBusy(`${kind}-${attemptId}`);
    setError(null);
    try {
      const result = await getResult({ data: { attemptId, withAnswers: kind === "answers" } });
      if (kind === "certificate") await downloadCertificate(result);
      else await downloadAnswerPdf(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not download that file.");
    } finally {
      setBusy(null);
    }
  }

  const open = home?.cards.filter((c) => c.phase === "open" && c.attemptStatus !== "submitted") ?? [];
  const finishedOpen = home?.cards.filter((c) => c.phase === "open" && c.attemptStatus === "submitted" && c.attemptId) ?? [];
  const done = home?.cards.filter((c) => c.attemptStatus === "submitted") ?? [];
  const upcoming = home?.cards.filter((c) => c.phase === "upcoming") ?? [];

  return (
    <div>
      <PageIntro
        kicker={`Medium · ${mediumLabel}`}
        title="Today’s desk"
        lede="Open the paper when it is live. You choose Malayalam or English before the questions start."
      />
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {!home ? <div className="h-40 animate-pulse rounded-lg bg-card" /> : null}
      {home ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat label="Papers" value={String(home.stats.exams)} />
            <Stat label="Average" value={`${home.stats.average}%`} />
            <Stat
              label="Accuracy"
              value={
                home.stats.answered
                  ? `${Math.round((home.stats.correct / home.stats.answered) * 100)}%`
                  : home.stats.exams
                    ? "Hidden"
                    : "—"
              }
            />
          </div>
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-navy">Open now</h2>
            {open.length === 0 && finishedOpen.length === 0 ? <EmptyNote>No paper is open right now. Check back at the scheduled time.</EmptyNote> : null}
            {open.map((card) => (
              <article key={card.id} className="rounded-lg border border-line bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-sky-2 uppercase">{formatDay(card.examDate)}</p>
                    <h3 className="text-xl font-semibold text-navy">{card.title}</h3>
                    <p className="mt-1 text-sm text-muted">
                      {card.durationMinutes} minutes
                      {card.endsAt ? ` · closes ${formatWhen(card.endsAt)}` : ""}
                    </p>
                  </div>
                  <Link
                    to="/exam/$examId"
                    params={{ examId: String(card.id) }}
                    className="inline-flex min-h-11 items-center rounded-md bg-navy px-4 text-sm font-semibold text-on-navy"
                  >
                    {card.attemptStatus === "in_progress" ? "Continue" : "Start"}
                  </Link>
                </div>
              </article>
            ))}
            {finishedOpen.map((card) => (
              <article key={card.id} className="rounded-lg border border-line bg-card p-4">
                <p className="text-xs font-semibold text-sky-2 uppercase">{formatDay(card.examDate)}</p>
                <h3 className="text-xl font-semibold text-navy">{card.title}</h3>
                <p className="mt-2 text-sm text-navy">
                  Total marks: {card.marks == null ? "—" : `${card.marks}/${card.maxMarks}`}
                </p>
                <p className="mt-1 text-sm text-muted">
                  Answer key status: {card.answersOpen ? "Published" : "Not published yet"}
                </p>
                <p className="font-ml text-sm text-muted">
                  {card.answersOpen ? "ഉത്തരം പ്രസിദ്ധീകരിച്ചു" : "ഉത്തരം ഇതുവരെ പ്രസിദ്ധീകരിച്ചിട്ടില്ല"}
                </p>
                <p className="mt-1 text-sm text-muted">
                  Answer key publishing date & time:{" "}
                  {card.answersAt ? formatWhen(card.answersAt) : "Not set"}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button disabled={busy !== null} onClick={() => void saveFile(card.attemptId!, "certificate")}>
                    {busy === `certificate-${card.attemptId}` ? "Preparing…" : "Certificate"}
                  </Button>
                  {card.answersOpen ? (
                    <Button variant="secondary" disabled={busy !== null} onClick={() => void saveFile(card.attemptId!, "answers")}>
                      {busy === `answers-${card.attemptId}` ? "Preparing…" : "Correct answers"}
                    </Button>
                  ) : null}
                </div>
              </article>
            ))}
          </section>
          {upcoming.length ? (
            <section className="space-y-2">
              <h2 className="text-lg font-semibold text-navy">Coming up</h2>
              {upcoming.map((card) => (
                <p key={card.id} className="rounded-md border border-line bg-card px-4 py-3 text-sm">
                  <span className="font-semibold text-navy">{card.title}</span>
                  <span className="text-muted"> · {formatDay(card.examDate)}{card.startsAt ? ` · ${formatWhen(card.startsAt)}` : ""}</span>
                </p>
              ))}
            </section>
          ) : null}
          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-navy">Your results</h2>
            {done.length === 0 ? <EmptyNote>Results appear here after you submit a paper.</EmptyNote> : null}
            {done.map((card) => (
              <Link
                key={card.id}
                to="/result/$attemptId"
                params={{ attemptId: String(card.attemptId) }}
                className="flex items-center justify-between gap-3 rounded-md border border-line bg-card px-4 py-3"
              >
                <span>
                  <span className="block font-semibold text-navy">{card.title}</span>
                  <span className="text-sm text-muted">
                    {formatDay(card.examDate)}
                    {card.marks == null ? "" : ` · ${card.marks}/${card.maxMarks}`}
                    {card.answersOpen
                      ? " · answer key published"
                      : card.answersAt
                        ? ` · answer key ${formatWhen(card.answersAt)}`
                        : " · answer key not published"}
                  </span>
                </span>
                <Badge tone="sky">{card.percentage == null ? "Done" : `${card.percentage}%`}</Badge>
              </Link>
            ))}
          </section>
        </div>
      ) : null}
    </div>
  );
}
