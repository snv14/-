import React from 'react';
import { BarChart3, Lock, Mic, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';
import { HERO_WALLET_IMAGE } from '../lib/constants';

export const AboutPage: React.FC = () => {
  return (
    <div className="max-w-3xl mx-auto space-y-2.5">
      <div className="bg-brand-hero text-white rounded-lg p-4 text-center">
        <div className="w-16 h-16 rounded-lg overflow-hidden mx-auto mb-2 ring-2 ring-white/20">
          <img
            src={HERO_WALLET_IMAGE}
            alt="ميزانيتي"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
        <h2 className="font-display text-[18px] font-medium mb-1">عن تطبيق ميزانيتي</h2>
        <p className="text-[12px] text-emerald-100/90 max-w-xl mx-auto leading-relaxed">
          تطبيق مالي شخصي مصمّم خصيصاً للمستخدم الجزائري لإدارة الراتب الشهري والمصاريف النقدية والديون اليومية لدى المحلات بكل دقة وأمان.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {[
          {
            icon: Wallet,
            title: 'دقة حسابية مطلقة',
            text: 'كل عملية دين أو سداد تُنفّذ ذرياً مع منع التكرار وتحديث أرصدة المحلات والميزانية فوراً.',
          },
          {
            icon: RefreshCw,
            title: 'ترحيل شهري آمن',
            text: 'تُرحّل الأرصدة غير المسددة إلى الشهر الجديد مع الاحتفاظ بتاريخ الدين الأصلي وسجل كل دفعة سداد.',
          },
          {
            icon: Mic,
            title: 'إدخال صوتي بالدارجة الجزائرية',
            text: 'تحويل الصوت أو النص إلى نموذج عملية قابل للمراجعة والتعديل قبل الحفظ.',
          },
          {
            icon: BarChart3,
            title: 'تقارير وتصدير احترافي',
            text: 'رسوم بيانية تفاعلية وتصدير مباشر إلى Excel وملفات PDF جاهزة للطباعة.',
          },
          {
            icon: ShieldCheck,
            title: 'عزل تام وحماية البيانات',
            text: 'بيانات كل مستخدم معزولة بقواعد أمان صارمة ولا يمكن لأي مستخدم آخر الوصول إليها.',
          },
          {
            icon: Lock,
            title: 'يعمل دون اتصال (PWA)',
            text: 'يمكن تثبيته على الهاتف والحاسوب والعمل به بسرعة مع مزامنة آمنة عند عودة الإنترنت.',
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="bg-white dark:bg-[#0F1E33] rounded-lg p-2 border border-slate-200/80 dark:border-slate-800/60"
            >
              <div className="flex items-center gap-1.5 text-emerald-600 mb-1">
                <Icon />
                <h3 className="font-display font-medium text-[13px] text-slate-900 dark:text-white truncate">
                  {item.title}
                </h3>
              </div>
              <p className="text-[11.5px] text-slate-600 dark:text-slate-300 leading-snug">
                {item.text}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
};
