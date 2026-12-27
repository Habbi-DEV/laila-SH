// Illizi, Tindouf, Bordj Badji Mokhtar, Djanet : ZR Express n'y livre pas.
export const CLOSED_WILAYAS = [33, 37, 50, 56];
export const openOnly = wilayas => wilayas.filter(w => !CLOSED_WILAYAS.includes(w.id));
