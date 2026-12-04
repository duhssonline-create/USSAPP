import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { Button, Field, PageIntro, Stat, TextArea, TextInput } from "@/components/ui";
import { deleteAnnouncement, getAdminOverview, listAnnouncements, saveAnnouncement } from "@/lib/uss/api";
import type { AdminOverview, Announcement } from "@/lib/uss/types";

export const Route = createFileRoute("/admin")({ component: AdminPage });

function AdminPage() {
  return (
    <Shell allow={["ADMIN"]}>
      {() => <AdminDesk />}
    </Shell>
  );
}

function AdminDesk() {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [notes, setNotes] = useState<Announcement[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);

  function load() {
    return Promise.all([getAdminOverview(), listAnnouncements()]).then(([next, announcements]) => {
      setOverview(next);
      setNotes(announcements);
    });
  }

  useEffect(() => {
    load().catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not load the desk."));
  }, []);

  return (
    <div className="space-y-6">
      <PageIntro
        kicker="Administrator"
        title="School desk"
        lede="Enrol students and teachers, approve questions, and put a paper on the calendar."
      />
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {overview ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Students" value={String(overview.students)} />
          <Stat label="Teachers" value={String(overview.teachers)} />
          <Stat label="Published" value={String(overview.publishedQuestions)} />
          <Stat label="Waiting" value={String(overview.draftQuestions)} />
          <Stat label="Papers today" value={String(overview.examsToday)} />
          <Stat label="Submissions today" value={String(overview.submissionsToday)} />
        </div>
      ) : (
        <div className="h-24 animate-pulse rounded-lg bg-card" />
      )}
      <div className="flex flex-wrap gap-2">
        <Link to="/people" className="inline-flex min-h-11 items-center rounded-md bg-navy px-4 text-sm font-semibold text-on-navy">
          Enrol someone
        </Link>
        <Link to="/schedule" className="inline-flex min-h-11 items-center rounded-md border border-line bg-card px-4 text-sm font-semibold">
          Schedule a paper
        </Link>
        <Link to="/bank" className="inline-flex min-h-11 items-center rounded-md border border-line bg-card px-4 text-sm font-semibold">
          Review questions
        </Link>
      </div>
      <section className="rounded-lg border border-line bg-card p-4">
        <h2 className="text-lg font-semibold text-navy">Announcement</h2>
        <form
          className="mt-3 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            saveAnnouncement({ data: { title, body, active: true } })
              .then(() => {
                setTitle("");
                setBody("");
                return load();
              })
              .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not post."));
          }}
        >
          <Field label="Title">
            <TextInput value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Message">
            <TextArea value={body} onChange={(e) => setBody(e.target.value)} />
          </Field>
          <Button type="submit">Post</Button>
        </form>
        <ul className="mt-4 space-y-2">
          {notes.map((note) => (
            <li key={note.id} className="flex items-start justify-between gap-3 text-sm">
              <span>
                <span className="font-semibold text-navy">{note.title}. </span>
                {note.body}
              </span>
              <span className="flex shrink-0 gap-1">
                <Button
                  variant="ghost"
                  onClick={() =>
                    saveAnnouncement({ data: { id: note.id, title: note.title, body: note.body, active: !note.active } }).then(load)
                  }
                >
                  {note.active ? "Hide" : "Show"}
                </Button>
                <Button
                  variant="danger"
                  className="px-3"
                  onClick={() => {
                    if (!window.confirm(`Delete “${note.title}”?`)) return;
                    deleteAnnouncement({ data: note.id })
                      .then(load)
                      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not delete."));
                  }}
                >
                  Delete
                </Button>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
