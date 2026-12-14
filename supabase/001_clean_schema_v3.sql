-- ============================================================================
-- منظومة الشئون القانونية الموحدة — الشركة المصرية للاتصالات (WE)
-- Clean Slate Enterprise Schema v3.0 (PostgreSQL / Supabase)
--
-- Features:
--   • Clean Reset of legacy public tables (preserves auth.users)
--   • Nationwide Flexible Hierarchy: Sectors -> Regions -> Departments
--   • Full Legal Lifecycle: Cases (Parent/Child Tree), Hearings, Judgments &
--     Appeal Deadlines, Executions & Debt Collections, DMS (Supabase Storage)
--   • Strict RLS on ALL tables + Storage Bucket + Immutable Audit Trail
--   • Explicit GRANTs for authenticated role + Auto Super Admin Bootstrap
--   • ZERO legacy case records (100% clean slate ready for structured import)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- 0. CLEAN RESET OF PUBLIC SCHEMA OBJECTS (auth.users IS PRESERVED)
-- ============================================================================
DROP VIEW IF EXISTS public.v_lawyer_kpis CASCADE;
DROP VIEW IF EXISTS public.v_execution_collection_kpis CASCADE;
DROP VIEW IF EXISTS public.v_appeal_deadlines_alert CASCADE;
DROP VIEW IF EXISTS public.v_urgent_hearings_7days CASCADE;
DROP VIEW IF EXISTS public.v_executive_dashboard CASCADE;

DROP TABLE IF EXISTS public.debt_collections CASCADE;
DROP TABLE IF EXISTS public.executions CASCADE;
DROP TABLE IF EXISTS public.judgments CASCADE;
DROP TABLE IF EXISTS public.case_documents CASCADE;
DROP TABLE IF EXISTS public.case_parties CASCADE;
DROP TABLE IF EXISTS public.parties CASCADE;
DROP TABLE IF EXISTS public.hearings CASCADE;
DROP TABLE IF EXISTS public.cases CASCADE;
DROP TABLE IF EXISTS public.audit_logs CASCADE;
DROP TABLE IF EXISTS public.user_profiles CASCADE;
DROP TABLE IF EXISTS public.courts CASCADE;
DROP TABLE IF EXISTS public.case_statuses CASCADE;
DROP TABLE IF EXISTS public.subject_categories CASCADE;
DROP TABLE IF EXISTS public.case_types CASCADE;
DROP TABLE IF EXISTS public.litigation_degrees CASCADE;
DROP TABLE IF EXISTS public.departments CASCADE;
DROP TABLE IF EXISTS public.regions CASCADE;
DROP TABLE IF EXISTS public.sectors CASCADE;

-- ============================================================================
-- 1. ORGANIZATIONAL HIERARCHY (قطاعات ← مناطق ← إدارات قانونية)
-- ============================================================================

