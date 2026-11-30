import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { UserButton } from "@/lib/auth/gates";
import { signIn } from "@/lib/auth/client";
import { GROK_PROVIDERS } from "@/lib/auth/providers";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { Button, ErrorNote, Field, SelectInput, TextInput } from "@/components/ui";
import { claimFirstAdmin, getDesk, getSchoolMeta, listStudentLogins } from "@/lib/uss/api";
import { deskPath, type Role, type StudentLogin } from "@/lib/uss/types";
import { postAuth, schoolEmail } from "@/lib/uss/school";

type Portal = "student" | "teacher" | "admin";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): { portal: Portal } => {
    const portal = search.portal;
    if (portal === "teacher" || portal === "admin" || portal === "student") return { portal };
    return { portal: "student" };
  },
  component: LoginPage,
});

const COPY: Record<Portal, { title: string; lede: string }> = {
  student: {
    title: "Student Login",
    lede: "Choose your name. The password is password.",
  },
  teacher: {
    title: "Teacher Login",
    lede: "",
  },
  admin: {
    title: "Administrator entrance",
    lede: "Enrol people, schedule the daily paper, and read the school reports.",
  },
};

function LoginPage() {
  const { portal } = Route.useSearch();
  const navigate = useNavigate();
  const { user, isPending } = useCurrentUserState();
  const [hasAdmin, setHasAdmin] = useState(true);
  const [schoolName, setSchoolName] = useState("D.U.H.S.S. THOOTHA");
  const [mode, setMode] = useState<"sign-in" | "setup">("sign-in");
  const [username, setUsername] = useState(portal === "teacher" ? "teacher" : "");
  const [password, setPassword] = useState(
    portal === "teacher" ? "99999999" : portal === "student" ? "password" : "",
  );
  const [students, setStudents] = useState<StudentLogin[]>([]);
  const [fullName, setFullName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [role, setRole] = useState<Role | null>(null);

  useEffect(() => {
    getSchoolMeta()
      .then((meta) => {
        setHasAdmin(meta.hasAdmin);
        setSchoolName(meta.schoolName);
        if (!meta.hasAdmin && portal === "admin") setMode("setup");
      })
      .catch(() => undefined);
  }, [portal]);

  useEffect(() => {
    if (portal === "student") {
      setPassword("password");
      listStudentLogins()
        .then((rows) => {
          setStudents(rows);
          setUsername(rows[0]?.username || "");
        })
        .catch(() => setStudents([]));
      return;
    }
    if (portal === "teacher") {
      setUsername("teacher");
      setPassword("99999999");
      return;
    }
    setUsername("");
    setPassword("");
  }, [portal]);

  useEffect(() => {
    if (!user?.id) return;
    getDesk()
      .then((desk) => setRole(desk.profile?.role ?? null))
      .catch(() => setRole(null));
  }, [user?.id]);

  async function enterExisting() {
    setBusy(true);
    setError(null);
    try {
      const email = username.includes("@") ? username.trim().toLowerCase() : schoolEmail(username);
      await postAuth("/api/auth/sign-in/email", { email, password });
      const desk = await getDesk();
      if (!desk.profile) {
        setError("This username is not enrolled yet. Ask the administrator.");
        return;
      }
      if (!desk.profile.active) {
        setError("This account is inactive.");
        return;
      }
      window.location.assign(deskPath(desk.profile.role));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  async function createFirstAdmin() {
    setBusy(true);
    setError(null);
    try {
      if (user) {
        await claimFirstAdmin({ data: { username, fullName, password: password || undefined } });
      } else {
        await postAuth("/api/auth/sign-up/email", {
          email: schoolEmail(username),
          password,
          name: fullName,
        });
        await claimFirstAdmin({ data: { username, fullName } });
      }
      window.location.assign("/admin");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create the administrator.");
    } finally {
      setBusy(false);
    }
  }

  const copy = COPY[portal];
  const picked = students.find((student) => student.username === username);

  return (
    <div className="min-h-screen bg-paper">
      <header className="bg-navy text-on-navy">
        <div className="mx-auto flex max-w-lg items-center justify-between px-4 py-4">
          <Link to="/" className="text-sm font-semibold tracking-[0.16em] uppercase">
            USS · Class 7
          </Link>
          {user ? <UserButton /> : null}
        </div>
      </header>
      <main className="mx-auto max-w-lg px-4 py-8">
        <p className="text-xs font-semibold tracking-[0.16em] text-sky-2 uppercase">{portal}</p>
        <h1 className="mt-2 text-3xl font-semibold text-navy">{copy.title}</h1>
        {copy.lede ? <p className="mt-2 text-sm text-muted">{copy.lede}</p> : null}

        {isPending ? <div className="mt-8 h-40 animate-pulse rounded-lg bg-card" /> : null}

        {!isPending && role && portal !== "teacher" ? (
          <div className="mt-8 rounded-lg border border-line bg-card p-5">
            <p className="text-sm text-muted">You are already signed in.</p>
            <button
              type="button"
              className="mt-4 inline-flex min-h-11 items-center rounded-md bg-navy px-4 text-sm font-semibold text-on-navy"
              onClick={() => void navigate({ to: deskPath(role) })}
            >
              Continue
            </button>
          </div>
        ) : null}

        {!isPending && !role && user && !hasAdmin && portal === "admin" ? (
          <form
            className="mt-8 space-y-4 rounded-lg border border-line bg-card p-5"
            onSubmit={(e) => {
              e.preventDefault();
              void createFirstAdmin();
            }}
          >
            <p className="text-sm text-muted">You are signed in. Confirm the first administrator profile for this school.</p>
            <Field label="Full name">
              <TextInput value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            </Field>
            <Field label="Username" hint="Used if you also want a school password.">
              <TextInput value={username} onChange={(e) => setUsername(e.target.value)} autoCapitalize="none" required />
            </Field>
            <Field label="School password" hint="Optional. At least 8 characters.">
              <TextInput type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            {error ? <ErrorNote>{error}</ErrorNote> : null}
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Saving…" : "Create administrator"}
            </Button>
          </form>
        ) : null}

        {!isPending && (portal === "teacher" || (!role && (portal !== "admin" || !user))) ? (
          <div className="mt-8 space-y-4 rounded-lg border border-line bg-card p-5">
            {portal === "admin" && !hasAdmin ? (
              <div className="flex gap-2">
                <Button variant={mode === "setup" ? "primary" : "secondary"} onClick={() => setMode("setup")}>
                  First administrator
                </Button>
                <Button variant={mode === "sign-in" ? "primary" : "secondary"} onClick={() => setMode("sign-in")}>
                  I already have an account
                </Button>
              </div>
            ) : null}

            {mode === "setup" && portal === "admin" && !hasAdmin ? (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void createFirstAdmin();
                }}
              >
                <Field label="Full name">
                  <TextInput value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                </Field>
                <Field label="Username" hint="Letters and numbers. This is how you sign in.">
                  <TextInput value={username} onChange={(e) => setUsername(e.target.value)} autoCapitalize="none" required />
                </Field>
                <Field label="Password" hint="At least 8 characters.">
                  <TextInput type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                </Field>
                {error ? <ErrorNote>{error}</ErrorNote> : null}
                <Button type="submit" disabled={busy} className="w-full">
                  {busy ? "Creating…" : "Create the school administrator"}
                </Button>
              </form>
            ) : (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void enterExisting();
                }}
              >
                {portal === "student" ? (
                  <>
                    <div>
                      <p className="text-sm text-muted">{schoolName}</p>
                      <p className="mt-1 text-2xl font-bold text-navy">{picked?.fullName || "Choose your name"}</p>
                      {picked?.className ? <p className="text-sm font-semibold text-navy">Class {picked.className}</p> : null}
                    </div>
                    <Field label="Name">
                      <SelectInput value={username} onChange={(e) => setUsername(e.target.value)} required className="font-bold">
                        {students.length === 0 ? <option value="">No students yet</option> : null}
                        {students.map((student) => (
                          <option key={student.username} value={student.username}>
                            {student.fullName}
                            {student.className ? ` · Class ${student.className}` : ""}
                          </option>
                        ))}
                      </SelectInput>
                    </Field>
                  </>
                ) : portal === "teacher" ? (
                  <>
                    <div>
                      <p className="text-sm text-muted">{schoolName}</p>
                      <p className="mt-1 text-2xl font-bold text-navy">Teacher</p>
                    </div>
                    <Field label="Username">
                      <SelectInput value={username || "teacher"} onChange={(e) => setUsername(e.target.value)} required className="font-bold">
                        <option value="teacher">Teacher</option>
                      </SelectInput>
                    </Field>
                  </>
                ) : (
                  <Field label="Username">
                    <TextInput value={username} onChange={(e) => setUsername(e.target.value)} autoCapitalize="none" required />
                  </Field>
                )}
                <Field label="Password">
                  <TextInput
                    type={portal === "teacher" ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </Field>
                {error ? <ErrorNote>{error}</ErrorNote> : null}
                <Button type="submit" disabled={busy} className="w-full">
                  {busy ? "Signing in…" : "Sign in"}
                </Button>
              </form>
            )}

            {portal === "admin" ? (
              <div className="space-y-2 border-t border-line pt-4">
                {GROK_PROVIDERS.map((provider) => (
                  <Button
                    key={provider.providerId}
                    variant="secondary"
                    className="w-full"
                    onClick={() => void signIn(provider.providerId, { callbackURL: "/" })}
                  >
                    Continue with {provider.label}
                  </Button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </main>
    </div>
  );
}
