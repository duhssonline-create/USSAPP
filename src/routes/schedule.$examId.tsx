import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Shell } from "@/components/shell";
import { Button, ErrorNote, Field, PageIntro, SelectInput, TextInput } from "@/components/ui";
import { cancelExamQuestion, clearExamAttempts, getExam, getSettings, listQuestions, saveExam } from "@/lib/uss/api";
import { formatDay, isoToIstLocal, todayIst } from "@/lib/uss/school";
import type { ExamStatus, QuestionListItem } from "@/lib/uss/types";

export const Route = createFileRoute("/schedule/$examId")({ component: ExamEditorPage });

const SUBJECT_HEADINGS = [
  "Malayalam BT",
  "Maths",
  "English",
  "Science",
  "Social",
  "Current affairs",
  "Malayalam AT",
  "Sanskrit",
  "Arabic",
  "Urdu",
];

function subjectRank(name: string) {
  const n = name.toLowerCase();
  if (n.includes("malayalam") && (n.includes("bt") || n.includes("b.t"))) return 0;
  if (n.includes("math")) return 1;
  if (n.includes("english")) return 2;
  if (n.includes("social")) return 4;
  if (n.includes("science")) return 3;
  if (n.includes("current")) return 5;
  if (n.includes("malayalam") && (n.includes("at") || n.includes("a.t"))) return 6;
  if (n.includes("sanskrit") || n.includes("sanskit")) return 7;
  if (n.includes("arabic") || n.includes("arab")) return 8;
  if (n.includes("urdu")) return 9;
  return 50;
}

function groupQuestions(questions: QuestionListItem[]) {
  const buckets = new Map<string, { label: string; rank: number; items: QuestionListItem[] }>();
  for (const question of questions) {
    const rank = subjectRank(question.subjectName);
    const label = SUBJECT_HEADINGS[rank] ?? question.subjectName;
    const key = rank < 50 ? String(rank) : question.subjectName;
    const bucket = buckets.get(key) ?? { label, rank, items: [] };
    bucket.items.push(question);
    buckets.set(key, bucket);
  }
  return [...buckets.values()]
    .map((bucket) => ({
      ...bucket,
      items: [...bucket.items].sort((a, b) => a.id.localeCompare(b.id)),
    }))
    .sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label));
}

function ExamEditorPage() {
  const { examId } = Route.useParams();
  return (
    <Shell allow={["ADMIN"]}>
      {() => <ExamEditor examId={examId} />}
    </Shell>
  );
}