CREATE TABLE public.sectors (
    id SERIAL PRIMARY KEY,
    code VARCHAR(15) UNIQUE NOT NULL,
    name_ar VARCHAR(150) UNIQUE NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.regions (
    id SERIAL PRIMARY KEY,
    sector_id INT NOT NULL REFERENCES public.sectors(id) ON DELETE RESTRICT,
    code VARCHAR(15) UNIQUE NOT NULL,
    name_ar VARCHAR(150) UNIQUE NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.departments (
    id SERIAL PRIMARY KEY,
    region_id INT NOT NULL REFERENCES public.regions(id) ON DELETE RESTRICT,
    code VARCHAR(15) UNIQUE NOT NULL,
    name_ar VARCHAR(150) UNIQUE NOT NULL,
    last_case_seq INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 2. UNIFIED LEGAL LOOKUPS (القوائم المرجعية الموحدة)
-- ============================================================================

CREATE TABLE public.litigation_degrees (
    id SERIAL PRIMARY KEY,
    name_ar VARCHAR(100) UNIQUE NOT NULL,
    default_appeal_days INT NOT NULL DEFAULT 40,
    sort_order INT NOT NULL DEFAULT 0
);

CREATE TABLE public.case_types (
    id SERIAL PRIMARY KEY,
    name_ar VARCHAR(100) UNIQUE NOT NULL
);

CREATE TABLE public.courts (
    id SERIAL PRIMARY KEY,
    name_ar VARCHAR(200) UNIQUE NOT NULL,
    default_degree_id INT REFERENCES public.litigation_degrees(id),
    department_id INT REFERENCES public.departments(id),
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE public.subject_categories (
    id SERIAL PRIMARY KEY,
    name_ar VARCHAR(150) UNIQUE NOT NULL
);

CREATE TABLE public.case_statuses (
    id SERIAL PRIMARY KEY,
    name_ar VARCHAR(100) UNIQUE NOT NULL,
    badge_color VARCHAR(20) NOT NULL DEFAULT 'purple',
    is_closed BOOLEAN NOT NULL DEFAULT FALSE
);

-- ============================================================================
-- 3. USERS & HIERARCHICAL RBAC (المستخدمون وصلاحيات الهيكل التنظيمي)
-- ============================================================================

CREATE TABLE public.user_profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name VARCHAR(150) NOT NULL,
    employee_no VARCHAR(30) UNIQUE,
    job_title VARCHAR(120),
    role VARCHAR(30) NOT NULL CHECK (
        role IN (
            'super_admin',
            'sector_head',
            'region_manager',
            'branch_manager',
            'execution_officer',
            'lawyer',
            'viewer'
        )
    ),
    sector_id INT REFERENCES public.sectors(id),
    region_id INT REFERENCES public.regions(id),
    department_id INT REFERENCES public.departments(id),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Security helper functions (SECURITY DEFINER + hardened search_path)
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS VARCHAR
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT role FROM public.user_profiles WHERE id = auth.uid() AND is_active = TRUE;
$$;

CREATE OR REPLACE FUNCTION public.is_hq_role()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.user_profiles
        WHERE id = auth.uid() AND is_active = TRUE
          AND role IN ('super_admin', 'sector_head')
    );
$$;

CREATE OR REPLACE FUNCTION public.can_access_department(p_dept_id INT)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_profiles up
        LEFT JOIN public.departments d ON d.id = p_dept_id
        WHERE up.id = auth.uid()
          AND up.is_active = TRUE
          AND (
              up.role IN ('super_admin', 'sector_head')
              OR (up.role = 'region_manager' AND d.region_id = up.region_id)
              OR (up.department_id = p_dept_id)
          )
    );
$$;

CREATE OR REPLACE FUNCTION public.can_write_department(p_dept_id INT)
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_profiles up
        LEFT JOIN public.departments d ON d.id = p_dept_id
        WHERE up.id = auth.uid()
          AND up.is_active = TRUE
          AND up.role <> 'viewer'
          AND (
              up.role IN ('super_admin', 'sector_head')
              OR (up.role = 'region_manager' AND d.region_id = up.region_id)
              OR (up.department_id = p_dept_id)
          )
    );
$$;

-- ============================================================================
-- 4. CORE LITIGATION, HEARINGS, PARTIES & DMS
-- ============================================================================

CREATE TABLE public.cases (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    case_code VARCHAR(30) UNIQUE, -- Auto-generated: WE-DK-0001
    department_id INT NOT NULL REFERENCES public.departments(id),
    company_role VARCHAR(60) NOT NULL CHECK (
        company_role IN (
            'مدعى عليها / مطعون ضدها (ضد الشركة)',
            'مدعية / طاعنة (من الشركة)',
            'أخرى'
        )
    ),
    case_no VARCHAR(50),
    case_year VARCHAR(20),
    year_system VARCHAR(20) NOT NULL DEFAULT 'سنة ميلادية' CHECK (
        year_system IN ('سنة ميلادية', 'سنة قضائية', 'غير محدد')
    ),
    degree_id INT REFERENCES public.litigation_degrees(id),
    case_type_id INT REFERENCES public.case_types(id),
    court_id INT REFERENCES public.courts(id),
    subject_category_id INT REFERENCES public.subject_categories(id),
    subject_details TEXT,
    claim_amount NUMERIC(15, 2) DEFAULT 0 CHECK (claim_amount IS NULL OR claim_amount >= 0),
    plaintiff TEXT,
    defendant TEXT,
    related_case_ref TEXT,
    parent_case_id UUID REFERENCES public.cases(id) ON DELETE SET NULL,
    status_id INT REFERENCES public.case_statuses(id),
    last_procedure TEXT,
    current_reason TEXT,
    next_session_date DATE,
    risk_level VARCHAR(20) NOT NULL DEFAULT 'متوسط' CHECK (risk_level IN ('مرتفع', 'متوسط', 'منخفض')),
    assigned_lawyer_id UUID REFERENCES public.user_profiles(id),
    audit_note TEXT,
    raw_legacy_text TEXT,
    created_by UUID REFERENCES public.user_profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ
);

CREATE TABLE public.hearings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    case_id UUID NOT NULL REFERENCES public.cases(id) ON DELETE CASCADE,
    hearing_date DATE NOT NULL,
    next_hearing_date DATE,
    procedure_summary TEXT,
    adjournment_reason TEXT,
    court_decision TEXT,
    attended_by UUID REFERENCES public.user_profiles(id),
    created_by UUID REFERENCES public.user_profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.parties (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    department_id INT REFERENCES public.departments(id),
    full_name VARCHAR(250) NOT NULL,
    party_type VARCHAR(40) NOT NULL DEFAULT 'فرد' CHECK (
        party_type IN ('موظف / سابق', 'جهة حكومية', 'شركة / مقاول', 'فرد', 'ورثة')
    ),
    national_or_emp_id VARCHAR(50),
    phone VARCHAR(30),
    address TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.case_parties (
    case_id UUID NOT NULL REFERENCES public.cases(id) ON DELETE CASCADE,
    party_id UUID NOT NULL REFERENCES public.parties(id) ON DELETE CASCADE,
    party_role VARCHAR(30) NOT NULL CHECK (
        party_role IN ('مدعي', 'مدعى عليه', 'خصم مدخل', 'مستأنف', 'مستأنف ضده', 'طاعن', 'مطعون ضده')
    ),
    PRIMARY KEY (case_id, party_id, party_role)
);

CREATE TABLE public.case_documents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    case_id UUID NOT NULL REFERENCES public.cases(id) ON DELETE CASCADE,
    doc_title VARCHAR(200) NOT NULL,
    doc_type VARCHAR(50) NOT NULL CHECK (
        doc_type IN ('صحيفة دعوى', 'مذكرة دفاع', 'حافظة مستندات', 'تقرير خبير', 'صورة حكم', 'صيغة تنفيذية', 'إعلان', 'إيصال توريد', 'أخرى')
    ),
    storage_path TEXT NOT NULL,
    file_name VARCHAR(255),
    mime_type VARCHAR(120),
    file_size_bytes BIGINT,
    uploaded_by UUID REFERENCES public.user_profiles(id),
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 5. JUDGMENTS, EXECUTIONS & DEBT COLLECTIONS (الأحكام والتنفيذ والمديونيات)
-- ============================================================================

CREATE TABLE public.judgments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    case_id UUID NOT NULL REFERENCES public.cases(id) ON DELETE CASCADE,
    judgment_date DATE NOT NULL,
    judgment_type VARCHAR(40) NOT NULL CHECK (
        judgment_type IN ('ابتدائي حضوري', 'ابتدائي غيابي', 'استئنافي', 'بات / نهائي', 'مستعجل', 'إداري', 'تمهيدي / إحالة للخبير')
    ),
    outcome VARCHAR(30) NOT NULL CHECK (
        outcome IN ('لصالح الشركة', 'ضد الشركة', 'جزئي', 'رفض / عدم قبول', 'ترك / شطب / انقضاء')
    ),
    ruling_text TEXT NOT NULL,
    awarded_amount NUMERIC(15, 2) DEFAULT 0 CHECK (awarded_amount >= 0),
    legal_fees_amount NUMERIC(15, 2) DEFAULT 0 CHECK (legal_fees_amount >= 0),
    notification_date DATE,
    appeal_period_days INT NOT NULL DEFAULT 40 CHECK (appeal_period_days >= 0),
    appeal_deadline DATE GENERATED ALWAYS AS (
        COALESCE(notification_date, judgment_date) + appeal_period_days
    ) STORED,
    appeal_action VARCHAR(30) NOT NULL DEFAULT 'قيد الدراسة' CHECK (
        appeal_action IN ('قيد الدراسة', 'تم الطعن', 'تقرر عدم الطعن', 'لا يجوز الطعن / بات')
    ),
    created_by UUID REFERENCES public.user_profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.executions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    case_id UUID NOT NULL REFERENCES public.cases(id) ON DELETE CASCADE,
    judgment_id UUID REFERENCES public.judgments(id) ON DELETE SET NULL,
    execution_file_no VARCHAR(60) UNIQUE,
    execution_direction VARCHAR(30) NOT NULL CHECK (
        execution_direction IN ('تحصيل لصالح الشركة', 'تنفيذ ضد الشركة')
    ),
    writ_received_date DATE,
    writ_notified_date DATE,
    action_type VARCHAR(50) NOT NULL DEFAULT 'قيد التجهيز' CHECK (
        action_type IN (
            'قيد التجهيز', 'إعلان سند تنفيذي', 'حجز ما للمدين لدى الغير',
            'حجز منقولات', 'حجز عقاري', 'تقسيط / تسوية ودية',
            'إشكال في التنفيذ', 'تنفيذ عيني / إخلاء',
            'تم التنفيذ والتحصيل بالكامل', 'تعذر التنفيذ / إعسار'
        )
    ),
    total_due_amount NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (total_due_amount >= 0),
    collected_amount NUMERIC(15, 2) NOT NULL DEFAULT 0 CHECK (collected_amount >= 0),
    remaining_amount NUMERIC(15, 2) GENERATED ALWAYS AS (
        GREATEST(total_due_amount - collected_amount, 0)
    ) STORED,
    execution_status VARCHAR(30) NOT NULL DEFAULT 'جاري التنفيذ' CHECK (
        execution_status IN ('جاري التنفيذ', 'موقوف بإشكال', 'قيد التقسيط', 'منتهي بالتحصيل', 'مغلق / متعذر')
    ),
    assigned_officer_id UUID REFERENCES public.user_profiles(id),
    notes TEXT,
    created_by UUID REFERENCES public.user_profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.debt_collections (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    execution_id UUID NOT NULL REFERENCES public.executions(id) ON DELETE CASCADE,
    payment_date DATE NOT NULL,
    amount NUMERIC(15, 2) NOT NULL CHECK (amount > 0),
    payment_method VARCHAR(30) NOT NULL CHECK (
        payment_method IN ('توريد خزينة', 'تحويل بنكي', 'شيك مقبول الدفع', 'تحصيل محضرين', 'خصم من مستحقات')
    ),
    receipt_no VARCHAR(80),
    notes TEXT,
    recorded_by UUID REFERENCES public.user_profiles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.audit_logs (
    id BIGSERIAL PRIMARY KEY,
    table_name VARCHAR(50) NOT NULL,
    record_id UUID,
    action VARCHAR(20) NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
    changed_by UUID,
    old_data JSONB,
    new_data JSONB,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 6. INDEXES
-- ============================================================================
CREATE INDEX idx_regions_sector ON public.regions(sector_id);
CREATE INDEX idx_depts_region ON public.departments(region_id);
CREATE INDEX idx_cases_dept ON public.cases(department_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_cases_session ON public.cases(next_session_date) WHERE deleted_at IS NULL;
CREATE INDEX idx_cases_status ON public.cases(status_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_cases_lawyer ON public.cases(assigned_lawyer_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_cases_parent ON public.cases(parent_case_id) WHERE parent_case_id IS NOT NULL;
CREATE INDEX idx_cases_no_year ON public.cases(case_no, case_year);
CREATE INDEX idx_hearings_case ON public.hearings(case_id);
CREATE INDEX idx_docs_case ON public.case_documents(case_id);
CREATE INDEX idx_judgments_case ON public.judgments(case_id);
CREATE INDEX idx_executions_case ON public.executions(case_id);
CREATE INDEX idx_collections_exec ON public.debt_collections(execution_id);
CREATE INDEX idx_audit_time ON public.audit_logs(changed_at DESC);

-- ============================================================================
-- 7. TRIGGERS & ADMIN RPC
-- ============================================================================

CREATE OR REPLACE FUNCTION public.fn_set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$;

CREATE OR REPLACE FUNCTION public.fn_generate_case_code()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_dept_code VARCHAR(15);
    v_next_seq INT;
    v_parsed_seq INT;
BEGIN
    IF NEW.case_code IS NULL OR btrim(NEW.case_code) = '' THEN
        UPDATE public.departments
        SET last_case_seq = last_case_seq + 1
        WHERE id = NEW.department_id
        RETURNING code, last_case_seq INTO v_dept_code, v_next_seq;
        NEW.case_code := 'WE-' || v_dept_code || '-' || LPAD(v_next_seq::TEXT, 4, '0');
    ELSE
        v_parsed_seq := NULLIF(regexp_replace(NEW.case_code, '^WE-[A-Z0-9]+-', ''), '')::INT;
        IF v_parsed_seq IS NOT NULL THEN
            UPDATE public.departments
            SET last_case_seq = GREATEST(last_case_seq, v_parsed_seq)
            WHERE id = NEW.department_id;
        END IF;
    END IF;
    RETURN NEW;
EXCEPTION WHEN invalid_text_representation THEN
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_cases_gen_code BEFORE INSERT ON public.cases
FOR EACH ROW EXECUTE FUNCTION public.fn_generate_case_code();

CREATE TRIGGER trg_cases_updated_at BEFORE UPDATE ON public.cases
FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

CREATE TRIGGER trg_judgments_updated_at BEFORE UPDATE ON public.judgments
FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

CREATE TRIGGER trg_executions_updated_at BEFORE UPDATE ON public.executions
FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.user_profiles
FOR EACH ROW EXECUTE FUNCTION public.fn_set_updated_at();

CREATE OR REPLACE FUNCTION public.fn_sync_hearing_to_case()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
    UPDATE public.cases
    SET
        next_session_date = COALESCE(NEW.next_hearing_date, NEW.hearing_date),
        last_procedure = COALESCE(NULLIF(NEW.procedure_summary, ''), last_procedure),
        current_reason = COALESCE(NULLIF(NEW.adjournment_reason, ''), current_reason),
        updated_at = NOW()
    WHERE id = NEW.case_id;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_sync_hearing AFTER INSERT OR UPDATE ON public.hearings
FOR EACH ROW EXECUTE FUNCTION public.fn_sync_hearing_to_case();

CREATE OR REPLACE FUNCTION public.fn_recalc_collections()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_exec_id UUID := COALESCE(NEW.execution_id, OLD.execution_id);
    v_total NUMERIC(15, 2);
BEGIN
    SELECT COALESCE(SUM(amount), 0) INTO v_total
    FROM public.debt_collections WHERE execution_id = v_exec_id;

    UPDATE public.executions
    SET
        collected_amount = v_total,
        execution_status = CASE
            WHEN total_due_amount > 0 AND v_total >= total_due_amount THEN 'منتهي بالتحصيل'
            ELSE execution_status
        END,
        updated_at = NOW()
    WHERE id = v_exec_id;
    RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER trg_recalc_collections AFTER INSERT OR UPDATE OR DELETE ON public.debt_collections
FOR EACH ROW EXECUTE FUNCTION public.fn_recalc_collections();

CREATE OR REPLACE FUNCTION public.fn_audit_generic()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        INSERT INTO public.audit_logs(table_name, record_id, action, changed_by, old_data)
        VALUES (TG_TABLE_NAME, OLD.id, 'DELETE', auth.uid(), to_jsonb(OLD));
        RETURN OLD;
    ELSIF TG_OP = 'UPDATE' THEN
        INSERT INTO public.audit_logs(table_name, record_id, action, changed_by, old_data, new_data)
        VALUES (TG_TABLE_NAME, NEW.id, 'UPDATE', auth.uid(), to_jsonb(OLD), to_jsonb(NEW));
        RETURN NEW;
    ELSE
        INSERT INTO public.audit_logs(table_name, record_id, action, changed_by, new_data)
        VALUES (TG_TABLE_NAME, NEW.id, 'INSERT', auth.uid(), to_jsonb(NEW));
        RETURN NEW;
    END IF;
END;
$$;

CREATE TRIGGER trg_audit_cases AFTER INSERT OR UPDATE OR DELETE ON public.cases FOR EACH ROW EXECUTE FUNCTION public.fn_audit_generic();
CREATE TRIGGER trg_audit_hearings AFTER INSERT OR UPDATE OR DELETE ON public.hearings FOR EACH ROW EXECUTE FUNCTION public.fn_audit_generic();
CREATE TRIGGER trg_audit_judgments AFTER INSERT OR UPDATE OR DELETE ON public.judgments FOR EACH ROW EXECUTE FUNCTION public.fn_audit_generic();
CREATE TRIGGER trg_audit_executions AFTER INSERT OR UPDATE OR DELETE ON public.executions FOR EACH ROW EXECUTE FUNCTION public.fn_audit_generic();
CREATE TRIGGER trg_audit_collections AFTER INSERT OR UPDATE OR DELETE ON public.debt_collections FOR EACH ROW EXECUTE FUNCTION public.fn_audit_generic();

-- Admin RPC: Link Supabase Auth User by Email
CREATE OR REPLACE FUNCTION public.admin_link_user_by_email(
    p_email TEXT,
    p_full_name VARCHAR(150),
    p_employee_no VARCHAR(30),
    p_job_title VARCHAR(120),
    p_role VARCHAR(30),
    p_sector_id INT,
    p_region_id INT,
    p_department_id INT
)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth, pg_temp AS $$
DECLARE v_uid UUID;
BEGIN
    IF public.current_user_role() <> 'super_admin' THEN
        RAISE EXCEPTION 'غير مصرح: مقصور على مدير النظام العام فقط';
    END IF;
    SELECT id INTO v_uid FROM auth.users WHERE lower(email) = lower(btrim(p_email)) LIMIT 1;
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'البريد (%) غير مسجل في Supabase Authentication.', p_email;
    END IF;
    INSERT INTO public.user_profiles (id, full_name, employee_no, job_title, role, sector_id, region_id, department_id, is_active)
    VALUES (v_uid, btrim(p_full_name), NULLIF(btrim(p_employee_no),''), NULLIF(btrim(p_job_title),''), p_role, p_sector_id, p_region_id, p_department_id, TRUE)
    ON CONFLICT (id) DO UPDATE SET
        full_name = EXCLUDED.full_name,
        employee_no = EXCLUDED.employee_no,
        job_title = EXCLUDED.job_title,
        role = EXCLUDED.role,
        sector_id = EXCLUDED.sector_id,
        region_id = EXCLUDED.region_id,
        department_id = EXCLUDED.department_id,
        is_active = TRUE,
        updated_at = NOW();
    RETURN v_uid;
END;
$$;

-- ============================================================================
-- 8. ROW-LEVEL SECURITY (RLS) + STORAGE BUCKET + GRANTS
-- ============================================================================

-- Lookups & Hierarchy: Read for all authenticated, Write for super_admin
DO $$
DECLARE tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY['sectors','regions','departments','litigation_degrees','case_types','courts','subject_categories','case_statuses']
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
        EXECUTE format('CREATE POLICY "%s_read" ON public.%I FOR SELECT TO authenticated USING (TRUE)', tbl, tbl);
        EXECUTE format('CREATE POLICY "%s_admin" ON public.%I FOR ALL TO authenticated USING (public.current_user_role() = ''super_admin'') WITH CHECK (public.current_user_role() = ''super_admin'')', tbl, tbl);
    END LOOP;
END $$;

-- user_profiles
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles_read" ON public.user_profiles FOR SELECT TO authenticated USING (
    id = auth.uid() OR public.is_hq_role() OR public.can_access_department(department_id)
);
CREATE POLICY "profiles_admin" ON public.user_profiles FOR ALL TO authenticated
USING (public.current_user_role() = 'super_admin')
WITH CHECK (public.current_user_role() = 'super_admin');

-- cases
ALTER TABLE public.cases ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cases_select" ON public.cases FOR SELECT TO authenticated USING (
    deleted_at IS NULL AND public.can_access_department(department_id)
);
CREATE POLICY "cases_insert" ON public.cases FOR INSERT TO authenticated WITH CHECK (
    public.can_write_department(department_id)
);
CREATE POLICY "cases_update" ON public.cases FOR UPDATE TO authenticated
USING (deleted_at IS NULL AND public.can_write_department(department_id))
WITH CHECK (public.can_write_department(department_id));
CREATE POLICY "cases_delete" ON public.cases FOR DELETE TO authenticated USING (
    public.current_user_role() = 'super_admin'
);

-- Child tables scoped via cases
DO $$
DECLARE tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY['hearings','case_parties','case_documents','judgments','executions']
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
        EXECUTE format('CREATE POLICY "%s_select" ON public.%I FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.cases c WHERE c.id = %I.case_id AND c.deleted_at IS NULL AND public.can_access_department(c.department_id)))', tbl, tbl, tbl);
        EXECUTE format('CREATE POLICY "%s_insert" ON public.%I FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM public.cases c WHERE c.id = %I.case_id AND c.deleted_at IS NULL AND public.can_write_department(c.department_id)))', tbl, tbl, tbl);
        EXECUTE format('CREATE POLICY "%s_update" ON public.%I FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM public.cases c WHERE c.id = %I.case_id AND c.deleted_at IS NULL AND public.can_write_department(c.department_id))) WITH CHECK (EXISTS (SELECT 1 FROM public.cases c WHERE c.id = %I.case_id AND c.deleted_at IS NULL AND public.can_write_department(c.department_id)))', tbl, tbl, tbl, tbl);
        EXECUTE format('CREATE POLICY "%s_delete" ON public.%I FOR DELETE TO authenticated USING (public.current_user_role() IN (''super_admin'',''sector_head''))', tbl, tbl);
    END LOOP;
END $$;

-- debt_collections
ALTER TABLE public.debt_collections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "collections_select" ON public.debt_collections FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.executions e JOIN public.cases c ON c.id = e.case_id WHERE e.id = debt_collections.execution_id AND c.deleted_at IS NULL AND public.can_access_department(c.department_id))
);
CREATE POLICY "collections_insert" ON public.debt_collections FOR INSERT TO authenticated WITH CHECK (
    EXISTS (SELECT 1 FROM public.executions e JOIN public.cases c ON c.id = e.case_id WHERE e.id = debt_collections.execution_id AND c.deleted_at IS NULL AND public.can_write_department(c.department_id))
);
CREATE POLICY "collections_delete" ON public.debt_collections FOR DELETE TO authenticated USING (public.current_user_role() = 'super_admin');

-- parties
ALTER TABLE public.parties ENABLE ROW LEVEL SECURITY;
CREATE POLICY "parties_select" ON public.parties FOR SELECT TO authenticated USING (
    department_id IS NULL OR public.can_access_department(department_id)
);
CREATE POLICY "parties_write" ON public.parties FOR ALL TO authenticated
USING (department_id IS NULL OR public.can_write_department(department_id))
WITH CHECK (department_id IS NULL OR public.can_write_department(department_id));

-- audit_logs (Immutable, HQ read-only)
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "audit_hq_select" ON public.audit_logs FOR SELECT TO authenticated USING (public.is_hq_role());

-- Explicit GRANTs for authenticated role
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;

-- Supabase Storage Bucket for DMS (legal-documents)
INSERT INTO storage.buckets (id, name, public)
VALUES ('legal-documents', 'legal-documents', FALSE)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "dms_auth_select" ON storage.objects;
CREATE POLICY "dms_auth_select" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'legal-documents');

DROP POLICY IF EXISTS "dms_auth_insert" ON storage.objects;
CREATE POLICY "dms_auth_insert" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'legal-documents' AND public.current_user_role() <> 'viewer');

DROP POLICY IF EXISTS "dms_auth_delete" ON storage.objects;
CREATE POLICY "dms_auth_delete" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'legal-documents' AND public.current_user_role() IN ('super_admin', 'sector_head', 'branch_manager'));

