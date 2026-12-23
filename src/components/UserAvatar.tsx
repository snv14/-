import React from 'react';
import { AVATAR_OPTIONS } from '../lib/constants';

interface UserAvatarProps {
  avatarId?: string;
  /** The user's own picture; it replaces the ready-made portrait. */
  photo?: string;
  name?: string;
  size?: 'md' | 'xl' | 'fill';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  md: 'w-11 h-11 rounded-2xl',
  xl: 'w-24 h-24 rounded-3xl',
  fill: 'w-full h-full rounded-2xl',
};

export const UserAvatar: React.FC<UserAvatarProps> = ({
  avatarId,
  photo,
  name,
  size = 'md',
  className = '',
}) => {
  const avatar = AVATAR_OPTIONS.find((a) => a.id === avatarId) ?? AVATAR_OPTIONS[0];
  return (
    <div className={`overflow-hidden shrink-0 select-none bg-[#D9F3F7] ${SIZE_CLASSES[size]} ${className}`}>
      <img src={photo || avatar.imageUrl} alt={name || avatar.label} className="w-full h-full object-cover" />
    </div>
  );
};
