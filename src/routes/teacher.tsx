import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { EmptyNote, PageIntro } from "@/components/ui";
import { getTeacherBoard } from "@/lib/uss/api";
import { kindLabel } from "@/lib/uss/school";
import type { StudentPerf, SubjectPerf, SubjectRef } from "@/lib/uss/types";

export const Route = createFileRoute("/teacher")({ component: TeacherPage });

function TeacherPage() {
  return (
    <Shell allow={["TEACHER"]}>
      {({ profile }) => <TeacherDesk subjects={profile.subjects} mayPublish={profile.mayPublish} />}
    </Shell>
  );
}

function TeacherDesk({ subjects, mayPublish }: { subjects: SubjectRef[]; mayPublish: boolean }) {
  const [board, setBoard] = useState<{ subjects: SubjectPerf[]; students: StudentPerf[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getTeacherBoard()
      .then(setBoard)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not load performance."));
  }, []);

  return (
    <div className="space-y-6">
      <PageIntro
        kicker="Teacher"
        title="Your subjects"
        lede={
          mayPublish
            ? "Questions you publish can be placed on the daily paper by the administrator."
            : "New questions go to the administrator for approval before students see them."
        }
      />
      {subjects.length === 0 ? (
        <EmptyNote>No subject is assigned yet. Ask the administrator.</EmptyNote>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {subjects.map((subject) => (
            <li key={subject.id} className="rounded-lg border border-line bg-card p-4">
              <p className="text-xs font-semibold text-sky-2 uppercase">{kindLabel(subject.kind)}</p>
              <p className="text-lg font-semibold text-navy">{subject.nameEn}</p>
              <p className="font-ml text-sm text-muted">{subject.nameMl}</p>
            </li>
          ))}
        </ul>
      )}
      <Link
        to="/compose/$questionId"
        params={{ questionId: "new" }}
        className="inline-flex min-h-11 items-center rounded-md bg-navy px-4 text-sm font-semibold text-on-navy"
      >
        Write a question
      </Link>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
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
