export type Role = "ADMIN" | "TEACHER" | "STUDENT";
export type Medium = "ml" | "en";
export type QuestionStatus = "draft" | "review" | "published" | "rejected";
export type Difficulty = "easy" | "medium" | "hard";
export type RevealMode = "never" | "after_window" | "after_submit";
export type ExamStatus = "draft" | "published" | "cancelled";
export type OptionKey = "A" | "B" | "C" | "D";

export type SubjectRef = {
  id: number;
  code: string;
  nameEn: string;
  nameMl: string;
  kind: string;
};

export type Profile = {
  userId: string;
  role: Role;
  username: string;
  fullName: string;
  medium: Medium;
  active: boolean;
  mayPublish: boolean;
  subjects: SubjectRef[];
};

export type Announcement = {
  id: number;
  title: string;
  body: string;
  active: boolean;
  createdAt: string;
};

export type SessionDesk = {
  profile: Profile | null;
  schoolName: string;
  hasAdmin: boolean;
  announcements: Announcement[];
};

export type SchoolMeta = {
  schoolName: string;
  hasAdmin: boolean;
};

export type SubjectRow = SubjectRef & {
  active: boolean;
  sortOrder: number;
  questionCount: number;
};

export type Person = {
  userId: string;
  role: Role;
  username: string;
  fullName: string;
  className: string;
  medium: Medium;
  active: boolean;
  subjects: { id: number; nameEn: string }[];
};

export type StudentLogin = {
  username: string;
  fullName: string;
  className: string;
};

export type QuestionOption = {
  key: OptionKey;
  textMl: string;
  textEn: string;
};

export type QuestionListItem = {
  id: string;
  subjectId: number;
  subjectName: string;
  status: QuestionStatus;
  difficulty: Difficulty;
  appearOn: string | null;
  optionCount: number;
  correctOption: OptionKey;
  promptEn: string;
  promptMl: string;
  authorName: string;
  mine: boolean;
  updatedAt: string;
  hasImage: boolean;
  onPublishedExam: boolean;
};

export type QuestionDetail = QuestionListItem & {
  explanationMl: string;
  explanationEn: string;
  options: QuestionOption[];
  imageData: string | null;
};

export type QuestionInput = {
  id?: string;
  subjectId: number;
  optionCount: 3 | 4;
  correctOption: OptionKey;
  promptMl: string;
  promptEn: string;
  options: QuestionOption[];
  explanationMl: string;
  explanationEn: string;
  difficulty: Difficulty;
  appearOn: string | null;
  status: "draft" | "published" | "review";
  imageAction: "keep" | "set" | "clear";
  imageData?: string | null;
};

export type ExamSummary = {
  id: number;
  examDate: string;
  title: string;
  className: string;
  durationMinutes: number;
  startsAt: string | null;
  endsAt: string | null;
  status: ExamStatus;
  reveal: RevealMode;
  answersAt: string | null;
  questionCount: number;
  attemptCount: number;
};

export type ExamDetail = ExamSummary & {
  questionIds: string[];
  questions: { id: string; promptEn: string; subjectName: string; status: QuestionStatus; cancelled: boolean }[];
};

export type PreviewQuestion = {
  id: string;
  number: number;
  prompt: string;
  rtl: boolean;
  hasImage: boolean;
  correctOption: OptionKey;
  options: { key: OptionKey; text: string }[];
};

export type CheckQuestion = {
  id: string;
  promptEn: string;
  promptMl: string;
  correctOption: OptionKey;
  rtl: boolean;
  hasImage: boolean;
  options: { key: OptionKey; textEn: string; textMl: string }[];
};

export type PreviewPaper = {
  id: number;
  title: string;
  examDate: string;
  status: ExamStatus;
  questions: PreviewQuestion[];
};

