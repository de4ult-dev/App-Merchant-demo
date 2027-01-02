import type { DemoBrand, DemoMerchant } from './demo-data';

/**
 * The second part of the demo: this year's phones, more merchants, and a busy market.
 * Prices sit near Egyptian shop prices of December 2026. They are for the demo only.
 */

const A = 'أسود';
const W = 'أبيض';
const BLUE = 'أزرق';
const GREEN = 'أخضر';
const PURPLE = 'بنفسجي';
const GOLD = 'ذهبي';
const GREY = 'رمادي';
const SILVER = 'فضي';
const LIGHT_BLUE = 'أزرق فاتح';
const PINK = 'وردي';
const TITANIUM = 'تيتانيوم';
const ORANGE = 'برتقالي';

type Row = [
  modelName: string, alias: string, year: number, base: number, colours: string[], storages: number[], ramGb: number,
  screen: string, chipset: string, batteryMah: number, mainCamera: string, os: string, network: string,
];

const brand = (name: string, rows: Row[]): DemoBrand => ({
  brand: name,
  models: rows.map(([modelName, alias, releaseYear, base, colours, storages, ramGb, screen, chipset, batteryMah, mainCamera, os, network]) => ({
    modelName, aliases: [alias], releaseYear, base, colours, storages, ramGb, screen, chipset, batteryMah, mainCamera, os, network,
  })),
});

