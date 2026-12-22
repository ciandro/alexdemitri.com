'use client';

import { useEffect, useRef } from 'react';
import Image from 'next/image';
import type { GalleryPhoto } from '@/lib/gallery';
import usePhotoSwipe from './usePhotoSwipe';

interface LightboxProps {
  photo: GalleryPhoto;
  preview?: string;
  onClose: () => void;
  count: number;
  currentIndex: number;
  onNavigate: (index: number) => void;
}

export default function Lightbox({
  photo, preview, onClose, count, currentIndex, onNavigate,
}: LightboxProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const step = (delta: number) => onNavigate((currentIndex + delta + count) % count);
  const swipe = usePhotoSwipe(step);

  useEffect(() => {
    const element = dialog.current!;
    const overflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      element.close();
      document.body.style.overflow = overflow;
    };
  }, []);

  return (
    <dialog ref={dialog} aria-label="Photo viewer" onCancel={onClose}
      onKeyDown={event => {
        if (event.key === 'ArrowLeft') step(-1);
        if (event.key === 'ArrowRight') step(1);
      }}
      className="fixed inset-0 m-0 h-[100dvh] w-screen max-h-none max-w-none bg-[#141411] text-white">
      <div className="flex h-full flex-col" {...swipe}>
        <div className="flex items-center justify-between px-4 md:px-8 h-14 shrink-0">
          <span aria-live="polite" className="text-xs tracking-widest tabular-nums">
            {String(currentIndex + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
          </span>
          <button onClick={onClose} className="w-12 h-12 text-3xl font-light" aria-label="Close">×</button>
        </div>
        <div className="flex flex-1 items-center justify-center min-h-0 px-2" onClick={onClose}>
          <div className="relative h-full w-full bg-center bg-no-repeat bg-contain"
            style={{
              maxWidth: photo.width,
              maxHeight: photo.height,
              backgroundImage: preview ? `url("${preview}")` : undefined,
            }}>
            <Image src={photo.src} alt={photo.alt} key={photo.src} fill
              className="object-contain" draggable={false} quality={90} priority
              sizes={`min(100vw, ${photo.width}px, calc((100dvh - 120px) * ${photo.width / photo.height}))`} />
          </div>
        </div>
        <div className="flex items-center justify-center gap-2 sm:gap-6 px-2 py-2 shrink-0 text-3xl">
          <button onClick={() => step(-1)} className="h-12 w-12 shrink-0" aria-label="Previous image">←</button>
          <p aria-live="polite" aria-atomic="true" className="w-72 text-center font-serif text-base sm:text-xl leading-snug text-[#faf9f5]">
            {photo.location}
          </p>
          <button onClick={() => step(1)} className="h-12 w-12 shrink-0" aria-label="Next image">→</button>
        </div>
      </div>
    </dialog>
  );
}
