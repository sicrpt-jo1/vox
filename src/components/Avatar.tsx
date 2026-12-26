import { useEffect, useState } from 'react';
import type { UserProfile, UserStatus } from '../shared/types.ts';

interface AvatarProps {
  user?: UserProfile;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showStatus?: boolean;
  isOnline?: boolean;
  speaking?: boolean;
  statusBorderColor?: string;
}

const SIZE_MAP = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-9 h-9 text-xs',
  lg: 'w-10 h-10 text-sm',
  xl: 'w-16 h-16 text-xl',
};

const DOT_MAP = {
  xs: 'w-2 h-2 border',
  sm: 'w-2.5 h-2.5 border-2',
  md: 'w-3 h-3 border-2',
  lg: 'w-3 h-3 border-2',
  xl: 'w-4 h-4 border-[3px]',
};

export function getStatusColor(status: UserStatus, isOnline: boolean): string {
  if (!isOnline || status === 'invisible') return '#80848e';
  if (status === 'idle') return '#f0b232';
  if (status === 'dnd') return '#f23f43';
  return '#23a55a';
}

export function getStatusLabel(status: UserStatus, isOnline?: boolean): string {
  if (isOnline === false || status === 'invisible') return 'Offline';
  if (status === 'idle') return 'Idle';
  if (status === 'dnd') return 'Do Not Disturb';
  return 'Online';
}

export function Avatar({
  user,
  size = 'md',
  showStatus = false,
  isOnline = true,
  speaking = false,
  statusBorderColor = '#2b2d31',
}: AvatarProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [user?.avatarUrl]);

  const initials = (user?.username || '?')
    .slice(0, 2)
    .toUpperCase();
  const statusColor = user ? getStatusColor(user.status, isOnline) : '#80848e';

  return (
    <div
      className={`relative inline-flex items-center justify-center rounded-full shrink-0 select-none ${SIZE_MAP[size]} ${
        speaking ? 'ring-2 ring-[#23a55a] ring-offset-2 ring-offset-[#2b2d31]' : ''
      }`}
    >
      {user?.avatarUrl && !imgError ? (
        <img
          src={user.avatarUrl}
          alt={user.username}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full rounded-full object-cover"
        />
      ) : (
        <div
          className="w-full h-full rounded-full flex items-center justify-center font-semibold text-white"
          style={{ backgroundColor: user?.avatarColor || '#5865f2' }}
        >
          {initials}
        </div>
      )}

      {showStatus && (
        <span
          aria-label={user ? getStatusLabel(user.status, isOnline) : 'Offline'}
          className={`absolute -bottom-0.5 -right-0.5 rounded-full ${DOT_MAP[size]}`}
          style={{
            backgroundColor: statusColor,
            borderColor: statusBorderColor,
          }}
        />
      )}
    </div>
  );
}
