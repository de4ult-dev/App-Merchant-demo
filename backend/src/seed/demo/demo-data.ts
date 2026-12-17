/**
 * The demo catalogue: what the rich seed fills the app with. Everything here is written
 * in the Egyptian market's own terms - Arabic colour names, street prices in EGP, shop
 * names and areas people recognise - so the screens look like the design and not like
 * placeholder data.
 */

export interface DemoAdmin {
  mobile: string;
  name: string;
  permissions: string[];
}

export const DEMO_ADMINS: DemoAdmin[] = [
  { mobile: '+201500000001', name: 'سلمى عبد الرحمن', permissions: ['merchant_reviews', 'support'] },
  { mobile: '+201500000002', name: 'حسام الشاذلي', permissions: ['prices'] },
];

export interface DemoDistributor {
  mobile: string;
  name: string;
  companyName: string;
}

export const DEMO_DISTRIBUTORS: DemoDistributor[] = [
  { mobile: '+201500000011', name: 'شركة النيل للتوزيع', companyName: 'النيل للتوزيع' },
  { mobile: '+201500000012', name: 'الأهرام للتجارة', companyName: 'الأهرام للتجارة' },
  { mobile: '+201500000013', name: 'دلتا موبايل', companyName: 'دلتا موبايل' },
  { mobile: '+201500000014', name: 'مصر فون للتوزيع', companyName: 'مصر فون للتوزيع' },
];

export interface DemoMerchant {
  mobile: string;
  name: string;
  contactName: string;
  /** Absent for a merchant who trades without a shop: the person is the account. */
  shopNameAr?: string;
  shopNameEn?: string;
  commercialRegistryNumber?: string;
  taxCardNumber?: string;
  governorate: string;
  area: string;
  address?: string;
  status: 'approved' | 'under_review' | 'rejected' | 'suspended';
  statusReason?: string;
  /** The shop changed its name, so the account sits back in review (patch 0018). */
  nameChanged?: boolean;
  /** A merchant who keeps price alerts off and reads the morning summary only. */
  quietPrices?: boolean;
  /** No shop: reviewed on a national ID photo instead of a commercial registry. */
  shopless?: boolean;
}

