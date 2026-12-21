import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql, type Sql } from "@/lib/db";
import {
  addDays,
  assertUsername,
  isOptionKey,
  istLocalToIso,
  schoolEmail,
  isRtlSubject,
  todayIst,
} from "@/lib/uss/school";
import { SCHOOL_ROSTER } from "@/lib/uss/roster";
import type {
  AdminOverview,
  Announcement,
  AttemptPaper,
  AttemptResult,
  AuditRow,
  CheckQuestion,
  Difficulty,
  ExamDetail,
  ExamInput,
  ExamStatus,
  ExamSummary,
  Medium,
  OptionKey,
  Person,
  Profile,
  QuestionDetail,
  QuestionInput,
  QuestionListItem,
  QuestionStatus,
  PreviewPaper,
  WrittenPaper,
  ReportBundle,
  RevealMode,
  Role,
  SchoolMeta,
  SessionDesk,
  Settings,
  StudentHome,
  StudentLogin,
  StudentPerf,
  SubjectPerf,
  SubjectRow,
} from "@/lib/uss/types";

const KEYS: OptionKey[] = ["A", "B", "C", "D"];

function asIso(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function asDay(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v);
  return s ? s.slice(0, 10) : null;
}

function asNum(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function errText(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (e && typeof e === "object" && "message" in e) return String((e as { message: unknown }).message);
  return "Something went wrong.";
}

function isUnique(e: unknown): boolean {
  const t = errText(e).toLowerCase();
  return t.includes("unique") || t.includes("duplicate") || t.includes("23505");
}

type ProfileRow = {
  user_id: string;
  role: Role;
  username: string;
  full_name: string;
  class_name?: string;
  medium: Medium;
  active: boolean;
};

type SettingsRow = {
  school_name: string;
  marks_per_correct: unknown;
  negative_mark: unknown;
  leaderboard_enabled: boolean;
  default_duration_minutes: number;
  teachers_may_publish: boolean;
};

async function readSettings(sql: Sql): Promise<Settings> {
  const rows = await sql<SettingsRow>`
    select school_name, marks_per_correct, negative_mark, leaderboard_enabled,
           default_duration_minutes, teachers_may_publish
    from application_settings where id = 1
  `;
  const row = rows[0];
  if (!row) {
    return {
      schoolName: "USS Daily Training — Class 7",
      marksPerCorrect: 1,
      negativeMark: 0,
      leaderboardEnabled: true,
      defaultDurationMinutes: 15,
      teachersMayPublish: true,
    };
  }
  return {
    schoolName: row.school_name,
    marksPerCorrect: asNum(row.marks_per_correct),
    negativeMark: asNum(row.negative_mark),
    leaderboardEnabled: Boolean(row.leaderboard_enabled),
    defaultDurationMinutes: row.default_duration_minutes,
    teachersMayPublish: Boolean(row.teachers_may_publish),
  };
}

async function audit(
  sql: Sql,
  actor: string | null,
  action: string,
  entity: string,
  entityId: string,
  detail: string,
) {
  await sql`
    insert into audit_logs (actor_user_id, action, entity, entity_id, detail)
    values (${actor}, ${action}, ${entity}, ${entityId}, ${detail})
  `;
}

async function loadProfileRow(sql: Sql, userId: string): Promise<ProfileRow | null> {
  const rows = await sql<ProfileRow>`
    select user_id, role, username, full_name, medium, active
    from profiles where user_id = ${userId}
  `;
  return rows[0] ?? null;
}

async function subjectRefs(sql: Sql, userId: string) {
  return sql<{ id: number; code: string; name_en: string; name_ml: string; kind: string }>`
    select s.id, s.code, s.name_en, s.name_ml, s.kind
    from teacher_subjects ts
    join subjects s on s.id = ts.subject_id
    where ts.teacher_user_id = ${userId}
    order by s.sort_order, s.id
  `;
}

function mapSubjects(
  rows: { id: number; code: string; name_en: string; name_ml: string; kind: string }[],
) {
  return rows.map((s) => ({
    id: s.id,
    code: s.code,
    nameEn: s.name_en,
    nameMl: s.name_ml,
    kind: s.kind,
  }));
}

async function toProfile(sql: Sql, row: ProfileRow, settings: Settings): Promise<Profile> {
  const subjects = row.role === "TEACHER" ? mapSubjects(await subjectRefs(sql, row.user_id)) : [];
  return {
    userId: row.user_id,
    role: row.role,
    username: row.username,
    fullName: row.full_name,
    medium: row.medium,
    active: row.active,
    mayPublish: row.role === "ADMIN" || (row.role === "TEACHER" && settings.teachersMayPublish),
    subjects,
  };
}

async function requireActive(sql: Sql, userId: string, roles?: Role[]): Promise<ProfileRow> {
  const row = await loadProfileRow(sql, userId);
  if (!row) throw new Error("This account is not enrolled. Ask the school administrator.");
  if (!row.active) throw new Error("This account is inactive. Ask the school administrator.");
  if (roles && !roles.includes(row.role)) throw new Error("You do not have permission to do that.");
  return row;
}

async function activeAnnouncements(sql: Sql): Promise<Announcement[]> {
  const rows = await sql<{ id: number; title: string; body: string; active: boolean; created_at: unknown }>`
    select id, title, body, active, created_at
    from announcements
    where active = true
    order by created_at desc
    limit 3
  `;
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    body: r.body,
    active: r.active,
    createdAt: asIso(r.created_at) ?? "",
  }));
}

function assertPassword(password: string) {
  if (password.length < 8 || password.length > 64) {
    throw new Error("Password must be 8–64 characters.");
  }
}

const STUDENT_PASSWORD = "password";
const TEST_USERNAME = "test";

function asciiSlug(raw: string): string {
  return raw
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 16);
}

async function ensureClassColumn(sql: Sql) {
  await sql`alter table profiles add column if not exists class_name text not null default ''`;
}

async function nextStudentUsername(sql: Sql, fullName: string, className: string): Promise<string> {
  const nameBit = asciiSlug(fullName);
  const classBit = asciiSlug(className);
  let stem = `${nameBit}${classBit}`.slice(0, 24);
  if (stem.length < 3) stem = `stu${classBit || "7"}`.slice(0, 24);
  const rows = await sql<{ username: string }>`select username from profiles`;
  const taken = new Set(rows.map((row) => row.username));
  if (!taken.has(stem)) return stem;
  for (let n = 2; n < 100; n += 1) {
    const candidate = `${stem}${n}`.slice(0, 32);
    if (!taken.has(candidate)) return candidate;
  }
  throw new Error("Could not make a username. Try a shorter class.");
}

let purgedFor: string | null = null;
let rosterReady: Promise<void> | null = null;
let teacherReady: Promise<void> | null = null;
let adminReady: Promise<void> | null = null;

function ensureTeacher(sql: Sql) {
  if (!teacherReady) {
    teacherReady = ensureSharedTeacher(sql).catch((error) => {
      teacherReady = null;
      throw error;
    });
  }
  return teacherReady;
}

function ensureAdmin(sql: Sql) {
  if (!adminReady) {
    adminReady = ensureSharedAdmin(sql).catch((error) => {
      adminReady = null;
      throw error;
    });
  }
  return adminReady;
}

async function purgeEndedQuestions(sql: Sql) {
  const today = todayIst();
  if (purgedFor === today) return;
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const old = await sql<{ id: string }>`
    select q.id
    from questions q
    where q.status = 'published'
      and q.published_at is not null
      and q.published_at < ${cutoff}
      and not exists (
        select 1
        from daily_exam_questions deq
        join daily_exams e on e.id = deq.exam_id
        where deq.question_id = q.id and e.exam_date >= ${today}::date
      )
  `;
  for (const row of old) {
    await sql`delete from student_answers where question_id = ${row.id}`;
    await sql`delete from daily_exam_questions where question_id = ${row.id}`;
    await sql`delete from questions where id = ${row.id}`;
  }
  purgedFor = today;
}

async function seedSchoolRoster(sql: Sql) {
  await ensureClassColumn(sql);
  const skipped = await sql<{ full_name: string; class_name: string }>`
    select full_name, class_name from roster_skipped
  `;
  const skip = new Set(skipped.map((row) => `${row.full_name}|${row.class_name ?? ""}`));
  const existing = await sql<{ full_name: string; class_name: string }>`
    select full_name, class_name from profiles where role = 'STUDENT'
  `;
  const have = new Set(existing.map((row) => `${row.full_name}|${row.class_name}`));
  for (const student of SCHOOL_ROSTER) {
    const key = `${student.fullName}|${student.className}`;
    if (have.has(key) || skip.has(key)) continue;
    const id = crypto.randomUUID();
    const username = await nextStudentUsername(sql, student.fullName, student.className);
    const email = schoolEmail(username);
    await sql`
      insert into "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
      values (${id}, ${student.fullName}, ${email}, true, now(), now())
    `;
    await upsertCredential(sql, id, STUDENT_PASSWORD);
    await sql`
      insert into profiles (user_id, role, username, full_name, class_name, medium)
      values (${id}, 'STUDENT', ${username}, ${student.fullName}, ${student.className}, 'en')
    `;
    have.add(`${student.fullName}|${student.className}`);
  }
  await sql`
    update application_settings
    set school_name = 'D.U.H.S.S. THOOTHA'
    where id = 1 and school_name = 'USS Daily Training — Class 7'
  `;
  await ensureSharedTeacher(sql);
  await ensureTestStudent(sql);
}

async function ensureSharedTeacher(sql: Sql) {
  const email = schoolEmail("teacher");
  const found = await sql<{ user_id: string }>`
    select user_id from profiles where username = 'teacher' limit 1
  `;
  let userId = found[0]?.user_id ?? null;
  if (!userId) {
    const existingUser = await sql<{ id: string }>`select id from "user" where email = ${email} limit 1`;
    userId = existingUser[0]?.id ?? crypto.randomUUID();
    if (!existingUser[0]) {
      await sql`
        insert into "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
        values (${userId}, 'Teacher', ${email}, true, now(), now())
      `;
    }
    await sql`
      insert into profiles (user_id, role, username, full_name, class_name, medium, active)
      values (${userId}, 'TEACHER', 'teacher', 'Teacher', '', 'en', true)
      on conflict (user_id) do update
      set role = 'TEACHER', username = 'teacher', full_name = 'Teacher', active = true
    `;
  } else {
    await sql`
      update profiles
      set role = 'TEACHER', full_name = 'Teacher', active = true
      where user_id = ${userId}
    `;
  }
  await upsertCredential(sql, userId, "1234");
  await sql`
    insert into teacher_subjects (teacher_user_id, subject_id)
    select ${userId}, id from subjects where active = true
    on conflict do nothing
  `;
}

async function ensureTestStudent(sql: Sql) {
  const email = schoolEmail(TEST_USERNAME);
  const found = await sql<{ user_id: string }>`
    select user_id from profiles where username = ${TEST_USERNAME} limit 1
  `;
  let userId = found[0]?.user_id ?? null;
  if (!userId) {
    const existingUser = await sql<{ id: string }>`select id from "user" where email = ${email} limit 1`;
    userId = existingUser[0]?.id ?? crypto.randomUUID();
    if (!existingUser[0]) {
      await sql`
        insert into "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
        values (${userId}, 'Test', ${email}, true, now(), now())
      `;
    }
    await sql`
      insert into profiles (user_id, role, username, full_name, class_name, medium, active)
      values (${userId}, 'STUDENT', ${TEST_USERNAME}, 'Test', '7', 'en', true)
      on conflict (user_id) do update
      set role = 'STUDENT', username = ${TEST_USERNAME}, full_name = 'Test', class_name = '7', active = true
    `;
  } else {
    await sql`
      update profiles
      set role = 'STUDENT', full_name = 'Test', class_name = '7', active = true
      where user_id = ${userId}
    `;
  }
  await upsertCredential(sql, userId, "test");
}

async function ensureSharedAdmin(sql: Sql) {
  const email = schoolEmail("admin");
  const admins = await sql<{ user_id: string }>`
    select user_id from profiles where role = 'ADMIN' order by created_at limit 1
  `;
  let userId = admins[0]?.user_id ?? null;
  if (!userId) {
    const existingUser = await sql<{ id: string }>`select id from "user" where email = ${email} limit 1`;
    userId = existingUser[0]?.id ?? crypto.randomUUID();
    if (!existingUser[0]) {
      await sql`
        insert into "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
        values (${userId}, 'Admin', ${email}, true, now(), now())
      `;
    }
    await sql`
      insert into profiles (user_id, role, username, full_name, class_name, medium, active)
      values (${userId}, 'ADMIN', 'admin', 'Admin', '', 'en', true)
      on conflict (user_id) do update
      set role = 'ADMIN', username = 'admin', full_name = 'Admin', active = true
    `;
  }
  const nameTaken = await sql<{ user_id: string }>`
    select user_id from profiles where username = 'admin' and user_id <> ${userId} limit 1
  `;
  if (nameTaken[0]) {
    const moved = `adminx${nameTaken[0].user_id.replace(/[^a-z0-9]/g, "").slice(0, 6)}`;
    await sql`update profiles set username = ${moved} where user_id = ${nameTaken[0].user_id}`;
  }
  const emailTaken = await sql<{ id: string }>`
    select id from "user" where email = ${email} and id <> ${userId} limit 1
  `;
  if (emailTaken[0]) {
    const movedEmail = `moved${emailTaken[0].id.replace(/[^a-z0-9]/g, "").slice(0, 8)}@uss.school`;
    await sql`update "user" set email = ${movedEmail}, "updatedAt" = now() where id = ${emailTaken[0].id}`;
  }
  await sql`
    update profiles
    set role = 'ADMIN', username = 'admin', full_name = 'Admin', active = true
    where user_id = ${userId}
  `;
  await sql`
    update "user"
    set name = 'Admin', email = ${email}, "updatedAt" = now()
    where id = ${userId}
  `;
  await upsertCredential(sql, userId, "admin");
}

function ensureRoster(sql: Sql) {
  if (!rosterReady) {
    rosterReady = seedSchoolRoster(sql).catch((error) => {
      rosterReady = null;
      throw error;
    });
  }
  return rosterReady;
}

