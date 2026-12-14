param(
    [string]$HtmlPath = 'c:\Users\eraky\AppData\Local\Temp\MicrosoftEdgeDownloads\03bb1952-ce9f-424a-b0f0-14028fa665ca\Legal_ERP_Bahary_Alex.html',
    [string]$OutSqlPath = 'C:\Users\eraky\.gemini\antigravity\scratch\we-legal-platform\supabase\002_import_678_cases_v3.sql'
)

$ErrorActionPreference = 'Stop'

function EscSql([object]$Val) {
    if ($null -eq $Val) { return 'NULL' }
    $s = ([string]$Val).Trim()
    if ($s -eq '') { return 'NULL' }
    return "'" + ($s -replace "'", "''") + "'"
}

function ParseDateSql([object]$Val) {
    if ($null -eq $Val) { return @{ Sql = 'NULL'; Invalid = $false; Raw = '' } }
    $s = ([string]$Val).Trim()
    if ($s -eq '') { return @{ Sql = 'NULL'; Invalid = $false; Raw = '' } }
    if ($s -match '^\d{4}-\d{2}-\d{2}$') {
        $dt = [datetime]::MinValue
        if ([datetime]::TryParseExact($s, 'yyyy-MM-dd', [System.Globalization.CultureInfo]::InvariantCulture, [System.Globalization.DateTimeStyles]::None, [ref]$dt)) {
            return @{ Sql = "'$s'::DATE"; Invalid = $false; Raw = $s }
        }
    }
    return @{ Sql = 'NULL'; Invalid = $true; Raw = $s }
}

$lines = Get-Content -Path $HtmlPath -Encoding UTF8
$lookupsLine = $lines | Where-Object { $_ -match '^\s*const LOOKUPS = \{' } | Select-Object -First 1
$casesLine = $lines | Where-Object { $_ -match '^\s*const INITIAL_CASES = \[' } | Select-Object -First 1

$lookups = ($lookupsLine -replace '^\s*const LOOKUPS = ', '' -replace ';\s*$', '') | ConvertFrom-Json
$cases = ($casesLine -replace '^\s*const INITIAL_CASES = ', '' -replace ';\s*$', '') | ConvertFrom-Json

$sb = New-Object System.Text.StringBuilder
[void]$sb.AppendLine('-- ============================================================================')
[void]$sb.AppendLine("-- 002_import_678_cases_v3.sql — دمج الـ $($cases.Count) قضية و$($lookups.courts.Count) محكمة موحدة")
[void]$sb.AppendLine('-- Compatible with Clean Enterprise Schema v3.0 (we-legal-platform)')
[void]$sb.AppendLine('-- Safe & Idempotent: ON CONFLICT DO NOTHING | Keeps audit_logs clean')
[void]$sb.AppendLine('-- ============================================================================')
[void]$sb.AppendLine('')
[void]$sb.AppendLine('BEGIN;')
[void]$sb.AppendLine('')
[void]$sb.AppendLine('-- 1. Ensure all 72 unified courts exist before linking foreign keys')
foreach ($ct in $lookups.courts) {
    [void]$sb.AppendLine("INSERT INTO public.courts (name_ar) VALUES ($(EscSql $ct)) ON CONFLICT (name_ar) DO NOTHING;")
}
[void]$sb.AppendLine('')
[void]$sb.AppendLine('-- 2. Temporarily disable audit & sync triggers during bulk migration')
[void]$sb.AppendLine('ALTER TABLE public.cases DISABLE TRIGGER trg_audit_cases;')
[void]$sb.AppendLine('ALTER TABLE public.hearings DISABLE TRIGGER trg_audit_hearings;')
[void]$sb.AppendLine('ALTER TABLE public.hearings DISABLE TRIGGER trg_sync_hearing;')
[void]$sb.AppendLine('')
[void]$sb.AppendLine("-- 3. Import all $($cases.Count) verified cases with unified codes")

