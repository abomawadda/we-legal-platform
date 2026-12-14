import React, { createContext, useCallback, useContext, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Info,
  X,
  Trash2,
  ShieldCheck,
} from 'lucide-react';

type ToastKind = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: number;
  kind: ToastKind;
  title: string;
  description?: string;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
}

interface FeedbackContextValue {
  toast: {
    success: (title: string, description?: string) => void;
    error: (title: string, description?: string) => void;
    warning: (title: string, description?: string) => void;
    info: (title: string, description?: string) => void;
  };
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

export const FeedbackProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<{
    options: ConfirmOptions;
    resolve: (val: boolean) => void;
  } | null>(null);

  const pushToast = useCallback((kind: ToastKind, title: string, description?: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, kind, title, description }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = (id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setConfirmState({ options, resolve });
    });
  }, []);

  const handleConfirmChoice = (accepted: boolean) => {
    if (!confirmState) return;
    confirmState.resolve(accepted);
    setConfirmState(null);
  };

  const toast = {
    success: (t: string, d?: string) => pushToast('success', t, d),
    error: (t: string, d?: string) => pushToast('error', t, d),
    warning: (t: string, d?: string) => pushToast('warning', t, d),
    info: (t: string, d?: string) => pushToast('info', t, d),
  };

  const toastStyle = (kind: ToastKind) => {
    switch (kind) {
      case 'success':
        return {
          wrap: 'bg-white border-emerald-200 shadow-emerald-900/10',
          bar: 'bg-emerald-500',
          icon: <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />,
        };
      case 'error':
        return {
          wrap: 'bg-white border-rose-200 shadow-rose-900/10',
          bar: 'bg-rose-600',
          icon: <XCircle className="w-5 h-5 text-rose-600 flex-shrink-0" />,
        };
      case 'warning':
        return {
          wrap: 'bg-white border-amber-200 shadow-amber-900/10',
          bar: 'bg-amber-500',
          icon: <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0" />,
        };
      default:
        return {
          wrap: 'bg-white border-purple-200 shadow-purple-900/10',
          bar: 'bg-we-600',
          icon: <Info className="w-5 h-5 text-we-700 flex-shrink-0" />,
        };
    }
  };

  return (
    <FeedbackContext.Provider value={{ toast, confirm }}>
      {children}

      {/* Professional RTL Toast Stack */}
      <div
        className="fixed bottom-20 lg:bottom-5 left-4 z-[90] flex flex-col gap-2.5 w-[calc(100%-2rem)] max-w-sm pointer-events-none no-print"
        aria-live="polite"
      >
        {toasts.map((t) => {
          const st = toastStyle(t.kind);
          return (
            <div
              key={t.id}
              className={`pointer-events-auto relative overflow-hidden rounded-2xl border shadow-xl p-3.5 pr-4 flex items-start gap-3 animate-slide-up ${st.wrap}`}
            >
              <div className={`absolute right-0 top-0 bottom-0 w-1.5 ${st.bar}`} />
              {st.icon}
              <div className="flex-1 min-w-0">
                <div className="text-xs font-extrabold text-slate-900">{t.title}</div>
                {t.description && (
                  <div className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                    {t.description}
                  </div>
                )}
              </div>
              <button
                onClick={() => dismissToast(t.id)}
                className="text-slate-400 hover:text-slate-700 p-0.5 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Professional Confirmation Modal (Replaces browser confirm()) */}
      {confirmState && (
        <div
          className="fixed inset-0 bg-we-950/60 backdrop-blur-sm z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in no-print"
          onClick={() => handleConfirmChoice(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl border border-purple-100 overflow-hidden animate-slide-up"
          >
            <div className="p-6 text-center space-y-3">
              <div
                className={`w-14 h-14 mx-auto rounded-2xl flex items-center justify-center ${
                  confirmState.options.variant === 'danger'
                    ? 'bg-rose-100 text-rose-600'
                    : 'bg-we-100 text-we-800'
                }`}
              >
                {confirmState.options.variant === 'danger' ? (
                  <Trash2 className="w-7 h-7" />
                ) : (
                  <ShieldCheck className="w-7 h-7" />
                )}
              </div>
              <h3 className="text-base font-extrabold text-slate-900">
                {confirmState.options.title}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                {confirmState.options.message}
              </p>
            </div>

            <div className="bg-slate-50 px-6 py-4 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 border-t border-slate-100">
              <button
                type="button"
                onClick={() => handleConfirmChoice(false)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-xs transition"
              >
                {confirmState.options.cancelLabel || 'تراجع وإلغاء'}
              </button>
              <button
                type="button"
                onClick={() => handleConfirmChoice(true)}
                className={`w-full sm:w-auto px-6 py-2.5 rounded-xl text-white font-extrabold text-xs shadow-md transition ${
                  confirmState.options.variant === 'danger'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-we-800 hover:bg-we-700'
                }`}
              >
                {confirmState.options.confirmLabel || 'تأكيد التنفيذ'}
              </button>
            </div>
          </div>
        </div>
      )}
    </FeedbackContext.Provider>
  );
};

export const useFeedback = () => {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error('useFeedback must be used inside FeedbackProvider');
  return ctx;
};