async function hashSecret(password: string): Promise<string> {
  const { hashPassword } = await import("@better-auth/utils/password");
  return hashPassword(password);
}

async function upsertCredential(sql: Sql, userId: string, password: string) {
  const hash = await hashSecret(password);
  const existing = await sql<{ id: string }>`
    select id from "account"
    where "userId" = ${userId} and "providerId" = 'credential'
    limit 1
  `;
  if (existing[0]) {
    await sql`
      update "account"
      set password = ${hash}, "updatedAt" = now()
      where id = ${existing[0].id}
    `;
    return;
  }
  await sql`
    insert into "account" ("id", "accountId", "providerId", "userId", "password", "createdAt", "updatedAt")
    values (${crypto.randomUUID()}, ${userId}, 'credential', ${userId}, ${hash}, now(), now())
  `;
}

function cleanName(raw: string): string {
  const name = raw.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 80) throw new Error("Enter the full name (2–80 characters).");
  return name;
}

function parseImage(data: string): { mime: string; data: string } {
  const compact = data.trim();
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([a-z0-9+/=\s]+)$/i.exec(compact);
  if (!match) throw new Error("Use a JPEG, PNG, or WebP image.");
  if (compact.length > 1_600_000) throw new Error("That image is too large. Crop a smaller area.");
  return { mime: match[1].toLowerCase(), data: compact };
}

function assertPublishable(input: QuestionInput) {
  if (!input.promptMl.trim() || !input.promptEn.trim()) {
    throw new Error("Publishing needs both the Malayalam and the English question.");
  }
  const keys = KEYS.slice(0, input.optionCount);
  if (!keys.includes(input.correctOption)) {
    throw new Error("Choose a correct answer that matches one of the options.");
  }
  for (const key of keys) {
    const opt = input.options.find((o) => o.key === key);
    if (!opt?.textMl.trim() || !opt.textEn.trim()) {
      throw new Error(`Option ${key} needs both Malayalam and English text.`);
    }
  }
}

function parseQuestionInput(raw: unknown): QuestionInput {
  if (!raw || typeof raw !== "object") throw new Error("Invalid question.");
  const b = raw as QuestionInput;
  const optionCount = b.optionCount === 3 ? 3 : b.optionCount === 4 ? 4 : 0;
  if (!optionCount) throw new Error("Choose 3 or 4 options.");
  if (!isOptionKey(b.correctOption)) throw new Error("Choose the correct answer.");
  const difficulty: Difficulty =
    b.difficulty === "easy" || b.difficulty === "hard" ? b.difficulty : "medium";
  const status = b.status === "published" || b.status === "review" ? b.status : "draft";
  const options = KEYS.slice(0, optionCount).map((key) => {
    const found = (b.options ?? []).find((o) => o.key === key);
    return {
      key,
      textMl: String(found?.textMl ?? "").slice(0, 800),
      textEn: String(found?.textEn ?? "").slice(0, 800),
    };
  });
  const appear = b.appearOn ? String(b.appearOn).slice(0, 10) : null;
  if (appear && !/^\d{4}-\d{2}-\d{2}$/.test(appear)) throw new Error("Question date is not valid.");
  const imageAction = b.imageAction === "set" || b.imageAction === "clear" ? b.imageAction : "keep";
  return {
    id: b.id ? String(b.id) : undefined,
    subjectId: Number(b.subjectId),
    optionCount,
    correctOption: b.correctOption,
    promptMl: String(b.promptMl ?? "").slice(0, 8000),
    promptEn: String(b.promptEn ?? "").slice(0, 8000),
    options,
    explanationMl: String(b.explanationMl ?? "").slice(0, 4000),
    explanationEn: String(b.explanationEn ?? "").slice(0, 4000),
    difficulty,
    appearOn: appear,
    status,
    imageAction,
    imageData: b.imageData ?? null,
  };
}

function deadlineFor(started: Date, durationMinutes: number, endsAt: string | null): Date {
  const byDuration = new Date(started.getTime() + durationMinutes * 60_000);
  if (!endsAt) return byDuration;
  const end = new Date(endsAt);
  return byDuration.getTime() < end.getTime() ? byDuration : end;
}

async function clockEnd(sql: Sql, exam: { id: number; status: string; ends_at: unknown }, userId: string) {
  const reopen = await sql<{ n: number }>`
    select 1 as n from exam_reopens
    where exam_id = ${exam.id} and student_user_id = ${userId} and until > now()
    limit 1
  `;
  if (reopen[0]) return null;
  if (exam.status !== "draft") return asIso(exam.ends_at);
  const who = await sql<{ username: string }>`select username from profiles where user_id = ${userId}`;
  return who[0]?.username === "test" ? null : asIso(exam.ends_at);
}

function examPhase(
  exam: { exam_date: string; starts_at: string | null; ends_at: string | null },
  now: Date,
): "upcoming" | "open" | "closed" {
  if (exam.starts_at && now.getTime() < new Date(exam.starts_at).getTime()) return "upcoming";
  if (exam.ends_at && now.getTime() > new Date(exam.ends_at).getTime()) return "closed";
  if (!exam.starts_at && !exam.ends_at) {
    const today = todayIst(now);
    if (exam.exam_date === today) return "open";
    return exam.exam_date > today ? "upcoming" : "closed";
  }
  return "open";
}

function answersAreOpen(answersAt: unknown, now: Date): boolean {
  const at = asIso(answersAt);
  if (!at) return false;
  return now.getTime() >= new Date(at).getTime();
}

type ExamClock = {
  id: number;
  exam_date: string;
  title: string;
  duration_minutes: number;
  starts_at: unknown;
  ends_at: unknown;
  status: ExamStatus;
  reveal: RevealMode;
  answers_at: unknown;
};

async function loadExam(sql: Sql, examId: number): Promise<ExamClock | null> {
  const rows = await sql<ExamClock>`
    select id, exam_date::text as exam_date, title, duration_minutes, starts_at, ends_at, status, reveal, answers_at
    from daily_exams where id = ${examId}
  `;
  return rows[0] ?? null;
}

async function scoreAttempt(sql: Sql, attemptId: number, auto: boolean) {
  const locked = await sql<{ id: number; exam_id: number }>`
    update student_exam_attempts
    set status = 'submitted', submitted_at = now(), auto_submitted = ${auto}
    where id = ${attemptId} and status = 'in_progress'
    returning id, exam_id
  `;
  if (!locked[0]) return;
  await writeScore(sql, attemptId);
  await sql`
    delete from exam_reopens
    where exam_id = ${locked[0].exam_id}
      and student_user_id = (select student_user_id from student_exam_attempts where id = ${attemptId})
  `;
}

async function writeScore(sql: Sql, attemptId: number) {
  const settings = await readSettings(sql);
  const rows = await sql<{
    id: string;
    correct_option: string;
    selected_option: string | null;
  }>`
    select q.id, q.correct_option, a.selected_option
    from student_exam_attempts t
    join daily_exam_questions deq on deq.exam_id = t.exam_id
    join questions q on q.id = deq.question_id
    join subjects s on s.id = q.subject_id
    left join student_answers a on a.attempt_id = t.id and a.question_id = q.id
    where t.id = ${attemptId}
      and deq.cancelled = false
      and (
        s.kind <> 'first_language'
        or t.language_code = ''
        or s.code = t.language_code
      )
  `;
  let correct = 0;
  let incorrect = 0;
  let unanswered = 0;
  for (const row of rows) {
    if (!row.selected_option) unanswered += 1;
    else if (row.selected_option === row.correct_option) correct += 1;
    else incorrect += 1;
  }
  await sql`
    update student_answers a
    set is_correct = (a.selected_option = q.correct_option)
    from questions q
    where a.question_id = q.id and a.attempt_id = ${attemptId}
  `;
  const marks = correct * settings.marksPerCorrect - incorrect * settings.negativeMark;
  const maxMarks = rows.length * settings.marksPerCorrect;
  const percentage = maxMarks > 0 ? Math.max(0, (marks / maxMarks) * 100) : 0;
  const attempt = await sql<{ student_user_id: string; exam_id: number }>`
    select student_user_id, exam_id from student_exam_attempts where id = ${attemptId}
  `;
  await sql`
    insert into results (
      attempt_id, student_user_id, exam_id, correct_count, incorrect_count,
      unanswered_count, total_count, marks, max_marks, percentage
    ) values (
      ${attemptId}, ${attempt[0].student_user_id}, ${attempt[0].exam_id},
      ${correct}, ${incorrect}, ${unanswered}, ${rows.length},
      ${round2(marks)}, ${round2(maxMarks)}, ${round2(percentage)}
    )
    on conflict (attempt_id) do update set
      correct_count = excluded.correct_count,
      incorrect_count = excluded.incorrect_count,
      unanswered_count = excluded.unanswered_count,
      total_count = excluded.total_count,
      marks = excluded.marks,
      max_marks = excluded.max_marks,
      percentage = excluded.percentage
  `;
}

async function rescoreExam(sql: Sql, examId: number) {
  const attempts = await sql<{ id: number }>`
    select id from student_exam_attempts where exam_id = ${examId} and status = 'submitted'
  `;
  for (const attempt of attempts) await writeScore(sql, attempt.id);
}

export const getSchoolMeta = createServerFn({ method: "GET" }).handler(async (): Promise<SchoolMeta> => {
  const sql = await getSql();
  await ensureRoster(sql).catch(() => undefined);
  await ensureTeacher(sql);
  await ensureAdmin(sql);
  await purgeEndedQuestions(sql);
  const rows = await sql<{ school_name: string; has_admin: boolean }>`
    select s.school_name,
           exists(select 1 from profiles where role = 'ADMIN') as has_admin
    from application_settings s
    where s.id = 1
  `;
  return {
    schoolName: rows[0]?.school_name ?? "USS Daily Training — Class 7",
    hasAdmin: Boolean(rows[0]?.has_admin),
  };
});

export const getDesk = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<SessionDesk> => {
    const sql = await getSql();
    const settings = await readSettings(sql);
    const row = await loadProfileRow(sql, context.userId);
    const admins = await sql<{ n: number }>`select count(*)::int as n from profiles where role = 'ADMIN'`;
    return {
      profile: row ? await toProfile(sql, row, settings) : null,
      schoolName: settings.schoolName,
      hasAdmin: admins[0].n > 0,
      announcements: await activeAnnouncements(sql),
    };
  });

export const claimFirstAdmin = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { username: string; fullName: string; password?: string }) => {
    const username = assertUsername(input?.username ?? "");
    const fullName = cleanName(input?.fullName ?? "");
    const password = input?.password?.trim() ? input.password : "";
    if (password) assertPassword(password);
    return { username, fullName, password };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const existing = await loadProfileRow(sql, context.userId);
    if (existing) throw new Error("This account is already enrolled.");
    const inserted = await sql<{ user_id: string }>`
      insert into profiles (user_id, role, username, full_name, medium)
      select ${context.userId}, 'ADMIN', ${data.username}, ${data.fullName}, 'en'
      where not exists (select 1 from profiles where role = 'ADMIN')
      returning user_id
    `;
    if (!inserted[0]) throw new Error("An administrator already exists. Ask them to enrol you.");
    await sql`
      update "user" set name = ${data.fullName}, "updatedAt" = now() where id = ${context.userId}
    `;
    if (data.password) await upsertCredential(sql, context.userId, data.password);
    await audit(sql, context.userId, "claim_admin", "profile", context.userId, data.username);
    return { ok: true };
  });

export const setMyMedium = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((medium: Medium) => {
    if (medium !== "ml" && medium !== "en") throw new Error("Choose Malayalam or English.");
    return medium;
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await requireActive(sql, context.userId, ["STUDENT"]);
    await sql`update profiles set medium = ${data} where user_id = ${context.userId}`;
    return { ok: true };
  });

export const changeMyPassword = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { next: string }) => {
    const next = String(input?.next ?? "");
    assertPassword(next);
    return { next };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireActive(sql, context.userId, ["STUDENT"]);
    await upsertCredential(sql, context.userId, data.next);
    await audit(sql, context.userId, "change_password", "profile", me.user_id, me.username);
    return { ok: true };
  });

export const listPeople = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<Person[]> => {
    const sql = await getSql();
    await ensureRoster(sql);
    await requireActive(sql, context.userId, ["ADMIN"]);
    const people = await sql<ProfileRow>`
      select user_id, role, username, full_name, class_name, medium, active
      from profiles
      order by case role when 'ADMIN' then 0 when 'TEACHER' then 1 else 2 end, full_name
    `;
    const links = await sql<{ teacher_user_id: string; subject_id: number; name_en: string }>`
      select ts.teacher_user_id, ts.subject_id, s.name_en
      from teacher_subjects ts
      join subjects s on s.id = ts.subject_id
      order by s.sort_order
    `;
    return people.map((p) => ({
      userId: p.user_id,
      role: p.role,
      username: p.username,
      fullName: p.full_name,
      className: p.class_name ?? "",
      medium: p.medium,
      active: p.active,
      subjects: links
        .filter((l) => l.teacher_user_id === p.user_id)
        .map((l) => ({ id: l.subject_id, nameEn: l.name_en })),
    }));
  });

export const listStudentLogins = createServerFn({ method: "GET" }).handler(async (): Promise<StudentLogin[]> => {
  const sql = await getSql();
  await ensureRoster(sql);
  await ensureClassColumn(sql);
  const rows = await sql<{ username: string; full_name: string; class_name: string }>`
    select username, full_name, class_name
    from profiles
    where role = 'STUDENT' and active = true
    order by case when username = 'test' then 1 else 0 end, class_name, full_name
  `;
  return rows.map((row) => ({
    username: row.username,
    fullName: row.full_name,
    className: row.class_name ?? "",
  }));
});

