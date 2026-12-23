import { useEffect } from 'react';
import { useLang } from './i18n';

const SITE = 'Laila Shoes';

export function usePageMeta(title?: string, description?: string) {
  const { lang, t } = useLang();
  const home = t('Chaussures et sacs pour femme en Algérie', 'أحذية وحقائب نسائية في الجزائر');
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = title ? `${title} — ${SITE}` : `${SITE} — ${home}`;
    const tag = document.querySelector('meta[name="description"]');
    if (tag && description) tag.setAttribute('content', description.slice(0, 160));
  }, [title, description, lang, home]);
}
