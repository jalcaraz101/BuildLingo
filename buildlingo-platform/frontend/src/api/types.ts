export type Role = "student" | "instructor" | "admin";

export interface User {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
  role: Role;
  display_language: string;
  practice_language: string;
  date_joined: string;
}

export interface Page<T> {
  count: number;
  page: number;
  pages: number;
  results: T[];
}

export interface Language {
  code: string;
  name: string;
  native_name: string;
  speech_locale: string;
}

export interface Trade {
  slug: string;
  name: string;
  labels: Record<string, string>;
}

export interface Meta {
  term_count: number;
  usage_note_count: number;
  languages: Language[];
  trades: Trade[];
  regions: { id: string; name: string }[];
  coverage: Record<string, { words: number; definitions: number }>;
}

export interface JobsiteNote {
  alias: string;
  usage: string;
  en: string;
  es: string;
  source_url: string;
}

export interface CardTerm {
  id: number;
  en: string;
  es: string;
  alt: string;
  word: string;
  definition: string;
  local_definition: string;
  image_url: string;
  art_kind: string;
  notes: JobsiteNote[];
}

/** A dictionary search result. */
export interface Term extends CardTerm {
  trade: string;
  is_usage_note: boolean;
  variants: { region: string; locality: string; text: string; source_url: string }[];
}

/** An entry in the practice vocabulary bundle. */
export interface VocabularyTerm extends CardTerm {
  trades: string[];
}

export type Turn = [role: string, en: string, es: string];
export type Bilingual = [en: string, es: string];

export interface Scenario {
  id: number;
  kind: "jobsite" | "foreman" | "apprenticeship";
  title: string;
  turns: Turn[];
}

export interface Mission {
  id: number;
  title: string;
  speaker: string;
  items: { term_id: number; description: string; target: boolean }[];
  line: Bilingual;
  explanation: string;
  /** [Spanish, English]; the first is correct. */
  replies: [es: string, en: string][];
}

export interface Lesson {
  slug: string;
  title: string;
  kind: "Phrase" | "Card";
  description: string;
  term_ids: number[];
}

export interface PracticeContent {
  scenarios: Scenario[];
  missions: Mission[];
  lessons: Lesson[];
  interview_topics: { title: string; questions: Bilingual[] }[];
  mock_prompts: { question: Bilingual; sample: Bilingual }[];
}

export type BlockType =
  | "text" | "heading" | "image" | "gallery" | "video" | "button" | "contact" | "columns" | "divider";

export interface PageBlock {
  id: number;
  page: string;
  type: BlockType;
  content: Record<string, unknown>;
  background: string;
  position: number;
}

export interface SiteSettings {
  registration_open: boolean;
  layout: Partial<Record<"columns" | "spacing" | "width" | "sidebar", string>>;
  hidden_pages: string[];
  text_overrides: Record<string, Record<string, string>>;
}

export interface Site extends SiteSettings {
  blocks: PageBlock[];
}

export interface Attempt {
  id: number;
  title: string;
  language: string;
  lesson: string | null;
  question_ids: number[];
  answered_ids: number[];
  score: number;
  total: number;
  completed_at: string | null;
}

export interface LessonState {
  lesson: string;
  language: string;
  card: number | null;
  attempt: Attempt | null;
  last_score: number | null;
  last_total: number | null;
}

export interface Resume {
  view: "apprentice" | "missed";
  language: string;
  lesson?: string;
  term_id?: number;
}

export interface LearnerState {
  saved: number[];
  missed: Record<string, number[]>;
  mission_review: number[];
  lessons: LessonState[];
  resume: Resume | null;
}

export interface AnswerResult {
  correct: boolean;
  correct_answer: string;
  attempt: Attempt | null;
}

export interface HistoryItem {
  id: number;
  source: "lesson" | "trade" | "assignment";
  title: string;
  language: string;
  answered: number;
  score: number;
  total: number;
  started_at: string;
  completed_at: string | null;
}

export interface DailyTotal {
  day: string;
  answers: number;
  correct: number;
}

export interface TradeAccuracy {
  trade: string;
  answers: number;
  accuracy: number | null;
}

export interface ProgressSummary {
  answers: number;
  correct: number;
  accuracy: number | null;
  last_activity_at: string | null;
  favorites: number;
  missions_completed: number;
  to_review: { language: string; count: number }[];
  lessons: {
    lesson: string;
    title: string;
    language: string;
    last_score: number | null;
    last_total: number | null;
    completed_at: string | null;
  }[];
  trades: TradeAccuracy[];
  daily: DailyTotal[];
}

export interface Person {
  id: number;
  name: string;
  email: string;
}

export interface StudentRow extends Person {
  practice_language: string;
  answers: number;
  accuracy: number | null;
  last_activity_at: string | null;
  lessons_completed: number;
  assignments_completed: number;
  assignments_total: number;
}

export type AssignmentStatus = "assigned" | "in_progress" | "completed";

export interface MyAssignment {
  id: number;
  title: string;
  instructions: string;
  language: string;
  question_count: number;
  due_at: string | null;
  instructor: string;
  status: AssignmentStatus;
  score: number | null;
  total: number | null;
  completed_at: string | null;
}

export interface Assignment {
  id: number;
  title: string;
  instructions: string;
  lesson: string | null;
  trade: string | null;
  topic: string;
  language: string;
  question_count: number;
  due_at: string | null;
  created_at: string;
  recipient_count: number;
  completed_count: number;
}

export interface Recipient {
  id: number;
  student: Person;
  status: AssignmentStatus;
  score: number | null;
  total: number | null;
  completed_at: string | null;
}

export interface Feedback {
  id: number;
  instructor: string;
  assignment_title: string | null;
  body: string;
  created_at: string;
  read_at: string | null;
}

export interface ManagedUser {
  id: number;
  email: string;
  name: string;
  first_name: string;
  last_name: string;
  role: Role;
  is_active: boolean;
  last_login: string | null;
}

export interface EditableTerm {
  id: number;
  en: string;
  alt: string;
  definition: string;
  trade: string;
  words: Record<string, string>;
  definitions: Record<string, string>;
  image_url: string;
  has_custom_image: boolean;
}
