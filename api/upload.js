import { toWebp, isWebp, saveWebp, pendingImages, convertImage, unusedImages, deleteUnused } from './_utils/images.js';
import { requireAdmin } from './_utils/verify-admin.js';
import { HttpError, sendError } from './_utils/http.js';

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    await requireAdmin(req);

    if (req.query?.type === 'convert') {
      if (req.method === 'GET') return res.status(200).json({ urls: await pendingImages() });
      if (req.method === 'POST') return res.status(200).json(await convertImage(req.body?.url));
    }

    if (req.query?.type === 'unused') {
      if (req.method === 'GET') return res.status(200).json({ files: await unusedImages() });
      if (req.method === 'POST') return res.status(200).json(await deleteUnused(req.body?.names));
    }

    if (req.method === 'POST') {
      const { fileName, fileBase64, contentType } = req.body || {};
      if (!fileBase64) throw new HttpError(400, 'Photo manquante');
      
      if (!ALLOWED.includes(contentType)) throw new HttpError(400, 'Format non accepté : utilisez JPG, PNG ou WebP');
      // Le navigateur envoie déjà du WebP, sauf Safari (iPhone, Mac).
      const raw = Buffer.from(fileBase64, 'base64');
      const buffer = contentType === 'image/webp' && await isWebp(raw) ? raw : await toWebp(raw);
      const base = String(fileName || 'image').replace(/\.[^.]*$/, '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
      const path = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${base}.webp`;
      
      return res.status(200).json({ url: await saveWebp(path, buffer), path });
    }
    
    res.status(405).json({ error: 'Méthode non autorisée' });
  } catch (err) {
    return sendError(res, err, 'upload');
  }
}