function ExamEditor({ examId }: { examId: string }) {
  const navigate = useNavigate();
  const isNew = examId === "new";
  const [title, setTitle] = useState("Daily USS Practice");
  const [examDate, setExamDate] = useState(todayIst());
  const [duration, setDuration] = useState(15);
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [status, setStatus] = useState<ExamStatus>("draft");
  const [answersAt, setAnswersAt] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [cancelled, setCancelled] = useState<string[]>([]);
  const [bank, setBank] = useState<QuestionListItem[]>([]);
  const [attemptCount, setAttemptCount] = useState(0);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listQuestions({ data: { status: "published", search: "", subjectId: null } })
      .then(setBank)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not load questions."));
    if (isNew) {
      getSettings()
        .then((s) => setDuration(s.defaultDurationMinutes))
        .catch(() => undefined);
      return;
    }
    getExam({ data: Number(examId) })
      .then((exam) => {
        setTitle(exam.title);
        setExamDate(exam.examDate);
        setDuration(exam.durationMinutes);
        setStartsAt(isoToIstLocal(exam.startsAt));
        setEndsAt(isoToIstLocal(exam.endsAt));
        setStatus(exam.status);
        setAnswersAt(isoToIstLocal(exam.answersAt));
        setPicked(exam.questionIds);
        setCancelled(exam.questions.filter((question) => question.cancelled).map((question) => question.id));
        setAttemptCount(exam.attemptCount);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not open the paper."));
  }, [examId, isNew]);

  const visible = bank.filter((q) => {
    if (picked.includes(q.id)) return false;
    if (q.onPublishedExam) return false;
    if (q.appearOn && q.appearOn !== examDate) return false;
    const needle = search.trim().toLowerCase();
    if (!needle) return true;
    return q.promptEn.toLowerCase().includes(needle) || q.id.toLowerCase().includes(needle) || q.subjectName.toLowerCase().includes(needle);
  });
  const sections = groupQuestions(visible);

  function move(id: string, dir: -1 | 1) {
    setPicked((list) => {
      const i = list.indexOf(id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return list;
      const next = [...list];
      const [item] = next.splice(i, 1);
      next.splice(j, 0, item);
      return next;
    });
  }

  function cancelQuestion(id: string) {
    if (isNew || cancelled.includes(id)) return;
    if (!window.confirm("Leave this question on the paper, but do not count it in marks or reports?")) return;
    setBusy(true);
    setError(null);
    cancelExamQuestion({ data: { examId: Number(examId), questionId: id } })
      .then(() => setCancelled((list) => [...list, id]))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not leave that question out of the marks."))
      .finally(() => setBusy(false));
  }

  async function save(nextAnswers = answersAt) {
    setBusy(true);
    setError(null);
    try {
      const saved = await saveExam({
        data: {
          id: isNew ? undefined : Number(examId),
          title,
          examDate,
          durationMinutes: Number(duration),
          startsAt: startsAt || null,
          endsAt: endsAt || null,
          status,
          reveal: "never",
          answersAt: nextAnswers || null,
          questionIds: picked,
        },
      });
      if (isNew) void navigate({ to: "/schedule/$examId", params: { examId: String(saved.id) } });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the paper.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageIntro kicker={isNew ? "New paper" : `Paper ${examId}`} title={title || "Daily paper"} lede="Times are India Standard Time. Extending the end time gives students who already started more room, up to the duration." />
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Title">
          <TextInput value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Date">
          <TextInput type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} />
        </Field>
        <Field label="Duration (minutes)">
          <TextInput type="number" min={1} max={180} value={duration} onChange={(e) => setDuration(Number(e.target.value))} />
        </Field>
        <Field label="Status">
          <SelectInput value={status} onChange={(e) => setStatus(e.target.value as ExamStatus)}>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="cancelled">Cancelled</option>
          </SelectInput>
        </Field>
        <Field label="Opens" hint="Leave blank to open for the whole date.">
          <TextInput type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
        </Field>
        <Field label="Closes">
          <TextInput type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
        </Field>
        <Field label="Answer key" hint="Students see only their marks until this time. Leave blank to keep the key hidden.">
          <TextInput type="datetime-local" value={answersAt} onChange={(e) => setAnswersAt(e.target.value)} />
        </Field>
        <div className="flex flex-wrap items-end gap-2">
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => {
              const now = isoToIstLocal(new Date().toISOString());
              setAnswersAt(now);
              void save(now);
            }}
          >
            Publish answers now
          </Button>
          <Button
            variant="ghost"
            disabled={busy || !answersAt}
            onClick={() => {
              setAnswersAt("");
              void save("");
            }}
          >
            Hide answers
          </Button>
        </div>
      </div>
      <section className="rounded-lg border border-line bg-card p-4">
        <h2 className="font-semibold text-navy">On this paper ({picked.length})</h2>
        {attemptCount > 0 ? (
          <p className="mt-1 text-sm text-warn">
            {attemptCount} students have started. The question list is locked unless you clear attempts.
          </p>
        ) : null}
        <ol className="mt-3 space-y-2">
          {picked.map((id, index) => {
            const q = bank.find((item) => item.id === id);
            return (
              <li key={id} className="flex items-center justify-between gap-2 text-sm">
                <span>
                  <span className="font-semibold text-navy">{index + 1}. {id}</span> {q ? q.promptEn.slice(0, 80) : ""}
                  {cancelled.includes(id) ? <span className="text-muted"> · Not counted</span> : ""}
                </span>
                <span className="flex gap-1">
                  <Button variant="ghost" onClick={() => move(id, -1)}>Up</Button>
                  <Button variant="ghost" onClick={() => move(id, 1)}>Down</Button>
                  <Button variant="ghost" onClick={() => setPicked(picked.filter((item) => item !== id))}>Remove</Button>
                  {!isNew ? (
                    <Button variant="ghost" className="px-3" disabled={busy || cancelled.includes(id)} onClick={() => cancelQuestion(id)}>
                      Don't count
                    </Button>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ol>
      </section>
      <section>
        <Field label="Add a published question">
          <TextInput value={search} placeholder="Search" onChange={(e) => setSearch(e.target.value)} />
        </Field>
        <div className="mt-2 max-h-[36rem] space-y-4 overflow-auto">
          {sections.map((section) => (
            <div key={section.label}>
              <h3 className="sticky top-0 bg-paper px-1 py-1 text-sm font-semibold text-navy">{section.label}</h3>
              <ul className="space-y-1">
                {section.items.map((q) => (
                  <li key={q.id}>
                    <button
                      type="button"
                      onClick={() => setPicked([...picked, q.id])}
                      className="flex w-full min-h-11 items-center justify-between rounded-md border border-line bg-card px-3 text-left text-sm"
                    >
                      <span>
                        <span className="font-semibold text-navy">{q.id}</span> {q.promptEn.replace(/\s+/g, " ").slice(0, 90)}
                      </span>
                      <span className="text-xs text-muted">{q.appearOn ? formatDay(q.appearOn) : ""}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} onClick={() => void save()}>
          {busy ? "Saving…" : status === "published" ? "Publish paper" : "Save paper"}
        </Button>
        {!isNew ? (
          <Link to="/preview/$examId" params={{ examId }} className="inline-flex min-h-11 items-center rounded-md border border-line bg-card px-4 text-sm font-semibold text-navy">
            Check paper
          </Link>
        ) : null}
        {!isNew ? (
          <Button
            variant="danger"
            onClick={() => {
              if (!window.confirm("Clear every attempt and reopen this paper?")) return;
              clearExamAttempts({ data: Number(examId) })
                .then(() => {
                  setAttemptCount(0);
                  setStatus("published");
                })
                .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not clear attempts."));
            }}
          >
            Clear attempts and reopen
          </Button>
        ) : null}
      </div>
    </div>
  );
}
