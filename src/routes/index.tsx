import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { UserButton } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { getDesk, getSchoolMeta } from "@/lib/uss/api";
import { deskPath, type Role } from "@/lib/uss/types";

export const Route = createFileRoute("/")({ component: Home });

const DOORS: { portal: "student" | "teacher" | "admin"; index: string; title: string; text: string }[] = [
  {
    portal: "student",
    index: "01",
    title: "Student",
    text: "Open today’s paper, answer in Malayalam or English, and see your marks.",
  },
  {
    portal: "teacher",
    index: "02",
    title: "Teacher",
    text: "Write bilingual questions for the subjects assigned to you, with diagrams.",
  },
  {
    portal: "admin",
    index: "03",
    title: "Administrator",
    text: "Enrol the school, schedule the daily paper, and read the reports.",
  },
];

function Home() {
  const { user, isPending } = useCurrentUserState();
  const [schoolName, setSchoolName] = useState("USS Daily Training — Class 7");
  const [role, setRole] = useState<Role | null>(null);

  useEffect(() => {
    getSchoolMeta()
      .then((meta) => setSchoolName(meta.schoolName))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    getDesk()
      .then((desk) => setRole(desk.profile?.role ?? null))
      .catch(() => setRole(null));
  }, [user?.id]);

  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="bg-navy text-on-navy">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
          <p className="text-sm font-semibold tracking-[0.18em] uppercase">USS · Class 7</p>
          {isPending ? <div className="h-8 w-24 animate-pulse rounded-full bg-navy-2" /> : user ? <UserButton /> : null}
        </div>
      </header>
      <main className="mx-auto grid max-w-5xl gap-8 px-4 py-8 lg:grid-cols-[1.1fr_0.9fr] lg:py-14">
        <div>
          <p className="text-xs font-semibold tracking-[0.18em] text-sky-2 uppercase">Upper Secondary Scholarship</p>
          <h1 className="mt-3 max-w-xl text-4xl font-semibold tracking-tight text-navy sm:text-5xl">
            Daily training for Class 7
          </h1>
          <p className="mt-4 max-w-xl text-lg text-muted">
            A quiet desk for ten questions a day. The same paper in Malayalam and English. Marks counted as soon as you submit.
          </p>
          <p className="font-ml mt-4 max-w-xl text-lg text-navy">ദിവസവും പരിശീലനം. മലയാളം മീഡിയവും ഇംഗ്ലീഷ് മീഡിയവും.</p>
          <p className="mt-6 text-sm text-muted">{schoolName}</p>
          {role ? (
            <Link
              to={deskPath(role)}
              className="mt-6 inline-flex min-h-11 items-center rounded-md bg-navy px-4 text-sm font-semibold text-on-navy"
            >
              Continue to your desk
            </Link>
          ) : null}
        </div>
        <div className="space-y-3">
          {DOORS.map((door) => (
            <Link
              key={door.portal}
              to="/login"
              search={{ portal: door.portal }}
              className="flex min-h-24 items-start gap-4 rounded-lg border border-line bg-card p-4 transition-colors hover:border-sky-2"
            >
              <span className="text-sm font-semibold text-sky-2 tabular-nums">{door.index}</span>
              <span>
                <span className="block text-lg font-semibold text-navy">{door.title}</span>
                <span className="mt-1 block text-sm text-muted">{door.text}</span>
              </span>
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}
