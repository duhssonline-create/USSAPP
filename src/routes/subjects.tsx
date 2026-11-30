import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { Badge, Button, ErrorNote, Field, PageIntro, SelectInput, TextInput } from "@/components/ui";
import { deleteSubject, listSubjects, saveSubject } from "@/lib/uss/api";
import { kindLabel } from "@/lib/uss/school";
import type { SubjectRow } from "@/lib/uss/types";

export const Route = createFileRoute("/subjects")({ component: SubjectsPage });

function SubjectsPage() {
  return (
    <Shell allow={["ADMIN"]}>
      {() => <Subjects />}
    </Shell>
  );
}

function Subjects() {
  const [rows, setRows] = useState<SubjectRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    code: "",
    nameEn: "",
    nameMl: "",
    kind: "core",
    active: true,
    sortOrder: 20,
  });

  function load() {
    return listSubjects().then(setRows);
  }

  useEffect(() => {
    load().catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not load subjects."));
  }, []);

  return (
    <div className="space-y-5">
      <PageIntro
        kicker="Subjects"
        title="What the school teaches"
        lede="Malayalam BT is its own subject. Malayalam AT, Arabic, Sanskrit and Urdu are first languages. Teachers only see subjects you assign."
      />
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      <form
        className="grid gap-3 rounded-lg border border-line bg-card p-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          saveSubject({ data: form })
            .then(() => {
              setForm({ code: "", nameEn: "", nameMl: "", kind: "core", active: true, sortOrder: 20 });
              return load();
            })
            .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not save."));
        }}
      >
        <Field label="Code">
          <TextInput value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required />
        </Field>
        <Field label="Kind">
          <SelectInput value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
            <option value="core">Subject</option>
            <option value="bt">Malayalam BT</option>
            <option value="first_language">First language</option>
          </SelectInput>
        </Field>
        <Field label="English name">
          <TextInput value={form.nameEn} onChange={(e) => setForm({ ...form, nameEn: e.target.value })} required />
        </Field>
        <Field label="Malayalam name">
          <TextInput className="font-ml" value={form.nameMl} onChange={(e) => setForm({ ...form, nameMl: e.target.value })} required />
        </Field>
        <div>
          <Button type="submit">Add subject</Button>
        </div>
      </form>
      <ul className="space-y-2">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-card px-4 py-3">
            <div>
              <p className="font-semibold text-navy">
                {row.nameEn} <span className="font-ml font-normal text-muted">{row.nameMl}</span>
              </p>
              <p className="text-xs text-muted">
                {row.code} · {kindLabel(row.kind)} · {row.questionCount} questions
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={row.active ? "good" : "neutral"}>{row.active ? "Active" : "Hidden"}</Badge>
              <Button
                variant="secondary"
                onClick={() =>
                  saveSubject({
                    data: {
                      id: row.id,
                      code: row.code,
                      nameEn: row.nameEn,
                      nameMl: row.nameMl,
                      kind: row.kind,
                      active: !row.active,
                      sortOrder: row.sortOrder,
                    },
                  })
                    .then(load)
                    .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not update."))
                }
              >
                {row.active ? "Disable" : "Enable"}
              </Button>
              <Button
                variant="ghost"
                onClick={() =>
                  deleteSubject({ data: row.id })
                    .then(load)
                    .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not delete."))
                }
              >
                Delete
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
