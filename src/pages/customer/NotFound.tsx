import { Link } from 'react-router-dom';
import TopBar from '../../components/customer/TopBar';
import BottomNav from '../../components/customer/BottomNav';
import { usePageMeta } from '../../lib/usePageMeta';

export default function NotFound() {
  usePageMeta('Page introuvable');
  return (
    <div className="min-h-screen bg-ivory">
      <TopBar />
      <main className="max-w-md mx-auto px-5 py-28 text-center">
        <h1 className="font-serif text-2xl">Page introuvable</h1>
        <p className="text-sm text-ink/60 mt-2">Ce lien n’existe pas ou n’est plus disponible.</p>
        <Link to="/shop" className="tap inline-block mt-6 bg-burgundy text-white text-sm px-6 py-3 rounded-xl">Voir la boutique</Link>
      </main>
      <BottomNav />
    </div>
  );
}
