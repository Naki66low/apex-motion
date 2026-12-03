import './style.css';
import { PartViewer3D } from './viewer3d.js';

// ============================================================================
// 1. STATE, STORAGE & BACKEND SYNC
// ============================================================================
const STORAGE_KEYS = {
  lang: "apex_v12_lang",
  curr: "apex_v12_curr",
  theme: "apex_v12_theme",
  cart: "apex_v12_cart",
  garage: "apex_v12_garage",
  compare: "apex_v12_compare",
  buildName: "apex_v12_build_name",
  promo: "apex_v12_promo",
  orders: "apex_v12_orders"
};

const Store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw !== null ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }
};

let currentLang = Store.get(STORAGE_KEYS.lang, "en");
let currentCurrency = Store.get(STORAGE_KEYS.curr, "USD");
let currentTheme = Store.get(STORAGE_KEYS.theme, "lime");
let currentCategory = "all";
let currentPlatform = "all";
let searchQuery = "";
let sortOrder = "default";
let cart = Store.get(STORAGE_KEYS.cart, []);
let garage = Store.get(STORAGE_KEYS.garage, []);
let compareIds = Store.get(STORAGE_KEYS.compare, []);
let ordersHistory = Store.get(STORAGE_KEYS.orders, []);
let buildProjectName = Store.get(STORAGE_KEYS.buildName, "");
let activePromoCode = Store.get(STORAGE_KEYS.promo, "");
let activeModalProductId = null;
let viewer3D = null;
let heroViewer3D = null;
let heroStagePartId = 4;
let serverOnline = false;

const themeAccents = {
  lime: "#d6ff3f",
  red: "#ff3b30",
  bronze: "#e09f5a",
  blue: "#38bdf8"
};

const currencies = {
  USD: { rate: 1, symbol: "$", position: "before", decimals: 2 },
  KZT: { rate: 495, symbol: " ₸", position: "after", decimals: 0 },
  RUB: { rate: 98, symbol: " ₽", position: "after", decimals: 0 },
  EUR: { rate: 0.92, symbol: "€", position: "before", decimals: 2 }
};

function formatPrice(usdAmount, currCode = currentCurrency) {
  const c = currencies[currCode] || currencies.USD;
  const converted = usdAmount * c.rate;
  const formatted = converted.toLocaleString("en-US", {
    minimumFractionDigits: c.decimals,
    maximumFractionDigits: c.decimals
  });
  return c.position === "before" ? `${c.symbol}${formatted}` : `${formatted}${c.symbol}`;
}

