import type { Lang, OrderStatus, OrderType, PaymentMethod } from './types.js';

const uz = {
  status: {
    pending_payment: '⏳ Toʻlov kutilmoqda',
    new: '🆕 Yangi',
    accepted: '✅ Qabul qilindi',
    cooking: '👨‍🍳 Tayyorlanmoqda',
    delivering: '🛵 Yoʻlda',
    ready: '🛎️ Tayyor',
    done: '✔️ Yakunlandi',
    cancelled: '❌ Bekor qilindi',
  } as Record<OrderStatus, string>,
  type: { delivery: '🛵 Yetkazib berish', pickup: '🛍️ Olib ketish', dinein: '🍽️ Zalda' } as Record<OrderType, string>,
  pay: { cash: '💵 Naqd', click: '💳 Click', payme: '💳 Payme' } as Record<PaymentMethod, string>,
  paid: 'toʻlangan ✅',
  unpaid: 'toʻlanmagan',
  refund: 'pulni qaytarish kerak ⚠️',
  order: 'Buyurtma',
  newOrder: 'Yangi buyurtma',
  asap: 'Iloji boricha tezroq',
  table: 'Stol',
  entrance: 'podyezd',
  floor: 'qavat',
  apt: 'xonadon',
  landmark: 'Moʻljal',
  items: 'Taomlar',
  promo: 'Promokod',
  bonus: 'Bonus',
  delivery: 'Yetkazib berish',
  free: 'bepul',
  total: 'Jami',
  cutlery: 'Vilka-qoshiq',
  comment: 'Izoh',
  reason: 'Sabab',
  btn: {
    accept: '✅ Qabul qilish',
    cooking: '👨‍🍳 Tayyorlanmoqda',
    delivering: '🛵 Yoʻlga chiqdi',
    ready: '🛎️ Tayyor',
    done: '✔️ Yakunlash',
    cancel: '❌ Bekor qilish',
    confirmCancel: '❗ Ha, bekor qilinsin',
    back: '↩️ Orqaga',
    map: '📍 Xaritada ochish',
    openOrder: '📦 Buyurtmani ochish',
    openMenu: '🍽️ Menyuni ochish',
    myOrders: '📦 Buyurtmalarim',
    contacts: '☎️ Aloqa',
    admin: '🛠️ Admin panel',
    rate: '⭐ Baholash',
    pay: '💳 Toʻlash',
  },
  start: (name: string, cafe: string, slogan: string, cashback: number) =>
    `Assalomu alaykum, ${name}! 👋\n\n<b>${cafe}</b> — ${slogan}.\n\n🍽️ Menyuni koʻrish va buyurtma berish uchun pastdagi tugmani bosing.` +
    (cashback > 0 ? `\n🎁 Har bir buyurtmadan <b>${cashback}%</b> keshbek!` : ''),
  owner: (cafe: string) =>
    `👑 <b>Tabriklaymiz! Siz «${cafe}» ilovasining egasi (bosh admini) boʻldingiz.</b>\n\n` +
    `• Yangi buyurtmalar shu chatga keladi.\n` +
    `• Admin panel: pastdagi tugma yoki ilova → Profil → Admin panel.\n` +
    `• Buyurtmalarni xodimlar guruhiga yuborish uchun botni oʻsha guruhga qoʻshing.`,
  ownerBad: '⚠️ Bu havola eskirgan yoki allaqachon ishlatilgan. Sozlash sahifasidan yangisini oling.',
  contacts: (cafe: string, address: string, hours: string, phone: string) =>
    `<b>${cafe}</b>\n📍 ${address}\n🕐 ${hours}` + (phone ? `\n📞 ${phone}` : ''),
  yourId: (id: number) => `🆔 Sizning Telegram ID raqamingiz: <code>${id}</code>\n\nAdmin qilish uchun shu raqamni ilova egasiga yuboring.`,
  bound: (title: string) => `✅ Endi yangi buyurtmalar shu guruhga keladi: <b>${title}</b>`,
  notAdmin: '⛔️ Bu buyruq faqat adminlar uchun.',
  unbound: 'ℹ️ Buyurtmalar endi adminlarning shaxsiy chatiga keladi.',
  fallback: '🍽️ Buyurtma berish uchun menyuni oching:',
  customer: {
    new: (id: number) => `🧾 <b>Buyurtma #${id} qabul qilindi!</b>\nTez orada operator tasdiqlaydi.`,
    paid: (id: number) => `✅ <b>Toʻlov qabul qilindi.</b> Buyurtma #${id} kafega yuborildi.`,
    accepted: (id: number) => `✅ Buyurtmangiz #${id} tasdiqlandi va tez orada tayyorlanadi.`,
    cooking: (id: number) => `👨‍🍳 Buyurtmangiz #${id} tayyorlanmoqda.`,
    delivering: (id: number) => `🛵 Buyurtmangiz #${id} yoʻlda! Kuryer tez orada yetib keladi.`,
    ready_pickup: (id: number) => `🛍️ Buyurtmangiz #${id} tayyor! Olib ketishingiz mumkin.`,
    ready_dinein: (id: number) => `🍽️ Buyurtmangiz #${id} tayyor, hozir olib kelinadi.`,
    done: (id: number, bonus: string) =>
      `🎉 Buyurtma #${id} yakunlandi. Yoqimli ishtaha!` +
      (bonus ? `\n💎 Hisobingizga <b>${bonus}</b> bonus qoʻshildi.` : '') +
      `\n\nTaomlar yoqdimi? Baho qoldiring ⭐`,
    cancelled: (id: number, reason: string, refunded: string) =>
      `❌ Buyurtma #${id} bekor qilindi.` + (reason ? `\nSabab: ${reason}` : '') + (refunded ? `\n💎 ${refunded} bonus qaytarildi.` : ''),
  },
  timeout: 'Toʻlov muddati tugadi',
  byCustomer: 'Mijoz bekor qildi',
  preCheckoutFail: 'Buyurtma topilmadi yoki muddati oʻtgan. Ilovadan qaytadan buyurtma bering.',
  refundNote: '⚠️ Bu buyurtma oldindan toʻlangan edi — mijozga pulni qaytarishni unutmang.',
  commands: [
    { command: 'start', description: 'Bosh sahifa' },
    { command: 'menu', description: 'Menyuni ochish' },
    { command: 'orders', description: 'Buyurtmalarim' },
    { command: 'help', description: 'Aloqa va ish vaqti' },
  ],
  adminCommands: [
    { command: 'admin', description: 'Admin panel' },
    { command: 'id', description: 'Telegram ID raqamim' },
  ],
  description: (cafe: string, slogan: string) =>
    `${cafe} — ${slogan}.\n\nMenyudan tanlang, savatga qoʻshing va bir necha bosishda buyurtma bering. Yetkazib berish, olib ketish yoki zalda. Click, Payme yoki naqd toʻlov. Har buyurtmadan keshbek!`,
  short: (cafe: string) => `${cafe}: taomlarni onlayn buyurtma qiling 🍽️`,
  menuButton: 'Menyu',
};

