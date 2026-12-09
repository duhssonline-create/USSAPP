import { useEffect, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { RedirectToSignIn, UserButton } from "@/lib/auth/gates";
import { signOut } from "@/lib/auth/client";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { Button, Field, TextInput } from "@/components/ui";
import { changeMyPassword, clearTestAttempts, getDesk, setMyMedium } from "@/lib/uss/api";
import { deskPath } from "@/lib/uss/types";
import type { Medium, Profile, Role, SessionDesk } from "@/lib/uss/types";

const NAV: Record<Role, { to: string; label: string }[]> = {
  STUDENT: [{ to: "/student", label: "Today" }],
  TEACHER: [
    { to: "/teacher", label: "Desk" },
    { to: "/bank", label: "Questions" },
    { to: "/compose/new", label: "New question" },
    { to: "/check", label: "Check questions" },
  ],
  ADMIN: [
    { to: "/admin", label: "Desk" },
    { to: "/people", label: "People" },
    { to: "/subjects", label: "Subjects" },
    { to: "/bank", label: "Questions" },
    { to: "/schedule", label: "Schedule" },
    { to: "/reports", label: "Reports" },
    { to: "/settings", label: "Settings" },
  ],
};

export function Shell({
  allow,
  children,
}: {
  allow: Role[];
  children: (desk: { profile: Profile; schoolName: string }) => ReactNode;
}) {
  const { user, isPending } = useCurrentUserState();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [desk, setDesk] = useState<SessionDesk | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.id) return;
    let cancel = false;
    getDesk()
      .then((d) => {
        if (!cancel) setDesk(d);
      })
      .catch((e: unknown) => {
        if (!cancel) setError(e instanceof Error ? e.message : "Could not open your desk.");
      });
    return () => {
      cancel = true;
    };
  }, [user?.id]);

  if (isPending || (user && !desk && !error)) {
    return (
      <div className="min-h-screen bg-paper px-4 py-10">
        <div className="mx-auto max-w-5xl space-y-3">
          <div className="h-16 animate-pulse rounded-lg bg-sky" />
          <div className="h-40 animate-pulse rounded-lg bg-card" />
        </div>
      </div>
    );
  }
  if (!user) return <RedirectToSignIn />;
  if (error) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16">
        <p className="text-sm text-bad">{error}</p>
      </main>
    );
  }
  if (!desk?.profile) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16">
        <p className="text-xs font-semibold tracking-[0.16em] text-sky-2 uppercase">USS Class 7</p>
        <h1 className="mt-2 text-2xl font-semibold text-navy">This sign-in is not enrolled</h1>
        <p className="mt-2 text-sm text-muted">
          {desk?.hasAdmin
            ? "Ask the school administrator to create your student or teacher account."
            : "No administrator exists yet. Set up the school from the administrator entrance."}
        </p>
        {!desk?.hasAdmin ? (
          <Link to="/login" search={{ portal: "admin" }} className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-navy underline">
            Administrator entrance
          </Link>
        ) : null}
        <div className="mt-6 flex items-center gap-3">
          <LogoutButton />
          <UserButton />
        </div>
      </main>
    );
  }
  const profile = desk.profile;
  if (!profile.active) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16">
        <h1 className="text-2xl font-semibold text-navy">Account inactive</h1>
        <p className="mt-2 text-sm text-muted">Ask the administrator to restore this account.</p>
        <div className="mt-6 flex items-center gap-3">
          <LogoutButton />
          <UserButton />
        </div>
      </main>
    );
  }
  if (!allow.includes(profile.role)) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16">
        <h1 className="text-2xl font-semibold text-navy">Different entrance</h1>
        <p className="mt-2 text-sm text-muted">
          {profile.fullName}, your desk is the {profile.role.toLowerCase()} desk.
        </p>
        <Link
          to={deskPath(profile.role)}
          className="mt-4 inline-flex min-h-11 items-center rounded-md bg-navy px-4 text-sm font-semibold text-on-navy"
        >
          Open my desk
        </Link>
      </main>
    );
  }

  async function changeMedium(medium: Medium) {
    await setMyMedium({ data: medium });
    setDesk((d) => (d?.profile ? { ...d, profile: { ...d.profile, medium } } : d));
  }

  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="bg-navy text-on-navy">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link to={deskPath(profile.role)} className="min-w-0">
            <p className="text-[0.7rem] font-semibold tracking-[0.18em] text-sky uppercase">Class 7</p>
            <p className="truncate text-base font-semibold">{desk.schoolName}</p>
            {profile.role === "STUDENT" ? (
              <p className="truncate text-lg font-bold">{profile.fullName}</p>
            ) : null}
          </Link>
          <div className="flex items-center gap-3">
            {profile.role === "STUDENT" && !pathname.startsWith("/exam") ? (
              <div className="flex rounded-md bg-navy-2 p-0.5 text-xs font-semibold">
                {(["en", "ml"] as const).map((medium) => (
                  <button
                    key={medium}
                    type="button"
                    onClick={() => void changeMedium(medium)}
                    className={
                      profile.medium === medium
                        ? "min-h-11 rounded px-3 text-navy bg-card"
                        : "min-h-11 rounded px-3 text-on-navy"
                    }
                  >
                    {medium === "en" ? "English" : "മലയാളം"}
                  </button>
                ))}
              </div>
            ) : null}
            {profile.role === "STUDENT" ? <ChangePasswordButton /> : null}
            <LogoutButton reset={profile.username === "test"} />
            <UserButton />
          </div>
        </div>
        <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-3 pb-2">
          {NAV[profile.role].map((item) => {
            const active = pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={
                  active
                    ? "inline-flex min-h-11 shrink-0 items-center rounded-md bg-card px-3 text-sm font-semibold text-navy"
                    : "inline-flex min-h-11 shrink-0 items-center rounded-md px-3 text-sm font-semibold text-sky hover:bg-navy-2"
                }
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>
      {desk.announcements.length && !pathname.startsWith("/reports") ? (
        <div className="border-b border-line bg-sky no-print">
          <div className="mx-auto max-w-5xl space-y-1 px-4 py-3">
            {desk.announcements.map((a) => (
              <p key={a.id} className="text-sm">
                <span className="font-semibold text-navy">{a.title}. </span>
                <span className="text-ink">{a.body}</span>
              </p>
            ))}
          </div>
        </div>
      ) : null}
      <main className="mx-auto w-full max-w-5xl px-4 py-6">{children({ profile, schoolName: desk.schoolName })}</main>
    </div>
  );
}

function LogoutButton({ reset = false }: { reset?: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        const leave = () => signOut("/").catch(() => setBusy(false));
        if (!reset) {
          void leave();
          return;
        }
        void clearTestAttempts()
          .catch(() => undefined)
          .then(leave);
      }}
      className="text-sm font-medium text-on-navy underline-offset-4 opacity-80 hover:underline disabled:opacity-50"
    >
      {busy ? "Signing out…" : "Logout"}
    </button>
  );
}

