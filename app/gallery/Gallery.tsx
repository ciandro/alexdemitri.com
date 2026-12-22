'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRef, useState } from 'react';
import Navigation from '@/components/Navigation';
import Lightbox from '@/components/Lightbox';
import { collections, getSpreads, type Collection } from '@/lib/gallery';
import styles from './gallery.module.css';

export default function Gallery({ collection }: { collection: Collection }) {
  const gridSources = useRef(new Map<string, string>());
  const [selected, setSelected] = useState<{ index: number; preview?: string } | null>(null);
  const rows = getSpreads(collection);
  const images = rows.flat();

  function select(index: number) {
    // Reuse the loaded grid image while the larger rendition downloads.
    setSelected({ index, preview: gridSources.current.get(images[index].src) });
  }

  return (
    <div id="top" className={styles.page}>
      <Navigation currentPage="gallery" />
      <main className={styles.main}>
        <header className={styles.header}>
          <div>
            <div className={styles.label}>Gallery</div>
            <h1>Quiet <em>moments</em></h1>
          </div>
          <nav aria-label="Filter photographs" className={styles.filters}>
            {Object.entries(collections).map(([slug, name]) => (
              <Link key={slug} href={slug === 'all' ? '/gallery' : '/gallery/' + slug}
                aria-current={slug === collection ? 'page' : undefined}>{name}</Link>
            ))}
          </nav>
        </header>
        {rows.map((row, r) => (
          <div key={row[0].src} className={styles.row}>
            {row.map(photo => {
              const index = images.indexOf(photo);
              const ratio = photo.width / photo.height;
              return (
                <button type="button" key={photo.src} className={styles.print}
                  style={{ flexGrow: ratio }} onClick={() => select(index)}
                  aria-label={'Enlarge ' + photo.alt}>
                  <Image {...{ src: photo.src, alt: photo.alt, width: photo.width, height: photo.height }}
                    priority={r === 0} quality={88}
                    onLoad={event => { gridSources.current.set(photo.src, event.currentTarget.currentSrc); }}
                    sizes={`(max-width: 700px) 88vw, ${row.length === 1 ? 84 : ratio > 1 ? 62 : 40}vw`} />
                  <span className={styles.caption}>
                    <span className={styles.number}>{String(index + 1).padStart(2, '0')}</span>
                    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor">
                      <path d="M2 6V2h4m4 0h4v4m0 4v4h-4m-4 0H2v-4"/>
                    </svg>
                  </span>
                </button>
              );
            })}
          </div>
        ))}
        <footer className={styles.footer}>
          <span>{images.length} {images.length === 1 ? 'photograph' : 'photographs'}</span>
          <a href="#top">Back to top &#8593;</a>
        </footer>
      </main>
      {selected !== null && (
        <Lightbox photo={images[selected.index]} preview={selected.preview}
          count={images.length} currentIndex={selected.index}
          onClose={() => setSelected(null)} onNavigate={select} />
      )}
    </div>
  );
}