type Dict = typeof uz;

const ru: Dict = {
  status: {
    pending_payment: '⏳ Ожидает оплаты',
    new: '🆕 Новый',
    accepted: '✅ Принят',
    cooking: '👨‍🍳 Готовится',
    delivering: '🛵 В пути',
    ready: '🛎️ Готов',
    done: '✔️ Выполнен',
    cancelled: '❌ Отменён',
  },
  type: { delivery: '🛵 Доставка', pickup: '🛍️ Самовывоз', dinein: '🍽️ В зале' },
  pay: { cash: '💵 Наличные', click: '💳 Click', payme: '💳 Payme' },
  paid: 'оплачен ✅',
  unpaid: 'не оплачен',
  refund: 'нужно вернуть деньги ⚠️',
  order: 'Заказ',
  newOrder: 'Новый заказ',
  asap: 'Как можно скорее',
  table: 'Стол',
  entrance: 'подъезд',
  floor: 'этаж',
  apt: 'кв.',
  landmark: 'Ориентир',
  items: 'Блюда',
  promo: 'Промокод',
  bonus: 'Бонусы',
  delivery: 'Доставка',
  free: 'бесплатно',
  total: 'Итого',
  cutlery: 'Приборы',
  comment: 'Комментарий',
  reason: 'Причина',
  btn: {
    accept: '✅ Принять',
    cooking: '👨‍🍳 Готовится',
    delivering: '🛵 Выехал',
    ready: '🛎️ Готов',
    done: '✔️ Завершить',
    cancel: '❌ Отменить',
    confirmCancel: '❗ Да, отменить',
    back: '↩️ Назад',
    map: '📍 Открыть на карте',
    openOrder: '📦 Открыть заказ',
    openMenu: '🍽️ Открыть меню',
    myOrders: '📦 Мои заказы',
    contacts: '☎️ Контакты',
    admin: '🛠️ Админ-панель',
    rate: '⭐ Оценить',
    pay: '💳 Оплатить',
  },
  start: (name, cafe, slogan, cashback) =>
    `Здравствуйте, ${name}! 👋\n\n<b>${cafe}</b> — ${slogan}.\n\n🍽️ Нажмите кнопку ниже, чтобы открыть меню и сделать заказ.` +
    (cashback > 0 ? `\n🎁 Кешбэк <b>${cashback}%</b> с каждого заказа!` : ''),
  owner: (cafe) =>
    `👑 <b>Поздравляем! Вы стали владельцем (главным админом) приложения «${cafe}».</b>\n\n` +
    `• Новые заказы будут приходить в этот чат.\n` +
    `• Админ-панель: кнопка ниже или приложение → Профиль → Админ-панель.\n` +
    `• Чтобы заказы приходили в группу сотрудников, добавьте бота в эту группу.`,
  ownerBad: '⚠️ Ссылка устарела или уже использована. Получите новую на странице настройки.',
  contacts: (cafe, address, hours, phone) => `<b>${cafe}</b>\n📍 ${address}\n🕐 ${hours}` + (phone ? `\n📞 ${phone}` : ''),
  yourId: (id) => `🆔 Ваш Telegram ID: <code>${id}</code>\n\nЧтобы стать админом, отправьте этот номер владельцу приложения.`,
  bound: (title) => `✅ Теперь новые заказы будут приходить в эту группу: <b>${title}</b>`,
  notAdmin: '⛔️ Эта команда только для админов.',
  unbound: 'ℹ️ Теперь заказы будут приходить админам в личные сообщения.',
  fallback: '🍽️ Чтобы сделать заказ, откройте меню:',
  customer: {
    new: (id) => `🧾 <b>Заказ №${id} принят!</b>\nОператор скоро подтвердит его.`,
    paid: (id) => `✅ <b>Оплата получена.</b> Заказ №${id} передан в кафе.`,
    accepted: (id) => `✅ Ваш заказ №${id} подтверждён и скоро будет готовиться.`,
    cooking: (id) => `👨‍🍳 Ваш заказ №${id} готовится.`,
    delivering: (id) => `🛵 Ваш заказ №${id} в пути! Курьер скоро будет у вас.`,
    ready_pickup: (id) => `🛍️ Ваш заказ №${id} готов! Можно забирать.`,
    ready_dinein: (id) => `🍽️ Ваш заказ №${id} готов, сейчас принесём.`,
    done: (id, bonus) =>
      `🎉 Заказ №${id} выполнен. Приятного аппетита!` +
      (bonus ? `\n💎 На ваш счёт начислено <b>${bonus}</b> бонусов.` : '') +
      `\n\nПонравилось? Оставьте оценку ⭐`,
    cancelled: (id, reason, refunded) =>
      `❌ Заказ №${id} отменён.` + (reason ? `\nПричина: ${reason}` : '') + (refunded ? `\n💎 Возвращено бонусов: ${refunded}.` : ''),
  },
  timeout: 'Истекло время оплаты',
  byCustomer: 'Отменён клиентом',
  preCheckoutFail: 'Заказ не найден или устарел. Оформите заказ заново в приложении.',
  refundNote: '⚠️ Этот заказ был оплачен онлайн — не забудьте вернуть деньги клиенту.',
  commands: [
    { command: 'start', description: 'Главная' },
    { command: 'menu', description: 'Открыть меню' },
    { command: 'orders', description: 'Мои заказы' },
    { command: 'help', description: 'Контакты и часы работы' },
  ],
  adminCommands: [
    { command: 'admin', description: 'Админ-панель' },
    { command: 'id', description: 'Мой Telegram ID' },
  ],
  description: (cafe, slogan) =>
    `${cafe} — ${slogan}.\n\nВыбирайте блюда в меню, добавляйте в корзину и оформляйте заказ в пару нажатий. Доставка, самовывоз или в зале. Оплата Click, Payme или наличными. Кешбэк с каждого заказа!`,
  short: (cafe) => `${cafe}: закажите еду онлайн 🍽️`,
  menuButton: 'Меню',
};

export const T = (lang: Lang): Dict => (lang === 'ru' ? ru : uz);
