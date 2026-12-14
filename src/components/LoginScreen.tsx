import React, { useState } from 'react';
import { Lock, Mail, ShieldCheck, AlertTriangle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { isSupabaseConfigured } from '../lib/supabase';
import { WeLogo } from './WeLogo';

export const LoginScreen: React.FC = () => {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const res = await signIn(email.trim(), password);
    if (res.error) setError('بيانات الدخول غير صحيحة أو الحساب غير مفعل.');
    setSubmitting(false);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-we-950 via-we-900 to-we-800 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-purple-200/30">
        <div className="bg-gradient-to-l from-we-900 to-we-800 p-7 text-white text-center space-y-3">
          <div className="flex justify-center">
            <WeLogo size="lg" className="ring-4 ring-white/20" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold">منظومة الشئون القانونية الموحدة</h1>
            <p className="text-xs text-purple-200 mt-1">الشركة المصرية للاتصالات (WE) — مستوى الجمهورية</p>
          </div>
        </div>

        <div className="p-7 space-y-5">
          {!isSupabaseConfigured && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs text-amber-900 flex gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <div>يرجى ضبط ملف <code>.env.local</code> ببيانات مشروع Supabase.</div>
            </div>
          )}

          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold rounded-xl px-4 py-3">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">البريد الإلكتروني الوظيفي</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@te.eg"
                  className="w-full pr-10 pl-3 py-2.5 text-xs border border-purple-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-we-500 bg-we-50/40"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">كلمة المرور</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pr-10 pl-3 py-2.5 text-xs border border-purple-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-we-500 bg-we-50/40"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !isSupabaseConfigured}
              className="w-full bg-we-800 hover:bg-we-700 disabled:opacity-50 text-white font-extrabold text-sm py-3 rounded-xl shadow-md transition flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{submitting ? 'جاري التحقق...' : 'تسجيل الدخول الآمن'}</span>
            </button>
          </form>

          <div className="pt-3 border-t border-purple-100 text-center text-[11px] text-slate-400">
            منظومة الشئون القانونية — Clean Platform v3.0 (RLS + DMS + Audit)
          </div>
        </div>
      </div>
    </div>
  );
};
