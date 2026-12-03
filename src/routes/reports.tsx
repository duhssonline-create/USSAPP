import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { Button, Field, TextInput } from "@/components/ui";
import { getReports } from "@/lib/uss/api";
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
  const [error, setError] = useState<string | null>(null);

  function load(next = day) {
    return getReports({ data: { from: next, to: next } }).then(setReport);
  }

  useEffect(() => {
    load().catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not load reports."));
  }, []);

  function exportCsv() {
    if (!report) return;
    const lines = [
      "No,Name,Class,Attended,Correct,Wrong,Not attended,Accuracy,Percentage",
      ...report.students.map(
        (row, index) =>
          `${index + 1},${csv(row.name)},${csv(row.className)},${row.attended},${row.correct},${row.wrong},${row.missed},${row.accuracy},${row.percentage}`,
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

  const rows = report?.students ?? [];

  return (
    <div className="report-sheet mx-auto max-w-4xl space-y-4">
      <header className="text-center">
        <p className="text-sm font-semibold tracking-[0.14em] text-navy uppercase">D.U.H.S.S THOOTHA</p>
        <h1 className="mt-1 text-2xl font-semibold text-navy">USS Daily Practice Test</h1>
        <p className="mt-1 text-sm text-muted">{formatDay(day)}</p>
      </header>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      <form
        className="flex flex-wrap items-end justify-center gap-3 no-print"
        onSubmit={(e) => {
          e.preventDefault();
          load().catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load."));
        }}
      >
        <Field label="Date">
          <TextInput type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        </Field>
        <Button type="submit">Show</Button>
        <Button variant="secondary" onClick={exportCsv}>
          Export
        </Button>
        <Button variant="secondary" onClick={() => window.print()}>
          Print
        </Button>
      </form>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-line text-left">
            <th className="w-8 py-2 pr-2 font-semibold text-muted">No.</th>
            <th className="py-2 pr-2 font-semibold text-navy">Name</th>
            <th className="py-2 pr-2 font-semibold text-navy">Class</th>
            <th className="py-2 text-right font-semibold text-navy">Attended</th>
            <th className="py-2 text-right font-semibold text-navy">Correct</th>
            <th className="py-2 text-right font-semibold text-navy">Wrong</th>
            <th className="py-2 text-right font-semibold text-navy">Not attended</th>
            <th className="py-2 text-right font-semibold text-navy">Accuracy</th>
            <th className="py-2 text-right font-semibold text-navy">Percentage</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.username} className="border-b border-line">
              <td className="py-1.5 pr-2 tabular-nums text-muted">{index + 1}</td>
              <td className="py-1.5 pr-2 font-semibold text-navy">{row.name}</td>
              <td className="py-1.5 pr-2">{row.className}</td>
              <td className="py-1.5 text-right tabular-nums">{row.attended}</td>
              <td className="py-1.5 text-right tabular-nums">{row.correct}</td>
              <td className="py-1.5 text-right tabular-nums">{row.wrong}</td>
              <td className="py-1.5 text-right tabular-nums">{row.missed}</td>
              <td className="py-1.5 text-right tabular-nums">{row.accuracy}%</td>
              <td className="py-1.5 text-right tabular-nums">{row.percentage}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      {report && rows.length === 0 ? <p className="text-center text-sm text-muted">No marks for this day.</p> : null}
      {report?.questionRemoved ? (
        <p className="border-t border-line pt-3 text-center text-sm text-navy">
          Question removed and mark not added.
          <span className="font-ml mt-1 block">ഒഴിവാക്കിയ ചോദ്യത്തിന്റെ മാർക്ക് കൂട്ടിയിട്ടില്ല.</span>
        </p>
      ) : null}
    </div>
  );
}

function csv(value: string) {
  return `"${value.replaceAll('"', '""')}"`;
}
