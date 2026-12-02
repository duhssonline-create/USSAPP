import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { Badge, Button, EmptyNote, PageIntro, SelectInput, TextInput } from "@/components/ui";
import { deleteQuestion, listQuestions, listSubjects, setQuestionStatus } from "@/lib/uss/api";
import { formatDay } from "@/lib/uss/school";
import type { QuestionListItem, QuestionStatus, Role, SubjectRow } from "@/lib/uss/types";

export const Route = createFileRoute("/bank")({ component: BankPage });

function BankPage() {
  return (
    <Shell allow={["TEACHER", "ADMIN"]}>
      {({ profile }) => <Bank role={profile.role} />}
    </Shell>
  );
}

const TONES: Record<QuestionStatus, "neutral" | "good" | "warn" | "bad"> = {
  draft: "neutral",
  review: "warn",
  published: "good",
  rejected: "bad",
};

function Bank({ role }: { role: Role }) {
  const [rows, setRows] = useState<QuestionListItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);
  const [subjectId, setSubjectId] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [appearOn, setAppearOn] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const [list, subjectRows] = await Promise.all([
      listQuestions({
        data: {
          subjectId: subjectId ? Number(subjectId) : null,
          status: status || null,
          search,
          appearOn: role === "ADMIN" ? appearOn || null : null,
        },
      }),
      listSubjects(),
    ]);
    setRows(list);
    setSubjects(subjectRows);
  }

  useEffect(() => {
    load().catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not load questions."));
  }, [subjectId, status, appearOn]);

  return (
    <div className="space-y-4">
      <PageIntro
        kicker="Question bank"
        title={role === "ADMIN" ? "All questions" : "Your questions"}
        lede="Malayalam and English stay on the same question. Students only see a question after it is published and placed on a date."
      />
      <div className="flex flex-wrap gap-2">
        <SelectInput value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="max-w-56">
          <option value="">All subjects</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nameEn}
            </option>
          ))}
        </SelectInput>
        <SelectInput value={status} onChange={(e) => setStatus(e.target.value)} className="max-w-44">
          <option value="">Any status</option>
          <option value="draft">Draft</option>
          <option value="review">Waiting</option>
          <option value="published">Published</option>
          <option value="rejected">Rejected</option>
        </SelectInput>
        <TextInput
          value={search}
          placeholder="Search text or ID"
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-64"
        />
        {role === "ADMIN" ? (
          <TextInput type="date" value={appearOn} onChange={(e) => setAppearOn(e.target.value)} className="max-w-44" aria-label="Show on date" />
        ) : null}
        <Button
          variant="secondary"
          onClick={() => load().catch((e: unknown) => setError(e instanceof Error ? e.message : "Search failed."))}
        >
          Search
        </Button>
        <Link
          to="/compose/$questionId"
          params={{ questionId: "new" }}
          className="inline-flex min-h-11 items-center rounded-md bg-navy px-4 text-sm font-semibold text-on-navy"
        >
          New question
        </Link>
      </div>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {rows.length === 0 ? <EmptyNote>No questions match. Write the first one.</EmptyNote> : null}
      <ul className="space-y-2">
        {rows.map((row) => (
          <li key={row.id} className="rounded-lg border border-line bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-sky-2">
                  {row.id} · {row.subjectName}
                  {row.appearOn ? ` · ${formatDay(row.appearOn)}` : ""}
                </p>
                <p className="mt-1 line-clamp-3 font-semibold whitespace-pre-line text-navy">{row.promptEn || "English text not written yet"}</p>
                <p className="font-ml line-clamp-3 text-sm whitespace-pre-line text-muted">{row.promptMl || "മലയാളം എഴുതിയിട്ടില്ല"}</p>
                <p className="mt-1 text-xs text-muted">
                  {row.authorName} · {row.difficulty} · answer {row.correctOption}
                  {row.hasImage ? " · figure" : ""}
                </p>
              </div>
              <Badge tone={TONES[row.status]}>{row.status}</Badge>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link to="/compose/$questionId" params={{ questionId: row.id }} className="inline-flex min-h-11 items-center text-sm font-semibold text-navy underline">
                Edit
              </Link>
              {role === "ADMIN" && row.status !== "published" ? (
                <Button
                  variant="secondary"
                  onClick={() =>
                    setQuestionStatus({ data: { id: row.id, status: "published" } })
                      .then(load)
                      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not publish."))
                  }
                >
                  Publish
                </Button>
              ) : null}
              {role === "ADMIN" && row.status === "published" ? (
                <Button
                  variant="secondary"
                  onClick={() =>
                    setQuestionStatus({ data: { id: row.id, status: "draft" } })
                      .then(load)
                      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not unpublish."))
                  }
                >
                  Return to draft
                </Button>
              ) : null}
              {role === "ADMIN" && row.status !== "rejected" ? (
                <Button
                  variant="ghost"
                  onClick={() =>
                    setQuestionStatus({ data: { id: row.id, status: "rejected" } })
                      .then(load)
                      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not reject."))
                  }
                >
                  Reject
                </Button>
              ) : null}
              <Button
                variant="ghost"
                onClick={() =>
                  deleteQuestion({ data: row.id })
                    .then(load)
                    .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not delete."))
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
