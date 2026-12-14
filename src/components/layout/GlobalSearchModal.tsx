import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, Scale, Gavel, Banknote, Users, Clock, ArrowLeft } from 'lucide-react';
import type { ExecutionRecord, JudgmentRecord, LegalCase, UserProfile } from '../../types/legal';

interface GlobalSearchModalProps {
  open: boolean;
  cases: LegalCase[];
  judgments: JudgmentRecord[];
  executions: ExecutionRecord[];
  profiles: UserProfile[];
  onClose: () => void;
  onSelectCase: (c: LegalCase) => void;
  onJumpJudgments: () => void;
  onJumpExecutions: () => void;
  onSelectLawyer: (lawyerId: string) => void;
}

const RECENT_KEY = 'we_legal_recent_searches_v3';

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  cases,
  judgments,
  executions,
  profiles,
  onClose,
  onSelectCase,
  onJumpJudgments,
  onJumpExecutions,
  onSelectLawyer,
}) => {
  const [query, setQuery] = useState('');
  const [recent, setRecent] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    try {
      const saved = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      if (Array.isArray(saved)) setRecent(saved.slice(0, 5));
    } catch {
      setRecent([]);
    }
    setTimeout(() => inputRef.current?.focus(), 40);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const saveRecent = (term: string) => {
    const clean = term.trim();
    if (!clean || clean.length < 2) return;
    const next = [clean, ...recent.filter((x) => x !== clean)].slice(0, 5);
    setRecent(next);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  };

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return { cases: [], judgments: [], executions: [], lawyers: [] };

    const matchedCases = cases
      .filter((c) => {
        const hay = `${c.case_code} ${c.case_no ?? ''} ${c.case_year ?? ''} ${c.plaintiff ?? ''} ${
          c.defendant ?? ''
        } ${c.subject_details ?? ''} ${c.court?.name_ar ?? ''} ${c.related_case_ref ?? ''}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 8);

    const matchedJudgments = judgments
      .filter((j) =>
        `${j.case?.case_code ?? ''} ${j.ruling_text} ${j.outcome} ${j.judgment_date}`.toLowerCase().includes(q)
      )
      .slice(0, 5);

    const matchedExecutions = executions
      .filter((e) =>
        `${e.execution_file_no ?? ''} ${e.case?.case_code ?? ''} ${e.action_type} ${e.notes ?? ''}`.toLowerCase().includes(q)
      )
      .slice(0, 5);

    const matchedLawyers = profiles
      .filter((p) => `${p.full_name} ${p.job_title ?? ''} ${p.employee_no ?? ''}`.toLowerCase().includes(q))
      .slice(0, 5);

    return {
      cases: matchedCases,
      judgments: matchedJudgments,
      executions: matchedExecutions,
      lawyers: matchedLawyers,
    };
  }, [query, cases, judgments, executions, profiles]);

  if (!open) return null;

  const totalHits =
    results.cases.length + results.judgments.length + results.executions.length + results.lawyers.length;

  return (
    <div
      className="fixed inset-0 bg-slate-900/55 backdrop-blur-xs z-[95] flex items-start justify-center pt-12 sm:pt-20 px-3 animate-fade-in no-print"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden animate-slide-up"
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200">
          <Search className="w-5 h-5 text-slate-400 flex-shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث برقم القضية، الكود، الخصم، المحكمة، منطوق الحكم، ملف التنفيذ، أو المحامي..."
            className="flex-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none bg-transparent"
          />
          <kbd className="hidden sm:inline-block px-2 py-0.5 text-[10px] font-bold text-slate-500 bg-slate-100 border border-slate-200 rounded">
            ESC
          </kbd>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto p-3 space-y-4">
          {!query.trim() ? (
            <div className="p-3 space-y-3">
              {recent.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>عمليات البحث الأخيرة</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recent.map((term) => (
                      <button
                        key={term}
                        onClick={() => setQuery(term)}
                        className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="text-xs text-slate-500 leading-relaxed">
                اكتب أي جزء من <strong>كود القضية</strong> (مثل <code>WE-DK-0001</code>) أو{' '}
                <strong>رقم الدعوى</strong> أو <strong>اسم الخصم</strong> أو <strong>المحكمة</strong> للوصول الفوري.
              </div>
            </div>
          ) : totalHits === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 font-semibold">
              لا توجد نتائج مطابقة لـ "{query}"
            </div>
          ) : (
            <>
              {results.cases.length > 0 && (
                <div className="space-y-1">
                  <div className="px-2 text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                    <Scale className="w-3.5 h-3.5" />
                    <span>القضايا ({results.cases.length})</span>
                  </div>
                  {results.cases.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => {
                        saveRecent(query);
                        onSelectCase(c);
                        onClose();
                      }}
                      className="w-full text-right px-3 py-2.5 rounded-xl hover:bg-slate-50 flex items-center justify-between gap-3 transition group"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                          <span className="text-[#5C2D91] tabular-nums">{c.case_code}</span>
                          <span>•</span>
                          <span className="tabular-nums">
                            {c.case_no}/{c.case_year}
                          </span>
                          <span className="text-slate-400 font-normal truncate">{c.court?.name_ar}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {c.plaintiff} ضد {c.defendant} — {c.subject_details}
                        </div>
                      </div>
                      <ArrowLeft className="w-4 h-4 text-slate-300 group-hover:text-slate-600 flex-shrink-0" />
                    </button>
                  ))}
                </div>
              )}

              {results.judgments.length > 0 && (
                <div className="space-y-1">
                  <div className="px-2 text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                    <Gavel className="w-3.5 h-3.5" />
                    <span>الأحكام ({results.judgments.length})</span>
                  </div>
                  {results.judgments.map((j) => (
                    <button
                      key={j.id}
                      onClick={() => {
                        saveRecent(query);
                        onJumpJudgments();
                        onClose();
                      }}
                      className="w-full text-right px-3 py-2 rounded-xl hover:bg-slate-50 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900">
                          {j.case?.case_code} — {j.outcome} ({j.judgment_date})
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{j.ruling_text}</div>
                      </div>
                      <ArrowLeft className="w-4 h-4 text-slate-300 flex-shrink-0" />
                    </button>
                  ))}
                </div>
              )}

              {results.executions.length > 0 && (
                <div className="space-y-1">
                  <div className="px-2 text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                    <Banknote className="w-3.5 h-3.5" />
                    <span>التنفيذ والمديونيات ({results.executions.length})</span>
                  </div>
                  {results.executions.map((e) => (
                    <button
                      key={e.id}
                      onClick={() => {
                        saveRecent(query);
                        onJumpExecutions();
                        onClose();
                      }}
                      className="w-full text-right px-3 py-2 rounded-xl hover:bg-slate-50 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900">
                          {e.execution_file_no || e.case?.case_code} — {e.action_type}
                        </div>
                        <div className="text-[11px] text-slate-500">{e.execution_status}</div>
                      </div>
                      <ArrowLeft className="w-4 h-4 text-slate-300 flex-shrink-0" />
                    </button>
                  ))}
                </div>
              )}

              {results.lawyers.length > 0 && (
                <div className="space-y-1">
                  <div className="px-2 text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    <span>المحامون والمستخدمون ({results.lawyers.length})</span>
                  </div>
                  {results.lawyers.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        saveRecent(query);
                        onSelectLawyer(p.id);
                        onClose();
                      }}
                      className="w-full text-right px-3 py-2 rounded-xl hover:bg-slate-50 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-xs font-bold text-slate-900">{p.full_name}</div>
                        <div className="text-[11px] text-slate-500">{p.job_title || '—'}</div>
                      </div>
                      <ArrowLeft className="w-4 h-4 text-slate-300 flex-shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
