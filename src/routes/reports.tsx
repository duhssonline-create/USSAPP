import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { Button, Field, TextInput } from "@/components/ui";
import { getReports, resetStudentExam } from "@/lib/uss/api";
import { formatDay, todayIst } from "@/lib/uss/school";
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
  const [report, setReport] = useState<ReportBundle | null>(null);
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const request = useRef(0);

  function load(next = day) {
    const id = request.current + 1;
    request.current = id;
    setLeftOut([]);
    setError(null);
    setBusy(true);
    return getReports({ data: { from: next, to: next } })
      .then((bundle) => {
        if (request.current !== id) return;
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
    const lines = [
      "No,Name,Class,Attended,Correct,Wrong,Not attended,Total marks,Percentage",
      ...rows.map(
        (row, index) =>
          `${index + 1},${csv(row.name)},${csv(row.className)},${row.attended},${row.correct},${row.wrong},${row.missed},${row.marks},${row.percentage}`,
      ),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `uss-marks-${day}.csv`;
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

  const rows = (report?.students ?? []).filter((row) => !leftOut.includes(row.username));
  const absent = (report?.absent ?? []).filter((row) => !leftOut.includes(`absent:${row.username}`));

  return (
    <div className="report-sheet mx-auto max-w-4xl bg-card px-4 py-5 text-ink sm:px-6">
      <header>
        <h1 className="text-2xl font-bold text-sky-2">USS Daily Training — Class 7</h1>
        <p className="text-sm text-muted">Assessment Performance Report</p>
        <p className="no-print mt-1 text-xs text-muted">{formatDay(day)}</p>
      </header>
      {error ? <p className="mt-3 text-sm text-bad">{error}</p> : null}
      <form
        className="mt-4 flex flex-wrap items-end gap-3 no-print"
        onSubmit={(e) => {
          e.preventDefault();
          void load();
        }}
      >
        <Field label="Date">
          <TextInput type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        </Field>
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
              <td className="px-2 py-1.5 text-center tabular-nums">{row.attended}</td>
              <td className="px-2 py-1.5 text-center tabular-nums">{row.correct}</td>
              <td className="px-2 py-1.5 text-center tabular-nums">{row.wrong}</td>
              <td className="px-2 py-1.5 text-center tabular-nums">{row.missed}</td>
              <td className="px-2 py-1.5 text-center tabular-nums">{row.marks}</td>
              <td className="px-2 py-1.5 text-right tabular-nums">{row.percentage}%</td>
              <td className="no-print px-2 py-1.5 text-right">
                <button
                  type="button"
                  className="text-sm font-semibold text-navy underline"
                  onClick={() => resetStudent(row.name, row.username)}
                >
                  Reset
                </button>
                <button
                  type="button"
                  className="ml-3 text-sm font-semibold text-bad underline"
                  onClick={() => setLeftOut((list) => [...list, row.username])}
                >
                  Leave out
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {report && rows.length === 0 ? <p className="mt-4 text-sm text-muted">No marks for this day.</p> : null}
      {report?.questionRemoved ? (
        <p className="mt-4 border-l-4 border-sky-2 pl-3 text-sm text-ink">
          Question removed and mark not added.
          <span className="font-ml mt-1 block text-muted">ഒഴിവാക്കിയ ചോദ്യത്തിന്റെ മാർക്ക് കൂട്ടിയിട്ടില്ല.</span>
        </p>
      ) : null}
      {absent.length ? (
        <p className="mt-4 text-sm leading-relaxed text-ink">
          <span className="font-semibold text-navy">Not attended: </span>
          {absent.map((student, index) => (
            <span key={student.username}>
              {index ? ", " : ""}
              {student.name} ({student.className || "—"})
              <button
                type="button"
                className="no-print ml-1 text-bad"
                onClick={() => setLeftOut((list) => [...list, `absent:${student.username}`])}
              >
                ×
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
