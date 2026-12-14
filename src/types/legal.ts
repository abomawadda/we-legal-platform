export type UserRole =
  | 'super_admin'
  | 'sector_head'
  | 'region_manager'
  | 'branch_manager'
  | 'execution_officer'
  | 'lawyer'
  | 'viewer';

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'مدير النظام العام',
  sector_head: 'رئيس قطاع الشئون القانونية',
  region_manager: 'مدير عام المنطقة',
  branch_manager: 'مدير إدارة قانونية',
  execution_officer: 'رئيس/أخصائي تنفيذ ومديونيات',
  lawyer: 'محامٍ بالإدارة',
  viewer: 'مراجع / عرض فقط',
};

export interface SectorItem {
  id: number;
  code: string;
  name_ar: string;
  is_active: boolean;
}

export interface RegionItem {
  id: number;
  sector_id: number;
  code: string;
  name_ar: string;
  is_active: boolean;
}

export interface DepartmentItem {
  id: number;
  region_id: number;
  code: string;
  name_ar: string;
  is_active: boolean;
  region?: { id: number; code: string; name_ar: string; sector_id: number } | null;
}

export interface LookupItem {
  id: number;
  name_ar: string;
  badge_color?: string;
  is_closed?: boolean;
  default_appeal_days?: number;
  sort_order?: number;
}

export interface LookupsBundle {
  sectors: SectorItem[];
  regions: RegionItem[];
  departments: DepartmentItem[];
  degrees: LookupItem[];
  caseTypes: LookupItem[];
  courts: LookupItem[];
  subjectCategories: LookupItem[];
  statuses: LookupItem[];
}

export interface UserProfile {
  id: string;
  full_name: string;
  employee_no: string | null;
  job_title: string | null;
  role: UserRole;
  sector_id: number | null;
  region_id: number | null;
  department_id: number | null;
  is_active: boolean;
  department?: { id: number; code: string; name_ar: string } | null;
  region?: { id: number; code: string; name_ar: string } | null;
}

export interface LegalCase {
  id: string;
  case_code: string;
  department_id: number;
  company_role: string;
  case_no: string | null;
  case_year: string | null;
  year_system: string;
  degree_id: number | null;
  case_type_id: number | null;
  court_id: number | null;
  subject_category_id: number | null;
  subject_details: string | null;
  claim_amount: number | null;
  plaintiff: string | null;
  defendant: string | null;
  related_case_ref: string | null;
  parent_case_id: string | null;
  status_id: number | null;
  last_procedure: string | null;
  current_reason: string | null;
  next_session_date: string | null;
  risk_level: 'مرتفع' | 'متوسط' | 'منخفض';
  assigned_lawyer_id: string | null;
  audit_note: string | null;
  raw_legacy_text: string | null;
  created_at: string;
  updated_at: string;
  department?: { id: number; code: string; name_ar: string; region_id: number } | null;
  degree?: { id: number; name_ar: string } | null;
  case_type?: { id: number; name_ar: string } | null;
  court?: { id: number; name_ar: string } | null;
  subject_category?: { id: number; name_ar: string } | null;
  status?: { id: number; name_ar: string; badge_color: string } | null;
}

export interface HearingRecord {
  id: string;
  case_id: string;
  hearing_date: string;
  next_hearing_date: string | null;
  procedure_summary: string | null;
  adjournment_reason: string | null;
  court_decision: string | null;
  created_at: string;
}

export interface CaseDocumentRecord {
  id: string;
  case_id: string;
  doc_title: string;
  doc_type: string;
  storage_path: string;
  file_name: string | null;
  mime_type: string | null;
  file_size_bytes: number | null;
  uploaded_at: string;
}

export interface PartyRecord {
  id: string;
  department_id: number | null;
  full_name: string;
  party_type: 'موظف / سابق' | 'جهة حكومية' | 'شركة / مقاول' | 'فرد' | 'ورثة';
  national_or_emp_id: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
}

export interface CasePartyLink {
  case_id: string;
  party_id: string;
  party_role: 'مدعي' | 'مدعى عليه' | 'خصم مدخل' | 'مستأنف' | 'مستأنف ضده' | 'طاعن' | 'مطعون ضده';
  party?: PartyRecord | null;
}

export interface JudgmentRecord {
  id: string;
  case_id: string;
  judgment_date: string;
  judgment_type: string;
  outcome: string;
  ruling_text: string;
  awarded_amount: number;
  legal_fees_amount: number;
  notification_date: string | null;
  appeal_period_days: number;
  appeal_deadline: string;
  appeal_action: string;
  case?: {
    id: string;
    case_code: string;
    case_no: string | null;
    case_year: string | null;
    department?: { name_ar: string } | null;
    court?: { name_ar: string } | null;
  } | null;
}

export interface ExecutionRecord {
  id: string;
  case_id: string;
  judgment_id: string | null;
  execution_file_no: string | null;
  execution_direction: 'تحصيل لصالح الشركة' | 'تنفيذ ضد الشركة';
  writ_received_date: string | null;
  writ_notified_date: string | null;
  action_type: string;
  total_due_amount: number;
  collected_amount: number;
  remaining_amount: number;
  execution_status: string;
  notes: string | null;
  case?: {
    id: string;
    case_code: string;
    case_no: string | null;
    case_year: string | null;
    department?: { name_ar: string } | null;
  } | null;
}

export interface DebtCollectionRecord {
  id: string;
  execution_id: string;
  payment_date: string;
  amount: number;
  payment_method: string;
  receipt_no: string | null;
  notes: string | null;
  created_at: string;
}

export interface AuditLogRecord {
  id: number;
  table_name: string;
  record_id: string | null;
  action: 'INSERT' | 'UPDATE' | 'DELETE';
  changed_by: string | null;
  changed_at: string;
}
