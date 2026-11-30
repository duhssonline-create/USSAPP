import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { Button, ErrorNote, Field, PageIntro, TextInput } from "@/components/ui";
import { getSettings, listAudit, saveSettings } from "@/lib/uss/api";
import { formatWhen } from "@/lib/uss/school";
import type { AuditRow, Settings } from "@/lib/uss/types";

export const Route = createFileRoute("/settings")({ component: SettingsPage });

function SettingsPage() {
  return (
    <Shell allow={["ADMIN"]}>
      {() => <SettingsDesk />}
    </Shell>
  );
}

function SettingsDesk() {
  const [form, setForm] = useState<Settings | null>(null);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    Promise.all([getSettings(), listAudit()])
      .then(([settings, rows]) => {
        setForm(settings);
        setAudit(rows);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not load settings."));
  }, []);

  if (!form) return error ? <ErrorNote>{error}</ErrorNote> : <div className="h-40 animate-pulse rounded-lg bg-card" />;

  return (
    <div className="space-y-6">
      <PageIntro
        kicker="Settings"
        title="How marking works"
        lede="Passwords are hashed. Correct answers are checked on the server and are not sent to a student until you allow it on that paper."
      />
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      <form
        className="grid max-w-xl gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setSaved(false);
          saveSettings({ data: form })
            .then(() => setSaved(true))
            .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not save."));
        }}
      >
        <Field label="School name">
          <TextInput value={form.schoolName} onChange={(e) => setForm({ ...form, schoolName: e.target.value })} />
        </Field>
        <Field label="Marks for a correct answer">
          <TextInput
            type="number"
            min={0.25}
            step={0.25}
            value={form.marksPerCorrect}
            onChange={(e) => setForm({ ...form, marksPerCorrect: Number(e.target.value) })}
          />
        </Field>
        <Field label="Marks deducted for a wrong answer">
          <TextInput
            type="number"
            min={0}
            step={0.25}
            value={form.negativeMark}
            onChange={(e) => setForm({ ...form, negativeMark: Number(e.target.value) })}
          />
        </Field>
        <Field label="Suggested duration (minutes)">
          <TextInput
            type="number"
            min={1}
            value={form.defaultDurationMinutes}
            onChange={(e) => setForm({ ...form, defaultDurationMinutes: Number(e.target.value) })}
          />
        </Field>
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            checked={form.leaderboardEnabled}
            onChange={(e) => setForm({ ...form, leaderboardEnabled: e.target.checked })}
          />
          Show the leaderboard to students
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            checked={form.teachersMayPublish}
            onChange={(e) => setForm({ ...form, teachersMayPublish: e.target.checked })}
          />
          Teachers may publish their own questions
        </label>
        <Button type="submit">Save settings</Button>
        {saved ? <p className="text-sm text-good">Saved.</p> : null}
      </form>
      <section className="rounded-lg border border-line bg-card p-4">
        <h2 className="text-lg font-semibold text-navy">Backups</h2>
        <p className="mt-2 text-sm text-muted">
          The hosted database keeps its own point-in-time recovery. Export the Reports spreadsheet whenever you want a copy of marks outside the system. Do not share passwords or database credentials.
        </p>
      </section>
      <section>
        <h2 className="text-lg font-semibold text-navy">Recent activity</h2>
        <ul className="mt-2 divide-y divide-line rounded-lg border border-line bg-card">
          {audit.map((row) => (
            <li key={row.id} className="px-4 py-3 text-sm">
              <span className="font-semibold text-navy">{row.actor}</span> {row.action.replaceAll("_", " ")} {row.entity} {row.detail}
              <span className="block text-xs text-muted">{formatWhen(row.createdAt)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
