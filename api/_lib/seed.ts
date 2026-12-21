// Demo menu for a fresh install. Everything here can be edited from the admin panel.

const L = (uz: string, ru: string) => ({ uz, ru });

const portion = {
  id: 'portion',
  name: L('Porsiya', 'Порция'),
  type: 'single',
  required: true,
  options: [
    { id: 'std', name: L('Standart', 'Стандарт'), price: 0 },
    { id: 'big', name: L('Katta (+50%)', 'Большая (+50%)'), price: 20000 },
  ],
};

const pizzaSize = {
  id: 'size',
  name: L('Oʻlchami', 'Размер'),
  type: 'single',
  required: true,
  options: [
    { id: '30', name: L('30 sm', '30 см'), price: 0 },
    { id: '40', name: L('40 sm', '40 см'), price: 25000 },
  ],
};

const pizzaExtras = {
  id: 'extra',
  name: L('Qoʻshimcha', 'Добавки'),
  type: 'multi',
  required: false,
  max: 3,
  options: [
    { id: 'cheese', name: L('Qoʻshimcha pishloq', 'Двойной сыр'), price: 10000 },
    { id: 'jalapeno', name: L('Halapenyo', 'Халапеньо'), price: 5000 },
    { id: 'mush', name: L('Qoʻziqorin', 'Грибы'), price: 7000 },
  ],
};

export const DEMO_CATEGORIES = [
  { id: 1, name: L('Milliy taomlar', 'Национальные блюда'), emoji: '🍛', sort: 1 },
  { id: 2, name: L('Shashlik', 'Шашлык'), emoji: '🍢', sort: 2 },
  { id: 3, name: L('Somsa va non', 'Самса и лепёшки'), emoji: '🥟', sort: 3 },
  { id: 4, name: L('Pitsa', 'Пицца'), emoji: '🍕', sort: 4 },
  { id: 5, name: L('Fast food', 'Фастфуд'), emoji: '🍔', sort: 5 },
  { id: 6, name: L('Salatlar', 'Салаты'), emoji: '🥗', sort: 6 },
  { id: 7, name: L('Desertlar', 'Десерты'), emoji: '🍰', sort: 7 },
  { id: 8, name: L('Ichimliklar', 'Напитки'), emoji: '🥤', sort: 8 },
];

type DemoDish = {
  category_id: number;
  name: { uz: string; ru: string };
  description: { uz: string; ru: string };
  price: number;
  old_price?: number | null;
  emoji: string;
  hue: number;
  weight: string;
  badges?: string[];
  options?: unknown[];
};

