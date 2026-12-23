import React, { useRef, useState } from 'react';
import { Check, ImagePlus, Loader2 } from 'lucide-react';
import { AVATAR_OPTIONS } from '../lib/constants';
import { readProfilePhoto } from '../lib/profilePhoto';
import { useApp } from '../contexts/AppContext';
import { UserAvatar } from './UserAvatar';

interface Props {
  avatarId: string;
  photo: string;
  name?: string;
  onChange: (next: { avatarId: string; photo: string }) => void;
}

/** Ready-made portraits, or a picture taken from the phone. */
export const AvatarPicker: React.FC<Props> = ({ avatarId, photo, name, onChange }) => {
  const { showToast } = useApp();
  const inputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // choosing the same picture again must still work
    if (!file) return;
    setLoading(true);
    try {
      onChange({ avatarId, photo: await readProfilePhoto(file) });
    } catch {
      showToast('تعذّر قراءة هذه الصورة. اختر صورة بصيغة JPG أو PNG.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const ring = 'ring-2 ring-[#0E8490] dark:ring-emerald-500 ring-offset-2 dark:ring-offset-[#0F1E33]';
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-6 gap-2">
        {AVATAR_OPTIONS.map((av) => {
          const selected = !photo && avatarId === av.id;
          return (
            <button
              key={av.id}
              type="button"
              onClick={() => onChange({ avatarId: av.id, photo: '' })}
              aria-label={av.label}
              aria-pressed={selected}
              title={av.label}
              className={`relative aspect-square rounded-2xl transition cursor-pointer ${
                selected ? ring : 'opacity-80 hover:opacity-100'
              }`}
            >
              <UserAvatar avatarId={av.id} name={name} size="fill" />
              {selected && (
                <span className="absolute -bottom-1 -left-1 w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow">
                  <Check className="w-3 h-3" />
                </span>
              )}
            </button>
          );
        })}
      </div>

      <input ref={inputRef} type="file" accept="image/*" onChange={handleFile} className="hidden" />
      <button
        type="button"
        disabled={loading}
        onClick={() => inputRef.current?.click()}
        className="w-full py-2.5 rounded-xl border border-dashed border-[#0E8490] text-[#0B6B7C] dark:text-[#7DE0E4] bg-[#EAF8FA] dark:bg-[#0D2A34] text-[13px] font-medium flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
      >
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
        {photo ? 'تغيير الصورة من الهاتف' : 'تحميل صورة من الهاتف'}
      </button>
    </div>
  );
};
