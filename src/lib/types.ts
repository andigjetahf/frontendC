// Rolet zyrtare globale te shkolles (sinkronizuar me Active Directory dhe dbC 007)
export type SchoolRole =
  | 'Admin'
  | 'Drejtoria'
  | 'Zyra_Mesimore'
  | 'Shef_Departamenti'
  | 'Mesues'
  | 'Nxenes';
// Statuset e klubit perfshine rrjedhen e miratimit (pending_approval / rejected)
export type ClubStatus = 'draft' | 'pending_approval' | 'active' | 'rejected' | 'archived';
export type EnrollmentMode = 'open' | 'approval' | 'closed';
// Rolet e anetareve ne club.club_members (pa vleren e vjeter 'teacher')
export type MemberRole = 'primary_teacher' | 'mentor' | 'coordinator' | 'student';
export type NotificationCategory =
  | 'enrollment'
  | 'submission'
  | 'evaluation'
  | 'material'
  | 'system'
  | 'club_approval'
  | 'club_report'
  | 'level_progression'
  | 'purchase_order'
  | 'equipment_reservation'
  | 'catalog_match'
  | 'project_gate'
  | 'commission_evaluation';
// Blloku 2: Flete-Porosite, Rezervimi i Pajisjeve & Katalogu Publik Match
export type CurrencyCode = 'ALL' | 'EUR' | 'USD';
export type PurchaseOrderStatus =
  | 'draft'
  | 'submitted'
  | 'teacher_verified'
  | 'returned'
  | 'approved'
  | 'rejected'
  | 'ordered'
  | 'delivered'
  | 'cancelled';
export type EquipmentReservationStatus =
  | 'pending'
  | 'confirmed'
  | 'rejected'
  | 'cancelled'
  | 'checked_out'
  | 'returned';
export type ReservationReturnCondition = 'functional' | 'needs_maintenance' | 'out_of_service';
export type CatalogTopicStatus =
  | 'draft'
  | 'pending_approval'
  | 'published'
  | 'rejected'
  | 'archived';
export type CatalogMatchStatus =
  | 'pending_mentor'
  | 'pending_dept'
  | 'approved'
  | 'rejected'
  | 'cancelled';
// Nivelet e motorit Gamification 4-vjecar (per klub/nxenes)
export type StudentLevel = 'easy' | 'medium' | 'hard' | 'legendary';
// Nivelet e projekteve dhe origjina e tyre
export type ProjectTier = 'medium' | 'hard' | 'legendary';
export type ProjectOriginType = 'standard' | 'continuation' | 'public_catalog';
// Tipet e kuizeve 2-shtresore
export type QuizScope = 'school' | 'club';
export type QuizQuestionType = 'single_choice' | 'multiple_choice' | 'true_false';
// Nivelet gamification per materialet didaktike (Shtresa 1 & Shtresa 2)
export type TargetLevel = 'easy' | 'medium' | 'hard' | 'legendary' | 'all';
// Gjendja e leximit/perfundimit te nje materiali didaktik nga nxenesi
export type MaterialProgressStatus = 'in_progress' | 'completed';
// Kategorite dhe gjendjet e inventarit teknik te pajisjeve te klubit
export type EquipmentCategory = 'printer_3d' | 'cnc' | 'pc' | 'electronics' | 'tools' | 'other';
export type EquipmentConditionStatus =
  | 'functional'
  | 'needs_maintenance'
  | 'out_of_service'
  | 'retired';
// Llojet dhe statuset e raporteve periodike te klubit drejt Shef_Departamenti
export type ClubReportType = 'start_of_year' | 'mid_year' | 'final';
export type ClubReportStatus = 'draft' | 'submitted' | 'approved' | 'rejected';
export type Visibility = 'club_only' | 'school_public' | 'draft' | 'scheduled';
// Statusi i miratimit te materialeve (school_public kerkon miratim nga Shef_Departamenti)
export type MaterialStatus = 'active' | 'pending_approval' | 'rejected' | 'archived';
// Statusi i miratimit departamental per projektet e vleresuara
export type DeptApprovalStatus = 'not_required' | 'pending' | 'approved' | 'rejected';
export type SubmissionStatus =
  | 'draft'
  | 'submitted'
  | 'needs_revision'
  | 'approved'
  | 'evaluated';
export type ProjectType = 'individual' | 'group';
// Roli brenda ekipit te projektit (perfshine mentorin e caktuar ne projekt specifik)
export type ProjectTeamRole = 'leader' | 'member' | 'mentor';
export type StudentEligibilityStatus = 'eligible' | 'suspended';
export type LinkType = 'github' | 'figma' | 'gdrive' | 'youtube' | 'other';

export type UserProfile = {
  id: string;
  username: string;
  email: string | null;
  full_name: string;
  school_role: SchoolRole;
  ad_ou: string | null;
  role_version?: number;
  last_ad_sync_at?: string;
};