export const DEMO_MERCHANTS: DemoMerchant[] = [
  {
    mobile: '+201500000021',
    name: 'كريم حسن',
    contactName: 'كريم حسن',
    shopNameAr: 'موبايلات كريم',
    shopNameEn: 'Karim Mobiles',
    commercialRegistryNumber: 'CR-2019-44571',
    taxCardNumber: '512-884-993',
    governorate: 'القاهرة',
    area: 'مدينة نصر',
    address: 'شارع عباس العقاد، برج 14، الدور الثالث',
    status: 'approved',
  },
  {
    mobile: '+201500000022',
    name: 'منى إبراهيم',
    contactName: 'منى إبراهيم',
    shopNameAr: 'معرض منى للهواتف',
    shopNameEn: 'Mona Phones',
    commercialRegistryNumber: 'CR-2021-11882',
    taxCardNumber: '331-702-118',
    governorate: 'الجيزة',
    area: 'الدقي',
    address: 'شارع التحرير، 22',
    status: 'approved',
  },
  {
    mobile: '+201500000023',
    name: 'أحمد الجندي',
    contactName: 'أحمد الجندي',
    shopNameAr: 'الجندي موبايل',
    shopNameEn: 'El Gendy Mobile',
    commercialRegistryNumber: 'CR-2017-90884',
    taxCardNumber: '440-221-887',
    governorate: 'الإسكندرية',
    area: 'سموحة',
    address: 'شارع فوزي معاذ، 9',
    status: 'approved',
    quietPrices: true,
  },
  {
    mobile: '+201500000024',
    name: 'هالة منصور',
    contactName: 'هالة منصور',
    shopNameAr: 'هالة فون',
    commercialRegistryNumber: 'CR-2022-33419',
    taxCardNumber: '770-118-004',
    governorate: 'المنيا',
    area: 'وسط البلد',
    address: 'شارع الجمهورية، 31',
    status: 'approved',
  },
  {
    mobile: '+201500000025',
    name: 'مصطفى عادل',
    contactName: 'مصطفى عادل',
    shopNameAr: 'سمارت ستور',
    shopNameEn: 'Smart Store',
    commercialRegistryNumber: 'CR-2020-66712',
    taxCardNumber: '218-903-556',
    governorate: 'القاهرة',
    area: 'المعادي',
    address: 'شارع 9، 40',
    status: 'approved',
  },
  {
    mobile: '+201500000026',
    name: 'سيد الشريف',
    contactName: 'سيد الشريف',
    shopNameAr: 'الشريف للتليفونات',
    commercialRegistryNumber: 'CR-2016-10932',
    taxCardNumber: '655-401-223',
    governorate: 'طنطا',
    area: 'البحر',
    address: 'شارع الجيش، 12',
    status: 'approved',
  },
  {
    // A shop that sells from home: no registry number yet, everything else filled in.
    mobile: '+201500000027',
    name: 'نادية فؤاد',
    contactName: 'نادية فؤاد',
    shopNameAr: 'نادية موبايل',
    governorate: 'القاهرة',
    area: 'شبرا الخيمة',
    status: 'approved',
  },
  {
    mobile: '+201500000028',
    name: 'يوسف سامي',
    contactName: 'يوسف سامي',
    shopNameAr: 'يوسف موبايل',
    commercialRegistryNumber: 'CR-2024-88110',
    governorate: 'الإسكندرية',
    area: 'العجمي',
    address: 'شارع البيطاش، 5',
    status: 'under_review',
  },
  {
    mobile: '+201500000029',
    name: 'وليد راشد',
    contactName: 'وليد راشد',
    shopNameAr: 'وليد للهواتف',
    governorate: 'الفيوم',
    area: 'الحادقة',
    status: 'rejected',
    statusReason: 'صورة السجل التجاري مش واضحة، ارفع صورة تانية',
  },
  {
    mobile: '+201500000030',
    name: 'هدى فتحي',
    contactName: 'هدى فتحي',
    shopNameAr: 'هدى للهواتف',
    commercialRegistryNumber: 'CR-2018-77120',
    governorate: 'القاهرة',
    area: 'حلوان',
    address: 'شارع رمسيس، 8',
    status: 'suspended',
    statusReason: 'شكاوى متكررة من العملاء على وصف مخالف للمنتج',
  },
  {
    // Trades without a shop: no shop name, no registry, reviewed on a national ID photo.
    mobile: '+201500000032',
    name: 'سلمى مبارك',
    contactName: 'سلمى مبارك',
    governorate: 'القاهرة',
    area: 'المعادي',
    status: 'approved',
    shopless: true,
  },
  {
    // The same, still waiting for a reviewer: the queue shows the ID photo, not a registry.
    mobile: '+201500000033',
    name: 'عمرو شعبان',
    contactName: 'عمرو شعبان',
    governorate: 'الجيزة',
    area: 'فيصل',
    status: 'under_review',
    shopless: true,
  },
  {
    // Changed the shop name after approval, so the account went back to review.
    mobile: '+201500000031',
    name: 'رمضان عبده',
    contactName: 'رمضان عبده',
    shopNameAr: 'رمضان موبايل سنتر',
    commercialRegistryNumber: 'CR-2015-55443',
    taxCardNumber: '902-773-118',
    governorate: 'أسيوط',
    area: 'الوليدية',
    address: 'شارع الجمهورية، 60',
    status: 'under_review',
    nameChanged: true,
    statusReason: 'عدّلت بيانات المحل، فالحساب رجع للمراجعة تاني',
  },
];

export const DEMO_BUYERS = [
  { mobile: '+201500000041', name: 'نور إبراهيم' },
  { mobile: '+201500000042', name: 'أمير صبري' },
  { mobile: '+201500000043', name: 'دينا مصطفى' },
  { mobile: '+201500000044', name: 'شريف حمدي' },
  { mobile: '+201500000045', name: 'ياسمين صلاح' },
];

export interface DemoModel {
  modelName: string;
  aliases: string[];
  releaseYear: number;
  colours: string[];
  storages: number[];
  ramGb: number;
  screen: string;
  chipset: string;
  batteryMah: number;
  mainCamera: string;
  os: string;
  network: string;
  /** The street price of the smallest storage, in EGP. */
  base: number;
}

