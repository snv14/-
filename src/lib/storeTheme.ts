import {
  Apple,
  BookOpen,
  Beef,
  Carrot,
  Fuel,
  Milk,
  Pill,
  Shirt,
  ShoppingBasket,
  Store as StoreIcon,
} from 'lucide-react';
import type { ComponentType } from 'react';
import type { StoreCategory } from '../types/finance';

export interface StorePastelTheme {
  id: 'blue' | 'green' | 'purple' | 'pink';
  card: string;
  border: string;
  iconBg: string;
  iconColor: string;
  accentText: string;
  barFill: string;
  softBarBg: string;
}

export const STORE_PASTEL_THEMES: StorePastelTheme[] = [
  {
    id: 'blue',
    card: 'bg-[#F4F9FF] dark:bg-[#0D2234]',
    border: 'border-[#DCEBFA] dark:border-[#1E3F5B]',
    iconBg: 'bg-[#E2F0FE] dark:bg-[#163652]',
    iconColor: 'text-[#2B6CB0] dark:text-[#7CC4FA]',
    accentText: 'text-[#2563A8] dark:text-[#7CC4FA]',
    barFill: 'bg-[#5A9BE0]',
    softBarBg: 'bg-[#E2EFFB] dark:bg-[#17334A]',
  },
  {
    id: 'green',
    card: 'bg-[#F2FAF6] dark:bg-[#0C261F]',
    border: 'border-[#D5EEE0] dark:border-[#1C4739]',
    iconBg: 'bg-[#DFF4E9] dark:bg-[#143B2E]',
    iconColor: 'text-[#227A52] dark:text-[#6EE7B7]',
    accentText: 'text-[#1F704B] dark:text-[#6EE7B7]',
    barFill: 'bg-[#48B07F]',
    softBarBg: 'bg-[#DCEFE5] dark:bg-[#15362A]',
  },
  {
    id: 'purple',
    card: 'bg-[#F8F5FF] dark:bg-[#1C1630]',
    border: 'border-[#E6DCFA] dark:border-[#362B5C]',
    iconBg: 'bg-[#EDE5FE] dark:bg-[#2A204C]',
    iconColor: 'text-[#6D47B8] dark:text-[#C4B5FD]',
    accentText: 'text-[#5F3CA8] dark:text-[#C4B5FD]',
    barFill: 'bg-[#9472DE]',
    softBarBg: 'bg-[#EAE2FB] dark:bg-[#271F45]',
  },
  {
    id: 'pink',
    card: 'bg-[#FFF5F8] dark:bg-[#2B1622]',
    border: 'border-[#F7DCE6] dark:border-[#52293D]',
    iconBg: 'bg-[#FCE5EE] dark:bg-[#3F1F30]',
    iconColor: 'text-[#B83B6A] dark:text-[#F9A8C6]',
    accentText: 'text-[#A6325D] dark:text-[#F9A8C6]',
    barFill: 'bg-[#DE749B]',
    softBarBg: 'bg-[#F8E0EA] dark:bg-[#3A1E2D]',
  },
];

const CATEGORY_THEME_INDEX: Record<StoreCategory, number> = {
  groceries: 0, // blue
  dairy: 0, // blue
  fuel: 0, // blue
  vegetables: 1, // green
  fruits: 1, // green
  pharmacy: 2, // purple
  books: 2, // purple
  meat: 3, // pink
  clothing: 3, // pink
  other: 0, // blue
};

export function getStorePastelTheme(category: StoreCategory, fallbackIndex = 0): StorePastelTheme {
  const idx = CATEGORY_THEME_INDEX[category];
  return STORE_PASTEL_THEMES[(idx !== undefined ? idx : fallbackIndex) % STORE_PASTEL_THEMES.length];
}

export const STORE_CATEGORY_ICONS: Record<StoreCategory, ComponentType<{ className?: string }>> = {
  vegetables: Carrot,
  fruits: Apple,
  pharmacy: Pill,
  groceries: ShoppingBasket,
  dairy: Milk,
  meat: Beef,
  clothing: Shirt,
  fuel: Fuel,
  books: BookOpen,
  other: StoreIcon,
};

export function getStoreCategoryIcon(category: StoreCategory) {
  return STORE_CATEGORY_ICONS[category] || StoreIcon;
}