foreach ($c in $cases) {
    $dateInfo = ParseDateSql $c.sessionDate
    $auditNote = [string]$c.auditNote
    if ($dateInfo.Invalid) {
        if ($auditNote) { $auditNote += ' | ' }
        $auditNote += "تاريخ غير صالح بالملف الأصلي: $($dateInfo.Raw)"
    }

    $claimSql = '0'
    if ($null -ne $c.claimAmount -and ([string]$c.claimAmount).Trim() -ne '') {
        $num = [double]$c.claimAmount
        if ($num -ge 0) { $claimSql = $num.ToString([System.Globalization.CultureInfo]::InvariantCulture) }
    }

    $yearSys = ([string]$c.yearSystem).Trim()
    if ($yearSys -notin @('سنة ميلادية', 'سنة قضائية', 'غير محدد')) { $yearSys = 'غير محدد' }

    $roleStr = ([string]$c.role).Trim()
    if ($roleStr -notin @('مدعى عليها / مطعون ضدها (ضد الشركة)', 'مدعية / طاعنة (من الشركة)', 'أخرى')) { $roleStr = 'أخرى' }

    $sql = @"
INSERT INTO public.cases (
    case_code, department_id, company_role, case_no, case_year, year_system,
    degree_id, case_type_id, court_id, subject_category_id, subject_details,
    claim_amount, plaintiff, defendant, related_case_ref, status_id,
    last_procedure, current_reason, next_session_date, audit_note, raw_legacy_text
) VALUES (
    $(EscSql $c.id),
    (SELECT id FROM public.departments WHERE name_ar = $(EscSql $c.dept)),
    $(EscSql $roleStr),
    $(EscSql $c.caseNo),
    $(EscSql $c.year),
    $(EscSql $yearSys),
    (SELECT id FROM public.litigation_degrees WHERE name_ar = $(EscSql $c.degree)),
    (SELECT id FROM public.case_types WHERE name_ar = $(EscSql $c.caseType)),
    (SELECT id FROM public.courts WHERE name_ar = $(EscSql $c.court)),
    (SELECT id FROM public.subject_categories WHERE name_ar = $(EscSql $c.subjectCat)),
    $(EscSql $c.subject),
    $claimSql,
    $(EscSql $c.plaintiff),
    $(EscSql $c.defendant),
    $(EscSql $c.relatedCase),
    (SELECT id FROM public.case_statuses WHERE name_ar = $(EscSql $c.status)),
    $(EscSql $c.procedures),
    $(EscSql $c.reason),
    $($dateInfo.Sql),
    $(EscSql $auditNote),
    $(EscSql $c.rawInfo)
) ON CONFLICT (case_code) DO NOTHING;
"@
    [void]$sb.AppendLine($sql)
}

[void]$sb.AppendLine('')
[void]$sb.AppendLine('-- 4. Seed initial historical hearings for all cases with valid next_session_date')
[void]$sb.AppendLine(@"
INSERT INTO public.hearings (case_id, hearing_date, procedure_summary, adjournment_reason)
SELECT c.id, c.next_session_date, c.last_procedure, c.current_reason
FROM public.cases c
WHERE c.deleted_at IS NULL
  AND c.next_session_date IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM public.hearings h
      WHERE h.case_id = c.id AND h.hearing_date = c.next_session_date
  );
"@)

[void]$sb.AppendLine('')
[void]$sb.AppendLine('-- 5. Re-enable triggers')
[void]$sb.AppendLine('ALTER TABLE public.cases ENABLE TRIGGER trg_audit_cases;')
[void]$sb.AppendLine('ALTER TABLE public.hearings ENABLE TRIGGER trg_audit_hearings;')
[void]$sb.AppendLine('ALTER TABLE public.hearings ENABLE TRIGGER trg_sync_hearing;')
[void]$sb.AppendLine('')
[void]$sb.AppendLine('COMMIT;')

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($OutSqlPath, $sb.ToString(), $utf8NoBom)

Write-Output "SUCCESS: Generated v3 migration -> $OutSqlPath"
Write-Output "Courts ensured: $($lookups.courts.Count) | Cases imported: $($cases.Count)"