export interface DemoBrand {
  brand: string;
  models: DemoModel[];
}

const A = 'أسود';
const W = 'أبيض';
const BLUE = 'أزرق';
const GREEN = 'أخضر';
const PURPLE = 'بنفسجي';
const GOLD = 'ذهبي';
const GREY = 'رمادي';
const LIGHT_BLUE = 'أزرق فاتح';
const PINK = 'وردي';
const TITANIUM = 'تيتانيوم';

export const DEMO_CATALOG: DemoBrand[] = [
  {
    brand: 'Apple',
    models: [
      {
        modelName: 'iPhone 15',
        aliases: ['ايفون 15', 'iphone15'],
        releaseYear: 2023,
        colours: [A, BLUE, GREEN, PINK, W],
        storages: [128, 256, 512],
        ramGb: 6,
        screen: '6.1 بوصة OLED',
        chipset: 'Apple A16 Bionic',
        batteryMah: 3349,
        mainCamera: '48 + 12 ميجا',
        os: 'iOS 17',
        network: '5G',
        base: 42000,
      },
      {
        modelName: 'iPhone 15 Pro',
        aliases: ['ايفون 15 برو'],
        releaseYear: 2023,
        colours: [TITANIUM, A, BLUE, W],
        storages: [256, 512, 1024],
        ramGb: 8,
        screen: '6.1 بوصة LTPO OLED 120Hz',
        chipset: 'Apple A17 Pro',
        batteryMah: 3274,
        mainCamera: '48 + 12 + 12 ميجا',
        os: 'iOS 17',
        network: '5G',
        base: 58000,
      },
      {
        modelName: 'iPhone 16',
        aliases: ['ايفون 16'],
        releaseYear: 2024,
        colours: [A, W, PINK, LIGHT_BLUE, GREEN],
        storages: [128, 256, 512],
        ramGb: 8,
        screen: '6.1 بوصة OLED',
        chipset: 'Apple A18',
        batteryMah: 3561,
        mainCamera: '48 + 12 ميجا',
        os: 'iOS 18',
        network: '5G',
        base: 50000,
      },
      {
        modelName: 'iPhone 13',
        aliases: ['ايفون 13'],
        releaseYear: 2021,
        colours: [A, W, BLUE, PINK, GREEN],
        storages: [128, 256],
        ramGb: 4,
        screen: '6.1 بوصة OLED',
        chipset: 'Apple A15 Bionic',
        batteryMah: 3240,
        mainCamera: '12 + 12 ميجا',
        os: 'iOS 15',
        network: '5G',
        base: 30000,
      },
    ],
  },
  {
    brand: 'Samsung',
    models: [
      {
        modelName: 'Galaxy A55',
        aliases: ['جالكسي A55', 'a55'],
        releaseYear: 2024,
        colours: [A, BLUE, PURPLE, W],
        storages: [128, 256],
        ramGb: 8,
        screen: '6.6 بوصة Super AMOLED 120Hz',
        chipset: 'Exynos 1480',
        batteryMah: 5000,
        mainCamera: '50 + 12 + 5 ميجا',
        os: 'Android 14',
        network: '5G',
        base: 12500,
      },
      {
        modelName: 'Galaxy A15',
        aliases: ['جالكسي A15'],
        releaseYear: 2023,
        colours: [A, BLUE, GOLD],
        storages: [128, 256],
        ramGb: 6,
        screen: '6.5 بوصة Super AMOLED 90Hz',
        chipset: 'Helio G99',
        batteryMah: 5000,
        mainCamera: '50 + 5 + 2 ميجا',
        os: 'Android 14',
        network: '4G',
        base: 7500,
      },
      {
        modelName: 'Galaxy A05',
        aliases: ['جالكسي A05'],
        releaseYear: 2023,
        colours: [A, GREEN, GOLD],
        storages: [64, 128],
        ramGb: 4,
        screen: '6.7 بوصة PLS LCD',
        chipset: 'Helio G85',
        batteryMah: 5000,
        mainCamera: '50 + 2 ميجا',
        os: 'Android 13',
        network: '4G',
        base: 4500,
      },
      {
        modelName: 'Galaxy S24',
        aliases: ['جالكسي S24'],
        releaseYear: 2024,
        colours: [A, GREY, PURPLE, GOLD],
        storages: [256, 512],
        ramGb: 8,
        screen: '6.2 بوصة Dynamic AMOLED 120Hz',
        chipset: 'Exynos 2400',
        batteryMah: 4000,
        mainCamera: '50 + 10 + 12 ميجا',
        os: 'Android 14',
        network: '5G',
        base: 38000,
      },
      {
        modelName: 'Galaxy S24 Ultra',
        aliases: ['جالكسي S24 الترا'],
        releaseYear: 2024,
        colours: [TITANIUM, A, PURPLE],
        storages: [256, 512, 1024],
        ramGb: 12,
        screen: '6.8 بوصة Dynamic AMOLED 120Hz',
        chipset: 'Snapdragon 8 Gen 3',
        batteryMah: 5000,
        mainCamera: '200 + 50 + 12 + 10 ميجا',
        os: 'Android 14',
        network: '5G',
        base: 52000,
      },
    ],
  },
  {
    brand: 'Xiaomi',
    models: [
      {
        modelName: 'Redmi Note 13',
        aliases: ['ريدمي نوت 13'],
        releaseYear: 2024,
        colours: [A, BLUE, LIGHT_BLUE],
        storages: [128, 256],
        ramGb: 8,
        screen: '6.67 بوصة AMOLED 120Hz',
        chipset: 'Snapdragon 685',
        batteryMah: 5000,
        mainCamera: '108 + 8 + 2 ميجا',
        os: 'Android 13',
        network: '4G',
        base: 8200,
      },
      {
        modelName: 'Redmi Note 13 Pro',
        aliases: ['ريدمي نوت 13 برو'],
        releaseYear: 2024,
        colours: [A, PURPLE, W],
        storages: [256, 512],
        ramGb: 8,
        screen: '6.67 بوصة AMOLED 120Hz',
        chipset: 'Snapdragon 7s Gen 2',
        batteryMah: 5100,
        mainCamera: '200 + 8 + 2 ميجا',
        os: 'Android 13',
        network: '4G',
        base: 13500,
      },
      {
        modelName: 'Redmi 13C',
        aliases: ['ريدمي 13 سي'],
        releaseYear: 2023,
        colours: [A, BLUE, GREEN],
        storages: [128, 256],
        ramGb: 6,
        screen: '6.74 بوصة IPS LCD 90Hz',
        chipset: 'Helio G85',
        batteryMah: 5000,
        mainCamera: '50 + 2 ميجا',
        os: 'Android 13',
        network: '4G',
        base: 5600,
      },
      {
        modelName: 'Poco X6',
        aliases: ['بوكو X6'],
        releaseYear: 2024,
        colours: [A, BLUE, W],
        storages: [256, 512],
        ramGb: 8,
        screen: '6.67 بوصة AMOLED 120Hz',
        chipset: 'Snapdragon 7s Gen 2',
        batteryMah: 5100,
        mainCamera: '64 + 8 + 2 ميجا',
        os: 'Android 14',
        network: '5G',
        base: 14000,
      },
    ],
  },
  {
    brand: 'Oppo',
    models: [
      {
        modelName: 'A78',
        aliases: ['اوبو A78'],
        releaseYear: 2023,
        colours: [A, BLUE, GOLD],
        storages: [128, 256],
        ramGb: 8,
        screen: '6.43 بوصة AMOLED 90Hz',
        chipset: 'Snapdragon 680',
        batteryMah: 5000,
        mainCamera: '50 + 2 ميجا',
        os: 'Android 13',
        network: '4G',
        base: 9000,
      },
      {
        modelName: 'Reno 11F',
        aliases: ['اوبو رينو 11 اف'],
        releaseYear: 2024,
        colours: [A, GREEN, PURPLE],
        storages: [256, 512],
        ramGb: 8,
        screen: '6.7 بوصة AMOLED 120Hz',
        chipset: 'Dimensity 7050',
        batteryMah: 5000,
        mainCamera: '64 + 8 + 2 ميجا',
        os: 'Android 14',
        network: '5G',
        base: 20000,
      },
    ],
  },
  {
    brand: 'Realme',
    models: [
      {
        modelName: 'C67',
        aliases: ['ريلمي C67'],
        releaseYear: 2024,
        colours: [A, GREEN, PURPLE],
        storages: [128, 256],
        ramGb: 8,
        screen: '6.72 بوصة IPS LCD 90Hz',
        chipset: 'Snapdragon 685',
        batteryMah: 5000,
        mainCamera: '108 + 2 ميجا',
        os: 'Android 14',
        network: '4G',
        base: 7800,
      },
      {
        modelName: 'Note 50',
        aliases: ['ريلمي نوت 50'],
        releaseYear: 2024,
        colours: [A, BLUE],
        storages: [128, 256],
        ramGb: 6,
        screen: '6.74 بوصة IPS LCD 90Hz',
        chipset: 'Unisoc T612',
        batteryMah: 5000,
        mainCamera: '13 + 0.08 ميجا',
        os: 'Android 13',
        network: '4G',
        base: 12500,
      },
    ],
  },
  {
    brand: 'Infinix',
    models: [
      {
        modelName: 'Hot 40i',
        aliases: ['انفينيكس هوت 40'],
        releaseYear: 2023,
        colours: [A, BLUE, GOLD, GREEN],
        storages: [128, 256],
        ramGb: 8,
        screen: '6.56 بوصة IPS LCD 90Hz',
        chipset: 'Unisoc T606',
        batteryMah: 5000,
        mainCamera: '50 + 0.08 ميجا',
        os: 'Android 13',
        network: '4G',
        base: 5800,
      },
      {
        modelName: 'Note 40',
        aliases: ['انفينيكس نوت 40'],
        releaseYear: 2024,
        colours: [A, GOLD, BLUE],
        storages: [256, 512],
        ramGb: 8,
        screen: '6.78 بوصة AMOLED 120Hz',
        chipset: 'Helio G99',
        batteryMah: 5000,
        mainCamera: '108 + 2 + 2 ميجا',
        os: 'Android 14',
        network: '4G',
        base: 11000,
      },
    ],
  },
  {
    brand: 'Vivo',
    models: [
      {
        modelName: 'Y28',
        aliases: ['فيفو Y28'],
        releaseYear: 2024,
        colours: [A, BLUE, GOLD],
        storages: [128, 256],
        ramGb: 6,
        screen: '6.68 بوصة IPS LCD 90Hz',
        chipset: 'Helio G85',
        batteryMah: 6000,
        mainCamera: '50 + 2 ميجا',
        os: 'Android 14',
        network: '4G',
        base: 7200,
      },
      {
        modelName: 'Y18',
        aliases: ['فيفو Y18'],
        releaseYear: 2024,
        colours: [A, GREEN],
        storages: [128, 256],
        ramGb: 6,
        screen: '6.56 بوصة IPS LCD 90Hz',
        chipset: 'Helio G85',
        batteryMah: 5000,
        mainCamera: '50 + 0.08 ميجا',
        os: 'Android 14',
        network: '4G',
        base: 5300,
      },
    ],
  },
  {
    brand: 'Honor',
    models: [
      {
        modelName: 'X8b',
        aliases: ['هونر X8b'],
        releaseYear: 2024,
        colours: [A, GREEN, PURPLE],
        storages: [256, 512],
        ramGb: 8,
        screen: '6.7 بوصة AMOLED',
        chipset: 'Snapdragon 680',
        batteryMah: 4500,
        mainCamera: '108 + 5 + 2 ميجا',
        os: 'Android 13',
        network: '4G',
        base: 10500,
      },
      {
        modelName: 'X7b',
        aliases: ['هونر X7b'],
        releaseYear: 2024,
        colours: [A, BLUE, GOLD],
        storages: [128, 256],
        ramGb: 6,
        screen: '6.8 بوصة IPS LCD 90Hz',
        chipset: 'Snapdragon 680',
        batteryMah: 5330,
        mainCamera: '108 + 2 ميجا',
        os: 'Android 13',
        network: '4G',
        base: 6500,
      },
    ],
  },
  {
    brand: 'Tecno',
    models: [
      {
        modelName: 'Spark 20',
        aliases: ['تكنو سبارك 20'],
        releaseYear: 2023,
        colours: [A, BLUE, GOLD, W],
        storages: [128, 256],
        ramGb: 8,
        screen: '6.6 بوصة IPS LCD 90Hz',
        chipset: 'Helio G85',
        batteryMah: 5000,
        mainCamera: '50 + 0.08 ميجا',
        os: 'Android 13',
        network: '4G',
        base: 5900,
      },
      {
        modelName: 'Camon 20',
        aliases: ['تكنو كامون 20'],
        releaseYear: 2023,
        colours: [A, GREY, BLUE],
        storages: [256, 512],
        ramGb: 8,
        screen: '6.67 بوصة AMOLED',
        chipset: 'Helio G85',
        batteryMah: 5000,
        mainCamera: '64 + 2 + 2 ميجا',
        os: 'Android 13',
        network: '4G',
        base: 9800,
      },
    ],
  },
];