export const createPerson = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: {
    role: Role;
    username: string;
    fullName: string;
    password: string;
    className?: string;
    medium: Medium;
    subjectIds: number[];
  }) => {
    if (input.role !== "ADMIN" && input.role !== "TEACHER" && input.role !== "STUDENT") {
      throw new Error("Choose a role.");
    }
    const className = String(input.className ?? "").trim().slice(0, 12);
    if (input.role === "STUDENT" && !className) throw new Error("Enter the class.");
    const password = input.role === "STUDENT" && !input.password?.trim() ? STUDENT_PASSWORD : input.password;
    assertPassword(password ?? "");
    const medium: Medium = input.medium === "ml" ? "ml" : "en";
    const typed = String(input.username ?? "").trim();
    return {
      role: input.role,
      username: typed ? assertUsername(typed) : "",
      fullName: cleanName(input.fullName ?? ""),
      password,
      className,
      medium,
      subjectIds: Array.isArray(input.subjectIds)
        ? input.subjectIds.map(Number).filter((n) => Number.isInteger(n))
        : [],
    };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await ensureClassColumn(sql);
    await requireActive(sql, context.userId, ["ADMIN"]);
    const id = crypto.randomUUID();
    const username =
      data.username ||
      (data.role === "STUDENT" ? await nextStudentUsername(sql, data.fullName, data.className) : "");
    if (!username) throw new Error("Enter a username.");
    const email = schoolEmail(username);
    try {
      await sql`
        insert into "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt")
        values (${id}, ${data.fullName}, ${email}, true, now(), now())
      `;
      await upsertCredential(sql, id, data.password);
      await sql`
        insert into profiles (user_id, role, username, full_name, class_name, medium)
        values (${id}, ${data.role}, ${username}, ${data.fullName}, ${data.className}, ${data.medium})
      `;
    } catch (e) {
      await sql`delete from "user" where id = ${id}`;
      if (isUnique(e)) throw new Error("That username is already in use.");
      throw new Error(errText(e));
    }
    if (data.role === "TEACHER" && data.subjectIds.length) {
      for (const subjectId of data.subjectIds) {
        await sql`
          insert into teacher_subjects (teacher_user_id, subject_id)
          values (${id}, ${subjectId})
          on conflict do nothing
        `;
      }
    }
    await audit(sql, context.userId, "create_user", "profile", id, `${data.role} ${username}`);
    return { userId: id };
  });

export const updatePerson = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: {
    userId: string;
    fullName: string;
    medium: Medium;
    active: boolean;
    role: Role;
    subjectIds: number[];
  }) => {
    if (!input?.userId) throw new Error("Missing person.");
    if (input.role !== "ADMIN" && input.role !== "TEACHER" && input.role !== "STUDENT") {
      throw new Error("Choose a role.");
    }
    return {
      userId: String(input.userId),
      fullName: cleanName(input.fullName ?? ""),
      medium: (input.medium === "ml" ? "ml" : "en") as Medium,
      active: Boolean(input.active),
      role: input.role,
      subjectIds: Array.isArray(input.subjectIds)
        ? input.subjectIds.map(Number).filter((n) => Number.isInteger(n))
        : [],
    };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const actor = await requireActive(sql, context.userId, ["ADMIN"]);
    const target = await loadProfileRow(sql, data.userId);
    if (!target) throw new Error("That account was not found.");
    if (actor.user_id === target.user_id && (!data.active || data.role !== "ADMIN")) {
      throw new Error("You cannot remove your own administrator access.");
    }
    if (target.role === "ADMIN" && (data.role !== "ADMIN" || !data.active)) {
      const count = await sql<{ n: number }>`
        select count(*)::int as n from profiles where role = 'ADMIN' and active = true
      `;
      if (count[0].n <= 1) throw new Error("The school needs at least one active administrator.");
    }
    await sql`
      update profiles
      set full_name = ${data.fullName}, medium = ${data.medium}, active = ${data.active}, role = ${data.role}
      where user_id = ${data.userId}
    `;
    await sql`update "user" set name = ${data.fullName}, "updatedAt" = now() where id = ${data.userId}`;
    await sql`delete from teacher_subjects where teacher_user_id = ${data.userId}`;
    if (data.role === "TEACHER") {
      for (const subjectId of data.subjectIds) {
        await sql`
          insert into teacher_subjects (teacher_user_id, subject_id)
          values (${data.userId}, ${subjectId})
          on conflict do nothing
        `;
      }
    }
    await audit(sql, context.userId, "update_user", "profile", data.userId, data.role);
    return { ok: true };
  });

export const resetPassword = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { userId: string; password: string }) => {
    if (!input?.userId) throw new Error("Missing person.");
    assertPassword(input.password ?? "");
    return { userId: String(input.userId), password: input.password };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await requireActive(sql, context.userId, ["ADMIN"]);
    const target = await loadProfileRow(sql, data.userId);
    if (!target) throw new Error("That account was not found.");
    await upsertCredential(sql, data.userId, data.password);
    await sql`delete from "session" where "userId" = ${data.userId}`;
    await audit(sql, context.userId, "reset_password", "profile", data.userId, target.username);
    return { ok: true };
  });

export const deletePerson = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((userId: string) => {
    if (!userId) throw new Error("Missing person.");
    return String(userId);
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const actor = await requireActive(sql, context.userId, ["ADMIN"]);
    if (actor.user_id === data) throw new Error("You cannot delete your own account.");
    const target = await loadProfileRow(sql, data);
    if (!target) throw new Error("That account was not found.");
    if (target.role === "ADMIN") {
      const count = await sql<{ n: number }>`
        select count(*)::int as n from profiles where role = 'ADMIN'
      `;
      if (count[0].n <= 1) throw new Error("The school needs at least one administrator.");
    }
    const owned = await sql<{ n: number }>`
      select count(*)::int as n from questions where author_user_id = ${data}
    `;
    if (owned[0].n > 0) {
      throw new Error("This teacher still has questions. Reassign or delete those questions first.");
    }
    if (target.role === "STUDENT") {
      const klass = await sql<{ class_name: string }>`
        select class_name from profiles where user_id = ${data}
      `;
      await sql`
        insert into roster_skipped (full_name, class_name)
        values (${target.full_name}, ${klass[0]?.class_name ?? ""})
        on conflict do nothing
      `;
      await sql`
        insert into report_omissions (username)
        values (${target.username})
        on conflict do nothing
      `;
    }
    try {
      await sql`delete from "user" where id = ${data}`;
    } catch (e) {
      throw new Error(
        isUnique(e) || errText(e).toLowerCase().includes("foreign")
          ? "This account is still linked to examinations and cannot be deleted."
          : errText(e),
      );
    }
    await audit(sql, context.userId, "delete_user", "profile", data, target.username);
    return { ok: true };
  });

export const listSubjects = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<SubjectRow[]> => {
    const sql = await getSql();
    const me = await requireActive(sql, context.userId);
    const rows = await sql<{
      id: number;
      code: string;
      name_en: string;
      name_ml: string;
      kind: string;
      active: boolean;
      sort_order: number;
      question_count: number;
    }>`
      select s.id, s.code, s.name_en, s.name_ml, s.kind, s.active, s.sort_order,
             (select count(*)::int from questions q where q.subject_id = s.id) as question_count
      from subjects s
      order by s.sort_order, s.id
    `;
    const mapped = rows.map((s) => ({
      id: s.id,
      code: s.code,
      nameEn: s.name_en,
      nameMl: s.name_ml,
      kind: s.kind,
      active: s.active,
      sortOrder: s.sort_order,
      questionCount: s.question_count,
    }));
    if (me.role === "ADMIN") return mapped;
    if (me.role === "TEACHER") {
      const mine = new Set((await subjectRefs(sql, me.user_id)).map((s) => s.id));
      return mapped.filter((s) => mine.has(s.id));
    }
    return mapped.filter((s) => s.active);
  });

export const saveSubject = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: {
    id?: number;
    code: string;
    nameEn: string;
    nameMl: string;
    kind: string;
    active: boolean;
    sortOrder: number;
  }) => {
    const code = String(input.code ?? "").trim().toUpperCase();
    if (!/^[A-Z0-9-]{2,12}$/.test(code)) throw new Error("Code must be 2–12 letters or numbers.");
    const nameEn = String(input.nameEn ?? "").trim();
    const nameMl = String(input.nameMl ?? "").trim();
    if (nameEn.length < 2 || nameMl.length < 1) throw new Error("Enter the subject in English and Malayalam.");
    const kind = input.kind === "first_language" || input.kind === "bt" ? input.kind : "core";
    return {
      id: input.id ? Number(input.id) : undefined,
      code,
      nameEn: nameEn.slice(0, 80),
      nameMl: nameMl.slice(0, 80),
      kind,
      active: Boolean(input.active),
      sortOrder: Number.isFinite(Number(input.sortOrder)) ? Number(input.sortOrder) : 0,
    };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await requireActive(sql, context.userId, ["ADMIN"]);
    try {
      if (data.id) {
        await sql`
          update subjects
          set code = ${data.code}, name_en = ${data.nameEn}, name_ml = ${data.nameMl},
              kind = ${data.kind}, active = ${data.active}, sort_order = ${data.sortOrder}
          where id = ${data.id}
        `;
        return { id: data.id };
      }
      const rows = await sql<{ id: number }>`
        insert into subjects (code, name_en, name_ml, kind, active, sort_order)
        values (${data.code}, ${data.nameEn}, ${data.nameMl}, ${data.kind}, ${data.active}, ${data.sortOrder})
        returning id
      `;
      await audit(sql, context.userId, "save_subject", "subject", String(rows[0].id), data.code);
      return { id: rows[0].id };
    } catch (e) {
      if (isUnique(e)) throw new Error("That subject code is already used.");
      throw new Error(errText(e));
    }
  });

export const deleteSubject = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((id: number) => {
    const n = Number(id);
    if (!Number.isInteger(n)) throw new Error("Missing subject.");
    return n;
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await requireActive(sql, context.userId, ["ADMIN"]);
    const used = await sql<{ n: number }>`
      select count(*)::int as n from questions where subject_id = ${data}
    `;
    if (used[0].n > 0) throw new Error("This subject still has questions. Disable it instead of deleting it.");
    await sql`delete from subjects where id = ${data}`;
    await audit(sql, context.userId, "delete_subject", "subject", String(data), "");
    return { ok: true };
  });

const questionSelect = `
  select q.id, q.subject_id, s.name_en as subject_name, q.status, q.difficulty,
         q.appear_on::text as appear_on, q.option_count, q.correct_option,
         q.explanation_ml, q.explanation_en, q.author_user_id, q.updated_at,
         coalesce(ml.prompt, '') as prompt_ml,
         coalesce(en.prompt, '') as prompt_en,
         p.full_name as author_name,
         exists(select 1 from question_images i where i.question_id = q.id) as has_image,
         exists(
           select 1 from daily_exam_questions deq
           join daily_exams e on e.id = deq.exam_id
           where deq.question_id = q.id and e.status = 'published'
         ) as on_published_exam
  from questions q
  join subjects s on s.id = q.subject_id
  join profiles p on p.user_id = q.author_user_id
  left join question_translations ml on ml.question_id = q.id and ml.locale = 'ml'
  left join question_translations en on en.question_id = q.id and en.locale = 'en'
`;

type QRow = {
  id: string;
  subject_id: number;
  subject_name: string;
  status: QuestionStatus;
  difficulty: Difficulty;
  appear_on: string | null;
  option_count: number;
  correct_option: OptionKey;
  explanation_ml: string;
  explanation_en: string;
  author_user_id: string;
  updated_at: unknown;
  prompt_ml: string;
  prompt_en: string;
  author_name: string;
  has_image: boolean;
  on_published_exam: boolean;
};

function mapQuestion(row: QRow, viewer: string): QuestionListItem {
  return {
    id: row.id,
    subjectId: row.subject_id,
    subjectName: row.subject_name,
    status: row.status,
    difficulty: row.difficulty,
    appearOn: asDay(row.appear_on),
    optionCount: row.option_count,
    correctOption: row.correct_option,
    promptEn: row.prompt_en,
    promptMl: row.prompt_ml,
    authorName: row.author_name,
    mine: row.author_user_id === viewer,
    updatedAt: asIso(row.updated_at) ?? "",
    hasImage: Boolean(row.has_image),
    onPublishedExam: Boolean(row.on_published_exam),
  };
}

export const listQuestions = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { subjectId?: number | null; status?: string | null; search?: string; appearOn?: string | null }) => {
    const appearOn = String(input?.appearOn ?? "").slice(0, 10);
    return {
      subjectId: input?.subjectId ? Number(input.subjectId) : null,
      status: input?.status ? String(input.status) : null,
      search: String(input?.search ?? "").slice(0, 80),
      appearOn: /^\d{4}-\d{2}-\d{2}$/.test(appearOn) ? appearOn : null,
    };
  })
  .handler(async ({ context, data }): Promise<QuestionListItem[]> => {
    const sql = await getSql();
    await purgeEndedQuestions(sql);
    const me = await requireActive(sql, context.userId, ["ADMIN", "TEACHER"]);
    const where: string[] = [];
    const params: unknown[] = [];
    if (me.role === "TEACHER") {
      params.push(me.user_id);
      where.push(`q.author_user_id = $${params.length}`);
    }
    if (data.subjectId) {
      params.push(data.subjectId);
      where.push(`q.subject_id = $${params.length}`);
    }
    if (data.status && ["draft", "review", "published", "rejected"].includes(data.status)) {
      params.push(data.status);
      where.push(`q.status = $${params.length}`);
    }
    if (data.appearOn) {
      params.push(data.appearOn);
      where.push(`q.appear_on = $${params.length}::date`);
    }
    const needle = data.search.trim().replace(/[%_]/g, "");
    if (needle) {
      params.push(`%${needle}%`);
      const n = params.length;
      where.push(`(en.prompt ilike $${n} or ml.prompt ilike $${n} or q.id ilike $${n})`);
    }
    const clause = where.length ? `where ${where.join(" and ")}` : "";
    const rows = await sql.query<QRow>(
      `${questionSelect} ${clause} order by q.updated_at desc limit 400`,
      params,
    );
    return rows.map((row) => mapQuestion(row, me.user_id));
  });

