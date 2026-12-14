import { supabase } from '../lib/supabase';
import type {
  AuditLogRecord,
  CaseDocumentRecord,
  CasePartyLink,
  DebtCollectionRecord,
  ExecutionRecord,
  HearingRecord,
  JudgmentRecord,
  LegalCase,
  LookupsBundle,
  PartyRecord,
  UserProfile,
  UserRole,
} from '../types/legal';

export async function fetchLookups(): Promise<LookupsBundle> {
  const [sectors, regions, depts, degs, types, courts, subj, statuses] = await Promise.all([
    supabase.from('sectors').select('*').order('name_ar'),
    supabase.from('regions').select('*').order('name_ar'),
    supabase.from('departments').select('*, region:regions(id, code, name_ar, sector_id)').order('name_ar'),
    supabase.from('litigation_degrees').select('*').order('sort_order'),
    supabase.from('case_types').select('*').order('name_ar'),
    supabase.from('courts').select('*').eq('is_active', true).order('name_ar'),
    supabase.from('subject_categories').select('*').order('name_ar'),
    supabase.from('case_statuses').select('*').order('id'),
  ]);

  return {
    sectors: sectors.data ?? [],
    regions: regions.data ?? [],
    departments: (depts.data ?? []) as LookupsBundle['departments'],
    degrees: degs.data ?? [],
    caseTypes: types.data ?? [],
    courts: courts.data ?? [],
    subjectCategories: subj.data ?? [],
    statuses: statuses.data ?? [],
  };
}

export async function fetchAllCases(): Promise<LegalCase[]> {
  const { data, error } = await supabase
    .from('cases')
    .select(
      `
      *,
      department:departments(id, code, name_ar, region_id),
      degree:litigation_degrees(id, name_ar),
      case_type:case_types(id, name_ar),
      court:courts(id, name_ar),
      subject_category:subject_categories(id, name_ar),
      status:case_statuses(id, name_ar, badge_color)
    `
    )
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(5000);

  if (error) throw error;
  return (data ?? []) as unknown as LegalCase[];
}

export async function saveCase(payload: Record<string, unknown>, editingId?: string): Promise<void> {
  if (editingId) {
    const { error } = await supabase.from('cases').update(payload).eq('id', editingId);
    if (error) throw error;
  } else {
    const { error } = await supabase.from('cases').insert(payload);
    if (error) throw error;
  }
}

export async function bulkInsertCases(rows: Array<Record<string, unknown>>): Promise<number> {
  const chunkSize = 100;
  let inserted = 0;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const batch = rows.slice(i, i + chunkSize);
    const { error } = await supabase.from('cases').insert(batch);
    if (error) throw error;
    inserted += batch.length;
  }
  return inserted;
}

export async function softDeleteCase(caseId: string): Promise<void> {
  const { error } = await supabase
    .from('cases')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', caseId);
  if (error) throw error;
}

// Hearings
export async function fetchCaseHearings(caseId: string): Promise<HearingRecord[]> {
  const { data, error } = await supabase
    .from('hearings')
    .select('*')
    .eq('case_id', caseId)
    .order('hearing_date', { ascending: false });
  if (error) throw error;
  return (data ?? []) as HearingRecord[];
}

export async function addHearingRecord(payload: {
  case_id: string;
  hearing_date: string;
  next_hearing_date?: string | null;
  procedure_summary?: string | null;
  adjournment_reason?: string | null;
  court_decision?: string | null;
  status_id?: number | null;
  created_by?: string | null;
}): Promise<void> {
  const { status_id, ...row } = payload;
  const { error } = await supabase.from('hearings').insert(row);
  if (error) throw error;
  if (status_id) {
    const { error: stErr } = await supabase.from('cases').update({ status_id }).eq('id', payload.case_id);
    if (stErr) throw stErr;
  }
}

