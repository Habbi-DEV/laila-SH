// Noms arabes des wilayas, par numéro (la base ne contient que les noms français).
export const WILAYA_AR: Record<number, string> = {
  1: 'أدرار', 2: 'الشلف', 3: 'الأغواط', 4: 'أم البواقي', 5: 'باتنة', 6: 'بجاية', 7: 'بسكرة', 8: 'بشار', 9: 'البليدة', 10: 'البويرة',
  11: 'تمنراست', 12: 'تبسة', 13: 'تلمسان', 14: 'تيارت', 15: 'تيزي وزو', 16: 'الجزائر', 17: 'الجلفة', 18: 'جيجل', 19: 'سطيف', 20: 'سعيدة',
  21: 'سكيكدة', 22: 'سيدي بلعباس', 23: 'عنابة', 24: 'قالمة', 25: 'قسنطينة', 26: 'المدية', 27: 'مستغانم', 28: 'المسيلة', 29: 'معسكر', 30: 'ورقلة',
  31: 'وهران', 32: 'البيض', 33: 'إليزي', 34: 'برج بوعريريج', 35: 'بومرداس', 36: 'الطارف', 37: 'تندوف', 38: 'تيسمسيلت', 39: 'الوادي', 40: 'خنشلة',
  41: 'سوق أهراس', 42: 'تيبازة', 43: 'ميلة', 44: 'عين الدفلى', 45: 'النعامة', 46: 'عين تموشنت', 47: 'غرداية', 48: 'غليزان', 49: 'تيميمون', 50: 'برج باجي مختار',
  51: 'أولاد جلال', 52: 'بني عباس', 53: 'عين صالح', 54: 'عين قزام', 55: 'تقرت', 56: 'جانت', 57: 'المغير', 58: 'المنيعة',
};

// Wilayas créées en 2026 (69 au total). ZR Express classe encore leurs communes sous
// l'ancienne wilaya : le client les trouve par leur nom, la commande garde l'ancienne.
export const NEW_WILAYAS: { fr: string; ar: string; parent: number }[] = [
  { fr: 'Aflou', ar: 'أفلو', parent: 3 },
  { fr: 'Aïn Oussera', ar: 'عين وسارة', parent: 17 },
  { fr: 'Barika', ar: 'بريكة', parent: 5 },
  { fr: 'Bir El Ater', ar: 'بئر العاتر', parent: 12 },
  { fr: 'Bou Saâda', ar: 'بوسعادة', parent: 28 },
  { fr: 'El Abiodh Sidi Cheikh', ar: 'الأبيض سيدي الشيخ', parent: 32 },
  { fr: 'El Aricha', ar: 'العريشة', parent: 13 },
  { fr: 'El Kantara', ar: 'القنطرة', parent: 7 },
  { fr: 'Ksar Chellala', ar: 'قصر الشلالة', parent: 14 },
  { fr: 'Ksar El Boukhari', ar: 'قصر البخاري', parent: 26 },
  { fr: 'Messaad', ar: 'مسعد', parent: 17 },
];
