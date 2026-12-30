// Shapes shared by the School Admin timetable screens and the portal views
// (aivorah-timetable-resources-service /timetable/manage and /timetable/view).

export type DayCode = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN';
export type PeriodType = 'class' | 'break' | 'lunch' | 'assembly' | 'activity' | 'free';
export type SessionType = 'class' | 'sports' | 'library' | 'activity' | 'assembly' | 'meeting' | 'free';
export type TimetableKind = 'class' | 'teacher';
export type VersionStatus = 'draft' | 'scheduled' | 'published' | 'superseded' | 'discarded';
export type ListStatus = 'published' | 'draft' | 'scheduled' | 'needs_attention' | 'not_created' | 'from_classes';

export interface PeriodDef {
  id: string;
  code: string;
  name: string;
  start: string; // 'HH:MM'
  end: string;
  type: PeriodType;
}

export interface Entry {
  id: string;
  sessionKey?: string;
  day: DayCode | string;
  periodId: string;
  periodCode: string;
  type: SessionType;
  subject: string;
  teacherId: string | null;
  teacherName?: string | null;
  grade: string;
  section: string;
  classLabel?: string;
  room: string;
  notes?: string;
  materialUrl?: string | null;
  materialName?: string | null;
  color?: string | null;
}

export interface StoredValidation {
  ok: boolean;
  errors: number;
  warnings: number;
  conflicts: number;
  mismatches: number;
  checkedAt: string;
}

export interface Version {
  id: string;
  kind: TimetableKind;
  grade: string | null;
  section: string | null;
  teacherId: string | null;
  targetKey: string;
  versionNo: number;
  status: VersionStatus;
  title: string | null;
  periodDefs: PeriodDef[];
  workingDays: DayCode[];
  entries: Entry[];
  effectiveFrom: string | null;
  previousVersionId: string | null;
  basedOnVersionId: string | null;
  restoredFromId: string | null;
  source: 'upload' | 'edit' | 'pdf' | 'restore' | 'legacy';
  sourceFileName: string | null;
  validation: StoredValidation | null;
  revision: number;
  createdBy: string | null;
  updatedBy: string | null;
  publishedBy: string | null;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
}

export interface VersionSummary {
  id: string;
  versionNo: number;
  status: VersionStatus;
  source: Version['source'];
  effectiveFrom: string | null;
  publishedAt: string | null;
  publishedBy: string | null;
  updatedAt: string;
  updatedBy: string | null;
  revision: number;
  lessons: number;
  validation: StoredValidation | null;
  sourceFileName: string | null;
  live?: boolean;
}

export interface Issue {
  code: string;
  severity: 'error' | 'warning';
  message: string;
  day: string;
  periodId: string;
  periodCode: string;
  time: string;
  teacherId: string | null;
  teacherName: string | null;
  grade: string | null;
  section: string | null;
  classLabel: string | null;
  room: string | null;
  versionId: string;
  entryId: string;
  targetKey: string;
  mismatch?: string;
  related?: { versionId: string; entryId: string; targetKey: string; candidate: boolean }[];
}

export interface Validation {
  ok: boolean;
  errors: Issue[];
  warnings: Issue[];
  summary: { errors: number; warnings: number; conflicts: number; mismatches: number; byCode: Record<string, number> };
  checkedAt: string;
  schoolRevision: number;
}

export interface SchoolTeacher { id: string; name: string; email: string; subjects?: string[] }
export interface SchoolClass { grade: string; section: string; label: string; programme: string | null }

export interface ManageOptions {
  teachers: SchoolTeacher[];
  /** Teaching Classes: who is assigned which class + subject (eligible teachers). */
  assignments?: { teacherId: string; grade: string; section: string; subject: string }[];
  classes: SchoolClass[];
  subjects: string[];
  rooms: string[];
  sessionTypes: SessionType[];
  periodTypes: PeriodType[];
}

