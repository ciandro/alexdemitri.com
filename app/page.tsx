'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import Navigation from '@/components/Navigation';
import usePhotoSwipe from '@/components/usePhotoSwipe';
import { featured } from '@/lib/gallery';
import styles from './home.module.css';

function step(delta: number) {
  return (current: number) => (current + delta + featured.length) % featured.length;
}

function Arrow() {
  return <svg width="30" height="20" viewBox="0 0 30 20" fill="none" stroke="currentColor" strokeWidth="1.35" aria-hidden="true">
    <path d="M1 10h27m-8-8 8 8-8 8" />
  </svg>;
}

export default function Home() {
  const [index, setIndex] = useState(0);
  const swipe = usePhotoSwipe(delta => setIndex(step(delta)));
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'ArrowRight') setIndex(step(1));
      if (event.key === 'ArrowLeft') setIndex(step(-1));
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  return (
    <div className={styles.page}>
      <Navigation currentPage="home" />
      <main className={styles.main} aria-label="Featured photographs">
        <div className={styles.stage} {...swipe}>
          {featured.map((photo, i) => (
            <Image key={photo.src} src={photo.src} alt={photo.alt} fill
              draggable={false} quality={90} sizes="(max-aspect-ratio: 1/1) 145svh, 100vw" priority={i === 0}
              aria-hidden={i !== index} className={styles.frame} />
          ))}
          <div className={styles.title}>
            <p>Travel &amp; street photography</p>
            <h1>The long <em>way home</em></h1>
          </div>
        </div>
        <div className={styles.bar}>
          <div className={styles.controls}>
            <button aria-label="Previous photograph" onClick={() => setIndex(step(-1))}><Arrow /></button>
            <span className={styles.position} aria-hidden="true">
              {String(index + 1).padStart(2, '0')}
              <span className={styles.track}><span style={{width: (index + 1) * 100 / featured.length + '%'}} /></span>
              {String(featured.length).padStart(2, '0')}
            </span>
            <span className="sr-only" aria-live="polite" aria-atomic="true">
              {index + 1} of {featured.length}. {featured[index].alt}
            </span>
            <button aria-label="Next photograph" onClick={() => setIndex(step(1))}><Arrow /></button>
          </div>
          <Link href="/gallery" className={styles.enter}>View gallery <Arrow /></Link>
        </div>
      </main>
    </div>
  );
}
