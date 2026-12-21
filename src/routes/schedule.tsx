import { useEffect, useState } from "react";
import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { Badge, Button, EmptyNote, PageIntro } from "@/components/ui";
import { deleteExam, getWrittenPaper, listExams, publishExam } from "@/lib/uss/api";
import { downloadWrittenPaper } from "@/lib/uss/download";
import { formatDay, formatWhen } from "@/lib/uss/school";
import type { ExamSummary, Medium } from "@/lib/uss/types";

export const Route = createFileRoute("/schedule")({ component: ScheduleGate });

function ScheduleGate() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const exact = pathname === "/schedule" || pathname === "/schedule/";
  return exact ? <SchedulePage /> : <Outlet />;
}

function SchedulePage() {
  return (
    <Shell allow={["ADMIN"]}>
      {() => <Schedule />}
    </Shell>
  );
}

function Schedule() {
  const [rows, setRows] = useState<ExamSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  useEffect(() => {
    listExams()
      .then(setRows)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not load the schedule."));
  }, []);

  function publish(id: number) {
    setBusyId(id);
    setError(null);
    publishExam({ data: id })
      .then(() => setRows((list) => list?.map((row) => (row.id === id ? { ...row, status: "published" } : row)) ?? null))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not publish the paper."))
      .finally(() => setBusyId(null));
  }

  function remove(id: number) {
    if (!window.confirm("Remove this paper? Marks for it will be deleted.")) return;
    setBusyId(id);
    setError(null);
    deleteExam({ data: id })
      .then(() => setRows((list) => list?.filter((row) => row.id !== id) ?? null))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not remove the paper."))
      .finally(() => setBusyId(null));
  }

  function paper(id: number, medium: Medium) {
    setBusyId(id);
    setError(null);
    getWrittenPaper({ data: { examId: id, medium } })
      .then((sheet) => downloadWrittenPaper(sheet))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not make the question paper."))
      .finally(() => setBusyId(null));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageIntro
          kicker="Schedule"
          title="Daily papers"
          lede="Pick published questions, set the clock, and publish. Students see the paper only inside the window."
        />
        <Link to="/schedule/$examId" params={{ examId: "new" }} className="inline-flex min-h-11 items-center rounded-md bg-navy px-4 text-sm font-semibold text-on-navy">
          New paper
        </Link>
      </div>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {!rows ? <div className="h-32 animate-pulse rounded-lg bg-card" /> : null}
      {rows && rows.length === 0 ? <EmptyNote>No papers yet. Create today’s practice.</EmptyNote> : null}
      <ul className="space-y-2">
        {rows?.map((row) => (
          <li key={row.id} className="rounded-lg border border-line bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link to="/schedule/$examId" params={{ examId: String(row.id) }} className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-sky-2 uppercase">{formatDay(row.examDate)}</p>
                <p className="text-lg font-semibold text-navy">{row.title}</p>
                <p className="text-sm text-muted">
                  {row.questionCount} questions · {row.durationMinutes} min · {row.attemptCount} attempts
                  {row.startsAt ? ` · ${formatWhen(row.startsAt)}` : ""}
                  {row.endsAt ? ` to ${formatWhen(row.endsAt)}` : ""}
                  {row.answersAt
                    ? ` · Answer key ${new Date(row.answersAt).getTime() <= Date.now() ? "published" : formatWhen(row.answersAt)}`
                    : " · Answer key hidden"}
                </p>
              </Link>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={row.status === "published" ? "good" : row.status === "cancelled" ? "bad" : "neutral"}>{row.status}</Badge>
                <Link to="/schedule/$examId" params={{ examId: String(row.id) }} className="inline-flex min-h-11 items-center rounded-md border border-line px-3 text-sm font-semibold text-navy">
                  Edit
                </Link>
                {row.status !== "cancelled" ? (
                  <Link to="/preview/$examId" params={{ examId: String(row.id) }} className="inline-flex min-h-11 items-center rounded-md border border-line px-3 text-sm font-semibold text-navy">
                    Check
                  </Link>
                ) : null}
                {row.status === "published" ? (
                  <>
                    <Button variant="secondary" className="px-3" disabled={busyId === row.id} onClick={() => paper(row.id, "ml")}>
                      Malayalam PDF
                    </Button>
                    <Button variant="secondary" className="px-3" disabled={busyId === row.id} onClick={() => paper(row.id, "en")}>
                      English PDF
                    </Button>
                  </>
                ) : null}
                {row.status !== "published" ? (
                  <Button className="px-3" disabled={busyId === row.id} onClick={() => publish(row.id)}>
                    Publish
                  </Button>
                ) : null}
                <Button variant="danger" className="px-3" disabled={busyId === row.id} onClick={() => remove(row.id)}>
                  Remove
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
