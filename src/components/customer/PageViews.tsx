import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { pageView } from '../../lib/pixel';

export default function PageViews() {
  const { pathname } = useLocation();
  useEffect(() => { if (!pathname.startsWith('/admin')) pageView(); }, [pathname]);
  return null;
}