export const listCheckQuestions = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { subjectId?: number; appearOn?: string }) => {
    const subjectId = Number(input?.subjectId);
    const appearOn = String(input?.appearOn ?? "").slice(0, 10);
    if (!Number.isInteger(subjectId)) throw new Error("Choose a subject.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(appearOn)) throw new Error("Choose a date.");
    return { subjectId, appearOn };
  })
  .handler(async ({ context, data }): Promise<CheckQuestion[]> => {
    const sql = await getSql();
    const me = await requireActive(sql, context.userId, ["TEACHER", "ADMIN"]);
    if (me.role === "TEACHER") {
      const mine = await sql<{ n: number }>`
        select count(*)::int as n from teacher_subjects
        where teacher_user_id = ${me.user_id} and subject_id = ${data.subjectId}
      `;
      if (!mine[0].n) throw new Error("That subject is not assigned to you.");
    }
    const questions = await sql<{
      id: string;
      prompt_en: string;
      prompt_ml: string;
      option_count: number;
      correct_option: OptionKey;
      subject_code: string;
      subject_name: string;
      has_image: boolean;
    }>`
      select q.id, q.option_count, q.correct_option,
             coalesce(en.prompt, '') as prompt_en,
             coalesce(ml.prompt, '') as prompt_ml,
             s.code as subject_code, s.name_en as subject_name,
             exists(select 1 from question_images i where i.question_id = q.id) as has_image
      from questions q
      join subjects s on s.id = q.subject_id
      left join question_translations en on en.question_id = q.id and en.locale = 'en'
      left join question_translations ml on ml.question_id = q.id and ml.locale = 'ml'
      where q.subject_id = ${data.subjectId}
        and q.appear_on = ${data.appearOn}::date
        and q.status <> 'rejected'
      order by q.id
    `;
    if (!questions.length) return [];
    const optionRows = await sql<{ question_id: string; option_key: OptionKey; text_ml: string; text_en: string }>`
      select question_id, option_key, text_ml, text_en
      from question_options
      where question_id in (
        select id from questions
        where subject_id = ${data.subjectId} and appear_on = ${data.appearOn}::date and status <> 'rejected'
      )
      order by option_key
    `;
    return questions.map((q) => ({
      id: q.id,
      promptEn: q.prompt_en,
      promptMl: q.prompt_ml,
      correctOption: q.correct_option,
      rtl: isRtlSubject(q.subject_code, q.subject_name),
      hasImage: Boolean(q.has_image),
      options: optionRows
        .filter((o) => o.question_id === q.id)
        .slice(0, q.option_count)
        .map((o) => ({ key: o.option_key, textEn: o.text_en, textMl: o.text_ml })),
    }));
  });

async function loadQuestionRow(sql: Sql, id: string): Promise<QRow | null> {
  const rows = await sql.query<QRow>(`${questionSelect} where q.id = $1`, [id]);
  return rows[0] ?? null;
}

export const getQuestion = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((id: string) => {
    if (!id) throw new Error("Missing question.");
    return String(id);
  })
  .handler(async ({ context, data }): Promise<QuestionDetail> => {
    const sql = await getSql();
    const me = await requireActive(sql, context.userId, ["ADMIN", "TEACHER"]);
    const row = await loadQuestionRow(sql, data);
    if (!row) throw new Error("Question not found.");
    if (me.role === "TEACHER" && row.author_user_id !== me.user_id) {
      throw new Error("You can only open questions you created.");
    }
    const options = await sql<{ option_key: OptionKey; text_ml: string; text_en: string }>`
      select option_key, text_ml, text_en
      from question_options
      where question_id = ${data}
      order by option_key
    `;
    const image = await sql<{ data: string }>`
      select data from question_images where question_id = ${data}
    `;
    return {
      ...mapQuestion(row, me.user_id),
      explanationMl: row.explanation_ml,
      explanationEn: row.explanation_en,
      options: options.map((o) => ({ key: o.option_key, textMl: o.text_ml, textEn: o.text_en })),
      imageData: image[0]?.data ?? null,
    };
  });

async function writeQuestionBody(sql: Sql, id: string, input: QuestionInput) {
  await sql`
    update questions set
      subject_id = ${input.subjectId},
      option_count = ${input.optionCount},
      correct_option = ${input.correctOption},
      explanation_ml = ${input.explanationMl},
      explanation_en = ${input.explanationEn},
      difficulty = ${input.difficulty},
      appear_on = ${input.appearOn},
      status = ${input.status},
      published_at = case
        when ${input.status} = 'published' and status is distinct from 'published' then now()
        when ${input.status} = 'published' and published_at is null then now()
        else published_at
      end,
      updated_at = now()
    where id = ${id}
  `;
  for (const locale of ["ml", "en"] as const) {
    const prompt = locale === "ml" ? input.promptMl : input.promptEn;
    await sql`
      insert into question_translations (question_id, locale, prompt)
      values (${id}, ${locale}, ${prompt})
      on conflict (question_id, locale) do update set prompt = excluded.prompt
    `;
  }
  await sql`delete from question_options where question_id = ${id}`;
  for (const opt of input.options) {
    await sql`
      insert into question_options (question_id, option_key, text_ml, text_en)
      values (${id}, ${opt.key}, ${opt.textMl}, ${opt.textEn})
    `;
  }
  if (input.imageAction === "clear") {
    await sql`delete from question_images where question_id = ${id}`;
  } else if (input.imageAction === "set" && input.imageData) {
    const image = parseImage(input.imageData);
    await sql`
      insert into question_images (question_id, mime, data, updated_at)
      values (${id}, ${image.mime}, ${image.data}, now())
      on conflict (question_id) do update
      set mime = excluded.mime, data = excluded.data, updated_at = now()
    `;
  }
}

export const saveQuestion = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: QuestionInput) => parseQuestionInput(input))
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireActive(sql, context.userId, ["ADMIN", "TEACHER"]);
    const settings = await readSettings(sql);
    if (!Number.isInteger(data.subjectId)) throw new Error("Choose a subject.");
    const subject = await sql<{ id: number; active: boolean }>`
      select id, active from subjects where id = ${data.subjectId}
    `;
    if (!subject[0] || !subject[0].active) throw new Error("That subject is not available.");
    if (me.role === "TEACHER") {
      const mine = await sql<{ n: number }>`
        select count(*)::int as n from teacher_subjects
        where teacher_user_id = ${me.user_id} and subject_id = ${data.subjectId}
      `;
      if (!mine[0].n) throw new Error("That subject is not assigned to you.");
    }
    let status = data.status;
    if (status === "published") {
      assertPublishable(data);
      if (me.role === "TEACHER" && !settings.teachersMayPublish) status = "review";
    }
    const payload = { ...data, status };

    if (!data.id) {
      const seq = await sql<{ n: number }>`select nextval('uss_question_seq')::int as n`;
      const id = `USS${String(seq[0].n).padStart(4, "0")}`;
      await sql`
        insert into questions (
          id, subject_id, author_user_id, option_count, correct_option, difficulty, status
        ) values (
          ${id}, ${data.subjectId}, ${me.user_id}, ${data.optionCount}, ${data.correctOption},
          ${data.difficulty}, 'draft'
        )
      `;
      try {
        await writeQuestionBody(sql, id, payload);
      } catch (e) {
        await sql`delete from questions where id = ${id}`;
        throw new Error(errText(e));
      }
      await audit(sql, context.userId, "save_question", "question", id, status);
      return { id, status };
    }

    const existing = await loadQuestionRow(sql, data.id);
    if (!existing) throw new Error("Question not found.");
    if (me.role === "TEACHER") {
      if (existing.author_user_id !== me.user_id) throw new Error("You can only edit your own questions.");
      if (existing.status === "published") {
        throw new Error("Published questions are locked. Ask an administrator to return it to draft.");
      }
    }
    await writeQuestionBody(sql, data.id, payload);
    if (existing.correct_option !== payload.correctOption) {
      const exams = await sql<{ id: number }>`
        select distinct exam_id as id from daily_exam_questions where question_id = ${data.id}
      `;
      for (const exam of exams) await rescoreExam(sql, exam.id);
    }
    await audit(sql, context.userId, "save_question", "question", data.id, status);
    return { id: data.id, status };
  });

export const setQuestionStatus = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id: string; status: QuestionStatus }) => {
    if (!input?.id) throw new Error("Missing question.");
    if (!["draft", "review", "published", "rejected"].includes(input.status)) {
      throw new Error("Unknown status.");
    }
    return { id: String(input.id), status: input.status };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await requireActive(sql, context.userId, ["ADMIN"]);
    const detail = await getQuestionDetailForPublish(sql, data.id);
    if (data.status === "published") assertPublishable(detail);
    await sql`
      update questions set
        status = ${data.status},
        published_at = case
          when ${data.status} = 'published' and status is distinct from 'published' then now()
          when ${data.status} = 'published' and published_at is null then now()
          else published_at
        end,
        updated_at = now()
      where id = ${data.id}
    `;
    await audit(sql, context.userId, "question_status", "question", data.id, data.status);
    return { ok: true };
  });

async function getQuestionDetailForPublish(sql: Sql, id: string): Promise<QuestionInput> {
  const row = await loadQuestionRow(sql, id);
  if (!row) throw new Error("Question not found.");
  const options = await sql<{ option_key: OptionKey; text_ml: string; text_en: string }>`
    select option_key, text_ml, text_en from question_options where question_id = ${id}
  `;
  return {
    id,
    subjectId: row.subject_id,
    optionCount: row.option_count === 3 ? 3 : 4,
    correctOption: row.correct_option,
    promptMl: row.prompt_ml,
    promptEn: row.prompt_en,
    options: options.map((o) => ({ key: o.option_key, textMl: o.text_ml, textEn: o.text_en })),
    explanationMl: row.explanation_ml,
    explanationEn: row.explanation_en,
    difficulty: row.difficulty,
    appearOn: asDay(row.appear_on),
    status: "published",
    imageAction: "keep",
  };
}

export const deleteQuestion = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((id: string) => {
    if (!id) throw new Error("Missing question.");
    return String(id);
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireActive(sql, context.userId, ["ADMIN", "TEACHER"]);
    const row = await loadQuestionRow(sql, data);
    if (!row) throw new Error("Question not found.");
    if (me.role === "TEACHER") {
      if (row.author_user_id !== me.user_id) throw new Error("You can only delete your own questions.");
      if (row.status === "published" || row.status === "review") {
        throw new Error("Only draft or rejected questions can be deleted.");
      }
    }
    try {
      await sql`delete from questions where id = ${data}`;
    } catch (e) {
      throw new Error("This question is already used in an examination and cannot be deleted.");
    }
    await audit(sql, context.userId, "delete_question", "question", data, "");
    return { ok: true };
  });

export const getFigure = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((id: string) => {
    if (!id) throw new Error("Missing question.");
    return String(id);
  })
  .handler(async ({ context, data }): Promise<{ data: string | null }> => {
    const sql = await getSql();
    const me = await requireActive(sql, context.userId);
    if (me.role === "STUDENT") {
      const ok = await sql<{ n: number }>`
        select count(*)::int as n
        from student_exam_attempts t
        join daily_exam_questions deq on deq.exam_id = t.exam_id
        where t.student_user_id = ${me.user_id} and deq.question_id = ${data}
      `;
      if (!ok[0].n) throw new Error("You cannot view that figure.");
    } else if (me.role === "TEACHER") {
      const row = await loadQuestionRow(sql, data);
      if (!row) throw new Error("You cannot view that figure.");
      const mine = await sql<{ n: number }>`
        select count(*)::int as n from teacher_subjects
        where teacher_user_id = ${me.user_id} and subject_id = ${row.subject_id}
      `;
      if (!mine[0].n && row.author_user_id !== me.user_id) throw new Error("You cannot view that figure.");
    }
    const image = await sql<{ data: string }>`select data from question_images where question_id = ${data}`;
    return { data: image[0]?.data ?? null };
  });

function mapExam(row: {
  id: number;
  exam_date: string;
  title: string;
  class_name: string;
  duration_minutes: number;
  starts_at: unknown;
  ends_at: unknown;
  status: ExamStatus;
  reveal: RevealMode;
  answers_at: unknown;
  question_count: number;
  attempt_count: number;
}): ExamSummary {
  return {
    id: row.id,
    examDate: asDay(row.exam_date) ?? "",
    title: row.title,
    className: row.class_name,
    durationMinutes: row.duration_minutes,
    startsAt: asIso(row.starts_at),
    endsAt: asIso(row.ends_at),
    status: row.status,
    reveal: row.reveal,
    answersAt: asIso(row.answers_at),
    questionCount: row.question_count,
    attemptCount: row.attempt_count,
  };
}

export const listExams = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<ExamSummary[]> => {
    const sql = await getSql();
    const me = await requireActive(sql, context.userId, ["ADMIN", "TEACHER"]);
    const rows = await sql<{
      id: number;
      exam_date: string;
      title: string;
      class_name: string;
      duration_minutes: number;
      starts_at: unknown;
      ends_at: unknown;
      status: ExamStatus;
      reveal: RevealMode;
      answers_at: unknown;
      question_count: number;
      attempt_count: number;
    }>`
      select e.id, e.exam_date::text as exam_date, e.title, e.class_name, e.duration_minutes,
             e.starts_at, e.ends_at, e.status, e.reveal, e.answers_at,
             (select count(*)::int from daily_exam_questions q where q.exam_id = e.id) as question_count,
             (select count(*)::int from student_exam_attempts t
               where t.exam_id = e.id
                 and t.student_user_id not in (select user_id from profiles where username = 'test')) as attempt_count
      from daily_exams e
      order by e.exam_date desc, e.id desc
      limit 180
    `;
    const mapped = rows.map(mapExam);
    return me.role === "TEACHER" ? mapped.filter((row) => row.status === "draft" || row.status === "published") : mapped;
  });