// ============================================================================
// 2. REAL PART PHOTOGRAPHY + 3D GLB & CAD MAPPING
// ============================================================================
function fallbackPhoto(label) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 460">
    <rect width="640" height="460" fill="#171917"/>
    <rect x="20" y="20" width="600" height="420" fill="none" stroke="#d6ff3f" stroke-opacity="0.35" stroke-width="2"/>
    <text x="320" y="225" text-anchor="middle" fill="#d6ff3f" font-family="monospace" font-size="16" letter-spacing="3">APEX//MOTION</text>
    <text x="320" y="255" text-anchor="middle" fill="#aeb3ad" font-family="monospace" font-size="13" letter-spacing="2">${label}</text>
  </svg>`;
  return "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
}

const partImages = {
  // PERFORMANCE
  exhaust: "https://commons.wikimedia.org/wiki/Special:FilePath/Akrapovic_Slip-On_exhaust_system_for_the_BMW_E92_M3.jpg?width=800",
  coilover: "https://commons.wikimedia.org/wiki/Special:FilePath/Coilovers.jpg?width=800",
  turbo: "https://commons.wikimedia.org/wiki/Special:FilePath/Turbocharger.jpg?width=800",
  bbk: "https://commons.wikimedia.org/wiki/Special:FilePath/Ferrari_458_Italia_Brembo_Ceramic_Brake_Caliper_(14937767662).jpg?width=800",
  intake: "https://commons.wikimedia.org/wiki/Special:FilePath/Cool-Air-intake.jpg?width=800",
  intercooler: "https://commons.wikimedia.org/wiki/Special:FilePath/Sti-fmic.jpg?width=800",

  // WHEELS & HARDWARE
  wheel_gunmetal: fallbackPhoto("R-FLOW 10-SPOKE FORGED MONOBLOCK"),
  wheel_bronze: "https://commons.wikimedia.org/wiki/Special:FilePath/Volk_Racing_CE28N_wheel.jpg?width=800",
  wheel_3pc: fallbackPhoto("RS-3 FORGED 3-PIECE STEP-LIP"),
  tire: "https://commons.wikimedia.org/wiki/Special:FilePath/F1_Slick_Tires.jpg?width=800",
  lugnuts: "https://commons.wikimedia.org/wiki/Special:FilePath/Wheel_Nuts_All_Details.png?width=800",
  spacers: "https://commons.wikimedia.org/wiki/Special:FilePath/Wheel_hub_assembly_front_wheel_drive_car.jpg?width=800",

  // EXTERIOR AERO & LIGHTING
  splitter: "https://commons.wikimedia.org/wiki/Special:FilePath/TechArt_GT_Street_(front_spoiler).jpg?width=800",
  wing: "https://commons.wikimedia.org/wiki/Special:FilePath/BMW_M8_GTE_race_car_rear_spoiler_carbon.jpg?width=800",
  headlight: "https://commons.wikimedia.org/wiki/Special:FilePath/Porsche_911_(991)_Turbo_S_LED_headlight.jpg?width=800",
  diffuser: "https://commons.wikimedia.org/wiki/Special:FilePath/Diffuser_on_BMW_M4.jpg?width=800",
  mirrors: "https://commons.wikimedia.org/wiki/Special:FilePath/BMW_M4_(G82)_IMG_4569.jpg?width=800",
  hood: "https://commons.wikimedia.org/wiki/Special:FilePath/2016_Ford_Mustang_GT_Coupe_(30540308723).jpg?width=800",

  // INTERIOR & TELEMETRY
  steering: "https://commons.wikimedia.org/wiki/Special:FilePath/Caterham_Roadsport_building_-_011_-_Momo_removable_steering_wheel_-_Flickr_-_exfordy.jpg?width=800",
  seat: "https://commons.wikimedia.org/wiki/Special:FilePath/RECARO_seat_in_Gemballa_GTR_600_Evo.jpg?width=800",
  gauge: "https://commons.wikimedia.org/wiki/Special:FilePath/Tachometer_display_on_2012_Honda_Civic.jpg?width=800",
  shifter: "https://commons.wikimedia.org/wiki/Special:FilePath/Manual_gear_stick.jpg?width=800",
  harness: "https://commons.wikimedia.org/wiki/Special:FilePath/Bucket_seat_with_Schroth_six-point_harness_in_a_2010_Porsche_997_GT3_RS_3.8.jpg?width=800",
  trim: "https://commons.wikimedia.org/wiki/Special:FilePath/2015_Audi_A4_B9_2.0_TFSI_quattro_185_kW_S_line_Cockpit_Interieur_Innenraum.jpg?width=800"
};

function createProductFromTemplate(tpl) {
  const platMap = {
    all: { platforms: ["jdm", "euro", "track"], fitLabel: "JDM / EURO / TRACK" },
    jdm: { platforms: ["jdm"], fitLabel: "JDM SPEC" },
    euro: { platforms: ["euro"], fitLabel: "EURO SPEC" },
    track: { platforms: ["track"], fitLabel: "TRACK UNIVERSAL" }
  };
  const pInfo = platMap[tpl.platform] || platMap.all;
  const hp = Number(tpl.hpGain) || 0;
  const wt = Number(tpl.weightDelta) || 0;
  const catUpper = (tpl.cat || "performance").toUpperCase();
  const ruCatMap = {
    performance: "ПЕРФОРМАНС",
    wheels: "ДИСКИ",
    exterior: "ЭКСТЕРЬЕР",
    interior: "ИНТЕРЬЕР"
  };
  const resolvedImg = (tpl.customImgUrl && tpl.customImgUrl.trim())
    ? tpl.customImgUrl.trim()
    : (partImages[tpl.renderKey] || partImages.turbo);

  return {
    id: tpl.id || Date.now(),
    isCustom: Boolean(tpl.isCustom),
    cat: tpl.cat || "performance",
    platforms: pInfo.platforms,
    fitLabel: pInfo.fitLabel,
    priceUSD: Number(tpl.priceUSD) || 100,
    hpGain: hp,
    weightDelta: wt,
    tagKey: tpl.isCustom ? "tagCustom" : null,
    renderKey: tpl.renderKey || "turbo",
    img: resolvedImg,
    modelUrl: (tpl.modelUrl && tpl.modelUrl.trim()) ? tpl.modelUrl.trim() : null,
    en: {
      type: `${catUpper} / CUSTOM SPEC`,
      name: tpl.name,
      desc: tpl.desc,
      specs: [
        tpl.specLine || "Material: Motorsport Billet / Composite",
        `Power Delta: ${hp >= 0 ? "+" + hp : hp} WHP`,
        `Mass Delta: ${wt > 0 ? "+" + wt : wt} kg`
      ]
    },
    ru: {
      type: `${ruCatMap[tpl.cat] || "ТЮНИНГ"} / КАСТОМ`,
      name: tpl.name,
      desc: tpl.desc,
      specs: [
        tpl.specLine || "Материал: Спортивный композит / Алюминий",
        `Прирост мощности: ${hp >= 0 ? "+" + hp : hp} л.с.`,
        `Изменение веса: ${wt > 0 ? "+" + wt : wt} кг`
      ]
    }
  };
}

const defaultProductsData = [
  {
    id: 1, cat: "performance", platforms: ["jdm", "euro"], fitLabel: "JDM / EURO", renderKey: "exhaust",
    priceUSD: 749, hpGain: 15, weightDelta: -6.2, tagKey: "tagBest", img: partImages.exhaust, modelUrl: "/models/exhaust.glb",
    en: {
      type: "PERFORMANCE / EXHAUST", name: "Titanium Valved Cat-Back Exhaust",
      desc: "Mandrel-bent 3-inch T304 stainless and titanium system with remote exhaust valves and burnt blue tips.",
      specs: ['Piping: 76mm (3.0") Mandrel-Bent', "Valves: Vacuum-Actuated Dual Mode", "Gain: +15 WHP / -6.2 kg Weight"]
    },
    ru: {
      type: "ПЕРФОРМАНС / ВЫХЛОП", name: "Титановая выхлопная система Cat-Back",
      desc: "Трасса 76 мм с управляемыми заслонками и титановыми насадками для глубокого тембра без резонанса.",
      specs: ['Диаметр трубы: 76 мм (3.0")', "Заслонки: Вакуумные с пультом", "Прирост: +15 л.с. / -6.2 кг веса"]
    }
  },
  {
    id: 2, cat: "performance", platforms: ["jdm", "euro", "track"], fitLabel: "JDM / EURO / TRACK", renderKey: "coilover",
    priceUSD: 1090, hpGain: 0, weightDelta: -4.8, tagKey: "tagTrack", img: partImages.coilover, modelUrl: "/models/coilover.glb",
    en: {
      type: "PERFORMANCE / SUSPENSION", name: "Monotube 32-Way Street Coilovers",
      desc: "Height-adjustable monotube coilover dampers with pillowball camber plates and linear race springs.",
      specs: ["Damping: 32-Click Rebound & Compression", "Spring Rates: 10k Front / 8k Rear", "Drop Range: -20mm to -75mm"]
    },
    ru: {
      type: "ПЕРФОРМАНС / ПОДВЕСКА", name: "Однотрубные койловеры Street 32-Way",
      desc: "Винтовая подвеска с 32 уровнями регулировки жёсткости, опорами на ШС и регулировкой развала.",
      specs: ["Регулировка: 32 клика жёсткости", "Пружины: 10 кг перед / 8 кг зад", "Занижение: от -20 мм до -75 мм"]
    }
  },
  {
    id: 3, cat: "performance", platforms: ["jdm", "track"], fitLabel: "JDM / TRACK", renderKey: "turbo",
    priceUSD: 1450, hpGain: 140, weightDelta: 1.5, tagKey: "tagNew", img: partImages.turbo, modelUrl: "/models/turbo.glb",
    en: {
      type: "PERFORMANCE / FORCED INDUCTION", name: "GTX3076R Dual Ball-Bearing Turbocharger",
      desc: "Billet compressor wheel turbocharger engineered for rapid spool and up to 640 HP capability.",
      specs: ["Compressor: Forged Billet Aluminum", "Bearings: Ceramic Dual Ball-Bearing", "Power Rating: 400 – 640 HP"]
    },
    ru: {
      type: "ПЕРФОРМАНС / НАДДУВ", name: "Турбокомпрессор GTX3076R Ball-Bearing",
      desc: "Турбина с фрезерованным колесом компрессора и керамическими подшипниками для быстрого спула до 640 л.с.",
      specs: ["Крыльчатка: Кованый алюминий Billet", "Подшипники: Двойной керамический", "Потенциал: 400 – 640 л.с."]
    }
  },
  {
    id: 4, cat: "performance", platforms: ["jdm", "euro", "track"], fitLabel: "JDM / EURO / TRACK", renderKey: "bbk",
    priceUSD: 1680, hpGain: 0, weightDelta: -3.4, tagKey: "tagLim", img: partImages.bbk, modelUrl: "/models/bbk.glb",
    en: {
      type: "PERFORMANCE / BRAKING", name: "6-Piston Forged Big Brake Kit (380mm)",
      desc: "Monoblock 6-piston calipers paired with two-piece floating slotted rotors and braided stainless lines.",
      specs: ["Rotors: 380x34mm Two-Piece Floating", "Calipers: Forged 6-Piston Monoblock", "Includes: Street/Track Ceramic Pads"]
    },
    ru: {
      type: "ПЕРФОРМАНС / ТОРМОЗА", name: "6-поршневая тормозная система (380 мм)",
      desc: "Моноблочные 6-поршневые суппорты с составными перфорированными дисками и армированными шлангами.",
      specs: ["Диски: 380x34 мм составные плавающие", "Суппорты: Кованые 6-поршневые", "В комплекте: Керамические колодки"]
    }
  },
  {
    id: 5, cat: "performance", platforms: ["euro", "jdm"], fitLabel: "EURO / JDM", renderKey: "intake",
    priceUSD: 340, hpGain: 11, weightDelta: -1.8, tagKey: null, img: partImages.intake, modelUrl: "/models/intake.glb",
    en: {
      type: "PERFORMANCE / INTAKE", name: "Carbon Fiber Cold Air Intake Box",
      desc: "Sealed dry-carbon airbox with high-flow conical cotton filter to isolate engine bay heat soak.",
      specs: ["Enclosure: Autoclave Dry Carbon", "Filter: Washable 4-Layer High-Flow", "Gain: +11 WHP & Induction Roar"]
    },
    ru: {
      type: "ПЕРФОРМАНС / ВПУСК", name: "Карбоновый холодный впуск Cold Air",
      desc: "Закрытый короб из сухого карбона с фильтром нулевого сопротивления для защиты от горячего воздуха.",
      specs: ["Корпус: Сухой автоклавный карбон", "Фильтр: Многоразовый 4-слойный", "Прирост: +11 л.с. и звук впуска"]
    }
  },
  {
    id: 6, cat: "performance", platforms: ["jdm", "euro", "track"], fitLabel: "UNIVERSAL FMIC", renderKey: "intercooler",
    priceUSD: 590, hpGain: 18, weightDelta: 2.1, tagKey: null, img: partImages.intercooler, modelUrl: "/models/intercooler.glb",
    en: {
      type: "PERFORMANCE / COOLING", name: "Bar-and-Plate Front Mount Intercooler",
      desc: "High-density cast-endtank intercooler core rated for 750 HP with minimal pressure drop.",
      specs: ["Core Size: 600 x 300 x 100mm", "End Tanks: Cast Aluminum Smooth-Flow", "Temp Drop: Up to -38°C IAT"]
    },
    ru: {
      type: "ПЕРФОРМАНС / ОХЛАЖДЕНИЕ", name: "Фронтальный интеркулер Bar-and-Plate",
      desc: "Производительный интеркулер с литыми бачками до 750 л.с. с минимальной потерей давления наддува.",
      specs: ["Ядро: 600 x 300 x 100 мм", "Бачки: Литой алюминий Smooth-Flow", "Снижение Т°: До -38°C на впуске"]
    }
  },
  {
    id: 7, cat: "wheels", platforms: ["jdm", "euro", "track"], fitLabel: "5X114.3 / 5X112", renderKey: "wheel_gunmetal",
    priceUSD: 420, hpGain: 0, weightDelta: -2.4, tagKey: "tagBest", img: partImages.wheel_gunmetal, modelUrl: "/models/wheel_gunmetal.glb",
    en: {
      type: "WHEELS / FORGED", name: "R-Flow 10-Spoke Forged Monoblock",
      desc: "Aerospace 6061-T6 forged wheel machined for ultra-low rotational inertia and big brake clearance.",
      specs: ["Size: 18x9.5 ET35 / 19x10.5 ET22", "Weight: 8.3 kg per wheel", "Finish: Satin Gunmetal Grey"]
    },
    ru: {
      type: "ДИСКИ / КОВКА", name: "Кованый моноблок R-Flow 10-Spoke",
      desc: "Диск из авиационного алюминия 6061-T6 со сниженной инерцией вращения и запасом под большие суппорты.",
      specs: ["Параметры: 18x9.5 ET35 / 19x10.5 ET22", "Вес: 8.3 кг за диск", "Цвет: Сатиновый графит"]
    }
  },
  {
    id: 8, cat: "wheels", platforms: ["jdm", "euro"], fitLabel: "5X114.3 / 5X120", renderKey: "wheel_bronze",
    priceUSD: 540, hpGain: 0, weightDelta: -2.1, tagKey: "tagNew", img: partImages.wheel_bronze, modelUrl: "/models/wheel_bronze.glb",
    en: {
      type: "WHEELS / DEEP CONCAVE", name: "APEX-01 Deep Concave Bronze Wheel",
      desc: "Split 5-spoke deep concave profile finished in matte anodized bronze with knurled bead seats.",
      specs: ["Construction: 1-Piece Forged 6061-T6", "Bead Seat: Anti-Slip Knurled", "Finish: Matte Anodized Bronze"]
    },
    ru: {
      type: "ДИСКИ / ДИП-КОНКЕЙВ", name: "Кованый диск APEX-01 Deep Bronze",
      desc: "Сдвоенные 5 спиц с глубоким конкейвом в матовой анодированной бронзе и насечкой против проворота шины.",
      specs: ["Технология: Моноблок 6061-T6", "Хампы: Насечка Anti-Slip", "Цвет: Матовая бронза"]
    }
  },
  {
    id: 9, cat: "wheels", platforms: ["jdm", "euro"], fitLabel: "CUSTOM SPEC", renderKey: "wheel_3pc",
    priceUSD: 680, hpGain: 0, weightDelta: -1.2, tagKey: "tagLim", img: partImages.wheel_3pc, modelUrl: "/models/wheel_3pc.glb",
    en: {
      type: "WHEELS / MULTI-PIECE", name: "RS-3 Forged 3-Piece Step-Lip Wheel",
      desc: "Classic motorsport mesh face bolted to mirror-polished stepped outer barrels with titanium hardware.",
      specs: ["Construction: 3-Piece Modular Forged", "Hardware: 40 Titanium Perimeter Bolts", "Lip: Mirror-Polished Step Lip"]
    },
    ru: {
      type: "ДИСКИ / ТРЁХСОСТАВНЫЕ", name: "Трёхсоставные диски RS-3 Step-Lip",
      desc: "Классический сетчатый центр на полированных ступенчатых полках с титановыми болтами по периметру.",
      specs: ["Конструкция: 3-составная ковка", "Крепёж: 40 титановых болтов", "Полка: Зеркальная полировка Step-Lip"]
    }
  },
  {
    id: 10, cat: "wheels", platforms: ["jdm", "euro", "track"], fitLabel: "18\" / 19\" TRACK", renderKey: "tire",
    priceUSD: 295, hpGain: 0, weightDelta: -0.6, tagKey: "tagTrack", img: partImages.tire, modelUrl: "/models/tire.glb",
    en: {
      type: "WHEELS / TIRES", name: "GripForce R-Compound 200TW Semi-Slick",
      desc: "Street-legal track day semi-slick tire featuring reinforced sidewalls and asymmetric dry-grip tread.",
      specs: ["Treadwear: 200TW Endurance Compound", "Speed Rating: (Y) 300+ km/h", "Sizes: 245/40R18 – 295/30R19"]
    },
    ru: {
      type: "ДИСКИ / ШИНЫ", name: "Полуслик GripForce R-Compound 200TW",
      desc: "Дорожный полуслик для трек-дней с усиленной боковиной и асимметричным рисунком для максимального зацепа.",
      specs: ["Компаунд: 200TW Endurance", "Индекс скорости: (Y) 300+ км/ч", "Размеры: 245/40R18 – 295/30R19"]
    }
  },
  {
    id: 11, cat: "wheels", platforms: ["jdm", "euro", "track"], fitLabel: "M12 / M14 UNIVERSAL", renderKey: "lugnuts",
    priceUSD: 145, hpGain: 0, weightDelta: -0.8, tagKey: null, img: partImages.lugnuts, modelUrl: "/models/lugnuts.glb",
    en: {
      type: "WHEELS / HARDWARE", name: "Gr.5 Titanium Open-End Lug Nut Set (20pc)",
      desc: "CNC-machined Grade 5 Ti-6Al-4V lug nuts with burnt neo-chrome finish and floating conical seats.",
      specs: ["Material: Grade 5 Titanium", "Thread: M12x1.5 / M12x1.25 / M14x1.5", "Weight: 24g per nut"]
    },
    ru: {
      type: "ДИСКИ / КРЕПЁЖ", name: "Титановые колёсные гайки Gr.5 (20 шт.)",
      desc: "Фрезерованные гайки из титана Ti-6Al-4V с обжигом Neo-Chrome и плавающим конусом.",
      specs: ["Материал: Титан Grade 5", "Резьба: M12x1.5 / M12x1.25 / M14x1.5", "Вес: 24 г на гайку"]
    }
  },
  {
    id: 12, cat: "wheels", platforms: ["jdm", "euro"], fitLabel: "66.1 / 66.6 / 72.6 CB", renderKey: "spacers",
    priceUSD: 115, hpGain: 0, weightDelta: 0.9, tagKey: null, img: partImages.spacers, modelUrl: "/models/spacers.glb",
    en: {
      type: "WHEELS / FITMENT", name: "Hub-Centric Forged Billet Wheel Spacers",
      desc: "Precision-balanced 7075-T6 hub-centric spacers to dial in flush fender fitment without vibration.",
      specs: ["Thickness: 12mm / 15mm / 20mm Pair", "Material: 7075-T6 Billet Aluminum", "Includes: Extended Grade 10.9 Bolts"]
    },
    ru: {
      type: "ДИСКИ / ФИТМЕНТ", name: "Кованые проставки с центровкой (пара)",
      desc: "Точные проставки из алюминия 7075-T6 с центровочным выступом для идеального вылета без биений.",
      specs: ["Толщина: 12 / 15 / 20 мм (пара)", "Материал: Алюминий 7075-T6", "В комплекте: Удлинённые болты 10.9"]
    }
  },
  {
    id: 13, cat: "exterior", platforms: ["jdm", "euro"], fitLabel: "JDM / EURO AERO", renderKey: "splitter",
    priceUSD: 389, hpGain: 0, weightDelta: -1.4, tagKey: "tagBest", img: partImages.splitter, modelUrl: "/models/splitter.glb",
    en: {
      type: "EXTERIOR / AERO", name: "Dry Carbon Front Bumper Splitter",
      desc: "Autoclave-cured 2x2 twill pre-preg carbon fiber front lip with adjustable stainless support rods.",
      specs: ["Weave: 2x2 Twill Pre-Preg Carbon", "Finish: UV-Shielded High Gloss", "Hardware: Stainless Rod Kit Included"]
    },
    ru: {
      type: "ЭКСТЕРЬЕР / АЭРО", name: "Карбоновый передний сплиттер",
      desc: "Передняя губа из препрег-карбона плетения 2x2 автоклавной формовки со стальными тягами.",
      specs: ["Плетение: Препрег-карбон 2x2 Twill", "Покрытие: Глянцевый UV-лак", "Крепёж: Регулируемые тяги в комплекте"]
    }
  },
  {
    id: 14, cat: "exterior", platforms: ["jdm", "euro", "track"], fitLabel: "1600MM TRACK AERO", renderKey: "wing",
    priceUSD: 890, hpGain: 0, weightDelta: -2.2, tagKey: "tagTrack", img: partImages.wing, modelUrl: "/models/wing.glb",
    en: {
      type: "EXTERIOR / DOWNFORCE", name: "GT3 Swan-Neck Carbon Rear Wing (1600mm)",
      desc: "Top-mounted swan-neck airfoil wing with CNC aluminum uprights and 3-angle endplate adjustment.",
      specs: ["Span: 1600mm Airfoil Profile", "Mounts: CNC 6061 Swan-Neck Uprights", "Downforce: +145 kg at 180 km/h"]
    },
    ru: {
      type: "ЭКСТЕРЬЕР / ПРИЖИМ", name: "Карбоновое антикрыло GT3 Swan-Neck",
      desc: "Аэродинамическое крыло 1600 мм с верхним креплением Swan-Neck и регулировкой угла атаки.",
      specs: ["Ширина: 1600 мм профиль крыла", "Стойки: Фрезерованный алюминий 6061", "Прижим: +145 кг на 180 км/ч"]
    }
  },
  {
    id: 15, cat: "exterior", platforms: ["jdm", "euro"], fitLabel: "PLUG & PLAY OEM", renderKey: "headlight",
    priceUSD: 625, hpGain: 0, weightDelta: -0.5, tagKey: "tagLim", img: partImages.headlight, modelUrl: "/models/headlight.glb",
    en: {
      type: "EXTERIOR / LIGHTING", name: "Vector Bi-LED Projector Headlight Set",
      desc: "Smoked housing dual-projector LED headlights with sequential amber turn signals and DRL blades.",
      specs: ["Output: 6000K Bi-LED Projectors", "Signals: Sequential Dynamic Amber", "Install: Plug-and-Play OEM Harness"]
    },
    ru: {
      type: "ЭКСТЕРЬЕР / ОПТИКА", name: "Bi-LED линзованные фары Vector Series",
      desc: "Затемнённые светодиодные фары с двумя би-линзами, бегущими поворотниками и яркими ДХО.",
      specs: ["Свет: Би-LED линзы 6000K", "Поворотники: Динамические бегущие", "Установка: Штатные разъёмы Plug-and-Play"]
    }
  },
  {
    id: 16, cat: "exterior", platforms: ["euro", "jdm"], fitLabel: "EURO / JDM REAR", renderKey: "diffuser",
    priceUSD: 520, hpGain: 0, weightDelta: -1.9, tagKey: null, img: partImages.diffuser, modelUrl: "/models/diffuser.glb",
    en: {
      type: "EXTERIOR / AERO", name: "4-Fin Carbon Fiber Rear Diffuser",
      desc: "Underbody-channeling carbon rear diffuser designed to accelerate wake airflow and house quad tips.",
      specs: ["Material: Vacuum-Infused Carbon Fiber", "Exhaust Cutouts: Dual / Quad 105mm", "Fitment: Direct OEM Bumper Clip-In"]
    },
    ru: {
      type: "ЭКСТЕРЬЕР / АЭРО", name: "Карбоновый задний диффузор (4 плавника)",
      desc: "Задний диффузор из вакуумного карбона для стабилизации воздушного потока и установки 4 насадок выхлопа.",
      specs: ["Материал: Вакуумный карбон", "Вырезы: Под 2 или 4 насадки 105 мм", "Установка: В штатные крепления бампера"]
    }
  },
  {
    id: 17, cat: "exterior", platforms: ["euro"], fitLabel: "EURO CHASSIS", renderKey: "mirrors",
    priceUSD: 240, hpGain: 0, weightDelta: -0.4, tagKey: "tagNew", img: partImages.mirrors, modelUrl: "/models/mirrors.glb",
    en: {
      type: "EXTERIOR / STYLING", name: "M-Style Dry Carbon Mirror Cap Pair",
      desc: "Full replacement horn-style aerodynamic mirror housings crafted in 100% dry carbon fiber.",
      specs: ["Type: Full Clip-On Replacement (Not Tape)", "Weight: 190g per cap", "Weave: Matched 2x2 Twill"]
    },
    ru: {
      type: "ЭКСТЕРЬЕР / СТАЙЛИНГ", name: "Карбоновые корпуса зеркал M-Style",
      desc: "Полноценная замена штатных крышек зеркал с аэродинамическим профилем из 100% сухого карбона.",
      specs: ["Тип: Полная замена на защёлках", "Вес: 190 г на корпус", "Плетение: Симметричный 2x2 Twill"]
    }
  },
  {
    id: 18, cat: "exterior", platforms: ["jdm", "euro", "track"], fitLabel: "JDM / EURO / TRACK", renderKey: "hood",
    priceUSD: 980, hpGain: 0, weightDelta: -11.5, tagKey: null, img: partImages.hood, modelUrl: "/models/hood.glb",
    en: {
      type: "EXTERIOR / BODY", name: "Vented GTS Carbon Fiber Hood",
      desc: "Lightweight composite hood with functional heat-extraction louvers to lower under-hood temperatures.",
      specs: ["Weight Savings: -11.5 kg vs OEM Steel", "Vents: Rain-Guarded Heat Extractors", "Latches: Reinforced OEM Striker"]
    },
    ru: {
      type: "ЭКСТЕРЬЕР / КУЗОВ", name: "Вентилируемый карбоновый капот GTS",
      desc: "Облегчённый капот с функциональными жабрами отвода горячего воздуха из подкапотного пространства.",
      specs: ["Экономия веса: -11.5 кг от стока", "Жабры: Отвод тепла с водостоком", "Замки: Усиленное крепление под штатный замок"]
    }
  },
  {
    id: 19, cat: "interior", platforms: ["jdm", "euro", "track"], fitLabel: "6X70MM PCD / OEM HUB", renderKey: "steering",
    priceUSD: 560, hpGain: 0, weightDelta: -1.1, tagKey: "tagBest", img: partImages.steering, modelUrl: "/models/steering.glb",
    en: {
      type: "INTERIOR / CONTROL", name: "Alcantara & Carbon Flat-Bottom Wheel",
      desc: "Ergonomic 350mm flat-bottom steering wheel with genuine Italian Alcantara grips and acid-lime stripe.",
      specs: ["Diameter: 350mm Flat-Bottom Profile", "Materials: Matte Carbon / Alcantara", "Stitching: Contrast Acid-Lime"]
    },
    ru: {
      type: "ИНТЕРЬЕР / УПРАВЛЕНИЕ", name: "Спорт-руль в алькантаре и карбоне",
      desc: "Анатомический руль 350 мм со скошенным низом, хватом из итальянской алькантары и лаймовой нулевой меткой.",
      specs: ["Диаметр: 350 мм со скосом", "Материалы: Матовый карбон / Алькантара", "Строчка: Контрастный лайм"]
    }
  },
  {
    id: 20, cat: "interior", platforms: ["track", "jdm", "euro"], fitLabel: "FIA 8855-1999", renderKey: "seat",
    priceUSD: 840, hpGain: 0, weightDelta: -14.2, tagKey: "tagTrack", img: partImages.seat, modelUrl: "/models/seat.glb",
    en: {
      type: "INTERIOR / SEATING", name: "FIA Carbon-Kevlar Fixed Bucket Seat",
      desc: "Deep-bolstered motorsport shell with high-grip suede cushions and 6-point harness pass-throughs.",
      specs: ["Shell: Carbon-Kevlar Composite (6.8 kg)", "Homologation: FIA 8855-1999 Certified", "Mounts: Side-Mount Brackets Included"]
    },
    ru: {
      type: "ИНТЕРЬЕР / СИДЕНЬЯ", name: "Карбон-кевларовый ковш FIA Bucket",
      desc: "Анатомический спортивный ковш с развитой боковой поддержкой и прорезями под 6-точечные ремни.",
      specs: ["Каркас: Карбон-кевлар (6.8 кг)", "Омологация: Стандарт FIA 8855-1999", "Крепления: Боковые кронштейны в комплекте"]
    }
  },
  {
    id: 21, cat: "interior", platforms: ["jdm", "euro", "track"], fitLabel: "OBD2 / CAN-BUS", renderKey: "gauge",
    priceUSD: 490, hpGain: 0, weightDelta: 0.2, tagKey: "tagNew", img: partImages.gauge, modelUrl: "/models/gauge.glb",
    en: {
      type: "INTERIOR / TELEMETRY", name: "CAN-Bus OLED Multi-Gauge & Shift Light",
      desc: "Plug-in OBD2/CAN digital display showing boost, oil temp, AFR, intake temp, and programmable LED shift bar.",
      specs: ["Display: High-Contrast Color OLED", "Metrics: Boost, Oil Temp, EGT, AFR, 0-100", "Alerts: 10-LED Sequential Shift Light"]
    },
    ru: {
      type: "ИНТЕРЬЕР / ТЕЛЕМЕТРИЯ", name: "OLED-дисплей телеметрии CAN-Bus + Shift Light",
      desc: "Цифровой прибор через OBD2/CAN: давление наддува, температура масла, AFR, замер 0-100 и LED-вспышка.",
      specs: ["Экран: Контрастный цветной OLED", "Параметры: Буст, Т° масла, EGT, AFR, 0-100", "Индикация: 10 светодиодов Shift Light"]
    }
  },
  {
    id: 22, cat: "interior", platforms: ["jdm", "euro", "track"], fitLabel: "MANUAL / SEQUENTIAL", renderKey: "shifter",
    priceUSD: 375, hpGain: 0, weightDelta: -0.3, tagKey: null, img: partImages.shifter, modelUrl: "/models/shifter.glb",
    en: {
      type: "INTERIOR / DRIVETRAIN", name: "Chassis-Mounted Billet Short Shifter",
      desc: "Tall motorsport-style billet aluminum shifter reducing throw by 45% with self-centering spring tension.",
      specs: ["Throw Reduction: 45% Shorter Shifts", "Material: CNC 7075 Anodized Aluminum", "Knob: Weighted Delrin Tear-Drop"]
    },
    ru: {
      type: "ИНТЕРЬЕР / ТРАНСМИССИЯ", name: "Короткоходная кулиса Billet Short Shifter",
      desc: "Высокая спортивная кулиса из фрезерованного алюминия с сокращением хода на 45% и жёсткой центровкой.",
      specs: ["Сокращение хода: На 45% короче", "Материал: Фрезерованный алюминий 7075", "Ручка: Утяжелённый термостойкий Delrin"]
    }
  },
  {
    id: 23, cat: "interior", platforms: ["track", "jdm"], fitLabel: "ROLLBAR / HARNESS BAR", renderKey: "harness",
    priceUSD: 260, hpGain: 0, weightDelta: 0.4, tagKey: null, img: partImages.harness, modelUrl: "/models/harness.glb",
    en: {
      type: "INTERIOR / SAFETY", name: "4-Point 3-Inch Camlock Racing Harness",
      desc: "Heavy-duty 3-inch woven nylon webbing harness with quick-release rotary aluminum camlock buckle.",
      specs: ['Belt Width: 3.0" High-Tensile Nylon', "Buckle: CNC Magnesium-Aluminum Camlock", "Color: Stealth Black / Acid-Lime Tab"]
    },
    ru: {
      type: "ИНТЕРЬЕР / БЕЗОПАСНОСТЬ", name: "4-точечные ремни Camlock (3 дюйма)",
      desc: "Широкие 3-дюймовые гоночные ремни с быстросъёмным поворотным замком из алюминиевого сплава.",
      specs: ['Ширина ленты: 3.0" (76 мм)', "Замок: Поворотный CNC Camlock", "Цвет: Чёрный / Язычок цвета лайм"]
    }
  },
  {
    id: 24, cat: "interior", platforms: ["euro", "jdm"], fitLabel: "EURO / JDM CABIN", renderKey: "trim",
    priceUSD: 310, hpGain: 0, weightDelta: -0.7, tagKey: null, img: partImages.trim, modelUrl: "/models/trim.glb",
    en: {
      type: "INTERIOR / TRIM", name: "6-Piece Dry Carbon Interior Trim Kit",
      desc: "Ultra-thin 0.6mm dry carbon overlays for center console, dashboard fascia, and door pulls.",
      specs: ["Thickness: 0.6mm Real Dry Carbon", "Finish: Satin Matte Anti-Glare", "Backing: Automotive 3M VHB Pre-Applied"]
    },
    ru: {
      type: "ИНТЕРЬЕР / ОТДЕЛКА", name: "Комплект карбоновых накладок салона (6 шт.)",
      desc: "Ультратонкие накладки 0.6 мм из матового сухого карбона на центральную консоль, торпедо и дверные ручки.",
      specs: ["Толщина: 0.6 мм сухой карбон", "Покрытие: Антибликовый сатиновый мат", "Крепление: Автомобильный скотч 3M VHB"]
    }
  }
];

const stageBuildPackages = [
  {
    id: "stage1",
    badge: "STREET RESPONSE // STAGE 1",
    enTitle: "BOLT-ON FLOW & SOUND KIT",
    ruTitle: "ПАКЕТ ВПУСК + ВЫХЛОП STAGE 1",
    enDesc: "Sharpens throttle response, drops exhaust backpressure, and sheds 8 kg with zero ECU teardown required.",
    ruDesc: "Обостряет отклик на газ, снижает противодавление и убирает 8 кг без доработки мотора.",
    partIds: [1, 5, 21]
  },
  {
    id: "stage2",
    badge: "BIG TURBO // STAGE 2+",
    enTitle: "640HP FORCED INDUCTION PACKAGE",
    ruTitle: "ТУРБО-ПАКЕТ 640 Л.С. STAGE 2+",
    enDesc: "GTX3076R dual ball-bearing turbocharger paired with high-density bar-and-plate FMIC and 380mm 6-piston braking.",
    ruDesc: "Турбина GTX3076R на керамических подшипниках с фронтальным интеркулером и 6-поршневыми тормозами 380 мм.",
    partIds: [3, 6, 4, 1]
  },
  {
    id: "trackAero",
    badge: "TIME ATTACK // FIA SPEC",
    enTitle: "CHASSIS, AERO & COCKPIT PACK",
    ruTitle: "ТРЕК-ПАКЕТ ШАССИ, АЭРО И КОКПИТ",
    enDesc: "Complete cornering & downforce setup: 32-way monotube coilovers, GT3 swan-neck wing, forged wheels, and FIA bucket.",
    ruDesc: "Полный набор для тайм-атак: койловеры 32-Way, антикрыло GT3 Swan-Neck, кованые диски и ковш FIA.",
    partIds: [2, 14, 8, 20, 19]
  }
];

function getAllProducts() {
  return [...defaultProductsData];
}

// ============================================================================
// 3. BILINGUAL I18N DICTIONARY
// ============================================================================
const i18n = {
  en: {
    ann1: "ENGINEERED FOR THE DRIVE.",
    annShip: (amt) => `FREE SHIPPING ON ORDERS OVER ${amt}`,
    ordersNav: "ORDERS",
    bag: "BUILD BAG",
    heroEyebrow: "AFTERMARKET / PERFORMANCE / 3D INSPECTOR",
    heroTitle: "MAKE IT<br><em>YOUR</em> MACHINE.",
    heroText: "Parts that turn a good drive into a statement. Built for performance, made for your style.",
    shopNow: "OPEN CATALOG",
    dynoBtn: "DYNO SIMULATOR",
    presetBtn: "STAGE KITS",
    fitGuideBtn: "WHEEL CALC",
    dynoShort: "DYNO ⚡",
    builtDiff: "3D CAD PBR // NODE API",
    catExt: "EXTERIOR",
    catWhl: "WHEELS",
    catPerf: "PERFORMANCE",
    catInt: "INTERIOR",
    featEyebrow: "APEX//MOTION HARDWARE VAULT",
    catalogTitle: (count) => `FULL CATALOG (${count})`,
    addCustomPart: "+ ADD CUSTOM PART",
    viewAll: "RESET FILTERS",
    fitmentTitle: "VEHICLE FITMENT GARAGE",
    platAll: "ALL PLATFORMS (UNIVERSAL + DIRECT)",
    compatCount: (n) => `${n} COMPATIBLE`,
    fAllCount: (n) => `ALL (${n})`,
    searchPlaceholder: "Search parts, specs, materials...",
    sortDef: "SORT: FEATURED",
    sortAsc: "PRICE: LOW → HIGH",
    sortDesc: "PRICE: HIGH → LOW",
    sortHp: "POWER GAIN: HIGH → LOW",
    noResults: "No matching parts found for this platform/filter. Try resetting filters.",
    tagBest: "BEST SELLER",
    tagNew: "NEW",
    tagLim: "LIMITED",
    tagTrack: "TRACK SPEC",
    tagCustom: "CUSTOM SPEC",
    add: "ADD +",
    addToBag: "ADD TO BAG",
    loadStageKit: "LOAD PACKAGE TO BAG",
    compareNow: "COMPARE SPECS",
    cmpEyebrow: "HARDWARE TELEMETRY MATRIX",
    cmpTitle: "SIDE-BY-SIDE SPEC COMPARISON",
    presetEyebrow: "ENGINEERED TURNKEY PACKAGES // 1-CLICK LOAD",
    presetTitle: "CURATED STAGE BUILD KITS",
    dynoEyebrow: "CHASSIS DYNAMOMETER // LIVE BAG TELEMETRY",
    dynoTitle: "POWER & TORQUE CURVE SIMULATOR",
    dynoBase: "BASE ENGINE SPEC",
    tplEyebrow: "NODE.JS API STORAGE // 3D PART BUILDER",
    tplTitle: "CREATE NEW PART TEMPLATE",
    tplName: "PART TITLE (EN / RU)",
    tplCat: "CATEGORY",
    tplPrice: "PRICE (USD)",
    tplPlatform: "PLATFORM FITMENT",
    tplHp: "POWER GAIN (+WHP)",
    tplWeight: "WEIGHT DELTA (KG, e.g. -5.5)",
    tplRender: "3D CAD & PHOTO PRESET",
    tplCustomImg: "CUSTOM IMAGE URL (OPTIONAL)",
    tplSpecLine: "KEY SPEC HIGHLIGHT",
    tplDesc: "TECHNICAL DESCRIPTION",
    tplSave: "SAVE TO NODE BACKEND",
    tplReset: "RESET DEFAULT 24",
    aboutEyebrow: "THE APEX//MOTION STANDARD",
    aboutTitle: "YOUR BUILD.<br>YOUR RULES.",
    aboutText: "We believe a car is more than a way to get there. It's a canvas, a craft, and a feeling. Find the parts that bring your vision to life.",
    discover: "LAUNCH CATALOG",
    footerTag: "DRIVE YOUR OWN LINE.",
    indieBadge: "INDIE FAN PROJECT // PORTFOLIO DEMO",
    indieText: "<strong>NON-COMMERCIAL CONCEPT SHOWCASE:</strong> APEX//MOTION is an independent fan-made automotive configurator and 3D CAD engineering showcase built for educational and portfolio examination. This is <strong>not a real store</strong> — no real parts are sold, no payments are processed, and all trademarks belong to their respective owners.",
    yourBag: "BUILD CONFIGURATOR",
    savedGarage: "SAVED GARAGE",
    ordersTitle: "BUILD ORDERS LOG",
    emptyOrders: "No submitted builds yet. Checkout your Build Bag to save a manifest to Node.js.",
    reloadBuild: "RELOAD TO BAG",
    moveAllBag: "ADD ALL TO BAG",
    exportSpec: "EXPORT SPEC",
    clearBag: "CLEAR",
    emptyBag: "Your build bag is currently empty.",
    emptyGarage: "No saved parts yet. Click ★ on any part card to bookmark it.",
    applyPromo: "APPLY",
    totalLabel: (curr) => `TOTAL (${curr})`,
    checkout: "PROCEED TO CHECKOUT",
    addedToast: "ADDED TO BUILD BAG ✓",
    stageLoadedToast: "STAGE BUILD PACKAGE LOADED ✓",
    reloadedToast: "BUILD RELOADED INTO BAG ✓",
    savedToast: "SAVED TO GARAGE ★",
    removedGarageToast: "REMOVED FROM GARAGE",
    clearedToast: "BUILD BAG CLEARED ✓",
    exportedToast: "BUILD SPEC SHEET DOWNLOADED (.MD) ✓",
    customSavedToast: "NEW PART SAVED TO NODE API ✓",
    customResetToast: "CATALOG RESET TO DEFAULT 24 ✓",
    compareLimitToast: "MAX 3 PARTS FOR COMPARISON",
    freeShipUnlocked: "FREE INTERNATIONAL SHIPPING UNLOCKED ✓",
    freeShipAway: (amt) => `ADD ${amt} MORE FOR FREE SHIPPING`,
    chkEyebrow: "DISPATCH & BUILD MANIFEST",
    chkTitle: "ORDER SUMMARY",
    chkSubtotal: "SUBTOTAL",
    chkDiscount: "PROMO DISCOUNT",
    chkShipping: "EXPRESS FREIGHT",
    chkFree: "FREE",
    chkGrand: "TOTAL DUE",
    chkShipTo: "DESTINATION DETAILS",
    lblName: "DRIVER / RECIPIENT NAME",
    lblChassis: "CHASSIS / BUILD PROJECT",
    lblCity: "CITY & DELIVERY ADDRESS",
    lblContact: "PHONE OR TELEGRAM",
    chkWarnTitle: "FITMENT & TRACK-SPEC VERIFICATION NOTICE",
    chkWarnBody: "Confirm bolt pattern (PCD), hub bore, and ECU tune requirements for your chassis before dispatch. Motorsport parts are built-to-order.",
    chkWarnAck: "I verified chassis fitment specs & understand this is a build order reservation.",
    checkoutWarnToast: "⚠ REVIEW FITMENT & ORDER NOTICE BEFORE CONFIRMING",
    confirmOrder: "CONFIRM BUILD ORDER",
    orderConfirmed: (code) => `BUILD ORDER #${code} SAVED TO NODE API ✓`
  },
  ru: {
    ann1: "СОЗДАНО ДЛЯ ДРАЙВА.",
    annShip: (amt) => `БЕСПЛАТНАЯ ДОСТАВКА ОТ ${amt}`,
    ordersNav: "ЗАКАЗЫ",
    bag: "СБОРКА",
    heroEyebrow: "ТЮНИНГ / ПЕРФОРМАНС / 3D-ОСМОТР",
    heroTitle: "СОЗДАЙ<br><em>СВОЙ</em> БОЛИД.",
    heroText: "Детали, превращающие обычную поездку в манифест. Созданы для динамики, заточены под твой стиль.",
    shopNow: "ОТКРЫТЬ КАТАЛОГ",
    dynoBtn: "ДИНО-СТЕНД",
    presetBtn: "STAGE-ПАКЕТЫ",
    fitGuideBtn: "КАЛЬКУЛЯТОР ВЫЛЕТА",
    dynoShort: "ДИНО ⚡",
    builtDiff: "3D CAD PBR // NODE API",
    catExt: "ЭКСТЕРЬЕР",
    catWhl: "ДИСКИ",
    catPerf: "ПЕРФОРМАНС",
    catInt: "ИНТЕРЬЕР",
    featEyebrow: "КАТАЛОГ КОМПОНЕНТОВ APEX//MOTION",
    catalogTitle: (count) => `ПОЛНЫЙ КАТАЛОГ (${count})`,
    addCustomPart: "+ ДОБАВИТЬ ДЕТАЛЬ",
    viewAll: "СБРОСИТЬ ФИЛЬТРЫ",
    fitmentTitle: "ГАРАЖ СОВМЕСТИМОСТИ",
    platAll: "ВСЕ ПЛАТФОРМЫ (УНИВЕРСАЛ + БОЛТ-ОН)",
    compatCount: (n) => `ПОДХОДИТ: ${n}`,
    fAllCount: (n) => `ВСЕ (${n})`,
    searchPlaceholder: "Поиск по деталям, материалам...",
    sortDef: "СОРТИРОВКА: ПО УМОЛЧАНИЮ",
    sortAsc: "ЦЕНА: ПО ВОЗРАСТАНИЮ",
    sortDesc: "ЦЕНА: ПО УБЫВАНИЮ",
    sortHp: "ПРИРОСТ МОЩНОСТИ: ПО УБЫВАНИЮ",
    noResults: "Детали для этой платформы/запроса не найдены. Попробуйте сбросить фильтры.",
    tagBest: "ХИТ ПРОДАЖ",
    tagNew: "НОВИНКА",
    tagLim: "ЛИМИТ",
    tagTrack: "ТРЕК-СПЕК",
    tagCustom: "КАСТОМ СПЕК",
    add: "В СБОРКУ +",
    addToBag: "ДОБАВИТЬ В СБОРКУ",
    loadStageKit: "ЗАГРУЗИТЬ ПАКЕТ В СБОРКУ",
    compareNow: "СРАВНИТЬ ХАРАКТЕРИСТИКИ",
    cmpEyebrow: "МАТРИЦА ТЕЛЕМЕТРИИ КОМПОНЕНТОВ",
    cmpTitle: "СРАВНЕНИЕ ХАРАКТЕРИСТИК",
    presetEyebrow: "ГОТОВЫЕ ИНЖЕНЕРНЫЕ ПАКЕТЫ // В 1 КЛИК",
    presetTitle: "КОМПЛЕКТЫ ТЮНИНГА STAGE",
    dynoEyebrow: "ДИНАМОМЕТРИЧЕСКИЙ СТЕНД // ТЕЛЕМЕТРИЯ СБОРКИ",
    dynoTitle: "СИМУЛЯТОР ГРАФИКА МОЩНОСТИ И МОМЕНТА",
    dynoBase: "БАЗОВЫЙ ДВИГАТЕЛЬ",
    tplEyebrow: "ХРАНИЛИЩЕ NODE.JS API // 3D ШАБЛОН",
    tplTitle: "СОЗДАТЬ НОВУЮ ДЕТАЛЬ",
    tplName: "НАЗВАНИЕ ДЕТАЛИ (EN / RU)",
    tplCat: "КАТЕГОРИЯ",
    tplPrice: "ЦЕНА (USD)",
    tplPlatform: "СОВМЕСТИМОСТЬ ПЛАТФОРМЫ",
    tplHp: "ПРИРОСТ МОЩНОСТИ (+Л.С.)",
    tplWeight: "ИЗМЕНЕНИЕ ВЕСА (КГ, напр. -5.5)",
    tplRender: "3D CAD И ШАБЛОН ФОТО",
    tplCustomImg: "СВОЯ ССЫЛКА НА ФОТО (НЕОБЯЗАТЕЛЬНО)",
    tplSpecLine: "КЛЮЧЕВАЯ ХАРАКТЕРИСТИКА",
    tplDesc: "ТЕХНИЧЕСКОЕ ОПИСАНИЕ",
    tplSave: "СОХРАНИТЬ В NODE API",
    tplReset: "СБРОСИТЬ ДО 24 ШТ.",
    aboutEyebrow: "СТАНДАРТ APEX//MOTION",
    aboutTitle: "ТВОЙ ПРОЕКТ.<br>ТВОИ ПРАВИЛА.",
    aboutText: "Автомобиль — это больше, чем транспорт. Это холст, инженерия и эмоции. Найди детали, которые воплотят твоё видение.",
    discover: "ОТКРЫТЬ КАТАЛОГ",
    footerTag: "ДЕРЖИ СВОЮ ТРАЕКТОРИЮ.",
    yourBag: "КОНФИГУРАТОР СБОРКИ",
    savedGarage: "ИЗБРАННОЕ / ГАРАЖ",
    ordersTitle: "ЖУРНАЛ ЗАКАЗОВ",
    emptyOrders: "Заказов пока нет. Оформите сборку через корзину, чтобы сохранить её в Node.js.",
    reloadBuild: "В СБОРКУ",
    moveAllBag: "ВСЁ В СБОРКУ",
    exportSpec: "СПЕК-ЛИСТ",
    clearBag: "ОЧИСТИТЬ",
    emptyBag: "В вашей сборке пока пусто.",
    emptyGarage: "Нет сохранённых деталей. Нажмите ★ на карточке товара.",
    applyPromo: "ОК",
    totalLabel: (curr) => `ИТОГО (${curr})`,
    checkout: "ОФОРМИТЬ ЗАКАЗ",
    addedToast: "ДОБАВЛЕНО В СБОРКУ ✓",
    stageLoadedToast: "STAGE-ПАКЕТ ЗАГРУЖЕН В СБОРКУ ✓",
    reloadedToast: "СБОРКА ЗАГРУЖЕНА В КОРЗИНУ ✓",
    savedToast: "СОХРАНЕНО В ГАРАЖ ★",
    removedGarageToast: "УДАЛЕНО ИЗ ГАРАЖА",
    clearedToast: "СБОРКА ОЧИЩЕНА ✓",
    exportedToast: "СПЕК-ЛИСТ СКАЧАН (.MD) ✓",
    customSavedToast: "ДЕТАЛЬ СОХРАНЕНА В NODE API ✓",
    customResetToast: "КАТАЛОГ СБРОШЕН ДО 24 ДЕТАЛЕЙ ✓",
    compareLimitToast: "МАКСИМУМ 3 ДЕТАЛИ ДЛЯ СРАВНЕНИЯ",
    freeShipUnlocked: "БЕСПЛАТНАЯ ДОСТАВКА АКТИВИРОВАНА ✓",
    freeShipAway: (amt) => `ДОБАВЬТЕ ЕЩЁ ${amt} ДЛЯ БЕСПЛАТНОЙ ДОСТАВКИ`,
    chkEyebrow: "СПЕЦИФИКАЦИЯ И ОТПРАВКА",
    chkTitle: "СВОДКА ЗАКАЗА",
    chkSubtotal: "СУММА ТОВАРОВ",
    chkDiscount: "СКИДКА ПО ПРОМОКОДУ",
    chkShipping: "ЭКСПРЕСС-ДОСТАВКА",
    chkFree: "БЕСПЛАТНО",
    chkGrand: "К ОПЛАТЕ",
    chkShipTo: "ДАННЫЕ ПОЛУЧАТЕЛЯ",
    lblName: "ИМЯ ПИЛОТА / ПОЛУЧАТЕЛЯ",
    lblChassis: "КУЗОВ / НАЗВАНИЕ ПРОЕКТА",
    lblCity: "ГОРОД И АДРЕС ДОСТАВКИ",
    lblContact: "ТЕЛЕФОН ИЛИ TELEGRAM",
    chkWarnTitle: "ВНИМАНИЕ: ПРОВЕРКА СОВМЕСТИМОСТИ (FITMENT)",
    chkWarnBody: "Перед отправкой убедитесь в совпадении разболтовки (PCD), вылета (ET) и требований к настройке ЭБУ под ваше шасси.",
    chkWarnAck: "Я проверил параметры совместимости под свой автомобиль и подтверждаю бронь сборки.",
    checkoutWarnToast: "⚠ ПРОВЕРЬТЕ ПРЕДУПРЕЖДЕНИЕ О СОВМЕСТИМОСТИ ПЕРЕД ОФОРМЛЕНИЕМ",
    confirmOrder: "ПОДТВЕРДИТЬ ЗАКАЗ",
    orderConfirmed: (code) => `ЗАКАЗ #${code} СОХРАНЁН В NODE API ✓`
  }
};

