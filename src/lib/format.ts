import type {
  CatalogMatchStatus,
  CatalogTopicStatus,
  CertificationDecision,
  CertificationFormType,
  ChapterStatus,
  ClubReportStatus,
  ClubReportType,
  ClubStatus,
  CommissionRole,
  DeptApprovalStatus,
  EnrollmentMode,
  EquipmentCategory,
  EquipmentConditionStatus,
  EquipmentReservationStatus,
  GateCode,
  GateStatus,
  MaterialProgressStatus,
  MaterialStatus,
  MemberRole,
  NotificationCategory,
  ProfessionalField,
  ProjectOriginType,
  ProjectTeamRole,
  ProjectTier,
  PurchaseOrderStatus,
  QuizQuestionType,
  ReservationReturnCondition,
  SchoolRole,
  StudentEligibilityStatus,
  StudentLevel,
  SubmissionStatus,
  TargetLevel,
  Visibility,
} from './types';

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('sq-AL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** idx).toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

// Etiketat zyrtare ne shqip per rolet globale te shkolles (AD)
export const SCHOOL_ROLE_LABEL: Record<SchoolRole, string> = {
  Admin: 'Admin',
  Drejtoria: 'Drejtoria',
  Zyra_Mesimore: 'Zyra Mësimore',
  Shef_Departamenti: 'Shef Departamenti',
  Mesues: 'Mësues',
  Nxenes: 'Nxënës',
};

// Etiketat dhe ngjyrat e statusit te klubit (perfshine miratimin e Shefit te Departamentit)
export const CLUB_STATUS_LABEL: Record<ClubStatus, string> = {
  draft: 'Draft',
  pending_approval: 'Në pritje miratimi',
  active: 'Aktiv',
  rejected: 'Kthyer për rishikim',
  archived: 'I arkivuar',
};

export const CLUB_STATUS_CLASS: Record<ClubStatus, string> = {
  draft: 'bg-slate-100 text-slate-700',
  pending_approval: 'bg-amber-100 text-amber-800',
  active: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-red-100 text-red-800',
  archived: 'bg-slate-200 text-slate-700',
};

export const ENROLLMENT_MODE_LABEL: Record<EnrollmentMode, string> = {
  open: 'Vetëregjistrim',
  approval: 'Me miratim',
  closed: 'I mbyllur',
};

// Etiketat e roleve brenda klubit (pa rolin e vjeter 'teacher')
export const MEMBER_ROLE_LABEL: Record<MemberRole, string> = {
  primary_teacher: 'Mësues Primar',
  mentor: 'Mësues Mentor',
  coordinator: 'Koordinator',
  student: 'Nxënës',
};

export const NOTIFICATION_CATEGORY_LABEL: Record<NotificationCategory, string> = {
  enrollment: 'Regjistrim',
  submission: 'Dorëzim',
  evaluation: 'Vlerësim',
  material: 'Material',
  system: 'Sistem',
  club_approval: 'Miratim klubi',
  club_report: 'Raport klubi',
  level_progression: 'Avancim niveli',
  purchase_order: 'Fletë-Porosi',
  equipment_reservation: 'Rezervim pajisjeje',
  catalog_match: 'Katalog / Match',
  project_gate: 'Portë Gate / Manual',
  commission_evaluation: 'Komision Vlerësues',
};

export const NOTIFICATION_CATEGORY_CLASS: Record<NotificationCategory, string> = {
  enrollment: 'bg-sky-100 text-sky-800',
  submission: 'bg-blue-100 text-blue-800',
  evaluation: 'bg-indigo-100 text-indigo-800',
  material: 'bg-teal-100 text-teal-800',
  system: 'bg-slate-100 text-slate-600',
  club_approval: 'bg-amber-100 text-amber-800',
  club_report: 'bg-violet-100 text-violet-800',
  level_progression: 'bg-emerald-100 text-emerald-800',
  purchase_order: 'bg-orange-100 text-orange-800',
  equipment_reservation: 'bg-cyan-100 text-cyan-800',
  catalog_match: 'bg-purple-100 text-purple-800',
  project_gate: 'bg-indigo-100 text-indigo-900',
  commission_evaluation: 'bg-emerald-100 text-emerald-900',
};

export const VISIBILITY_LABEL: Record<Visibility, string> = {
  school_public: 'Publik për shkollën',
  club_only: 'Vetëm klubi',
  draft: 'Draft',
  scheduled: 'I planifikuar',
};

export const SUBMISSION_STATUS_LABEL: Record<SubmissionStatus, string> = {
  draft: 'Draft',
  submitted: 'I dorëzuar',
  needs_revision: 'Kërkon rishikim',
  approved: 'I miratuar',
  evaluated: 'I vlerësuar',
};

export const SUBMISSION_STATUS_CLASS: Record<SubmissionStatus, string> = {
  draft: 'bg-slate-100 text-slate-700',
  submitted: 'bg-blue-100 text-blue-800',
  needs_revision: 'bg-amber-100 text-amber-800',
  approved: 'bg-emerald-100 text-emerald-800',
  evaluated: 'bg-indigo-100 text-indigo-800',
};

// Etiketat dhe ngjyrat ne shqip per statusin e viteve shkollore
export const ACADEMIC_YEAR_STATUS_LABEL: Record<'planned' | 'active' | 'archived', string> = {
  planned: 'I planifikuar',
  active: 'Aktiv',
  archived: 'I arkivuar',
};

export const ACADEMIC_YEAR_STATUS_CLASS: Record<'planned' | 'active' | 'archived', string> = {
  planned: 'bg-amber-100 text-amber-800',
  active: 'bg-emerald-100 text-emerald-800',
  archived: 'bg-slate-200 text-slate-700',
};

// Etiketat dhe ngjyrat ne shqip per statusin e miratimit te materialeve school_public
export const MATERIAL_STATUS_LABEL: Record<MaterialStatus, string> = {
  active: 'Aktiv',
  pending_approval: 'Në pritje miratimi',
  rejected: 'Kthyer për rishikim',
  archived: 'I arkivuar',
};

export const MATERIAL_STATUS_CLASS: Record<MaterialStatus, string> = {
  active: 'bg-emerald-100 text-emerald-800',
  pending_approval: 'bg-amber-100 text-amber-800',
  rejected: 'bg-red-100 text-red-800',
  archived: 'bg-slate-200 text-slate-700',
};

// Etiketat dhe ngjyrat ne shqip per miratimin departamental te projekteve te vleresuara
export const DEPT_APPROVAL_STATUS_LABEL: Record<DeptApprovalStatus, string> = {
  not_required: 'Pa shqyrtim',
  pending: 'Në pritje miratimi',
  approved: 'Aprovuar nga Departamenti',
  rejected: 'Kthyer nga Departamenti',
};

export const DEPT_APPROVAL_STATUS_CLASS: Record<DeptApprovalStatus, string> = {
  not_required: 'bg-slate-100 text-slate-600',
  pending: 'bg-amber-100 text-amber-800',
  approved: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-red-100 text-red-800',
};

// Etiketat dhe ngjyrat per rolin brenda ekipit te projektit (perfshine mentorin)
export const PROJECT_TEAM_ROLE_LABEL: Record<ProjectTeamRole, string> = {
  leader: 'Lider',
  member: 'Anëtar',
  mentor: 'Mësues Mentor',
};

export const PROJECT_TEAM_ROLE_CLASS: Record<ProjectTeamRole, string> = {
  leader: 'bg-blue-100 text-blue-800',
  member: 'bg-slate-100 text-slate-700',
  mentor: 'bg-indigo-100 text-indigo-800',
};

// Etiketat dhe ngjyrat per politiken e regjistrimit te nxenesit (Zyra_Mesimore)
export const STUDENT_ELIGIBILITY_LABEL: Record<StudentEligibilityStatus, string> = {
  eligible: 'I lejuar',
  suspended: 'I pezulluar',
};

export const STUDENT_ELIGIBILITY_CLASS: Record<StudentEligibilityStatus, string> = {
  eligible: 'bg-emerald-100 text-emerald-800',
  suspended: 'bg-red-100 text-red-800',
};

// Etiketat ne shqip per kategorite e inventarit teknik te pajisjeve te klubit
export const EQUIPMENT_CATEGORY_LABEL: Record<EquipmentCategory, string> = {
  printer_3d: 'Printer 3D',
  cnc: 'CNC',
  pc: 'PC',
  electronics: 'Elektronikë',
  tools: 'Vegla pune',
  other: 'Të tjera',
};

// Etiketat dhe ngjyrat per gjendjen teknike te pajisjes
export const EQUIPMENT_CONDITION_LABEL: Record<EquipmentConditionStatus, string> = {
  functional: 'Funksionale',
  needs_maintenance: 'Kërkon mirëmbajtje',
  out_of_service: 'Jashtë shërbimit',
  retired: 'E nxjerrë jashtë përdorimit',
};

export const EQUIPMENT_CONDITION_CLASS: Record<EquipmentConditionStatus, string> = {
  functional: 'bg-emerald-100 text-emerald-800',
  needs_maintenance: 'bg-amber-100 text-amber-800',
  out_of_service: 'bg-red-100 text-red-800',
  retired: 'bg-slate-200 text-slate-700',
};

// Etiketat dhe ngjyrat per llojet dhe statuset e raporteve periodike te klubit
export const CLUB_REPORT_TYPE_LABEL: Record<ClubReportType, string> = {
  start_of_year: 'Raport Fillimi Viti',
  mid_year: 'Raport i Mesit të Vitit',
  final: 'Raport Përfundimtar',
};

export const CLUB_REPORT_STATUS_LABEL: Record<ClubReportStatus, string> = {
  draft: 'Draft',
  submitted: 'I dorëzuar',
  approved: 'Aprovuar',
  rejected: 'Kthyer për rishikim',
};

export const CLUB_REPORT_STATUS_CLASS: Record<ClubReportStatus, string> = {
  draft: 'bg-slate-100 text-slate-700',
  submitted: 'bg-blue-100 text-blue-800',
  approved: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-red-100 text-red-800',
};

// Etiketat dhe ngjyrat per nivelet Gamification te materialeve didaktike
export const TARGET_LEVEL_LABEL: Record<TargetLevel, string> = {
  easy: 'Easy (Viti 1)',
  medium: 'Medium (Viti 2)',
  hard: 'Hard (Viti 3)',
  legendary: 'Legendary (Viti 4)',
  all: 'Të gjitha nivelet',
};

export const TARGET_LEVEL_CLASS: Record<TargetLevel, string> = {
  easy: 'bg-emerald-100 text-emerald-800',
  medium: 'bg-sky-100 text-sky-800',
  hard: 'bg-amber-100 text-amber-800',
  legendary: 'bg-purple-100 text-purple-800',
  all: 'bg-slate-100 text-slate-700',
};

// Etiketat per progresin e leximit te materialeve
export const MATERIAL_PROGRESS_LABEL: Record<MaterialProgressStatus, string> = {
  in_progress: 'Në lexim',
  completed: 'E përfunduar',
};

export const MATERIAL_PROGRESS_CLASS: Record<MaterialProgressStatus, string> = {
  in_progress: 'bg-sky-100 text-sky-800',
  completed: 'bg-emerald-100 text-emerald-800',
};

// Etiketat dhe ngjyrat per nivelet 4-vjecare Gamification te nxenesit
export const STUDENT_LEVEL_LABEL: Record<StudentLevel, string> = {
  easy: 'Easy — Viti 1',
  medium: 'Medium — Viti 2',
  hard: 'Hard — Viti 3',
  legendary: 'Legendary — Viti 4',
};

export const STUDENT_LEVEL_CLASS: Record<StudentLevel, string> = {
  easy: 'bg-emerald-100 text-emerald-800',
  medium: 'bg-sky-100 text-sky-800',
  hard: 'bg-amber-100 text-amber-800',
  legendary: 'bg-purple-100 text-purple-800',
};

// Etiketat dhe ngjyrat per nivelin dhe origjinen e projektit
export const PROJECT_TIER_LABEL: Record<ProjectTier, string> = {
  medium: 'Medium — Vetiak / Lëndor',
  hard: 'Hard — Projekt Shkollor',
  legendary: 'Legendary — Përmbyllës 4-Vjeçar',
};

export const PROJECT_TIER_CLASS: Record<ProjectTier, string> = {
  medium: 'bg-sky-100 text-sky-800',
  hard: 'bg-amber-100 text-amber-800',
  legendary: 'bg-purple-100 text-purple-800',
};

export const PROJECT_ORIGIN_LABEL: Record<ProjectOriginType, string> = {
  standard: 'Standard',
  continuation: 'Vazhdim i projektit Hard',
  public_catalog: 'Nga Katalogu Publik',
};

// Etiketat per statuset e kerkeses se motivimit Medium -> Hard
export const LEVEL_REQUEST_STATUS_LABEL: Record<
  'pending' | 'approved' | 'rejected' | 'cancelled',
  string
> = {
  pending: 'Në pritje',
  approved: 'Aprovuar',
  rejected: 'Refuzuar',
  cancelled: 'Anuluar',
};

export const LEVEL_REQUEST_STATUS_CLASS: Record<
  'pending' | 'approved' | 'rejected' | 'cancelled',
  string
> = {
  pending: 'bg-amber-100 text-amber-800',
  approved: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-red-100 text-red-800',
  cancelled: 'bg-slate-200 text-slate-700',
};

// Etiketat per llojet e pyetjeve ne kuize
export const QUIZ_QUESTION_TYPE_LABEL: Record<QuizQuestionType, string> = {
  single_choice: 'Një zgjedhje e saktë',
  multiple_choice: 'Shumë zgjedhje të sakta',
  true_false: 'E vërtetë / E gabuar',
};

// Etiketat dhe ngjyrat per Flete-Porosite (Baza Materiale per Blerje)
export const PURCHASE_ORDER_STATUS_LABEL: Record<PurchaseOrderStatus, string> = {
  draft: 'Draft',
  submitted: 'Dorëzuar (Për verifikim)',
  teacher_verified: 'Verifikuar (Për buxhet)',
  returned: 'Kthyer për rishikim',
  approved: 'Aprovuar',
  rejected: 'Refuzuar',
  ordered: 'E porositur',
  delivered: 'E dorëzuar',
  cancelled: 'Anuluar',
};

export const PURCHASE_ORDER_STATUS_CLASS: Record<PurchaseOrderStatus, string> = {
  draft: 'bg-slate-100 text-slate-700',
  submitted: 'bg-blue-100 text-blue-800',
  teacher_verified: 'bg-amber-100 text-amber-800',
  returned: 'bg-orange-100 text-orange-800',
  approved: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-red-100 text-red-800',
  ordered: 'bg-indigo-100 text-indigo-800',
  delivered: 'bg-teal-100 text-teal-800',
  cancelled: 'bg-slate-200 text-slate-600',
};

// Etiketat dhe ngjyrat per Rezervimet me orar te pajisjeve
export const RESERVATION_STATUS_LABEL: Record<EquipmentReservationStatus, string> = {
  pending: 'Në pritje miratimi',
  confirmed: 'Konfirmuar',
  rejected: 'Refuzuar',
  cancelled: 'Anuluar',
  checked_out: 'Në përdorim',
  returned: 'Kthyer',
};

export const RESERVATION_STATUS_CLASS: Record<EquipmentReservationStatus, string> = {
  pending: 'bg-amber-100 text-amber-800',
  confirmed: 'bg-sky-100 text-sky-800',
  rejected: 'bg-red-100 text-red-800',
  cancelled: 'bg-slate-200 text-slate-600',
  checked_out: 'bg-indigo-100 text-indigo-800',
  returned: 'bg-emerald-100 text-emerald-800',
};

export const RETURN_CONDITION_LABEL: Record<ReservationReturnCondition, string> = {
  functional: 'Funksionale',
  needs_maintenance: 'Kërkon mirëmbajtje',
  out_of_service: 'Jashtë shërbimit',
};

// Etiketat dhe ngjyrat per Katalogun Publik & Mekanizmin Match
export const CATALOG_TOPIC_STATUS_LABEL: Record<CatalogTopicStatus, string> = {
  draft: 'Draft',
  pending_approval: 'Në pritje miratimi',
  published: 'Publikuar',
  rejected: 'Refuzuar',
  archived: 'Arkivuar',
};

export const CATALOG_TOPIC_STATUS_CLASS: Record<CatalogTopicStatus, string> = {
  draft: 'bg-slate-100 text-slate-700',
  pending_approval: 'bg-amber-100 text-amber-800',
  published: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-red-100 text-red-800',
  archived: 'bg-slate-200 text-slate-600',
};

export const CATALOG_MATCH_STATUS_LABEL: Record<CatalogMatchStatus, string> = {
  pending_mentor: 'Pret mentorin',
  pending_dept: 'Pret Departamentin',
  approved: 'Aprovuar (Projekt krijuar)',
  rejected: 'Refuzuar',
  cancelled: 'Anuluar',
};

export const CATALOG_MATCH_STATUS_CLASS: Record<CatalogMatchStatus, string> = {
  pending_mentor: 'bg-sky-100 text-sky-800',
  pending_dept: 'bg-amber-100 text-amber-800',
  approved: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-red-100 text-red-800',
  cancelled: 'bg-slate-200 text-slate-600',
};

// =============================================================================
// Blloku 3: Manuali Zyrtar i Projekteve — "Harry Fultz"
// =============================================================================
export const PROFESSIONAL_FIELD_LABEL: Record<ProfessionalField, string> = {
  elektronike: 'Elektronikë',
  informatike: 'Informatikë',
  mekatronike: 'Mekatronikë',
  ai: 'Inteligjencë Artificiale',
  sisteme_smart: 'Sisteme Smart / Automatizim',
  tjeter: 'Tjetër',
};

// Etiketat e statusit dhe ngjyrat per departamentet (Perditesimi #44)
export const DEPARTMENT_STATUS_LABEL = {
  active: 'Aktiv',
  archived: 'I arkivuar',
} as const;

export const DEPARTMENT_STATUS_CLASS = {
  active: 'bg-emerald-100 text-emerald-800',
  archived: 'bg-slate-200 text-slate-700',
} as const;

// Pershkrime sqaruese per cilesimet globale fallback ne /admin
export const SYSTEM_SETTING_FALLBACK_NOTE: Record<string, string> = {
  max_projects_per_student:
    'Vlerë globale fallback për numrin maksimal të projekteve aktive (draft / submitted / needs_revision) për nxënës brenda një departamenti, kur departamenti nuk ka vlerë të vetën.',
  max_clubs_per_student:
    'Vlerë globale fallback për kufirin total të klubeve të shkollës dhe për departamentet që nuk kanë override.',
  default_project_team_min:
    'Vlerë globale fallback për numrin minimal të anëtarëve në projektet në grup medium/hard.',
  default_project_team_max:
    'Vlerë globale fallback për numrin maksimal të anëtarëve në projektet në grup medium/hard.',
};

// Etiketat e 7 Fazave zyrtare te Manualit
export const PROJECT_PHASE_LABEL: Record<number, string> = {
  1: 'Propozimi SMART',
  2: 'Planifikimi (Gantt & 4W)',
  3: 'Dizajni / Alfa',
  4: 'Implementimi',
  5: 'Testimi / Beta',
  6: 'Integrimi / Release',
  7: 'Dorëzimi Final',
};

// Roli i autorizuar per miratimin e seciles porte Gate (G1–G6)
export const GATE_AUTHORIZED_ROLE_LABEL: Record<GateCode, string> = {
  G1: 'Mësues Mentor / Mësues Primar',
  G2: 'Mësues Mentor / Mësues Primar',
  G3: 'Mësues Primar / Shef Departamenti (Alfa)',
  G4: 'Mësues Mentor / Mësues Primar',
  G5: 'Mësues Mentor / Mësues Primar (Beta)',
  G6: 'Mësues Primar (Release)',
};

export const GATE_STATUS_LABEL: Record<GateStatus, string> = {
  pending: 'Në pritje',
  submitted: 'Dorëzuar',
  approved: 'Miratuar',
  needs_revision: 'Kërkon rishikim',
};

export const GATE_STATUS_CLASS: Record<GateStatus, string> = {
  pending: 'bg-slate-100 text-slate-700',
  submitted: 'bg-blue-100 text-blue-800',
  approved: 'bg-emerald-100 text-emerald-800',
  needs_revision: 'bg-amber-100 text-amber-800',
};

export const CERTIFICATION_FORM_LABEL: Record<CertificationFormType, string> = {
  alfa: 'Formulari FAZA ALFA (G3)',
  beta: 'Formulari FAZA BETA (G5)',
  release: 'Formulari RELEASE (G6)',
};

export const CERTIFICATION_DECISION_LABEL: Record<CertificationDecision, string> = {
  certified: 'E certifikuar',
  revision_required: 'Kërkon rishikim',
  not_authorized: 'E paautorizuar',
};

export const CERTIFICATION_DECISION_CLASS: Record<CertificationDecision, string> = {
  certified: 'bg-emerald-100 text-emerald-800',
  revision_required: 'bg-amber-100 text-amber-800',
  not_authorized: 'bg-red-100 text-red-800',
};

export const CHAPTER_STATUS_LABEL: Record<ChapterStatus, string> = {
  draft: 'Draft',
  submitted: 'Dorëzuar',
  verified: 'Verifikuar',
};

export const CHAPTER_STATUS_CLASS: Record<ChapterStatus, string> = {
  draft: 'bg-slate-100 text-slate-700',
  submitted: 'bg-blue-100 text-blue-800',
  verified: 'bg-emerald-100 text-emerald-800',
};

export const COMMISSION_ROLE_LABEL: Record<CommissionRole, string> = {
  chair: 'Kryetar i Komisionit',
  member: 'Anëtar i Komisionit',
};
