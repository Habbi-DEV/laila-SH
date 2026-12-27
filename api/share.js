import sharp from 'sharp';
import supabase from './_utils/db-client.js';
import { SITE } from './_utils/http.js';
import { effectivePrice } from './_utils/pricing.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Photo d'une couleur en JPEG carré : Messenger n'affiche pas toujours le WebP.
async function photo(id, res) {
  const { data } = await supabase.from('product_variants').select('images').eq('id', id).maybeSingle();
  if (!data?.images?.[0]) return res.status(404).send('Photo introuvable');
  const source = await fetch(new URL(data.images[0], SITE), { signal: AbortSignal.timeout(8000) });
  if (!source.ok) throw new Error(`photo ${source.status}`);
  const jpeg = await sharp(Buffer.from(await source.arrayBuffer())).resize(800, 800, { fit: 'cover' }).flatten({ background: '#fff' }).jpeg({ quality: 80 }).toBuffer();
  res.setHeader('Content-Type', 'image/jpeg');
  res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400');
  return res.status(200).send(jpeg);
}

// Aperçu d'un produit pour WhatsApp, Facebook, etc. qui n'exécutent pas JavaScript.
// Seuls leurs robots arrivent ici (voir vercel.json) ; les visiteurs reçoivent la boutique.
export default async function handler(req, res) {
  const id = Number(req.query.id) || 0;
  const url = `${SITE}/product/${id}`;
  try {
    if (req.query.photo) return await photo(Number(req.query.photo) || 0, res);
    const [{ data: p }, { data: variants }] = await Promise.all([
      supabase.from('products').select('*').eq('id', id).eq('status', 'active').maybeSingle(),
      supabase.from('product_variants').select('images,is_default').eq('product_id', id),
    ]);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    if (!p) return res.status(404).send('<!doctype html><title>Produit introuvable — Laila Shoes</title>');
    const image = (variants || []).find(v => v.is_default)?.images?.[0] || variants?.[0]?.images?.[0] || `${SITE}/images/hero-campaign.jpg`;
    const title = `${p.name} — ${effectivePrice(Number(p.price), Number(p.discount || 0)).toFixed(0)} DA`;
    const description = (p.description || 'Paiement à la livraison dans toute l’Algérie.').slice(0, 200);
    res.setHeader('Cache-Control', 'public, s-maxage=600');
    return res.status(200).send(`<!doctype html><html lang="fr"><head><meta charset="utf-8">
<title>${esc(title)}</title><meta name="description" content="${esc(description)}"><link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="product"><meta property="og:site_name" content="Laila Shoes"><meta property="og:url" content="${esc(url)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:image" content="${esc(new URL(image, url).href)}">
<meta name="twitter:card" content="summary_large_image"></head><body><h1>${esc(p.name)}</h1><p>${esc(description)}</p></body></html>`);
  } catch (err) {
    console.error('share', err);
    return res.status(500).send('Erreur');
  }
}
