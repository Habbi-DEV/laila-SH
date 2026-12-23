import sharp from 'sharp';
import supabase from './_utils/db-client.js';
import { verifyAdmin } from './_utils/verify-admin.js';
import { HttpError, sendError } from './_utils/http.js';

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];

// Tout est enregistré en WebP. Le navigateur envoie déjà du WebP, sauf Safari (iPhone, Mac).
async function toWebp(buffer, contentType) {
  if (contentType === 'image/webp') return buffer;
  try {
    return await sharp(buffer).rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 75 }).toBuffer();
  } catch {
    throw new HttpError(400, 'Image illisible : utilisez JPG, PNG ou WebP');
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(204).end();

  const admin = await verifyAdmin(req);
  if (!admin) return res.status(403).json({ error: 'مطلوب صلاحية مدير نظام لرفع الصور والملفات' });

  try {
    if (req.method === 'POST') {
      const { fileName, fileBase64, contentType } = req.body;
      if (!fileBase64) return res.status(400).json({ error: 'بيانات الملف المرفوع غير مكتملة' });
      
      if (!ALLOWED.includes(contentType)) throw new HttpError(400, 'Format non accepté : utilisez JPG, PNG ou WebP');
      const buffer = await toWebp(Buffer.from(fileBase64, 'base64'), contentType);
      const base = String(fileName || 'image').replace(/\.[^.]*$/, '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
      const path = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${base}.webp`;
      
      const { data, error } = await supabase.storage.from('product-images').upload(path, buffer, {
        contentType: 'image/webp',
        cacheControl: '31536000',
        upsert: false
      });
      
      if (error) throw error;
      
      const { data: urlData } = supabase.storage.from('product-images').getPublicUrl(path);
      return res.status(200).json({ url: urlData.publicUrl, path });
    }
    
    res.status(405).json({ error: 'الطريقة المطلوبة للطلب غير مدعومة' });
  } catch (err) {
    return sendError(res, err, 'upload');
  }
}