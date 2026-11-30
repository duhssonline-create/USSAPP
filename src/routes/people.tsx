import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { Badge, Button, ErrorNote, Field, PageIntro, SelectInput, TextInput } from "@/components/ui";
import { createPerson, deletePerson, listPeople, listSubjects, resetPassword, updatePerson } from "@/lib/uss/api";
import type { Medium, Person, Role, SubjectRow } from "@/lib/uss/types";

export const Route = createFileRoute("/people")({ component: PeoplePage });

function PeoplePage() {
  return (
    <Shell allow={["ADMIN"]}>
      {() => <People />}
    </Shell>
  );
}

function People() {
  const [people, setPeople] = useState<Person[]>([]);
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    role: "STUDENT" as Role,
    username: "",
    fullName: "",
    password: "",
    className: "7",
    medium: "en" as Medium,
    subjectIds: [] as number[],
  });

  function load() {
    return Promise.all([listPeople(), listSubjects()]).then(([next, subjectRows]) => {
      setPeople(next);
      setSubjects(subjectRows);
    });
  }

  useEffect(() => {
    load().catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not load people."));
  }, []);

  return (
    <div className="space-y-6">
      <PageIntro
        kicker="People"
        title="Accounts"
        lede="Enter a student’s name and class. Their password is password, and they pick their name from the login list."
      />
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      <form
        className="grid gap-3 rounded-lg border border-line bg-card p-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          createPerson({ data: form })
            .then(() => {
              setForm({ role: "STUDENT", username: "", fullName: "", password: "", className: "7", medium: "en", subjectIds: [] });
              return load();
            })
            .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not create the account."));
        }}
      >
        <Field label="Full name">
          <TextInput value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
        </Field>
        {form.role === "STUDENT" ? (
          <Field label="Class" hint="For example 7A. The login password will be password.">
            <TextInput value={form.className} onChange={(e) => setForm({ ...form, className: e.target.value })} required />
          </Field>
        ) : (
          <>
            <Field label="Username">
              <TextInput value={form.username} autoCapitalize="none" onChange={(e) => setForm({ ...form, username: e.target.value })} required />
            </Field>
            <Field label="Password">
              <TextInput type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
            </Field>
          </>
        )}
        <Field label="Role">
          <SelectInput value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
            <option value="STUDENT">Student</option>
            <option value="TEACHER">Teacher</option>
            <option value="ADMIN">Administrator</option>
          </SelectInput>
        </Field>
        <Field label="Medium">
          <SelectInput value={form.medium} onChange={(e) => setForm({ ...form, medium: e.target.value as Medium })}>
            <option value="en">English</option>
            <option value="ml">Malayalam</option>
          </SelectInput>
        </Field>
        {form.role === "TEACHER" ? (
          <fieldset className="sm:col-span-2">
            <legend className="text-sm font-semibold">Assigned subjects</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {subjects.filter((s) => s.active).map((subject) => {
                const on = form.subjectIds.includes(subject.id);
                return (
                  <button
                    key={subject.id}
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        subjectIds: on ? form.subjectIds.filter((id) => id !== subject.id) : [...form.subjectIds, subject.id],
                      })
                    }
                    className={
                      on
                        ? "min-h-11 rounded-md bg-navy px-3 text-sm font-semibold text-on-navy"
                        : "min-h-11 rounded-md border border-line px-3 text-sm"
                    }
                  >
                    {subject.nameEn}
                  </button>
                );
              })}
            </div>
          </fieldset>
        ) : null}
        <div className="sm:col-span-2">
          <Button type="submit">Create account</Button>
        </div>
      </form>
      <ul className="space-y-3">
        {people.map((person) => (
          <PersonCard key={person.userId} person={person} subjects={subjects} onChange={load} onError={setError} />
        ))}
      </ul>
    </div>
  );
}

function PersonCard({
  person,
  subjects,
  onChange,
  onError,
}: {
  person: Person;
  subjects: SubjectRow[];
  onChange: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState(person.fullName);
  const [role, setRole] = useState<Role>(person.role);
  const [medium, setMedium] = useState<Medium>(person.medium);
  const [active, setActive] = useState(person.active);
  const [subjectIds, setSubjectIds] = useState(person.subjects.map((s) => s.id));
  const [password, setPassword] = useState("");

  return (
    <li className="rounded-lg border border-line bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold text-navy">{person.fullName}</p>
          <p className="text-sm text-muted">
            {person.username}
            {person.className ? ` · Class ${person.className}` : ""}
            {" · "}
            {person.role.toLowerCase()}
            {person.subjects.length ? ` · ${person.subjects.map((s) => s.nameEn).join(", ")}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={person.active ? "good" : "bad"}>{person.active ? "Active" : "Inactive"}</Badge>
          <Button variant="secondary" onClick={() => setOpen((v) => !v)}>
            {open ? "Close" : "Edit"}
          </Button>
        </div>
      </div>
      {open ? (
        <form
          className="mt-4 grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            updatePerson({ data: { userId: person.userId, fullName, role, medium, active, subjectIds } })
              .then(onChange)
              .catch((err: unknown) => onError(err instanceof Error ? err.message : "Could not update."));
          }}
        >
          <Field label="Full name">
            <TextInput value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </Field>
          <Field label="Role">
            <SelectInput value={role} onChange={(e) => setRole(e.target.value as Role)}>
              <option value="STUDENT">Student</option>
              <option value="TEACHER">Teacher</option>
              <option value="ADMIN">Administrator</option>
            </SelectInput>
          </Field>
          <Field label="Medium">
            <SelectInput value={medium} onChange={(e) => setMedium(e.target.value as Medium)}>
              <option value="en">English</option>
              <option value="ml">Malayalam</option>
            </SelectInput>
          </Field>
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            Active
          </label>
          {role === "TEACHER" ? (
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              {subjects.map((subject) => {
                const on = subjectIds.includes(subject.id);
                return (
                  <button
                    key={subject.id}
                    type="button"
                    onClick={() => setSubjectIds(on ? subjectIds.filter((id) => id !== subject.id) : [...subjectIds, subject.id])}
                    className={on ? "min-h-11 rounded-md bg-navy px-3 text-sm text-on-navy" : "min-h-11 rounded-md border border-line px-3 text-sm"}
                  >
                    {subject.nameEn}
                  </button>
                );
              })}
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button type="submit">Save</Button>
            <Button
              variant="danger"
              onClick={() =>
                deletePerson({ data: person.userId })
                  .then(onChange)
                  .catch((err: unknown) => onError(err instanceof Error ? err.message : "Could not delete."))
              }
            >
              Delete
            </Button>
          </div>
          <Field label="New password" hint="Replaces the old one and signs them out.">
            <TextInput type="text" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <div className="flex items-end">
            <Button
              variant="secondary"
              onClick={() =>
                resetPassword({ data: { userId: person.userId, password } })
                  .then(() => setPassword(""))
                  .catch((err: unknown) => onError(err instanceof Error ? err.message : "Could not reset the password."))
              }
            >
              Reset password
            </Button>
          </div>
        </form>
      ) : null}
    </li>
  );
}
