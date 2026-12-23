import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useLang } from '../../lib/i18n';
import Img from './Img';

const MAX = 4;
const round = 'tap w-[46px] h-[46px] rounded-full bg-white/15 text-white flex items-center justify-center';

interface Point { x: number; y: number }
interface SlideProps { src: string; alt: string; active: boolean; zoomed: boolean; onZoom: (z: boolean) => void; onFade: (opacity: number) => void; onClose: () => void }

// Une photo : double appui ou pincement pour zoomer, glisser pour se déplacer, glisser verticalement pour fermer.
function Slide({ src, alt, active, zoomed, onZoom, onFade, onClose }: SlideProps) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const view = useRef({ s: 1, x: 0, y: 0 });
  const fingers = useRef(new Map<number, Point>());
  const from = useRef({ s: 1, x: 0, y: 0, cx: 0, cy: 0, dist: 0 });
  const moved = useRef(false);
  const pinched = useRef(false);
  const lastTap = useRef({ time: 0, x: 0, y: 0 });

  const apply = (next: { s: number; x: number; y: number }, smooth: boolean) => {
    const el = frame.current, b = box.current;
    if (!el || !b) return;
    const s = Math.min(MAX, Math.max(1, next.s));
    const maxX = Math.max(0, (el.offsetWidth * s - b.clientWidth) / 2);
    const maxY = Math.max(0, (el.offsetHeight * s - b.clientHeight) / 2);
    const x = Math.min(maxX, Math.max(-maxX, next.x));
    // À l'échelle 1, le déplacement vertical sert à fermer.
    const y = s === 1 ? next.y : Math.min(maxY, Math.max(-maxY, next.y));
    view.current = { s, x, y };
    el.style.transition = smooth ? 'transform .28s cubic-bezier(.2,.8,.2,1)' : 'none';
    el.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
  };
  const reset = () => { apply({ s: 1, x: 0, y: 0 }, true); onZoom(false); };

  // Photo quittée : elle reprend sa taille normale.
  useEffect(() => {
    if (active || !frame.current) return;
    view.current = { s: 1, x: 0, y: 0 };
    frame.current.style.transform = '';
  }, [active]);

  const local = (p: Point) => {
    const r = box.current!.getBoundingClientRect();
    return { x: p.x - r.left - r.width / 2, y: p.y - r.top - r.height / 2 };
  };
  const begin = () => {
    const [a, b] = [...fingers.current.values()];
    from.current = { ...view.current, cx: b ? (a.x + b.x) / 2 : a.x, cy: b ? (a.y + b.y) / 2 : a.y, dist: b ? Math.hypot(a.x - b.x, a.y - b.y) : 0 };
  };

  const down = (e: PointerEvent) => {
    if (e.button) return;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.current.size === 1) { moved.current = false; pinched.current = false; } else pinched.current = true;
    begin();
  };

  const move = (e: PointerEvent) => {
    if (!fingers.current.has(e.pointerId)) return;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const [a, b] = [...fingers.current.values()];
    const f = from.current;
    if (b) {
      const s = Math.min(MAX, Math.max(1, f.s * Math.hypot(a.x - b.x, a.y - b.y) / (f.dist || 1)));
      const c0 = local({ x: f.cx, y: f.cy }), c = local({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      apply({ s, x: c.x - (c0.x - f.x) * s / f.s, y: s === 1 ? 0 : c.y - (c0.y - f.y) * s / f.s }, false);
      return;
    }
    const dx = a.x - f.cx, dy = a.y - f.cy;
    if (!moved.current) {
      if (Math.hypot(dx, dy) < 8) return;
      moved.current = true;
      box.current?.setPointerCapture(e.pointerId);
    }
    if (view.current.s > 1) apply({ s: view.current.s, x: f.x + dx, y: f.y + dy }, false);
    else if (e.pointerType !== 'mouse' && !pinched.current) { apply({ s: 1, x: 0, y: dy }, false); onFade(1 - Math.min(0.6, Math.abs(dy) / 400)); }
  };

  const up = (e: PointerEvent) => {
    if (!fingers.current.delete(e.pointerId)) return;
    if (fingers.current.size) { begin(); return; }
    onFade(1);
    const { s, y } = view.current;
    if (s > 1) onZoom(true);
    if (moved.current || pinched.current || e.type === 'pointercancel') {
      if (s === 1) { if (e.type !== 'pointercancel' && Math.abs(y) > 100) onClose(); else reset(); }
      return;
    }
    const r = frame.current!.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) { onClose(); return; }
    const last = lastTap.current;
    const twice = e.timeStamp - last.time < 300 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 40;
    lastTap.current = twice ? { time: 0, x: 0, y: 0 } : { time: e.timeStamp, x: e.clientX, y: e.clientY };
    if (!twice && e.pointerType !== 'mouse') return;
    if (s > 1) { reset(); return; }
    const p = local({ x: e.clientX, y: e.clientY });
    apply({ s: 2.5, x: -p.x * 1.5, y: -p.y * 1.5 }, true);
    onZoom(true);
  };

  return (
    <div ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      className={`w-full h-full shrink-0 snap-center snap-always px-3 overflow-hidden flex items-center justify-center select-none ${zoomed ? 'touch-none cursor-zoom-out' : 'touch-pan-x'}`}>
      <div ref={frame} className={`max-w-full max-h-full ${zoomed ? '' : 'cursor-zoom-in'}`}>
        <Img width={960} sizes="200vw" loading="eager" src={src} alt={alt} draggable={false} className="block max-w-full max-h-[calc(100dvh-196px)] rounded-[18px]" />
      </div>
    </div>
  );
}

