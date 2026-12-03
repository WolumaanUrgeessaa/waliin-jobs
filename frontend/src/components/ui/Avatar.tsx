'use client';

import { forwardRef, useState } from 'react';
import Image from 'next/image';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCamera } from '@fortawesome/free-solid-svg-icons';
import { Button } from '@/components/ui/Button';
import { PhotoUploadModal } from './PhotoUploadModal';

interface AvatarProps {
  src?: string | null;
  alt?: string;
  name?: string | null;
  email?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  editable?: boolean;
  onPhotoUpdate?: (file: File) => Promise<void>;
  className?: string;
}

const SIZE_PX: Record<string, number> = { sm: 32, md: 40, lg: 56, xl: 80 };

const sizeClasses = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-base',
  xl: 'h-20 w-20 text-lg',
};

export const Avatar = forwardRef<HTMLDivElement, AvatarProps>(function Avatar(
  { src, alt, name, email, size = 'md', editable = false, onPhotoUpdate, className = '' },
  ref,
) {
  const [uploadModalOpen, setUploadModalOpen] = useState(false);

  const initials = (() => {
    const source = name || email || '';
    if (!source) return '?';
    return source
      .split(' ')
      .map((w) => w[0]?.toUpperCase() ?? '')
      .slice(0, 2)
      .join('');
  })();

  const px = SIZE_PX[size] ?? 40;

  return (
    <>
      <div
        ref={ref}
        className={`relative inline-flex shrink-0 items-center justify-center rounded-full bg-brand overflow-hidden ${sizeClasses[size]} ${className}`}
      >
        {src ? (
          <Image
            src={src}
            alt={alt ?? name ?? email ?? 'User avatar'}
            fill
            className="object-cover"
            sizes={`${px}px`}
          />
        ) : (
          <span className="font-bold text-white select-none">{initials}</span>
        )}

        {editable && onPhotoUpdate && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 hover:opacity-100 transition-opacity">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setUploadModalOpen(true)}
              className="h-8 w-8 min-w-0 p-0"
              aria-label="Update photo"
            >
              <FontAwesomeIcon icon={faCamera} className="h-3 w-3" />
            </Button>
          </div>
        )}
      </div>

      {editable && onPhotoUpdate && (
        <PhotoUploadModal
          key={String(uploadModalOpen)}
          open={uploadModalOpen}
          onClose={() => setUploadModalOpen(false)}
          onUpload={async (file) => {
            await onPhotoUpdate(file);
            setUploadModalOpen(false);
          }}
        />
      )}
    </>
  );
});
