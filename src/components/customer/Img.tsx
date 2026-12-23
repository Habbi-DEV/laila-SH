import { useState, type ImgHTMLAttributes } from 'react';

// Largeurs autorisées dans vercel.json > images.sizes
type Width = 128 | 480 | 640 | 960;

function optimized(src: string, width: Width) {
  if (/^\/images\/[\w-]+\.jpg$/.test(src)) return src.replace('.jpg', '.webp'); // versions fournies dans public/
  if (!import.meta.env.PROD || !/^https:\/\/[^/]+\.supabase\.co\//.test(src)) return src;
  return `/_vercel/image?url=${encodeURIComponent(src)}&w=${width}&q=75`;
}

interface Props extends ImgHTMLAttributes<HTMLImageElement> { src: string; width: Width }

// Image redimensionnée par Vercel ; revient à l'original si l'optimisation échoue.
export default function Img({ src, width, alt = '', ...rest }: Props) {
  const [failed, setFailed] = useState<string | null>(null);
  const src1 = failed === src ? src : optimized(src, width);
  // Grande photo : le téléphone choisit la taille adaptée à son écran.
  const responsive = width === 960 && src1.startsWith('/_vercel/');
  return (
    <img loading="lazy" decoding={rest.loading === 'eager' ? 'sync' : 'async'} {...rest} alt={alt}
      srcSet={responsive ? ([480, 640, 960] as const).map(w => `${optimized(src, w)} ${w}w`).join(', ') : undefined}
      sizes={responsive ? rest.sizes ?? '(min-width: 768px) 480px, 100vw' : undefined}
      src={src1}
      onError={() => setFailed(src)} />
  );
}
