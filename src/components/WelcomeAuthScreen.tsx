import React from 'react';
import { CheckCircle2, ChevronLeft, ShieldCheck, Smartphone, TrendingUp } from 'lucide-react';
import { HERO_WALLET_IMAGE } from '../lib/constants';
import { useApp } from '../contexts/AppContext';
import { PWAInstallButton } from './PWAInstallButton';

export const WelcomeAuthScreen: React.FC = () => {
  const { startApp } = useApp();

  return (
    <div className="min-h-screen bg-brand-hero text-white flex items-center justify-center p-4 sm:p-8 relative overflow-hidden">
      <div className="pointer-events-none absolute -top-32 -left-32 w-96 h-96 rounded-full bg-emerald-400/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-24 w-[28rem] h-[28rem] rounded-full bg-teal-300/10 blur-3xl" />

      <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Visual Hero Column */}
        <div className="lg:col-span-6 flex flex-col items-center lg:items-start text-center lg:text-right">
          <div className="w-52 h-52 sm:w-64 sm:h-64 lg:w-72 lg:h-72 rounded-3xl overflow-hidden shadow-2xl shadow-black/30 ring-1 ring-white/15 mb-6 bg-[#063940]">
            <img
              src={HERO_WALLET_IMAGE}
              alt="محفظة ميزانيتي الذكية"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight mb-3">
            ميزانيتي
          </h1>
          <p className="font-display text-lg sm:text-xl text-emerald-100/90 max-w-md leading-relaxed">
            راتبك تحت السيطرة وديونك منظمة بدقة عالية بالدينار الجزائري.
          </p>
        </div>

        {/* Direct Start Panel (no email/login required) */}
        <div className="lg:col-span-6 bg-white/10 backdrop-blur-md border border-white/15 rounded-3xl p-6 sm:p-8 shadow-2xl shadow-black/20">
          <h2 className="font-display text-xl sm:text-2xl font-bold mb-6">
            كل ما تحتاجه لإدارة مصاريفك في مكان واحد
          </h2>

          <ul className="space-y-4 mb-8">
            <li className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-sm sm:text-base">متابعة الراتب والمصاريف اليومية</div>
                <div className="text-xs sm:text-sm text-emerald-100/75 mt-0.5">
                  معرفة المتاح من راتبك لحظة بلحظة مع فصل المصاريف النقدية عن الديون.
                </div>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-sm sm:text-base">إدارة المحلات وسقف الدين الذكي</div>
                <div className="text-xs sm:text-sm text-emerald-100/75 mt-0.5">
                  تنبيهات تلقائية عند 70% و85% و100% وتجاوز السقف لكل محل.
                </div>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-sm sm:text-base">بطاقات الديون والترحيل الشهري الآمن</div>
                <div className="text-xs sm:text-sm text-emerald-100/75 mt-0.5">
                  سداد جزئي أو كلي مع حفظ التواريخ الأصلية وترحيل الأرصدة بدون تكرار.
                </div>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-sm sm:text-base">إدخال صوتي ذكي باللهجة الجزائرية وتقارير شاملة</div>
                <div className="text-xs sm:text-sm text-emerald-100/75 mt-0.5">
                  سجّل عملياتك بصوتك وصدّر تقاريرك إلى Excel أو PDF للطباعة.
                </div>
              </div>
            </li>
          </ul>

          <button
            type="button"
            onClick={startApp}
            className="w-full flex items-center justify-center gap-3 py-4 px-6 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-[#071933] font-display font-extrabold text-base sm:text-lg shadow-lg shadow-emerald-950/30 transition cursor-pointer"
          >
            <span>لنبدأ الآن</span>
            <ChevronLeft className="w-5 h-5" />
          </button>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-100/80">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-300" />
              مباشر بدون بريد إلكتروني أو تسجيل
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-emerald-300" />
              يعمل على الهاتف والحاسوب
            </span>
            <span className="inline-flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-emerald-300" />
              حفظ محلي آمن ودقة 100%
            </span>
          </div>

          <div className="mt-4">
            <PWAInstallButton variant="compact" />
          </div>
        </div>
      </div>
    </div>
  );
};
