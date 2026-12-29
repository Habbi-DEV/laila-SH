import { env } from 'cloudflare:workers';

// « sharp » ne tourne pas chez Cloudflare. wrangler.jsonc met ce fichier à sa place :
// les mêmes appels passent par Cloudflare Images. Seules les fonctions utilisées par /api existent.
const FIT = { inside: 'scale-down', cover: 'cover' };

export default function sharp(buffer) {
  const size = {}, out = {};
  const chain = {
    rotate: () => chain, // le sens de la photo est déjà corrigé par Cloudflare
    resize(width, height, { fit = 'cover' } = {}) { Object.assign(size, { width, height, fit: FIT[fit] }); return chain; },
    flatten() { size.background = '#ffffff'; return chain; },
    webp({ quality }) { Object.assign(out, { format: 'image/webp', quality }); return chain; },
    jpeg({ quality }) { Object.assign(out, { format: 'image/jpeg', quality }); return chain; },
    async toBuffer() {
      const done = await env.IMAGES.input(new Blob([buffer]).stream()).transform(size).output(out);
      return Buffer.from(await done.response().arrayBuffer());
    },
    async metadata() {
      const { format, width, height } = await env.IMAGES.info(new Blob([buffer]).stream());
      return { format: format.replace('image/', ''), width, height };
    },
  };
  return chain;
}
