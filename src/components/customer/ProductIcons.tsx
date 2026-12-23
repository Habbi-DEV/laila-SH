// Icônes pleines de la page produit.
const base = { viewBox: '0 0 24 24', 'aria-hidden': true, fill: 'currentColor' } as const;

export const BackIcon = () => (
  <svg {...base} width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M8.5 5 3.5 9.5l5 4.5M4 9.5h7.5c5 0 8.5 3.5 8.5 9" /></svg>
);
export const HeartIcon = ({ on }: { on: boolean }) => (
  <svg {...base} width="24" height="24" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round"><path d="M12 20.5C5.5 16 2.8 12.6 2.8 8.9 2.8 6 5 4 7.5 4c1.9 0 3.5 1 4.5 2.8C13 5 14.600 4 16.500 4 19 4 21.200 6 21.200 8.900c0 3.700-2.700 7.100-9.200 11.600Z" /></svg>
);
export const CartIcon = ({ size = 24 }: { size?: number }) => (
  <svg {...base} width={size} height={size}><path d="M1.500 2.500h3.300c.5 0 .9.300 1 .800L6.300 5.500h15.200c.7 0 1.200.600 1 1.300l-1.900 7.400c-.1.500-.5.800-1 .8H8.400l.4 1.800h10.700a1 1 0 0 1 0 2H8c-.5 0-.9-.300-1-.8L4 4.500H1.500a1 1 0 0 1 0-2Z" /><circle cx="9.300" cy="21" r="1.700" /><circle cx="18" cy="21" r="1.700" /></svg>
);
export const TruckIcon = () => (
  <svg {...base} width="25" height="25"><path d="M3.500 4h9.700C14.200 4 15 4.800 15 5.800V8h2.300c.6 0 1.100.300 1.400.7l3.900 5c.3.300.4.700.4 1.100v2c0 1-.7 1.700-1.700 1.700h-.5a3 3 0 0 0-5.900 0H9.500a3 3 0 0 0-5.900 0h-.1C2 18.500 1.500 17.700 1.500 16.700V5.800C1.500 4.800 2.300 4 3.500 4Z" /><circle cx="6.500" cy="19" r="1.900" /><circle cx="17.800" cy="19" r="1.900" /><path d="M5 8.200h6.500M5 11.800h5" stroke="#F4F2FD" strokeWidth="1.700" strokeLinecap="round" /></svg>
);
export const PhoneIcon = () => (
  <svg {...base} width="24" height="24"><path d="M6.600 2.800 9 3c.7.100 1.200.500 1.400 1.200l.8 2.800c.2.700 0 1.300-.5 1.700L9.200 10c1.100 2.100 2.700 3.700 4.800 4.800l1.300-1.500c.4-.5 1.100-.7 1.700-.5l2.800.8c.7.200 1.100.7 1.200 1.400l.2 2.400c.1 1.700-1.200 3.200-3 3.200C10.200 20.600 3.400 13.800 3.400 5.800c0-1.800 1.500-3.100 3.200-3Z" /></svg>
);
export const BadgeIcon = () => (
  <svg {...base} width="25" height="25"><path d="m12 1.500 2.700 1.900 3.300-.1 1 3.100 2.700 1.900L20.600 12l1.100 3.700-2.700 1.900-1 3.100-3.300-.1L12 22.500l-2.700-1.900-3.300.1-1-3.100-2.700-1.900L3.400 12 2.300 8.300 5 6.400l1-3.100 3.300.1Z" strokeLinejoin="round" stroke="currentColor" /><path d="m8 12.300 2.800 2.700L16 9.500" fill="none" stroke="#fff" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
export const TagIcon = () => (
  <svg {...base} width="15" height="15"><path d="M3 2h8.300c.6 0 1.100.200 1.500.600l8.600 8.600c.8.800.8 2 0 2.800l-7.400 7.400c-.8.800-2 .8-2.800 0l-8.600-8.600c-.4-.4-.6-.900-.6-1.500V3c0-.6.400-1 1-1Zm4.300 7.300a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" /></svg>
);
export const HomeIcon = () => (
  <svg {...base} width="24" height="24"><path d="M10.700 2.900a2 2 0 0 1 2.600 0l7.500 6.400c.4.400.7.900.7 1.500V19a2.500 2.500 0 0 1-2.500 2.500h-3.500a.8.8 0 0 1-.8-.8v-4.200a1.500 1.500 0 0 0-1.500-1.500h-2.400a1.500 1.500 0 0 0-1.500 1.500v4.200a.8.8 0 0 1-.8.8H5A2.500 2.500 0 0 1 2.500 19v-8.200c0-.6.3-1.100.7-1.500Z" /></svg>
);
export const StoreIcon = () => (
  <svg {...base} width="24" height="24"><path d="M5.200 3h13.600c.5 0 .9.300 1.100.7l2 4.600c.6 2-.8 3.700-2.600 3.700a3 3 0 0 1-2.400-1.200A3.100 3.100 0 0 1 14.400 12c-1 0-1.900-.5-2.400-1.200A3.100 3.100 0 0 1 9.600 12c-1 0-1.900-.5-2.500-1.200A3 3 0 0 1 4.700 12C2.900 12 1.500 10.300 2.100 8.300l2-4.600c.2-.4.600-.7 1.100-.7Z" /><path d="M4 13.700c1.100.2 2.200 0 3.100-.5 1.500.8 3.400.8 4.900 0 1.500.8 3.400.8 4.900 0 .9.500 2 .7 3.100.5V19a2 2 0 0 1-2 2h-3v-3.500a1.500 1.500 0 0 0-1.500-1.500h-3A1.500 1.500 0 0 0 9 17.500V21H6a2 2 0 0 1-2-2Z" /></svg>
);
export const ReceiptIcon = () => (
  <svg {...base} width="24" height="24"><path d="M6.500 2h11A2.500 2.500 0 0 1 20 4.500v16.300c0 .7-.8 1.200-1.400.7l-1.900-1.300-2 1.400c-.3.200-.7.200-1 0L12 20.300l-1.700 1.300c-.3.200-.7.200-1 0l-2-1.400-1.900 1.300c-.6.500-1.400 0-1.400-.7V4.500A2.500 2.500 0 0 1 6.500 2Z" /><path d="M8 7.500h8M8 11.500h8M8 15.500h4.500" stroke="#F6F2FC" strokeWidth="1.700" strokeLinecap="round" /></svg>
);