export type WrittenPaper = {
  schoolName: string;
  title: string;
  examDate: string;
  className: string;
  durationMinutes: number;
  maxMarks: number;
  medium: Medium;
  checkCopy?: boolean;
  questions: {
    id: string;
    number: number;
    subject: string;
    prompt: string;
    rtl: boolean;
    image: string | null;
    correctOption?: string;
    options: { key: string; text: string }[];
  }[];
};

export type ExamInput = {
  id?: number;
  examDate: string;
  title: string;
  durationMinutes: number;
  startsAt: string | null;
  endsAt: string | null;
  status: ExamStatus;
  reveal: RevealMode;
  answersAt: string | null;
  questionIds: string[];
};

export type StudentExamCard = {
  id: number;
  examDate: string;
  title: string;
  durationMinutes: number;
  startsAt: string | null;
  endsAt: string | null;
  phase: "upcoming" | "open" | "closed";
  attemptId: number | null;
  attemptStatus: "in_progress" | "submitted" | null;
  percentage: number | null;
  marks: number | null;
  maxMarks: number | null;
  answersAt: string | null;
  answersOpen: boolean;
};

export type StudentHome = {
  cards: StudentExamCard[];
  stats: { exams: number; average: number; correct: number; answered: number };
  leaderboard: { rank: number; name: string; exams: number; percentage: number }[] | null;
  myRank: number | null;
};

export type PaperQuestion = {
  id: string;
  number: number;
  prompt: string;
  hasImage: boolean;
  rtl: boolean;
  options: { key: OptionKey; text: string }[];
};

export type AttemptPaper = {
  attemptId: number;
  examId: number;
  title: string;
  examDate: string;
  medium: Medium;
  deadlineAt: string;
  serverNow: string;
  submitted: boolean;
  questions: PaperQuestion[];
  answers: Record<string, string | null>;
};

export type ResultQuestion = {
  id: string;
  number: number;
  prompt: string;
  hasImage: boolean;
  rtl: boolean;
  selected: string | null;
  correctOption: string | null;
  isCorrect: boolean | null;
  explanation: string | null;
  counted: boolean;
  options: { key: string; text: string }[];
};

export type AttemptResult = {
  attemptId: number;
  examId: number;
  title: string;
  examDate: string;
  studentName: string;
  submittedAt: string | null;
  autoSubmitted: boolean;
  correct: number;
  incorrect: number;
  unanswered: number;
  total: number;
  marks: number;
  maxMarks: number;
  percentage: number;
  rank: number | null;
  cohort: number | null;
  bySubject: { nameEn: string; nameMl: string; correct: number; total: number }[];
  reveal: boolean;
  answersAt: string | null;
  questions: ResultQuestion[];
};

export type Settings = {
  schoolName: string;
  marksPerCorrect: number;
  negativeMark: number;
  leaderboardEnabled: boolean;
  defaultDurationMinutes: number;
  teachersMayPublish: boolean;
};

export type AdminOverview = {
  students: number;
  teachers: number;
  admins: number;
  publishedQuestions: number;
  draftQuestions: number;
  examsToday: number;
  submissionsToday: number;
};

export type SubjectPerf = {
  nameEn: string;
  nameMl: string;
  correct: number;
  answered: number;
};

export type StudentPerf = {
  name: string;
  subject: string;
  correct: number;
  answered: number;
};

export type ReportBundle = {
  byDate: { examDate: string; title: string; attempts: number; average: number }[];
  bySubject: SubjectPerf[];
  questionRemoved: boolean;
  papersHeld: number;
  rangeQuestions: number;
  absent: { name: string; className: string; username: string }[];
  omitted: { name: string; className: string; username: string }[];
  students: {
    name: string;
    username: string;
    className: string;
    papers: number;
    attended: number;
    correct: number;
    wrong: number;
    missed: number;
    marks: number;
    percentage: number;
  }[];
};

export type AuditRow = {
  id: number;
  action: string;
  entity: string;
  detail: string;
  createdAt: string;
  actor: string;
};

export function deskPath(role: Role): string {
  if (role === "ADMIN") return "/admin";
  if (role === "TEACHER") return "/teacher";
  return "/student";
}
