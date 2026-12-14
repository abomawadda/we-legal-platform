import React, { useMemo } from 'react';
import { Bell, CalendarDays, Gavel, ShieldAlert, X, ArrowLeft } from 'lucide-react';
import type { JudgmentRecord, LegalCase } from '../../types/legal';
import { classifyHearingDate, computeLiveAudits } from '../../utils/legalHelpers';

interface NotificationsDrawerProps {
  open: boolean;
  cases: LegalCase[];
  judgments: JudgmentRecord[];
  onClose: () => void;
  onOpenCase: (c: LegalCase) => void;
  onJumpJudgments: () => void;
  onJumpAudit: () => void;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  open,
  cases,
  judgments,
  onClose,
  onOpenCase,
  onJumpJudgments,
  onJumpAudit,
}) => {
  const alerts = useMemo(() => {
    const urgentHearings = cases
      .filter((c) => classifyHearingDate(c.next_session_date).type === 'urgent')
      .sort((a, b) => (a.next_session_date ?? '').localeCompare(b.next_session_date ?? ''))
      .slice(0, 12);

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const criticalAppeals = judgments.filter((j) => {
      if (j.appeal_action !== 'قيد الدراسة') return false;
      const d = new Date(`${j.appeal_deadline}T00:00:00`);
      const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
      return diff <= 15;
    });

    const auditCount = computeLiveAudits(cases).length;
    return { urgentHearings, criticalAppeals, auditCount };
  }, [cases, judgments]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs z-[90] flex justify-end animate-fade-in no-print"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white h-full shadow-2xl border-r border-slate-200 flex flex-col"
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#0F172A]" />
            <h3 className="font-bold text-sm text-slate-900">مركز التنبيهات والمواعيد الحتمية</h3>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-200/70 text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
          {/* Critical Appeal Deadlines */}
          <div className="space-y-2">
            <div className="font-bold text-rose-700 flex items-center gap-1.5">
              <Gavel className="w-3.5 h-3.5" />
              <span>مواعيد طعن حرجة ≤ 15 يومًا ({alerts.criticalAppeals.length})</span>
            </div>
            {alerts.criticalAppeals.length === 0 ? (
              <div className="text-[11px] text-slate-400 bg-slate-50 rounded-lg p-3">
                لا توجد مواعيد طعن حرجة حاليًا.
              </div>
            ) : (
              alerts.criticalAppeals.map((j) => (
                <button
                  key={j.id}
                  onClick={() => {
                    onJumpJudgments();
                    onClose();
                  }}
                  className="w-full text-right p-3 rounded-xl border border-rose-200 bg-rose-50/50 hover:bg-rose-50 flex items-center justify-between gap-2 transition"
                >
                  <div>
                    <div className="font-bold text-rose-900">{j.case?.case_code} — {j.outcome}</div>
                    <div className="text-[11px] text-rose-700 mt-0.5 tabular-nums">
                      آخر موعد للطعن: {j.appeal_deadline}
                    </div>
                  </div>
                  <ArrowLeft className="w-4 h-4 text-rose-500" />
                </button>
              ))
            )}
          </div>

          {/* Urgent Hearings */}
          <div className="space-y-2">
            <div className="font-bold text-slate-800 flex items-center gap-1.5">
              <CalendarDays className="w-3.5 h-3.5 text-[#5C2D91]" />
              <span>جلسات عاجلة خلال 7 أيام ({alerts.urgentHearings.length})</span>
            </div>
            {alerts.urgentHearings.length === 0 ? (
              <div className="text-[11px] text-slate-400 bg-slate-50 rounded-lg p-3">
                لا توجد جلسات عاجلة خلال الأيام السبعة القادمة.
              </div>
            ) : (
              alerts.urgentHearings.map((c) => (
                <button
                  key={c.id}
                  onClick={() => {
                    onOpenCase(c);
                    onClose();
                  }}
                  className="w-full text-right p-3 rounded-xl border border-slate-200 hover:border-slate-300 hover:bg-slate-50 flex items-center justify-between gap-2 transition"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 flex items-center gap-2">
                      <span className="text-[#5C2D91] tabular-nums">{c.case_code}</span>
                      <span className="text-[11px] text-rose-700 tabular-nums">{c.next_session_date}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {c.court?.name_ar} — {c.current_reason || c.subject_details}
                    </div>
                  </div>
                  <ArrowLeft className="w-4 h-4 text-slate-400 flex-shrink-0" />
                </button>
              ))
            )}
          </div>

          {/* Data Quality Audit Alert */}
          {alerts.auditCount > 0 && (
            <button
              onClick={() => {
                onJumpAudit();
                onClose();
              }}
              className="w-full text-right p-3.5 rounded-xl border border-amber-200 bg-amber-50/70 hover:bg-amber-50 flex items-center justify-between gap-2 transition"
            >
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="w-4 h-4 text-amber-700 flex-shrink-0" />
                <div>
                  <div className="font-bold text-amber-900">ملاحظات تدقيق جودة البيانات</div>
                  <div className="text-[11px] text-amber-700">يوجد {alerts.auditCount} سجل يحتاج مراجعة أو استكمال</div>
                </div>
              </div>
              <ArrowLeft className="w-4 h-4 text-amber-600" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