export const MARKET_CATALOG: DemoBrand[] = [
  brand('Apple', [
    ['iPhone 17 Pro Max', 'ايفون 17 برو ماكس', 2025, 89900, [ORANGE, BLUE, SILVER], [256, 512, 1024], 12, '6.9 بوصة OLED 120Hz', 'Apple A19 Pro', 5088, '48 + 48 + 48 ميجا', 'iOS 26', '5G'],
    ['iPhone 17 Pro', 'ايفون 17 برو', 2025, 81500, [ORANGE, BLUE, SILVER], [256, 512, 1024], 12, '6.3 بوصة OLED 120Hz', 'Apple A19 Pro', 4252, '48 + 48 + 48 ميجا', 'iOS 26', '5G'],
    ['iPhone 17', 'ايفون 17', 2025, 58900, [A, W, LIGHT_BLUE, PURPLE, GREEN], [256, 512], 8, '6.3 بوصة OLED 120Hz', 'Apple A19', 3692, '48 + 48 ميجا', 'iOS 26', '5G'],
    ['iPhone 16 Pro Max', 'ايفون 16 برو ماكس', 2024, 76500, [TITANIUM, A, W, GOLD], [256, 512, 1024], 8, '6.9 بوصة OLED 120Hz', 'Apple A18 Pro', 4685, '48 + 48 + 12 ميجا', 'iOS 18', '5G'],
    ['iPhone 16e', 'ايفون 16 اي', 2025, 37500, [A, W], [128, 256], 8, '6.1 بوصة OLED', 'Apple A18', 4005, '48 ميجا', 'iOS 18', '5G'],
    ['iPhone 15 Pro Max', 'ايفون 15 برو ماكس', 2023, 64000, [TITANIUM, A, BLUE, W], [256, 512, 1024], 8, '6.7 بوصة OLED 120Hz', 'Apple A17 Pro', 4441, '48 + 12 + 12 ميجا', 'iOS 17', '5G'],
    ['iPhone 14', 'ايفون 14', 2022, 35500, [A, W, BLUE, PURPLE], [128, 256], 6, '6.1 بوصة OLED', 'Apple A15 Bionic', 3279, '12 + 12 ميجا', 'iOS 16', '5G'],
    ['iPhone 11', 'ايفون 11', 2019, 17500, [A, W, GREEN, PURPLE], [64, 128], 4, '6.1 بوصة IPS LCD', 'Apple A13 Bionic', 3110, '12 + 12 ميجا', 'iOS 13', '4G'],
  ]),
  brand('Samsung', [
    ['Galaxy S25 Ultra', 'جالكسي S25 الترا', 2025, 67500, [TITANIUM, A, BLUE, SILVER], [256, 512, 1024], 12, '6.9 بوصة Dynamic AMOLED 120Hz', 'Snapdragon 8 Elite', 5000, '200 + 50 + 50 + 10 ميجا', 'Android 15', '5G'],
    ['Galaxy S25', 'جالكسي S25', 2025, 43500, [BLUE, SILVER, GREEN], [128, 256, 512], 12, '6.2 بوصة Dynamic AMOLED 120Hz', 'Snapdragon 8 Elite', 4000, '50 + 12 + 10 ميجا', 'Android 15', '5G'],
    ['Galaxy A56', 'جالكسي A56', 2025, 19500, [A, GREY, GREEN, PINK], [128, 256], 8, '6.7 بوصة Super AMOLED 120Hz', 'Exynos 1580', 5000, '50 + 12 + 5 ميجا', 'Android 15', '5G'],
    ['Galaxy A36', 'جالكسي A36', 2025, 17200, [A, W, PURPLE, GREEN], [128, 256], 8, '6.7 بوصة Super AMOLED 120Hz', 'Snapdragon 6 Gen 3', 5000, '50 + 8 + 5 ميجا', 'Android 15', '5G'],
    ['Galaxy A26', 'جالكسي A26', 2025, 13600, [A, W, GREEN, PINK], [128, 256], 6, '6.7 بوصة Super AMOLED 120Hz', 'Exynos 1380', 5000, '50 + 8 + 2 ميجا', 'Android 15', '5G'],
    ['Galaxy A16', 'جالكسي A16', 2024, 8700, [A, GREEN, GREY], [128, 256], 6, '6.7 بوصة Super AMOLED 90Hz', 'Helio G99', 5000, '50 + 5 + 2 ميجا', 'Android 14', '4G'],
    ['Galaxy A06', 'جالكسي A06', 2024, 6100, [A, GOLD, LIGHT_BLUE], [64, 128], 4, '6.7 بوصة PLS LCD', 'Helio G85', 5000, '50 + 2 ميجا', 'Android 14', '4G'],
  ]),
  brand('Xiaomi', [
    ['Redmi Note 14', 'ريدمي نوت 14', 2025, 9100, [A, BLUE, GREEN, PURPLE], [128, 256], 8, '6.67 بوصة AMOLED 120Hz', 'Helio G99 Ultra', 5500, '108 + 2 + 2 ميجا', 'Android 14', '4G'],
    ['Redmi Note 14 Pro', 'ريدمي نوت 14 برو', 2025, 11900, [A, BLUE, PURPLE], [256, 512], 8, '6.67 بوصة AMOLED 120Hz', 'Helio G100 Ultra', 5500, '200 + 8 + 2 ميجا', 'Android 14', '4G'],
    ['Redmi 14C', 'ريدمي 14 سي', 2024, 6200, [A, BLUE, GREEN, PURPLE], [128, 256], 4, '6.88 بوصة IPS LCD 120Hz', 'Helio G81 Ultra', 5160, '50 ميجا', 'Android 14', '4G'],
    ['Poco X7 Pro', 'بوكو X7 برو', 2025, 18900, [A, GREEN], [256, 512], 12, '6.67 بوصة AMOLED 120Hz', 'Dimensity 8400 Ultra', 6000, '50 + 8 ميجا', 'Android 15', '5G'],
  ]),
  brand('Oppo', [
    ['Reno 13F', 'اوبو رينو 13 اف', 2025, 18400, [GREY, PURPLE], [256, 512], 8, '6.67 بوصة AMOLED 120Hz', 'Helio G100', 5800, '50 + 8 + 2 ميجا', 'Android 15', '4G'],
    ['A5 Pro', 'اوبو A5 برو', 2025, 12300, [GREEN, GOLD], [128, 256], 8, '6.67 بوصة IPS LCD 90Hz', 'Snapdragon 6s Gen 1', 5800, '50 + 2 ميجا', 'Android 15', '4G'],
  ]),
  brand('Realme', [
    ['14T', 'ريلمي 14T', 2025, 14800, [A, GREEN, PURPLE], [256], 8, '6.67 بوصة AMOLED 120Hz', 'Dimensity 6300', 6000, '50 + 2 ميجا', 'Android 15', '5G'],
    ['C75', 'ريلمي C75', 2024, 10200, [A, GOLD], [128, 256], 8, '6.72 بوصة IPS LCD 90Hz', 'Helio G92 Max', 6000, '50 ميجا', 'Android 14', '4G'],
  ]),
  brand('Infinix', [
    ['Hot 50 Pro', 'انفينيكس هوت 50 برو', 2024, 8600, [A, GREY, PURPLE], [128, 256], 8, '6.78 بوصة AMOLED 120Hz', 'Helio G100', 5000, '50 ميجا', 'Android 14', '4G'],
    ['Smart 9', 'انفينيكس سمارت 9', 2024, 4900, [A, GOLD, GREEN], [64, 128], 4, '6.7 بوصة IPS LCD 120Hz', 'Helio G81', 5000, '13 ميجا', 'Android 14', '4G'],
  ]),
  brand('Vivo', [
    ['V50', 'فيفو V50', 2025, 25500, [A, PURPLE, GREY], [256, 512], 12, '6.77 بوصة AMOLED 120Hz', 'Snapdragon 7 Gen 3', 6000, '50 + 50 ميجا', 'Android 15', '5G'],
  ]),
  brand('Honor', [
    ['X9c', 'هونر X9c', 2024, 17900, [A, PURPLE], [256, 512], 12, '6.78 بوصة AMOLED 120Hz', 'Snapdragon 6 Gen 1', 6600, '108 + 5 ميجا', 'Android 14', '5G'],
    ['X7c', 'هونر X7c', 2024, 9700, [A, W, GREEN], [256], 8, '6.77 بوصة IPS LCD 120Hz', 'Snapdragon 685', 6000, '108 + 2 ميجا', 'Android 14', '4G'],
  ]),
  brand('Tecno', [
    ['Camon 40', 'تكنو كامون 40', 2025, 11600, [A, GREEN, W], [256], 8, '6.78 بوصة AMOLED 120Hz', 'Helio G100 Ultimate', 5200, '50 + 8 ميجا', 'Android 15', '4G'],
    ['Spark 30', 'تكنو سبارك 30', 2024, 7100, [A, W, BLUE], [128, 256], 8, '6.78 بوصة IPS LCD 90Hz', 'Helio G91', 5000, '64 ميجا', 'Android 14', '4G'],
  ]),
];

