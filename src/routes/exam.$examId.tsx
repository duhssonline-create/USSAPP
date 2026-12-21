import { useEffect, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Figure } from "@/components/figure";
import { MathText } from "@/components/math-text";
import { Shell } from "@/components/shell";
import { Button, ErrorNote } from "@/components/ui";
import { examLanguageChoice, openAttempt, saveAnswer, setMyMedium, submitAttempt } from "@/lib/uss/api";
import { formatDay } from "@/lib/uss/school";
import type { AttemptPaper, Medium, OptionKey } from "@/lib/uss/types";

function mediumLabel(medium: Medium) {
  return medium === "ml"
    ? { en: "Malayalam medium", ml: "മലയാളം മീഡിയം" }
    : { en: "English medium", ml: "ഇംഗ്ലീഷ് മീഡിയം" };
}

function StartConfirm({
  medium,
  language,
  busy,
  error,
  onBack,
  onStart,
}: {
  medium: Medium;
  language: { nameEn: string; nameMl: string } | null;
  busy: boolean;
  error: string | null;
  onBack: () => void;
  onStart: () => void;
}) {
  const named = mediumLabel(medium);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onBack]);
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-navy/45 p-4 sm:items-center"
      role="presentation"
      onClick={onBack}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="start-confirm-title"
        className="w-full max-w-md rounded-lg border border-line bg-card p-5 shadow-lg"
        onClick={(event) => event.stopPropagation()}
      >
        <p className="text-xs font-semibold tracking-[0.16em] text-sky-2 uppercase">Before you start</p>
        <h2 id="start-confirm-title" className="mt-2 text-2xl font-semibold text-navy">
          Confirm and start
        </h2>
        <p className="font-ml mt-1 text-lg text-navy">ഉറപ്പാക്കി തുടങ്ങുക</p>
        <dl className="mt-4 space-y-3">
          <div className="rounded-md bg-paper px-3 py-3">
            <dt className="text-xs font-semibold tracking-wide text-muted uppercase">Medium · മീഡിയം</dt>
            <dd className="mt-1 text-lg font-semibold text-navy">{named.en}</dd>
            <dd className="font-ml text-sm text-navy">{named.ml}</dd>
          </div>
          <div className="rounded-md bg-paper px-3 py-3">
            <dt className="text-xs font-semibold tracking-wide text-muted uppercase">First language · ഒന്നാം ഭാഷ</dt>
            {language ? (
              <>
                <dd className="mt-1 text-lg font-semibold text-navy">{language.nameEn}</dd>
                <dd className="font-ml text-sm text-navy">{language.nameMl}</dd>
              </>
            ) : (
              <>
                <dd className="mt-1 text-lg font-semibold text-navy">Not on this paper</dd>
                <dd className="font-ml text-sm text-navy">ഈ പേപ്പറിൽ ഒന്നാം ഭാഷ ഇല്ല</dd>
              </>
            )}
          </div>
        </dl>
        <p className="mt-4 text-sm text-muted">After you start, the medium and first language cannot be changed.</p>
        <p className="font-ml mt-1 text-sm text-muted">തുടങ്ങിയ ശേഷം മീഡിയവും ഒന്നാം ഭാഷയും മാറ്റാൻ കഴിയില്ല.</p>
        {error ? (
          <div className="mt-3">
            <ErrorNote>{error}</ErrorNote>
          </div>
        ) : null}
        <div className="mt-5 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={onBack} disabled={busy}>
            Change · മാറ്റുക
          </Button>
          <Button autoFocus onClick={onStart} disabled={busy}>
            {busy ? "Starting…" : "Start exam · പരീക്ഷ തുടങ്ങുക"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export const Route = createFileRoute("/exam/$examId")({ component: ExamPage });

function ExamPage() {
  const { examId } = Route.useParams();
  return (
    <Shell allow={["STUDENT"]}>
      {({ profile }) => <Paper examId={Number(examId)} medium={profile.medium} />}
    </Shell>
  );
}

function Paper({ examId, medium }: { examId: number; medium: Medium }) {
  const navigate = useNavigate();
  const [paper, setPaper] = useState<AttemptPaper | null>(null);
  const [needMedium, setNeedMedium] = useState(false);
  const [mediumPick, setMediumPick] = useState<Medium | null>(null);
  const [languagePick, setLanguagePick] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [alreadyStarted, setAlreadyStarted] = useState(false);
  const [languages, setLanguages] = useState<{ code: string; nameEn: string; nameMl: string }[] | null>(null);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string | null>>({});
  const [error, setError] = useState<string | null>(null);
  const [review, setReview] = useState(false);
  const [sure, setSure] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const skew = useRef(0);
  const submitting = useRef(false);

  useEffect(() => {
    let cancel = false;
    examLanguageChoice({ data: examId })
      .then((choice) => {
        if (cancel) return;
        if (choice.submitted) {
          if (choice.attemptId) {
            void navigate({ to: "/result/$attemptId", params: { attemptId: String(choice.attemptId) } });
          } else {
            setError("You have already submitted this examination.");
          }
          return;
        }
        if (!choice.started) {
          setNeedMedium(true);
          setLanguages(choice.options);
          return;
        }
        if (choice.options.length > 0 && !choice.chosen) {
          setLanguages(choice.options);
          setMediumPick(choice.medium === "ml" || choice.medium === "en" ? choice.medium : medium);
          setAlreadyStarted(true);
          return;
        }
        return openAttempt({ data: { examId, languageCode: choice.chosen } }).then((next) => {
          if (cancel) return;
          if (next.submitted) {
            void navigate({ to: "/result/$attemptId", params: { attemptId: String(next.attemptId) } });
            return;
          }
          setPaper(next);
          setAnswers(next.answers);
          skew.current = new Date(next.serverNow).getTime() - Date.now();
        });
      })
      .catch((e: unknown) => {
        const message = e instanceof Error ? e.message : "Could not open the paper.";
        if (!cancel) setError(message);
      });
    return () => {
      cancel = true;
    };
  }, [examId, navigate]);

  useEffect(() => {
    if (!paper) return;
    const block = (event: Event) => {
      event.preventDefault();
    };
    const onKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && ["c", "v", "x"].includes(key)) {
        event.preventDefault();
      }
    };
    document.addEventListener("copy", block);
    document.addEventListener("cut", block);
    document.addEventListener("paste", block);
    document.addEventListener("selectstart", block);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("copy", block);
      document.removeEventListener("cut", block);
      document.removeEventListener("paste", block);
      document.removeEventListener("selectstart", block);
      document.removeEventListener("keydown", onKey);
    };
  }, [paper]);

  function openPaper(nextMedium: Medium, languageCode: string) {
    setBusy(true);
    setError(null);
    const load = () =>
      openAttempt({ data: { examId, languageCode, medium: nextMedium } }).then((next) => {
        if (next.submitted) {
          void navigate({ to: "/result/$attemptId", params: { attemptId: String(next.attemptId) } });
          return;
        }
        setConfirm(false);
        setLanguages(null);
        setPaper(next);
        setAnswers(next.answers);
        skew.current = new Date(next.serverNow).getTime() - Date.now();
      });
    const run = alreadyStarted ? load() : setMyMedium({ data: nextMedium }).then(load);
    run
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not open the paper."))
      .finally(() => setBusy(false));
  }

  function chooseMedium(next: Medium) {
    setError(null);
    setMediumPick(next);
    if (languages && languages.length > 0) {
      setNeedMedium(false);
      return;
    }
    setConfirm(true);
  }

  function chooseLanguage(code: string) {
    setError(null);
    setLanguagePick(code);
    setConfirm(true);
  }

  useEffect(() => {
    if (!paper) return;
    const tick = () => {
      const remain = new Date(paper.deadlineAt).getTime() - (Date.now() + skew.current);
      setLeft(Math.max(0, remain));
      if (remain <= 0) void finish(true);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [paper]);

  async function choose(questionId: string, option: OptionKey | null) {
    if (!paper) return;
    setAnswers((prev) => ({ ...prev, [questionId]: option }));
    try {
      const clock = await saveAnswer({ data: { attemptId: paper.attemptId, questionId, option } });
      skew.current = new Date(clock.serverNow).getTime() - Date.now();
      setPaper((prev) => (prev ? { ...prev, deadlineAt: clock.deadlineAt } : prev));
    } catch (e) {
      const message = e instanceof Error ? e.message : "Could not save that answer.";
      setError(message);
      if (message.includes("Time is up") || message.includes("submitted")) {
        void navigate({ to: "/result/$attemptId", params: { attemptId: String(paper.attemptId) } });
      }
    }
  }

  async function finish(auto = false) {
    if (!paper || submitting.current) return;
    submitting.current = true;
    try {
      await submitAttempt({ data: { attemptId: paper.attemptId, auto } });
      window.location.assign(`/result/${paper.attemptId}`);
    } catch (e) {
      submitting.current = false;
      setError(e instanceof Error ? e.message : "Could not submit.");
    }
  }

  const pickedLanguage = languages?.find((item) => item.code === languagePick) ?? null;
  const confirmDialog =
    confirm && mediumPick ? (
      <StartConfirm
        medium={mediumPick}
        language={languages && languages.length > 0 ? pickedLanguage : null}
        busy={busy}
        error={error}
        onBack={() => setConfirm(false)}
        onStart={() => {
          if (languages && languages.length > 0 && !languagePick) return;
          openPaper(mediumPick, languagePick ?? "");
        }}
      />
    ) : null;

  if (needMedium && !paper) {
    return (
      <>
        <div className="mx-auto max-w-lg space-y-4">
          <div>
            <h1 className="text-3xl font-semibold text-navy">Choose your medium</h1>
            <p className="font-ml mt-2 text-lg text-navy">മീഡിയം തിരഞ്ഞെടുക്കുക</p>
            <p className="mt-2 text-sm text-muted">
              The whole paper uses this language. You will confirm it before the clock starts.
            </p>
            <p className="font-ml mt-1 text-sm text-muted">
              പേപ്പർ മുഴുവൻ ഈ ഭാഷയിലായിരിക്കും. ക്ലോക്ക് തുടങ്ങുന്നതിന് മുമ്പ് ഉറപ്പാക്കാം.
            </p>
          </div>
          <div className="grid gap-3">
            <button
              type="button"
              onClick={() => chooseMedium("ml")}
              className={
                mediumPick === "ml"
                  ? "rounded-lg border border-navy bg-sky px-4 py-5 text-left"
                  : "rounded-lg border border-line bg-card px-4 py-5 text-left hover:border-sky-2"
              }
            >
              <span className="font-ml block text-xl font-semibold text-navy">മലയാളം മീഡിയം</span>
              <span className="text-sm text-muted">Malayalam medium</span>
            </button>
            <button
              type="button"
              onClick={() => chooseMedium("en")}
              className={
                mediumPick === "en"
                  ? "rounded-lg border border-navy bg-sky px-4 py-5 text-left"
                  : "rounded-lg border border-line bg-card px-4 py-5 text-left hover:border-sky-2"
              }
            >
              <span className="block text-xl font-semibold text-navy">English medium</span>
              <span className="font-ml text-sm text-muted">ഇംഗ്ലീഷ് മീഡിയം</span>
            </button>
          </div>
          {error && !confirm ? <ErrorNote>{error}</ErrorNote> : null}
        </div>
        {confirmDialog}
      </>
    );
  }

  if (languages && languages.length > 0 && !paper) {
    return (
      <>
        <div className="mx-auto max-w-lg space-y-4">
          <div>
            <h1 className="text-3xl font-semibold text-navy">Choose your first language</h1>
            <p className="font-ml mt-2 text-lg text-navy">ഒന്നാം ഭാഷ തിരഞ്ഞെടുക്കുക</p>
            <p className="mt-2 text-sm text-muted">
              Only the language you choose is on your paper. The other optional languages are not marked.
            </p>
            <p className="font-ml mt-1 text-sm text-muted">
              തിരഞ്ഞെടുത്ത ഭാഷയിലെ ചോദ്യങ്ങൾ മാത്രമേ വരികയുള്ളൂ. മറ്റ് ഓപ്ഷണൽ ഭാഷകൾ മാർക്കിൽ വരില്ല.
            </p>
          </div>
          <div className="grid gap-3">
            {languages.map((language) => (
              <button
                key={language.code}
                type="button"
                onClick={() => chooseLanguage(language.code)}
                className={
                  languagePick === language.code
                    ? "rounded-lg border border-navy bg-sky px-4 py-4 text-left"
                    : "rounded-lg border border-line bg-card px-4 py-4 text-left hover:border-sky-2"
                }
              >
                <span className="block text-lg font-semibold text-navy">{language.nameEn}</span>
                <span className="font-ml text-sm text-muted">{language.nameMl}</span>
              </button>
            ))}
          </div>
          {!alreadyStarted ? (
            <button
              type="button"
              className="text-sm font-semibold text-navy underline"
              onClick={() => {
                setConfirm(false);
                setNeedMedium(true);
              }}
            >
              Change medium · മീഡിയം മാറ്റുക
            </button>
          ) : null}
          {error && !confirm ? <ErrorNote>{error}</ErrorNote> : null}
        </div>
        {confirmDialog}
      </>
    );
  }

  if (error && !paper) {
    return (
      <div className="space-y-3">
        <ErrorNote>{error}</ErrorNote>
        <Button onClick={() => window.location.assign("/student")}>Back to today</Button>
      </div>
    );
  }
  if (!paper || left == null) return <div className="h-64 animate-pulse rounded-lg bg-card" />;

  const question = paper.questions[index];
  const last = index >= paper.questions.length - 1;
  const unanswered = paper.questions.filter((q) => !answers[q.id]).length;
  const firstBlank = paper.questions.findIndex((q) => !answers[q.id]);
  const minutes = Math.floor(left / 60000);
  const seconds = Math.floor((left % 60000) / 1000);

  return (
    <div className="space-y-4 select-none" style={{ WebkitUserSelect: "none", WebkitTouchCallout: "none" }}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-[0.16em] text-sky-2 uppercase">{formatDay(paper.examDate)}</p>
          <h1 className="text-2xl font-semibold text-navy">{paper.title}</h1>
          <p className={`text-sm font-semibold text-sky-2 ${paper.medium === "ml" ? "font-ml" : ""}`}>
            {paper.medium === "ml" ? "മലയാളം മീഡിയം" : "English medium"}
          </p>
        </div>
        <p className={`rounded-md bg-navy px-4 py-2 text-lg font-semibold text-on-navy tabular-nums ${left < 60_000 ? "bg-bad" : ""}`}>
          {minutes}:{String(seconds).padStart(2, "0")}
        </p>
      </div>
      {error ? <ErrorNote>{error}</ErrorNote> : null}
      {review ? (
        <section className="rounded-lg border border-line bg-card p-5">
          <h2 className="text-xl font-semibold text-navy">Check before you submit</h2>
          <p className="mt-1 text-sm text-muted">
            {unanswered
              ? `${unanswered} still unanswered. Go back and answer them before you submit.`
              : "Every question has an answer. You can still go back and change one."}
          </p>
          {unanswered ? (
            <p className="font-ml mt-1 text-sm text-muted">
              {unanswered} ചോദ്യങ്ങൾക്ക് ഉത്തരം ഇല്ല. സമർപ്പിക്കുന്നതിന് മുമ്പ് അവയ്ക്ക് ഉത്തരമെഴുതുക.
            </p>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-2">
            {paper.questions.map((q, i) => (
              <button
                key={q.id}
                type="button"
                onClick={() => {
                  setIndex(i);
                  setReview(false);
                }}
                className={
                  answers[q.id]
                    ? "min-h-11 min-w-11 rounded-md bg-navy px-3 text-sm font-semibold text-on-navy"
                    : "min-h-11 min-w-11 rounded-md border border-bad px-3 text-sm font-semibold text-bad"
                }
              >
                {i + 1}
              </button>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setReview(false)}>
              Keep working
            </Button>
            {unanswered ? (
              <Button
                onClick={() => {
                  setIndex(Math.max(0, firstBlank));
                  setReview(false);
                  setSure(false);
                }}
              >
                Answer the rest
              </Button>
            ) : (
              <Button onClick={() => void finish(false)}>Submit paper</Button>
            )}
            {unanswered ? (
              sure ? (
                <Button variant="secondary" onClick={() => void finish(false)}>
                  Submit with {unanswered} blank
                </Button>
              ) : (
                <Button variant="secondary" onClick={() => setSure(true)}>
                  Submit anyway
                </Button>
              )
            ) : null}
          </div>
        </section>
      ) : (
        <article className="rounded-lg border border-line bg-card p-4 sm:p-6">
          <p className="text-sm font-semibold text-muted" dir="ltr">
            Question {question.number} of {paper.questions.length}
          </p>
          <div
            lang={question.rtl ? "ar" : paper.medium}
            dir={question.rtl ? "rtl" : "ltr"}
            className={`mt-3 text-lg leading-relaxed whitespace-pre-line text-ink ${question.rtl ? "font-ar text-start" : paper.medium === "ml" ? "font-ml" : ""}`}
          >
            <MathText text={question.prompt || "This question has no text yet."} />
          </div>
          {question.hasImage ? <Figure questionId={question.id} /> : null}
          <div className="mt-5 space-y-2">
            {question.options.map((option) => {
              const selected = answers[question.id] === option.key;
              return (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => void choose(question.id, option.key)}
                  className={
                    selected
                      ? `flex min-h-14 w-full items-start gap-3 rounded-md border border-navy bg-sky px-3 py-3`
                      : `flex min-h-14 w-full items-start gap-3 rounded-md border border-line bg-card px-3 py-3 hover:border-sky-2`
                  }
                  dir={question.rtl ? "rtl" : "ltr"}
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-navy text-sm font-semibold text-on-navy">
                    {option.key}
                  </span>
                  <span lang={question.rtl ? "ar" : paper.medium} className={`min-w-0 flex-1 pt-1 text-start text-base whitespace-pre-line ${question.rtl ? "font-ar" : paper.medium === "ml" ? "font-ml" : ""}`}>
                    <MathText text={option.text} />
                  </span>
                </button>
              );
            })}
          </div>
          {answers[question.id] ? (
            <button
              type="button"
              onClick={() => void choose(question.id, null)}
              className="mt-3 text-sm font-semibold text-navy underline"
            >
              Remove this answer
              <span className="font-ml"> · ഉത്തരം നീക്കുക</span>
            </button>
          ) : null}
        </article>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <Button variant="secondary" disabled={index === 0 || review} onClick={() => setIndex((n) => Math.max(0, n - 1))}>
            Previous
          </Button>
          <Button
            variant="secondary"
            disabled={index >= paper.questions.length - 1 || review}
            onClick={() => setIndex((n) => Math.min(paper.questions.length - 1, n + 1))}
          >
            Next
          </Button>
        </div>
      </div>
      {!review ? (
        <div className="flex flex-wrap gap-2">
          {paper.questions.map((q, i) => (
            <button
              key={q.id}
              type="button"
              onClick={() => setIndex(i)}
              className={
                i === index
                  ? "min-h-11 min-w-11 rounded-md bg-sky-2 px-2 text-sm font-semibold text-on-navy"
                  : answers[q.id]
                    ? "min-h-11 min-w-11 rounded-md bg-navy px-2 text-sm font-semibold text-on-navy"
                    : "min-h-11 min-w-11 rounded-md border border-line bg-card px-2 text-sm font-semibold text-muted"
              }
            >
              {i + 1}
            </button>
          ))}
        </div>
      ) : null}
      {!review && last ? (
        <Button onClick={() => { setSure(false); setReview(true); }}>Review and submit</Button>
      ) : null}
    </div>
  );
}