export const previewExam = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { examId: number; medium?: Medium }) => {
    const examId = Number(input?.examId);
    if (!Number.isInteger(examId)) throw new Error("Missing examination.");
    const medium: Medium = input?.medium === "ml" ? "ml" : "en";
    return { examId, medium };
  })
  .handler(async ({ context, data }): Promise<PreviewPaper> => {
    const sql = await getSql();
    await requireActive(sql, context.userId, ["ADMIN", "TEACHER"]);
    const exam = await loadExam(sql, data.examId);
    if (!exam) throw new Error("Examination not found.");
    if (exam.status === "cancelled") throw new Error("This paper is cancelled.");
    const locale = data.medium === "ml" ? "ml" : "en";
    const questions = await sql<{
      id: string;
      sort_order: number;
      prompt: string;
      fallback: string;
      option_count: number;
      correct_option: OptionKey;
      has_image: boolean;
      subject_code: string;
      subject_name: string;
    }>`
      select q.id, deq.sort_order,
             coalesce(tr.prompt, '') as prompt,
             coalesce(fb.prompt, '') as fallback,
             q.option_count, q.correct_option,
             exists(select 1 from question_images i where i.question_id = q.id) as has_image,
             s.code as subject_code, s.name_en as subject_name
      from daily_exam_questions deq
      join questions q on q.id = deq.question_id
      join subjects s on s.id = q.subject_id
      left join question_translations tr on tr.question_id = q.id and tr.locale = ${locale}
      left join question_translations fb on fb.question_id = q.id and fb.locale <> ${locale}
      where deq.exam_id = ${data.examId}
      order by deq.sort_order, q.id
    `;
    const optionRows = await sql<{ question_id: string; option_key: OptionKey; text_ml: string; text_en: string }>`
      select question_id, option_key, text_ml, text_en
      from question_options
      where question_id in (select question_id from daily_exam_questions where exam_id = ${data.examId})
      order by option_key
    `;
    return {
      id: exam.id,
      title: exam.title,
      examDate: asDay(exam.exam_date) ?? "",
      status: exam.status,
      questions: questions.map((q, index) => ({
        id: q.id,
        number: index + 1,
        prompt: (q.prompt || q.fallback).trim(),
        rtl: isRtlSubject(q.subject_code, q.subject_name),
        hasImage: Boolean(q.has_image),
        correctOption: q.correct_option,
        options: optionRows
          .filter((o) => o.question_id === q.id)
          .slice(0, q.option_count)
          .map((o) => ({
            key: o.option_key,
            text: (locale === "ml" ? o.text_ml || o.text_en : o.text_en || o.text_ml).trim(),
          })),
      })),
    };
  });

export const getWrittenPaper = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { examId: number; medium?: Medium }) => {
    const examId = Number(input?.examId);
    if (!Number.isInteger(examId)) throw new Error("Missing examination.");
    const medium: Medium = input?.medium === "ml" ? "ml" : "en";
    return { examId, medium };
  })
  .handler(async ({ context, data }): Promise<WrittenPaper> => {
    const sql = await getSql();
    await requireActive(sql, context.userId, ["ADMIN"]);
    const settings = await readSettings(sql);
    const exam = await sql<{
      title: string;
      exam_date: string;
      class_name: string;
      duration_minutes: number;
      status: ExamStatus;
    }>`
      select title, exam_date::text as exam_date, class_name, duration_minutes, status
      from daily_exams where id = ${data.examId}
    `;
    if (!exam[0]) throw new Error("Examination not found.");
    if (exam[0].status !== "published") throw new Error("Publish the paper before downloading it.");
    const locale = data.medium === "ml" ? "ml" : "en";
    const questions = await sql<{
      id: string;
      prompt: string;
      fallback: string;
      option_count: number;
      subject_code: string;
      name_en: string;
      name_ml: string;
      image: string | null;
    }>`
      select q.id,
             coalesce(tr.prompt, '') as prompt,
             coalesce(fb.prompt, '') as fallback,
             q.option_count,
             s.code as subject_code, s.name_en, s.name_ml,
             i.data as image
      from daily_exam_questions deq
      join questions q on q.id = deq.question_id
      join subjects s on s.id = q.subject_id
      left join question_translations tr on tr.question_id = q.id and tr.locale = ${locale}
      left join question_translations fb on fb.question_id = q.id and fb.locale <> ${locale}
      left join question_images i on i.question_id = q.id
      where deq.exam_id = ${data.examId}
      order by s.sort_order, deq.sort_order, q.id
    `;
    const optionRows = await sql<{ question_id: string; option_key: OptionKey; text_ml: string; text_en: string }>`
      select question_id, option_key, text_ml, text_en
      from question_options
      where question_id in (select question_id from daily_exam_questions where exam_id = ${data.examId})
      order by option_key
    `;
    return {
      schoolName: settings.schoolName,
      title: exam[0].title,
      examDate: asDay(exam[0].exam_date) ?? "",
      className: exam[0].class_name || "7",
      durationMinutes: exam[0].duration_minutes,
      maxMarks: questions.length * settings.marksPerCorrect,
      medium: data.medium,
      questions: questions.map((q, index) => ({
        id: q.id,
        number: index + 1,
        subject: (data.medium === "ml" ? q.name_ml || q.name_en : q.name_en || q.name_ml).trim(),
        prompt: (q.prompt || q.fallback).trim(),
        rtl: isRtlSubject(q.subject_code, q.name_en),
        image: q.image,
        options: optionRows
          .filter((o) => o.question_id === q.id)
          .slice(0, q.option_count)
          .map((o) => ({
            key: o.option_key,
            text: (locale === "ml" ? o.text_ml || o.text_en : o.text_en || o.text_ml).trim(),
          })),
      })),
    };
  });

export const getExam = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((id: number) => {
    const n = Number(id);
    if (!Number.isInteger(n)) throw new Error("Missing examination.");
    return n;
  })
  .handler(async ({ context, data }): Promise<ExamDetail> => {
    const sql = await getSql();
    await requireActive(sql, context.userId, ["ADMIN"]);
    const rows = await sql<{
      id: number;
      exam_date: string;
      title: string;
      class_name: string;
      duration_minutes: number;
      starts_at: unknown;
      ends_at: unknown;
      status: ExamStatus;
      reveal: RevealMode;
      answers_at: unknown;
      question_count: number;
      attempt_count: number;
    }>`
      select e.id, e.exam_date::text as exam_date, e.title, e.class_name, e.duration_minutes,
             e.starts_at, e.ends_at, e.status, e.reveal, e.answers_at,
             (select count(*)::int from daily_exam_questions q where q.exam_id = e.id) as question_count,
             (select count(*)::int from student_exam_attempts t
               where t.exam_id = e.id
                 and t.student_user_id not in (select user_id from profiles where username = 'test')) as attempt_count
      from daily_exams e where e.id = ${data}
    `;
    if (!rows[0]) throw new Error("Examination not found.");
    const questions = await sql<{
      question_id: string;
      prompt_en: string;
      subject_name: string;
      status: QuestionStatus;
      sort_order: number;
      cancelled: boolean;
    }>`
      select deq.question_id, coalesce(en.prompt, '') as prompt_en, s.name_en as subject_name,
             q.status, deq.sort_order, deq.cancelled
      from daily_exam_questions deq
      join questions q on q.id = deq.question_id
      join subjects s on s.id = q.subject_id
      left join question_translations en on en.question_id = q.id and en.locale = 'en'
      where deq.exam_id = ${data}
      order by deq.sort_order, deq.question_id
    `;
    return {
      ...mapExam(rows[0]),
      questionIds: questions.map((q) => q.question_id),
      questions: questions.map((q) => ({
        id: q.question_id,
        promptEn: q.prompt_en,
        subjectName: q.subject_name,
        status: q.status,
        cancelled: Boolean(q.cancelled),
      })),
    };
  });

export const cancelExamQuestion = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { examId: number; questionId: string }) => {
    const examId = Number(input?.examId);
    const questionId = String(input?.questionId ?? "").trim();
    if (!Number.isInteger(examId) || !questionId) throw new Error("Missing question.");
    return { examId, questionId };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await requireActive(sql, context.userId, ["ADMIN"]);
    const updated = await sql<{ question_id: string }>`
      update daily_exam_questions
      set cancelled = true
      where exam_id = ${data.examId} and question_id = ${data.questionId} and cancelled = false
      returning question_id
    `;
    if (!updated[0]) throw new Error("That question is not on this paper.");
    await rescoreExam(sql, data.examId);
    await audit(sql, context.userId, "cancel_question", "exam", String(data.examId), data.questionId);
    return { ok: true };
  });

function parseExamInput(raw: ExamInput): ExamInput {
  if (!raw || typeof raw !== "object") throw new Error("Invalid examination.");
  const examDate = String(raw.examDate ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(examDate)) throw new Error("Choose the examination date.");
  const title = String(raw.title ?? "").trim();
  if (title.length < 3 || title.length > 120) throw new Error("Give the examination a title.");
  const duration = Number(raw.durationMinutes);
  if (!Number.isInteger(duration) || duration < 1 || duration > 180) {
    throw new Error("Duration must be between 1 and 180 minutes.");
  }
  const status: ExamStatus =
    raw.status === "published" || raw.status === "cancelled" ? raw.status : "draft";
  const reveal: RevealMode =
    raw.reveal === "never" || raw.reveal === "after_submit" ? raw.reveal : "after_window";
  const startsAt = raw.startsAt ? istLocalToIso(raw.startsAt) : null;
  const endsAt = raw.endsAt ? istLocalToIso(raw.endsAt) : null;
  if (startsAt && endsAt && new Date(endsAt).getTime() <= new Date(startsAt).getTime()) {
    throw new Error("The end time must be after the start time.");
  }
  const questionIds = Array.isArray(raw.questionIds)
    ? [...new Set(raw.questionIds.map(String).filter(Boolean))]
    : [];
  if (status === "published" && questionIds.length === 0) {
    throw new Error("Add at least one published question before publishing.");
  }
  return {
    id: raw.id ? Number(raw.id) : undefined,
    examDate,
    title,
    durationMinutes: duration,
    startsAt,
    endsAt,
    status,
    reveal,
    answersAt: raw.answersAt ? istLocalToIso(raw.answersAt) : null,
    questionIds,
  };
}

async function replaceExamQuestions(sql: Sql, examId: number, questionIds: string[]) {
  if (questionIds.length) {
    const params = questionIds;
    const placeholders = questionIds.map((_, i) => `$${i + 1}`).join(", ");
    const found = await sql.query<{ id: string; status: string }>(
      `select id, status from questions where id in (${placeholders})`,
      params,
    );
    if (found.length !== questionIds.length) throw new Error("One of the selected questions no longer exists.");
    const blocked = found.find((q) => q.status !== "published");
    if (blocked) throw new Error("Only published questions can be placed on an examination.");
  }
  const attempts = await sql<{ n: number }>`
    select count(*)::int as n from student_exam_attempts t
    where t.exam_id = ${examId}
      and t.student_user_id not in (select user_id from profiles where username = 'test')
  `;
  const current = await sql<{ question_id: string; sort_order: number }>`
    select question_id, sort_order from daily_exam_questions where exam_id = ${examId} order by sort_order
  `;
  const same =
    current.length === questionIds.length && current.every((q, i) => q.question_id === questionIds[i]);
  if (!same && attempts[0].n > 0) {
    throw new Error(
      "Students have already started. You can change the time window, but not the questions, unless you clear attempts.",
    );
  }
  if (same) return;
  await sql`delete from daily_exam_questions where exam_id = ${examId}`;
  for (let i = 0; i < questionIds.length; i += 1) {
    await sql`
      insert into daily_exam_questions (exam_id, question_id, sort_order)
      values (${examId}, ${questionIds[i]}, ${i + 1})
    `;
  }
}

export const saveExam = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: ExamInput) => parseExamInput(input))
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireActive(sql, context.userId, ["ADMIN"]);
    if (data.id) {
      const existing = await loadExam(sql, data.id);
      if (!existing) throw new Error("Examination not found.");
      await sql`
        update daily_exams set
          exam_date = ${data.examDate},
          title = ${data.title},
          duration_minutes = ${data.durationMinutes},
          starts_at = ${data.startsAt},
          ends_at = ${data.endsAt},
          status = ${data.status},
          reveal = ${data.reveal},
          answers_at = ${data.answersAt},
          updated_at = now()
        where id = ${data.id}
      `;
      await replaceExamQuestions(sql, data.id, data.questionIds);
      await audit(sql, context.userId, "save_exam", "exam", String(data.id), data.status);
      return { id: data.id };
    }
    const rows = await sql<{ id: number }>`
      insert into daily_exams (
        exam_date, title, duration_minutes, starts_at, ends_at, status, reveal, answers_at, created_by
      ) values (
        ${data.examDate}, ${data.title}, ${data.durationMinutes}, ${data.startsAt}, ${data.endsAt},
        ${data.status}, ${data.reveal}, ${data.answersAt}, ${me.user_id}
      )
      returning id
    `;
    await replaceExamQuestions(sql, rows[0].id, data.questionIds);
    await audit(sql, context.userId, "save_exam", "exam", String(rows[0].id), data.status);
    return { id: rows[0].id };
  });

export const clearExamAttempts = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((id: number) => {
    const n = Number(id);
    if (!Number.isInteger(n)) throw new Error("Missing examination.");
    return n;
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await requireActive(sql, context.userId, ["ADMIN"]);
    await sql`delete from student_exam_attempts where exam_id = ${data}`;
    await sql`
      update daily_exams set status = 'published', updated_at = now() where id = ${data}
    `;
    await audit(sql, context.userId, "clear_attempts", "exam", String(data), "");
    return { ok: true };
  });