/** What moved lately, in EGP: today's list and the price history read these. */
export const MARKET_MOVES: { phone: string; move: number; hoursAgo: number }[] = [
  { phone: 'Apple|iPhone 17 Pro Max', move: -1600, hoursAgo: 2 },
  { phone: 'Apple|iPhone 16 Pro Max', move: -1200, hoursAgo: 3 },
  { phone: 'Apple|iPhone 17', move: 700, hoursAgo: 4 },
  { phone: 'Samsung|Galaxy S25 Ultra', move: -1500, hoursAgo: 2 },
  { phone: 'Samsung|Galaxy A56', move: -400, hoursAgo: 5 },
  { phone: 'Samsung|Galaxy A16', move: 200, hoursAgo: 1 },
  { phone: 'Xiaomi|Redmi Note 14', move: -300, hoursAgo: 3 },
  { phone: 'Xiaomi|Poco X7 Pro', move: 400, hoursAgo: 6 },
  { phone: 'Honor|X9c', move: -500, hoursAgo: 26 },
  { phone: 'Vivo|V50', move: -700, hoursAgo: 29 },
  { phone: 'Oppo|Reno 13F', move: 300, hoursAgo: 31 },
];

const shop = (n: number, name: string, shopNameAr: string, governorate: string, area: string, address: string): DemoMerchant => ({
  mobile: `+2015000001${String(n).padStart(2, '0')}`,
  name,
  contactName: name,
  shopNameAr,
  commercialRegistryNumber: `CR-20${14 + (n % 11)}-${String(20417 + n * 3719).slice(0, 5)}`,
  governorate,
  area,
  address,
  status: 'approved',
});

/** Merchant 100 is the first of these everywhere below, 101 the second, and so on. */
export const FIRST_NEW = 100;
export const MARKET_MERCHANTS: DemoMerchant[] = [
  shop(1, 'محمود عبد العال', 'عبد العال ستور', 'القاهرة', 'وسط البلد', 'شارع عبد العزيز، 27'),
  shop(2, 'تامر السيد', 'تامر فون', 'القاهرة', 'العتبة', 'مول البستان، الدور الأول'),
  shop(3, 'إسلام جمال', 'جمال تليكوم', 'الجيزة', 'المهندسين', 'شارع جامعة الدول، 48'),
  shop(4, 'رانيا عماد', 'موبايل زون', 'القاهرة', 'التجمع الخامس', 'شارع التسعين، مول بوينت 90'),
  shop(5, 'عمر خالد', 'العمرية للاتصالات', 'الإسكندرية', 'محطة الرمل', 'شارع سعد زغلول، 15'),
  shop(6, 'حسن الدسوقي', 'الدسوقي موبايل', 'المنصورة', 'حي الجامعة', 'شارع جيهان، 33'),
  shop(7, 'أيمن فاروق', 'فاروق للمحمول', 'الزقازيق', 'القومية', 'شارع المحافظة، 11'),
  shop(8, 'مينا عاطف', 'مينا موبايل', 'القاهرة', 'شبرا', 'شارع شبرا، 142'),
  shop(9, 'بسمة طارق', 'بسمة فون', 'الجيزة', 'الهرم', 'شارع الهرم، 210'),
  shop(10, 'عبد الله مجدي', 'مجدي ستور', 'بورسعيد', 'حي العرب', 'شارع التجاري، 64'),
  shop(11, 'شادي نبيل', 'نبيل تك', 'القاهرة', 'مصر الجديدة', 'شارع بغداد، 19'),
  shop(12, 'محمد الصعيدي', 'الصعيدي للتليفونات', 'سوهاج', 'وسط البلد', 'شارع المحطة، 7'),
  shop(13, 'خالد البنا', 'البنا موبايلات', 'دمياط', 'دمياط الجديدة', 'الشارع المركزي، 22'),
  shop(14, 'هبة رمزي', 'رمزي سمارت', 'الإسماعيلية', 'حي السلام', 'شارع شبين، 5'),
  shop(15, 'جورج منير', 'منير فون', 'القاهرة', 'عين شمس', 'شارع أحمد عصمت، 88'),
  shop(16, 'وائل شكري', 'شكري للجملة', 'القاهرة', 'وسط البلد', 'شارع عبد العزيز، 41'),
];

