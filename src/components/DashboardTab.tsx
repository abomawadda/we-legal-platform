import React, { useMemo } from 'react';
import { FileText, FileSpreadsheet, CalendarDays, Clock, ArrowLeft } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import type { ExecutionRecord, JudgmentRecord, LegalCase, LookupsBundle } from '../types/legal';
import { classifyHearingDate, fmtMoney } from '../utils/legalHelpers';
import { StatCard } from './ui/Primitives';

interface DashboardTabProps {
  cases: LegalCase[];
  judgments: JudgmentRecord[];
  executions: ExecutionRecord[];
  lookups: LookupsBundle;
  scopeRegionId: number | 'ALL';
  scopeDeptId: number | 'ALL';
  onOpenExecutiveReport: () => void;
  onExportExecutiveExcel: () => void;
  onDrillDownDept: (deptId: number) => void;
  onOpenCase: (c: LegalCase) => void;
  onJumpTab: (tab: 'cases' | 'agenda' | 'judgments' | 'executions') => void;
}

const PIE_COLORS = ['#0F172A', '#334155', '#5C2D91', '#64748B', '#94A3B8', '#CBD5E1'];

export const DashboardTab: React.FC<DashboardTabProps> = ({
  cases,
  judgments,
  executions,
  lookups,
  scopeRegionId,
  scopeDeptId,
  onOpenExecutiveReport,
  onExportExecutiveExcel,
  onDrillDownDept,
  onOpenCase,
  onJumpTab,
}) => {
  const stats = useMemo(() => {
    const total = cases.length;
    const against = cases.filter((c) => c.company_role.includes('ضد الشركة')).length;
    const byCo = cases.filter((c) => c.company_role.includes('من الشركة')).length;
    const reserved = cases.filter((c) => c.status?.name_ar === 'محجوزة للحكم').length;
    const supreme = cases.filter(
      (c) => c.degree?.name_ar === 'نقض' || c.degree?.name_ar === 'إدارية عليا'
    ).length;
    const urgentHearings = cases
      .filter((c) => classifyHearingDate(c.next_session_date).type === 'urgent')
      .sort((a, b) => (a.next_session_date ?? '').localeCompare(b.next_session_date ?? ''));
    const totalClaims = cases.reduce((acc, c) => acc + (Number(c.claim_amount) || 0), 0);
    const wonJudg = judgments.filter((j) => j.outcome === 'لصالح الشركة').length;
    const winRate = judgments.length > 0 ? ((wonJudg / judgments.length) * 100).toFixed(1) : '0.0';
    const creditExecs = executions.filter((e) => e.execution_direction === 'تحصيل لصالح الشركة');
    const due = creditExecs.reduce((s, e) => s + Number(e.total_due_amount || 0), 0);
    const collected = creditExecs.reduce((s, e) => s + Number(e.collected_amount || 0), 0);
    const collRate = due > 0 ? ((collected / due) * 100).toFixed(1) : '0.0';
    return {
      total,
      against,
      byCo,
      reserved,
      supreme,
      urgentHearings,
      totalClaims,
      winRate,
      collected,
      collRate,
    };
  }, [cases, judgments, executions]);

  const visibleDepts = useMemo(() => {
    let list = lookups.departments;
    if (scopeRegionId !== 'ALL') list = list.filter((d) => d.region_id === scopeRegionId);
    if (scopeDeptId !== 'ALL') list = list.filter((d) => d.id === scopeDeptId);
    return list;
  }, [lookups.departments, scopeRegionId, scopeDeptId]);

  const deptRows = useMemo(() => {
    return visibleDepts
      .map((d) => {
        const sub = cases.filter((c) => c.department_id === d.id);
        return {
          id: d.id,
          dept: d.name_ar,
          regionName: d.region?.name_ar ?? '—',
          against: sub.filter((c) => c.company_role.includes('ضد الشركة')).length,
          byCo: sub.filter((c) => c.company_role.includes('من الشركة')).length,
          total: sub.length,
          supreme: sub.filter((c) => c.degree?.name_ar === 'نقض' || c.degree?.name_ar === 'إدارية عليا').length,
          res: sub.filter((c) => c.status?.name_ar === 'محجوزة للحكم').length,
          money: sub.reduce((s, c) => s + (Number(c.claim_amount) || 0), 0),
        };
      })
      .sort((a, b) => b.total - a.total);
  }, [cases, visibleDepts]);

  const degreeData = useMemo(
    () =>
      lookups.degrees
        .map((dg) => ({ name: dg.name_ar, value: cases.filter((c) => c.degree_id === dg.id).length }))
        .filter((x) => x.value > 0),
    [cases, lookups.degrees]
  );

  const recentCases = useMemo(() => cases.slice(0, 6), [cases]);

  return (
    <div className="space-y-6">
      {/* Calm Executive Command Strip */}
      <div className="ent-card p-4 bg-[#0F172A] text-white border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-6 text-xs">
          <div>
            <span className="text-slate-400">معدل كسب الأحكام:</span>{' '}
            <strong className="text-emerald-400 text-sm tabular-nums">{stats.winRate}%</strong>
          </div>
          <div>
            <span className="text-slate-400">المحصل بالتنفيذ:</span>{' '}
            <strong className="text-emerald-400 text-sm tabular-nums">
              {fmtMoney(stats.collected)} ج.م ({stats.collRate}%)
            </strong>
          </div>
          <div>
            <span className="text-slate-400">المطالبات المرصودة:</span>{' '}
            <strong className="text-white text-sm tabular-nums">{fmtMoney(stats.totalClaims)} ج.م</strong>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={onOpenExecutiveReport}
            className="bg-white text-[#0F172A] hover:bg-slate-100 text-xs font-bold px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>التقرير التنفيذي A4</span>
          </button>
          <button
            onClick={onExportExecutiveExcel}
            className="bg-[#5C2D91] hover:bg-[#472074] text-white text-xs font-semibold px-3.5 py-2 rounded-lg flex items-center gap-1.5 transition"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>حزمة Excel (4 شيتات)</span>
          </button>
        </div>
      </div>

      {/* Interactive KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="إجمالي القضايا المتداولة"
          value={stats.total.toLocaleString('en-US')}
          sub={`عبر ${visibleDepts.length} إدارة قانونية`}
          accent="navy"
          onClick={() => onJumpTab('cases')}
        />
        <StatCard
          label="دعاوى ضد الشركة"
          value={stats.against.toLocaleString('en-US')}
          sub={`${stats.total ? ((stats.against / stats.total) * 100).toFixed(1) : 0}% من الإجمالي`}
          accent="rose"
          onClick={() => onJumpTab('cases')}
        />
        <StatCard
          label="دعاوى من الشركة"
          value={stats.byCo.toLocaleString('en-US')}
          sub={`${stats.total ? ((stats.byCo / stats.total) * 100).toFixed(1) : 0}% من الإجمالي`}
          accent="emerald"
          onClick={() => onJumpTab('cases')}
        />
        <StatCard
          label="جلسات عاجلة (7 أيام)"
          value={stats.urgentHearings.length.toLocaleString('en-US')}
          sub="اضغط لفتح الأجندة"
          accent="purple"
          onClick={() => onJumpTab('agenda')}
        />
        <StatCard
          label="محجوزة للحكم"
          value={stats.reserved.toLocaleString('en-US')}
          sub="تتطلب متابعة لصيقة"
          accent="amber"
          onClick={() => onJumpTab('cases')}
        />
        <StatCard
          label="النقض والإدارية العليا"
          value={stats.supreme.toLocaleString('en-US')}
          sub="الطعون العليا المتداولة"
          accent="navy"
          onClick={() => onJumpTab('cases')}
        />
        <StatCard
          label="الأحكام الصادرة المسجلة"
          value={judgments.length.toLocaleString('en-US')}
          sub={`معدل الكسب: ${stats.winRate}%`}
          accent="emerald"
          onClick={() => onJumpTab('judgments')}
        />
        <StatCard
          label="ملفات التنفيذ والمديونيات"
          value={executions.length.toLocaleString('en-US')}
          sub={`نسبة التحصيل: ${stats.collRate}%`}
          accent="purple"
          onClick={() => onJumpTab('executions')}
        />
      </div>

      {/* Operational Action Tables Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Upcoming Urgent Hearings */}
        <div className="ent-card overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <CalendarDays className="w-4 h-4 text-[#5C2D91]" />
              <span>أقرب الجلسات العاجلة (خلال 7 أيام)</span>
            </h3>
            <button onClick={() => onJumpTab('agenda')} className="text-[11px] font-bold text-[#5C2D91] hover:underline flex items-center gap-1">
              <span>كل الأجندة</span>
              <ArrowLeft className="w-3 h-3" />
            </button>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {stats.urgentHearings.length === 0 ? (
              <div className="p-8 text-center text-slate-400">لا توجد جلسات عاجلة خلال 7 أيام.</div>
            ) : (
              stats.urgentHearings.slice(0, 6).map((c) => (
                <button
                  key={c.id}
                  onClick={() => onOpenCase(c)}
                  className="w-full text-right px-4 py-3 hover:bg-slate-50 flex items-center justify-between gap-3 transition"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 flex items-center gap-2">
                      <span className="text-[#5C2D91] tabular-nums">{c.case_code}</span>
                      <span className="text-slate-400">•</span>
                      <span className="truncate">{c.court?.name_ar}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {c.current_reason || c.subject_details}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-bold text-[11px] whitespace-nowrap tabular-nums">
                    {c.next_session_date}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Latest Added Cases */}
        <div className="ent-card overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-slate-700" />
              <span>آخر القضايا المسجلة والمحدثة</span>
            </h3>
            <button onClick={() => onJumpTab('cases')} className="text-[11px] font-bold text-[#5C2D91] hover:underline flex items-center gap-1">
              <span>سجل القضايا</span>
              <ArrowLeft className="w-3 h-3" />
            </button>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {recentCases.length === 0 ? (
              <div className="p-8 text-center text-slate-400">لا توجد قضايا مسجلة بعد.</div>
            ) : (
              recentCases.map((c) => (
                <button
                  key={c.id}
                  onClick={() => onOpenCase(c)}
                  className="w-full text-right px-4 py-3 hover:bg-slate-50 flex items-center justify-between gap-3 transition"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 flex items-center gap-2">
                      <span className="tabular-nums">{c.case_code}</span>
                      <span className="text-[11px] text-slate-500 font-normal">({c.department?.name_ar})</span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {c.plaintiff} ضد {c.defendant}
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-600 whitespace-nowrap">
                    {c.status?.name_ar || '—'}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Charts */}
      {cases.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="ent-card p-4 lg:col-span-2">
            <h3 className="text-xs font-bold text-slate-800 mb-3">توزيع القضايا حسب الإدارة القانونية</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={deptRows.filter((r) => r.total > 0)} margin={{ top: 8, right: 8, left: 0, bottom: 24 }}>
                  <XAxis dataKey="dept" tick={{ fontSize: 10 }} interval={0} angle={-15} textAnchor="end" />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="against" name="ضد الشركة" stackId="a" fill="#0F172A" />
                  <Bar dataKey="byCo" name="من الشركة" stackId="a" fill="#5C2D91" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="ent-card p-4">
            <h3 className="text-xs font-bold text-slate-800 mb-3">التوزيع حسب درجة التقاضي</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={degreeData} dataKey="value" nameKey="name" innerRadius={46} outerRadius={78} paddingAngle={2}>
                    {degreeData.map((_e, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Departments Summary Table */}
      <div className="ent-card overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/80">
          <h3 className="text-xs font-bold text-slate-900">
            الملخص الإحصائي للإدارات القانونية (اضغط على أي إدارة لعرض قضاياها)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="ent-table-head">
              <tr>
                <th className="py-2.5 px-3 text-right">الإدارة القانونية</th>
                <th className="py-2.5 px-3 text-right">المنطقة / الإدارة العامة</th>
                <th className="py-2.5 px-3 text-center">ضد الشركة</th>
                <th className="py-2.5 px-3 text-center">من الشركة</th>
                <th className="py-2.5 px-3 text-center">الإجمالي</th>
                <th className="py-2.5 px-3 text-center">نقض / عليا</th>
                <th className="py-2.5 px-3 text-center">محجوزة للحكم</th>
                <th className="py-2.5 px-3 text-center">المطالبات (ج.م)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white tabular-nums">
              {deptRows.map((r) => (
                <tr key={r.id} onClick={() => onDrillDownDept(r.id)} className="hover:bg-slate-50 cursor-pointer transition">
                  <td className="py-2.5 px-3 font-bold text-slate-900">{r.dept}</td>
                  <td className="py-2.5 px-3 text-slate-500">{r.regionName}</td>
                  <td className="py-2.5 px-3 text-center">{r.against}</td>
                  <td className="py-2.5 px-3 text-center">{r.byCo}</td>
                  <td className="py-2.5 px-3 text-center font-bold text-[#0F172A]">{r.total}</td>
                  <td className="py-2.5 px-3 text-center">{r.supreme}</td>
                  <td className="py-2.5 px-3 text-center font-bold text-rose-700">{r.res}</td>
                  <td className="py-2.5 px-3 text-center font-semibold">{fmtMoney(r.money)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
