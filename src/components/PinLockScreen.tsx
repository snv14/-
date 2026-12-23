import React, { useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { sha256Hex } from '../lib/calculations';
import { useApp } from '../contexts/AppContext';

export const PinLockScreen: React.FC = () => {
  const { profile, unlockPin } = useApp();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  if (!profile?.securityPinHash) return null;

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const hash = await sha256Hex(pin);
    if (hash === profile.securityPinHash) {
      unlockPin();
    } else {
      setError('رمز PIN غير صحيح، حاول مجدداً.');
      setPin('');
    }
  };

  return (
    <div className="min-h-screen bg-brand-hero text-white flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white/10 backdrop-blur-md border border-white/15 rounded-3xl p-8 text-center shadow-2xl">
        <div className="w-16 h-16 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center mx-auto mb-4">
          <Lock className="w-8 h-8 text-emerald-300" />
        </div>
        <h1 className="font-display text-2xl font-bold mb-1">ميزانيتي مقفل</h1>
        <p className="text-sm text-emerald-100/80 mb-6">
          أدخل رمز الحماية (PIN) للمتابعة يا {profile.fullName}
        </p>

        <form onSubmit={handleUnlock} className="space-y-4">
          <input
            type="password"
            inputMode="numeric"
            autoFocus
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="••••"
            className="w-full text-center tracking-[0.5em] text-2xl font-mono px-4 py-3.5 rounded-2xl bg-white/15 border border-white/25 text-white placeholder:text-white/40"
          />
          {error && <p className="text-xs text-rose-300 font-semibold">{error}</p>}
          <button
            type="submit"
            className="w-full py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-[#071933] font-display font-extrabold text-base cursor-pointer flex items-center justify-center gap-2"
          >
            <ShieldCheck className="w-5 h-5" />
            فتح التطبيق
          </button>
        </form>
      </div>
    </div>
  );
};