-- ============================================================================
-- 9. CLEAN SEED DATA (NATIONWIDE HIERARCHY + UNIFIED LOOKUPS — ZERO CASES)
-- ============================================================================

INSERT INTO public.sectors (code, name_ar) VALUES
    ('LEGAL-HQ', 'قطاع الشئون القانونية — المصرية للاتصالات (WE)')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.regions (sector_id, code, name_ar) VALUES
    ((SELECT id FROM public.sectors WHERE code = 'LEGAL-HQ'), 'REG-GC', 'الإدارة العامة لفروع القاهرة الكبرى'),
    ((SELECT id FROM public.sectors WHERE code = 'LEGAL-HQ'), 'REG-BA', 'الإدارة العامة لفروع بحري وإسكندرية'),
    ((SELECT id FROM public.sectors WHERE code = 'LEGAL-HQ'), 'REG-CS', 'الإدارة العامة لفروع القناة وسيناء'),
    ((SELECT id FROM public.sectors WHERE code = 'LEGAL-HQ'), 'REG-UE', 'الإدارة العامة لفروع الوجه القبلي')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.departments (region_id, code, name_ar) VALUES
    -- القاهرة الكبرى
    ((SELECT id FROM public.regions WHERE code = 'REG-GC'), 'CA', 'القاهرة'),
    ((SELECT id FROM public.regions WHERE code = 'REG-GC'), 'GZ', 'الجيزة'),
    -- بحري وإسكندرية (10 إدارات)
    ((SELECT id FROM public.regions WHERE code = 'REG-BA'), 'DK', 'الدقهلية'),
    ((SELECT id FROM public.regions WHERE code = 'REG-BA'), 'BH', 'البحيرة'),
    ((SELECT id FROM public.regions WHERE code = 'REG-BA'), 'GH', 'طنطا (الغربية)'),
    ((SELECT id FROM public.regions WHERE code = 'REG-BA'), 'MT', 'الساحل الشمالي ومطروح'),
    ((SELECT id FROM public.regions WHERE code = 'REG-BA'), 'QL', 'القليوبية'),
    ((SELECT id FROM public.regions WHERE code = 'REG-BA'), 'DM', 'دمياط'),
    ((SELECT id FROM public.regions WHERE code = 'REG-BA'), 'AX', 'الإسكندرية'),
    ((SELECT id FROM public.regions WHERE code = 'REG-BA'), 'KS', 'كفر الشيخ'),
    ((SELECT id FROM public.regions WHERE code = 'REG-BA'), 'MN', 'المنوفية'),
    ((SELECT id FROM public.regions WHERE code = 'REG-BA'), 'SH', 'الشرقية'),
    -- القناة وسيناء
    ((SELECT id FROM public.regions WHERE code = 'REG-CS'), 'IS', 'الإسماعيلية'),
    ((SELECT id FROM public.regions WHERE code = 'REG-CS'), 'PS', 'بورسعيد'),
    ((SELECT id FROM public.regions WHERE code = 'REG-CS'), 'SZ', 'السويس'),
    -- الوجه القبلي
    ((SELECT id FROM public.regions WHERE code = 'REG-UE'), 'AS', 'أسيوط'),
    ((SELECT id FROM public.regions WHERE code = 'REG-UE'), 'MN2', 'المنيا'),
    ((SELECT id FROM public.regions WHERE code = 'REG-UE'), 'SG', 'سوهاج')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.litigation_degrees (name_ar, default_appeal_days, sort_order) VALUES
    ('أول درجة - جزئي', 40, 1),
    ('أول درجة - كلي', 40, 2),
    ('أول درجة - قضاء إداري', 60, 3),
    ('استئناف', 60, 4),
    ('نقض', 0, 5),
    ('إدارية عليا', 0, 6);

