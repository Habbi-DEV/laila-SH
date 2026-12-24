import { Star } from 'lucide-react';

export default function Stars({ value, size = 16, label }: { value: number; size?: number; label?: string }) {
  return (
    <span dir="ltr" role="img" aria-label={label || `${value}/5`} className="inline-flex gap-0.5 text-[#F5A623]">
      {[1, 2, 3, 4, 5].map(n => <Star key={n} size={size} aria-hidden fill={n <= Math.round(value) ? 'currentColor' : 'none'} />)}
    </span>
  );
}