const dishes: DemoDish[] = [
  // 1 — Milliy taomlar
  {
    category_id: 1,
    name: L('Toʻy oshi', 'Свадебный плов'),
    description: L(
      'Lazer guruch, yumshoq qoʻy goʻshti, sariq sabzi, noʻxat va mayiz. Qozonda, olov ustida pishiriladi.',
      'Рис лазер, нежная баранина, жёлтая морковь, нут и изюм. Готовится в казане на открытом огне.',
    ),
    price: 45000,
    emoji: '🍛',
    hue: 30,
    weight: '350 g',
    badges: ['hit'],
    options: [
      portion,
      {
        id: 'extra',
        name: L('Qoʻshimcha', 'Добавки'),
        type: 'multi',
        required: false,
        max: 3,
        options: [
          { id: 'qazi', name: L('Qazi', 'Казы'), price: 15000 },
          { id: 'egg', name: L('Bedana tuxumi', 'Перепелиные яйца'), price: 5000 },
          { id: 'salad', name: L('Achchiq-chuchuk', 'Ачик-чучук'), price: 8000 },
        ],
      },
    ],
  },
  {
    category_id: 1,
    name: L('Lagʻmon', 'Лагман'),
    description: L(
      'Qoʻlda choʻzilgan xamir, mol goʻshti, bulgʻor qalampiri va sabzavotlar bilan quyuq sous.',
      'Тянутая вручную лапша, говядина, болгарский перец и овощи в густом соусе.',
    ),
    price: 38000,
    emoji: '🍜',
    hue: 20,
    weight: '400 g',
    options: [portion],
  },
  {
    category_id: 1,
    name: L('Manti (5 dona)', 'Манты (5 шт.)'),
    description: L(
      'Bugʻda pishirilgan, qoʻy goʻshti va piyozli sershira manti.',
      'Сочные манты на пару с бараниной и луком.',
    ),
    price: 35000,
    emoji: '🥟',
    hue: 36,
    weight: '5 dona',
    options: [
      {
        id: 'sauce',
        name: L('Sous', 'Соус'),
        type: 'single',
        required: true,
        options: [
          { id: 'qatiq', name: L('Qatiq', 'Катык'), price: 0 },
          { id: 'smetana', name: L('Smetana', 'Сметана'), price: 0 },
          { id: 'hot', name: L('Achchiq sous', 'Острый соус'), price: 0 },
        ],
      },
    ],
  },
  {
    category_id: 1,
    name: L('Norin', 'Нарын'),
    description: L(
      'Ingichka toʻgʻralgan uy xamiri va qazi. Issiq bulyon bilan tortiladi.',
      'Тонко нарезанное домашнее тесто с казы. Подаётся с горячим бульоном.',
    ),
    price: 40000,
    emoji: '🍝',
    hue: 40,
    weight: '300 g',
  },
  {
    category_id: 1,
    name: L('Shoʻrva', 'Шурпа'),
    description: L(
      'Qoʻy goʻshti, kartoshka va sabzavotlardan tayyorlangan tiniq shoʻrva.',
      'Прозрачная шурпа из баранины с картофелем и овощами.',
    ),
    price: 32000,
    emoji: '🍲',
    hue: 15,
    weight: '450 ml',
  },
  {
    category_id: 1,
    name: L('Dimlama', 'Димлама'),
    description: L(
      'Goʻsht va mavsumiy sabzavotlar oʻz sharbatida sekin dimlanadi.',
      'Мясо и сезонные овощи, томлённые в собственном соку.',
    ),
    price: 42000,
    emoji: '🥘',
    hue: 26,
    weight: '400 g',
    badges: ['new'],
  },
  // 2 — Shashlik
  {
    category_id: 2,
    name: L('Qoʻy goʻshtidan shashlik', 'Шашлык из баранины'),
    description: L('Marinadlangan qoʻy goʻshti, koʻmirda pishiriladi. 1 six.', 'Маринованная баранина на углях. 1 шампур.'),
    price: 25000,
    emoji: '🍢',
    hue: 8,
    weight: '150 g',
    badges: ['hit'],
  },
  {
    category_id: 2,
    name: L('Mol goʻshtidan shashlik', 'Шашлык из говядины'),
    description: L('Yumshoq mol goʻshti, piyoz bilan. 1 six.', 'Нежная говядина с луком. 1 шампур.'),
    price: 23000,
    emoji: '🍢',
    hue: 12,
    weight: '150 g',
  },
  {
    category_id: 2,
    name: L('Tovuq shashlik', 'Шашлык из курицы'),
    description: L('Ziravorli tovuq soni, koʻmirda. 1 six.', 'Куриное бедро в специях на углях. 1 шампур.'),
    price: 18000,
    emoji: '🍗',
    hue: 30,
    weight: '150 g',
  },
  {
    category_id: 2,
    name: L('Jigar shashlik', 'Шашлык из печени'),
    description: L('Dumba bilan qoʻy jigari. 1 six.', 'Баранья печень с курдюком. 1 шампур.'),
    price: 20000,
    emoji: '🍢',
    hue: 4,
    weight: '150 g',
  },
  {
    category_id: 2,
    name: L('Lyulya kabob', 'Люля-кебаб'),
    description: L('Qiyma qilingan goʻsht, ziravorlar bilan. 1 six.', 'Рубленое мясо со специями. 1 шампур.'),
    price: 22000,
    emoji: '🍢',
    hue: 18,
    weight: '150 g',
    badges: ['spicy'],
  },
  {
    category_id: 2,
    name: L('Shashlik seti (5 six)', 'Сет шашлыков (5 шампуров)'),
    description: L(
      'Qoʻy, mol, tovuq, jigar va lyulya — butun oila uchun. Piyoz va non bilan.',
      'Баранина, говядина, курица, печень и люля — для всей семьи. С луком и лепёшкой.',
    ),
    price: 105000,
    old_price: 120000,
    emoji: '🍖',
    hue: 10,
    weight: '750 g',
    badges: ['hit'],
  },
  // 3 — Somsa va non
  {
    category_id: 3,
    name: L('Tandir somsa', 'Тандырная самса'),
    description: L('Qoʻy goʻshti va dumba bilan, tandirda pishiriladi.', 'С бараниной и курдюком, выпекается в тандыре.'),
    price: 12000,
    emoji: '🥟',
    hue: 38,
    weight: '180 g',
    badges: ['hit'],
  },
  {
    category_id: 3,
    name: L('Qovoqli somsa', 'Самса с тыквой'),
    description: L('Shirin qovoq va piyoz bilan, tandirda.', 'Со сладкой тыквой и луком, из тандыра.'),
    price: 10000,
    emoji: '🥟',
    hue: 30,
    weight: '160 g',
    badges: ['veg'],
  },
  {
    category_id: 3,
    name: L('Patir non', 'Патыр'),
    description: L('Qatlamli, sutli tandir noni.', 'Слоёная лепёшка на молоке из тандыра.'),
    price: 8000,
    emoji: '🫓',
    hue: 40,
    weight: '300 g',
  },
  {
    category_id: 3,
    name: L('Tandir non', 'Тандырная лепёшка'),
    description: L('Issiq, yangi yopilgan non.', 'Горячая, только из тандыра.'),
    price: 5000,
    emoji: '🫓',
    hue: 44,
    weight: '250 g',
  },
  // 4 — Pitsa
  {
    category_id: 4,
    name: L('Margarita', 'Маргарита'),
    description: L('Pomidor sousi, mozzarella va rayhon.', 'Томатный соус, моцарелла и базилик.'),
    price: 59000,
    emoji: '🍕',
    hue: 14,
    weight: '30 sm',
    badges: ['veg'],
    options: [pizzaSize, pizzaExtras],
  },
  {
    category_id: 4,
    name: L('Pepperoni', 'Пепперони'),
    description: L('Pepperoni kolbasasi, mozzarella, pomidor sousi.', 'Колбаса пепперони, моцарелла, томатный соус.'),
    price: 69000,
    emoji: '🍕',
    hue: 6,
    weight: '30 sm',
    badges: ['hit', 'spicy'],
    options: [pizzaSize, pizzaExtras],
  },
  {
    category_id: 4,
    name: L('Qazili pitsa', 'Пицца с казы'),
    description: L(
      'Qazi, bulgʻor qalampiri, piyoz va mozzarella — milliy uslubda.',
      'Казы, болгарский перец, лук и моцарелла — в национальном стиле.',
    ),
    price: 75000,
    emoji: '🍕',
    hue: 22,
    weight: '30 sm',
    badges: ['new'],
    options: [pizzaSize, pizzaExtras],
  },
  // 5 — Fast food
  {
    category_id: 5,
    name: L('Lavash', 'Лаваш'),
    description: L('Mol goʻshti, yangi sabzavotlar, chips va firma sousi.', 'Говядина, свежие овощи, чипсы и фирменный соус.'),
    price: 32000,
    emoji: '🌯',
    hue: 42,
    weight: '350 g',
    badges: ['hit'],
    options: [
      {
        id: 'size',
        name: L('Oʻlchami', 'Размер'),
        type: 'single',
        required: true,
        options: [
          { id: 'std', name: L('Standart', 'Стандарт'), price: 0 },
          { id: 'big', name: L('Katta', 'Большой'), price: 8000 },
        ],
      },
      {
        id: 'extra',
        name: L('Qoʻshimcha', 'Добавки'),
        type: 'multi',
        required: false,
        max: 2,
        options: [
          { id: 'cheese', name: L('Pishloq', 'Сыр'), price: 5000 },
          { id: 'hot', name: L('Achchiq sous', 'Острый соус'), price: 0 },
        ],
      },
    ],
  },
  {
    category_id: 5,
    name: L('Burger', 'Бургер'),
    description: L(
      'Mol goʻshtidan kotlet, cheddar, tuzlangan bodring va firma sousi.',
      'Котлета из говядины, чеддер, маринованный огурец и фирменный соус.',
    ),
    price: 35000,
    old_price: 42000,
    emoji: '🍔',
    hue: 34,
    weight: '280 g',
  },
  {
    category_id: 5,
    name: L('Hot-dog', 'Хот-дог'),
    description: L('Bulochka, sosiska, bodring va sous.', 'Булочка, сосиска, огурчик и соус.'),
    price: 18000,
    emoji: '🌭',
    hue: 28,
    weight: '200 g',
  },
  {
    category_id: 5,
    name: L('Kartoshka fri', 'Картофель фри'),
    description: L('Qarsildoq, tuzli kartoshka. Ketchup bilan.', 'Хрустящий картофель с солью. С кетчупом.'),
    price: 15000,
    emoji: '🍟',
    hue: 46,
    weight: '150 g',
    badges: ['veg'],
  },
  // 6 — Salatlar
  {
    category_id: 6,
    name: L('Achchiq-chuchuk', 'Ачик-чучук'),
    description: L('Pomidor, piyoz va rayhon — osh bilan ideal.', 'Помидоры, лук и базилик — идеально к плову.'),
    price: 15000,
    emoji: '🍅',
    hue: 4,
    weight: '250 g',
    badges: ['veg'],
  },
  {
    category_id: 6,
    name: L('Sezar', 'Цезарь'),
    description: L(
      'Tovuq filesi, romen salati, parmezan, krutonlar va Sezar sousi.',
      'Куриное филе, романо, пармезан, крутоны и соус «Цезарь».',
    ),
    price: 32000,
    emoji: '🥗',
    hue: 100,
    weight: '250 g',
    badges: ['hit'],
  },
  {
    category_id: 6,
    name: L('Grek salati', 'Греческий салат'),
    description: L('Bodring, pomidor, zaytun va brinza pishlogʻi.', 'Огурцы, помидоры, оливки и сыр брынза.'),
    price: 28000,
    emoji: '🥗',
    hue: 110,
    weight: '250 g',
    badges: ['veg'],
  },
  {
    category_id: 6,
    name: L('Olivye', 'Оливье'),
    description: L('Klassik retsept: tovuq, kartoshka, noʻxat va mayonez.', 'Классический рецепт: курица, картофель, горошек и майонез.'),
    price: 24000,
    emoji: '🥗',
    hue: 80,
    weight: '250 g',
  },
  // 7 — Desertlar
  {
    category_id: 7,
    name: L('Medovik', 'Медовик'),
    description: L('Asalli qatlamli tort, mayin smetanali krem bilan.', 'Медовый торт с нежным сметанным кремом.'),
    price: 22000,
    emoji: '🍰',
    hue: 34,
    weight: '150 g',
    badges: ['hit'],
  },
  {
    category_id: 7,
    name: L('Chak-chak', 'Чак-чак'),
    description: L('Asalli anʼanaviy shirinlik.', 'Традиционная сладость с мёдом.'),
    price: 18000,
    emoji: '🍯',
    hue: 40,
    weight: '200 g',
  },
  {
    category_id: 7,
    name: L('Muzqaymoq', 'Мороженое'),
    description: L('3 shar: vanil, shokolad, qulupnay.', '3 шарика: ваниль, шоколад, клубника.'),
    price: 15000,
    emoji: '🍨',
    hue: 330,
    weight: '150 g',
  },
  {
    category_id: 7,
    name: L('Paxlava', 'Пахлава'),
    description: L('Yongʻoqli, asalli qatlama shirinlik.', 'Слоёная сладость с орехами и мёдом.'),
    price: 20000,
    emoji: '🥮',
    hue: 32,
    weight: '150 g',
  },
  // 8 — Ichimliklar
  {
    category_id: 8,
    name: L('Koʻk choy (choynak)', 'Зелёный чай (чайник)'),
    description: L('Ozgina qaynatilgan koʻk choy.', 'Свежезаваренный зелёный чай.'),
    price: 5000,
    emoji: '🍵',
    hue: 130,
    weight: '0.8 L',
  },
  {
    category_id: 8,
    name: L('Qora choy (choynak)', 'Чёрный чай (чайник)'),
    description: L('Limon bilan yoki limonsiz.', 'С лимоном или без.'),
    price: 5000,
    emoji: '🫖',
    hue: 24,
    weight: '0.8 L',
  },
  {
    category_id: 8,
    name: L('Limonad', 'Лимонад'),
    description: L('Yalpizli limonad, yangi siqilgan limon sharbati bilan.', 'Мятный лимонад со свежевыжатым лимоном.'),
    price: 18000,
    emoji: '🍋',
    hue: 54,
    weight: '0.5 L',
    badges: ['new'],
    options: [
      {
        id: 'taste',
        name: L('Taʼmi', 'Вкус'),
        type: 'single',
        required: true,
        options: [
          { id: 'classic', name: L('Klassik', 'Классический'), price: 0 },
          { id: 'straw', name: L('Qulupnay', 'Клубника'), price: 3000 },
          { id: 'mango', name: L('Mango', 'Манго'), price: 3000 },
        ],
      },
    ],
  },
  {
    category_id: 8,
    name: L('Kompot', 'Компот'),
    description: L('Mavsumiy mevalardan uy kompoti.', 'Домашний компот из сезонных фруктов.'),
    price: 10000,
    emoji: '🧃',
    hue: 352,
    weight: '0.5 L',
  },
  {
    category_id: 8,
    name: L('Ayron', 'Айран'),
    description: L('Sovuq, yalpizli ayron.', 'Холодный айран с мятой.'),
    price: 8000,
    emoji: '🥛',
    hue: 200,
    weight: '0.4 L',
  },
  {
    category_id: 8,
    name: L('Kapuchino', 'Капучино'),
    description: L('Espresso va mayin sut koʻpigi.', 'Эспрессо с нежной молочной пенкой.'),
    price: 18000,
    emoji: '☕',
    hue: 28,
    weight: '250 ml',
    options: [
      {
        id: 'size',
        name: L('Hajmi', 'Объём'),
        type: 'single',
        required: true,
        options: [
          { id: 's', name: L('250 ml', '250 мл'), price: 0 },
          { id: 'l', name: L('350 ml', '350 мл'), price: 6000 },
        ],
      },
      {
        id: 'syrup',
        name: L('Sirop', 'Сироп'),
        type: 'multi',
        required: false,
        max: 2,
        options: [
          { id: 'caramel', name: L('Karamel', 'Карамель'), price: 4000 },
          { id: 'vanilla', name: L('Vanil', 'Ваниль'), price: 4000 },
          { id: 'hazelnut', name: L('Oʻrmon yongʻogʻi', 'Лесной орех'), price: 4000 },
        ],
      },
    ],
  },
  {
    category_id: 8,
    name: L('Gazli ichimlik', 'Газированный напиток'),
    description: L('Muzdek, 0.5 litrli shisha.', 'Ледяной, бутылка 0,5 л.'),
    price: 9000,
    emoji: '🥤',
    hue: 0,
    weight: '0.5 L',
    options: [
      {
        id: 'taste',
        name: L('Taʼmi', 'Вкус'),
        type: 'single',
        required: true,
        options: [
          { id: 'cola', name: L('Kola', 'Кола'), price: 0 },
          { id: 'orange', name: L('Apelsin', 'Апельсин'), price: 0 },
          { id: 'lemon', name: L('Limon', 'Лимон'), price: 0 },
        ],
      },
    ],
  },
];

