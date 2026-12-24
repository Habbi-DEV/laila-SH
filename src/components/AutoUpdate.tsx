import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

const script = (doc: ParentNode) => doc.querySelector('script[type="module"][src*="/assets/index-"]')?.getAttribute('src') || '';
const mine = script(document);

// Une seule tentative par version : jamais de rechargement en boucle.
function reload(version: string) {
  try {
    if (sessionStorage.getItem('laila_version') === version) return;
    sessionStorage.setItem('laila_version', version);
  } catch { return; }
  window.location.reload();
}

// Une saisie en cours ou des photos en attente seraient perdues : on attend alors le changement de page.
const busy = () => !!document.querySelector('input[type=file], [role=dialog]')
  || [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input, textarea, select')].some(e =>
    e instanceof HTMLSelectElement ? e.selectedIndex > 0 : e.type === 'checkbox' || e.type === 'radio' ? (e as HTMLInputElement).checked : e.value);

// Un onglet laissé ouvert garde l'ancien site. Au retour sur la page, on passe à la version publiée.
export default function AutoUpdate() {
  const { pathname } = useLocation();
  const next = useRef('');
  const first = useRef(pathname);

  useEffect(() => {
    let last = Date.now();
    const check = async () => {
      if (document.visibilityState !== 'visible' || !mine || Date.now() - last < 30_000) return;
      last = Date.now();
      try {
        const r = await fetch('/', { cache: 'no-store' });
        const live = r.ok ? script(new DOMParser().parseFromString(await r.text(), 'text/html')) : '';
        if (!live || live === mine) return;
        next.current = live;
        if (!busy()) reload(live);
      } catch { /* hors ligne : au prochain retour */ }
    };
    const missing = () => reload(`chunk ${mine}`); // fichier d'une ancienne version, retiré du serveur
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    window.addEventListener('vite:preloadError', missing);
    const timer = setInterval(check, 5 * 60_000);
    return () => {
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pageshow', check);
      window.removeEventListener('vite:preloadError', missing);
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (pathname === first.current) return;
    first.current = pathname;
    if (next.current) reload(next.current);
  }, [pathname]);
  return null;
}
