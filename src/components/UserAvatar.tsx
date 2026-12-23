import React, { useState } from 'react';
import { Briefcase, Home, ShieldCheck, Wallet } from 'lucide-react';
import { AVATAR_OPTIONS, type AvatarOption } from '../lib/constants';

interface UserAvatarProps {
  avatarId?: string;
  option?: AvatarOption;
  name?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'fill';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  sm: 'w-9 h-9 rounded-xl text-sm',
  md: 'w-11 h-11 rounded-2xl text-base',
  lg: 'w-14 h-14 rounded-2xl text-xl',
  xl: 'w-24 h-24 rounded-3xl text-3xl',
  fill: 'w-full h-full rounded-2xl text-xl',
};

const ICON_SIZES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  sm: 'w-4 h-4',
  md: 'w-5 h-5',
  lg: 'w-6 h-6',
  xl: 'w-10 h-10',
  fill: 'w-6 h-6',
};

export const UserAvatar: React.FC<UserAvatarProps> = ({
  avatarId,
  option,
  name,
  size = 'md',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const avatar =
    option ?? AVATAR_OPTIONS.find((a) => a.id === avatarId) ?? AVATAR_OPTIONS[0];

  const sizeClass = SIZE_CLASSES[size];
  const iconClass = ICON_SIZES[size];
  const initial = (name?.trim()?.charAt(0) || avatar.initials || 'م').toUpperCase();

  const renderIcon = () => {
    switch (avatar.iconName) {
      case 'wallet':
        return <Wallet className={iconClass} strokeWidth={2} />;
      case 'briefcase':
        return <Briefcase className={iconClass} strokeWidth={2} />;
      case 'shield':
        return <ShieldCheck className={iconClass} strokeWidth={2} />;
      case 'home':
        return <Home className={iconClass} strokeWidth={2} />;
      default:
        return <span className="font-display font-extrabold leading-none">{initial}</span>;
    }
  };

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${avatar.bg} text-white flex items-center justify-center shrink-0 select-none ${sizeClass} ${className}`}
    >
      {avatar.imageUrl && !imgFailed ? (
        <img
          src={avatar.imageUrl}
          alt={name || avatar.label}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      ) : (
        renderIcon()
      )}
    </div>
  );
};