export interface MarketOffer {
  key: string;
  merchant: number;
  type: 'sale' | 'wanted';
  phone: string;
  storage: string;
  colour: string | null;
  condition: 'new' | 'used';
  quantity: number;
  /** Null: the price is to be agreed. */
  price: number | null;
  notes: string;
  views: number;
  minutesAgo: number;
  sold?: boolean;
}

type OfferRow = [
  merchant: number, type: 'بيع' | 'شرا', phone: string, storage: string, colour: string | null, condition: 'زيرو' | 'مستعمل',
  quantity: number, price: number | null, notes: string, views: number, minutesAgo: number, sold?: true,
];

const OFFER_ROWS: OfferRow[] = [
  [100, 'بيع', 'Apple|iPhone 17 Pro Max', '256GB', ORANGE, 'زيرو', 3, 89200, 'متبرشم، ضمان الوكيل سنة، وفاتورة ضريبية.', 64, 9],
  [115, 'بيع', 'Samsung|Galaxy A16', '128GB', A, 'زيرو', 40, 8450, 'سعر الكرتونة. أقل كمية 10 قطع، والتسليم من المحل.', 118, 22],
  [102, 'شرا', 'Samsung|Galaxy S25 Ultra', '256GB', TITANIUM, 'زيرو', 2, 66000, 'محتاجهم النهارده، كاش عند الاستلام.', 27, 31],
  [107, 'بيع', 'Apple|iPhone 13', '128GB', BLUE, 'مستعمل', 1, 24500, 'بطارية 87%، مفتوحش قبل كده، معاه العلبة.', 41, 48],
  [103, 'بيع', 'Apple|iPhone 17', '256GB', PURPLE, 'زيرو', 4, 58300, 'نسخة شرق أوسط، متبرشم.', 35, 63],
  [101, 'بيع', 'Xiaomi|Redmi Note 14', '256GB', A, 'زيرو', 12, null, 'كمية، والسعر على حسب العدد. كلمني.', 73, 77],
  [108, 'بيع', 'Samsung|Galaxy A56', '256GB', GREY, 'زيرو', 5, 21400, 'ضمان سنتين، ومعاه سكرينة هدية.', 29, 96],
  [105, 'شرا', 'Apple|iPhone 11', '128GB', null, 'مستعمل', 5, 15500, 'أي لون، البطارية فوق 80% ومن غير تغيير شاشة.', 52, 118],
  [110, 'بيع', 'Samsung|Galaxy S25 Ultra', '512GB', A, 'زيرو', 1, 73900, 'آخر قطعة عندي بالسعر ده.', 46, 140],
  [104, 'بيع', 'Honor|X9c', '256GB', PURPLE, 'زيرو', 6, 17500, 'متاح في إسكندرية، والشحن للمحافظات على المشتري.', 18, 165],
  [109, 'بيع', 'Apple|iPhone 15', '128GB', A, 'زيرو', 3, 41200, 'وارد بورسعيد، ضمان المحل سنة.', 57, 190],
  [112, 'بيع', 'Oppo|Reno 13F', '256GB', GREY, 'زيرو', 4, 18100, 'ضمان الوكيل، ومعاه الجراب الأصلي.', 14, 220],
  [106, 'شرا', 'Xiaomi|Redmi 14C', '128GB', null, 'زيرو', 15, 5950, 'لمحل في الزقازيق، محتاج فاتورة.', 33, 245],
  [114, 'بيع', 'Apple|iPhone 14', '128GB', PURPLE, 'مستعمل', 2, 29800, 'الاتنين حالة ممتازة، بطارية 89% و91%.', 38, 270],
  [111, 'بيع', 'Infinix|Hot 50 Pro', '256GB', GREY, 'زيرو', 8, 8900, 'متاح في سوهاج وأسيوط.', 16, 300],
  [113, 'بيع', 'Samsung|Galaxy A36', '256GB', PURPLE, 'زيرو', 3, 18300, 'متبرشم، وممكن بدل بفرق السعر.', 21, 335],
  [100, 'شرا', 'Apple|iPhone 16 Pro Max', '256GB', TITANIUM, 'زيرو', 3, 75000, 'لو عندك أكتر من تلاتة هاخدهم.', 44, 370],
  [115, 'بيع', 'Xiaomi|Redmi 14C', '256GB', BLUE, 'زيرو', 60, 6450, 'جملة بس. الكرتونة 20 قطعة ألوان متنوعة.', 131, 410],
  [101, 'بيع', 'Samsung|Galaxy S24 Ultra', '256GB', TITANIUM, 'مستعمل', 1, 42500, 'استخدام 7 شهور، لسه في الضمان، من غير خدوش.', 62, 455],
  [103, 'شرا', 'Honor|X7c', '256GB', GREEN, 'زيرو', 4, null, 'ابعتلي سعرك وهرد عليك في ساعتها.', 11, 500],
  [107, 'بيع', 'Xiaomi|Poco X7 Pro', '512GB', A, 'زيرو', 2, 21200, 'نسخة جلوبال، ضمان المحل سنة.', 26, 560],
  [102, 'بيع', 'Apple|iPhone 17 Pro', '256GB', BLUE, 'زيرو', 2, 80900, 'متبرشم، والتسليم في المهندسين.', 49, 610],
  [110, 'شرا', 'Samsung|Galaxy A06', '128GB', null, 'زيرو', 20, 6300, 'مطلوبين قبل يوم الخميس.', 37, 680],
  [108, 'بيع', 'Realme|14T', '256GB', GREEN, 'زيرو', 3, 14500, 'أقل من سعر المحلات، ضمان الوكيل.', 12, 760],
  [104, 'بيع', 'Apple|iPhone 15 Pro Max', '256GB', TITANIUM, 'مستعمل', 1, 52500, 'بطارية 92%، والعلبة والفاتورة موجودين.', 70, 850],
  [105, 'بيع', 'Vivo|V50', '256GB', PURPLE, 'زيرو', 2, 25000, 'متاح في المنصورة.', 9, 980],
  [109, 'بيع', 'Samsung|Galaxy A26', '128GB', A, 'زيرو', 7, 13300, 'ضمان سنتين، وفاتورة.', 23, 1120],
  [112, 'شرا', 'Apple|iPhone 13', '128GB', null, 'مستعمل', 3, 23000, 'محتاج أجهزة نضيفة من غير فتح.', 31, 1290],
  [113, 'بيع', 'Tecno|Camon 40', '256GB', GREEN, 'زيرو', 5, 11300, 'عرض لحد آخر الأسبوع.', 15, 1480],
  [114, 'بيع', 'Xiaomi|Redmi Note 14 Pro', '256GB', BLUE, 'زيرو', 6, 11750, 'لو هتاخد الستة السعر 11,600.', 42, 1710],
  // These stayed open for days: the private chats below are about them.
  [100, 'بيع', 'Apple|iPhone 17 Pro Max', '512GB', ORANGE, 'زيرو', 3, 101500, 'متبرشم، ضمان الوكيل وفاتورة.', 143, 3500],
  [115, 'بيع', 'Samsung|Galaxy A16', '256GB', A, 'زيرو', 30, 9400, 'أسود وأخضر ورمادي، والتسليم من المحل.', 171, 3580],
  [107, 'بيع', 'Apple|iPhone 13', '256GB', W, 'مستعمل', 1, 26500, 'حالة ممتازة ومعاه العلبة.', 66, 3640],
  [101, 'بيع', 'Xiaomi|Redmi Note 14', '128GB', GREEN, 'زيرو', 10, null, 'السعر على حسب الكمية.', 97, 3700],
  [108, 'بيع', 'Samsung|Galaxy A56', '128GB', A, 'زيرو', 6, 19100, 'ضمان الوكيل سنتين.', 88, 3760],
  [110, 'بيع', 'Samsung|Galaxy S25 Ultra', '256GB', SILVER, 'زيرو', 1, 67000, 'قطعة واحدة متبرشمة.', 92, 3820],
  [104, 'بيع', 'Honor|X9c', '512GB', A, 'زيرو', 4, 19900, 'متاح في إسكندرية، وبشحن للمحافظات.', 45, 3880],
  [109, 'بيع', 'Apple|iPhone 15', '256GB', BLUE, 'زيرو', 2, 46500, 'وارد بورسعيد، ضمان المحل سنة.', 79, 3940],
  [114, 'بيع', 'Apple|iPhone 14', '256GB', W, 'مستعمل', 2, 32000, 'الاتنين نضاف، وتقدر تفحص قبل الدفع.', 58, 4000],
  [102, 'بيع', 'Apple|iPhone 17 Pro', '512GB', SILVER, 'زيرو', 1, 91800, 'متبرشم، وبقبل بدل.', 83, 4060],
  [115, 'بيع', 'Samsung|Galaxy A06', '64GB', GOLD, 'زيرو', 50, 5900, 'خلصت الكمية، الوارد الجديد يوم السبت.', 156, 1400, true],
  [106, 'بيع', 'Apple|iPhone 11', '64GB', W, 'مستعمل', 1, 14800, 'اتباع في نفس اليوم، شكرًا.', 60, 1900, true],
  [111, 'بيع', 'Honor|X7c', '256GB', A, 'زيرو', 3, 9500, 'اتباعوا لتاجر من أسيوط.', 28, 2300, true],
];

