import type { AppLanguage, AppPage } from '../types/finance';

export function getLanguageDir(lang: AppLanguage): 'rtl' | 'ltr' {
  return lang === 'ar' ? 'rtl' : 'ltr';
}

export interface TranslationBundle {
  appName: string;
  tagline: string;
  online: string;
  offline: string;
  localSaved: string;
  lastSync: string;
  welcome: string;
  darkMode: string;
  lightMode: string;
  searchPlaceholder: string;
  globalSearch: string;
  quickOptions: string;
  fontSize: string;
  fontSmall: string;
  fontNormal: string;
  fontLarge: string;
  backup: string;
  syncNow: string;
  settings: string;
  notifications: string;
  trashBin: string;
  lockApp: string;
  collapseMenu: string;
  expandMenu: string;
  allSections: string;
  back: string;
  newOp: string;
  newShort: string;
  voice: string;
  // Dashboard
  currentBalance: string;
  availableBalance: string;
  monthlyExpenses: string;
  dueDebts: string;
  viewDetails: string;
  recentOperations: string;
  expenseDistribution: string;
  allLog: string;
  reports: string;
  manualEntry: string;
  addNewOp: string;
  exportPdf: string;
  smartVoice: string;
  scanReceipt: string;
  openFullExcel: string;
  grandTotal: string;
  // Groups
  groupMain: string;
  groupPlan: string;
  groupAccount: string;
  // Pages
  pages: Record<AppPage, string>;
  // Short rail labels
  railShort: Partial<Record<AppPage, string>>;
  // Settings
  settingsAccount: string;
  settingsLanguage: string;
  settingsAppearance: string;
  settingsVoiceOcr: string;
  settingsBackup: string;
  settingsSync: string;
  settingsSecurity: string;
  settingsData: string;
  // Trash
  trashTitle: string;
  trashEmpty: string;
  restore: string;
  deleteForever: string;
  emptyTrash: string;
  confirm: string;
  cancel: string;
  close: string;
  save: string;
}

const AR: TranslationBundle = {
  appName: 'ميزانيتي',
  tagline: 'إدارة مالية ذكية .. لحياة أفضل',
  online: 'متصل بالإنترنت',
  offline: 'وضع دون إنترنت',
  localSaved: 'محفوظ محلياً',
  lastSync: 'آخر تحديث',
  welcome: 'أهلاً بك',
  darkMode: 'الوضع الليلي',
  lightMode: 'الوضع الفاتح',
  searchPlaceholder: 'ابحث عن محل، مشتريات، دين، مبلغ أو تاريخ...',
  globalSearch: 'بحث شامل',
  quickOptions: 'خيارات سريعة',
  fontSize: 'حجم الخط',
  fontSmall: 'صغير',
  fontNormal: 'عادي',
  fontLarge: 'كبير',
  backup: 'النسخ الاحتياطي',
  syncNow: 'المزامنة الآن',
  settings: 'الإعدادات',
  notifications: 'التنبيهات',
  trashBin: 'سلة المحذوفات',
  lockApp: 'قفل التطبيق',
  collapseMenu: 'طي القائمة',
  expandMenu: 'توسيع القائمة',
  allSections: 'جميع الأقسام',
  back: 'رجوع',
  newOp: 'عملية جديدة',
  newShort: 'جديد',
  voice: 'صوت',
  currentBalance: 'الرصيد الحالي',
  availableBalance: 'الادخار / المتاح',
  monthlyExpenses: 'المصاريف الشهرية',
  dueDebts: 'الديون المستحقة',
  viewDetails: 'عرض التفاصيل',
  recentOperations: 'آخر العمليات المسجلة',
  expenseDistribution: 'توزيع المصاريف حسب الفئات',
  allLog: 'كل السجل',
  reports: 'التقارير',
  manualEntry: 'إدخال يدوي',
  addNewOp: 'عملية جديدة',
  exportPdf: 'تصدير PDF',
  smartVoice: 'تسجيل صوتي',
  scanReceipt: 'مسح فاتورة OCR',
  openFullExcel: 'فتح جدول إكسل',
  grandTotal: 'المجموع الكلي',
  groupMain: 'الرئيسية والإدارة',
  groupPlan: 'التخطيط والتقارير',
  groupAccount: 'الحساب والأمان',
  pages: {
    dashboard: 'الرئيسية',
    stores: 'المحلات',
    'store-detail': 'تفاصيل المحل',
    'daily-log': 'المشتريات اليومية',
    debts: 'بطاقات الديون',
    'monthly-debts': 'ديون الشهر',
    'external-debts': 'الديون الخارجية',
    payments: 'السداد والمصاريف',
    budget: 'الميزانية الشهرية',
    rollover: 'ترحيل الديون',
    reports: 'التقارير',
    notifications: 'التنبيهات',
    trash: 'سلة المحذوفات',
    profile: 'الحساب الشخصي',
    settings: 'الإعدادات',
    about: 'من نحن',
    contact: 'اتصل بنا',
  },
  railShort: {
    dashboard: 'الرئيسية',
    stores: 'المحلات',
    'daily-log': 'المشتريات',
    payments: 'السداد',
    debts: 'بطاقات الديون',
    'monthly-debts': 'ديون الشهر',
    'external-debts': 'الخارجية',
    reports: 'التقارير',
    budget: 'الميزانية',
    rollover: 'الترحيل',
    trash: 'المحذوفات',
  },
  settingsAccount: 'إعدادات الحساب',
  settingsLanguage: 'اللغة والاتجاه',
  settingsAppearance: 'المظهر وحجم الخط',
  settingsVoiceOcr: 'التسجيل الصوتي والمسح الضوئي',
  settingsBackup: 'النسخ الاحتياطي والاستعادة',
  settingsSync: 'المزامنة والعمل دون إنترنت',
  settingsSecurity: 'حماية التطبيق',
  settingsData: 'إدارة البيانات وسلة المحذوفات',
  trashTitle: 'سلة المحذوفات',
  trashEmpty: 'سلة المحذوفات فارغة حالياً.',
  restore: 'استعادة',
  deleteForever: 'حذف نهائي',
  emptyTrash: 'إفراغ السلة',
  confirm: 'تأكيد',
  cancel: 'إلغاء',
  close: 'إغلاق',
  save: 'حفظ',
};

