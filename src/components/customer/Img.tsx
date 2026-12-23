import { useState, type ImgHTMLAttributes } from 'react';

// Largeurs autorisées dans vercel.json > images.sizes
type Width = 128 | 480 | 960;

function optimized(src: string, width: Width) {
  if (!import.meta.env.PROD || !/^https:\/\/[^/]+\.supabase\.co\//.test(src)) return src;
  return `/_vercel/image?url=${encodeURIComponent(src)}&w=${width}&q=75`;
}

interface Props extends ImgHTMLAttributes<HTMLImageElement> { src: string; width: Width }

// Image redimensionnée par Vercel ; revient à l'original si l'optimisation échoue.
export default function Img({ src, width, alt = '', ...rest }: Props) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <img loading="lazy" decoding="async" {...rest} alt={alt}
      src={failed === src ? src : optimized(src, width)}
      onError={() => setFailed(src)} />
  );
}