export const DEMO_DISHES = dishes.map((d, i) => ({
  ...d,
  old_price: d.old_price ?? null,
  badges: d.badges || [],
  options: d.options || [],
  sort: i + 1,
}));

export const DEMO_BANNERS = [
  {
    title: L('Birinchi buyurtmaga −15%', '−15% на первый заказ'),
    subtitle: L('Promokod: SALOM15', 'Промокод: SALOM15'),
    emoji: '🎁',
    hue: 24,
    link_type: 'promo',
    link_value: 'SALOM15',
    sort: 1,
  },
  {
    title: L('Shashlik seti −12%', 'Сет шашлыков −12%'),
    subtitle: L('5 six atigi 105 000 soʻm', '5 шампуров всего за 105 000 сум'),
    emoji: '🍖',
    hue: 6,
    link_type: 'dish',
    link_value: 'Shashlik seti (5 six)',
    sort: 2,
  },
  {
    title: L('Yetkazib berish bepul', 'Бесплатная доставка'),
    subtitle: L('150 000 soʻmdan ortiq buyurtmalarga', 'При заказе от 150 000 сум'),
    emoji: '🛵',
    hue: 150,
    link_type: 'none',
    link_value: '',
    sort: 3,
  },
  {
    title: L('Har xariddan 3% keshbek', '3% кешбэк с каждого заказа'),
    subtitle: L('Bonuslar bilan keyingi buyurtmani toʻlang', 'Оплачивайте бонусами следующие заказы'),
    emoji: '💎',
    hue: 262,
    link_type: 'none',
    link_value: '',
    sort: 4,
  },
];

export const DEMO_PROMOS = [
  {
    code: 'SALOM15',
    type: 'percent',
    value: 15,
    min_order: 50000,
    max_discount: 30000,
    per_user_limit: 1,
    first_order_only: true,
    description: L('Birinchi buyurtmaga 15% chegirma', 'Скидка 15% на первый заказ'),
  },
  {
    code: 'LAZZAT10',
    type: 'fixed',
    value: 10000,
    min_order: 100000,
    max_discount: null,
    per_user_limit: 1,
    first_order_only: false,
    description: L('100 000 soʻmdan ortiq buyurtmaga 10 000 soʻm chegirma', 'Скидка 10 000 сум на заказ от 100 000 сум'),
  },
];
