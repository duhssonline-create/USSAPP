import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Figure } from "@/components/figure";
import { MathText } from "@/components/math-text";
import { Shell } from "@/components/shell";
import { EmptyNote, Field, PageIntro, SelectInput, TextInput } from "@/components/ui";
import { listCheckQuestions } from "@/lib/uss/api";
import { todayIst } from "@/lib/uss/school";
import type { CheckQuestion, Medium, SubjectRef } from "@/lib/uss/types";

export const Route = createFileRoute("/check")({ component: CheckPage });

function CheckPage() {
  return (
    <Shell allow={["TEACHER"]}>
      {({ profile }) => <Checker subjects={profile.subjects} />}
    </Shell>
  );
}

function Checker({ subjects }: { subjects: SubjectRef[] }) {
  const [subjectId, setSubjectId] = useState(subjects[0] ? String(subjects[0].id) : "");
  const [day, setDay] = useState(todayIst());
  const [view, setView] = useState<Medium>("en");
  const [rows, setRows] = useState<CheckQuestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!subjectId || !day) return;
    setError(null);
    listCheckQuestions({ data: { subjectId: Number(subjectId), appearOn: day } })
      .then(setRows)
      .catch((e: unknown) => {
        setRows([]);
        setError(e instanceof Error ? e.message : "Could not load questions.");
      });
  }, [subjectId, day]);

  const chosen = subjects.find((subject) => subject.id === Number(subjectId));

  return (
    <div className="space-y-4">
      <PageIntro
        kicker="Check questions"
        title={chosen ? chosen.nameEn : "Subject and date"}
        lede="Pick a subject and a date. Switch the medium to read the same questions in English or Malayalam."
      />
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Subject">
          <SelectInput value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="max-w-56">
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.nameEn}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label="Date">
          <TextInput type="date" value={day} onChange={(e) => setDay(e.target.value)} className="max-w-44" />
        </Field>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setView("en")}
            className={view === "en" ? "min-h-11 rounded-md bg-navy px-4 text-sm font-semibold text-on-navy" : "min-h-11 rounded-md border border-line bg-card px-4 text-sm font-semibold text-navy"}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setView("ml")}
            className={view === "ml" ? "font-ml min-h-11 rounded-md bg-navy px-4 text-sm font-semibold text-on-navy" : "font-ml min-h-11 rounded-md border border-line bg-card px-4 text-sm font-semibold text-navy"}
          >
            മലയാളം
          </button>
        </div>
      </div>
      {error ? <p className="text-sm text-bad">{error}</p> : null}
      {!rows ? <div className="h-32 animate-pulse rounded-lg bg-card" /> : null}
      {rows && rows.length === 0 ? <EmptyNote>No questions for this subject on this date.</EmptyNote> : null}
      <ol className="space-y-3">
        {rows?.map((row, index) => {
          const prompt = view === "ml" ? row.promptMl || row.promptEn : row.promptEn || row.promptMl;
          return (
            <li key={row.id} className="rounded-lg border border-line bg-card p-4">
              <p className="text-xs font-semibold text-sky-2">{row.id}</p>
              <div dir={row.rtl ? "rtl" : "ltr"} className={`mt-2 text-lg leading-relaxed whitespace-pre-line text-ink ${row.rtl ? "font-ar text-start" : view === "ml" ? "font-ml" : ""}`}>
                <MathText text={`${index + 1}. ${prompt || "No text yet."}`} />
              </div>
              {row.hasImage ? <Figure questionId={row.id} /> : null}
              <ul className="mt-3 space-y-2">
                {row.options.map((option) => {
                  const text = view === "ml" ? option.textMl || option.textEn : option.textEn || option.textMl;
                  const correct = option.key === row.correctOption;
                  return (
                    <li
                      key={option.key}
                      className={`flex items-start gap-3 rounded-md border px-3 py-2 ${correct ? "border-navy bg-sky" : "border-line"}`}
                      dir={row.rtl ? "rtl" : "ltr"}
                    >
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-navy text-sm font-semibold text-on-navy">
                        {option.key}
                      </span>
                      <span className={`min-w-0 flex-1 pt-1 text-start whitespace-pre-line ${row.rtl ? "font-ar" : view === "ml" ? "font-ml" : ""}`}>
                        <MathText text={text} />
                        {correct ? " · correct" : ""}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