export interface DemoAnnouncement {
  key: string;
  title: string;
  body: string;
  category: 'releases' | 'market' | 'rules' | 'tips';
  audience: 'all' | 'merchants' | 'users';
  models: string[];
  cover: [number, number, number];
  daysAgo: number;
}

export const DEMO_ANNOUNCEMENTS: DemoAnnouncement[] = [
  {
    key: 'iphone-16-arrived',
    title: 'ايفون 16 وصل السوق المصري',
    body: 'الايفون 16 بقى متاح عند الموزعين المعتمدين. لو بتتابعه، الأسعار هتظهرلك في صفحة الأسعار أول ما تتحدث.',
    category: 'releases',
    audience: 'all',
    models: ['iPhone 16', 'iPhone 15'],
    cover: [38, 61, 110],
    daysAgo: 2,
  },
  {
    key: 's24-ultra-drop',
    title: 'جالكسي S24 الترا نزل 2000 جنيه',
    body: 'الموزعين نزّلوا سعر S24 الترا 256 جيجا. راجع صفحة اللي بتتابعه قبل ما تعرض سعرك.',
    category: 'market',
    audience: 'merchants',
    models: ['Galaxy S24 Ultra'],
    cover: [18, 92, 78],
    daysAgo: 1,
  },
  {
    key: 'rules-update',
    title: 'تحديث قواعد السوق: ممنوع أرقام الموبايل في الإعلان',
    body: 'من النهاردة أي إعلان فيه رقم موبايل أو لينك بره التطبيق هيتشال، والتكرار بيوصل لوقف الحساب 3 أيام. اقرا القواعد من الإعدادات.',
    category: 'rules',
    audience: 'all',
    models: [],
    cover: [122, 46, 46],
    daysAgo: 4,
  },
  {
    key: 'photo-tips',
    title: '5 نصايح تصور بيهم الموبايل تبيع أسرع',
    body: 'صوّر على خلفية سادة، نور طبيعي من الشباك، وورّي العلبة والضمان. الإعلان اللي فيه صور واضحة بياخد مشاهدات أكتر.',
    category: 'tips',
    audience: 'merchants',
    models: [],
    cover: [140, 110, 40],
    daysAgo: 6,
  },
  {
    key: 'redmi-launch',
    title: 'ريدمي نوت 13 برو بقى في قايمة الموديلات',
    body: 'ضفنا ريدمي نوت 13 برو بكل الألوان والسعات. تقدر تسعّره من لوحة الموزع أو تتابعه من صفحة الأسعار.',
    category: 'releases',
    audience: 'all',
    models: ['Redmi Note 13 Pro', 'Redmi Note 13'],
    cover: [60, 40, 120],
    daysAgo: 8,
  },
  {
    key: 'ramadan-offers',
    title: 'استعد لموسم رمضان: نزّل عروضك بدري',
    body: 'المشاهدات بتزيد آخر أسبوع قبل الشهر. الإعلان اللي بينزل بدري بياخد مشاهدات أكتر، وده اللي بيحدد ترتيبه في السوق.',
    category: 'market',
    audience: 'merchants',
    models: [],
    cover: [30, 80, 60],
    daysAgo: 11,
  },
];