export const MARKET_OFFERS: MarketOffer[] = OFFER_ROWS.map(
  ([merchant, type, phone, storage, colour, condition, quantity, price, notes, views, minutesAgo, sold], index) => ({
    key: `market-${index + 1}`,
    merchant,
    type: type === 'بيع' ? 'sale' : 'wanted',
    phone,
    storage,
    colour,
    condition: condition === 'زيرو' ? 'new' : 'used',
    quantity,
    price,
    notes,
    views,
    minutesAgo,
    sold,
  }),
);

/** The room's talk, oldest first: who, what, minutes ago, and the line it answers (its place in this list). */
export const ROOM_TALK: [merchant: number, body: string, minutesAgo: number, answers?: number][] = [
  [101, 'صباح الخير يا جماعة، السوق عامل إيه عندكم؟', 1640],
  [105, 'صباح النور، المنصورة هادية شوية. الشغل كله على الفئة المتوسطة.', 1634, 0],
  [115, 'وصلني وارد A16 وريدمي 14C، اللي عايز كمية يكلمني.', 1610],
  [106, 'ريدمي 14C بكام الكرتونة؟', 1603, 2],
  [115, 'القطعة 6,450 لو كرتونة كاملة.', 1598, 3],
  [111, 'الشحن لسوهاج بياخد قد إيه؟', 1590, 2],
  [115, 'يومين بالكتير، وبيطلع من عبد العزيز كل يوم العصر.', 1583, 5],
  [103, 'حد لاحظ إن ايفون 16 برو ماكس بينزل بقاله أسبوع؟', 1480],
  [100, 'أيوه، من ساعة ما 17 بقى متوفر. نصيحة ماتخزنش منه.', 1474, 7],
  [102, 'أنا بعت اتنين امبارح بالعافية.', 1466, 7],
  [1, 'عندي زبونة عايزة ايفون 15 وردي، حد عنده؟', 1390],
  [109, 'عندي أسود بس. الوردي بييجي يوم التلات.', 1381, 10],
  [1, 'تمام، احجزلي واحد لو وصل.', 1377, 11],
  [107, 'خلوا بالكم، فيه أجهزة A56 متجددة بتتباع على إنها زيرو. افحصوا البرشام كويس.', 1210],
  [104, 'حصل معايا فعلًا الأسبوع اللي فات. راجعوا رقم IMEI قبل ما تدفعوا.', 1202, 13],
  [5, 'كلام مهم، شكرًا يا مينا.', 1195, 13],
  [110, 'سعر S25 الترا نزل تاني النهارده.', 980],
  [4, 'عندي واحد 256 لو حد محتاجه.', 972, 16],
  [102, 'أنا محتاج اتنين، هكلمك خاص.', 966, 17],
  [108, 'نازلة بعرض A56 رمادي، ضمان سنتين. بصوا عليه في العروض.', 820],
  [112, 'الألوان المتاحة إيه؟', 812, 19],
  [108, 'رمادي وأسود، والأخضر يومين ويوصل.', 806, 20],
  [0, 'حد بيشتري مستعمل بالكمية؟ عندي 7 أجهزة ايفون 11 و12.', 640],
  [105, 'أنا، بس البطارية فوق 80%.', 631, 22],
  [0, 'خمسة منهم فوق 85%. هصورهملك وأبعتلك.', 627, 23],
  [113, 'الإسماعيلية ناقصها هونر X9c، اللي عنده يقولي.', 520],
  [104, 'متاح عندي ستة، بنفسجي.', 511, 25],
  [114, 'يا جماعة سعر الشحن زاد على حد غيري؟', 430],
  [106, 'زاد 15 جنيه على الطرد من أول الشهر.', 422, 27],
  [109, 'عندنا زي ما هو.', 415, 27],
  [101, 'ريدمي نوت 14 عليه طلب جامد الأيام دي.', 300],
  [3, 'فعلًا، بعت أربعة النهارده في المنيا.', 291, 30],
  [115, 'عندي منه كمية، بس الأسود قرب يخلص.', 284, 30],
  [2, 'حد جرب يبيع ايفون 17 البرتقالي؟ بيتطلب؟', 190],
  [100, 'ده أكتر لون بيتطلب عندي.', 183, 33],
  [103, 'في التجمع الأزرق والبرتقالي، والفضي بيقعد.', 177, 33],
  [110, 'محتاج 20 قطعة A06 قبل الخميس، نزلت الطلب في العروض.', 96],
  [115, 'اللي عندي خلص، الوارد يوم السبت. ينفعك؟', 88, 36],
  [110, 'لأ، محتاجهم الخميس. شكرًا يا وائل.', 84, 37],
  [107, 'السوق صاحي النهارده ما شاء الله.', 41],
  [102, 'الحمد لله، ربنا يرزق الجميع.', 34, 39],
  [100, 'نزلت 3 قطع 17 برو ماكس برتقالي، اللي محتاج يلحق.', 8],
];

