import { useEffect, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ImageCropper } from "@/components/cropper";
import { Shell } from "@/components/shell";
import { Button, ErrorNote, Field, PageIntro, SelectInput, TextArea, TextInput } from "@/components/ui";
import { getQuestion, listSubjects, saveQuestion } from "@/lib/uss/api";
import { isRtlSubject } from "@/lib/uss/school";
import type { Difficulty, Medium, OptionKey, QuestionInput, SubjectRow } from "@/lib/uss/types";

export const Route = createFileRoute("/compose/$questionId")({
  validateSearch: (search: Record<string, unknown>): { subject?: number } => {
    const n = Number(search.subject);
    return Number.isInteger(n) && n > 0 ? { subject: n } : {};
  },
  component: ComposePage,
});

const EMPTY: QuestionInput = {
  subjectId: 0,
  optionCount: 4,
  correctOption: "A",
  promptMl: "",
  promptEn: "",
  options: ["A", "B", "C", "D"].map((key) => ({ key: key as OptionKey, textMl: "", textEn: "" })),
  explanationMl: "",
  explanationEn: "",
  difficulty: "medium",
  appearOn: "",
  status: "draft",
  imageAction: "keep",
  imageData: null,
};

function ComposePage() {
  const { questionId } = Route.useParams();
  const { subject } = Route.useSearch();
  return (
    <Shell allow={["TEACHER", "ADMIN"]}>
      {({ profile }) => (
        <Composer
          questionId={questionId}
          initialSubject={subject ?? 0}
          mayPublish={profile.mayPublish}
          subjectLock={profile.role === "TEACHER" ? profile.subjects.map((s) => s.id).join(",") : "*"}
        />
      )}
    </Shell>
  );
}