// ============================================================================
// 4. MAIN APPLICATION CONTROLLER
// ============================================================================
async function syncWithBackend() {
  const pill = document.getElementById("serverStatusPill");
  try {
    const [partsRes, ordersRes] = await Promise.all([
      fetch("/api/parts"),
      fetch("/api/orders")
    ]);
    if (!partsRes.ok) throw new Error("API error");
    const serverParts = await partsRes.json();
    serverOnline = true;
    
    if (ordersRes.ok) {
      const serverOrders = await ordersRes.json();
      if (Array.isArray(serverOrders)) {
        ordersHistory = serverOrders;
        Store.set(STORAGE_KEYS.orders, ordersHistory);
      }
    }
    if (pill) pill.textContent = "NODE API: ONLINE ●";
  } catch {
    serverOnline = false;
    if (pill) pill.textContent = "STORAGE: LOCAL MODE";
  }
}

async function init() {
  document.documentElement.setAttribute("data-theme", currentTheme);

  const catMap = {
    catImgExterior: partImages.wing,
    catImgWheels: partImages.wheel_bronze,
    catImgPerformance: partImages.turbo,
    catImgInterior: partImages.steering
  };
  Object.entries(catMap).forEach(([elId, src]) => {
    const imgEl = document.getElementById(elId);
    if (imgEl) {
      imgEl.src = src;
      imgEl.onerror = () => { imgEl.src = fallbackPhoto(elId.replace("catImg", "").toUpperCase()); };
    }
  });

  const productGrid = document.getElementById("productGrid");
  const backdrop = document.getElementById("backdrop");
  const storeModal = document.getElementById("storeModal");
  const storePopupBody = document.querySelector(".store-popup-body");
  const quickModal = document.getElementById("quickModal");
  const presetsModal = document.getElementById("presetsModal");
  const fitmentModal = document.getElementById("fitmentModal");
  const dynoModal = document.getElementById("dynoModal");
  const compareModal = document.getElementById("compareModal");
  const checkoutModal = document.getElementById("checkoutModal");
  const cartDrawer = document.getElementById("cartDrawer");
  const garageDrawer = document.getElementById("garageDrawer");
  const ordersDrawer = document.getElementById("ordersDrawer");
  const toastEl = document.getElementById("toast");
  const searchInput = document.getElementById("searchInput");
  const clearSearchBtn = document.getElementById("clearSearch");
  const sortSelect = document.getElementById("sortSelect");
  const platformSelect = document.getElementById("platformSelect");
  const buildNameInput = document.getElementById("buildNameInput");
  const promoInput = document.getElementById("promoInput");

  const modalImg = document.getElementById("modalImg");
  const viewer3dMount = document.getElementById("viewer3dMount");
  const viewer3dHint = document.getElementById("viewer3dHint");
  const modal3dToolbar = document.getElementById("modal3dToolbar");
  const btnMode2D = document.getElementById("btnMode2D");
  const btnMode3D = document.getElementById("btnMode3D");

  if (buildNameInput) buildNameInput.value = buildProjectName;
  if (promoInput) promoInput.value = activePromoCode;

  // --------------------------------------------------------------------------
  // 3D VIEWER CONTROLS (HERO STAGE + QUICK VIEW MODAL)
  // --------------------------------------------------------------------------
  function setQuickViewMode(mode) {
    const is3D = mode === "3d";
    btnMode2D.classList.toggle("active", !is3D);
    btnMode3D.classList.toggle("active", is3D);
    modalImg.hidden = is3D;
    viewer3dMount.hidden = !is3D;
    viewer3dHint.hidden = !is3D;
    if (modal3dToolbar) modal3dToolbar.hidden = !is3D;

    if (is3D) {
      if (!viewer3D) {
        viewer3D = new PartViewer3D(viewer3dMount);
      }
      viewer3D.setAccentColor(themeAccents[currentTheme] || "#d6ff3f");
      viewer3D.resize();
      requestAnimationFrame(() => { if (viewer3D) viewer3D.resize(); });
      const prod = getAllProducts().find(p => p.id === activeModalProductId);
      if (prod) {
        viewer3D.loadPart(prod);
      }
    }
  }

  btnMode2D.addEventListener("click", () => setQuickViewMode("2d"));
  btnMode3D.addEventListener("click", () => setQuickViewMode("3d"));

  const modalExplodeBtn = document.getElementById("modalExplodeBtn");
  const modalWireBtn = document.getElementById("modalWireBtn");
  if (modalExplodeBtn) {
    modalExplodeBtn.addEventListener("click", () => {
      if (!viewer3D) return;
      const next = !viewer3D.isExploded;
      viewer3D.setExploded(next);
      modalExplodeBtn.classList.toggle("active", next);
    });
  }
  if (modalWireBtn) {
    modalWireBtn.addEventListener("click", () => {
      if (!viewer3D) return;
      const next = !viewer3D.isWireframe;
      viewer3D.setWireframe(next);
      modalWireBtn.classList.toggle("active", next);
    });
  }
  document.querySelectorAll("[data-modal-cam]").forEach(btn => {
    btn.addEventListener("click", () => {
      if (!viewer3D) return;
      document.querySelectorAll("[data-modal-cam]").forEach(b => b.classList.toggle("active", b === btn));
      viewer3D.setCameraPreset(btn.dataset.modalCam);
    });
  });
  document.querySelectorAll("[data-modal-env]").forEach(btn => {
    btn.addEventListener("click", () => {
      if (!viewer3D) return;
      document.querySelectorAll("[data-modal-env]").forEach(b => b.classList.toggle("active", b === btn));
      viewer3D.setEnvironment(btn.dataset.modalEnv);
    });
  });

  // Quick View Info Tabs (Overview vs. Install & Torque)
  document.querySelectorAll("[data-qv-tab]").forEach(tab => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.qvTab;
      document.querySelectorAll("[data-qv-tab]").forEach(t => t.classList.toggle("active", t === tab));
      document.getElementById("qvPanelOverview").hidden = target !== "overview";
      document.getElementById("qvPanelInstall").hidden = target !== "install";
    });
  });

  // Hero 3D Stage Initialization & Controls
  const heroViewerMount = document.getElementById("heroViewerMount");
  if (heroViewerMount) {
    heroViewer3D = new PartViewer3D(heroViewerMount);
    heroViewer3D.setAccentColor(themeAccents[currentTheme] || "#d6ff3f");
    const initialHeroPart = getAllProducts().find(p => p.id === heroStagePartId) || getAllProducts()[0];
    if (initialHeroPart) heroViewer3D.loadPart(initialHeroPart);
  }

  const heroExplodeBtn = document.getElementById("heroExplodeBtn");
  const heroWireBtn = document.getElementById("heroWireBtn");
  if (heroExplodeBtn) {
    heroExplodeBtn.addEventListener("click", () => {
      if (!heroViewer3D) return;
      const next = !heroViewer3D.isExploded;
      heroViewer3D.setExploded(next);
      heroExplodeBtn.classList.toggle("active", next);
    });
  }
  if (heroWireBtn) {
    heroWireBtn.addEventListener("click", () => {
      if (!heroViewer3D) return;
      const next = !heroViewer3D.isWireframe;
      heroViewer3D.setWireframe(next);
      heroWireBtn.classList.toggle("active", next);
    });
  }
  document.querySelectorAll("[data-hero-cam]").forEach(btn => {
    btn.addEventListener("click", () => {
      if (!heroViewer3D) return;
      document.querySelectorAll("[data-hero-cam]").forEach(b => b.classList.toggle("active", b === btn));
      heroViewer3D.setCameraPreset(btn.dataset.heroCam);
    });
  });
  document.querySelectorAll("[data-hero-env]").forEach(btn => {
    btn.addEventListener("click", () => {
      if (!heroViewer3D) return;
      document.querySelectorAll("[data-hero-env]").forEach(b => b.classList.toggle("active", b === btn));
      heroViewer3D.setEnvironment(btn.dataset.heroEnv);
    });
  });

  document.querySelectorAll("#heroStageTabs .stage-tab").forEach(tab => {
    tab.addEventListener("click", () => {
      heroStagePartId = Number(tab.dataset.stageId);
      document.querySelectorAll("#heroStageTabs .stage-tab").forEach(t => {
        t.classList.toggle("active", t === tab);
      });
      const selectedPart = getAllProducts().find(p => p.id === heroStagePartId);
      if (selectedPart && heroViewer3D) {
        const keepExplode = heroViewer3D.isExploded;
        heroViewer3D.loadPart(selectedPart).then(() => {
          heroViewer3D.setExploded(keepExplode);
        });
      }
    });
  });

  const heroInspectBtn = document.getElementById("heroInspectBtn");
  if (heroInspectBtn) {
    heroInspectBtn.addEventListener("click", () => {
      openStorePopup("all");
      openQuickView(heroStagePartId, true);
      setQuickViewMode("3d");
    });
  }

  // --------------------------------------------------------------------------
  // OVERLAY & MODAL MANAGEMENT
  // --------------------------------------------------------------------------
  const allSubOverlays = [
    quickModal, presetsModal, fitmentModal, dynoModal,
    compareModal, checkoutModal,
    cartDrawer, garageDrawer, ordersDrawer
  ];

  function syncBackdrop() {
    const anyOpen = storeModal.classList.contains("open") || allSubOverlays.some(el => el && el.classList.contains("open"));
    backdrop.classList.toggle("open", anyOpen);
  }

  function closeSubOverlays() {
    allSubOverlays.forEach(el => { if (el) el.classList.remove("open"); });
    syncBackdrop();
  }

  function closeAllOverlays() {
    storeModal.classList.remove("open");
    closeSubOverlays();
  }

  function openStorePopup(target = "all") {
    closeSubOverlays();
    if (target === "categories") {
      filterCatalog("all");
    } else {
      filterCatalog(target);
    }
    storeModal.classList.add("open");
    syncBackdrop();

    if (storePopupBody) {
      if (target === "categories") {
        storePopupBody.scrollTo({ top: 0, behavior: "smooth" });
      } else if (target !== "all") {
        const toolbar = document.querySelector(".catalog-toolbar");
        if (toolbar) {
          storePopupBody.scrollTo({ top: toolbar.offsetTop - 16, behavior: "smooth" });
        }
      } else {
        storePopupBody.scrollTo({ top: 0, behavior: "auto" });
      }
    }
  }

  document.querySelectorAll("[data-open-store]").forEach(btn => {
    btn.addEventListener("click", () => openStorePopup(btn.dataset.openStore));
  });

  document.getElementById("closeStoreModal")?.addEventListener("click", closeAllOverlays);

  backdrop.addEventListener("click", () => {
    const subOpen = allSubOverlays.some(el => el && el.classList.contains("open"));
    if (subOpen) closeSubOverlays();
    else closeAllOverlays();
  });

  document.getElementById("closeQuick")?.addEventListener("click", closeSubOverlays);
  document.getElementById("closePresets")?.addEventListener("click", closeSubOverlays);
  document.getElementById("closeFitmentModal")?.addEventListener("click", closeSubOverlays);
  document.getElementById("closeDyno")?.addEventListener("click", closeSubOverlays);
  document.getElementById("closeCompare")?.addEventListener("click", closeSubOverlays);
  document.getElementById("closeCheckout")?.addEventListener("click", closeSubOverlays);
  document.getElementById("closeCart")?.addEventListener("click", closeSubOverlays);
  document.getElementById("closeGarage")?.addEventListener("click", closeSubOverlays);
  document.getElementById("closeOrders")?.addEventListener("click", closeSubOverlays);

  document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      const subOpen = allSubOverlays.some(el => el && el.classList.contains("open"));
      if (subOpen) closeSubOverlays();
      else closeAllOverlays();
    }
  });

  // --------------------------------------------------------------------------
  // CURATED STAGE KITS MODAL
  // --------------------------------------------------------------------------
  function renderPresetsModal() {
    const grid = document.getElementById("presetsGrid");
    if (!grid) return;
    const all = getAllProducts();

    grid.innerHTML = stageBuildPackages.map(pkg => {
      const parts = pkg.partIds.map(id => all.find(p => p.id === id)).filter(Boolean);
      const totalUSD = parts.reduce((s, p) => s + p.priceUSD, 0);
      const totalHp = parts.reduce((s, p) => s + (p.hpGain || 0), 0);
      const totalWt = parts.reduce((s, p) => s + (p.weightDelta || 0), 0);
      const title = currentLang === "ru" ? pkg.ruTitle : pkg.enTitle;
      const desc = currentLang === "ru" ? pkg.ruDesc : pkg.enDesc;

      return `
        <div class="preset-card">
          <span class="preset-badge">${pkg.badge}</span>
          <h4>${title}</h4>
          <p>${desc}</p>
          <ul class="preset-items-list">
            ${parts.map(p => `<li>• ${p[currentLang].name}</li>`).join("")}
          </ul>
          <div class="preset-stats">
            <span>+${totalHp} WHP // ${totalWt > 0 ? "+" : ""}${totalWt.toFixed(1)} KG</span>
            <span>${formatPrice(totalUSD)}</span>
          </div>
          <button type="button" class="primary compact-btn" data-load-preset="${pkg.id}">
            <span>${i18n[currentLang].loadStageKit}</span> <b>+</b>
          </button>
        </div>
      `;
    }).join("");
  }

  function openPresetsModal() {
    closeSubOverlays();
    renderPresetsModal();
    presetsModal.classList.add("open");
    syncBackdrop();
  }

  document.getElementById("openPresetHeroBtn")?.addEventListener("click", openPresetsModal);
  document.getElementById("openPresetStoreBtn")?.addEventListener("click", openPresetsModal);

  document.getElementById("presetsGrid")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-load-preset]");
    if (!btn) return;
    const pkg = stageBuildPackages.find(p => p.id === btn.dataset.loadPreset);
    if (!pkg) return;

    pkg.partIds.forEach(id => {
      const existing = cart.find(item => item.id === id);
      if (existing) existing.qty += 1;
      else cart.push({ id, qty: 1 });
    });
    Store.set(STORAGE_KEYS.cart, cart);
    renderCart();
    bumpBadge();
    closeSubOverlays();
    showToast(i18n[currentLang].stageLoadedToast);
  });

  // --------------------------------------------------------------------------
  // WHEEL OFFSET & FENDER CLEARANCE CALCULATOR MODAL
  // --------------------------------------------------------------------------
  function updateFitmentCalculator() {
    const oemW = Number(document.getElementById("oemWidth").value) || 8.5;
    const oemET = Number(document.getElementById("oemOffset").value) || 45;
    const newW = Number(document.getElementById("newWidth").value) || 9.5;
    const newET = Number(document.getElementById("newOffset").value) || 22;

    const widthDiffMm = (newW - oemW) * 25.4;
    const pokeOut = widthDiffMm / 2 + (oemET - newET);
    const strutIn = widthDiffMm / 2 - (oemET - newET);

    document.getElementById("fitPokeOut").textContent = `${pokeOut >= 0 ? "+" : ""}${pokeOut.toFixed(1)} MM`;
    document.getElementById("fitStrutIn").textContent = `${strutIn >= 0 ? "-" : "+"}${Math.abs(strutIn).toFixed(1)} MM`;

    let verdict = "OEM+ CONSERVATIVE";
    let camber = "-1.4° FRONT CAMBER";
    if (pokeOut > 40) {
      verdict = "AGGRESSIVE WIDEBODY";
      camber = "-3.5° + FENDER ROLL";
    } else if (pokeOut >= 18) {
      verdict = "FLUSH TRACK STANCE";
      camber = "-2.2° FRONT CAMBER";
    }
    document.getElementById("fitVerdict").textContent = verdict;
    document.getElementById("fitCamberAdvice").textContent = camber;

    const canvas = document.getElementById("fitmentCanvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    const accent = themeAccents[currentTheme] || "#d6ff3f";
    const centerX = W * 0.5;
    const centerY = H * 0.54;
    const scale = 0.65;

    // Hub mounting plane vertical line
    ctx.strokeStyle = "#4b5563";
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(centerX, 18);
    ctx.lineTo(centerX, H - 18);
    ctx.stroke();
    ctx.setLineDash([]);

    // Draw OEM Wheel Barrel Cross-Section (Ghost Grey)
    const oemWpx = oemW * 25.4 * scale;
    const oemLeft = centerX - (oemWpx / 2 - oemET * scale);
    ctx.strokeStyle = "#6b7280";
    ctx.lineWidth = 2;
    ctx.strokeRect(oemLeft, centerY - 58, oemWpx, 116);

    // Draw New APEX Wheel Barrel Cross-Section (Accent Color)
    const newWpx = newW * 25.4 * scale;
    const newLeft = centerX - (newWpx / 2 - newET * scale);
    ctx.strokeStyle = accent;
    ctx.fillStyle = "rgba(255,255,255,0.04)";
    ctx.lineWidth = 2.6;
    ctx.fillRect(newLeft, centerY - 64, newWpx, 128);
    ctx.strokeRect(newLeft, centerY - 64, newWpx, 128);

    ctx.fillStyle = "#8b908a";
    ctx.font = "700 10px Manrope, sans-serif";
    ctx.fillText("INNER STRUT SIDE", 18, 24);
    ctx.fillText("OUTER FENDER SIDE", W - 128, 24);
    ctx.fillStyle = accent;
    ctx.fillText(`NEW ${newW}J ET${newET}`, newLeft, H - 14);
  }

  function openFitmentCalculator() {
    closeSubOverlays();
    updateFitmentCalculator();
    fitmentModal.classList.add("open");
    syncBackdrop();
  }

  document.getElementById("openFitmentGuideBtn")?.addEventListener("click", openFitmentCalculator);
  document.getElementById("openFitmentStoreBtn")?.addEventListener("click", openFitmentCalculator);
  ["oemWidth", "oemOffset", "newWidth", "newOffset"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("input", updateFitmentCalculator);
  });

  // --------------------------------------------------------------------------
  // DYNO POWER & TORQUE CURVE SIMULATOR
  // --------------------------------------------------------------------------
  function renderDynoSimulator() {
    const engineSelect = document.getElementById("dynoEngineSelect");
    const canvas = document.getElementById("dynoCanvas");
    if (!engineSelect || !canvas) return;

    const [baseHpStr, baseTqStr, baseMassStr] = engineSelect.value.split("|");
    const baseHp = Number(baseHpStr) || 250;
    const baseTq = Number(baseTqStr) || 340;
    const baseMass = Number(baseMassStr) || 1380;

    const { totalHp, totalWeight } = getBuildMetrics();
    const tunedHp = baseHp + totalHp;
    const torqueGain = Math.round(totalHp * 1.18);
    const tunedTq = baseTq + torqueGain;
    const tunedMass = Math.max(850, baseMass + totalWeight);
    const pwrRatio = (tunedHp / (tunedMass / 1000)).toFixed(1);
    const estZeroHundred = Math.max(2.6, 5.6 * Math.pow((baseHp / baseMass) / (tunedHp / tunedMass), 0.72)).toFixed(1);

    document.getElementById("dynoPeakHp").textContent = `${tunedHp} WHP`;
    document.getElementById("dynoDeltaHp").textContent = `+${totalHp} WHP GAIN`;
    document.getElementById("dynoPeakTq").textContent = `${tunedTq} NM`;
    document.getElementById("dynoDeltaTq").textContent = `+${torqueGain} NM GAIN`;
    document.getElementById("dynoMass").textContent = `${tunedMass.toFixed(1)} KG`;
    document.getElementById("dynoDeltaMass").textContent = `${totalWeight > 0 ? "+" : ""}${totalWeight.toFixed(1)} KG DELTA`;
    document.getElementById("dynoPwrRatio").textContent = `${pwrRatio} WHP/T`;
    document.getElementById("dynoZeroHundred").textContent = `0–100 KM/H: ~${estZeroHundred}S`;

    const ctx = canvas.getContext("2d");
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    const padL = 56, padR = 26, padT = 24, padB = 38;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const rpms = [2000, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 7500];
    const tqShape = [0.62, 0.78, 0.92, 0.99, 1.0, 0.98, 0.94, 0.88, 0.81, 0.73, 0.64, 0.54];

    const stockTqPts = rpms.map((rpm, idx) => baseTq * tqShape[idx]);
    const stockHpPts = rpms.map((rpm, idx) => (stockTqPts[idx] * rpm) / 7023);
    const maxRawStockHp = Math.max(...stockHpPts) || 1;
    const normStockHp = stockHpPts.map(v => (v / maxRawStockHp) * baseHp);

    const tunedTqPts = rpms.map((rpm, idx) => {
      const spoolBoost = rpm >= 3200 ? 1.0 : 0.88;
      return (baseTq + torqueGain * spoolBoost) * tqShape[idx] * (rpm > 5000 ? 1.04 : 1.0);
    });
    const tunedHpRaw = rpms.map((rpm, idx) => (tunedTqPts[idx] * rpm) / 7023);
    const maxRawTunedHp = Math.max(...tunedHpRaw) || 1;
    const normTunedHp = tunedHpRaw.map(v => (v / maxRawTunedHp) * tunedHp);

    const maxY = Math.ceil(Math.max(...normTunedHp, ...tunedTqPts, 400) / 100) * 100;

    ctx.strokeStyle = "#242724";
    ctx.lineWidth = 1;
    ctx.font = "600 10px Manrope, sans-serif";
    ctx.fillStyle = "#7a7f79";

    for (let i = 0; i <= 5; i++) {
      const yVal = (maxY / 5) * i;
      const y = padT + plotH - (yVal / maxY) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(W - padR, y);
      ctx.stroke();
      ctx.fillText(Math.round(yVal).toString(), 12, y + 4);
    }

    rpms.forEach((rpm, idx) => {
      const x = padL + (idx / (rpms.length - 1)) * plotW;
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, padT + plotH);
      ctx.stroke();
      ctx.fillText(`${(rpm / 1000).toFixed(1)}k`, x - 11, H - 14);
    });

    function drawCurve(points, color, width, dashed = false) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      if (dashed) ctx.setLineDash([6, 5]);
      ctx.beginPath();
      points.forEach((val, idx) => {
        const x = padL + (idx / (points.length - 1)) * plotW;
        const y = padT + plotH - (val / maxY) * plotH;
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();
    }

    const accentColor = themeAccents[currentTheme] || "#d6ff3f";
    drawCurve(stockTqPts, "#4b5563", 2, true);
    drawCurve(normStockHp, "#6b7280", 2.2, false);
    drawCurve(tunedTqPts, "#38bdf8", 2.6, true);
    drawCurve(normTunedHp, accentColor, 3.4, false);
  }

  function openDynoModal() {
    closeSubOverlays();
    renderDynoSimulator();
    dynoModal.classList.add("open");
    syncBackdrop();
  }

  document.getElementById("openDynoHeroBtn")?.addEventListener("click", openDynoModal);
  document.getElementById("openDynoDrawerBtn")?.addEventListener("click", openDynoModal);
  document.getElementById("dynoEngineSelect")?.addEventListener("change", renderDynoSimulator);

  // --------------------------------------------------------------------------
  // SUBMITTED ORDERS / GARAGE LOG (NODE.JS BACKED)
  // --------------------------------------------------------------------------
  function renderOrdersDrawer() {
    const countEl = document.getElementById("ordersCount");
    if (countEl) countEl.textContent = ordersHistory.length;

    const listEl = document.getElementById("ordersItems");
    if (!listEl) return;

    if (ordersHistory.length === 0) {
      listEl.innerHTML = `<p class="empty-bag">${i18n[currentLang].emptyOrders}</p>`;
      return;
    }

    listEl.innerHTML = [...ordersHistory].reverse().map(order => {
      const dateStr = order.createdAt ? new Date(order.createdAt).toLocaleDateString() : "RECENT";
      const chassis = order.customer?.chassis || "CUSTOM BUILD";
      const recipient = order.customer?.name || "DRIVER";
      const itemsText = (order.items || []).map(i => `${i.qty}× ${i.name}`).join(" • ");
      return `
        <div class="order-card">
          <div class="order-card-head">
            <strong>#${order.orderCode}</strong>
            <span>${dateStr} // ${recipient}</span>
          </div>
          <div class="order-card-chassis">${chassis}</div>
          <div class="order-card-items">${itemsText}</div>
          <div class="order-card-foot">
            <strong>${formatPrice(order.totalUSD || 0)}</strong>
            <div class="order-card-actions">
              <button type="button" class="clear-bag-btn accent-outline-btn" data-reload-order="${order.orderCode}">${i18n[currentLang].reloadBuild}</button>
              <button type="button" class="clear-bag-btn" data-delete-order="${order.orderCode}">✕</button>
            </div>
          </div>
        </div>
      `;
    }).join("");
  }

  document.getElementById("openOrders")?.addEventListener("click", async () => {
    await syncWithBackend();
    renderOrdersDrawer();
    ordersDrawer.classList.add("open");
    syncBackdrop();
  });

  document.getElementById("refreshOrdersBtn")?.addEventListener("click", async () => {
    await syncWithBackend();
    renderOrdersDrawer();
    showToast("SYNCED WITH NODE API ✓");
  });

  document.getElementById("ordersItems")?.addEventListener("click", async (e) => {
    const reloadBtn = e.target.closest("[data-reload-order]");
    if (reloadBtn) {
      const code = reloadBtn.dataset.reloadOrder;
      const ord = ordersHistory.find(o => o.orderCode === code);
      if (ord && Array.isArray(ord.items)) {
        cart = ord.items.map(i => ({ id: Number(i.id), qty: Number(i.qty) || 1 }));
        Store.set(STORAGE_KEYS.cart, cart);
        if (ord.customer?.chassis) {
          buildProjectName = ord.customer.chassis;
          Store.set(STORAGE_KEYS.buildName, buildProjectName);
          if (buildNameInput) buildNameInput.value = buildProjectName;
        }
        renderCart();
        bumpBadge();
        closeSubOverlays();
        showToast(i18n[currentLang].reloadedToast);
      }
      return;
    }

    const delBtn = e.target.closest("[data-delete-order]");
    if (delBtn) {
      const code = delBtn.dataset.deleteOrder;
      try {
        await fetch(`/api/orders/${encodeURIComponent(code)}`, { method: "DELETE" });
      } catch {}
      ordersHistory = ordersHistory.filter(o => o.orderCode !== code);
      Store.set(STORAGE_KEYS.orders, ordersHistory);
      renderOrdersDrawer();
    }
  });

  // --------------------------------------------------------------------------
  // CATALOG RENDERING & FILTERING
  // --------------------------------------------------------------------------
  function getFilteredProducts() {
    const all = getAllProducts();
    const q = searchQuery.trim().toLowerCase();
    let list = all.filter(p => {
      const catMatch = currentCategory === "all" || p.cat === currentCategory;
      if (!catMatch) return false;
      const platMatch = currentPlatform === "all" || p.platforms.includes(currentPlatform);
      if (!platMatch) return false;
      if (!q) return true;
      const enText = `${p.en.name} ${p.en.type} ${p.en.desc} ${p.fitLabel} ${p.en.specs.join(" ")}`.toLowerCase();
      const ruText = `${p.ru.name} ${p.ru.type} ${p.ru.desc} ${p.fitLabel} ${p.ru.specs.join(" ")}`.toLowerCase();
      return enText.includes(q) || ruText.includes(q);
    });

    if (sortOrder === "price-asc") list = [...list].sort((a, b) => a.priceUSD - b.priceUSD);
    else if (sortOrder === "price-desc") list = [...list].sort((a, b) => b.priceUSD - a.priceUSD);
    else if (sortOrder === "hp-desc") list = [...list].sort((a, b) => (b.hpGain || 0) - (a.hpGain || 0));
    return list;
  }

  function renderProducts() {
    if (!productGrid) return;
    const allCount = getAllProducts().length;
    const items = getFilteredProducts();

    const heroSpecCount = document.getElementById("heroSpecCount");
    if (heroSpecCount) heroSpecCount.textContent = `${allCount} SPEC PARTS`;

    const filterAllBtn = document.getElementById("filterAllBtn");
    if (filterAllBtn) filterAllBtn.textContent = i18n[currentLang].fAllCount(allCount);

    const headingEl = document.getElementById("catalogHeading");
    if (headingEl) headingEl.textContent = i18n[currentLang].catalogTitle(items.length);

    const fitmentStatus = document.getElementById("fitmentStatus");
    if (fitmentStatus) fitmentStatus.textContent = i18n[currentLang].compatCount(items.length);

    document.querySelectorAll(".popup-cat-grid .cat-card").forEach(card => {
      card.classList.toggle("active-cat", card.dataset.filterJump === currentCategory);
    });

    if (items.length === 0) {
      productGrid.innerHTML = `<div class="empty-catalog">${i18n[currentLang].noResults}</div>`;
      return;
    }

    productGrid.innerHTML = items.map(p => {
      const loc = p[currentLang];
      const tagHTML = p.tagKey ? `<span class="tag">${i18n[currentLang][p.tagKey]}</span>` : "";
      const isSaved = garage.includes(p.id);
      const isCompared = compareIds.includes(p.id);
      const hpBadge = p.hpGain ? `+${p.hpGain} WHP` : "CHASSIS / AERO";
      const wtBadge = p.weightDelta ? `${p.weightDelta > 0 ? "+" : ""}${p.weightDelta} kg` : "0.0 kg";
      return `
        <article class="product" data-id="${p.id}" data-cat="${p.cat}">
          <div class="product-img" data-quick-id="${p.id}">
            <img src="${p.img}" alt="${loc.name}" loading="lazy" onerror="this.onerror=null;this.src='${fallbackPhoto(p.cat.toUpperCase())}'">
            ${tagHTML}
            <div class="card-top-actions">
              <button type="button" class="card-icon-btn ${isSaved ? "active" : ""}" data-garage-id="${p.id}" title="Save to Garage">★</button>
              <button type="button" class="card-icon-btn ${isCompared ? "active" : ""}" data-compare-id="${p.id}" title="Compare Specs">⇄</button>
            </div>
            <span class="fit-pill">${p.fitLabel} • 3D</span>
            <button type="button" class="quick" aria-label="Quick View">+</button>
          </div>
          <p class="type">${loc.type}</p>
          <h3>${loc.name}</h3>
          <div class="tele-strip">
            <span>${hpBadge}</span>
            <span>${wtBadge}</span>
          </div>
          <div class="price">
            <span>${formatPrice(p.priceUSD)}</span>
            <button type="button" class="add" data-add-id="${p.id}">${i18n[currentLang].add}</button>
          </div>
        </article>
      `;
    }).join("");
  }

  function updateCompareDock() {
    const dock = document.getElementById("compareDock");
    if (!dock) return;
    const all = getAllProducts();
    compareIds = compareIds.filter(id => all.some(p => p.id === id));
    Store.set(STORAGE_KEYS.compare, compareIds);

    if (compareIds.length === 0) {
      dock.hidden = true;
      return;
    }
    dock.hidden = false;
    document.getElementById("compareDockCount").textContent = `${compareIds.length} / 3 SELECTED`;
    const names = compareIds
      .map(id => all.find(p => p.id === id))
      .filter(Boolean)
      .map(p => p[currentLang].name);
    document.getElementById("compareDockNames").textContent = names.join("  •  ");
  }

  function renderGarage() {
    const all = getAllProducts();
    garage = garage.filter(id => all.some(p => p.id === id));
    Store.set(STORAGE_KEYS.garage, garage);

    const countEl = document.getElementById("garageCount");
    if (countEl) countEl.textContent = garage.length;

    const listEl = document.getElementById("garageItems");
    if (!listEl) return;

    if (garage.length === 0) {
      listEl.innerHTML = `<p class="empty-bag">${i18n[currentLang].emptyGarage}</p>`;
      return;
    }

    listEl.innerHTML = garage.map(id => {
      const prod = all.find(p => p.id === id);
      if (!prod) return "";
      const name = prod[currentLang].name;
      return `
        <div class="cart-item">
          <img src="${prod.img}" alt="${name}">
          <div>
            <h4>${name}</h4>
            <span>${formatPrice(prod.priceUSD)}</span>
          </div>
          <div class="qty-ctrl">
            <button type="button" data-garage-add="${prod.id}" title="Add to Build Bag">+</button>
            <button type="button" data-garage-remove="${prod.id}" title="Remove">✕</button>
          </div>
        </div>
      `;
    }).join("");
  }

  function updateUI() {
    document.documentElement.lang = currentLang;
    document.documentElement.setAttribute("data-theme", currentTheme);

    const accentHex = themeAccents[currentTheme] || "#d6ff3f";
    if (viewer3D) viewer3D.setAccentColor(accentHex);
    if (heroViewer3D) heroViewer3D.setAccentColor(accentHex);

    document.querySelectorAll(".theme-dot").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.theme === currentTheme);
    });

    document.querySelectorAll(".lang").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.lang === currentLang);
    });

    document.querySelectorAll(".curr").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.curr === currentCurrency);
    });

    document.querySelectorAll("[data-i18n]").forEach(el => {
      const key = el.dataset.i18n;
      if (typeof i18n[currentLang][key] === "string") {
        el.innerHTML = i18n[currentLang][key];
      }
    });

    if (searchInput) searchInput.placeholder = i18n[currentLang].searchPlaceholder;

    const annShipping = document.getElementById("annShipping");
    if (annShipping) annShipping.textContent = i18n[currentLang].annShip(formatPrice(250));

    renderProducts();
    renderCart();
    renderGarage();
    renderOrdersDrawer();
    updateCompareDock();

    if (quickModal && quickModal.classList.contains("open") && activeModalProductId) {
      openQuickView(activeModalProductId, false);
    }
    if (presetsModal && presetsModal.classList.contains("open")) {
      renderPresetsModal();
    }
    if (fitmentModal && fitmentModal.classList.contains("open")) {
      updateFitmentCalculator();
    }
    if (dynoModal && dynoModal.classList.contains("open")) {
      renderDynoSimulator();
    }
    if (compareModal && compareModal.classList.contains("open")) {
      renderCompareModal();
    }
    if (checkoutModal && checkoutModal.classList.contains("open")) {
      populateCheckoutModal();
    }
  }

  if (productGrid) {
    productGrid.addEventListener("click", (e) => {
      const addBtn = e.target.closest("[data-add-id]");
      if (addBtn) {
        e.stopPropagation();
        addToCart(Number(addBtn.dataset.addId));
        return;
      }
      const garBtn = e.target.closest("[data-garage-id]");
      if (garBtn) {
        e.stopPropagation();
        toggleGarage(Number(garBtn.dataset.garageId));
        return;
      }
      const cmpBtn = e.target.closest("[data-compare-id]");
      if (cmpBtn) {
        e.stopPropagation();
        toggleCompare(Number(cmpBtn.dataset.compareId));
        return;
      }
      const quickArea = e.target.closest("[data-quick-id]");
      if (quickArea) {
        openQuickView(Number(quickArea.dataset.quickId), true);
      }
    });
  }

  document.querySelectorAll(".theme-dot").forEach(btn => {
    btn.addEventListener("click", () => {
      currentTheme = btn.dataset.theme;
      Store.set(STORAGE_KEYS.theme, currentTheme);
      updateUI();
    });
  });

  document.querySelectorAll(".lang").forEach(btn => {
    btn.addEventListener("click", () => {
      currentLang = btn.dataset.lang;
      Store.set(STORAGE_KEYS.lang, currentLang);
      updateUI();
    });
  });

  document.querySelectorAll(".curr").forEach(btn => {
    btn.addEventListener("click", () => {
      currentCurrency = btn.dataset.curr;
      Store.set(STORAGE_KEYS.curr, currentCurrency);
      updateUI();
    });
  });

  const filterButtons = document.querySelectorAll(".filter");
  function filterCatalog(category) {
    currentCategory = category;
    filterButtons.forEach(btn => {
      btn.classList.toggle("active", btn.dataset.filter === category);
    });
    renderProducts();
  }

  filterButtons.forEach(btn => {
    btn.addEventListener("click", () => filterCatalog(btn.dataset.filter));
  });

  document.querySelectorAll("[data-filter-jump]").forEach(cardBtn => {
    cardBtn.addEventListener("click", () => {
      const targetCat = cardBtn.dataset.filterJump;
      filterCatalog(currentCategory === targetCat ? "all" : targetCat);
    });
  });

  if (platformSelect) {
    platformSelect.addEventListener("change", () => {
      currentPlatform = platformSelect.value;
      renderProducts();
    });
  }

  const resetBtn = document.getElementById("resetFilterBtn");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      searchQuery = "";
      if (searchInput) searchInput.value = "";
      if (clearSearchBtn) clearSearchBtn.hidden = true;
      sortOrder = "default";
      if (sortSelect) sortSelect.value = "default";
      currentPlatform = "all";
      if (platformSelect) platformSelect.value = "all";
      filterCatalog("all");
    });
  }

  if (searchInput) {
    searchInput.addEventListener("input", () => {
      searchQuery = searchInput.value;
      if (clearSearchBtn) clearSearchBtn.hidden = searchQuery.length === 0;
      renderProducts();
    });
  }

  if (clearSearchBtn) {
    clearSearchBtn.addEventListener("click", () => {
      searchQuery = "";
      searchInput.value = "";
      clearSearchBtn.hidden = true;
      renderProducts();
      searchInput.focus();
    });
  }

  if (sortSelect) {
    sortSelect.addEventListener("change", () => {
      sortOrder = sortSelect.value;
      renderProducts();
    });
  }

  function openQuickView(id, resetViewMode = true) {
    const product = getAllProducts().find(p => p.id === Number(id));
    if (!product) return;
    activeModalProductId = product.id;

    const loc = product[currentLang];
    modalImg.src = product.img;
    modalImg.onerror = () => { modalImg.src = fallbackPhoto(product.cat.toUpperCase()); };
    document.getElementById("modalType").textContent = loc.type;
    document.getElementById("modalSku").textContent = `SKU // APX-${String(product.id).padStart(3, "0")}`;
    document.getElementById("modalTitle").textContent = loc.name;
    document.getElementById("modalFitment").textContent = `FITMENT // ${product.fitLabel}`;
    document.getElementById("modalTelemetry").textContent =
      `+${product.hpGain || 0} WHP  |  ${product.weightDelta > 0 ? "+" : ""}${product.weightDelta || 0} KG`;
    document.getElementById("modalPrice").textContent = formatPrice(product.priceUSD);
    document.getElementById("modalDesc").textContent = loc.desc;
    document.getElementById("modalSpecs").innerHTML = loc.specs.map(s => `<li>${s}</li>`).join("");

    // Populate Install & Torque Telemetry tab
    const installMeta = {
      performance: { time: "2.5 – 4.0 HRS", diff: "LEVEL 3 // LIFT RECOMMENDED", torque: "85 NM FLANGE / 110 NM CALIPER", ecu: product.hpGain > 20 ? "STAGE 2 ECU MAP REQUIRED" : "PLUG & PLAY / NO TUNE REQ" },
      wheels: { time: "45 MINS", diff: "LEVEL 1 // GARAGE JACK", torque: "120 NM STAR PATTERN", ecu: "TPMS AUTO-RELEARN" },
      exterior: { time: "1.5 – 2.5 HRS", diff: "LEVEL 2 // 2-PERSON ALIGNMENT", torque: "18 NM M6 STAINLESS HARDWARE", ecu: "NONE // AERO BALANCE CHECK" },
      interior: { time: "1.0 – 2.0 HRS", diff: "LEVEL 2 // TORX & SPLINE SET", torque: "45 NM STEERING HUB NUT", ecu: "OBD2 / CAN-BUS AUTO SYNC" }
    }[product.cat] || { time: "1.5 HRS", diff: "LEVEL 2 // BOLT-ON", torque: "OEM SPEC TORQUE", ecu: "NONE" };

    document.getElementById("modalInstallGrid").innerHTML = `
      <div class="inst-card"><span>ESTIMATED INSTALL</span><strong>${installMeta.time}</strong></div>
      <div class="inst-card"><span>COMPLEXITY</span><strong>${installMeta.diff}</strong></div>
      <div class="inst-card"><span>TORQUE SPEC</span><strong>${installMeta.torque}</strong></div>
      <div class="inst-card"><span>CALIBRATION / ECU</span><strong>${installMeta.ecu}</strong></div>
    `;

    const modalSaveBtn = document.getElementById("modalSaveBtn");
    if (modalSaveBtn) modalSaveBtn.classList.toggle("active", garage.includes(product.id));

    const modalCompareBtn = document.getElementById("modalCompareBtn");
    if (modalCompareBtn) modalCompareBtn.classList.toggle("active", compareIds.includes(product.id));

    quickModal.classList.add("open");
    syncBackdrop();

    if (resetViewMode) {
      setQuickViewMode("2d");
    }
  }

  document.getElementById("modalAddBtn")?.addEventListener("click", () => {
    if (activeModalProductId) {
      addToCart(activeModalProductId);
      closeSubOverlays();
    }
  });

  document.getElementById("modalSaveBtn")?.addEventListener("click", () => {
    if (activeModalProductId) {
      toggleGarage(activeModalProductId);
      document.getElementById("modalSaveBtn").classList.toggle("active", garage.includes(activeModalProductId));
    }
  });

  document.getElementById("modalCompareBtn")?.addEventListener("click", () => {
    if (activeModalProductId) {
      toggleCompare(activeModalProductId);
      document.getElementById("modalCompareBtn").classList.toggle("active", compareIds.includes(activeModalProductId));
    }
  });

  function toggleGarage(id) {
    const numId = Number(id);
    if (garage.includes(numId)) {
      garage = garage.filter(x => x !== numId);
      showToast(i18n[currentLang].removedGarageToast);
    } else {
      garage.push(numId);
      showToast(i18n[currentLang].savedToast);
    }
    Store.set(STORAGE_KEYS.garage, garage);
    renderProducts();
    renderGarage();
  }

  document.getElementById("openGarage")?.addEventListener("click", () => {
    renderGarage();
    garageDrawer.classList.add("open");
    syncBackdrop();
  });

  document.getElementById("garageItems")?.addEventListener("click", (e) => {
    const addBtn = e.target.closest("[data-garage-add]");
    if (addBtn) {
      addToCart(Number(addBtn.dataset.garageAdd));
      return;
    }
    const remBtn = e.target.closest("[data-garage-remove]");
    if (remBtn) {
      toggleGarage(Number(remBtn.dataset.garageRemove));
    }
  });

  document.getElementById("moveAllToBagBtn")?.addEventListener("click", () => {
    if (garage.length === 0) return;
    garage.forEach(id => {
      const existing = cart.find(item => item.id === id);
      if (existing) existing.qty += 1;
      else cart.push({ id, qty: 1 });
    });
    Store.set(STORAGE_KEYS.cart, cart);
    renderCart();
    bumpBadge();
    closeSubOverlays();
    showToast(i18n[currentLang].addedToast);
  });

  function toggleCompare(id) {
    const numId = Number(id);
    if (compareIds.includes(numId)) {
      compareIds = compareIds.filter(x => x !== numId);
    } else {
      if (compareIds.length >= 3) {
        showToast(i18n[currentLang].compareLimitToast);
        return;
      }
      compareIds.push(numId);
    }
    Store.set(STORAGE_KEYS.compare, compareIds);
    renderProducts();
    updateCompareDock();
  }

  document.getElementById("clearCompareBtn")?.addEventListener("click", () => {
    compareIds = [];
    Store.set(STORAGE_KEYS.compare, compareIds);
    renderProducts();
    updateCompareDock();
  });

  function renderCompareModal() {
    const wrap = document.getElementById("compareTableWrap");
    const all = getAllProducts();
    const cols = compareIds.map(id => all.find(p => p.id === id)).filter(Boolean);
    if (cols.length === 0) return;

    wrap.innerHTML = `
      <table class="cmp-table">
        <tr>
          <th>COMPONENT</th>
          ${cols.map(p => `
            <td>
              <img class="cmp-img" src="${p.img}" alt="${p[currentLang].name}">
              <h4 class="cmp-title">${p[currentLang].name}</h4>
              <span class="cmp-price">${formatPrice(p.priceUSD)}</span>
            </td>
          `).join("")}
        </tr>
        <tr>
          <th>FITMENT</th>
          ${cols.map(p => `<td>${p.fitLabel}</td>`).join("")}
        </tr>
        <tr>
          <th>POWER GAIN</th>
          ${cols.map(p => `<td>+${p.hpGain || 0} WHP</td>`).join("")}
        </tr>
        <tr>
          <th>WEIGHT DELTA</th>
          ${cols.map(p => `<td>${p.weightDelta > 0 ? "+" : ""}${p.weightDelta || 0} kg</td>`).join("")}
        </tr>
        <tr>
          <th>SPECS</th>
          ${cols.map(p => `<td>${p[currentLang].specs.join("<br>")}</td>`).join("")}
        </tr>
        <tr>
          <th>ACTION</th>
          ${cols.map(p => `<td><button type="button" class="primary compact-btn" data-cmp-add="${p.id}">${i18n[currentLang].add}</button></td>`).join("")}
        </tr>
      </table>
    `;
  }

  document.getElementById("openCompareBtn")?.addEventListener("click", () => {
    if (compareIds.length === 0) return;
    renderCompareModal();
    compareModal.classList.add("open");
    syncBackdrop();
  });

  document.getElementById("compareTableWrap")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cmp-add]");
    if (btn) addToCart(Number(btn.dataset.cmpAdd));
  });

  function addToCart(id) {
    const numId = Number(id);
    const existing = cart.find(item => item.id === numId);
    if (existing) existing.qty += 1;
    else cart.push({ id: numId, qty: 1 });

    Store.set(STORAGE_KEYS.cart, cart);
    renderCart();
    bumpBadge();
    showToast(i18n[currentLang].addedToast);
  }

  function updateQty(id, delta) {
    const numId = Number(id);
    const item = cart.find(i => i.id === numId);
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) cart = cart.filter(i => i.id !== numId);
    Store.set(STORAGE_KEYS.cart, cart);
    renderCart();
  }

  const cartItemsEl = document.getElementById("cartItems");
  cartItemsEl.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-qty-id]");
    if (btn) updateQty(Number(btn.dataset.qtyId), Number(btn.dataset.delta));
  });

  document.getElementById("clearCartBtn")?.addEventListener("click", () => {
    if (cart.length === 0) return;
    cart = [];
    Store.set(STORAGE_KEYS.cart, cart);
    renderCart();
    showToast(i18n[currentLang].clearedToast);
  });

  if (buildNameInput) {
    buildNameInput.addEventListener("input", () => {
      buildProjectName = buildNameInput.value;
      Store.set(STORAGE_KEYS.buildName, buildProjectName);
    });
  }

  const promoRates = {
    STAGE1: { pct: 0.10, label: "10% STAGE-1 BUILD DISCOUNT" },
    TRACK15: { pct: 0.15, label: "15% TRACK SPEC DISCOUNT" },
    APEX20: { pct: 0.20, label: "20% VIP GARAGE DISCOUNT" }
  };

  document.getElementById("applyPromoBtn")?.addEventListener("click", () => {
    const code = (promoInput.value || "").trim().toUpperCase();
    if (!code) {
      activePromoCode = "";
      Store.set(STORAGE_KEYS.promo, "");
      renderCart();
      return;
    }
    if (promoRates[code]) {
      activePromoCode = code;
      Store.set(STORAGE_KEYS.promo, code);
      renderCart();
    } else {
      document.getElementById("promoStatus").textContent = "INVALID CODE — TRY STAGE1 OR TRACK15";
    }
  });

  function getBuildMetrics() {
    const all = getAllProducts();
    let subUSD = 0;
    let totalHp = 0;
    let totalWeight = 0;

    cart.forEach(item => {
      const prod = all.find(p => p.id === item.id);
      if (!prod) return;
      subUSD += prod.priceUSD * item.qty;
      totalHp += (prod.hpGain || 0) * item.qty;
      totalWeight += (prod.weightDelta || 0) * item.qty;
    });

    const promoObj = promoRates[activePromoCode];
    const discountUSD = promoObj ? subUSD * promoObj.pct : 0;
    const finalUSD = Math.max(0, subUSD - discountUSD);

    return { subUSD, discountUSD, finalUSD, totalHp, totalWeight, promoObj };
  }

  function renderCart() {
    const all = getAllProducts();
    cart = cart.filter(item => all.some(p => p.id === item.id));
    Store.set(STORAGE_KEYS.cart, cart);

    const totalCount = cart.reduce((sum, item) => sum + item.qty, 0);
    const { finalUSD, totalHp, totalWeight, promoObj } = getBuildMetrics();

    document.getElementById("cartCount").textContent = totalCount;
    document.getElementById("totalLabel").textContent = i18n[currentLang].totalLabel(currentCurrency);
    document.getElementById("cartTotal").textContent = formatPrice(finalUSD);

    document.getElementById("buildHpGain").textContent = `+${totalHp} WHP`;
    document.getElementById("buildWeightDelta").textContent = `${totalWeight > 0 ? "+" : ""}${totalWeight.toFixed(1)} KG`;

    const heroHudHp = document.getElementById("heroHudHp");
    const heroHudWeight = document.getElementById("heroHudWeight");
    const heroHudValue = document.getElementById("heroHudValue");
    if (heroHudHp) heroHudHp.textContent = `+${totalHp} WHP`;
    if (heroHudWeight) heroHudWeight.textContent = `${totalWeight > 0 ? "+" : ""}${totalWeight.toFixed(1)} KG`;
    if (heroHudValue) heroHudValue.textContent = formatPrice(finalUSD);

    const promoStatus = document.getElementById("promoStatus");
    if (promoStatus) {
      promoStatus.textContent = promoObj ? `✓ ${activePromoCode}: ${promoObj.label}` : "";
    }

    const freeThresholdUSD = 250;
    const pct = Math.min(100, (finalUSD / freeThresholdUSD) * 100);
    document.getElementById("shippingFill").style.width = `${pct}%`;
    document.getElementById("shippingText").textContent = finalUSD >= freeThresholdUSD
      ? i18n[currentLang].freeShipUnlocked
      : i18n[currentLang].freeShipAway(formatPrice(freeThresholdUSD - finalUSD));

    if (cart.length === 0) {
      cartItemsEl.innerHTML = `<p class="empty-bag">${i18n[currentLang].emptyBag}</p>`;
      return;
    }

    cartItemsEl.innerHTML = cart.map(item => {
      const prod = all.find(p => p.id === item.id);
      if (!prod) return "";
      const name = prod[currentLang].name;
      return `
        <div class="cart-item">
          <img src="${prod.img}" alt="${name}">
          <div>
            <h4>${name}</h4>
            <span>${formatPrice(prod.priceUSD * item.qty)}</span>
          </div>
          <div class="qty-ctrl">
            <button type="button" data-qty-id="${prod.id}" data-delta="-1">−</button>
            <b>${item.qty}</b>
            <button type="button" data-qty-id="${prod.id}" data-delta="1">+</button>
          </div>
        </div>
      `;
    }).join("");
  }

  document.getElementById("exportSpecBtn")?.addEventListener("click", () => {
    if (cart.length === 0) return;
    const all = getAllProducts();
    const { subUSD, discountUSD, finalUSD, totalHp, totalWeight } = getBuildMetrics();
    const title = buildProjectName.trim() || "UNTITLED APEX BUILD";

    const lines = [
      `# APEX//MOTION BUILD MANIFEST — ${title}`,
      `Date: ${new Date().toISOString().split("T")[0]}`,
      `Currency: ${currentCurrency}`,
      `Estimated Power Gain: +${totalHp} WHP`,
      `Net Weight Delta: ${totalWeight > 0 ? "+" : ""}${totalWeight.toFixed(1)} kg`,
      ``,
      `## SELECTED HARDWARE`,
      ...cart.map(item => {
        const p = all.find(x => x.id === item.id);
        return `- [${item.qty}x] ${p ? p[currentLang].name : "Part"} (${p ? p.fitLabel : ""}) — ${p ? formatPrice(p.priceUSD * item.qty) : ""}`;
      }),
      ``,
      `Subtotal: ${formatPrice(subUSD)}`,
      discountUSD > 0 ? `Promo (${activePromoCode}): -${formatPrice(discountUSD)}` : null,
      `Total Build Cost: ${formatPrice(finalUSD)}`
    ].filter(Boolean).join("\n");

    const blob = new Blob([lines], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-spec.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(i18n[currentLang].exportedToast);
  });

  function populateCheckoutModal() {
    const all = getAllProducts();
    const { subUSD, discountUSD, finalUSD } = getBuildMetrics();
    const shipUSD = finalUSD >= 250 ? 0 : 35;

    document.getElementById("checkoutList").innerHTML = cart.map(item => {
      const p = all.find(x => x.id === item.id);
      if (!p) return "";
      return `
        <div class="chk-row">
          <span>${item.qty}× ${p[currentLang].name}</span>
          <strong>${formatPrice(p.priceUSD * item.qty)}</strong>
        </div>
      `;
    }).join("");

    document.getElementById("chkSub").textContent = formatPrice(subUSD);
    const discRow = document.getElementById("chkDiscountRow");
    if (discountUSD > 0) {
      discRow.hidden = false;
      document.getElementById("chkDiscount").textContent = `-${formatPrice(discountUSD)}`;
    } else {
      discRow.hidden = true;
    }

    document.getElementById("chkShip").textContent = shipUSD === 0 ? i18n[currentLang].chkFree : formatPrice(shipUSD);
    document.getElementById("chkGrand").textContent = formatPrice(finalUSD + shipUSD);

    const chassisInput = document.getElementById("custChassis");
    if (chassisInput && buildProjectName && !chassisInput.value) {
      chassisInput.value = buildProjectName;
    }
  }

  document.getElementById("checkoutBtn")?.addEventListener("click", () => {
    if (cart.length === 0) return;
    const ackBox = document.getElementById("chkWarnAck");
    if (ackBox) ackBox.checked = false;
    populateCheckoutModal();
    cartDrawer.classList.remove("open");
    checkoutModal.classList.add("open");
    syncBackdrop();
    showToast(dict[currentLang].checkoutWarnToast);
    const warnEl = document.getElementById("checkoutWarningBox");
    if (warnEl) {
      warnEl.classList.remove("pulse-warn");
      void warnEl.offsetWidth;
      warnEl.classList.add("pulse-warn");
    }
  });

  document.getElementById("checkoutForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const all = getAllProducts();
    const { finalUSD, totalHp, totalWeight } = getBuildMetrics();
    const shipUSD = finalUSD >= 250 ? 0 : 35;

    const orderPayload = {
      customer: {
        name: document.getElementById("custName").value.trim(),
        chassis: document.getElementById("custChassis").value.trim() || buildProjectName || "CUSTOM BUILD",
        address: document.getElementById("custAddress").value.trim(),
        contact: document.getElementById("custContact").value.trim()
      },
      currency: currentCurrency,
      totalUSD: finalUSD + shipUSD,
      telemetry: { totalHp, totalWeight },
      items: cart.map(item => {
        const p = all.find(x => x.id === item.id);
        return { id: item.id, name: p ? p.en.name : "Part", qty: item.qty, priceUSD: p ? p.priceUSD : 0 };
      })
    };

    let savedOrder = {
      orderCode: "APX-" + Math.floor(10000 + Math.random() * 90000),
      ...orderPayload,
      createdAt: new Date().toISOString()
    };

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(orderPayload)
      });
      if (res.ok) {
        savedOrder = await res.json();
      }
    } catch {}

    ordersHistory.push(savedOrder);
    Store.set(STORAGE_KEYS.orders, ordersHistory);
    renderOrdersDrawer();

    cart = [];
    Store.set(STORAGE_KEYS.cart, cart);
    renderCart();
    e.target.reset();
    closeSubOverlays();
    showToast(i18n[currentLang].orderConfirmed(savedOrder.orderCode));
  });

  document.getElementById("openCart")?.addEventListener("click", () => {
    cartDrawer.classList.add("open");
    syncBackdrop();
  });

  function bumpBadge() {
    const badge = document.getElementById("cartCount");
    badge.classList.add("bump");
    setTimeout(() => badge.classList.remove("bump"), 250);
  }

  let toastTimer;
  function showToast(text) {
    toastEl.textContent = text;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
  }

  await syncWithBackend();
  updateUI();
}

init();