// Rezultati i lehte i kerkimit te perdoruesve (GET /api/v1/auth/users/search)
export type UserSearchResult = {
  id: string;
  username: string;
  name: string;
  email: string | null;
  school_role: SchoolRole;
  ad_ou: string | null;
};

export type AcademicYear = {
  id: string;
  code: string;
  starts_on: string;
  ends_on: string;
  status: 'planned' | 'active' | 'archived';
  created_at: string;
};

// Kufijte efektive te departamentit (pas bashkimit me fallback-et globale core.system_settings)
export type DepartmentEffectiveLimits = {
  max_clubs_per_student: number;
  max_projects_per_student: number;
  default_team_min: number;
  default_team_max: number;
};

// Entiteti Departament (club.departments — Perditesimi #43 / #44)
export type DepartmentItem = {
  id: string;
  code: string;
  slug: string;
  name: string;
  description: string;
  head_user_id: string | null;
  head_user?: UserProfile | null;
  head_is_effective?: boolean;
  max_clubs_per_student: number | null;
  max_projects_per_student: number | null;
  default_team_min: number | null;
  default_team_max: number | null;
  effective_limits: DepartmentEffectiveLimits;
  is_active: boolean;
  archived_at: string | null;
  clubs_count?: number;
  active_clubs_count?: number;
  topics_count?: number;
  published_topics_count?: number;
  created_at?: string;
  updated_at?: string;
};

export type DepartmentsListResponse = {
  global_defaults: DepartmentEffectiveLimits;
  items: DepartmentItem[];
};

export type ClubItem = {
  id: string;
  academic_year_id: string;
  academic_year_code?: string;
  academic_year_status?: 'planned' | 'active' | 'archived';
  club_lineage_id?: string;
  previous_club_id?: string | null;
  is_rollover?: boolean;
  rollover_note?: string;
  department_id: string;
  department_name?: string;
  department_code?: string;
  department_limits?: DepartmentEffectiveLimits;
  slug: string;
  name: string;
  description: string;
  category: string;
  enrollment_mode: EnrollmentMode;
  max_members: number | null;
  status: ClubStatus;
  created_by: string;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  review_note?: string;
  archived_at: string | null;
  created_at?: string;
  updated_at?: string;
  active_student_count?: number;
  teacher_count?: number;
  pending_requests_count?: number;
  equipment_count?: number;
  start_of_year_report_status?: ClubReportStatus | null;
};

/**
 * Kontrata e `active_clubs` e kthyer nga authC GET /api/v1/auth/me
 * (e sinkronizuar me clubC GET /internal/users/:userId/active-clubs).
 */
export type ActiveClubSummary = {
  id: string;
  slug: string;
  name: string;
  category: string;
  department_id?: string;
  department_name?: string;
  department_code?: string;
  club_status: ClubStatus;
  member_role: MemberRole;
  joined_at: string;
  academic_year_id: string;
  academic_year_code: string;
};

export type ClubMember = {
  id: string;
  club_id: string;
  user_id: string;
  member_role: MemberRole;
  status: string;
  joined_via: string;
  joined_at: string;
  user: UserProfile | null;
  // Lejet e deleguara aktive nga routeC (vetem per rolin 'coordinator')
  delegated_permissions?: string[];
};

export type EnrollmentRequest = {
  id: string;
  club_id: string;
  user_id: string;
  student_note: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  reviewed_by: string | null;
  review_note: string;
  reviewed_at: string | null;
  created_at: string;
  user: UserProfile | null;
};

