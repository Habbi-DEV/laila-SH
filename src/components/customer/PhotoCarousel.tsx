import { useRef, useState } from 'react';
import Img from './Img';

const GAP = 8; // gap-2

// Photos à faire glisser (défilement natif). À monter avec une `key` par couleur pour repartir de la première.
export default function PhotoCarousel({ images, name }: { images: string[]; name: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState(0);
  const go = (i: number) => track.current?.scrollTo({ left: i * (track.current.clientWidth + GAP), behavior: 'smooth' });

  return (
    <div dir="ltr">
      <div className="relative h-[min(125vw,50svh)] min-h-72 md:h-auto md:aspect-[4/5] md:rounded-3xl overflow-hidden bg-lavender">
        {images.length ? (
          <div ref={track} onScroll={e => setIdx(Math.round(e.currentTarget.scrollLeft / (e.currentTarget.clientWidth + GAP)))}
            className="h-full flex gap-2 overflow-x-auto snap-x snap-mandatory no-scrollbar">
            {images.map((src, i) => (
              <Img key={i} width={960} loading={i ? 'lazy' : 'eager'} fetchPriority={i ? 'low' : 'high'} src={src} alt={`${name} ${i + 1}`}
                className="w-full h-full shrink-0 snap-center snap-always object-cover" />
            ))}
          </div>
        ) : <div className="w-full h-full shimmer" />}
        {images.length > 1 && (
          <div className="md:hidden absolute bottom-10 left-1/2 -translate-x-1/2 flex items-center rounded-full bg-white/80 px-1.5">
            {images.map((_, i) => (
              <button key={i} aria-label={`الصورة ${i + 1}`} aria-current={i === idx} onClick={() => go(i)} className="px-1 py-2.5">
                <span className={`block h-2 rounded-full transition-all ${i === idx ? 'w-6 bg-burgundy' : 'w-2 bg-ink/30'}`} />
              </button>
            ))}
          </div>
        )}
      </div>
      {images.length > 1 && (
        <div className="hidden md:flex gap-2 mt-3 flex-wrap">
          {images.map((src, i) => (
            <button key={i} aria-label={`الصورة ${i + 1}`} aria-current={i === idx} onClick={() => go(i)}
              className={`tap w-18 aspect-square rounded-xl overflow-hidden border-2 ${i === idx ? 'border-burgundy' : 'border-transparent'}`}>
              <Img width={128} src={src} className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