// DMS (Supabase Storage: legal-documents)
export async function fetchCaseDocuments(caseId: string): Promise<CaseDocumentRecord[]> {
  const { data, error } = await supabase
    .from('case_documents')
    .select('*')
    .eq('case_id', caseId)
    .order('uploaded_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as CaseDocumentRecord[];
}

export async function uploadCaseDocument(params: {
  caseId: string;
  caseCode: string;
  docTitle: string;
  docType: string;
  file: File;
  userId?: string;
}): Promise<void> {
  const ext = params.file.name.split('.').pop() || 'bin';
  const safePath = `${params.caseCode}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error: uploadErr } = await supabase.storage
    .from('legal-documents')
    .upload(safePath, params.file, { contentType: params.file.type || undefined });
  if (uploadErr) throw uploadErr;

  const { error: dbErr } = await supabase.from('case_documents').insert({
    case_id: params.caseId,
    doc_title: params.docTitle.trim(),
    doc_type: params.docType,
    storage_path: safePath,
    file_name: params.file.name,
    mime_type: params.file.type || null,
    file_size_bytes: params.file.size,
    uploaded_by: params.userId ?? null,
  });
  if (dbErr) throw dbErr;
}

export async function getDocumentSignedUrl(storagePath: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from('legal-documents')
    .createSignedUrl(storagePath, 300);
  if (error || !data?.signedUrl) throw error || new Error('تعذر إنشاء رابط المعاينة');
  return data.signedUrl;
}

export async function deleteCaseDocument(doc: CaseDocumentRecord): Promise<void> {
  await supabase.storage.from('legal-documents').remove([doc.storage_path]);
  const { error } = await supabase.from('case_documents').delete().eq('id', doc.id);
  if (error) throw error;
}

// Multi-Party Management (parties + case_parties)
export async function fetchCaseParties(caseId: string): Promise<CasePartyLink[]> {
  const { data, error } = await supabase
    .from('case_parties')
    .select('*, party:parties(*)')
    .eq('case_id', caseId);
  if (error) throw error;
  return (data ?? []) as unknown as CasePartyLink[];
}

export async function addPartyToCase(params: {
  caseId: string;
  departmentId: number;
  fullName: string;
  partyType: PartyRecord['party_type'];
  partyRole: CasePartyLink['party_role'];
  nationalOrEmpId?: string;
  phone?: string;
  address?: string;
}): Promise<void> {
  const { data: createdParty, error: pErr } = await supabase
    .from('parties')
    .insert({
      department_id: params.departmentId,
      full_name: params.fullName.trim(),
      party_type: params.partyType,
      national_or_emp_id: params.nationalOrEmpId?.trim() || null,
      phone: params.phone?.trim() || null,
      address: params.address?.trim() || null,
    })
    .select('id')
    .single();

  if (pErr || !createdParty) throw pErr || new Error('تعذر تسجيل بيانات الخصم');

  const { error: linkErr } = await supabase.from('case_parties').insert({
    case_id: params.caseId,
    party_id: createdParty.id,
    party_role: params.partyRole,
  });
  if (linkErr) throw linkErr;
}

export async function removePartyFromCase(
  caseId: string,
  partyId: string,
  partyRole: string
): Promise<void> {
  const { error } = await supabase
    .from('case_parties')
    .delete()
    .eq('case_id', caseId)
    .eq('party_id', partyId)
    .eq('party_role', partyRole);
  if (error) throw error;
}

// Judgments
export async function fetchJudgments(): Promise<JudgmentRecord[]> {
  const { data, error } = await supabase
    .from('judgments')
    .select('*, case:cases(id, case_code, case_no, case_year, department:departments(name_ar), court:courts(name_ar))')
    .order('appeal_deadline', { ascending: true });
  if (error) throw error;
  return (data ?? []) as unknown as JudgmentRecord[];
}

export async function addJudgment(payload: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.from('judgments').insert(payload);
  if (error) throw error;
}

export async function updateJudgmentAppealAction(id: string, appeal_action: string): Promise<void> {
  const { error } = await supabase.from('judgments').update({ appeal_action }).eq('id', id);
  if (error) throw error;
}

// Executions & Debt Collections
export async function fetchExecutions(): Promise<ExecutionRecord[]> {
  const { data, error } = await supabase
    .from('executions')
    .select('*, case:cases(id, case_code, case_no, case_year, department:departments(name_ar))')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as ExecutionRecord[];
}

export async function addExecution(payload: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.from('executions').insert(payload);
  if (error) throw error;
}

export async function updateExecution(id: string, payload: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.from('executions').update(payload).eq('id', id);
  if (error) throw error;
}

export async function fetchExecutionCollections(executionId: string): Promise<DebtCollectionRecord[]> {
  const { data, error } = await supabase
    .from('debt_collections')
    .select('*')
    .eq('execution_id', executionId)
    .order('payment_date', { ascending: false });
  if (error) throw error;
  return (data ?? []) as DebtCollectionRecord[];
}

export async function addDebtCollection(payload: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.from('debt_collections').insert(payload);
  if (error) throw error;
}

// Users & Lawyers
export async function fetchUserProfiles(): Promise<UserProfile[]> {
  const { data, error } = await supabase
    .from('user_profiles')
    .select('*, department:departments(id, code, name_ar), region:regions(id, code, name_ar)')
    .order('full_name');
  if (error) throw error;
  return (data ?? []) as unknown as UserProfile[];
}

export async function updateUserProfile(id: string, payload: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.from('user_profiles').update(payload).eq('id', id);
  if (error) throw error;
}

export async function linkUserByEmail(payload: {
  p_email: string;
  p_full_name: string;
  p_employee_no: string;
  p_job_title: string;
  p_role: UserRole;
  p_sector_id: number | null;
  p_region_id: number | null;
  p_department_id: number | null;
}): Promise<string> {
  const { data, error } = await supabase.rpc('admin_link_user_by_email', payload);
  if (error) throw error;
  return String(data);
}

export async function bulkAssignCasesToLawyer(caseIds: string[], lawyerId: string | null): Promise<void> {
  if (caseIds.length === 0) return;
  const { error } = await supabase.from('cases').update({ assigned_lawyer_id: lawyerId }).in('id', caseIds);
  if (error) throw error;
}

// Master Lookups Admin (Super Admin)
export async function addRegion(sector_id: number, code: string, name_ar: string): Promise<void> {
  const { error } = await supabase.from('regions').insert({ sector_id, code: code.trim().toUpperCase(), name_ar: name_ar.trim() });
  if (error) throw error;
}

export async function addDepartment(region_id: number, code: string, name_ar: string): Promise<void> {
  const { error } = await supabase.from('departments').insert({ region_id, code: code.trim().toUpperCase(), name_ar: name_ar.trim() });
  if (error) throw error;
}

export async function addCourt(name_ar: string): Promise<void> {
  const { error } = await supabase.from('courts').insert({ name_ar: name_ar.trim() });
  if (error) throw error;
}

export async function addSubjectCategory(name_ar: string): Promise<void> {
  const { error } = await supabase.from('subject_categories').insert({ name_ar: name_ar.trim() });
  if (error) throw error;
}

export async function fetchRecentAuditLogs(): Promise<AuditLogRecord[]> {
  const { data, error } = await supabase
    .from('audit_logs')
    .select('*')
    .order('changed_at', { ascending: false })
    .limit(100);
  if (error) return [];
  return (data ?? []) as AuditLogRecord[];
}