export type ClubModule = {
  id: string;
  club_id: string;
  title: string;
  description: string;
  sort_order: number;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type MaterialProgressInfo = {
  status: MaterialProgressStatus;
  first_opened_at: string | null;
  last_opened_at: string | null;
  completed_at: string | null;
};

export type MaterialItem = {
  id: string;
  club_id: string;
  club_name?: string;
  club_status?: ClubStatus;
  department_id?: string;
  department_name?: string;
  module_id: string;
  module_title?: string;
  title: string;
  description: string;
  visibility: Visibility;
  target_visibility?: 'club_only' | 'school_public';
  target_level?: TargetLevel;
  is_required_for_level_up?: boolean;
  publish_at: string | null;
  published_at: string | null;
  external_url: string | null;
  uploaded_by: string;
  author?: UserProfile | null;
  status: MaterialStatus;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  review_note?: string;
  latest_file_id?: string | null;
  my_progress?: MaterialProgressInfo | null;
  created_at: string;
};

// Element i inventarit teknik te klubit (club.club_equipment)
export type ClubEquipmentItem = {
  id: string;
  club_lineage_id: string;
  name: string;
  asset_tag: string | null;
  category: EquipmentCategory;
  quantity: number;
  unit: string;
  condition_status: EquipmentConditionStatus;
  location: string;
  notes: string;
  status: 'active' | 'archived';
  created_by?: string;
  updated_by?: string;
  created_at?: string;
  updated_at?: string;
};

// Raport periodik i klubit drejt Shef_Departamenti (club.club_reports)
export type ClubReportItem = {
  id: string;
  club_id: string;
  club_name?: string;
  club_status?: ClubStatus;
  department_id?: string;
  department_name?: string;
  is_rollover?: boolean;
  academic_year_id: string;
  academic_year_code?: string;
  report_type: ClubReportType;
  period_label: string;
  title: string;
  summary: string;
  achievements: string;
  challenges: string;
  next_steps: string;
  stats_snapshot: Record<string, unknown>;
  equipment_snapshot: Array<Record<string, unknown>>;
  status: ClubReportStatus;
  submitted_by?: string | null;
  submitted_at?: string | null;
  submitter?: UserProfile | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  review_note: string;
  attachments_count?: number;
  created_at?: string;
  updated_at?: string;
};

// Shtresa 1: Modulet dhe materialet e Bazave Didaktike te Pergjithshme
export type SchoolDidacticModule = {
  id: string;
  title: string;
  description: string;
  sort_order: number;
  target_level: TargetLevel;
  status: 'active' | 'archived';
  materials_count?: number;
  created_at?: string;
  updated_at?: string;
};

export type SchoolDidacticMaterial = {
  id: string;
  module_id: string;
  module_title?: string;
  title: string;
  description: string;
  content_body: string;
  external_url: string | null;
  target_level: TargetLevel;
  is_required_for_level_up: boolean;
  visibility: 'draft' | 'published';
  status: 'active' | 'archived';
  published_at: string | null;
  latest_file_id?: string | null;
  my_progress?: MaterialProgressInfo | null;
  created_at?: string;
  updated_at?: string;
};

export type SchoolMaterialProgressSummary = {
  user_id: string;
  target_level: TargetLevel;
  total_published: number;
  required_total: number;
  in_progress_count: number;
  completed_total: number;
  required_completed: number;
};

export type ClubMaterialProgressSummary = {
  club_id: string;
  target_level: TargetLevel;
  total_active: number;
  required_total: number;
  my_progress?: {
    in_progress_count: number;
    completed_total: number;
    required_completed: number;
  };
};

/**
 * Pergjigjja e GET /api/v1/clubs/:clubId/my-permissions per lejet reale efektive
 * te perdoruesit aktual brenda klubit (perfshire overrides allow/deny dhe lejet e reja).
 */
export type ClubPermissionsMap = {
  'club.manage': boolean;
  'club.approve': boolean;
  'club.rollover': boolean;
  'member.manage': boolean;
  'member.approve': boolean;
  'coordinator.assign': boolean;
  'module.manage': boolean;
  'material.upload': boolean;
  'material.publish': boolean;
  'material.approve': boolean;
  'material.delete': boolean;
  'material.read_draft': boolean;
  'school_material.manage': boolean;
  'material_progress.read_all': boolean;
  'school_quiz.manage': boolean;
  'club_quiz.manage': boolean;
  'club_quiz.draft': boolean;
  'level.promote': boolean;
  'level.read_all': boolean;
  'equipment.manage': boolean;
  'equipment.update_status': boolean;
  'club_report.draft': boolean;
  'club_report.submit': boolean;
  'club_report.review': boolean;
  'project.evaluate': boolean;
  'project.evaluate_final': boolean;
  'project.dept_approve': boolean;
  'student.policy_manage': boolean;
  'purchase_order.create': boolean;
  'purchase_order.verify': boolean;
  'purchase_order.dept_approve': boolean;
  'purchase_order.order': boolean;
  'purchase_order.confirm_delivery': boolean;
  'equipment.reserve': boolean;
  'equipment.reservation_review': boolean;
  'equipment.reservation_return': boolean;
  'catalog.publish': boolean;
  'catalog.propose': boolean;
  'catalog.match_apply': boolean;
  'catalog.match_approve': boolean;
  'project.gate_review': boolean;
  'project.commission_manage': boolean;
  'project.commission_evaluate': boolean;
  'department.manage': boolean;
};

// Tipet e Flete-Porosive (club.purchase_orders & club.purchase_order_items)
export type PurchaseOrderItem = {
  id: string;
  purchase_order_id: string;
  item_name: string;
  technical_spec: string;
  quantity: number;
  unit: string;
  estimated_unit_price: number;
  line_total: number;
  source_url: string | null;
  supplier_name: string;
  sort_order: number;
  created_at?: string;
};

export type PurchaseOrder = {
  id: string;
  order_code: string;
  club_id: string;
  club_name?: string;
  club_status?: ClubStatus;
  department_id?: string;
  department_name?: string;
  project_id: string | null;
  project_title?: string | null;
  project_tier?: ProjectTier | null;
  academic_year_id: string;
  title: string;
  justification: string;
  currency: CurrencyCode;
  estimated_total: number;
  needed_by_date: string | null;
  status: PurchaseOrderStatus;
  submitted_by?: string | null;
  submitted_at?: string | null;
  teacher_verified_by?: string | null;
  teacher_verified_at?: string | null;
  teacher_verify_note: string;
  dept_reviewed_by?: string | null;
  dept_reviewed_at?: string | null;
  dept_review_note: string;
  ordered_by?: string | null;
  ordered_at?: string | null;
  delivered_by?: string | null;
  delivered_at?: string | null;
  procurement_reference: string;
  procurement_note: string;
  items_count?: number;
  attachments_count?: number;
  created_by: string;
  updated_by: string;
  created_at?: string;
  updated_at?: string;
  creator?: UserProfile | null;
  submitter?: UserProfile | null;
  teacher_verifier?: UserProfile | null;
  dept_reviewer?: UserProfile | null;
  orderer?: UserProfile | null;
  delivery_confirmer?: UserProfile | null;
};

// Tipet e rezervimit me orar te pajisjeve (club.equipment_reservations)
export type EquipmentAvailabilitySlot = {
  id: string;
  starts_at: string;
  ends_at: string;
  quantity_reserved: number;
};

export type EquipmentReservation = {
  id: string;
  equipment_id: string;
  equipment_name?: string;
  equipment_unit?: string;
  equipment_category?: EquipmentCategory;
  equipment_condition_status?: EquipmentConditionStatus;
  club_id: string;
  project_id: string | null;
  project_title?: string | null;
  project_tier?: ProjectTier | null;
  requested_by: string;
  requester?: UserProfile | null;
  quantity_reserved: number;
  starts_at: string;
  ends_at: string;
  purpose: string;
  status: EquipmentReservationStatus;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  review_note: string;
  checked_out_by?: string | null;
  checked_out_at?: string | null;
  returned_by?: string | null;
  returned_at?: string | null;
  return_condition: ReservationReturnCondition | null;
  return_note: string;
  created_at?: string;
  updated_at?: string;
};

// Tipet e Katalogut Publik & Mekanizmit Match (Legendary / Viti 4)
export type CatalogTopic = {
  id: string;
  code: string;
  department_id: string;
  department_name?: string;
  department_code?: string;
  title: string;
  summary: string;
  description: string;
  domain_category: string;
  suggested_club_lineage_id: string | null;
  target_tier: 'hard' | 'legendary';
  required_skills: string[];
  max_team_size: number;
  max_parallel_teams: number;
  proposed_by: string;
  proposer_type: 'staff' | 'student';
  proposer?: UserProfile | null;
  status: CatalogTopicStatus;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  review_note: string;
  academic_year_id: string | null;
  approved_matches_count?: number;
  pending_matches_count?: number;
  slots_remaining?: number;
  created_at?: string;
  updated_at?: string;
};

export type CatalogMatch = {
  id: string;
  topic_id: string;
  topic_code?: string;
  topic_title?: string;
  topic_target_tier?: 'hard' | 'legendary';
  topic_department_id?: string;
  topic_department_name?: string;
  club_id: string;
  club_name?: string;
  club_department_id?: string;
  club_department_name?: string;
  can_dept_review?: boolean;
  lead_student_id: string;
  lead_student?: UserProfile | null;
  proposed_member_ids: string[];
  proposed_members?: UserProfile[];
  proposed_mentor_ids: string[];
  proposed_mentors?: UserProfile[];
  motivation_text: string;
  implementation_plan: string;
  status: CatalogMatchStatus;
  mentor_confirmed_by?: string | null;
  mentor_confirmed_at?: string | null;
  mentor_review_note: string;
  dept_reviewed_by?: string | null;
  dept_reviewed_at?: string | null;
  dept_review_note: string;
  created_project_id: string | null;
  created_at?: string;
  updated_at?: string;
};

// Tipet e kuizeve 2-shtresore (motori i unifikuar club.quizzes)
export type QuizOption = {
  id: string;
  label: string;
  is_correct?: boolean;
  sort_order: number;
};

export type QuizQuestion = {
  id: string;
  quiz_id: string;
  question_type: QuizQuestionType;
  prompt: string;
  points: number;
  sort_order: number;
  explanation?: string;
  options: QuizOption[];
};

export type QuizItem = {
  id: string;
  scope: QuizScope;
  club_lineage_id: string | null;
  title: string;
  description: string;
  target_level: StudentLevel;
  is_required_for_level_up: boolean;
  pass_score_percent: number;
  max_attempts: number | null;
  cooldown_minutes: number;
  time_limit_minutes: number | null;
  shuffle_questions: boolean;
  visibility: 'draft' | 'published';
  status: 'active' | 'archived';
  version?: number;
  question_count?: number;
  my_attempts_count?: number;
  my_best_score_percent?: number | null;
  my_passed?: boolean;
  my_last_submitted_at?: string | null;
  my_in_progress_attempt_id?: string | null;
  created_at?: string;
  updated_at?: string;
};

export type QuizAttempt = {
  id: string;
  quiz_id: string;
  user_id?: string;
  attempt_number: number;
  status: 'in_progress' | 'submitted' | 'expired';
  score_points: number;
  max_points: number;
  score_percent: number;
  passed: boolean;
  started_at: string;
  expires_at: string | null;
  submitted_at: string | null;
  user?: UserProfile | null;
};

// Shpjegimi per cdo pyetje pas dorezimit te kuizit (pa ekspozuar opsionet e sakta)
export type QuizQuestionFeedback = {
  question_id: string;
  is_correct: boolean;
  points_earned: number;
  explanation: string;
};

// Kandidatet Hard te aprovuara/vleresuara nder vite per vazhdimin e projektit (club_lineage_id)
export type ContinuationCandidate = {
  id: string;
  title: string;
  project_tier: ProjectTier;
  current_status: SubmissionStatus;
  dept_approval_status?: DeptApprovalStatus;
  club_id: string;
  club_name: string;
  academic_year_code: string;
};

// Tipet e motorit te niveleve dhe formularit te motivimit Medium -> Hard
export type EasyToMediumReadiness = {
  school_required_materials_total: number;
  school_required_materials_completed: number;
  club_required_materials_total: number;
  club_required_materials_completed: number;
  school_required_quizzes_total: number;
  school_required_quizzes_passed: number;
  club_required_quizzes_total: number;
  club_required_quizzes_passed: number;
  total_passed_easy_quizzes: number;
  eligible_for_auto_promotion: boolean;
};

export type LevelPromotionRequest = {
  id: string;
  user_id: string;
  club_lineage_id: string;
  club_id: string;
  from_level: 'medium';
  to_level: 'hard';
  motivation_text: string;
  achievements_summary: string;
  goals_for_hard: string;
  evidence_project_id: string | null;
  evidence_project_title?: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string;
  created_at: string;
  updated_at: string;
  user?: UserProfile | null;
};

export type StudentLevelResponse = {
  club_id: string;
  club_lineage_id: string;
  current_level: StudentLevel;
  unlocked_medium_at: string | null;
  unlocked_hard_at: string | null;
  unlocked_legendary_at: string | null;
  last_promoted_by: string | null;
  readiness: EasyToMediumReadiness;
  completed_medium_projects: Array<{
    id: string;
    title: string;
    current_status: string;
    updated_at: string;
  }>;
  latest_request: LevelPromotionRequest | null;
};

export type ClubMemberLevelSummary = {
  user_id: string;
  member_role: MemberRole;
  current_level: StudentLevel;
  unlocked_medium_at: string | null;
  unlocked_hard_at: string | null;
  unlocked_legendary_at: string | null;
  completed_medium_projects_count: number;
  pending_request_id: string | null;
  user: UserProfile | null;
};

export type ClubPermissionsResponse = {
  club_id: string;
  club_status: ClubStatus;
  effective_club_role:
    | 'Mesues_Primar'
    | 'Mesues_Mentor'
    | 'Koordinator_Klubi'
    | 'Leader_Projekti'
    | 'Mesues'
    | 'Nxenes'
    | null;
  permissions: Partial<ClubPermissionsMap>;
};

export type ProjectItem = {
  id: string;
  club_id: string;
  club_name?: string;
  club_category?: string;
  club_status?: ClubStatus;
  department_id?: string;
  department_name?: string;
  academic_year_id: string;
  academic_year_code?: string;
  title: string;
  description: string;
  project_type: ProjectType;
  project_tier?: ProjectTier;
  professional_field?: ProfessionalField;
  current_phase?: number;
  commission_finalized_at?: string | null;
  commission_finalized_by?: string | null;
  commission_final_project_score?: number | null;
  commission_final_project_grade?: number | null;
  commission_final_note?: string;
  origin_type?: ProjectOriginType;
  continued_from_project_id?: string | null;
  catalog_topic_id?: string | null;
  catalog_reference_text?: string;
  min_team_size: number;
  max_team_size: number;
  visibility: 'club_only' | 'school_public';
  current_status: SubmissionStatus;
  due_at: string | null;
  latest_submission_id: string | null;
  dept_approval_status?: DeptApprovalStatus;
  dept_reviewed_by?: string | null;
  dept_reviewed_at?: string | null;
  dept_review_note?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  team_size?: number;
  mentor_count?: number;
  submission_count?: number;
};

export type ProjectMember = {
  id: string;
  project_id: string;
  user_id: string;
  team_role: ProjectTeamRole;
  joined_at: string;
  user: UserProfile | null;
};

/**
 * Politika dhe kuota individuale e nxenesit nga Zyra_Mesimore
 * (GET /api/v1/student-policies dhe PUT /api/v1/student-policies/:userId).
 */
export type StudentClubPolicy = {
  user_id: string;
  academic_year_id: string;
  eligibility_status: StudentEligibilityStatus;
  max_clubs_override: number | null;
  note: string;
  updated_by: string;
  updated_at: string;
  active_clubs_count?: number;
  effective_max_clubs?: number;
  user?: UserProfile | null;
  updated_by_user?: UserProfile | null;
};

export type StudentPoliciesResponse = {
  academic_year: { id: string; code: string; status: string };
  global_max_clubs_per_student: number;
  items: StudentClubPolicy[];
  total: number;
  page: number;
  limit: number;
};

export type ProjectLink = {
  id: string;
  project_id: string;
  submission_id: string | null;
  link_type: LinkType;
  url: string;
  label: string;
  created_at: string;
};

export type StoredFileItem = {
  id: string;
  logical_file_key: string;
  version_seq: number;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  checksum_sha256?: string | null;
  storage_version_id: string | null;
  created_at: string;
};

export type ProjectSubmission = {
  id: string;
  project_id: string;
  version_number: number;
  summary_note: string;
  status: SubmissionStatus;
  submitted_by: string;
  submitted_at: string | null;
  created_at: string;
  file_count?: number;
  evaluation_count?: number;
};

export type EvaluationItem = {
  id: string;
  submission_id: string;
  evaluator_id: string;
  decision: 'needs_revision' | 'approved' | 'evaluated';
  score: number | null;
  max_score: number | null;
  level: string | null;
  feedback_text: string;
  created_at: string;
  evaluator: UserProfile | null;
};

export type NotificationItem = {
  id: string;
  recipient_user_id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  payload: Record<string, unknown>;
  channel_email_sent: boolean;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
};

export type SystemSettingItem = {
  key: string;
  value: unknown;
  description: string;
  is_public: boolean;
  updated_by: string | null;
  updated_at: string;
};

export type AdGroupMapping = {
  id?: string;
  ad_group_name: string;
  ad_group_dn?: string | null;
  env_var_key?: string | null;
  mapped_school_role: SchoolRole;
  priority: number;
  is_active: boolean;
};

export type AuditLogItem = {
  id: string;
  actor_id: string | null;
  service: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  actor: UserProfile | null;
};

export type BackupRunItem = {
  id: string;
  target: string;
  status: 'ok' | 'failed';
  size_bytes: number;
  artifact_ref: string;
  checksum: string | null;
  started_at: string;
  finished_at: string;
  created_at: string;
};

export type ReportsOverview = {
  source_status: string;
  platform: {
    audit_events_last_24h: number;
    notifications_sent_last_24h: number;
    last_backup_at: string | null;
    failed_backups_last_7d: number;
  };
  clubs_summary: {
    active_academic_year: { id: string; code: string; starts_on: string; ends_on: string } | null;
    clubs: {
      total: number;
      draft?: number;
      pending_approval?: number;
      active: number;
      rejected?: number;
      archived: number;
    };
    participation: {
      active_memberships: number;
      unique_active_students: number;
      unique_active_teachers: number;
      pending_enrollment_requests: number;
    };
    content: {
      active_materials: number;
      total_projects: number;
      projects_by_status: Record<SubmissionStatus, number>;
      total_submissions: number;
      total_evaluations: number;
    };
    quizzes?: {
      total_active: number;
      school_published: number;
      club_published: number;
      total_attempts: number;
    };
    levels?: {
      medium: number;
      hard: number;
      legendary: number;
      pending_requests: number;
    };
    reports?: {
      total: number;
      pending_review: number;
      approved: number;
    };
    equipment?: {
      active_items: number;
      needs_maintenance: number;
      out_of_service: number;
    };
    purchase_orders?: {
      total: number;
      pending_dept: number;
      ordered: number;
      delivered: number;
    };
    equipment_reservations?: {
      pending: number;
      confirmed: number;
      checked_out: number;
    };
    catalog?: {
      published_topics: number;
      pending_topics: number;
      pending_matches: number;
      approved_matches: number;
    };
  } | null;
};

/**
 * Raporti i detajuar per klubet: GET /api/v1/core/reports/clubs
 */
export type ClubReportRow = {
  id: string;
  name: string;
  slug: string;
  category: string;
  department_id?: string;
  department_name?: string;
  department_code?: string;
  status: ClubStatus;
  enrollment_mode: EnrollmentMode;
  max_members: number | null;
  academic_year_id: string;
  academic_year_code: string;
  active_student_count: number;
  teacher_count: number;
  pending_requests_count: number;
  materials_count: number;
  projects_count: number;
  submitted_projects_count: number;
  evaluated_projects_count: number;
  equipment_count?: number;
  pending_reports_count?: number;
  pending_level_requests_count?: number;
  quizzes_count?: number;
  open_purchase_orders_count?: number;
  active_reservations_count?: number;
  owner: UserProfile | null;
};

export type ReportsClubsResponse = {
  source_status: string;
  clubs: ClubReportRow[];
};

/**
 * Raporti historik/permbledhes per nje vit shkollor:
 * GET /api/v1/core/reports/academic-years/:yearId
 */
export type AcademicYearReportResponse = {
  source_status: string;
  academic_year_id: string;
  report: {
    academic_year: {
      id: string;
      code: string;
      starts_on: string;
      ends_on: string;
      status: 'planned' | 'active' | 'archived';
    };
    summary: {
      club_count: number;
      archived_club_count: number;
      student_memberships: number;
      unique_students: number;
      materials_count: number;
      projects_count: number;
      evaluated_projects_count: number;
      quizzes?: {
        total_active: number;
        school_published: number;
        club_published: number;
        total_attempts: number;
      };
      levels?: {
        medium: number;
        hard: number;
        legendary: number;
        pending_requests: number;
      };
      reports?: {
        total: number;
        pending_review: number;
        approved: number;
      };
      equipment?: {
        active_items: number;
        needs_maintenance: number;
        out_of_service: number;
      };
      purchase_orders?: {
        total: number;
        pending_dept: number;
        ordered: number;
        delivered: number;
      };
      equipment_reservations?: {
        pending: number;
        confirmed: number;
        checked_out: number;
      };
      catalog?: {
        published_topics: number;
        pending_topics: number;
        pending_matches: number;
        approved_matches: number;
      };
    };
    clubs: Array<{
      id: string;
      name: string;
      category: string;
      department_id?: string;
      department_name?: string;
      department_code?: string;
      status: ClubStatus;
      max_members: number | null;
      total_students: number;
      total_projects: number;
      total_materials: number;
      equipment_count?: number;
      pending_reports_count?: number;
      pending_level_requests_count?: number;
      quizzes_count?: number;
      open_purchase_orders_count?: number;
      active_reservations_count?: number;
    }>;
  } | null;
};

/**
 * Pergjigjja e POST /api/v1/auth/switch-role (Multi-Group AD)
 */
export type SwitchRoleResponse = {
  active_role: SchoolRole;
  primary_role: SchoolRole;
  available_roles: SchoolRole[];
  expires_in: number;
};

// =============================================================================
// Blloku 3: Manuali Zyrtar i Projekteve (7 Fazat, G1–G6, Alfa–Beta–Release,
// Kapitulli Individual 3+n, "Di – Bën – Reklamon" & Komisioni Vlerësues)
// =============================================================================
export type ProfessionalField =
  | 'elektronike'
  | 'informatike'
  | 'mekatronike'
  | 'ai'
  | 'sisteme_smart'
  | 'tjeter';

export type GateCode = 'G1' | 'G2' | 'G3' | 'G4' | 'G5' | 'G6';
export type GateStatus = 'pending' | 'submitted' | 'approved' | 'needs_revision';

export type ProjectGate = {
  id: string;
  project_id: string;
  gate_code: GateCode;
  phase_number: number;
  title: string;
  status: GateStatus;
  deliverable_summary: string;
  submitted_by: string | null;
  submitted_at: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string;
  submitter?: UserProfile | null;
  reviewer?: UserProfile | null;
  created_at?: string | null;
  updated_at?: string | null;
};

export type CertificationFormType = 'alfa' | 'beta' | 'release';
export type CertificationDecision = 'certified' | 'revision_required' | 'not_authorized';

export type CertificationForm = {
  id: string;
  project_id: string;
  form_type: CertificationFormType;
  submission_id: string | null;
  criteria_responses: Record<string, unknown>;
  technical_risk: string;
  stability_status: string;
  measurable_performance: string;
  smart_fulfillment: string;
  mentor_comments: string;
  decision: CertificationDecision;
  signed_by: string;
  signed_at: string | null;
  signer?: UserProfile | null;
  created_at?: string | null;
  updated_at?: string | null;
};

export type ProjectGatesResponse = {
  manual_applicable: boolean;
  current_phase: number;
  professional_field: ProfessionalField;
  gates: ProjectGate[];
  certifications: CertificationForm[];
};

export type ChapterStatus = 'draft' | 'submitted' | 'verified';

export type IndividualChapter = {
  project_id: string;
  user_id: string;
  role_and_responsibilities: string;
  personal_objectives: string;
  theoretical_basis: string;
  practical_implementation: string;
  steps_documentation: string;
  problems_and_solutions: string;
  testing_notes: string;
  system_integration: string;
  measurable_contributions: string;
  external_contributions: string;
  apa_references: string;
  authorship_declaration_accepted: boolean;
  authorship_accepted_at: string | null;
  status: ChapterStatus;
  submitted_at: string | null;
  mentor_feedback: string;
  verified_by: string | null;
  verified_at: string | null;
  student?: UserProfile | null;
  verifier?: UserProfile | null;
  created_at?: string | null;
  updated_at?: string | null;
};

export type ChapterTeamCompletion = {
  user_id: string;
  team_role: ProjectTeamRole;
  student: UserProfile | null;
  has_submitted: boolean;
};

export type ProjectChaptersResponse = {
  manual_applicable: boolean;
  chapters: IndividualChapter[];
  team_completion: ChapterTeamCompletion[];
};

export type WeeklyLogEntry = {
  id: string;
  project_id: string;
  user_id: string;
  week_number: number;
  di_theory: string;
  ben_practice: string;
  reklamon_demo: string;
  blockers: string;
  mentor_note: string;
  verified_by: string | null;
  verified_at: string | null;
  student?: UserProfile | null;
  verifier?: UserProfile | null;
  created_at?: string | null;
  updated_at?: string | null;
};

export type CommissionRole = 'chair' | 'member';

export type CommissionMember = {
  project_id: string;
  user_id: string;
  commission_role: CommissionRole;
  assigned_by: string;
  assigned_at: string | null;
  user?: UserProfile | null;
};

export type CommissionScore = {
  id: string;
  project_id: string;
  evaluator_id: string;
  score_scope: 'project' | 'individual';
  target_user_id: string | null;
  technical_quality: number | null;
  functionality_score: number | null;
  integration_score: number | null;
  documentation_score: number | null;
  personal_contribution: number | null;
  technical_depth: number | null;
  problem_solving: number | null;
  presentation_score: number | null;
  total_score: number;
  grade: number;
  comments: string;
  evaluator?: UserProfile | null;
  created_at?: string | null;
  updated_at?: string | null;
};

export type CommissionProjectAverage = {
  evaluator_count: number;
  technical_quality: number | null;
  functionality_score: number | null;
  integration_score: number | null;
  documentation_score: number | null;
  total_score: number | null;
  grade: number | null;
};

export type CommissionIndividualAverage = {
  evaluator_count: number;
  personal_contribution: number;
  technical_depth: number;
  problem_solving: number;
  presentation_score: number;
  total_score: number;
  grade: number;
};

export type CommissionResponse = {
  finalized: boolean;
  finalized_at: string | null;
  finalized_by: UserProfile | null;
  final_project_score: number | null;
  final_project_grade: number | null;
  final_note: string;
  members: CommissionMember[];
  students: Array<{
    user_id: string;
    team_role: ProjectTeamRole;
    user: UserProfile | null;
    average: CommissionIndividualAverage | null;
  }>;
  scores: CommissionScore[];
  project_average: CommissionProjectAverage | null;
  individual_averages: Record<string, CommissionIndividualAverage>;
};

export type OfficialDossierResponse = {
  generated_at: string;
  manual_applicable: boolean;
  project: {
    id: string;
    title: string;
    description: string;
    club_id: string;
    club_name: string;
    club_category: string;
    academic_year_code: string;
    project_type: ProjectType;
    project_tier: ProjectTier;
    professional_field: ProfessionalField;
    origin_type: ProjectOriginType;
    current_status: SubmissionStatus;
    current_phase: number;
    due_at: string | null;
    team: Array<{
      user_id: string;
      team_role: ProjectTeamRole;
      joined_at: string | null;
      user: UserProfile | null;
    }>;
  };
  gates: ProjectGate[];
  certifications: CertificationForm[];
  chapters: IndividualChapter[];
  weekly_logs: WeeklyLogEntry[];
  commission: {
    finalized: boolean;
    finalized_at: string | null;
    finalized_by: UserProfile | null;
    final_project_score: number | null;
    final_project_grade: number | null;
    final_note: string;
    members: CommissionMember[];
    scores: CommissionScore[];
    project_average: CommissionProjectAverage | null;
    individual_averages: Record<string, CommissionIndividualAverage>;
  };
};

/**
 * Rezultati i sinkronizimit me Active Directory per nje perdorues te vetem
 */
export type AdSyncOutcomeItem = {
  user_id: string;
  username: string;
  status: 'synced' | 'disabled' | 'not_found_disabled' | 'no_role_disabled' | 'ad_unavailable';
  role_changed: boolean;
  reactivated: boolean;
  school_role: SchoolRole | null;
  available_roles: SchoolRole[];
  role_version: number;
};

/**
 * Pergjigjja e POST /api/v1/auth/sync-ad (scope: self | user | all)
 */
export type AdSyncResponse = {
  scope: 'self' | 'user' | 'all';
  synced_count: number;
  disabled_count: number;
  role_changed_count: number;
  results: AdSyncOutcomeItem[];
};