export const resetStudentExam = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { username: string; day: string }) => {
    const username = String(input?.username ?? "").trim();
    const day = String(input?.day ?? "").slice(0, 10);
    if (!username || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Choose the student and the day.");
    return { username, day };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await requireActive(sql, context.userId, ["ADMIN"]);
    const student = await sql<{ user_id: string; full_name: string }>`
      select user_id, full_name from profiles
      where username = ${data.username} and role = 'STUDENT'
      limit 1
    `;
    if (!student[0]) throw new Error("Student not found.");
    const attempts = await sql<{ exam_id: number; duration_minutes: number }>`
      select t.exam_id, e.duration_minutes
      from student_exam_attempts t
      join daily_exams e on e.id = t.exam_id
      where t.student_user_id = ${student[0].user_id}
        and t.status = 'submitted'
        and e.exam_date = ${data.day}::date
    `;
    if (!attempts.length) throw new Error("This student has not submitted that paper.");
    for (const attempt of attempts) {
      await sql`
        delete from student_exam_attempts
        where exam_id = ${attempt.exam_id} and student_user_id = ${student[0].user_id}
      `;
      await sql`
        insert into exam_reopens (exam_id, student_user_id, until)
        values (${attempt.exam_id}, ${student[0].user_id}, now() + (${attempt.duration_minutes} * interval '1 minute'))
        on conflict (exam_id, student_user_id) do update set until = excluded.until
      `;
    }
    await audit(sql, context.userId, "reset_student", "exam", data.day, student[0].full_name);
    return { ok: true };
  });

export const publishExam = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((id: number) => {
    const n = Number(id);
    if (!Number.isInteger(n)) throw new Error("Missing examination.");
    return n;
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await requireActive(sql, context.userId, ["ADMIN"]);
    const exam = await loadExam(sql, data);
    if (!exam) throw new Error("Examination not found.");
    await sql`update daily_exams set status = 'published', updated_at = now() where id = ${data}`;
    await audit(sql, context.userId, "publish_exam", "exam", String(data), "");
    return { ok: true };
  });

export const deleteExam = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((id: number) => {
    const n = Number(id);
    if (!Number.isInteger(n)) throw new Error("Missing examination.");
    return n;
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await requireActive(sql, context.userId, ["ADMIN"]);
    await sql`delete from daily_exams where id = ${data}`;
    await audit(sql, context.userId, "delete_exam", "exam", String(data), "");
    return { ok: true };
  });

export const getStudentHome = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<StudentHome> => {
    const sql = await getSql();
    const me = await requireActive(sql, context.userId, ["STUDENT"]);
    const today = todayIst();
    const from = addDays(today, -21);
    const to = addDays(today, 14);
    const now = new Date();
    const exams = await sql<{
      id: number;
      exam_date: string;
      title: string;
      duration_minutes: number;
      starts_at: unknown;
      ends_at: unknown;
      attempt_id: number | null;
      attempt_status: "in_progress" | "submitted" | null;
      percentage: unknown;
      marks: unknown;
      max_marks: unknown;
      status: string;
      answers_at: unknown;
      reopen_until: unknown;
    }>`
      select e.id, e.exam_date::text as exam_date, e.title, e.duration_minutes, e.starts_at, e.ends_at,
             e.status, e.answers_at, t.id as attempt_id, t.status as attempt_status,
             r.percentage, r.marks, r.max_marks, er.until as reopen_until
      from daily_exams e
      left join student_exam_attempts t
        on t.exam_id = e.id and t.student_user_id = ${me.user_id}
      left join results r on r.attempt_id = t.id
      left join exam_reopens er
        on er.exam_id = e.id and er.student_user_id = ${me.user_id} and er.until > now()
      where (
          (
            (e.status = 'published' or (${me.username} = 'test' and e.status = 'draft'))
            and e.exam_date between ${from} and ${to}
          )
          or (
            ${me.username} = 'test'
            and e.status in ('draft', 'published')
            and e.exam_date > ${to}
          )
        )
      order by e.exam_date desc, e.id desc
    `;
    const statsRow = await sql<{ exams: number; average: unknown; correct: unknown; answered: unknown }>`
      select count(*)::int as exams,
             coalesce(avg(r.percentage), 0) as average,
             coalesce(sum(r.correct_count) filter (
               where e.answers_at is not null and e.answers_at <= now()
             ), 0) as correct,
             coalesce(sum(r.correct_count + r.incorrect_count + r.unanswered_count) filter (
               where e.answers_at is not null and e.answers_at <= now()
             ), 0) as answered
      from results r
      join daily_exams e on e.id = r.exam_id
      where r.student_user_id = ${me.user_id}
    `;
    let leaderboard: StudentHome["leaderboard"] = null;
    let myRank: number | null = null;
    return {
      cards: exams.map((e) => {
        const startsAt = asIso(e.starts_at);
        const endsAt = asIso(e.ends_at);
        const scheduled = examPhase(
          { exam_date: asDay(e.exam_date) ?? "", starts_at: startsAt, ends_at: endsAt },
          now,
        );
        const early = me.username === "test" && (e.status === "draft" || scheduled === "upcoming");
        const reopened = e.reopen_until != null;
        return {
          id: e.id,
          examDate: asDay(e.exam_date) ?? "",
          title: me.username === "test" && e.status === "draft" ? `${e.title} (draft)` : e.title,
          durationMinutes: e.duration_minutes,
          startsAt,
          endsAt,
          phase: early || reopened ? "open" : scheduled,
          attemptId: e.attempt_id,
          attemptStatus: e.attempt_status,
          percentage: e.percentage == null ? null : round2(asNum(e.percentage)),
          marks: e.marks == null ? null : round2(asNum(e.marks)),
          maxMarks: e.max_marks == null ? null : round2(asNum(e.max_marks)),
          answersAt: asIso(e.answers_at),
          answersOpen: answersAreOpen(e.answers_at, now),
        };
      }),
      stats: {
        exams: statsRow[0]?.exams ?? 0,
        average: round2(asNum(statsRow[0]?.average)),
        correct: asNum(statsRow[0]?.correct),
        answered: asNum(statsRow[0]?.answered),
      },
      leaderboard,
      myRank,
    };
  });

async function buildPaper(sql: Sql, attemptId: number, medium: Medium): Promise<AttemptPaper> {
  const attempt = await sql<{
    id: number;
    exam_id: number;
    status: string;
    started_at: unknown;
    student_user_id: string;
    language_code: string;
  }>`
    select id, exam_id, status, started_at, student_user_id, language_code
    from student_exam_attempts where id = ${attemptId}
  `;
  const row = attempt[0];
  const exam = await loadExam(sql, row.exam_id);
  if (!exam) throw new Error("Examination not found.");
  const deadline = deadlineFor(
    new Date(asIso(row.started_at) ?? Date.now()),
    exam.duration_minutes,
    await clockEnd(sql, exam, row.student_user_id),
  );
  const locale = medium === "ml" ? "ml" : "en";
  const questions = await sql<{
    id: string;
    sort_order: number;
    prompt: string;
    fallback: string;
    option_count: number;
    has_image: boolean;
    subject_code: string;
    subject_name: string;
  }>`
    select q.id, deq.sort_order,
           coalesce(tr.prompt, '') as prompt,
           coalesce(fb.prompt, '') as fallback,
           q.option_count,
           exists(select 1 from question_images i where i.question_id = q.id) as has_image,
           s.code as subject_code,
           s.name_en as subject_name
    from daily_exam_questions deq
    join questions q on q.id = deq.question_id
    join subjects s on s.id = q.subject_id
    left join question_translations tr on tr.question_id = q.id and tr.locale = ${locale}
    left join question_translations fb on fb.question_id = q.id and fb.locale = ${locale === "ml" ? "en" : "ml"}
    where deq.exam_id = ${row.exam_id}
      and (
        s.kind <> 'first_language'
        or ${row.language_code} = ''
        or s.code = ${row.language_code}
      )
    order by deq.sort_order, q.id
  `;
  const optionRows = await sql<{ question_id: string; option_key: OptionKey; text_ml: string; text_en: string }>`
    select o.question_id, o.option_key, o.text_ml, o.text_en
    from question_options o
    join daily_exam_questions deq on deq.question_id = o.question_id
    where deq.exam_id = ${row.exam_id}
    order by o.option_key
  `;
  const answers = await sql<{ question_id: string; selected_option: string | null }>`
    select question_id, selected_option from student_answers where attempt_id = ${attemptId}
  `;
  const answerMap: Record<string, string | null> = {};
  for (const a of answers) answerMap[a.question_id] = a.selected_option;
  return {
    attemptId,
    examId: row.exam_id,
    title: exam.title,
    examDate: asDay(exam.exam_date) ?? "",
    medium,
    deadlineAt: deadline.toISOString(),
    serverNow: new Date().toISOString(),
    submitted: row.status === "submitted",
    questions: questions.map((q, index) => ({
      id: q.id,
      number: index + 1,
      prompt: (q.prompt || q.fallback).trim(),
      hasImage: Boolean(q.has_image),
      rtl: isRtlSubject(q.subject_code, q.subject_name),
      options: optionRows
        .filter((o) => o.question_id === q.id)
        .slice(0, q.option_count)
        .map((o) => ({
          key: o.option_key,
          text: (locale === "ml" ? o.text_ml || o.text_en : o.text_en || o.text_ml).trim(),
        })),
    })),
    answers: answerMap,
  };
}

export const examLanguageChoice = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((examId: number) => {
    const n = Number(examId);
    if (!Number.isInteger(n)) throw new Error("Missing examination.");
    return n;
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireActive(sql, context.userId, ["STUDENT"]);
    const languages = await sql<{ code: string; name_en: string; name_ml: string }>`
      select s.code, s.name_en, s.name_ml
      from daily_exam_questions deq
      join questions q on q.id = deq.question_id
      join subjects s on s.id = q.subject_id
      where deq.exam_id = ${data} and s.kind = 'first_language'
      group by s.id, s.code, s.name_en, s.name_ml, s.sort_order
      order by s.sort_order, s.code
    `;
    const attempt = await sql<{ id: number; language_code: string; status: string; medium: string }>`
      select id, language_code, status, medium from student_exam_attempts
      where exam_id = ${data} and student_user_id = ${me.user_id}
    `;
    const storedMedium = attempt[0]?.medium === "ml" || attempt[0]?.medium === "en" ? attempt[0].medium : "";
    return {
      attemptId: attempt[0]?.id ?? null,
      chosen: attempt[0]?.language_code ?? "",
      medium: storedMedium,
      submitted: attempt[0]?.status === "submitted",
      started: attempt[0]?.status === "in_progress",
      options: languages.map((row) => ({ code: row.code, nameEn: row.name_en, nameMl: row.name_ml })),
    };
  });

async function lockMedium(sql: Sql, attemptId: number, stored: string, chosen: string, profile: Medium): Promise<Medium> {
  const have: Medium | "" = stored === "ml" || stored === "en" ? stored : "";
  const next: Medium = have || (chosen === "ml" || chosen === "en" ? chosen : profile);
  if (!have) {
    await sql`update student_exam_attempts set medium = ${next} where id = ${attemptId} and medium = ''`;
  }
  return next;
}

export const openAttempt = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { examId: number; languageCode?: string; medium?: Medium }) => {
    const n = Number(input?.examId);
    if (!Number.isInteger(n)) throw new Error("Missing examination.");
    const medium: Medium | "" = input?.medium === "ml" || input?.medium === "en" ? input.medium : "";
    return { examId: n, languageCode: String(input?.languageCode ?? "").trim(), medium };
  })
  .handler(async ({ context, data }): Promise<AttemptPaper> => {
    const sql = await getSql();
    const me = await requireActive(sql, context.userId, ["STUDENT"]);
    const exam = await loadExam(sql, data.examId);
    const draftCheck = me.username === "test" && exam?.status === "draft";
    if (!exam || exam.status === "cancelled" || (exam.status !== "published" && !draftCheck)) {
      throw new Error("This examination is not open.");
    }
    const languages = await sql<{ code: string }>`
      select s.code
      from daily_exam_questions deq
      join questions q on q.id = deq.question_id
      join subjects s on s.id = q.subject_id
      where deq.exam_id = ${data.examId} and s.kind = 'first_language'
      group by s.code
    `;
    const codes = new Set(languages.map((row) => row.code));
    const now = new Date();
    const existing = await sql<{
      id: number;
      status: "in_progress" | "submitted";
      started_at: unknown;
      language_code: string;
      medium: string;
    }>`
      select id, status, started_at, language_code, medium from student_exam_attempts
      where exam_id = ${data.examId} and student_user_id = ${me.user_id}
    `;
    if (existing[0]?.status === "submitted") {
      throw new Error("You have already submitted this examination.");
    }
    const picked = codes.has(data.languageCode) ? data.languageCode : "";
    if (existing[0]?.status === "in_progress") {
      let language = existing[0].language_code;
      if (codes.size > 0 && !language) {
        if (!picked) throw new Error("Choose your language.");
        await sql`
          update student_exam_attempts set language_code = ${picked}
          where id = ${existing[0].id} and language_code = ''
        `;
        language = picked;
      }
      const deadline = deadlineFor(
        new Date(asIso(existing[0].started_at) ?? now.toISOString()),
        exam.duration_minutes,
        draftCheck ? null : asIso(exam.ends_at),
      );
      if (now.getTime() > deadline.getTime()) {
        await scoreAttempt(sql, existing[0].id, true);
        await audit(sql, context.userId, "auto_submit", "attempt", String(existing[0].id), "");
        throw new Error("Time is up. Your answers were submitted.");
      }
      return buildPaper(sql, existing[0].id, await lockMedium(sql, existing[0].id, existing[0].medium, data.medium, me.medium));
    }
    if (codes.size > 0 && !picked) throw new Error("Choose your language.");
    const phase = examPhase(
      {
        exam_date: asDay(exam.exam_date) ?? "",
        starts_at: asIso(exam.starts_at),
        ends_at: asIso(exam.ends_at),
      },
      now,
    );
    const reopened = await sql<{ n: number }>`
      select 1 as n from exam_reopens
      where exam_id = ${exam.id} and student_user_id = ${me.user_id} and until > now()
      limit 1
    `;
    if (!reopened[0] && me.username !== "test" && phase !== "open") throw new Error("This examination is not open.");
    if (!reopened[0] && me.username === "test" && !draftCheck && phase === "closed") throw new Error("This examination is not open.");
    const locked = data.medium === "ml" || data.medium === "en" ? data.medium : me.medium;
    const created = await sql<{ id: number }>`
      insert into student_exam_attempts (exam_id, student_user_id, language_code, medium)
      values (${data.examId}, ${me.user_id}, ${picked}, ${locked})
      on conflict (exam_id, student_user_id) do nothing
      returning id
    `;
    const attemptId =
      created[0]?.id ??
      (
        await sql<{ id: number }>`
          select id from student_exam_attempts
          where exam_id = ${data.examId} and student_user_id = ${me.user_id}
        `
      )[0].id;
    if (!created[0] && picked) {
      await sql`
        update student_exam_attempts set language_code = ${picked}
        where id = ${attemptId} and language_code = ''
      `;
    }
    await audit(sql, context.userId, "start_exam", "attempt", String(attemptId), picked || String(data.examId));
    return buildPaper(sql, attemptId, await lockMedium(sql, attemptId, "", data.medium, me.medium));
  });

