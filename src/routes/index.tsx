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

const QUOTES: { en: string; ml: string }[] = [
  {
    en: "One paper a day is enough. Ten honest answers beat a night of worry.",
    ml: "ദിവസം ഒരു പേപ്പർ മതി. പത്ത് ആത്മാർത്ഥമായ ഉത്തരങ്ങൾ, ഒരു രാത്രിയിലെ ആകുലതയെക്കാൾ വലുതാണ്.",
  },
  {
    en: "You do not have to come first today. Trying today’s ten is enough.",
    ml: "ഇന്ന് ഒന്നാമനാകണമെന്നില്ല. ഇന്നത്തെ പത്ത് ചോദ്യങ്ങൾ ശ്രമിച്ചാൽ മതി.",
  },
  {
    en: "A wrong answer is not a failure. It is a hint for tomorrow’s paper.",
    ml: "തെറ്റായ ഉത്തരം ഒരു പരാജയമല്ല. നാളത്തെ പേപ്പറിനുള്ള ഒരു സൂചനയാണ്.",
  },
  {
    en: "Read the question slowly. The mark is often hiding in the words.",
    ml: "ചോദ്യം പതുക്കെ വായിക്കുക. മാർക്ക് പലപ്പോഴും വാക്കുകൾക്കിടയിലാണ് ഒളിച്ചിരിക്കുന്നത്.",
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
      <section className="mx-auto max-w-5xl px-4 pb-14">
        <p className="text-xs font-semibold tracking-[0.18em] text-sky-2 uppercase">Before you begin</p>
        <p className="font-ml mt-1 text-sm text-navy">തുടങ്ങും മുമ്പ്</p>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {QUOTES.map((quote) => (
            <li key={quote.en} className="rounded-lg border border-line bg-card p-4">
              <p className="text-base font-medium text-navy">{quote.en}</p>
              <p className="font-ml mt-2 text-base leading-relaxed text-ink">{quote.ml}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
