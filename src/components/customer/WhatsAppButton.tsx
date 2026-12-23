import { MessageCircle } from 'lucide-react';

const number = String(import.meta.env.VITE_WHATSAPP_NUMBER || '').replace(/\D/g, '');

// Invisible tant que VITE_WHATSAPP_NUMBER (ex. 213550123456) n'est pas défini.
export default function WhatsAppButton({ message }: { message: string }) {
  if (!number) return null;
  return (
    <a href={`https://wa.me/${number}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer"
      className="tap mt-4 h-11 rounded-xl border border-green-600/40 bg-white text-green-700 text-sm font-medium flex items-center justify-center gap-2">
      <MessageCircle size={17} /> عندك سؤال؟ راسلنا على واتساب
    </a>
  );
}
