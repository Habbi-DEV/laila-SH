import { useLang } from '../../lib/i18n';
import { BackButton, CartButton, LangButton, roundButton } from './HeaderButtons';
import { HeartIcon } from './ProductIcons';

interface Props { name: string; solid: boolean; favorite: boolean; onFavorite: () => void }

// Téléphone : boutons ronds posés sur la photo, puis barre blanche avec le nom une fois la photo passée.
export default function ProductHeader({ name, solid, favorite, onFavorite }: Props) {
  const { t } = useLang();
  const shade = 'shadow-[0_3px_12px_-4px_rgba(0,0,0,0.25)]';
  return (
    <header dir="ltr" className={`md:hidden fixed top-0 inset-x-0 z-40 pointer-events-none transition-colors ${solid ? 'bg-white/95 backdrop-blur-xl shadow-[0_4px_16px_-8px_rgba(0,0,0,0.2)]' : ''}`}>
      <div className={`max-w-md mx-auto px-[23px] flex items-center gap-2 transition-all ${solid ? 'py-1.5' : 'py-[23px]'}`}>
        <BackButton className={shade} />
        <span aria-hidden className={`flex-1 min-w-0 truncate text-center text-[16px] font-bold transition-opacity ${solid ? '' : 'opacity-0'}`}>{name}</span>
        {!solid && <LangButton className={shade} />}
        <button aria-label={t('Ajouter aux favoris', 'أضف إلى المفضلة')} aria-pressed={favorite} onClick={onFavorite} className={`${roundButton} ${shade} text-burgundy!`}><HeartIcon on={favorite} /></button>
        <CartButton className={shade} />
      </div>
    </header>
  );
}