const FR: TranslationBundle = {
  appName: 'Mizaniyati',
  tagline: 'Gestion financière intelligente',
  online: 'En ligne',
  offline: 'Mode hors ligne',
  localSaved: 'Sauvegardé localement',
  lastSync: 'Dernière mise à jour',
  welcome: 'Bienvenue',
  darkMode: 'Mode sombre',
  lightMode: 'Mode clair',
  searchPlaceholder: 'Rechercher commerce, achat, dette, montant ou date...',
  globalSearch: 'Recherche',
  quickOptions: 'Options rapides',
  fontSize: 'Taille police',
  fontSmall: 'Petite',
  fontNormal: 'Normale',
  fontLarge: 'Grande',
  backup: 'Sauvegarde',
  syncNow: 'Synchroniser',
  settings: 'Paramètres',
  notifications: 'Alertes',
  trashBin: 'Corbeille',
  lockApp: 'Verrouiller',
  collapseMenu: 'Réduire',
  expandMenu: 'Agrandir',
  allSections: 'Toutes les sections',
  back: 'Retour',
  newOp: 'Nouvelle opération',
  newShort: 'Nouveau',
  voice: 'Voix',
  currentBalance: 'Solde actuel',
  availableBalance: 'Épargne / Disponible',
  monthlyExpenses: 'Dépenses mensuelles',
  dueDebts: 'Dettes dues',
  viewDetails: 'Voir détails',
  recentOperations: 'Dernières opérations',
  expenseDistribution: 'Répartition des dépenses',
  allLog: 'Tout voir',
  reports: 'Rapports',
  manualEntry: 'Saisie manuelle',
  addNewOp: 'Nouvelle dépense',
  exportPdf: 'Exporter PDF',
  smartVoice: 'Saisie vocale',
  scanReceipt: 'Scanner reçu OCR',
  openFullExcel: 'Ouvrir Excel',
  grandTotal: 'Total général',
  groupMain: 'Principal',
  groupPlan: 'Planification',
  groupAccount: 'Compte & Sécurité',
  pages: {
    dashboard: 'Accueil',
    stores: 'Commerces',
    'store-detail': 'Détails commerce',
    'daily-log': 'Achats quotidiens',
    debts: 'Cartes de dettes',
    'monthly-debts': 'Dettes du mois',
    'external-debts': 'Dettes externes',
    payments: 'Paiements',
    budget: 'Budget mensuel',
    rollover: 'Report dettes',
    reports: 'Rapports',
    notifications: 'Alertes',
    trash: 'Corbeille',
    profile: 'Profil',
    settings: 'Paramètres',
    about: 'À propos',
    contact: 'Contact',
  },
  railShort: {
    dashboard: 'Accueil',
    stores: 'Magasins',
    'daily-log': 'Achats',
    payments: 'Paiements',
    debts: 'Dettes',
    'monthly-debts': 'Mois',
    'external-debts': 'Externes',
    reports: 'Rapports',
    budget: 'Budget',
    rollover: 'Report',
    trash: 'Corbeille',
  },
  settingsAccount: 'Paramètres du compte',
  settingsLanguage: 'Langue et direction',
  settingsAppearance: 'Apparence et police',
  settingsVoiceOcr: 'Voix et scan OCR',
  settingsBackup: 'Sauvegarde et restauration',
  settingsSync: 'Synchronisation hors ligne',
  settingsSecurity: 'Sécurité de l’application',
  settingsData: 'Gestion des données et corbeille',
  trashTitle: 'Corbeille',
  trashEmpty: 'La corbeille est vide.',
  restore: 'Restaurer',
  deleteForever: 'Supprimer définitivement',
  emptyTrash: 'Vider la corbeille',
  confirm: 'Confirmer',
  cancel: 'Annuler',
  close: 'Fermer',
  save: 'Enregistrer',
};