export const clearTestAttempts = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const sql = await getSql();
    const me = await requireActive(sql, context.userId, ["STUDENT"]);
    if (me.username !== "test") return { ok: true };
    await sql`delete from student_exam_attempts where student_user_id = ${me.user_id}`;
    return { ok: true };
  });

async function ownAttempt(sql: Sql, attemptId: number, userId: string) {
  const rows = await sql<{
    id: number;
    exam_id: number;
    status: "in_progress" | "submitted";
    started_at: unknown;
    student_user_id: string;
  }>`
    select id, exam_id, status, started_at, student_user_id
    from student_exam_attempts where id = ${attemptId}
  `;
  const row = rows[0];
  if (!row || row.student_user_id !== userId) throw new Error("That examination paper was not found.");
  return row;
}

export const saveAnswer = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { attemptId: number; questionId: string; option: OptionKey | null }) => {
    if (!Number.isInteger(Number(input?.attemptId)) || !input?.questionId) {
      throw new Error("Missing answer.");
    }
    const option = input.option == null ? null : input.option;
    if (option !== null && !isOptionKey(option)) throw new Error("Choose an option.");
    return {
      attemptId: Number(input.attemptId),
      questionId: String(input.questionId),
      option,
    };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireActive(sql, context.userId, ["STUDENT"]);
    const attempt = await ownAttempt(sql, data.attemptId, me.user_id);
    if (attempt.status !== "in_progress") throw new Error("This examination is already submitted.");
    const exam = await loadExam(sql, attempt.exam_id);
    if (!exam) throw new Error("Examination not found.");
    const deadline = deadlineFor(
      new Date(asIso(attempt.started_at) ?? Date.now()),
      exam.duration_minutes,
      await clockEnd(sql, exam, me.user_id),
    );
    if (Date.now() > deadline.getTime()) {
      await scoreAttempt(sql, attempt.id, true);
      throw new Error("Time is up. Your answers were submitted.");
    }
    const allowed = await sql<{ option_count: number }>`
      select q.option_count
      from daily_exam_questions deq
      join questions q on q.id = deq.question_id
      join subjects s on s.id = q.subject_id
      join student_exam_attempts t on t.id = ${data.attemptId}
      where deq.exam_id = ${attempt.exam_id}
        and deq.question_id = ${data.questionId}
        and (
          s.kind <> 'first_language'
          or t.language_code = ''
          or s.code = t.language_code
        )
    `;
    if (!allowed[0]) throw new Error("That question is not on this paper.");
    if (data.option) {
      const max = allowed[0].option_count === 3 ? 3 : 4;
      if (KEYS.indexOf(data.option) >= max) throw new Error("That option is not on this question.");
    }
    await sql`
      insert into student_answers (attempt_id, question_id, selected_option)
      values (${data.attemptId}, ${data.questionId}, ${data.option})
      on conflict (attempt_id, question_id)
      do update set selected_option = excluded.selected_option
    `;
    return { deadlineAt: deadline.toISOString(), serverNow: new Date().toISOString() };
  });

export const submitAttempt = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { attemptId: number; auto?: boolean }) => {
    if (!Number.isInteger(Number(input?.attemptId))) throw new Error("Missing paper.");
    return { attemptId: Number(input.attemptId), auto: Boolean(input.auto) };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireActive(sql, context.userId, ["STUDENT"]);
    const attempt = await ownAttempt(sql, data.attemptId, me.user_id);
    if (attempt.status === "in_progress") {
      await scoreAttempt(sql, attempt.id, data.auto);
      await audit(
        sql,
        context.userId,
        data.auto ? "auto_submit" : "submit",
        "attempt",
        String(attempt.id),
        "",
      );
    }
    return { attemptId: attempt.id };
  });

export const getResult = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { attemptId: number; medium?: Medium; withAnswers?: boolean }) => {
    if (!Number.isInteger(Number(input?.attemptId))) throw new Error("Missing result.");
    const medium: Medium | undefined = input.medium === "ml" || input.medium === "en" ? input.medium : undefined;
    return { attemptId: Number(input.attemptId), medium, withAnswers: Boolean(input?.withAnswers) };
  })
  .handler(async ({ context, data }): Promise<AttemptResult> => {
    const sql = await getSql();
    const me = await requireActive(sql, context.userId);
    const attempt = await sql<{
      id: number;
      exam_id: number;
      status: string;
      student_user_id: string;
      submitted_at: unknown;
      auto_submitted: boolean;
      language_code: string;
    }>`
      select id, exam_id, status, student_user_id, submitted_at, auto_submitted, language_code
      from student_exam_attempts where id = ${data.attemptId}
    `;
    const row = attempt[0];
    if (!row) throw new Error("Result not found.");
    if (me.role === "STUDENT" && row.student_user_id !== me.user_id) throw new Error("Result not found.");
    if (me.role === "TEACHER") throw new Error("You do not have permission to open this result.");
    if (row.status !== "submitted") throw new Error("This examination is still in progress.");
    const exam = await loadExam(sql, row.exam_id);
    if (!exam) throw new Error("Examination not found.");
    const student = await sql<{ full_name: string; medium: Medium }>`
      select full_name, medium from profiles where user_id = ${row.student_user_id}
    `;
    const medium = data.medium ?? (me.role === "STUDENT" ? me.medium : "en");
    const locale = medium === "ml" ? "ml" : "en";
    const result = await sql<{
      correct_count: number;
      incorrect_count: number;
      unanswered_count: number;
      total_count: number;
      marks: unknown;
      max_marks: unknown;
      percentage: unknown;
      rank: number;
      cohort: number;
    }>`
      select r.correct_count, r.incorrect_count, r.unanswered_count, r.total_count,
             r.marks, r.max_marks, r.percentage,
             (
               select count(*)::int from results r2
               where r2.exam_id = r.exam_id
                 and r2.student_user_id not in (select user_id from profiles where username = 'test')
                 and (r2.percentage > r.percentage
                   or (r2.percentage = r.percentage and r2.created_at < r.created_at))
             ) + 1 as rank,
             (select count(*)::int from results r3
               where r3.exam_id = r.exam_id
                 and r3.student_user_id not in (select user_id from profiles where username = 'test')) as cohort
      from results r where r.attempt_id = ${row.id}
    `;
    const scored = result[0];
    const subjects = await sql<{ name_en: string; name_ml: string; total: number; correct: number }>`
      select s.name_en, s.name_ml,
             count(*)::int as total,
             count(*) filter (
               where a.selected_option is not null and a.selected_option = q.correct_option
             )::int as correct
      from daily_exam_questions deq
      join questions q on q.id = deq.question_id
      join subjects s on s.id = q.subject_id
      left join student_answers a on a.question_id = q.id and a.attempt_id = ${row.id}
      where deq.exam_id = ${row.exam_id}
        and deq.cancelled = false
        and (
          s.kind <> 'first_language'
          or ${row.language_code} = ''
          or s.code = ${row.language_code}
        )
      group by s.id, s.name_en, s.name_ml, s.sort_order
      order by s.sort_order
    `;
    const now = new Date();
    const answersAt = asIso(exam.answers_at);
    const open = answersAreOpen(exam.answers_at, now);
    if (me.role === "STUDENT" && data.withAnswers && !open) {
      throw new Error("The answer key is not published yet.");
    }
    const reveal = me.role === "ADMIN" || open;
    const settings = await readSettings(sql);
    const showRank = settings.leaderboardEnabled && me.role !== "STUDENT";
    const questions = await sql<{
      id: string;
      sort_order: number;
      prompt: string;
      fallback: string;
      option_count: number;
      correct_option: string;
      explanation: string;
      explanation_fallback: string;
      selected_option: string | null;
      has_image: boolean;
      cancelled: boolean;
      subject_code: string;
      subject_name: string;
    }>`
      select q.id, deq.sort_order,
             coalesce(tr.prompt, '') as prompt,
             coalesce(fb.prompt, '') as fallback,
             q.option_count, q.correct_option,
             case when ${locale} = 'ml' then q.explanation_ml else q.explanation_en end as explanation,
             case when ${locale} = 'ml' then q.explanation_en else q.explanation_ml end as explanation_fallback,
             a.selected_option,
             exists(select 1 from question_images i where i.question_id = q.id) as has_image,
             deq.cancelled,
             s.code as subject_code,
             s.name_en as subject_name
      from daily_exam_questions deq
      join questions q on q.id = deq.question_id
      join subjects s on s.id = q.subject_id
      left join question_translations tr on tr.question_id = q.id and tr.locale = ${locale}
      left join question_translations fb on fb.question_id = q.id and fb.locale <> ${locale}
      left join student_answers a on a.attempt_id = ${row.id} and a.question_id = q.id
      where deq.exam_id = ${row.exam_id}
        and (
          s.kind <> 'first_language'
          or ${row.language_code} = ''
          or s.code = ${row.language_code}
        )
      order by deq.sort_order, q.id
    `;
    const optionRows = await sql<{ question_id: string; option_key: string; text_ml: string; text_en: string }>`
      select question_id, option_key, text_ml, text_en
      from question_options
      where question_id in (
        select question_id from daily_exam_questions where exam_id = ${row.exam_id}
      )
      order by option_key
    `;
    return {
      attemptId: row.id,
      examId: row.exam_id,
      title: exam.title,
      examDate: asDay(exam.exam_date) ?? "",
      studentName: student[0]?.full_name ?? "Student",
      submittedAt: asIso(row.submitted_at),
      autoSubmitted: row.auto_submitted,
      correct: reveal ? (scored?.correct_count ?? 0) : 0,
      incorrect: reveal ? (scored?.incorrect_count ?? 0) : 0,
      unanswered: reveal ? (scored?.unanswered_count ?? 0) : 0,
      total: scored?.total_count ?? questions.length,
      marks: round2(asNum(scored?.marks)),
      maxMarks: round2(asNum(scored?.max_marks)),
      percentage: round2(asNum(scored?.percentage)),
      rank: showRank ? (scored?.rank ?? null) : null,
      cohort: showRank ? (scored?.cohort ?? null) : null,
      bySubject: reveal
        ? subjects.map((s) => ({
            nameEn: s.name_en,
            nameMl: s.name_ml,
            correct: s.correct,
            total: s.total,
          }))
        : [],
      reveal,
      answersAt,
      questions: reveal
        ? questions.map((q, index) => ({
            id: q.id,
            number: index + 1,
            prompt: (q.prompt || q.fallback).trim(),
            hasImage: Boolean(q.has_image),
            rtl: isRtlSubject(q.subject_code, q.subject_name),
            selected: q.selected_option,
            correctOption: !q.cancelled ? q.correct_option : null,
            isCorrect: !q.cancelled ? q.selected_option != null && q.selected_option === q.correct_option : null,
            explanation: !q.cancelled ? (q.explanation || q.explanation_fallback || "").trim() || null : null,
            counted: !q.cancelled,
            options: optionRows
              .filter((o) => o.question_id === q.id)
              .slice(0, q.option_count)
              .map((o) => ({
                key: o.option_key,
                text: (locale === "ml" ? o.text_ml || o.text_en : o.text_en || o.text_ml).trim(),
              })),
          }))
        : [],
    };
  });

export const getTeacherBoard = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<{ subjects: SubjectPerf[]; students: StudentPerf[] }> => {
    const sql = await getSql();
    const me = await requireActive(sql, context.userId, ["TEACHER"]);
    const mine = await subjectRefs(sql, me.user_id);
    const ids = mine.map((s) => s.id);
    if (!ids.length) return { subjects: [], students: [] };
    const placeholders = ids.map((_, i) => `$${i + 1}`).join(", ");
    const subjects = await sql.query<{ name_en: string; name_ml: string; correct: number; answered: number }>(
      `select s.name_en, s.name_ml,
              count(*) filter (where a.selected_option = q.correct_option)::int as correct,
              count(*)::int as answered
       from student_answers a
       join student_exam_attempts t on t.id = a.attempt_id and t.status = 'submitted'
       join questions q on q.id = a.question_id
       join subjects s on s.id = q.subject_id
       where q.subject_id in (${placeholders})
         and t.student_user_id not in (select user_id from profiles where username = 'test')
         and not exists (
           select 1 from daily_exam_questions deq
           where deq.exam_id = t.exam_id and deq.question_id = a.question_id and deq.cancelled
         )
       group by s.id, s.name_en, s.name_ml, s.sort_order
       order by s.sort_order`,
      ids,
    );
    const students = await sql.query<{ name: string; subject: string; correct: number; answered: number }>(
      `select p.full_name as name, s.name_en as subject,
              count(*) filter (where a.selected_option = q.correct_option)::int as correct,
              count(*)::int as answered
       from student_answers a
       join student_exam_attempts t on t.id = a.attempt_id and t.status = 'submitted'
       join profiles p on p.user_id = t.student_user_id
       join questions q on q.id = a.question_id
       join subjects s on s.id = q.subject_id
       where q.subject_id in (${placeholders})
         and p.username <> 'test'
         and not exists (
           select 1 from daily_exam_questions deq
           where deq.exam_id = t.exam_id and deq.question_id = a.question_id and deq.cancelled
         )
       group by p.user_id, p.full_name, s.id, s.name_en
       order by p.full_name, s.name_en`,
      ids,
    );
    return {
      subjects: subjects.map((s) => ({
        nameEn: s.name_en,
        nameMl: s.name_ml,
        correct: s.correct,
        answered: s.answered,
      })),
      students,
    };
  });