function ChangePasswordButton() {
  const [open, setOpen] = useState(false);
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  function close() {
    setOpen(false);
    setError(null);
    setSaved(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-sm font-medium text-on-navy underline-offset-4 opacity-80 hover:underline"
      >
        Change password
      </button>
      {open ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 px-4">
          <form
            className="w-full max-w-md space-y-3 rounded-lg border border-line bg-card p-5 text-ink"
            onSubmit={(e) => {
              e.preventDefault();
              setSaved(false);
              if (next !== again) {
                setError("The new passwords do not match.");
                return;
              }
              setBusy(true);
              setError(null);
              changeMyPassword({ data: { next } })
                .then(() => {
                  setNext("");
                  setAgain("");
                  setSaved(true);
                })
                .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not change the password."))
                .finally(() => setBusy(false));
            }}
          >
            <h2 className="text-lg font-semibold text-navy">Change password</h2>
            <Field label="New password" hint="At least 8 characters.">
              <TextInput type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" required />
            </Field>
            <Field label="New password again">
              <TextInput type="password" value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" required />
            </Field>
            {error ? <p className="text-sm text-bad">{error}</p> : null}
            {saved ? <p className="text-sm text-good">Password changed. Use it the next time you sign in.</p> : null}
            <div className="flex gap-2">
              <Button type="submit" disabled={busy}>
                {busy ? "Saving…" : "Save password"}
              </Button>
              <Button type="button" variant="secondary" onClick={close}>
                Close
              </Button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}