/** Private chats about one of the offers above: `b` opened it, `s` is the offer's owner. Oldest first. */
export const CHAT_SCRIPTS: { offer: number; talk: [from: 'b' | 's', body: string][] }[] = [
  { offer: 30, talk: [
    ['b', 'السلام عليكم، البرو ماكس البرتقالي 512 لسه موجود؟'], ['s', 'وعليكم السلام، موجود منه 3 قطع.'],
    ['b', 'لو خدت اتنين السعر كام؟'], ['s', '101,000 للقطعة، وده آخري والله.'], ['b', 'تمام، بكرة الضهر هعدي عليك.'], ['s', 'تنور. أحجزهملك باسم المحل؟'],
  ] },
  { offer: 31, talk: [
    ['b', 'عايز 10 قطع A16 256، فيه ألوان؟'], ['s', 'أسود وأخضر ورمادي، نوّع زي ما تحب.'], ['b', '5 أسود و3 أخضر و2 رمادي.'],
    ['s', 'الإجمالي 94,000. تستلم من المحل ولا أشحن؟'], ['b', 'هبعت حد يستلم قبل 6.'], ['s', 'تمام، الفاتورة جاهزة.'],
  ] },
  { offer: 32, talk: [
    ['b', 'الايفون 13 اتغير فيه أي حاجة؟'], ['s', 'لأ، كله أصلي. البطارية 88% ومعاه العلبة.'], ['b', 'ينفع 25,500؟'], ['s', 'صعب. 26,000 وخلصنا.'],
  ] },
  { offer: 33, talk: [
    ['b', 'ريدمي نوت 14 الأخضر بكام لو هاخد 6؟'], ['s', '8,950 للقطعة في الستة.'], ['b', 'كتير شوية، جالي 8,800.'], ['s', 'خدهم بـ 8,850 والشحن عليا.'], ['b', 'اتفقنا، ابعتلي بيانات التحويل.'],
  ] },
  { offer: 34, talk: [
    ['b', 'الـ A56 معاه ضمان سنتين بجد؟'], ['s', 'أيوه ضمان الوكيل، والكارت جوه العلبة.'], ['b', 'محتاج واحد أسود لزبون بكرة.'], ['s', 'هسيبهولك على جنب. ابعتلي اسم اللي هيستلم.'],
  ] },
  { offer: 35, talk: [
    ['b', 'S25 الترا الفضي موجود؟'], ['s', 'آخر قطعة، وفيه حد سأل عليها من ساعة.'], ['b', 'هاخدها بـ 66,000 كاش النهارده.'], ['s', '66,500 وهي ليك.'], ['b', 'ماشي، أنا في الطريق.'],
  ] },
  { offer: 36, talk: [
    ['b', 'الشحن للقاهرة بكام؟'], ['s', '90 جنيه للقطعة، وبيوصل تاني يوم.'], ['b', 'طب ابعتلي اتنين X9c أسود 512.'], ['s', 'تمام، هيطلعوا النهارده. هبعتلك رقم الشحنة.'],
  ] },
  { offer: 37, talk: [
    ['b', 'الايفون 15 ده وارد ولا ضمان محلي؟'], ['s', 'وارد، وضماني أنا سنة كاملة.'], ['b', 'وفيه وردي؟'], ['s', 'يوم التلات إن شاء الله. أحجزلك؟'],
  ] },
  { offer: 38, talk: [
    ['b', 'عندك صور للايفون 14؟'], ['s', 'هصورهم وأبعتلك دلوقتي.'], ['b', 'المهم الشاشة أصلية؟'], ['s', 'أصلية في الاتنين، وتقدر تفحص براحتك قبل الدفع.'],
  ] },
  { offer: 39, talk: [
    ['b', 'عندي ايفون 15 برو، تاخده بدل؟'], ['s', 'ينفع لو حالته كويسة. البطارية كام؟'], ['b', '90%، ومن غير خدوش.'], ['s', 'هحسبه بـ 47,000، وتدفع الفرق.'], ['b', 'خليني أفكر وأرد عليك بالليل.'],
  ] },
];