interface Props { images: string[]; name: string; start: number; onClose: (last: number) => void }

// Photo en plein écran. La touche « retour » du téléphone ferme la photo, pas la page.
export default function PhotoViewer({ images, name, start, onClose }: Props) {
  const { t } = useLang();
  const dialog = useRef<HTMLDialogElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState(start);
  const [zoomed, setZoomed] = useState(false);
  const latest = useRef({ idx, onClose });
  useEffect(() => { latest.current = { idx, onClose }; });

  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    track.current!.scrollLeft = start * track.current!.clientWidth;
    if (!window.history.state?.photo) window.history.pushState({ ...window.history.state, photo: true }, '');
    const root = document.documentElement;
    root.style.overflow = 'hidden';
    let timer = 0;
    const back = () => {
      d.classList.add('closing');
      timer = window.setTimeout(() => latest.current.onClose(latest.current.idx), 180);
    };
    window.addEventListener('popstate', back);
    return () => { window.removeEventListener('popstate', back); clearTimeout(timer); root.style.overflow = ''; d.close(); };
  }, [start]);

  const close = () => { if (window.history.state?.photo) window.history.back(); };
  const go = (i: number) => {
    if (i < 0 || i >= images.length) return;
    setZoomed(false);
    track.current?.scrollTo({ left: i * track.current.clientWidth, behavior: 'smooth' });
  };
  const fade = (o: number) => dialog.current?.style.setProperty('--fade', String(o));

  return (
    <dialog ref={dialog} dir="ltr" aria-label={name} onCancel={e => { e.preventDefault(); close(); }}
      onKeyDown={e => { const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (step) { e.preventDefault(); go(idx + step); } }}
      className="photo-viewer fixed inset-0 m-0 w-full h-dvh max-w-none max-h-none overflow-hidden bg-transparent text-white outline-none">
      <div className="photo-pop relative h-full flex flex-col">
        <div className="h-[92px] shrink-0 px-[23px] flex items-center gap-3">
          <p lang="fr" className="flex-1 min-w-0 truncate text-[16px] font-bold">{name}</p>
          {images.length > 1 && <span aria-live="polite" className="text-[14px] font-semibold text-white/80">{idx + 1} / {images.length}</span>}
          <button autoFocus aria-label={t('Fermer', 'إغلاق')} onClick={close} className={round}><X size={22} /></button>
        </div>
        <div ref={track} onScroll={e => { const i = Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth); if (i !== idx) { setIdx(i); setZoomed(false); } }}
          className={`flex-1 min-h-0 flex snap-x snap-mandatory no-scrollbar ${zoomed ? 'overflow-hidden' : 'overflow-x-auto overflow-y-hidden'}`}>
          {images.map((src, i) => (
            <Slide key={i} src={src} alt={`${name} ${i + 1}`} active={i === idx} zoomed={zoomed && i === idx} onZoom={setZoomed} onFade={fade} onClose={close} />
          ))}
        </div>
        <div className="h-[104px] shrink-0 px-[23px] flex items-center justify-center gap-2.5">
          {images.length > 1 && images.map((src, i) => (
            <button key={i} aria-label={t(`Photo ${i + 1}`, `الصورة ${i + 1}`)} aria-current={i === idx} onClick={() => go(i)}
              className={`tap min-w-0 w-14 h-14 rounded-[14px] overflow-hidden transition-opacity ${i === idx ? 'ring-2 ring-white' : 'opacity-50'}`}>
              <Img width={128} src={src} className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
        {idx > 0 && <button aria-label={t('Photo précédente', 'الصورة السابقة')} onClick={() => go(idx - 1)} className={`${round} max-md:hidden absolute left-6 top-1/2 -translate-y-1/2`}><ChevronLeft /></button>}
        {idx < images.length - 1 && <button aria-label={t('Photo suivante', 'الصورة التالية')} onClick={() => go(idx + 1)} className={`${round} max-md:hidden absolute right-6 top-1/2 -translate-y-1/2`}><ChevronRight /></button>}
      </div>
    </dialog>
  );
}