INSERT INTO public.case_types (name_ar) VALUES
    ('عمالي'), ('مدني'), ('قضاء إداري'), ('اقتصادي'),
    ('تجاري'), ('جنح'), ('مستعجل'), ('تنفيذ وإشكالات');

INSERT INTO public.subject_categories (name_ar) VALUES
    ('رصيد إجازات'), ('قطع وإتلاف كابلات ومهمات'), ('حق انتفاع وريع'),
    ('علاوات ومستحقات ومعاشات'), ('فصل تعسفي وإنهاء خدمة'), ('أراضي وعقارات وإيجارات'),
    ('تعيين نسبة 5% (ذوي الهمم)'), ('أبراج ومحطات محمول'), ('قرارات إدارية وجزاءات وضرائب'),
    ('مديونيات ومطالبات وخدمات اتصالات'), ('تعويضات متنوعة'), ('أخرى / غير مصنف');

INSERT INTO public.case_statuses (name_ar, badge_color, is_closed) VALUES
    ('محجوزة للحكم', 'rose', FALSE),
    ('مكتب خبراء / مفوضين', 'amber', FALSE),
    ('مذكرات ومستندات ومرافعة', 'purple', FALSE),
    ('تحقيق وسماع شهود', 'purple', FALSE),
    ('إعلان وتصحيح شكل', 'purple', FALSE),
    ('أول جلسة / قيد التحضير', 'sky', FALSE),
    ('لم تحدد جلسة بعد', 'slate', FALSE),
    ('صدر حكم', 'emerald', FALSE),
    ('موقوفة', 'orange', FALSE),
    ('مشطوبة', 'orange', TRUE),
    ('محالة / عدم اختصاص', 'purple', FALSE),
    ('منتهية', 'emerald', TRUE),
    ('متداولة - أخرى', 'purple', FALSE);

