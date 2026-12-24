import sharp from 'sharp';
import supabase from './db-client.js';
import { HttpError } from './http.js';

const BUCKET = 'product-images';
const MARKER = `/storage/v1/object/public/${BUCKET}/`;

export async function toWebp(buffer) {
  try {
    return await sharp(buffer).rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 75 }).toBuffer();
  } catch {
    throw new HttpError(400, 'Image illisible : utilisez JPG, PNG ou WebP');
  }
}

// Le type annoncé par le navigateur ne suffit pas : on lit vraiment le fichier.
export async function isWebp(buffer) {
  const meta = await sharp(buffer).metadata().catch(() => null);
  return meta?.format === 'webp' && Math.max(meta.width, meta.height) <= 1600;
}

export async function saveWebp(path, buffer, upsert = false) {
  const bucket = supabase.storage.from(BUCKET);
  const { error } = await bucket.upload(path, buffer, { contentType: 'image/webp', cacheControl: '31536000', upsert });
  if (error) throw error;
  return bucket.getPublicUrl(path).data.publicUrl;
}

const convertible = url => typeof url === 'string' && url.includes(MARKER) && !/\.webp$/i.test(url);

async function readRows() {
  const [v, c] = await Promise.all([
    supabase.from('product_variants').select('id,images'),
    supabase.from('categories').select('id,image'),
  ]);
  if (v.error) throw v.error;
  if (c.error) throw c.error;
  return { variants: v.data, categories: c.data };
}

export async function pendingImages() {
  const { variants, categories } = await readRows();
  return [...new Set([...variants.flatMap(v => v.images || []), ...categories.map(c => c.image)].filter(convertible))];
}

// Crée la version WebP d'une ancienne photo puis remplace son adresse partout où elle sert.
// L'original reste dans Supabase : les anciennes commandes et les paniers y font référence.
export async function convertImage(url) {
  if (!(await pendingImages()).includes(url)) throw new HttpError(404, 'Photo introuvable ou déjà convertie');
  const path = decodeURIComponent(url.slice(url.indexOf(MARKER) + MARKER.length));
  const { data: file, error } = await supabase.storage.from(BUCKET).download(path);
  if (error) throw error;
  const original = Buffer.from(await file.arrayBuffer());
  const webp = await toWebp(original);
  const newUrl = await saveWebp(`${path.replace(/\.[^./]*$/, '')}.webp`, webp, true);

  // Relu ici : la fiche a pu être modifiée pendant la conversion.
  const { variants, categories } = await readRows();
  const writes = [
    ...variants.filter(v => v.images?.includes(url)).map(v =>
      supabase.from('product_variants').update({ images: v.images.map(i => (i === url ? newUrl : i)) }).eq('id', v.id)),
    ...categories.filter(c => c.image === url).map(c => supabase.from('categories').update({ image: newUrl }).eq('id', c.id)),
  ];
  for (const { error: werr } of await Promise.all(writes)) if (werr) throw werr;
  return { url: newUrl, before: original.length, after: webp.length };
}

// Supabase limite chaque lecture à 1000 lignes : il faut tout lire avant de juger une photo inutile.
async function readAll(query) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await query(from, from + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

const fileName = url => {
  if (typeof url !== 'string' || !url.includes(MARKER)) return null;
  const path = url.slice(url.indexOf(MARKER) + MARKER.length).split('?')[0];
  try { return decodeURIComponent(path); } catch { return path; }
};

// Photos qui ne servent à aucun produit, catégorie ou commande. Celles de moins de 24 h sont
// ignorées : elles peuvent appartenir à une fiche en cours de saisie.
export async function unusedImages() {
  const table = (name, cols) => readAll((from, to) => supabase.from(name).select(cols).order('id').range(from, to));
  const [files, variants, categories, orders] = await Promise.all([
    readAll((from, to) => supabase.storage.from(BUCKET).list('', { limit: to - from + 1, offset: from, sortBy: { column: 'name', order: 'asc' } })),
    table('product_variants', 'id,images'),
    table('categories', 'id,image'),
    table('orders', 'id,items'),
  ]);
  const used = new Set([
    ...variants.flatMap(v => v.images || []),
    ...categories.map(c => c.image),
    ...orders.flatMap(o => (o.items || []).map(i => i.image)),
  ].map(fileName));
  const dayAgo = Date.now() - 86_400_000;
  return files
    .filter(f => f.id && !used.has(f.name) && new Date(f.created_at).getTime() < dayAgo)
    .map(f => ({ name: f.name, size: f.metadata?.size || 0 }));
}

// Ne supprime que ce que l'administrateur a vu et confirmé, et qui est toujours inutilisé.
export async function deleteUnused(names) {
  if (!Array.isArray(names) || !names.length) throw new HttpError(400, 'Aucune photo à supprimer');
  const asked = new Set(names);
  const targets = (await unusedImages()).filter(f => asked.has(f.name)).map(f => f.name);
  if (!targets.length) return { deleted: 0 };
  const { data, error } = await supabase.storage.from(BUCKET).remove(targets);
  if (error) throw error;
  return { deleted: data.length };
}