/** Which script each of the first demo merchants opened, and how long ago its last line was. */
export const CHAT_BUYERS: { merchant: number; scripts: [script: number, minutesAgo: number][] }[] = [
  { merchant: 0, scripts: [[0, 6], [3, 52], [5, 130], [6, 410], [7, 1500], [9, 2900]] },
  { merchant: 1, scripts: [[7, 14], [4, 75], [1, 205], [8, 690], [2, 1750]] },
  { merchant: 2, scripts: [[1, 19], [0, 88], [9, 330], [2, 1200], [6, 2600]] },
  { merchant: 3, scripts: [[3, 11], [6, 64], [1, 280], [4, 1380], [8, 3100]] },
  { merchant: 4, scripts: [[5, 23], [0, 101], [8, 460], [3, 1640], [7, 2750]] },
  { merchant: 5, scripts: [[2, 9], [1, 57], [3, 350], [9, 1290], [4, 2480]] },
  { merchant: 6, scripts: [[4, 17], [8, 120], [2, 900], [7, 2100]] },
];

export interface MarketNews {
  key: string;
  title: string;
  body: string;
  category: 'releases' | 'market' | 'rules' | 'tips';
  models: string[];
  cover: string;
  hoursAgo: number;
}

export const MARKET_NEWS: MarketNews[] = [
  { key: 'iphone-17-prices', title: 'ايفون 17 برو ماكس نزل 1,600 جنيه', category: 'market', models: ['iPhone 17 Pro Max', 'iPhone 17 Pro'], cover: '#a34a1d', hoursAgo: 3,
    body: 'السعر في صفحة الأسعار بقى 89,900 ج.م لنسخة 256 جيجا.\n\nلو عندك كمية بالسعر القديم راجع عروضك، ولو بتشتري قارن بين أكتر من تاجر قبل ما تحوّل أي فلوس.' },
  { key: 'check-imei', title: 'إزاي تتأكد إن الجهاز زيرو قبل ما تدفع', category: 'tips', models: [], cover: '#1f5c4d', hoursAgo: 20,
    body: '1. قارن رقم IMEI اللي على العلبة باللي جوه الجهاز (اطلب ‎*#06#).\n2. بص على البرشام من كل النواحي.\n3. افتح صحة البطارية وعدد مرات الشحن.\n4. اطلب فاتورة عليها رقم الجهاز.\n\nلو فيه حاجة مش مظبوطة، ماتستلمش وبلّغ الدعم.' },
  { key: 'optional-price', title: 'جديد: نزّل عرضك من غير سعر', category: 'rules', models: [], cover: '#3a3f7a', hoursAgo: 30,
    body: 'بقى تقدر تسيب خانة السعر فاضية، والعرض هيظهر «السعر بالاتفاق».\n\nمفيد لو بتبيع كمية والسعر بيفرق على حسب العدد. لو عندك سعر ثابت، اكتبه عشان التجار تقرر أسرع.' },
  { key: 'mid-range', title: 'الفئة المتوسطة عليها أكبر طلب الأسبوع ده', category: 'market', models: ['Galaxy A56', 'Redmi Note 14', 'Galaxy A36'], cover: '#274b7a', hoursAgo: 52,
    body: 'أغلب كلام التجار في البورصة الأسبوع ده كان على A56 وريدمي نوت 14.\n\nلو بتبيع منهم، اكتب اللون والمساحة والضمان في العرض، دي أول حاجات التجار بتسأل عليها.' },
  { key: 's25-models', title: 'سلسلة جالكسي S25 بقت في صفحة الأسعار', category: 'releases', models: ['Galaxy S25 Ultra', 'Galaxy S25'], cover: '#4c5560', hoursAgo: 75,
    body: 'ضفنا S25 و S25 الترا بكل الألوان والمساحات.\n\nافتح الموديل ودوس «تابع» عشان يوصلك إشعار أول ما السعر يتغير.' },
  { key: 'safe-payment', title: 'قواعد الدفع الآمن بين التجار', category: 'rules', models: [], cover: '#6d2f3c', hoursAgo: 120,
    body: 'ماتحوّلش عربون لتاجر أول مرة تتعامل معاه قبل ما تتأكد إنه موثّق.\n\nخلي الاتفاق مكتوب في الشات: الموديل واللون والمساحة والعدد والسعر. لو حصل خلاف، الدعم بيرجع للمحادثة.' },
];

