const MAX_SIDE = 1600;
const WEBP_QUALITY = 0.75;

// Réduit la photo et la convertit en WebP avant l'envoi : boutique plus rapide, et sous la
// limite de 4,5 Mo de Vercel. Safari ne sait pas créer de WebP : il envoie un JPEG de bonne
// qualité, que le serveur convertit (api/upload.js).
export async function compressImage(file: File): Promise<{ base64: string; type: string }> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(`« ${file.name} » n’est pas une image lisible (utilisez JPG, PNG ou WebP)`);
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; // fond des PNG transparents
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let url = canvas.toDataURL('image/webp', WEBP_QUALITY);
  if (!url.startsWith('data:image/webp')) url = canvas.toDataURL('image/jpeg', 0.92);
  const [head, base64] = url.split(',');
  return { base64, type: head.slice(5, head.indexOf(';')) };
}
