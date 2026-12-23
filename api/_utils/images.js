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
