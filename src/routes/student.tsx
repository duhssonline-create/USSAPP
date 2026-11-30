import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Shell } from "@/components/shell";
import { Badge, EmptyNote, PageIntro, Stat } from "@/components/ui";
import { getStudentHome } from "@/lib/uss/api";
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

  useEffect(() => {
    getStudentHome()
      .then(setHome)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not load today."));
  }, []);

  const open = home?.cards.filter((c) => c.phase === "open" && c.attemptStatus !== "submitted") ?? [];
  const done = home?.cards.filter((c) => c.attemptStatus === "submitted") ?? [];
  const upcoming = home?.cards.filter((c) => c.phase === "upcoming") ?? [];

  return (
    <div>
      <PageIntro
        kicker={`Medium · ${mediumLabel}`}
        title="Today’s desk"
        lede="Open the paper when it is live. Your answers are saved as you go. Switch medium in the header if you want the other language."
      />
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {!home ? <div className="h-40 animate-pulse rounded-lg bg-card" /> : null}
      {home ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat label="Papers" value={String(home.stats.exams)} />
            <Stat label="Average" value={`${home.stats.average}%`} />
            <Stat label="Accuracy" value={home.stats.answered ? `${Math.round((home.stats.correct / home.stats.answered) * 100)}%` : "—"} />
          </div>
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-navy">Open now</h2>
            {open.length === 0 ? <EmptyNote>No paper is open right now. Check back at the scheduled time.</EmptyNote> : null}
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
                  <span className="text-sm text-muted">{formatDay(card.examDate)}</span>
                </span>
                <Badge tone="sky">{card.percentage == null ? "Done" : `${card.percentage}%`}</Badge>
              </Link>
            ))}
          </section>
          {home.leaderboard ? (
            <section>
              <h2 className="text-lg font-semibold text-navy">
                Leaderboard {home.myRank ? <span className="text-base font-medium text-muted">· your rank {home.myRank}</span> : null}
              </h2>
              <ol className="mt-2 divide-y divide-line rounded-lg border border-line bg-card">
                {home.leaderboard.map((row) => (
                  <li key={row.rank} className="flex items-center justify-between px-4 py-3 text-sm">
                    <span>
                      <span className="mr-3 font-semibold text-sky-2 tabular-nums">{row.rank}</span>
                      {row.name}
                    </span>
                    <span className="font-semibold text-navy tabular-nums">{row.percentage}%</span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
