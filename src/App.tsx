import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Scale,
  CalendarDays,
  Gavel,
  Banknote,
  Users,
  ShieldCheck,
  Settings,
  FileBarChart2,
  Plus,
  Download,
  LogOut,
  Menu,
  RefreshCw,
  Search,
  Bell,
  PanelRightClose,
  PanelRightOpen,
  ChevronLeft,
} from 'lucide-react';
import { useAuth } from './contexts/AuthContext';
import { useFeedback } from './contexts/FeedbackContext';
import { LoginScreen } from './components/LoginScreen';
import { WeLogo } from './components/WeLogo';
import { DashboardTab } from './components/DashboardTab';
import { CasesTab } from './components/CasesTab';
import { CaseProfilePage } from './components/CaseProfilePage';
import { AgendaTab } from './components/AgendaTab';
import { JudgmentsTab } from './components/JudgmentsTab';
import { ExecutionsTab } from './components/ExecutionsTab';
import { UsersLawyersTab } from './components/UsersLawyersTab';
import { ReportsTab } from './components/ReportsTab';
import { AuditTab } from './components/AuditTab';
import { MasterAdminTab } from './components/MasterAdminTab';
import { CaseFormModal } from './components/CaseFormModal';
import { ExecutiveReportModal } from './components/ExecutiveReportModal';
import { GlobalSearchModal } from './components/layout/GlobalSearchModal';
import { NotificationsDrawer } from './components/layout/NotificationsDrawer';
import {
  fetchAllCases,
  fetchExecutions,
  fetchJudgments,
  fetchLookups,
  fetchRecentAuditLogs,
  fetchUserProfiles,
  saveCase,
  softDeleteCase,
} from './services/legalService';
import type {
  AuditLogRecord,
  ExecutionRecord,
  JudgmentRecord,
  LegalCase,
  LookupsBundle,
  UserProfile,
} from './types/legal';
import { ROLE_LABELS } from './types/legal';
import {
  classifyHearingDate,
  computeLiveAudits,
  exportCasesToExcel,
  exportExecutiveWorkbook,
} from './utils/legalHelpers';

type TabKey =
  | 'dashboard'
  | 'cases'
  | 'agenda'
  | 'judgments'
  | 'executions'
  | 'reports'
  | 'lawyers'
  | 'admin'
  | 'audit';