/** Notifications for the first demo merchants. `offer` is an index in the offers above. */
export const MARKET_ALERTS: { merchants: number[]; type: 'market_post' | 'mention' | 'price_change' | 'news'; title: string; body: string; minutesAgo: number; offer?: number; phone?: string; news?: string }[] = [
  { merchants: [0, 1, 2, 3, 4, 5, 6], type: 'market_post', title: 'عرض بيع جديد: Apple iPhone 17 Pro Max', body: '89,200 ج.م · وسط البلد', minutesAgo: 9, offer: 0 },
  { merchants: [0, 1, 2, 3, 4, 5, 6], type: 'market_post', title: 'مطلوب شرا: Samsung Galaxy S25 Ultra', body: '66,000 ج.م · المهندسين', minutesAgo: 31, offer: 2 },
  { merchants: [2], type: 'mention', title: 'محمود عبد العال رد عليك في البورصة', body: 'ده أكتر لون بيتطلب عندي.', minutesAgo: 183 },
  { merchants: [0], type: 'mention', title: 'حسن الدسوقي رد عليك في البورصة', body: 'أنا، بس البطارية فوق 80%.', minutesAgo: 631 },
  { merchants: [0, 1, 3, 4], type: 'price_change', title: 'سعر Apple iPhone 17 Pro Max نزل 1,600 ج.م', body: 'بقى 89,900 ج.م بدل 91,500 ج.م', minutesAgo: 120, phone: 'Apple|iPhone 17 Pro Max' },
  { merchants: [0, 2, 5, 6], type: 'price_change', title: 'سعر Samsung Galaxy S25 Ultra نزل 1,500 ج.م', body: 'بقى 67,500 ج.م بدل 69,000 ج.م', minutesAgo: 121, phone: 'Samsung|Galaxy S25 Ultra' },
  { merchants: [0, 1, 2, 3, 4, 5, 6], type: 'news', title: 'خبر جديد: نزّل عرضك من غير سعر', body: 'افتح الأخبار تقراه', minutesAgo: 1800, news: 'optional-price' },
];
