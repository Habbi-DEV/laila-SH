import { useRef, useState } from 'react';
import { useLang } from '../../lib/i18n';
import Img from './Img';
import PhotoViewer from './PhotoViewer';

const GAP = 8; // gap-2

// Photos à faire glisser (défilement natif). À monter avec une `key` par couleur pour repartir de la première.
export default function PhotoCarousel({ images, name }: { images: string[]; name: string }) {
  const { t } = useLang();
  const track = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState(0);
  const [viewer, setViewer] = useState<number | null>(null);
  const go = (i: number, behavior: ScrollBehavior = 'smooth') => track.current?.scrollTo({ left: i * (track.current.clientWidth + GAP), behavior });

  return (
    <div dir="ltr">
      <div className="relative h-[min(calc(82.8vw+42px),56svh)] md:h-auto md:aspect-[4/5] md:rounded-3xl overflow-hidden bg-lavender">
        {images.length ? (
          <div ref={track} onScroll={e => setIdx(Math.round(e.currentTarget.scrollLeft / (e.currentTarget.clientWidth + GAP)))}
            className="h-full flex gap-2 overflow-x-auto snap-x snap-mandatory no-scrollbar">
            {images.map((src, i) => (
              <button key={i} aria-label={t(`Agrandir la photo ${i + 1}`, `تكبير الصورة ${i + 1}`)} onClick={() => setViewer(i)}
                className="w-full h-full shrink-0 snap-center snap-always cursor-zoom-in outline-offset-[-3px]">
                <Img width={960} loading={i ? 'lazy' : 'eager'} fetchPriority={i ? 'low' : 'high'} src={src} alt={`${name} ${i + 1}`} className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        ) : <div className="w-full h-full shimmer" />}
        <div className="md:hidden pointer-events-none absolute inset-0 bg-linear-to-b from-transparent from-40% to-black/30" />
        {images.length > 1 && (
          <div className="md:hidden absolute bottom-[57px] left-1/2 -translate-x-1/2 flex items-center gap-[3px]">
            {images.map((_, i) => (
              <button key={i} aria-label={t(`Photo ${i + 1}`, `الصورة ${i + 1}`)} aria-current={i === idx} onClick={() => go(i)}
                className={`relative h-[10px] rounded-full transition-all after:absolute after:-inset-y-4 after:-inset-x-0.5 ${i === idx ? 'w-6 bg-burgundy' : 'w-[10px] bg-white/75'}`} />
            ))}
          </div>
        )}
      </div>
      {images.length > 1 && (
        <div className="hidden md:flex gap-2 mt-3 flex-wrap">
          {images.map((src, i) => (
            <button key={i} aria-label={t(`Photo ${i + 1}`, `الصورة ${i + 1}`)} aria-current={i === idx} onClick={() => go(i)}
              className={`tap w-18 aspect-square rounded-xl overflow-hidden border-2 ${i === idx ? 'border-burgundy' : 'border-transparent'}`}>
              <Img width={128} src={src} className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
      {viewer !== null && <PhotoViewer images={images} name={name} start={viewer} onClose={last => { setViewer(null); setIdx(last); go(last, 'instant'); }} />}
    </div>
  );
}
