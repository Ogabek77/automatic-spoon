import { useApp } from './store';
import type { Lang } from '../../api/_lib/types';

/** Inline bilingual strings: t('Savat', 'Корзина'). */
export const tr = (lang: Lang, uz: string, ru: string) => (lang === 'ru' ? ru : uz);

export const useT = () => {
  const lang = useApp((s) => s.lang);
  return (uz: string, ru: string) => (lang === 'ru' ? ru : uz);
};

export const useLang = () => useApp((s) => s.lang);

export const ruPlural = (n: number, one: string, few: string, many: string) => {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
};

const ERRORS: Record<string, [string, string]> = {
  unauthorized: ['Ilovani Telegram orqali oching', 'Откройте приложение через Telegram'],
  bad_init_data: ['Sessiya eskirdi. Ilovani qayta oching', 'Сессия устарела. Откройте приложение заново'],
  not_configured: ['Bot hali ulanmagan', 'Бот ещё не подключён'],
  forbidden: ['Ruxsat yoʻq', 'Нет доступа'],
  paused: ['Buyurtmalar vaqtincha qabul qilinmayapti', 'Приём заказов временно приостановлен'],
  closed: ['Hozir yopiqmiz. Oldindan buyurtma bering', 'Сейчас мы закрыты. Оформите предзаказ'],
  min_order: ['Minimal buyurtma summasiga yetmadi', 'Сумма меньше минимального заказа'],
  empty: ['Savat boʻsh', 'Корзина пуста'],
  type_disabled: ['Bu buyurtma turi hozir mavjud emas', 'Этот способ получения сейчас недоступен'],
  cart_changed: ['Menyuda oʻzgarish boʻldi — savatni tekshiring', 'Меню изменилось — проверьте корзину'],
  promo_not_found: ['Bunday promokod topilmadi', 'Промокод не найден'],
  promo_expired: ['Promokod muddati tugagan', 'Срок действия промокода истёк'],
  promo_limit: ['Promokod limiti tugagan', 'Лимит промокода исчерпан'],
  promo_used: ['Siz bu promokoddan foydalangansiz', 'Вы уже использовали этот промокод'],
  promo_first_order: ['Promokod faqat birinchi buyurtma uchun', 'Промокод только для первого заказа'],
  promo_min_order: ['Promokod uchun buyurtma summasi yetarli emas', 'Недостаточная сумма заказа для промокода'],
  payment_disabled: ['Bu toʻlov usuli hozir mavjud emas', 'Этот способ оплаты сейчас недоступен'],
  payment_unavailable: ['Toʻlov tizimi javob bermadi. Naqd toʻlovni tanlang yoki keyinroq urinib koʻring', 'Платёжная система не ответила. Выберите наличные или попробуйте позже'],
  bad_time: ['Tanlangan vaqt ish vaqtiga toʻgʻri kelmaydi', 'Выбранное время вне часов работы'],
  bad_phone: ['Telefon raqamini toʻgʻri kiriting', 'Введите корректный номер телефона'],
  bad_address: ['Manzilni kiriting yoki joylashuvni yuboring', 'Укажите адрес или отправьте геолокацию'],
  bad_table: ['Stol raqamini kiriting', 'Укажите номер стола'],
  bonus_changed: ['Bonus balansi oʻzgardi, qayta urinib koʻring', 'Баланс бонусов изменился, попробуйте ещё раз'],
  too_many_pending: ['Sizda toʻlanmagan buyurtmalar bor', 'У вас есть неоплаченные заказы'],
  cannot_cancel: ['Buyurtma allaqachon tasdiqlangan. Kafe bilan bogʻlaning', 'Заказ уже подтверждён. Свяжитесь с кафе'],
  already_rated: ['Siz allaqachon baho qoʻygansiz', 'Вы уже оценили этот заказ'],
  category_not_empty: ['Avval kategoriyadagi taomlarni boshqa joyga oʻtkazing', 'Сначала перенесите блюда из категории'],
  code_exists: ['Bunday promokod allaqachon bor', 'Такой промокод уже существует'],
  bad_code: ['Kod notoʻgʻri', 'Неверный код'],
  bad_value: ['Qiymat notoʻgʻri', 'Неверное значение'],
  name_required: ['Nomini kiriting', 'Укажите название'],
  option_empty: ['Har bir variant guruhida kamida bitta variant boʻlsin', 'В каждой группе должен быть хотя бы один вариант'],
  bad_image: ['Rasm formati qoʻllab-quvvatlanmaydi', 'Формат изображения не поддерживается'],
  image_too_large: ['Rasm juda katta', 'Изображение слишком большое'],
  bad_provider_token: ['Token notoʻgʻri. BotFather bergan tokenni toʻliq nusxalang', 'Неверный токен. Скопируйте токен из BotFather полностью'],
  user_not_found: ['Foydalanuvchi topilmadi. U avval botga /start yozsin', 'Пользователь не найден. Пусть сначала напишет боту /start'],
  owner_only: ['Faqat ilova egasi qila oladi', 'Доступно только владельцу'],
  self: ['Oʻzingizni oʻchira olmaysiz', 'Нельзя удалить себя'],
  status_conflict: ['Buyurtma holati allaqachon oʻzgargan', 'Статус заказа уже изменился'],
  text_required: ['Matnni kiriting', 'Введите текст'],
  bad_token: ['Token notoʻgʻri. BotFather yuborgan tokenni toʻliq nusxalang', 'Неверный токен. Скопируйте токен из BotFather полностью'],
  setup_disabled: ['Sozlash oʻchirilgan', 'Настройка отключена'],
  no_https: ['Ilova HTTPS manzilda ochilishi kerak', 'Приложение должно открываться по HTTPS'],
  network: ['Internet aloqasini tekshiring', 'Проверьте подключение к интернету'],
  server_error: ['Serverda xatolik. Birozdan soʻng urinib koʻring', 'Ошибка сервера. Попробуйте чуть позже'],
};

export const errorText = (code: string, lang: Lang) => {
  const e = ERRORS[code] || ERRORS.server_error;
  return lang === 'ru' ? e[1] : e[0];
};
