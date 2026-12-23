import { useEffect } from 'react';

const SITE = 'Laila Shoes';

export function usePageMeta(title?: string, description?: string) {
  useEffect(() => {
    document.title = title ? `${title} — ${SITE}` : `${SITE} — Chaussures et sacs pour femme en Algérie`;
    const tag = document.querySelector('meta[name="description"]');
    if (tag && description) tag.setAttribute('content', description.slice(0, 160));
  }, [title, description]);
}
