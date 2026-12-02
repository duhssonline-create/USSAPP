import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { EmptyNote, PageIntro } from "@/components/ui";
import { getTeacherBoard, listExams } from "@/lib/uss/api";
import { formatDay, kindLabel } from "@/lib/uss/school";
import type { ExamSummary, StudentPerf, SubjectPerf, SubjectRef } from "@/lib/uss/types";

export const Route = createFileRoute("/teacher")({ component: TeacherPage });

function TeacherPage() {
  return (
    <Shell allow={["TEACHER"]}>
      {({ profile }) => <TeacherDesk subjects={profile.subjects} />}
    </Shell>
  );
}

function TeacherDesk({ subjects }: { subjects: SubjectRef[] }) {
  const [board, setBoard] = useState<{ subjects: SubjectPerf[]; students: StudentPerf[] } | null>(null);
  const [papers, setPapers] = useState<ExamSummary[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getTeacherBoard()
      .then(setBoard)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not load performance."));
    listExams()
      .then(setPapers)
      .catch(() => setPapers([]));
  }, []);

  return (
    <div className="space-y-6">
      <PageIntro
        kicker="Teacher"
        title="Choose a subject"
        lede="Every teacher uses the same sign-in. Pick the subject, then write the question."
      />
      {subjects.length === 0 ? (
        <EmptyNote>No subject is assigned yet. Ask the administrator.</EmptyNote>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {subjects.map((subject) => (
            <li key={subject.id}>
              <Link
                to="/compose/$questionId"
                params={{ questionId: "new" }}
                search={{ subject: subject.id }}
                className="block rounded-lg border border-line bg-card p-4 hover:border-sky-2"
              >
                <p className="text-xs font-semibold text-sky-2 uppercase">{kindLabel(subject.kind)}</p>
                <p className="text-lg font-semibold text-navy">{subject.nameEn}</p>
                <p className="font-ml text-sm text-muted">{subject.nameMl}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-navy">Check a draft paper</h2>
        <p className="text-sm text-muted">The administrator’s draft is here so you can look for mistakes before it is published.</p>
        {papers.filter((paper) => paper.status === "draft").length === 0 ? (
          <EmptyNote>No draft paper yet.</EmptyNote>
        ) : null}
        <ul className="space-y-2">
          {papers
            .filter((paper) => paper.status === "draft")
            .map((paper) => (
              <li key={paper.id}>
                <Link
                  to="/preview/$examId"
                  params={{ examId: String(paper.id) }}
                  className="flex items-center justify-between rounded-lg border border-line bg-card px-4 py-3"
                >
                  <span>
                    <span className="block text-xs font-semibold text-sky-2 uppercase">{formatDay(paper.examDate)} · Draft</span>
                    <span className="font-semibold text-navy">{paper.title}</span>
                  </span>
                  <span className="text-sm font-semibold text-navy">Check</span>
                </Link>
              </li>
            ))}
        </ul>
      </section>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-navy">Check a published paper</h2>
        {papers.filter((paper) => paper.status === "published").length === 0 ? <EmptyNote>Published papers appear here so you can check them.</EmptyNote> : null}
        <ul className="space-y-2">
          {papers
            .filter((paper) => paper.status === "published")
            .map((paper) => (
            <li key={paper.id}>
              <Link
                to="/preview/$examId"
                params={{ examId: String(paper.id) }}
                className="flex items-center justify-between rounded-lg border border-line bg-card px-4 py-3"
              >
                <span>
                  <span className="block text-xs font-semibold text-sky-2 uppercase">{formatDay(paper.examDate)}</span>
                  <span className="font-semibold text-navy">{paper.title}</span>
                </span>
                <span className="text-sm font-semibold text-navy">Check</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="text-lg font-semibold text-navy">Student performance</h2>
        {!board ? <div className="mt-3 h-24 animate-pulse rounded-lg bg-card" /> : null}
        {board && board.subjects.length === 0 ? (
          <div className="mt-3">
            <EmptyNote>Performance appears after students submit papers in your subjects.</EmptyNote>
          </div>
        ) : null}
        {board && board.subjects.length > 0 ? (
          <div className="mt-3 grid gap-4 lg:grid-cols-2">
            <ul className="divide-y divide-line rounded-lg border border-line bg-card">
              {board.subjects.map((row) => (
                <li key={row.nameEn} className="flex justify-between px-4 py-3 text-sm">
                  <span className="font-semibold text-navy">{row.nameEn}</span>
                  <span className="tabular-nums">{row.answered ? Math.round((row.correct / row.answered) * 100) : 0}%</span>
                </li>
              ))}
            </ul>
            <ul className="max-h-80 divide-y divide-line overflow-auto rounded-lg border border-line bg-card">
              {board.students.map((row) => (
                <li key={`${row.name}-${row.subject}`} className="flex justify-between gap-3 px-4 py-3 text-sm">
                  <span>
                    <span className="font-semibold text-navy">{row.name}</span>
                    <span className="block text-muted">{row.subject}</span>
                  </span>
                  <span className="tabular-nums">
                    {row.correct}/{row.answered}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    </div>
  );
}