function Composer({
  questionId,
  initialSubject,
  mayPublish,
  subjectLock,
}: {
  questionId: string;
  initialSubject: number;
  mayPublish: boolean;
  subjectLock: string;
}) {
  const navigate = useNavigate();
  const [form, setForm] = useState<QuestionInput>(EMPTY);
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const [busy, setBusy] = useState(false);
  const isNew = questionId === "new";

  useEffect(() => {
    const stored = sessionStorage.getItem("uss-compose-notice");
    if (!stored) return;
    sessionStorage.removeItem("uss-compose-notice");
    setNotice(stored);
  }, []);

  useEffect(() => {
    if (!notice) return;
    noticeRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [notice]);

  useEffect(() => {
    listSubjects()
      .then((rows) => {
        const locked = subjectLock === "*" ? null : subjectLock.split(",").filter(Boolean).map(Number);
        const usable = locked ? rows.filter((s) => locked.includes(s.id)) : rows.filter((s) => s.active);
        setSubjects(usable);
        if (isNew && usable[0]) {
          const picked = usable.find((s) => s.id === initialSubject) ?? usable[0];
          setForm((f) => ({ ...f, subjectId: f.subjectId || picked.id }));
        }
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not load subjects."));
    if (isNew) return;
    getQuestion({ data: questionId })
      .then((q) => {
        setForm({
          id: q.id,
          subjectId: q.subjectId,
          optionCount: q.optionCount === 3 ? 3 : 4,
          correctOption: q.correctOption,
          promptMl: q.promptMl,
          promptEn: q.promptEn,
          options: ["A", "B", "C", "D"].slice(0, q.optionCount === 3 ? 3 : 4).map((key) => {
            const found = q.options.find((o) => o.key === key);
            return { key: key as OptionKey, textMl: found?.textMl ?? "", textEn: found?.textEn ?? "" };
          }),
          explanationMl: q.explanationMl,
          explanationEn: q.explanationEn,
          difficulty: q.difficulty,
          appearOn: q.appearOn ?? "",
          status: q.status === "published" ? "published" : q.status === "review" ? "review" : "draft",
          imageAction: "keep",
        });
        setImagePreview(q.imageData);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not open the question."));
  }, [questionId, isNew, subjectLock, initialSubject]);

  function patchOption(key: OptionKey, field: "textMl" | "textEn", value: string) {
    setForm((f) => ({
      ...f,
      options: f.options.map((o) => (o.key === key ? { ...o, [field]: value } : o)),
    }));
  }

  async function save(nextStatus: QuestionInput["status"]) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await saveQuestion({
        data: {
          ...form,
          appearOn: form.appearOn || null,
          status: nextStatus,
          subjectId: Number(form.subjectId),
        },
      });
      const next: QuestionInput["status"] =
        saved.status === "published" || saved.status === "review" ? saved.status : "draft";
      if (nextStatus === "draft") {
        setForm((f) => ({ ...f, id: saved.id, status: next, imageAction: "keep" }));
        setNotice("Draft saved. Press Publish to publish this question. ഡ്രാഫ്റ്റ് സേവ് ചെയ്തു. Publish അമർത്തി ചോദ്യം പ്രസിദ്ധീകരിക്കുക.");
        return;
      }
      const subjectId = Number(form.subjectId);
      setForm({
        ...EMPTY,
        subjectId,
        appearOn: form.appearOn,
        options: EMPTY.options.map((option) => ({ ...option })),
      });
      setImagePreview(null);
      setFile(null);
      const message =
        next === "published"
          ? "Published. The form is clear for the next question."
          : "Sent for approval. The form is clear for the next question.";
      setNotice(message);
      if (!isNew) {
        sessionStorage.setItem("uss-compose-notice", message);
        void navigate({ to: "/compose/$questionId", params: { questionId: "new" }, search: { subject: subjectId } });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  function copyAcross(from: "ml" | "en") {
    setForm((f) =>
      from === "en"
        ? {
            ...f,
            promptMl: f.promptEn,
            explanationMl: f.explanationEn,
            options: f.options.map((option) => ({ ...option, textMl: option.textEn })),
          }
        : {
            ...f,
            promptEn: f.promptMl,
            explanationEn: f.explanationMl,
            options: f.options.map((option) => ({ ...option, textEn: option.textMl })),
          },
    );
  }

  const keys = form.options.map((o) => o.key);
  const chosen = subjects.find((subject) => subject.id === Number(form.subjectId));
  const rtl = chosen ? isRtlSubject(chosen.code, chosen.nameEn) : false;

  return (
    <div className="space-y-5">
      <PageIntro kicker={isNew ? "New question" : form.id} title="One question, two languages" />
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Subject">
          <SelectInput
            value={form.subjectId || ""}
            onChange={(e) => setForm({ ...form, subjectId: Number(e.target.value) })}
          >
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nameEn}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label="Difficulty">
          <SelectInput
            value={form.difficulty}
            onChange={(e) => setForm({ ...form, difficulty: e.target.value as Difficulty })}
          >
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </SelectInput>
        </Field>
        <Field label="Show on date" hint="A hint for the administrator. The daily schedule decides what students see.">
          <TextInput type="date" value={form.appearOn ?? ""} onChange={(e) => setForm({ ...form, appearOn: e.target.value })} />
        </Field>
        <Field label="Options">
          <SelectInput
            value={form.optionCount}
            onChange={(e) => {
              const optionCount = Number(e.target.value) === 3 ? 3 : 4;
              const options = ["A", "B", "C", "D"].slice(0, optionCount).map((key) => {
                const found = form.options.find((o) => o.key === key);
                return { key: key as OptionKey, textMl: found?.textMl ?? "", textEn: found?.textEn ?? "" };
              });
              const correct = options.some((o) => o.key === form.correctOption) ? form.correctOption : "A";
              setForm({ ...form, optionCount, options, correctOption: correct });
            }}
          >
            <option value={4}>A B C D</option>
            <option value={3}>A B C</option>
          </SelectInput>
        </Field>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_auto_1fr]">
        <LanguagePane
          title="മലയാളം"
          medium="ml"
          rtl={rtl}
          prompt={form.promptMl}
          onPrompt={(promptMl) => setForm({ ...form, promptMl })}
          options={form.options}
          field="textMl"
          onOption={patchOption}
          explanation={form.explanationMl}
          onExplanation={(explanationMl) => setForm({ ...form, explanationMl })}
        />
        <div className="flex flex-row items-center justify-center gap-2 lg:flex-col lg:pt-24">
          <Button variant="secondary" onClick={() => copyAcross("en")}>
            Copy ←
          </Button>
          <Button variant="secondary" onClick={() => copyAcross("ml")}>
            Copy →
          </Button>
        </div>
        <LanguagePane
          title="English"
          medium="en"
          rtl={rtl}
          prompt={form.promptEn}
          onPrompt={(promptEn) => setForm({ ...form, promptEn })}
          options={form.options}
          field="textEn"
          onOption={patchOption}
          explanation={form.explanationEn}
          onExplanation={(explanationEn) => setForm({ ...form, explanationEn })}
        />
      </div>

      <fieldset className="rounded-lg border border-line bg-card p-4">
        <legend className="px-1 text-sm font-semibold text-navy">Correct answer</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {keys.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setForm({ ...form, correctOption: key })}
              className={
                form.correctOption === key
                  ? "min-h-11 min-w-14 rounded-md bg-navy px-4 text-sm font-semibold text-on-navy"
                  : "min-h-11 min-w-14 rounded-md border border-line bg-card px-4 text-sm font-semibold text-navy"
              }
            >
              {key}
            </button>
          ))}
        </div>
      </fieldset>

      <section className="rounded-lg border border-line bg-card p-4">
        <h2 className="text-sm font-semibold text-navy">Figure</h2>
        <p className="mt-1 text-xs text-muted">Upload from the gallery or camera, then crop the diagram you need.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-md border border-line bg-card px-4 text-sm font-semibold">
            Choose image
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                const next = e.target.files?.[0];
                if (next) setFile(next);
                e.target.value = "";
              }}
            />
          </label>
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-md border border-line bg-card px-4 text-sm font-semibold">
            Camera
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(e) => {
                const next = e.target.files?.[0];
                if (next) setFile(next);
                e.target.value = "";
              }}
            />
          </label>
          {imagePreview ? (
            <Button
              variant="ghost"
              onClick={() => {
                setImagePreview(null);
                setForm({ ...form, imageAction: "clear", imageData: null });
              }}
            >
              Remove image
            </Button>
          ) : null}
        </div>
        {file ? (
          <div className="mt-4">
            <ImageCropper
              file={file}
              onCancel={() => setFile(null)}
              onUse={(dataUrl) => {
                setImagePreview(dataUrl);
                setForm({ ...form, imageAction: "set", imageData: dataUrl });
                setFile(null);
              }}
            />
          </div>
        ) : imagePreview ? (
          <img src={imagePreview} alt="Cropped figure" className="mt-4 max-h-72 rounded-md border border-line object-contain" />
        ) : null}
      </section>

      {notice ? (
        <p ref={noticeRef} className="rounded-md border border-navy bg-sky px-4 py-3 text-base font-semibold text-navy">
          {notice}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} onClick={() => void save("draft")}>
          Save draft
        </Button>
        <Button variant="secondary" disabled={busy} onClick={() => void save("published")}>
          {mayPublish ? "Publish" : "Send for approval"}
        </Button>
      </div>
    </div>
  );
}

