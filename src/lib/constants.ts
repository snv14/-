import type { StoreCategory } from '../types/finance';

export const HERO_WALLET_IMAGE = '/src/assets/images/wallet_hero_icon_1797624717782.jpg';

export const CATEGORY_IMAGES: Record<StoreCategory, string> = {
  vegetables: '/src/assets/images/store_vegetables_1797624718059.jpg',
  fruits: '/src/assets/images/store_fruits_1797624717071.jpg',
  pharmacy: '/src/assets/images/store_pharmacy_1797624718699.jpg',
  groceries: '/src/assets/images/store_groceries_1797624720595.jpg',
  dairy: '/src/assets/images/store_dairy_shop_1797686268058.jpg',
  meat: '/src/assets/images/store_meat_shop_1797686269380.jpg',
  clothing: '/src/assets/images/store_clothing_shop_1797686268139.jpg',
  fuel: '/src/assets/images/store_fuel_shop_1797624718357.jpg',
  books: '/src/assets/images/store_books_shop_1797686270175.jpg',
  other: '/src/assets/images/store_groceries_1797624720595.jpg',
};

export interface CategoryMeta {
  id: StoreCategory;
  label: string;
  emoji: string;
  bgLight: string;
  bgDark: string;
  accent: string;
  defaultCap: number;
  hasPhoto: boolean;
}

export const STORE_CATEGORIES: CategoryMeta[] = [
  { id: 'vegetables', label: 'الخضر', emoji: '🥕', bgLight: 'bg-emerald-50', bgDark: 'dark:bg-emerald-950/40', accent: '#059669', defaultCap: 15000, hasPhoto: true },
  { id: 'fruits', label: 'الفواكه', emoji: '🍎', bgLight: 'bg-rose-50', bgDark: 'dark:bg-rose-950/40', accent: '#E11D48', defaultCap: 10000, hasPhoto: true },
  { id: 'pharmacy', label: 'الصيدلية', emoji: '💊', bgLight: 'bg-sky-50', bgDark: 'dark:bg-sky-950/40', accent: '#0284C7', defaultCap: 12000, hasPhoto: true },
  { id: 'groceries', label: 'المواد الغذائية', emoji: '🧺', bgLight: 'bg-amber-50', bgDark: 'dark:bg-amber-950/40', accent: '#D97706', defaultCap: 25000, hasPhoto: true },
  { id: 'dairy', label: 'الحليب والألبان', emoji: '🥛', bgLight: 'bg-slate-100', bgDark: 'dark:bg-slate-800/70', accent: '#0D2B54', defaultCap: 8000, hasPhoto: true },
  { id: 'meat', label: 'اللحوم', emoji: '🥩', bgLight: 'bg-red-50', bgDark: 'dark:bg-red-950/40', accent: '#DC2626', defaultCap: 18000, hasPhoto: true },
  { id: 'clothing', label: 'الملابس', emoji: '👕', bgLight: 'bg-indigo-50', bgDark: 'dark:bg-indigo-950/40', accent: '#4F46E5', defaultCap: 15000, hasPhoto: true },
  { id: 'fuel', label: 'الوقود', emoji: '⛽', bgLight: 'bg-orange-50', bgDark: 'dark:bg-orange-950/40', accent: '#EA580C', defaultCap: 12000, hasPhoto: true },
  { id: 'books', label: 'الكتب والقرطاسية', emoji: '📚', bgLight: 'bg-blue-50', bgDark: 'dark:bg-blue-950/40', accent: '#123D73', defaultCap: 7000, hasPhoto: true },
  { id: 'other', label: 'محلات أخرى', emoji: '🏪', bgLight: 'bg-slate-100', bgDark: 'dark:bg-slate-800/70', accent: '#475569', defaultCap: 10000, hasPhoto: true },
];

export const CATEGORY_MAP: Record<StoreCategory, CategoryMeta> = STORE_CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<StoreCategory, CategoryMeta>
);

export interface AvatarOption {
  id: string;
  label: string;
  initials: string;
  bg: string;
  imageUrl?: string;
  iconName?: 'wallet' | 'briefcase' | 'shield' | 'home';
}

export const AVATAR_OPTIONS: AvatarOption[] = [
  {
    id: 'av1',
    label: 'صورة احترافية (رجل)',
    initials: 'م',
    bg: 'from-[#0D2B54] to-[#123D73]',
    imageUrl: '/src/assets/images/avatar_portrait_man_1797686269139.jpg',
  },
  {
    id: 'av2',
    label: 'صورة احترافية (امرأة)',
    initials: 'س',
    bg: 'from-[#0D2B54] to-[#1E3A5F]',
    imageUrl: '/src/assets/images/avatar_portrait_woman_1797686269193.jpg',
  },
  {
    id: 'av3',
    label: 'محفظة تنفيذية',
    initials: 'م',
    bg: 'from-[#0A2547] to-[#059669]',
    iconName: 'wallet',
  },
  {
    id: 'av4',
    label: 'حقيبة أعمال',
    initials: 'أ',
    bg: 'from-[#123D73] to-[#0284C7]',
    iconName: 'briefcase',
  },
  {
    id: 'av5',
    label: 'أمان مالي',
    initials: 'ح',
    bg: 'from-[#065F46] to-[#047857]',
    iconName: 'shield',
  },
  {
    id: 'av6',
    label: 'ميزانية العائلة',
    initials: 'ب',
    bg: 'from-[#1E293B] to-[#0D2B54]',
    iconName: 'home',
  },
];

export const ARABIC_MONTHS = [
  'جانفي',
  'فيفري',
  'مارس',
  'أفريل',
  'ماي',
  'جوان',
  'جويلية',
  'أوت',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

export const DEFAULT_STORES_PRESET: Array<{
  id: string;
  name: string;
  category: StoreCategory;
  debtCap: number;
}> = [
  { id: 'store-vegetables', name: 'محل الخضر', category: 'vegetables', debtCap: 15000 },
  { id: 'store-fruits', name: 'محل الفواكه', category: 'fruits', debtCap: 10000 },
  { id: 'store-pharmacy', name: 'الصيدلية', category: 'pharmacy', debtCap: 12000 },
  { id: 'store-groceries', name: 'المواد الغذائية', category: 'groceries', debtCap: 25000 },
  { id: 'store-dairy', name: 'الحليب والألبان', category: 'dairy', debtCap: 8000 },
  { id: 'store-meat', name: 'محل اللحوم', category: 'meat', debtCap: 18000 },
  { id: 'store-clothing', name: 'محل الملابس', category: 'clothing', debtCap: 15000 },
  { id: 'store-fuel', name: 'محطة الوقود', category: 'fuel', debtCap: 12000 },
  { id: 'store-books', name: 'المكتبة', category: 'books', debtCap: 7000 },
  { id: 'store-other', name: 'محلات أخرى', category: 'other', debtCap: 10000 },
];
