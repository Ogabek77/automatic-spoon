import type { Settings } from './types.js';

export const DEFAULT_SETTINGS: Settings = {
  name: 'Lazzat',
  slogan: { uz: 'Har bir luqmada lazzat', ru: 'Вкус в каждом кусочке' },
  logo: null,
  accent: '#FF6A00',
  phone: '',
  address: { uz: 'Toshkent shahri', ru: 'г. Ташкент' },
  mapUrl: '',
  hours: { open: '10:00', close: '23:00', daysOff: [] },
  ordersPaused: false,
  delivery: { enabled: true, minOrder: 50000, eta: '40–60', fee: 15000, freeFrom: 150000 },
  pickup: { enabled: true, minOrder: 50000, eta: '20–30' },
  dinein: { enabled: true, minOrder: 0, eta: '15–25' },
  payments: { cash: true, click: true, payme: true },
  bonus: { enabled: true, percent: 3, maxSpendPercent: 50, welcome: 0 },
  socials: { instagram: '', telegram: '' },
  notifyChatId: null,
  notifyChatTitle: '',
  adminLang: 'uz',
};