INSERT INTO public.courts (name_ar) VALUES
    ('محكمة النقض'),
    ('المحكمة الإدارية العليا'),
    ('المحكمة الاقتصادية بالقاهرة'),
    ('المحكمة الاقتصادية بالإسكندرية'),
    ('المحكمة الاقتصادية بالمنصورة'),
    ('المحكمة الاقتصادية بطنطا'),
    ('محكمة استئناف القاهرة'),
    ('محكمة استئناف الإسكندرية'),
    ('محكمة استئناف المنصورة'),
    ('محكمة استئناف طنطا'),
    ('محكمة القضاء الإداري بالقاهرة'),
    ('محكمة القضاء الإداري بالمنصورة'),
    ('محكمة القضاء الإداري بالإسكندرية'),
    ('محكمة القضاء الإداري بطنطا'),
    ('محكمة القضاء الإداري بالبحيرة'),
    ('محكمة المنصورة الابتدائية'),
    ('محكمة الإسكندرية الابتدائية'),
    ('محكمة طنطا الابتدائية'),
    ('محكمة شمال دمنهور الابتدائية'),
    ('محكمة دمياط الابتدائية'),
    ('محكمة شبين الكوم الابتدائية'),
    ('محكمة كفر الشيخ الابتدائية'),
    ('محكمة شمال بنها الابتدائية'),
    ('محكمة جنوب الزقازيق الابتدائية'),
    ('محكمة مطروح الابتدائية')
ON CONFLICT (name_ar) DO NOTHING;

-- Auto-bootstrap Super Admin for existing Supabase Auth account
INSERT INTO public.user_profiles (id, full_name, employee_no, job_title, role, sector_id, region_id, department_id, is_active)
SELECT
    u.id,
    'محمود محمد العراقي السيد',
    'EMP-0001',
    'رئيس قسم تنفيذ الأحكام والمديونيات',
    'super_admin',
    (SELECT id FROM public.sectors WHERE code = 'LEGAL-HQ'),
    (SELECT id FROM public.regions WHERE code = 'REG-BA'),
    (SELECT id FROM public.departments WHERE code = 'DK'),
    TRUE
FROM auth.users u
WHERE lower(u.email) = 'mahmoud.eleraky@te.eg'
ON CONFLICT (id) DO UPDATE SET role = 'super_admin', is_active = TRUE;
