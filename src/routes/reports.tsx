import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Shell } from "@/components/shell";
import { Button, Field, PageIntro, TextInput } from "@/components/ui";
import { getReports } from "@/lib/uss/api";
import { addDays, formatDay, todayIst } from "@/lib/uss/school";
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
  const [from, setFrom] = useState(addDays(todayIst(), -30));
  const [to, setTo] = useState(todayIst());
  const [report, setReport] = useState<ReportBundle | null>(null);
  const [error, setError] = useState<string | null>(null);

  function load(nextFrom = from, nextTo = to) {
    return getReports({ data: { from: nextFrom, to: nextTo } }).then(setReport);
  }

  useEffect(() => {
    load().catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not load reports."));
  }, []);

  function exportCsv() {
    if (!report) return;
    const lines = [
      "Section,Name,Date,Attempts or answered,Score",
      ...report.byDate.map((r) => `Date,${csv(r.title)},${r.examDate},${r.attempts},${r.average}`),
      ...report.bySubject.map((r) => `Subject,${csv(r.nameEn)},,${r.answered},${r.correct}`),
      ...report.students.map((r) => `Student,${csv(r.name)},${r.username},${r.exams},${r.average}`),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `uss-report-${from}-to-${to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const chart = (report?.bySubject ?? []).map((row) => ({
    name: row.nameEn,
    accuracy: row.answered ? Math.round((row.correct / row.answered) * 100) : 0,
  }));

  return (
    <div className="space-y-5">
      <PageIntro kicker="Reports" title="How the school is doing" lede="Filter by date, export a spreadsheet, or print this page as a PDF." />
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      <form
        className="flex flex-wrap items-end gap-3 no-print"
        onSubmit={(e) => {
          e.preventDefault();
          load().catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load."));
        }}
      >
        <Field label="From">
          <TextInput type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="To">
          <TextInput type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <Button type="submit">Update</Button>
        <Button variant="secondary" onClick={exportCsv}>
          Export Excel
        </Button>
        <Button variant="secondary" onClick={() => window.print()}>
          Print / PDF
        </Button>
      </form>
      {chart.length ? (
        <div className="h-64 rounded-lg border border-line bg-card p-3">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart}>
              <XAxis dataKey="name" tick={{ fontSize: 12 }} interval={0} angle={-20} height={50} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip />
              <Bar dataKey="accuracy" fill="var(--color-navy-2)" radius={4} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : null}
      <section>
        <h2 className="text-lg font-semibold text-navy">By date</h2>
        <ul className="mt-2 divide-y divide-line rounded-lg border border-line bg-card">
          {report?.byDate.map((row) => (
            <li key={`${row.examDate}-${row.title}`} className="flex justify-between gap-3 px-4 py-3 text-sm">
              <span>
                <span className="font-semibold text-navy">{row.title}</span>
                <span className="block text-muted">{formatDay(row.examDate)}</span>
              </span>
              <span className="tabular-nums">{row.attempts} papers · {row.average}%</span>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="text-lg font-semibold text-navy">Students</h2>
        <ul className="mt-2 divide-y divide-line rounded-lg border border-line bg-card">
          {report?.students.map((row) => (
            <li key={row.username} className="flex items-center justify-between px-4 py-3 text-sm">
              <span>
                <span className="font-semibold text-navy">{row.name}</span>
                <span className="ml-2 text-muted">{row.username}</span>
              </span>
              <span className="tabular-nums">{row.exams} · {row.average}%</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted">
          Open a student’s paper from their own result link after they submit. Individual answer keys respect the paper’s reveal setting.
        </p>
        <Link to="/student" className="no-print text-sm font-semibold text-navy underline">
          Student desk preview is not available on an administrator account.
        </Link>
      </section>
    </div>
  );
}

function csv(value: string) {
  return `"${value.replaceAll('"', '""')}"`;
}
