import supabase from './_utils/db-client.js';
import { SITE } from './_utils/http.js';

export default async function handler(req, res) {
  const [{ data: products, error }, { data: categories, error: cerr }] = await Promise.all([
    supabase.from('products').select('id').eq('status', 'active'),
    supabase.from('categories').select('slug'),
  ]);
  if (error || cerr) return res.status(500).send('Erreur');
  const urls = ['/', '/shop', '/about', '/terms', '/privacy.html', ...categories.map(c => `/shop/${encodeURIComponent(c.slug)}`), ...products.map(p => `/product/${p.id}`)];
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=3600');
  return res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(u => `<url><loc>${SITE}${u}</loc></url>`).join('')}</urlset>`);
}