export const App: React.FC = () => {
  const { user, profile, profileError, loading: authLoading, isHQ, isSuperAdmin, canWrite, canDelete, signOut } = useAuth();
  const { toast, confirm } = useFeedback();

  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [selectedProfileCaseId, setSelectedProfileCaseId] = useState<string | null>(null);
  const [sidebarCompact, setSidebarCompact] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const [scopeRegionId, setScopeRegionId] = useState<number | 'ALL'>('ALL');
  const [scopeDeptId, setScopeDeptId] = useState<number | 'ALL'>('ALL');

  const [lookups, setLookups] = useState<LookupsBundle>({
    sectors: [],
    regions: [],
    departments: [],
    degrees: [],
    caseTypes: [],
    courts: [],
    subjectCategories: [],
    statuses: [],
  });
  const [allCases, setAllCases] = useState<LegalCase[]>([]);
  const [filteredForExport, setFilteredForExport] = useState<LegalCase[]>([]);
  const [judgments, setJudgments] = useState<JudgmentRecord[]>([]);
  const [executions, setExecutions] = useState<ExecutionRecord[]>([]);
  const [userProfiles, setUserProfiles] = useState<UserProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [lawyerFilterJump, setLawyerFilterJump] = useState('');
  const [dataLoading, setDataLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingCase, setEditingCase] = useState<LegalCase | null>(null);
  const [parentSeedCase, setParentSeedCase] = useState<LegalCase | null>(null);
  const [seedExecJudgment, setSeedExecJudgment] = useState<JudgmentRecord | null>(null);
  const [execReportOpen, setExecReportOpen] = useState(false);

  // Ctrl+K Global Search shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGlobalSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const loadAllData = useCallback(async () => {
    if (!user) return;
    setDataLoading(true);
    setLoadError(null);
    const errors: string[] = [];

    const [lkRes, csRes, jdRes, exRes, upRes] = await Promise.allSettled([
      fetchLookups(),
      fetchAllCases(),
      fetchJudgments(),
      fetchExecutions(),
      fetchUserProfiles(),
    ]);

    if (lkRes.status === 'fulfilled') setLookups(lkRes.value);
    else errors.push(`القوائم: ${(lkRes.reason as Error).message}`);

    if (csRes.status === 'fulfilled') {
      setAllCases(csRes.value);
      setFilteredForExport(csRes.value);
    } else errors.push(`القضايا: ${(csRes.reason as Error).message}`);

    if (jdRes.status === 'fulfilled') setJudgments(jdRes.value);
    else errors.push(`الأحكام: ${(jdRes.reason as Error).message}`);

    if (exRes.status === 'fulfilled') setExecutions(exRes.value);
    else errors.push(`التنفيذ: ${(exRes.reason as Error).message}`);

    if (upRes.status === 'fulfilled') setUserProfiles(upRes.value);
    else errors.push(`المستخدمون: ${(upRes.reason as Error).message}`);

    if (isHQ) setAuditLogs(await fetchRecentAuditLogs());
    if (errors.length > 0) setLoadError(errors.join(' | '));
    setDataLoading(false);
  }, [user, isHQ]);

  useEffect(() => {
    if (user && profile) {
      if (!isHQ) {
        if (profile.role === 'region_manager' && profile.region_id) setScopeRegionId(profile.region_id);
        else if (profile.department_id) setScopeDeptId(profile.department_id);
      }
      loadAllData();
    }
  }, [user, profile, isHQ, loadAllData]);

  const scopedCases = useMemo(() => {
    let list = allCases;
    if (scopeRegionId !== 'ALL') list = list.filter((c) => c.department?.region_id === scopeRegionId);
    if (scopeDeptId !== 'ALL') list = list.filter((c) => c.department_id === scopeDeptId);
    return list;
  }, [allCases, scopeRegionId, scopeDeptId]);

  const selectedProfileCase = useMemo(
    () => (selectedProfileCaseId ? allCases.find((c) => c.id === selectedProfileCaseId) ?? null : null),
    [allCases, selectedProfileCaseId]
  );

  const deptsInSelectedRegion = useMemo(
    () =>
      scopeRegionId === 'ALL'
        ? lookups.departments
        : lookups.departments.filter((d) => d.region_id === scopeRegionId),
    [lookups.departments, scopeRegionId]
  );

  const urgentCount = useMemo(
    () => scopedCases.filter((c) => classifyHearingDate(c.next_session_date).type === 'urgent').length,
    [scopedCases]
  );
  const auditCount = useMemo(() => computeLiveAudits(scopedCases).length, [scopedCases]);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#0F172A] text-white flex flex-col items-center justify-center gap-4">
        <WeLogo size="lg" />
        <p className="text-sm font-semibold text-slate-300">جاري تحميل المنظومة القضائية...</p>
      </div>
    );
  }

  if (!user) return <LoginScreen />;

  const tabMeta: Record<TabKey, { title: string; group: string }> = {
    dashboard: { title: 'لوحة التحكم التنفيذية', group: 'القيادة والتقارير' },
    reports: { title: 'مركز التقارير والتحليلات', group: 'القيادة والتقارير' },
    cases: { title: 'سجل القضايا الموحد', group: 'الدورة القضائية' },
    agenda: { title: 'أجندة الجلسات والتنبيهات', group: 'الدورة القضائية' },
    judgments: { title: 'الأحكام ومواعيد الطعن', group: 'الدورة القضائية' },
    executions: { title: 'تنفيذ الأحكام والمديونيات', group: 'التنفيذ والتحصيل' },
    lawyers: { title: 'المحامون والمستخدمون', group: 'الإدارة والحوكمة' },
    admin: { title: 'الهيكل واستيراد البيانات', group: 'الإدارة والحوكمة' },
    audit: { title: 'تدقيق الجودة والسجل', group: 'الإدارة والحوكمة' },
  };

  const navGroups: Array<{
    group: string;
    items: Array<{ key: TabKey; label: string; icon: React.ReactNode; badge?: number; badgeCls?: string }>;
  }> = [
    {
      group: 'القيادة والتقارير',
      items: [
        { key: 'dashboard', label: 'لوحة التحكم', icon: <BarChart3 className="w-4 h-4" /> },
        { key: 'reports', label: 'التقارير المتقدمة', icon: <FileBarChart2 className="w-4 h-4" /> },
      ],
    },
    {
      group: 'الدورة القضائية',
      items: [
        { key: 'cases', label: 'سجل القضايا', icon: <Scale className="w-4 h-4" />, badge: scopedCases.length, badgeCls: 'bg-slate-700 text-slate-200' },
        { key: 'agenda', label: 'أجندة الجلسات', icon: <CalendarDays className="w-4 h-4" />, badge: urgentCount || undefined, badgeCls: 'bg-rose-600 text-white' },
        { key: 'judgments', label: 'الأحكام والطعن', icon: <Gavel className="w-4 h-4" />, badge: judgments.length || undefined, badgeCls: 'bg-slate-700 text-slate-200' },
      ],
    },
    {
      group: 'التنفيذ والتحصيل',
      items: [
        { key: 'executions', label: 'التنفيذ والمديونيات', icon: <Banknote className="w-4 h-4" />, badge: executions.length || undefined, badgeCls: 'bg-emerald-600 text-white' },
      ],
    },
    {
      group: 'الإدارة والحوكمة',
      items: [
        { key: 'lawyers', label: 'المحامون والمستخدمون', icon: <Users className="w-4 h-4" /> },
        { key: 'admin', label: 'الهيكل واستيراد Excel', icon: <Settings className="w-4 h-4" /> },
        { key: 'audit', label: 'تدقيق الجودة والسجل', icon: <ShieldCheck className="w-4 h-4" />, badge: auditCount || undefined, badgeCls: 'bg-amber-500 text-slate-950' },
      ],
    },
  ];

  const defaultDeptId =
    scopeDeptId !== 'ALL' ? scopeDeptId : profile?.department_id || lookups.departments[0]?.id || 1;

  const currentScopeLabel =
    scopeDeptId !== 'ALL'
      ? `إدارة ${lookups.departments.find((d) => d.id === scopeDeptId)?.name_ar ?? ''}`
      : scopeRegionId !== 'ALL'
      ? lookups.regions.find((r) => r.id === scopeRegionId)?.name_ar ?? 'المنطقة المحددة'
      : 'قطاع الشئون القانونية — مستوى الجمهورية';

  const openCaseProfile = (c: LegalCase) => {
    setSelectedProfileCaseId(c.id);
    setActiveTab('cases');
  };

  const navigateTab = (tab: TabKey) => {
    setSelectedProfileCaseId(null);
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F8FAFC] pb-16 lg:pb-0">
      {/* Mobile Backdrop */}
      {mobileNavOpen && (
        <div
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-30 lg:hidden animate-fade-in"
        />
      )}

      {/* Collapsible Enterprise Navy Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 right-0 bg-[#0F172A] text-slate-100 flex-shrink-0 flex flex-col border-l border-slate-800 z-40 transition-all duration-200 ${
          sidebarCompact ? 'lg:w-[74px]' : 'lg:w-64'
        } w-72 ${mobileNavOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand & Collapse Toggle */}
        <div className="h-16 px-4 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <WeLogo size="sm" />
            {!sidebarCompact && (
              <div className="min-w-0">
                <div className="font-bold text-sm text-white truncate">الشئون القانونية</div>
                <div className="text-[10px] text-slate-400 truncate">المصرية للاتصالات WE</div>
              </div>
            )}
          </div>
          <button
            onClick={() => setSidebarCompact((v) => !v)}
            title={sidebarCompact ? 'توسيع القائمة' : 'طي القائمة'}
            className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            {sidebarCompact ? <PanelRightOpen className="w-4 h-4" /> : <PanelRightClose className="w-4 h-4" />}
          </button>
        </div>

        {/* Hierarchical Scope Selector (Hidden in Compact Mode) */}
        {!sidebarCompact && isHQ && (
          <div className="p-3 border-b border-slate-800 space-y-1.5 bg-slate-900/60">
            <select
              value={scopeRegionId}
              onChange={(e) => {
                setScopeRegionId(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value));
                setScopeDeptId('ALL');
              }}
              className="w-full bg-slate-800/90 border border-slate-700 text-slate-100 text-[11px] font-semibold rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[#5C2D91]"
            >
              <option value="ALL">كل المناطق ({lookups.regions.length})</option>
              {lookups.regions.map((r) => <option key={r.id} value={r.id}>{r.name_ar}</option>)}
            </select>
            <select
              value={scopeDeptId}
              onChange={(e) => setScopeDeptId(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}
              className="w-full bg-slate-800/90 border border-slate-700 text-slate-100 text-[11px] font-semibold rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[#5C2D91]"
            >
              <option value="ALL">كل الإدارات ({deptsInSelectedRegion.length})</option>
              {deptsInSelectedRegion.map((d) => <option key={d.id} value={d.id}>إدارة {d.name_ar}</option>)}
            </select>
          </div>
        )}

        {/* Grouped Navigation */}
        <nav className="flex-1 p-2.5 space-y-4 overflow-y-auto">
          {navGroups.map((g) => (
            <div key={g.group} className="space-y-1">
              {!sidebarCompact && (
                <div className="px-2.5 text-[10px] font-bold text-slate-500">{g.group}</div>
              )}
              {g.items.map((item) => {
                const isActive = activeTab === item.key && !selectedProfileCase;
                return (
                  <button
                    key={item.key}
                    title={sidebarCompact ? item.label : undefined}
                    onClick={() => navigateTab(item.key)}
                    className={`w-full flex items-center ${
                      sidebarCompact ? 'justify-center px-2' : 'justify-between px-3'
                    } py-2.5 rounded-lg text-xs font-semibold transition ${
                      isActive
                        ? 'bg-[#5C2D91] text-white shadow-sm'
                        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      {item.icon}
                      {!sidebarCompact && <span className="truncate">{item.label}</span>}
                    </span>
                    {!sidebarCompact && item.badge !== undefined && (
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-bold tabular-nums ${item.badgeCls}`}>
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* User Footer */}
        <div className="p-3 border-t border-slate-800 space-y-2">
          {!sidebarCompact && (
            <div className="px-1">
              <div className="text-xs font-bold text-white truncate">{profile?.full_name || user.email}</div>
              <div className="text-[10px] text-slate-400 truncate">
                {profile ? ROLE_LABELS[profile.role] : 'غير مربوط بملف موظف'}
              </div>
            </div>
          )}
          <button
            onClick={signOut}
            title="تسجيل الخروج"
            className="w-full py-2 rounded-lg bg-slate-800 hover:bg-rose-600/90 text-slate-200 hover:text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            {!sidebarCompact && <span>تسجيل الخروج</span>}
          </button>
        </div>
      </aside>

      {/* Main Enterprise Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Enterprise Header with Breadcrumbs, Global Search (Ctrl+K) & Notifications */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-3 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-[#0F172A] text-white"
              aria-label="فتح القائمة"
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Breadcrumbs */}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
                <span className="hidden sm:inline">{tabMeta[activeTab].group}</span>
                <ChevronLeft className="w-3 h-3 hidden sm:inline" />
                <button
                  onClick={() => setSelectedProfileCaseId(null)}
                  className={selectedProfileCase ? 'hover:text-slate-700' : 'text-slate-600 font-semibold'}
                >
                  {tabMeta[activeTab].title}
                </button>
                {selectedProfileCase && (
                  <>
                    <ChevronLeft className="w-3 h-3" />
                    <span className="text-[#5C2D91] font-bold tabular-nums">{selectedProfileCase.case_code}</span>
                  </>
                )}
              </div>
              <h1 className="text-sm lg:text-base font-bold text-slate-900 truncate">
                {selectedProfileCase
                  ? `ملف القضية ${selectedProfileCase.case_code}`
                  : tabMeta[activeTab].title}
              </h1>
            </div>
          </div>

          {/* Center Global Search Trigger */}
          <button
            onClick={() => setGlobalSearchOpen(true)}
            className="hidden md:flex items-center justify-between gap-4 w-72 lg:w-96 px-3.5 py-2 rounded-lg bg-slate-100/90 hover:bg-slate-200/70 border border-slate-200 text-xs text-slate-500 transition"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <span>بحث شامل في القضايا والأحكام والخصوم...</span>
            </span>
            <kbd className="px-1.5 py-0.5 text-[10px] font-bold bg-white border border-slate-200 rounded text-slate-500">
              Ctrl+K
            </kbd>
          </button>

          {/* Right Quick Controls */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setGlobalSearchOpen(true)}
              className="md:hidden p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
              title="بحث شامل"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              onClick={() => setNotifOpen(true)}
              className="relative p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
              title="مركز التنبيهات"
            >
              <Bell className="w-4 h-4" />
              {(urgentCount > 0 || auditCount > 0) && (
                <span className="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                  {Math.min(99, urgentCount + auditCount)}
                </span>
              )}
            </button>

            <button
              onClick={loadAllData}
              disabled={dataLoading}
              className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
              title="تحديث البيانات"
            >
              <RefreshCw className={`w-4 h-4 ${dataLoading ? 'animate-spin' : ''}`} />
            </button>

            {canWrite && (
              <button
                onClick={() => {
                  setEditingCase(null);
                  setParentSeedCase(null);
                  setFormModalOpen(true);
                }}
                className="ent-btn-brand"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">قضية جديدة</span>
              </button>
            )}

            <button
              onClick={() => exportCasesToExcel(activeTab === 'cases' ? filteredForExport : scopedCases, 'WE')}
              className="hidden xl:inline-flex ent-btn-secondary"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
          </div>
        </header>

        {/* Main Content Surface */}
        <main className="p-4 lg:p-6 flex-1 overflow-x-hidden space-y-4">
          {!profile && (
            <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-xl p-4 text-xs font-bold space-y-1">
              <div>حسابك ({user.email}) بانتظار تنفيذ سكربت التأسيس <code>001_clean_schema_v3.sql</code> في Supabase.</div>
              {profileError && <div className="text-rose-700 font-mono text-[11px]" dir="ltr">{profileError}</div>}
            </div>
          )}
          {loadError && (
            <div className="bg-rose-50 border border-rose-300 text-rose-800 rounded-xl p-4 text-xs font-bold">
              خطأ في جلب البيانات: {loadError}
            </div>
          )}

          {selectedProfileCase ? (
            <CaseProfilePage
              caseItem={selectedProfileCase}
              allCases={allCases}
              judgments={judgments}
              executions={executions}
              profiles={userProfiles}
              lookups={lookups}
              canWrite={canWrite}
              userId={user.id}
              onBack={() => setSelectedProfileCaseId(null)}
              onEditCase={(c) => {
                setEditingCase(c);
                setFormModalOpen(true);
              }}
              onSelectLinkedCase={(c) => setSelectedProfileCaseId(c.id)}
              onCreateChildAppeal={(parentCase) => {
                setEditingCase(null);
                setParentSeedCase(parentCase);
                setFormModalOpen(true);
              }}
              onStartExecutionFromJudgment={(j) => {
                setSelectedProfileCaseId(null);
                setSeedExecJudgment(j);
                setActiveTab('executions');
              }}
              onJumpJudgments={() => navigateTab('judgments')}
              onJumpExecutions={() => navigateTab('executions')}
              onRefreshAll={loadAllData}
            />
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardTab
                  cases={scopedCases}
                  judgments={judgments}
                  executions={executions}
                  lookups={lookups}
                  scopeRegionId={scopeRegionId}
                  scopeDeptId={scopeDeptId}
                  onOpenExecutiveReport={() => setExecReportOpen(true)}
                  onExportExecutiveExcel={() =>
                    exportExecutiveWorkbook({
                      scopeLabel: currentScopeLabel,
                      cases: scopedCases,
                      judgments,
                      executions,
                    })
                  }
                  onDrillDownDept={(deptId) => {
                    if (isHQ) setScopeDeptId(deptId);
                    navigateTab('cases');
                  }}
                  onOpenCase={openCaseProfile}
                  onJumpTab={(t) => navigateTab(t)}
                />
              )}

              {activeTab === 'cases' && (
                <CasesTab
                  key={lawyerFilterJump || 'all'}
                  cases={scopedCases}
                  lookups={lookups}
                  lawyers={userProfiles}
                  initialLawyerFilter={lawyerFilterJump}
                  canWrite={canWrite}
                  canDelete={canDelete}
                  onEdit={(c) => {
                    setEditingCase(c);
                    setFormModalOpen(true);
                  }}
                  onOpenProfile={openCaseProfile}
                  onDelete={async (c) => {
                    const ok = await confirm({
                      title: `أرشفة وحذف القضية ${c.case_code}`,
                      message: `هل أنت متأكد من حذف القضية رقم ${c.case_no || '—'} لسنة ${c.case_year || '—'}؟ سيتم نقلها للأرشفة المحمية (Soft Delete) وتسجيل الحركة في سجل التدقيق.`,
                      confirmLabel: 'تأكيد الحذف الآمن',
                      variant: 'danger',
                    });
                    if (!ok) return;
                    await softDeleteCase(c.id);
                    await loadAllData();
                    toast.info('تم حذف القضية بنجاح', `كود القضية: ${c.case_code}`);
                  }}
                  onRefresh={loadAllData}
                  onFilteredChange={setFilteredForExport}
                />
              )}

              {activeTab === 'agenda' && (
                <AgendaTab cases={scopedCases} lookups={lookups} canWrite={canWrite} userId={user.id} onRefresh={loadAllData} />
              )}

              {activeTab === 'judgments' && (
                <JudgmentsTab
                  judgments={judgments}
                  cases={scopedCases}
                  canWrite={canWrite}
                  userId={user.id}
                  onStartExecutionFromJudgment={(j) => {
                    setSeedExecJudgment(j);
                    navigateTab('executions');
                  }}
                  onRefresh={loadAllData}
                />
              )}

              {activeTab === 'executions' && (
                <ExecutionsTab
                  executions={executions}
                  cases={scopedCases}
                  seedFromJudgment={seedExecJudgment}
                  onClearSeedJudgment={() => setSeedExecJudgment(null)}
                  canWrite={canWrite}
                  userId={user.id}
                  onRefresh={loadAllData}
                />
              )}

              {activeTab === 'reports' && (
                <ReportsTab
                  scopeLabel={currentScopeLabel}
                  cases={scopedCases}
                  judgments={judgments}
                  executions={executions}
                  profiles={userProfiles}
                  lookups={lookups}
                  onOpenCase={openCaseProfile}
                  onOpenExecutiveModal={() => setExecReportOpen(true)}
                />
              )}

              {activeTab === 'lawyers' && (
                <UsersLawyersTab
                  profiles={userProfiles}
                  cases={scopedCases}
                  lookups={lookups}
                  currentUserRole={profile?.role}
                  onViewLawyerCases={(id) => {
                    setLawyerFilterJump(id);
                    navigateTab('cases');
                  }}
                  onRefresh={loadAllData}
                />
              )}

              {activeTab === 'admin' && (
                <MasterAdminTab lookups={lookups} isSuperAdmin={isSuperAdmin} userId={user.id} onRefresh={loadAllData} />
              )}

              {activeTab === 'audit' && (
                <AuditTab
                  cases={scopedCases}
                  auditLogs={auditLogs}
                  isHQ={isHQ}
                  canWrite={canWrite}
                  onFixCase={(c) => {
                    setEditingCase(c);
                    setFormModalOpen(true);
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Modals & Drawers */}
      <CaseFormModal
        open={formModalOpen}
        editingCase={editingCase}
        parentSeedCase={parentSeedCase}
        allCases={allCases}
        lookups={lookups}
        lawyers={userProfiles}
        defaultDeptId={defaultDeptId}
        userId={user.id}
        onClose={() => {
          setFormModalOpen(false);
          setParentSeedCase(null);
        }}
        onSave={async (payload, editingId) => {
          await saveCase(payload, editingId);
          await loadAllData();
        }}
      />

      <ExecutiveReportModal
        open={execReportOpen}
        scopeLabel={currentScopeLabel}
        cases={scopedCases}
        judgments={judgments}
        executions={executions}
        profiles={userProfiles}
        lookups={lookups}
        onClose={() => setExecReportOpen(false)}
      />

      <GlobalSearchModal
        open={globalSearchOpen}
        cases={scopedCases}
        judgments={judgments}
        executions={executions}
        profiles={userProfiles}
        onClose={() => setGlobalSearchOpen(false)}
        onSelectCase={openCaseProfile}
        onJumpJudgments={() => navigateTab('judgments')}
        onJumpExecutions={() => navigateTab('executions')}
        onSelectLawyer={(id) => {
          setLawyerFilterJump(id);
          navigateTab('cases');
        }}
      />

      <NotificationsDrawer
        open={notifOpen}
        cases={scopedCases}
        judgments={judgments}
        onClose={() => setNotifOpen(false)}
        onOpenCase={openCaseProfile}
        onJumpJudgments={() => navigateTab('judgments')}
        onJumpAudit={() => navigateTab('audit')}
      />

      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 z-30 lg:hidden grid grid-cols-5 px-1 py-1.5 shadow-lg no-print">
        {(
          [
            { key: 'dashboard', label: 'الرئيسية', icon: <BarChart3 className="w-4 h-4" /> },
            { key: 'cases', label: 'القضايا', icon: <Scale className="w-4 h-4" /> },
            { key: 'agenda', label: 'الجلسات', icon: <CalendarDays className="w-4 h-4" /> },
            { key: 'judgments', label: 'الأحكام', icon: <Gavel className="w-4 h-4" /> },
            { key: 'reports', label: 'التقارير', icon: <FileBarChart2 className="w-4 h-4" /> },
          ] as Array<{ key: TabKey; label: string; icon: React.ReactNode }>
        ).map((m) => (
          <button
            key={m.key}
            onClick={() => navigateTab(m.key)}
            className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-lg text-[10px] font-bold transition ${
              activeTab === m.key && !selectedProfileCase ? 'text-[#5C2D91] bg-slate-100' : 'text-slate-500'
            }`}
          >
            {m.icon}
            <span>{m.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
};

export default App;
