import { useEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

// Une nouvelle page s'ouvre en haut ; "retour" garde la position du navigateur.
export default function ScrollToTop() {
  const { pathname } = useLocation();
  const type = useNavigationType();
  useEffect(() => { if (type === 'PUSH') window.scrollTo(0, 0); }, [pathname, type]);
  return null;
}