function LanguagePane({
  title,
  medium,
  rtl,
  prompt,
  onPrompt,
  options,
  field,
  onOption,
  explanation,
  onExplanation,
}: {
  title: string;
  medium: Medium;
  rtl: boolean;
  prompt: string;
  onPrompt: (value: string) => void;
  options: QuestionInput["options"];
  field: "textMl" | "textEn";
  onOption: (key: OptionKey, field: "textMl" | "textEn", value: string) => void;
  explanation: string;
  onExplanation: (value: string) => void;
}) {
  const dir = rtl ? "rtl" : "ltr";
  const script = rtl ? "font-ar text-start" : medium === "ml" ? "font-ml" : "";
  return (
    <section className="space-y-3 rounded-lg border border-line bg-card p-4" dir={dir}>
      <h2 className={`text-lg font-semibold text-navy ${medium === "ml" && !rtl ? "font-ml" : ""}`}>{title}</h2>
      <Field label="Question" hint="Press Enter for the next line. A poem, a paragraph, and the question number stay in this box.">
        <TextArea lang={rtl ? "ar" : medium} dir={dir} rows={12} className={`${script} min-h-64`} value={prompt} onChange={(e) => onPrompt(e.target.value)} />
      </Field>
      {options.map((option) => (
        <Field key={option.key} label={`Option ${option.key}`}>
          <TextInput
            lang={rtl ? "ar" : medium}
            dir={dir}
            className={script}
            value={option[field]}
            onChange={(e) => onOption(option.key, field, e.target.value)}
          />
        </Field>
      ))}
      <Field label="Explanation" hint="Shown only after answers are allowed.">
        <TextArea
          lang={rtl ? "ar" : medium}
          dir={dir}
          className={script}
          value={explanation}
          onChange={(e) => onExplanation(e.target.value)}
        />
      </Field>
    </section>
  );
}