export interface Overview {
  school: { name: string; curriculum: string | null; academicYear: string | null };
  counts: {
    teachers: number; classes: number; grades: number; sections: number; programmes: string[]; lessons: number;
    teacherTimetables: Tally; classTimetables: Tally;
  };
  periodSettings: { configured: boolean; workingDays: DayCode[] | null; periods: number; scopes: string[] };
  sync: { status: 'empty' | 'in_sync' | 'conflicts'; errors: number; warnings: number; mismatches: number; conflicts: number; issues: Issue[] };
  lastUpdated: { at: string; by: string | null; label: string; kind: TimetableKind; status: VersionStatus } | null;
  recent: (Omit<VersionSummary, 'lessons'> & { lessons: number | null;  kind: TimetableKind; label: string; grade: string | null; section: string | null; teacherId: string | null })[];
  today: string;
}
export interface Tally { published: number; drafts: number; scheduled: number; notCreated: number; needsAttention: number; total: number }

export interface TeacherRow {
  id: string; name: string; email: string; subjects: string[]; status: ListStatus; lessons: number;
  live: VersionSummary | null; draft: VersionSummary | null; scheduled: VersionSummary[];
  lastUpdated: { at: string; by: string | null } | null;
}
export interface TeacherList {
  total: number; page: number; pageSize: number; teachers: TeacherRow[];
  counts: { teachers: number; published: number; drafts: number; needsAttention: number };
}

export interface ClassRow {
  grade: string; section: string; label: string; programme: string | null; students: number; classTeacher: string | null;
  status: ListStatus; lessons: number; live: VersionSummary | null; draft: VersionSummary | null; scheduled: VersionSummary[];
  lastUpdated: { at: string; by: string | null } | null;
}
export interface ClassList { curriculum: string | null; programmes: string[]; classes: ClassRow[] }

export interface PeriodScope {
  id?: string; scope: string; workingDays: DayCode[]; periods: PeriodDef[]; revision?: number; updatedBy?: string | null; updatedAt?: string;
}
export interface PeriodSettingsData {
  scopes: PeriodScope[];
  suggestion: { workingDays: DayCode[]; periods: PeriodDef[]; usedBy: number } | null;
  curriculum: string | null;
  programmes: string[];
  grades: string[];
  periodTypes: PeriodType[];
  defaultDays: DayCode[];
}
export interface SettingsImpact { versionId: string; grade: string; section: string; status: string; problems: string[] }

export type Target =
  | { kind: 'class'; grade: string; section: string }
  | { kind: 'teacher'; teacherId: string };

export interface TargetState {
  kind: TimetableKind;
  target: { grade?: string; section?: string; teacherId?: string; teacherName?: string; teacherEmail?: string };
  label: string;
  targetKey: string;
  classInfo: { grade: string; section: string; label: string; programme: string | null; students: number; classTeacherEmail: string | null } | null;
  teacher: SchoolTeacher | null;
  live: Version | null;
  draft: Version | null;
  scheduled: Version[];
  schedule: { periods: PeriodDef[]; workingDays: DayCode[]; source: 'settings' | 'timetables'; scope?: string } | null;
  fromClasses: { lessons: (Entry & { start: string; end: string })[]; count: number } | null;
  versions: number;
  schoolRevision: number;
  today: string;
}

export interface UploadIssue { row: number | null; severity: 'error' | 'warning'; message: string }
export interface UploadResult {
  draft: Version;
  parse: { issues: UploadIssue[]; stats: { rows: number; lessons: number; empty: number } };
  validation: Validation;
}

// Portal views
export interface PortalClassView {
  empty: boolean;
  reason?: 'no_class' | 'no_child' | 'not_published' | 'no_school';
  grade: string;
  section: string;
  label?: string;
  child: { id: string; name: string } | null;
  upcoming: { effectiveFrom: string } | null;
  version?: { id: string; versionNo: number; publishedAt: string | null; effectiveFrom: string | null; updatedAt: string } | null;
  periodDefs?: PeriodDef[];
  workingDays?: DayCode[];
  entries?: Entry[];
}
export interface PortalTeacherView {
  empty: boolean;
  reason: string | null;
  source: 'teacher' | 'class' | 'none';
  version: { publishedAt: string | null; versionNo?: number } | null;
  periodDefs: PeriodDef[];
  workingDays: DayCode[];
  entries: Entry[];
  clashes: { day: string; periodCode: string; classes: string[] }[];
  homerooms: { grade: string; section: string; label: string }[];
  teacherName: string;
}
export interface LinkedChild { id: string; name: string; grade: string; section: string; label: string }
