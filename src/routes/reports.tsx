import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { Button, Field, TextInput } from "@/components/ui";
import { getReports, omitReportStudent, resetStudentExam, restoreReportStudent } from "@/lib/uss/api";
import { formatDay, todayIst, addDays } from "@/lib/uss/school";
import type { ReportBundle } from "@/lib/uss/types";

export const Route = createFileRoute("/reports")({ component: ReportsPage });

function ReportsPage() {
  return (
    <Shell allow={["ADMIN"]}>
      {() => <Reports />}
    </Shell>
  );
}

function Reports() {
  const [day, setDay] = useState(todayIst());
  const [from, setFrom] = useState(() => addDays(todayIst(), -6));
  const [to, setTo] = useState(todayIst());
  const [span, setSpan] = useState(false);
  const [report, setReport] = useState<ReportBundle | null>(null);
  const [caption, setCaption] = useState(() => formatDay(todayIst()));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const request = useRef(0);
  const shown = useRef({ from: todayIst(), to: todayIst(), span: false });

  function load(next?: { from: string; to: string; span?: boolean }) {
    const range = next?.span ?? span;
    const start = next?.from ?? (range ? from : day);
    const end = next?.to ?? (range ? to : day);
    if (start > end) {
      setError("The first date must be on or before the last date.");
      return;
    }
    const id = request.current + 1;
    request.current = id;
    setError(null);
    setBusy(true);
    return getReports({ data: { from: start, to: end } })
      .then((bundle) => {
        if (request.current !== id) return;
        shown.current = { from: start, to: end, span: range };
        setCaption(start === end ? formatDay(start) : `${formatDay(start)} – ${formatDay(end)}`);
        setReport(bundle);
      })
      .catch((e: unknown) => {
        if (request.current !== id) return;
        setError(e instanceof Error ? e.message : "Could not load reports.");
      })
      .finally(() => {
        if (request.current === id) setBusy(false);
      });
  }

  useEffect(() => {
    void load();
  }, []);

  function exportCsv() {
    if (!report) return;
    const range = shown.current.span;
    const lines = [
      range
        ? "No,Name,Class,Papers,Attended,Correct,Wrong,Not attended,Total marks,Percentage"
        : "No,Name,Class,Attended,Correct,Wrong,Not attended,Total marks,Percentage",
      ...rows.map((row, index) =>
        range
          ? `${index + 1},${csv(row.name)},${csv(row.className)},${row.papers}/${report.papersHeld},${row.attended},${row.correct},${row.wrong},${row.missed},${row.marks},${row.percentage}`
          : `${index + 1},${csv(row.name)},${csv(row.className)},${row.attended},${row.correct},${row.wrong},${row.missed},${row.marks},${row.percentage}`,
      ),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = shown.current.span
      ? `uss-consistency-${shown.current.from}-to-${shown.current.to}.csv`
      : `uss-marks-${shown.current.from}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function resetStudent(name: string, username: string) {
    if (!window.confirm(`Reset this paper for ${name}? Their marks will be removed and they can sit again.`)) return;
    setError(null);
    resetStudentExam({ data: { username, day } })
      .then(() => load())
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not reset that student."));
  }

  function leaveOut(username: string) {
    setError(null);
    omitReportStudent({ data: username })
      .then(() => load())
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not leave that student out."));
  }

  function putBack(username: string) {
    setError(null);
    restoreReportStudent({ data: username })
      .then(() => load())
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not put that student back."));
  }

  const held = report?.papersHeld ?? 0;
  const present = report?.students ?? [];
  const absent = (report?.absent ?? []).filter((student) => !present.some((row) => row.username === student.username));
  const rows = span
    ? [
        ...present,
        ...absent
          .filter((student) => !present.some((row) => row.username === student.username))
          .map((student) => ({
            name: student.name,
            username: student.username,
            className: student.className,
            papers: 0,
            attended: 0,
            correct: 0,
            wrong: 0,
            missed: report?.rangeQuestions ?? 0,
            marks: 0,
            percentage: 0,
          })),
      ].sort((a, b) => b.papers - a.papers || b.percentage - a.percentage || a.name.localeCompare(b.name))
    : present;

  return (
    <div className="report-sheet mx-auto max-w-4xl bg-card px-4 py-5 text-ink sm:px-6">
      <header>
        <h1 className="text-2xl font-bold text-sky-2">USS Daily Training — Class 7</h1>
        <p className="text-sm text-muted">{span ? "Consistency report" : "Assessment Performance Report"}</p>
        <p className="mt-1 text-sm font-semibold text-navy">{caption}</p>
        <div className="no-print mt-3 flex gap-2">
          <button
            type="button"
            className={`rounded-md px-3 py-1.5 text-sm font-semibold ${span ? "text-navy" : "bg-navy text-on-navy"}`}
            onClick={() => {
              if (span) return;
              setSpan(false);
              void load({ from: day, to: day, span: false });
            }}
          >
            One day
          </button>
          <button
            type="button"
            className={`rounded-md px-3 py-1.5 text-sm font-semibold ${span ? "bg-navy text-on-navy" : "text-navy"}`}
            onClick={() => {
              if (!span) {
                setSpan(true);
                void load({ from, to, span: true });
              }
            }}
          >
            Date to date
          </button>
        </div>
      </header>
      {error ? <p className="mt-3 text-sm text-bad">{error}</p> : null}
      <form
        className="mt-4 flex flex-wrap items-end gap-3 no-print"
        onSubmit={(e) => {
          e.preventDefault();
          void load();
        }}
      >
        {span ? (
          <>
            <Field label="From">
              <TextInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </Field>
            <Field label="To">
              <TextInput type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </Field>
          </>
        ) : (
          <Field label="Date">
            <TextInput type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          </Field>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? "Loading…" : "Show"}
        </Button>
        <Button variant="secondary" onClick={exportCsv}>
          Export
        </Button>
        <Button variant="secondary" onClick={() => window.print()}>
          Print
        </Button>
      </form>
      <table className="mt-4 w-full border-collapse text-[13px]">
        <thead>
          <tr className="bg-navy text-left text-on-navy">
            <th className="w-10 px-2 py-2 font-semibold">No.</th>
            <th className="px-2 py-2 font-semibold">Name</th>
            <th className="px-2 py-2 font-semibold">Class</th>
            {span ? <th className="px-2 py-2 text-center font-semibold">Papers</th> : null}
            <th className="px-2 py-2 text-center font-semibold">Attended</th>
            <th className="px-2 py-2 text-center font-semibold">Correct</th>
            <th className="px-2 py-2 text-center font-semibold">Wrong</th>
            <th className="px-2 py-2 text-center font-semibold leading-tight">Not<br />attended</th>
            <th className="px-2 py-2 text-center font-semibold leading-tight">Total<br />marks</th>
            <th className="px-2 py-2 text-right font-semibold">Percentage</th>
            <th className="no-print px-2 py-2 font-semibold" />
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.username} className="border-b border-line">
              <td className="px-2 py-1.5 tabular-nums text-muted">{index + 1}</td>
              <td className="px-2 py-1.5 text-ink">{row.name}</td>
              <td className="px-2 py-1.5">{row.className}</td>
              {span ? (
                <td className="px-2 py-1.5 text-center tabular-nums">
                  {row.papers}/{held}
                </td>
              ) : null}
              <td className="px-2 py-1.5 text-center tabular-nums">{row.attended}</td>
              <td className="px-2 py-1.5 text-center tabular-nums">{row.correct}</td>
              <td className="px-2 py-1.5 text-center tabular-nums">{row.wrong}</td>
              <td className="px-2 py-1.5 text-center tabular-nums">{row.missed}</td>
              <td className="px-2 py-1.5 text-center tabular-nums">{row.marks}</td>
              <td className="px-2 py-1.5 text-right tabular-nums">{row.percentage}%</td>
              <td className="no-print px-2 py-1.5 text-right">
                {!span && row.papers > 0 ? (
                  <button
                    type="button"
                    className="text-sm font-semibold text-navy underline"
                    onClick={() => resetStudent(row.name, row.username)}
                  >
                    Reset
                  </button>
                ) : null}
                <button
                  type="button"
                  className="ml-3 text-sm font-semibold text-bad underline"
                  onClick={() => leaveOut(row.username)}
                >
                  Leave out
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {report && rows.length === 0 ? (
        <p className="mt-4 text-sm text-muted">{span ? "No marks in these dates." : "No marks for this day."}</p>
      ) : null}
      {report?.questionRemoved ? (
        <p className="mt-3 text-sm text-muted">A removed question is not counted in these marks.</p>
      ) : null}
      {!span && absent.length ? (
        <p className="mt-4 text-sm leading-relaxed text-ink">
          <span className="font-semibold text-navy">Not attended: </span>
          {absent.map((student, index) => (
            <span key={student.username}>
              {index ? ", " : ""}
              {student.name} ({student.className || "—"})
              <button
                type="button"
                className="no-print ml-1 text-bad"
                onClick={() => leaveOut(student.username)}
              >
                ×
              </button>
            </span>
          ))}
        </p>
      ) : null}
      {report?.omitted?.length ? (
        <p className="no-print mt-3 text-sm leading-relaxed text-muted">
          <span className="font-semibold text-navy">Left out: </span>
          {report.omitted.map((student, index) => (
            <span key={student.username}>
              {index ? ", " : ""}
              {student.name}
              {student.className ? ` (${student.className})` : ""}
              <button type="button" className="ml-1 text-navy underline" onClick={() => putBack(student.username)}>
                put back
              </button>
            </span>
          ))}
        </p>
      ) : null}
      <footer className="mt-8 hidden justify-between text-xs text-muted print:flex">
        <span>USS Daily Training — Class 7</span>
        <span>Page 1 of 1</span>
      </footer>
    </div>
  );
}

function csv(value: string) {
  return `"${value.replaceAll('"', '""')}"`;
}