export const getAdminOverview = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<AdminOverview> => {
    const sql = await getSql();
    await requireActive(sql, context.userId, ["ADMIN"]);
    const today = todayIst();
    const counts = await sql<{
      students: number;
      teachers: number;
      admins: number;
      published: number;
      drafts: number;
      exams_today: number;
      submissions_today: number;
    }>`
      select
        (select count(*)::int from profiles where role = 'STUDENT' and username <> 'test') as students,
        (select count(*)::int from profiles where role = 'TEACHER') as teachers,
        (select count(*)::int from profiles where role = 'ADMIN') as admins,
        (select count(*)::int from questions where status = 'published') as published,
        (select count(*)::int from questions where status in ('draft', 'review')) as drafts,
        (select count(*)::int from daily_exams where exam_date = ${today} and status = 'published') as exams_today,
        (select count(*)::int from results r
          join daily_exams e on e.id = r.exam_id
          where e.exam_date = ${today}
            and r.student_user_id not in (select user_id from profiles where username = 'test')) as submissions_today
    `;
    const row = counts[0];
    return {
      students: row?.students ?? 0,
      teachers: row?.teachers ?? 0,
      admins: row?.admins ?? 0,
      publishedQuestions: row?.published ?? 0,
      draftQuestions: row?.drafts ?? 0,
      examsToday: row?.exams_today ?? 0,
      submissionsToday: row?.submissions_today ?? 0,
    };
  });

export const getReports = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { from: string; to: string }) => {
    const from = String(input?.from ?? "").slice(0, 10);
    const to = String(input?.to ?? "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
      throw new Error("Choose a date range.");
    }
    return { from, to };
  })
  .handler(async ({ context, data }): Promise<ReportBundle> => {
    const sql = await getSql();
    await requireActive(sql, context.userId, ["ADMIN"]);
    const settings = await readSettings(sql);
    const byDate = await sql<{ exam_date: string; title: string; attempts: number; average: unknown }>`
      select e.exam_date::text as exam_date, e.title,
             count(r.id)::int as attempts,
             coalesce(avg(r.percentage), 0) as average
      from daily_exams e
      left join results r on r.exam_id = e.id
        and r.student_user_id not in (select user_id from profiles where username = 'test')
      where e.status = 'published'
        and e.exam_date between ${data.from} and ${data.to}
      group by e.id, e.exam_date, e.title
      order by e.exam_date desc, e.id desc
    `;
    const bySubject = await sql<{ name_en: string; name_ml: string; correct: number; answered: number }>`
      select s.name_en, s.name_ml,
             count(*) filter (where a.selected_option = q.correct_option)::int as correct,
             count(*)::int as answered
      from student_answers a
      join student_exam_attempts t on t.id = a.attempt_id and t.status = 'submitted'
      join daily_exams e on e.id = t.exam_id
      join questions q on q.id = a.question_id
      join subjects s on s.id = q.subject_id
      where e.status = 'published'
        and e.exam_date between ${data.from} and ${data.to}
        and t.student_user_id not in (select user_id from profiles where username = 'test')
        and not exists (
          select 1 from daily_exam_questions deq
          where deq.exam_id = t.exam_id and deq.question_id = a.question_id and deq.cancelled
        )
      group by s.id, s.name_en, s.name_ml, s.sort_order
      order by s.sort_order
    `;
    const published = await sql<{ id: number }>`
      select id
      from daily_exams
      where status = 'published'
        and exam_date between ${data.from} and ${data.to}
    `;
    const sizes = await sql<{ exam_id: number; kind: string; code: string; n: number }>`
      select deq.exam_id, s.kind, s.code, count(*)::int as n
      from daily_exam_questions deq
      join daily_exams e on e.id = deq.exam_id
      join questions q on q.id = deq.question_id
      join subjects s on s.id = q.subject_id
      where e.status = 'published'
        and deq.cancelled = false
        and e.exam_date between ${data.from} and ${data.to}
      group by deq.exam_id, s.kind, s.code
    `;
    const core = new Map<number, number>();
    const languages = new Map<number, { code: string; n: number }[]>();
    for (const row of sizes) {
      if (row.kind === "first_language") {
        const list = languages.get(row.exam_id) ?? [];
        list.push({ code: row.code, n: row.n });
        languages.set(row.exam_id, list);
      } else {
        core.set(row.exam_id, (core.get(row.exam_id) ?? 0) + row.n);
      }
    }
    const paperSize = (examId: number, language: string) => {
      const base = core.get(examId) ?? 0;
      const langs = languages.get(examId) ?? [];
      if (!langs.length) return base;
      const own = language ? langs.find((item) => item.code === language) : undefined;
      const extra = own ? own.n : Math.min(...langs.map((item) => item.n));
      return base + extra;
    };
    const examIds = published.map((row) => row.id);
    const rangeQuestions = examIds.reduce((sum, id) => sum + paperSize(id, ""), 0);
    const scored = await sql<{
      user_id: string;
      name: string;
      username: string;
      class_name: string;
      language_code: string;
      exam_id: number;
      correct: number;
      wrong: number;
      missed: number;
      marks: unknown;
      max_marks: unknown;
    }>`
      select p.user_id, p.full_name as name, p.username, p.class_name,
             t.language_code, r.exam_id,
             r.correct_count as correct, r.incorrect_count as wrong,
             r.unanswered_count as missed, r.marks, r.max_marks
      from results r
      join student_exam_attempts t on t.id = r.attempt_id
      join profiles p on p.user_id = r.student_user_id
      join daily_exams e on e.id = r.exam_id
      where e.status = 'published'
        and e.exam_date between ${data.from} and ${data.to}
        and p.role = 'STUDENT'
        and p.username <> 'test'
        and p.active = true
        and p.username not in (select username from report_omissions)
    `;
    const grouped = new Map<
      string,
      {
        name: string;
        username: string;
        className: string;
        language: string;
        exams: Set<number>;
        correct: number;
        wrong: number;
        missed: number;
        marks: number;
        max: number;
      }
    >();
    for (const row of scored) {
      let student = grouped.get(row.user_id);
      if (!student) {
        student = {
          name: row.name,
          username: row.username,
          className: row.class_name ?? "",
          language: "",
          exams: new Set(),
          correct: 0,
          wrong: 0,
          missed: 0,
          marks: 0,
          max: 0,
        };
        grouped.set(row.user_id, student);
      }
      if (row.language_code) student.language = row.language_code;
      if (student.exams.has(row.exam_id)) continue;
      student.exams.add(row.exam_id);
      student.correct += asNum(row.correct);
      student.wrong += asNum(row.wrong);
      student.missed += asNum(row.missed);
      student.marks += asNum(row.marks);
      student.max += asNum(row.max_marks);
    }
    const removed = await sql<{ n: number }>`
      select count(*)::int as n
      from daily_exam_questions deq
      join daily_exams e on e.id = deq.exam_id
      where deq.cancelled = true
        and e.status = 'published'
        and e.exam_date between ${data.from} and ${data.to}
    `;
    const absent = await sql<{ name: string; class_name: string; username: string }>`
      select p.full_name as name, p.class_name, p.username
      from profiles p
      where p.role = 'STUDENT'
        and p.active = true
        and p.username <> 'test'
        and p.username not in (select username from report_omissions)
        and not exists (
          select 1
          from student_exam_attempts t
          join daily_exams e on e.id = t.exam_id
          where t.student_user_id = p.user_id
            and t.status = 'submitted'
            and e.status = 'published'
            and e.exam_date between ${data.from} and ${data.to}
        )
      order by p.class_name, p.full_name
    `;
    const omitted = await sql<{ name: string; class_name: string; username: string }>`
      select coalesce(p.full_name, o.username) as name,
             coalesce(p.class_name, '') as class_name,
             o.username
      from report_omissions o
      left join profiles p on p.username = o.username
      order by o.username
    `;
    const ranked = [...grouped.values()]
      .map((student) => {
        let skipped = 0;
        for (const examId of examIds) {
          if (!student.exams.has(examId)) skipped += paperSize(examId, student.language);
        }
        const marks = student.marks;
        const max = student.max + skipped * settings.marksPerCorrect;
        return {
          name: student.name,
          username: student.username,
          className: student.className,
          papers: student.exams.size,
          attended: student.correct + student.wrong,
          correct: student.correct,
          wrong: student.wrong,
          missed: student.missed + skipped,
          marks: round2(marks),
          percentage: max > 0 ? round2(Math.max(0, (marks / max) * 100)) : 0,
        };
      })
      .sort((a, b) => b.percentage - a.percentage || b.correct - a.correct || a.name.localeCompare(b.name));
    return {
      byDate: byDate.map((r) => ({
        examDate: asDay(r.exam_date) ?? "",
        title: r.title,
        attempts: r.attempts,
        average: round2(asNum(r.average)),
      })),
      bySubject: bySubject.map((s) => ({
        nameEn: s.name_en,
        nameMl: s.name_ml,
        correct: s.correct,
        answered: s.answered,
      })),
      questionRemoved: (removed[0]?.n ?? 0) > 0,
      papersHeld: published.length,
      rangeQuestions,
      absent: absent.map((row) => ({ name: row.name, className: row.class_name ?? "", username: row.username })),
      omitted: omitted.map((row) => ({ name: row.name, className: row.class_name ?? "", username: row.username })),
      students: ranked,
    };
  });

export const omitReportStudent = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((username: string) => {
    const name = String(username ?? "").trim();
    if (!name || name.length > 40) throw new Error("Missing student.");
    return name;
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await requireActive(sql, context.userId, ["ADMIN"]);
    await sql`
      insert into report_omissions (username)
      values (${data})
      on conflict do nothing
    `;
    return { ok: true };
  });

export const restoreReportStudent = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((username: string) => {
    const name = String(username ?? "").trim();
    if (!name) throw new Error("Missing student.");
    return name;
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await requireActive(sql, context.userId, ["ADMIN"]);
    await sql`delete from report_omissions where username = ${data}`;
    return { ok: true };
  });

export const getSettings = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<Settings> => {
    const sql = await getSql();
    await requireActive(sql, context.userId, ["ADMIN"]);
    return readSettings(sql);
  });

export const saveSettings = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: Settings) => {
    const schoolName = String(input.schoolName ?? "").trim();
    if (schoolName.length < 3 || schoolName.length > 80) throw new Error("Enter the school name.");
    const marks = Number(input.marksPerCorrect);
    const negative = Number(input.negativeMark);
    const duration = Number(input.defaultDurationMinutes);
    if (!(marks > 0 && marks <= 20)) throw new Error("Marks per correct answer must be between 0 and 20.");
    if (!(negative >= 0 && negative <= 5)) throw new Error("Negative mark must be between 0 and 5.");
    if (!Number.isInteger(duration) || duration < 1 || duration > 180) {
      throw new Error("Default duration must be 1–180 minutes.");
    }
    return {
      schoolName,
      marksPerCorrect: marks,
      negativeMark: negative,
      leaderboardEnabled: Boolean(input.leaderboardEnabled),
      defaultDurationMinutes: duration,
      teachersMayPublish: Boolean(input.teachersMayPublish),
    } satisfies Settings;
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await requireActive(sql, context.userId, ["ADMIN"]);
    await sql`
      update application_settings set
        school_name = ${data.schoolName},
        marks_per_correct = ${data.marksPerCorrect},
        negative_mark = ${data.negativeMark},
        leaderboard_enabled = ${data.leaderboardEnabled},
        default_duration_minutes = ${data.defaultDurationMinutes},
        teachers_may_publish = ${data.teachersMayPublish},
        updated_at = now()
      where id = 1
    `;
    await audit(sql, context.userId, "settings", "settings", "1", data.schoolName);
    return { ok: true };
  });

export const listAnnouncements = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<Announcement[]> => {
    const sql = await getSql();
    await requireActive(sql, context.userId, ["ADMIN"]);
    const rows = await sql<{ id: number; title: string; body: string; active: boolean; created_at: unknown }>`
      select id, title, body, active, created_at from announcements order by created_at desc limit 40
    `;
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body,
      active: r.active,
      createdAt: asIso(r.created_at) ?? "",
    }));
  });

export const saveAnnouncement = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { id?: number; title: string; body: string; active: boolean }) => {
    const title = String(input.title ?? "").trim();
    const body = String(input.body ?? "").trim();
    if (title.length < 2 || body.length < 2) throw new Error("Write a title and a message.");
    return {
      id: input.id ? Number(input.id) : undefined,
      title: title.slice(0, 120),
      body: body.slice(0, 2000),
      active: Boolean(input.active),
    };
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    const me = await requireActive(sql, context.userId, ["ADMIN"]);
    if (data.id) {
      await sql`
        update announcements set title = ${data.title}, body = ${data.body}, active = ${data.active}
        where id = ${data.id}
      `;
      return { id: data.id };
    }
    const rows = await sql<{ id: number }>`
      insert into announcements (title, body, active, created_by)
      values (${data.title}, ${data.body}, ${data.active}, ${me.user_id})
      returning id
    `;
    return { id: rows[0].id };
  });

export const deleteAnnouncement = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((id: number) => {
    const n = Number(id);
    if (!Number.isInteger(n)) throw new Error("Missing announcement.");
    return n;
  })
  .handler(async ({ context, data }) => {
    const sql = await getSql();
    await requireActive(sql, context.userId, ["ADMIN"]);
    await sql`delete from announcements where id = ${data}`;
    await audit(sql, context.userId, "delete_announcement", "announcement", String(data), "");
    return { ok: true };
  });

export const listAudit = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<AuditRow[]> => {
    const sql = await getSql();
    await requireActive(sql, context.userId, ["ADMIN"]);
    const rows = await sql<{
      id: number;
      action: string;
      entity: string;
      detail: string;
      created_at: unknown;
      actor: string | null;
    }>`
      select a.id, a.action, a.entity, a.detail, a.created_at, p.full_name as actor
      from audit_logs a
      left join profiles p on p.user_id = a.actor_user_id
      order by a.id desc
      limit 40
    `;
    return rows.map((r) => ({
      id: r.id,
      action: r.action,
      entity: r.entity,
      detail: r.detail,
      createdAt: asIso(r.created_at) ?? "",
      actor: r.actor ?? "System",
    }));
  });