const EN: TranslationBundle = {
  appName: 'Mizaniyati',
  tagline: 'Smart personal finance management',
  online: 'Online',
  offline: 'Offline mode',
  localSaved: 'Saved locally',
  lastSync: 'Last updated',
  welcome: 'Welcome',
  darkMode: 'Dark mode',
  lightMode: 'Light mode',
  searchPlaceholder: 'Search store, purchase, debt, amount or date...',
  globalSearch: 'Search',
  quickOptions: 'Quick options',
  fontSize: 'Font size',
  fontSmall: 'Small',
  fontNormal: 'Normal',
  fontLarge: 'Large',
  backup: 'Backup',
  syncNow: 'Sync now',
  settings: 'Settings',
  notifications: 'Alerts',
  trashBin: 'Trash bin',
  lockApp: 'Lock app',
  collapseMenu: 'Collapse',
  expandMenu: 'Expand',
  allSections: 'All sections',
  back: 'Back',
  newOp: 'New entry',
  newShort: 'New',
  voice: 'Voice',
  currentBalance: 'Current balance',
  availableBalance: 'Savings / Available',
  monthlyExpenses: 'Monthly expenses',
  dueDebts: 'Due debts',
  viewDetails: 'View details',
  recentOperations: 'Recent operations',
  expenseDistribution: 'Expenses by category',
  allLog: 'View all',
  reports: 'Reports',
  manualEntry: 'Manual entry',
  addNewOp: 'New expense',
  exportPdf: 'Export PDF',
  smartVoice: 'Voice entry',
  scanReceipt: 'Scan receipt OCR',
  openFullExcel: 'Open Excel view',
  grandTotal: 'Grand total',
  groupMain: 'Main & Ledgers',
  groupPlan: 'Planning & Reports',
  groupAccount: 'Account & Security',
  pages: {
    dashboard: 'Dashboard',
    stores: 'Stores',
    'store-detail': 'Store details',
    'daily-log': 'Daily purchases',
    debts: 'Debt cards',
    'monthly-debts': 'Monthly debts',
    'external-debts': 'External debts',
    payments: 'Payments',
    budget: 'Monthly budget',
    rollover: 'Debt rollover',
    reports: 'Reports',
    notifications: 'Alerts',
    trash: 'Trash bin',
    profile: 'Profile',
    settings: 'Settings',
    about: 'About',
    contact: 'Contact',
  },
  railShort: {
    dashboard: 'Home',
    stores: 'Stores',
    'daily-log': 'Purchases',
    payments: 'Payments',
    debts: 'Debts',
    'monthly-debts': 'Monthly',
    'external-debts': 'External',
    reports: 'Reports',
    budget: 'Budget',
    rollover: 'Rollover',
    trash: 'Trash',
  },
  settingsAccount: 'Account settings',
  settingsLanguage: 'Language & direction',
  settingsAppearance: 'Appearance & font size',
  settingsVoiceOcr: 'Voice input & OCR scan',
  settingsBackup: 'Backup & restore',
  settingsSync: 'Sync & offline mode',
  settingsSecurity: 'App security & PIN',
  settingsData: 'Data management & trash',
  trashTitle: 'Trash bin',
  trashEmpty: 'Your trash bin is empty.',
  restore: 'Restore',
  deleteForever: 'Delete permanently',
  emptyTrash: 'Empty trash',
  confirm: 'Confirm',
  cancel: 'Cancel',
  close: 'Close',
  save: 'Save',
};

const BUNDLES: Record<AppLanguage, TranslationBundle> = { ar: AR, fr: FR, en: EN };

export function getTranslations(lang: AppLanguage): TranslationBundle {
  return BUNDLES[lang] ?? AR;
}
