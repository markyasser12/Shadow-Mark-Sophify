"use strict";

const STORAGE_CART_KEY = "shadow_mark_cart_v1";
const STORAGE_MARKED_KEY = "shadow_mark_marked_v1";
const STORAGE_RECENT_KEY = "shadow_mark_recent_v1";
const STORAGE_CURRENCY_KEY = "shadow_mark_currency_v1";
const STORAGE_PROMO_KEY = "shadow_mark_promo_v1";
const STORAGE_ORDERS_KEY = "shadow_mark_orders_v1";

const CURRENCIES = {
  USD: { rate: 1, symbol: "$", suffix: "", decimals: 2 },
  EGP: { rate: 49.5, symbol: "", suffix: " EGP", decimals: 0 },
  INR: { rate: 84.5, symbol: "₹", suffix: "", decimals: 0 },
  UAH: { rate: 41.5, symbol: "", suffix: " ₴", decimals: 0 }
};

let currentCurrency = localStorage.getItem(STORAGE_CURRENCY_KEY) || "USD";
if (!CURRENCIES[currentCurrency]) currentCurrency = "USD";

let games = [];
let categories = [];
let cat = "All";
let term = "";
let sortBy = "default";
let quickFilter = "all";
let onlyMarked = false;
let cart = Array.isArray(loadStorage(STORAGE_CART_KEY, [])) ? loadStorage(STORAGE_CART_KEY, []) : [];
let marked = loadStorage(STORAGE_MARKED_KEY, {});
let recentIds = loadStorage(STORAGE_RECENT_KEY, []);
if (!Array.isArray(recentIds)) recentIds = [];
let compareIds = [];
let modalShotList = [];
let screenshotViewerIndex = 0;
let activeModalGameId = null;
let spotlightGames = [];
let spotlightIndex = 0;
let spotlightTimer = null;

// =====================================
// FULL BILINGUAL ENGINE (100% AR / EN)
// =====================================
const STORAGE_LANG_KEY = "shadow_mark_lang_v1";
let currentLang = localStorage.getItem(STORAGE_LANG_KEY) || "en";

const DESC_AR_CACHE_KEY = "shadow_mark_desc_ar_v1";
let descArCache = loadStorage(DESC_AR_CACHE_KEY, {});

function getLocalArabicDesc(game) {
  if (!game) return "";
  return String(game.description_ar || game.descriptionAr || game.desc_ar || descArCache[String(game.id)] || "").trim();
}

async function translateTextToArabic(text) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean || currentLang !== "ar") return clean;
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ar&dt=t&q=${encodeURIComponent(clean)}`;
    const res = await fetch(url);
    if (!res.ok) return clean;
    const data = await res.json();
    if (Array.isArray(data) && Array.isArray(data[0])) {
      const translated = data[0].map(part => (Array.isArray(part) ? part[0] : "")).join("").trim();
      return translated || clean;
    }
  } catch {}
  return clean;
}


const DICT = {
  en: {
    dir: "ltr",
    toggleLabel: "عربي",
    searchPlaceholder: "Search games...",
    tagline: "Find your next world. Enter the dark.",
    exploreCta: "EXPLORE GAMES",
    hint: "MOVE YOUR POINTER TO REVEAL THE LIGHT",
    ticker: "NEW DROPS ★ WEEKEND SALE UP TO 70% OFF ★ MARK YOUR FAVORITES ★ PLAY IN THE DARK ★ ",
    spotlightTag: "★ FEATURED SPOTLIGHT DEAL",
    endsIn: "ENDS IN",
    dayUnit: "D",
    hourUnit: "H",
    minUnit: "M",
    secUnit: "S",
    recentTitle: "↺ RECENTLY VIEWED",
    clearHistory: "CLEAR HISTORY",
    collectionHeading: "THE COLLECTION",
    collectionSub: "Choose your next adventure.",
    sortLabel: "SORT BY",
    sortOptions: {
      "default": "Featured",
      "discount": "Highest Discount",
      "price-asc": "Price: Low to High",
      "price-desc": "Price: High to Low",
      "name-asc": "Name: A – Z"
    },
    qfLabel: "QUICK DEALS:",
    qfPills: {
      "all": "ALL DEALS",
      "under10": "UNDER $10",
      "under20": "UNDER $20",
      "disc50": "50%+ OFF",
      "free": "FREE TO PLAY"
    },
    freeLabel: "FREE",
    addToCart: "ADD TO CART",
    added: "ADDED",
    detailsBtn: "DETAILS ↗",
    viewDetailsBtn: "VIEW DETAILS ↗",
    moreBtn: "MORE ▾",
    lessBtn: "LESS ▴",
    markedBtn: n => `★ Marked (${n})`,
    cartBtn: n => `Cart (${n})`,
    gamesCount: n => `${n} ${n === 1 ? "GAME" : "GAMES"}`,
    noGamesFiltered: "No games found. Try another category or filter.",
    noGamesYet: "No games available yet. New games coming soon.",
    loadingGames: "Loading games...",
    cartHeading: "YOUR CART",
    cartEmpty: "Your cart is empty. Add a game to get started.",
    cartTotalLabel: "Total",
    checkout: "CONTINUE",
    checkoutNote: "Order request — we confirm payment with you, then deliver your game manually.",
    confirmOrderLabel: "I confirm the order details, region and account type are correct. Digital orders are final after completion.",
    freeShippingLabel: "Delivered by our team after payment",
    regionLabel: "COUNTRY / REGION",
    regionEgypt: "Egypt 🇪🇬",
    accountLabel: "ACCOUNT TYPE",
    yourAccount: "Your Account",
    newAccount: "New Account",
    orderCreated: (ord, tot) => `Order #${ord} created. Total: ${tot}. Digital delivery: 1 min to 4 hours (no shipping). Demo only.`,
    deliveryLabel: "DIGITAL DELIVERY (NO SHIPPING)",
    deliveryWindowVal: "UP TO 4 HOURS",
    cartSugTitle: "CROSS-CATEGORY PICKS",
    refreshSugBtn: "SHUFFLE",
    noMoreSuggestions: "No extra suggestions right now.",
    paymentPrefLabel: "PAYMENT METHOD",
    payVodafoneCash: "Vodafone Cash / E-Wallet",
    payInstaPay: "InstaPay",
    payCard: "Bank Card (Visa / Mastercard)",
    payWallet: "Store Digital Wallet",
    promoPlaceholder: "PROMO CODE (E.G. SHADOW10)",
    applyPromoBtn: "APPLY",
    discountLabel: "PROMO DISCOUNT",
    promoInvalid: "Invalid promo code. Try SHADOW10, VIP15, MARK20, or SAVE25.",
    promoApplied: (code, pct) => `Applied ${code} (-${pct}% off).`,
    addedToCartSub: p => `Added to cart • ${p}`,
    viewCart: "VIEW CART",
    modalKicker: "STEAM DATABASE OVERVIEW",
    watchTrailer: "WATCH TRAILER",
    closeTrailer: "CLOSE TRAILER",
    trailerFallbackMsg: "Steam restricts direct external playback for this age-rated trailer. Open it directly on Steam Store:",
    watchOnSteam: "▶ WATCH TRAILER ON STEAM ↗",
    readMore: "READ MORE +",
    showLess: "SHOW LESS −",
    galleryTitle: "PHOTO FROM GAME",
    photosUnavailable: "PHOTOS UNAVAILABLE",
    noPreview: "NO PREVIEW",
    specialOffer: "SPECIAL OFFER",
    standardEdition: "STANDARD EDITION",
    historicalLow: p => `STEAMDB HISTORICAL LOW (${p})`,
    lowestRecorded: p => `LOWEST RECORDED: ${p}`,
    deepDiscount: d => `DEEP DISCOUNT -${d}%`,
    dlcTitle: "AVAILABLE DLCS & EXPANSIONS",
    freeDlc: "FREE DLC",
    addonDlc: "ADD-ON / DLC",
    specTitle: "SYSTEM REQUIREMENTS",
    minimum: "MINIMUM",
    recommended: "RECOMMENDED",
    specsUnavailable: "Specifications are not available.",
    relatedTitle: "SIMILAR GAMES YOU MAY LIKE",
    inGameNow: "IN-GAME NOW",
    peak24h: "24H PEAK",
    loadingPlayers: "LOADING LIVE PLAYERS...",
    reviewsWord: "REVIEWS",
    metacritic: "METACRITIC",
    arabicSupported: "ARABIC SUPPORTED",
    metaDev: "DEVELOPER",
    metaPub: "PUBLISHER",
    metaRel: "RELEASE DATE",
    metaPlat: "PLATFORMS",
    metaDisk: "DISK SPACE",
    metaLang: "LANGUAGES",
    compareBtn: n => `COMPARE (${n}/3)`,
    clearBtn: "CLEAR",
    compareKicker: "HEAD-TO-HEAD SPECS & PRICING",
    compareTitle: "COMPARE GAMES",
    cmpFeature: "FEATURE",
    cmpPrice: "PRICE",
    cmpDiscount: "DISCOUNT",
    cmpGenres: "GENRES",
    cmpDev: "DEVELOPER",
    cmpRel: "RELEASE DATE",
    cmpGpu: "MIN GRAPHICS",
    cmpRam: "MIN MEMORY",
    cmpStorage: "STORAGE",
    cmpAction: "ACTION",
    cmpBest: " ★ BEST",
    footerCopy: "© 2026 Shadow Mark. All rights reserved."
  },
  ar: {
    dir: "rtl",
    toggleLabel: "EN",
    searchPlaceholder: "ابحث عن لعبة...",
    tagline: "اكتشف عالمك القادم. ادخل الظلام.",
    exploreCta: "تصفح الألعاب",
    hint: "حرّك المؤشر لإظهار الإضاءة",
    ticker: "أحدث الألعاب ★ تخفيضات نهاية الأسبوع تصل إلى 70% ★ احفظ ألعابك المفضلة ★ العب في الظلام ★ ",
    spotlightTag: "★ العرض المميز اليوم",
    endsIn: "ينتهي خلال",
    dayUnit: "ي",
    hourUnit: "س",
    minUnit: "د",
    secUnit: "ث",
    recentTitle: "↺ شاهدته مؤخراً",
    clearHistory: "مسح السجل",
    collectionHeading: "مكتبة الألعاب",
    collectionSub: "اختر مغامرتك القادمة.",
    sortLabel: "ترتيب حسب",
    sortOptions: {
      "default": "المميزة",
      "discount": "أعلى خصم",
      "price-asc": "السعر: من الأقل للأعلى",
      "price-desc": "السعر: من الأعلى للأقل",
      "name-asc": "الاسم: أ – ي"
    },
    qfLabel: "عروض سريعة:",
    qfPills: {
      "all": "كل العروض",
      "under10": "أقل من 10$",
      "under20": "أقل من 20$",
      "disc50": "خصم 50%+",
      "free": "مجانية"
    },
    freeLabel: "مجاني",
    addToCart: "أضف للسلة",
    added: "تمت الإضافة",
    detailsBtn: "التفاصيل ↗",
    viewDetailsBtn: "عرض التفاصيل ↗",
    moreBtn: "المزيد ▾",
    lessBtn: "أقل ▴",
    markedBtn: n => `★ المفضلة (${n})`,
    cartBtn: n => `السلة (${n})`,
    gamesCount: n => `${n} ${n === 1 ? "لعبة" : "ألعاب"}`,
    noGamesFiltered: "لم يتم العثور على ألعاب. جرّب تصنيفاً أو فلتر آخر.",
    noGamesYet: "لا توجد ألعاب متاحة حالياً. ألعاب جديدة قريباً.",
    loadingGames: "جاري تحميل الألعاب...",
    cartHeading: "سلة المشتريات",
    cartEmpty: "سلة المشتريات فارغة. أضف لعبة للبدء.",
    cartTotalLabel: "الإجمالي",
    checkout: "إتمام الطلب",
    checkoutNote: "طلب شراء — سنؤكد الدفع معك ثم نسلّم لك اللعبة يدويًا.",
    confirmOrderLabel: "أؤكد صحة بيانات الطلب والريجون ونوع الحساب. الطلبات الرقمية نهائية بعد إتمامها.",
    freeShippingLabel: "تسليم يدوي بعد تأكيد الدفع",
    regionLabel: "الدولة / المنطقة",
    regionEgypt: "مصر 🇪🇬",
    accountLabel: "نوع الحساب",
    yourAccount: "على حسابك",
    newAccount: "حساب جديد",
    orderCreated: (ord, tot) => `تم إنشاء الطلب #${ord}. الإجمالي: ${tot}. التسليم رقمي حتى 4 ساعات (بدون شحن). (نسخة تجريبية).`,
    deliveryLabel: "تسليم رقمي (بدون شحن)",
    deliveryWindowVal: "حتى 4 ساعات",
    cartSugTitle: "مقترحات من فئات مختلفة",
    refreshSugBtn: "تغيير",
    noMoreSuggestions: "لا توجد مقترحات إضافية حالياً.",
    paymentPrefLabel: "طريقة الدفع",
    payVodafoneCash: "فودافون كاش / محفظة إلكترونية",
    payInstaPay: "إنستا باي (InstaPay)",
    payCard: "بطاقة بنكية (Visa / Mastercard)",
    payWallet: "رصيد المحفظة الرقمية",
    promoPlaceholder: "كود الخصم (مثال: SHADOW10)",
    applyPromoBtn: "تطبيق",
    discountLabel: "خصم البروموكود",
    promoInvalid: "كود الخصم غير صحيح. جرّب SHADOW10 أو VIP15 أو MARK20 أو SAVE25.",
    promoApplied: (code, pct) => `تم تفعيل الكود ${code} (خصم ${pct}%).`,
    addedToCartSub: p => `أضيفت للسلة • ${p}`,
    viewCart: "عرض السلة",
    modalKicker: "بيانات اللعبة من قاعدة STEAM",
    watchTrailer: "مشاهدة العرض الترويجي",
    closeTrailer: "إغلاق الفيديو",
    trailerFallbackMsg: "يقوم Steam بتقييد التشغيل الخارجي المباشر لهذا العرض الترويجي. يمكنك مشاهدته مباشرة على متجر Steam:",
    watchOnSteam: "▶ مشاهدة العرض على STEAM ↗",
    readMore: "اقرأ المزيد +",
    showLess: "عرض أقل −",
    galleryTitle: "صور من داخل اللعبة",
    photosUnavailable: "الصور غير متوفرة",
    noPreview: "لا توجد معاينة",
    specialOffer: "عرض خاص",
    standardEdition: "النسخة القياسية",
    historicalLow: p => `أقل سعر تاريخي على STEAMDB (${p})`,
    lowestRecorded: p => `أقل سعر مسجل: ${p}`,
    deepDiscount: d => `خصم ضخم -${d}%`,
    dlcTitle: "الإضافات والتوسعات المتاحة (DLC)",
    freeDlc: "إضافة مجانية",
    addonDlc: "إضافة / توسعة",
    specTitle: "متطلبات التشغيل",
    minimum: "الحد الأدنى للتشغيل",
    recommended: "المواصفات الموصى بها",
    specsUnavailable: "مواصفات التشغيل غير متوفرة.",
    relatedTitle: "ألعاب مشابهة قد تعجبك",
    inGameNow: "يلعبون الآن",
    peak24h: "ذروة 24 ساعة",
    loadingPlayers: "جاري جلب عدد اللاعبين...",
    reviewsWord: "تقييم",
    metacritic: "ميتاكريتيك",
    arabicSupported: "تدعم اللغة العربية",
    metaDev: "المطور",
    metaPub: "الناشر",
    metaRel: "تاريخ الإصدار",
    metaPlat: "المنصات",
    metaDisk: "المساحة المطلوبة",
    metaLang: "اللغات",
    compareBtn: n => `مقارنة (${n}/3)`,
    clearBtn: "مسح",
    compareKicker: "مقارنة المواصفات والأسعار وجهاً لوجه",
    compareTitle: "مقارنة الألعاب",
    cmpFeature: "الميزة",
    cmpPrice: "السعر",
    cmpDiscount: "الخصم",
    cmpGenres: "التصنيفات",
    cmpDev: "المطور",
    cmpRel: "تاريخ الإصدار",
    cmpGpu: "كارت الشاشة الأدنى",
    cmpRam: "الرامات الدنيا",
    cmpStorage: "المساحة",
    cmpAction: "الإجراء",
    cmpBest: " ★ الأفضل",
    footerCopy: "© 2026 متجر شادو مارك. جميع الحقوق محفوظة."
  }
};

const GENRE_AR = {
  "all": "الكل",
  "action": "أكشن",
  "adventure": "مغامرات",
  "rpg": "تقمص أدوار (RPG)",
  "strategy": "استراتيجية",
  "simulation": "محاكاة",
  "sports": "رياضة",
  "racing": "سباقات",
  "indie": "مستقلة (Indie)",
  "shooter": "تصويب",
  "fps": "تصويب منظور أول",
  "horror": "رعب",
  "survival": "نجاة",
  "open world": "عالم مفتوح",
  "multiplayer": "لعب جماعي",
  "single-player": "لعب فردي",
  "singleplayer": "لعب فردي",
  "co-op": "تعاوني",
  "stealth": "تسلل",
  "puzzle": "ألغاز",
  "platformer": "منصات",
  "fighting": "قتال",
  "sci-fi": "خيال علمي",
  "fantasy": "فانتازيا",
  "crime": "جريمة",
  "story rich": "قصة غنية",
  "atmospheric": "أجواء غامرة",
  "pc game": "لعبة كمبيوتر",
  "digital": "نسخة رقمية",
  "casual": "كاجوال",
  "massively multiplayer": "لعب جماعي ضخم",
  "early access": "وصول مبكر"
};

const REVIEW_AR = {
  "OVERWHELMINGLY POSITIVE": "إيجابية للغاية بشكل ساحق",
  "VERY POSITIVE": "إيجابية جداً",
  "MOSTLY POSITIVE": "إيجابية في الغالب",
  "POSITIVE": "إيجابية",
  "MIXED": "متباينة",
  "MOSTLY NEGATIVE": "سلبية في الغالب",
  "VERY NEGATIVE": "سلبية جداً",
  "OVERWHELMINGLY NEGATIVE": "سلبية بشكل ساحق"
};

function tr(key) {
  return (DICT[currentLang] && DICT[currentLang][key] !== undefined)
    ? DICT[currentLang][key]
    : DICT.en[key];
}

function trGenre(label) {
  if (currentLang !== "ar") return label;
  const k = String(label || "").trim().toLowerCase();
  return GENRE_AR[k] || label;
}

function trSpecLine(line) {
  if (currentLang !== "ar") return line;
  return String(line)
    .replace(/^Requires a 64-bit processor and operating system$/i, "يتطلب معالج ونظام تشغيل 64-بت")
    .replace(/^OS\s*:/i, "نظام التشغيل:")
    .replace(/^Processor\s*:/i, "المعالج:")
    .replace(/^Memory\s*:/i, "الذاكرة (RAM):")
    .replace(/^Graphics\s*:/i, "كارت الشاشة:")
    .replace(/^Storage\s*:/i, "المساحة التخزينية:")
    .replace(/^Sound Card\s*:/i, "كارت الصوت:")
    .replace(/^Additional\s*:/i, "ملاحظات إضافية:");
}


const escapeHtml = str => String(str ?? "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&#39;");

const $ = id => document.getElementById(id);
const CUR_TO_REG = { EGP: "EG", INR: "IN", UAH: "UA" };
let steamRegionalPricesByApp = {};

function getPriceForCurrentCurrency(gameOrPrice) {
  if (gameOrPrice && typeof gameOrPrice === "object") {
    const qtyMult = gameOrPrice._qtyOverride ? Number(gameOrPrice._qtyOverride) : 1;
    const reg = CUR_TO_REG[currentCurrency];
    const rp = gameOrPrice.regionalPrices || gameOrPrice.regionPrices;
    if (reg && rp && rp[reg] != null && !Number.isNaN(Number(rp[reg]))) {
      return { amount: Number(rp[reg]) * qtyMult, isCustomLocal: true };
    }
    const aid = String(gameOrPrice.steamAppId || gameOrPrice.appId || "").replace(/\D+/g, "");
    const steamReg = reg && aid && steamRegionalPricesByApp[aid]?.[reg];
    if (steamReg && typeof steamReg.localAmount === "number" && steamReg.localAmount > 0) {
      return { amount: Number(steamReg.localAmount) * qtyMult, isCustomLocal: true };
    }
    return { amount: (Number(gameOrPrice.p ?? gameOrPrice.price ?? 0) || 0) * qtyMult, isCustomLocal: false };
  }
  return { amount: Number(gameOrPrice || 0) || 0, isCustomLocal: false };
}
const money = value => {
  const info = getPriceForCurrentCurrency(value);
  const num = info.amount;
  if (num === 0) return tr("freeLabel");
  const cfg = CURRENCIES[currentCurrency] || CURRENCIES.USD;
  const converted = info.isCustomLocal ? num : (num * cfg.rate);
  const formatted = cfg.decimals === 0
    ? Math.round(converted).toLocaleString("en-US")
    : converted.toFixed(cfg.decimals);
  return `${cfg.symbol}${formatted}${cfg.suffix}`;
};

async function hydrateStorefrontSteamPrices(gameList) {
  const appIds = [...new Set((gameList || []).map(g => String(g.steamAppId || g.appId || "").replace(/\D+/g, "")).filter(Boolean))];
  if (!appIds.length) return;
  let updated = false;
  for (const aid of appIds) {
    if (steamRegionalPricesByApp[aid]) continue;
    try {
      const r = await fetch(`/api/steam/regional-prices/${encodeURIComponent(aid)}`);
      if (r.ok) {
        const d = await r.json();
        if (d && d.regions) {
          steamRegionalPricesByApp[aid] = d.regions;
          updated = true;
        }
      }
    } catch (_) {}
  }
  if (updated && typeof render === "function") render();
}
const formatInt = num => Number(num || 0).toLocaleString("en-US");

function loadStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function saveStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors
  }
}

// Extract raw genres from any format
function rawGenresOf(game) {
  if (!game) return [];
  const collected = [];

  const pushItem = item => {
    if (!item) return;
    if (typeof item === "string") {
      item.split(/[,/|•;]+/).forEach(part => {
        const clean = part.trim();
        if (clean) collected.push(clean);
      });
    } else if (typeof item === "object") {
      const val = item.description || item.name || item.title || item.label || "";
      if (val) pushItem(String(val));
    }
  };

  if (Array.isArray(game.genres)) game.genres.forEach(pushItem);
  else if (game.genres) pushItem(game.genres);

  if (game.g) pushItem(game.g);
  if (game.genre) pushItem(game.genre);
  if (Array.isArray(game.tags)) game.tags.forEach(pushItem);
  if (Array.isArray(game.categories)) game.categories.forEach(pushItem);

  const seen = new Set();
  const unique = [];
  for (const label of collected) {
    const key = label.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(label);
    }
  }
  return unique;
}

// ALWAYS returns EXACTLY 3 genres in all cases
function genresOf(game) {
  const list = rawGenresOf(game);
  const fallbacks = ["Action", "Adventure", "PC Game", "Single-player", "Digital"];
  const seen = new Set(list.map(x => x.toLowerCase()));

  for (const fb of fallbacks) {
    if (list.length >= 3) break;
    if (!seen.has(fb.toLowerCase())) {
      seen.add(fb.toLowerCase());
      list.push(fb);
    }
  }

  return list.slice(0, 3);
}

function byId(id) {
  return games.find(game => Number(game.id) === Number(id));
}

function steamAppId(game) {
  if (!game) return "";
  if (game.appId || game.steamAppId) {
    return String(game.appId || game.steamAppId).trim();
  }
  const source = String(game.steamUrl || game.steamDbUrl || "");
  const match = source.match(/\/app\/(\d+)/i);
  return match ? match[1] : "";
}

function steamHeaderUrl(game) {
  const appId = steamAppId(game);
  return appId
    ? `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${encodeURIComponent(appId)}/header.jpg`
    : "";
}

function libraryHeroUrl(game) {
  const appId = steamAppId(game);
  return appId
    ? `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${encodeURIComponent(appId)}/library_hero.jpg`
    : "";
}

function libraryLogoUrl(game) {
  const appId = steamAppId(game);
  return appId
    ? `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${encodeURIComponent(appId)}/logo.png`
    : "";
}

function cardImageCandidates(game) {
  const list = [
    steamHeaderUrl(game),
    game && game.image,
    libraryHeroUrl(game)
  ].filter(Boolean);
  return [...new Set(list)];
}

function heroImageCandidates(game) {
  const list = [
    libraryHeroUrl(game),
    steamHeaderUrl(game),
    game && game.image
  ].filter(Boolean);
  return [...new Set(list)];
}

function bindImageWithFallback(imgEl, candidates, onAllFailed, onLoaded) {
  let idx = 0;
  function tryNext() {
    if (idx >= candidates.length) {
      if (onAllFailed) onAllFailed();
      return;
    }
    imgEl.src = candidates[idx++];
  }
  imgEl.onload = () => {
    imgEl.classList.add("loaded");
    if (onLoaded) onLoaded(imgEl.src);
  };
  imgEl.onerror = tryNext;
  tryNext();
}

function calcDiscount(game) {
  const orig = Number(game.o || 0);
  const curr = Number(game.p || 0);
  if (orig > curr && orig > 0) {
    return Math.round(((orig - curr) / orig) * 100);
  }
  return 0;
}

// Extract dominant ambient RGB color from image (with safe CORS fallback)
function applyDominantColorTint(imageUrl) {
  const modal = $("gameModal");
  if (!modal) return;

  // Reset to warm gold default first
  modal.style.setProperty("--ambient-rgb", "255, 200, 30");

  if (!imageUrl) return;
  const probe = new Image();
  probe.crossOrigin = "Anonymous";
  probe.onload = () => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 24;
      canvas.height = 24;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(probe, 0, 0, 24, 24);
      const data = ctx.getImageData(0, 0, 24, 24).data;

      let rSum = 0, gSum = 0, bSum = 0, weightSum = 0;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const sat = max === 0 ? 0 : (max - min) / max;
        // Favor saturated, mid-to-bright tones rather than pure black/white
        if (max > 35 && min < 235) {
          const w = 1 + sat * 3;
          rSum += r * w;
          gSum += g * w;
          bSum += b * w;
          weightSum += w;
        }
      }
      if (weightSum > 0) {
        const r = Math.min(255, Math.round((rSum / weightSum) * 1.15));
        const g = Math.min(255, Math.round((gSum / weightSum) * 1.15));
        const b = Math.min(255, Math.round((bSum / weightSum) * 1.15));
        modal.style.setProperty("--ambient-rgb", `${r}, ${g}, ${b}`);
      }
    } catch {
      // Cross-origin image without CORS headers: blurred backdrop image itself still provides full color ambiance
    }
  };
  probe.src = imageUrl;
}

function plainRequirement(html) {
  if (!html) return [];
  const doc = new DOMParser().parseFromString(String(html), "text/html");
  const nodes = [...doc.querySelectorAll("li")];
  let lines = nodes.length
    ? nodes.map(n => n.textContent.trim())
    : doc.body.textContent.split(/[\n\r]+/).map(x => x.trim());

  lines = lines.map(x => x.replace(/\s+/g, " ").trim()).filter(Boolean);

  const allowed = /^(OS|Processor|Memory|Graphics|Storage|Hard Drive|Hard Disk|Sound Card)\s*:/i;
  const output = [];
  let has64Bit = false;

  for (const line of lines) {
    if (/^Requires a 64-bit processor and operating system\.?$/i.test(line)) {
      if (!has64Bit) output.push("Requires a 64-bit processor and operating system");
      has64Bit = true;
      continue;
    }
    if (allowed.test(line)) {
      output.push(line);
      continue;
    }
    if (/^Additional Notes\s*:/i.test(line)) {
      const note = line.replace(/^Additional Notes\s*:\s*/i, "");
      const first = note.split(/\s*\|\s*|(?<=[.!?])\s+/)[0].trim();
      if (first && first.length <= 100) output.push("Additional: " + first.replace(/[.!?]+$/, ""));
    }
  }
  return output.slice(0, 7);
}

function extractStorageSize(game) {
  if (game.storage || game.size) return String(game.storage || game.size);
  const req = game.requirements || {};
  const pc = req.pc || req;
  const combined = `${pc.recommended || ""} ${pc.minimum || ""}`;
  const match = combined.match(/Storage\s*:\s*([^<\n\r]+)/i);
  if (match) {
    const clean = match[1].replace(/available space/i, "").trim();
    if (clean && clean.length <= 28) return clean;
  }
  return "";
}

function screenshotUrl(item) {
  if (typeof item === "string") return item.trim();
  if (item && typeof item === "object") {
    return String(item.path_full || item.full || item.url || item.image || "").trim();
  }
  return "";
}

function trailerUrlOf(game) {
  if (!game) return "";
  if (typeof game.trailer === "string") return game.trailer.trim();
  if (game.trailer && typeof game.trailer === "object") {
    return String(game.trailer.mp4 || game.trailer.webm || game.trailer.url || "").trim();
  }
  if (Array.isArray(game.movies) && game.movies.length) {
    for (const item of game.movies) {
      if (typeof item === "string" && item.trim()) return item.trim();
      if (item && typeof item === "object") {
        const mp4 = item.mp4 && (item.mp4.max || item.mp4["480"]);
        const webm = item.webm && (item.webm.max || item.webm["480"]);
        const found = String(mp4 || webm || item.url || "").trim();
        if (found) return found.replace(/^http:\/\//i, "https://");
        if (item.id) return `https://cdn.akamai.steamstatic.com/steam/apps/${item.id}/movie_max.mp4`;
      }
    }
  }
  return "";
}

// =====================================
// CORS-SAFE STEAM JSON FETCHER HELPER
// =====================================
async function fetchSteamJsonViaProxy(targetUrl, localProxyUrl = "") {
  const endpoints = [];
  if (localProxyUrl) endpoints.push({ url: localProxyUrl, wrapped: false });
  endpoints.push(
    { url: `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(targetUrl)}`, wrapped: false },
    { url: `https://api.allorigins.win/get?url=${encodeURIComponent(targetUrl)}`, wrapped: true },
    { url: `https://corsproxy.io/?${encodeURIComponent(targetUrl)}`, wrapped: false }
  );

  const attempt = async ep => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(ep.url, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error("HTTP " + res.status);
      let json = await res.json();
      if (ep.wrapped && json && typeof json.contents === "string") {
        json = JSON.parse(json.contents);
      }
      if (!json || typeof json !== "object") throw new Error("Invalid JSON");
      return json;
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  };

  try {
    return await Promise.any(endpoints.map(attempt));
  } catch {
    return null;
  }
}

const steamPlayersCache = {};
const steamReviewsCache = {};

// =====================================
// LIVE STEAM PLAYER COUNT FETCHER
// =====================================
async function fetchValidSteamPlayerCount(appId) {
  const target = `https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=${encodeURIComponent(appId)}`;
  const candidates = [
    `/api/steam/players/${encodeURIComponent(appId)}`,
    `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(target)}`,
    `https://api.allorigins.win/get?url=${encodeURIComponent(target)}`,
    `https://corsproxy.io/?${encodeURIComponent(target)}`
  ];

  // Sequential validation is intentional: an HTTP 200 error payload must not
  // prevent trying the next provider (Promise.any previously did exactly that).
  for (const url of candidates) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
      if (!response.ok) continue;
      let payload = await response.json();
      if (typeof payload?.contents === "string") payload = JSON.parse(payload.contents);
      const result = payload?.response || payload;
      const count = Number(result?.player_count);
      if ((result?.success === 1 || result?.success === true || Number.isFinite(count)) && Number.isFinite(count) && count >= 0) {
        return count;
      }
    } catch {
      // Try the next source.
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

async function hydrateLiveSteamStats(game, container) {
  if (!container) return;
  const appId = steamAppId(game);
  const existingCurrent = Number(game.playingNow || game.currentPlayers || steamPlayersCache[appId] || 0);
  const existingPeak = Number(game.peak24h || game.peakPlayers || 0);

  const renderPills = (current, peak, status = "loaded") => {
    if (!container || activeModalGameId !== Number(game.id)) return;
    container.replaceChildren();
    if (status === "loading") {
      const pill = document.createElement("span");
      pill.className = "live-stat-pill loading";
      pill.innerHTML = `<span class="live-dot"></span>${tr("loadingPlayers")}`;
      container.appendChild(pill);
      return;
    }
    if (current !== null && current > 0) {
      const pill = document.createElement("span");
      pill.className = "live-stat-pill live";
      pill.innerHTML = `<span class="live-dot"></span><strong>${formatInt(current)}</strong> ${tr("inGameNow")}`;
      container.appendChild(pill);
    } else if (status === "unavailable") {
      const pill = document.createElement("span");
      pill.className = "live-stat-pill";
      pill.textContent = current === 0 ? (currentLang === "ar" ? "لا يوجد لاعبون حاليًا" : "No players currently") : (currentLang === "ar" ? "تعذر تحميل عدد اللاعبين" : "Player count unavailable");
      container.appendChild(pill);
    }
    if (peak > 0) {
      const pill = document.createElement("span");
      pill.className = "live-stat-pill";
      pill.textContent = `${tr("peak24h")}: ${formatInt(peak)}`;
      container.appendChild(pill);
    }
  };

  if (existingCurrent > 0 || existingPeak > 0) renderPills(existingCurrent, existingPeak);
  else if (appId) renderPills(null, 0, "loading");
  else return;

  if (existingCurrent > 0) return;
  const count = await fetchValidSteamPlayerCount(appId);
  if (activeModalGameId !== Number(game.id)) return;
  if (count !== null) {
    steamPlayersCache[appId] = count;
    renderPills(count, existingPeak, count > 0 ? "loaded" : "unavailable");
  } else {
    renderPills(null, existingPeak, "unavailable");
  }
}

// =====================================
// LIVE STEAM USER REVIEWS FETCHER
// =====================================
function renderReviewBadge(summaryText, positivePct, totalReviews) {
  const ratings = $("modalRatings");
  if (!ratings) return;
  const existing = ratings.querySelector(".steam-review-badge");
  if (existing) existing.remove();

  const revBadge = document.createElement("span");
  revBadge.className = "steam-review-badge" + (positivePct > 0 && positivePct < 70 ? " mixed" : "");
  const rawSummary = (summaryText || (positivePct >= 95 ? "OVERWHELMINGLY POSITIVE" : positivePct >= 80 ? "VERY POSITIVE" : positivePct >= 70 ? "MOSTLY POSITIVE" : "MIXED")).toUpperCase();
  const labelText = currentLang === "ar" ? (REVIEW_AR[rawSummary] || rawSummary) : rawSummary;
  const pctPart = positivePct > 0 ? ` • ${positivePct}%` : "";
  const countPart = totalReviews > 0 ? ` (${formatInt(totalReviews)} ${tr("reviewsWord")})` : "";
  revBadge.textContent = `★ ${labelText}${pctPart}${countPart}`;
  ratings.prepend(revBadge);
}

async function hydrateSteamReviews(game) {
  const appId = steamAppId(game);
  if (!appId) return;

  if (steamReviewsCache[appId]) {
    const cached = steamReviewsCache[appId];
    if (activeModalGameId === Number(game.id)) {
      renderReviewBadge(cached.summary, cached.percent, cached.total);
    }
    return;
  }

  const reviewsUrl = `https://store.steampowered.com/appreviews/${encodeURIComponent(appId)}?json=1&language=all&purchase_type=all&num_per_page=0`;
  const data = await fetchSteamJsonViaProxy(reviewsUrl, `/api/steam/reviews/${encodeURIComponent(appId)}`);
  const q = data?.query_summary;
  if (q && Number(q.total_reviews) > 0) {
    const total = Number(q.total_reviews);
    const pos = Number(q.total_positive || 0);
    const pct = Math.round((pos / total) * 100);
    const summary = String(q.review_score_desc || "").trim();
    steamReviewsCache[appId] = { summary, percent: pct, total };
    if (activeModalGameId === Number(game.id)) {
      renderReviewBadge(summary, pct, total);
    }
  }
}

// =====================================
// TOAST NOTIFICATION SYSTEM
// =====================================
function showToast(gameName, priceText) {
  const stack = $("toastStack");
  if (!stack) return;

  while (stack.children.length >= 3) {
    stack.firstElementChild.remove();
  }

  const toast = document.createElement("div");
  toast.className = "toast";

  const icon = document.createElement("span");
  icon.className = "toast-icon";
  icon.textContent = "✓";

  const body = document.createElement("div");
  body.className = "toast-body";

  const title = document.createElement("strong");
  title.className = "toast-title";
  title.textContent = gameName || "Game added";

  const sub = document.createElement("span");
  sub.className = "toast-sub";
  sub.textContent = tr("addedToCartSub")(priceText);

  body.append(title, sub);

  const action = document.createElement("button");
  action.type = "button";
  action.className = "toast-action";
  action.textContent = tr("viewCart");
  action.addEventListener("click", () => {
    window.location.href = "cart.html";
    dismissToast();
  });

  toast.append(icon, body, action);
  stack.appendChild(toast);

  let removed = false;
  function dismissToast() {
    if (removed) return;
    removed = true;
    toast.classList.add("toast-out");
    window.setTimeout(() => toast.remove(), 260);
  }

  window.setTimeout(dismissToast, 3200);
}

// =====================================
// 4 PHOTOS IN GLASS RECTANGLES
// =====================================
function renderModalScreenshots() {
  const grid = $("modalScreenshots");
  const counter = $("galleryCounter");
  if (!grid) return;

  grid.replaceChildren();
  const shots = modalShotList.slice(0, 4);

  if (!shots.length) {
    const empty = document.createElement("p");
    empty.className = "gallery-empty";
    empty.textContent = tr("photosUnavailable");
    grid.appendChild(empty);
    if (counter) counter.textContent = "0 / 4";
    return;
  }

  if (counter) counter.textContent = `${shots.length} / 4`;

  shots.forEach((url, index) => {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "gallery-tile";
    tile.style.animationDelay = `${index * 80}ms`;
    tile.setAttribute("aria-label", `View photo ${index + 1} in full screen`);
    tile.addEventListener("click", () => openScreenshotViewer(index));

    const inner = document.createElement("div");
    inner.className = "gallery-tile-inner";

    const img = document.createElement("img");
    img.src = url;
    img.alt = `Photo from game ${index + 1}`;
    img.loading = "lazy";
    img.onerror = () => {
      tile.classList.add("image-missing");
      img.remove();
      const fallback = document.createElement("span");
      fallback.className = "gallery-missing-txt";
      fallback.textContent = tr("noPreview");
      inner.appendChild(fallback);
    };

    const badge = document.createElement("span");
    badge.className = "gallery-tile-number";
    badge.textContent = `0${index + 1}`;

    const zoom = document.createElement("span");
    zoom.className = "gallery-tile-zoom";
    zoom.textContent = "⤢";

    inner.append(img, badge, zoom);
    tile.appendChild(inner);
    grid.appendChild(tile);
  });
}

function openScreenshotViewer(index) {
  if (!modalShotList.length) return;
  screenshotViewerIndex = Math.max(0, Math.min(index, modalShotList.length - 1));
  updateScreenshotViewer();
  const viewer = $("screenshotViewer");
  viewer.classList.add("open");
  viewer.setAttribute("aria-hidden", "false");
}

function updateScreenshotViewer() {
  const image = $("screenshotViewerImage");
  const count = $("screenshotViewerCount");
  if (!image || !modalShotList.length) return;
  image.src = modalShotList[screenshotViewerIndex];
  image.alt = `Photo from game ${screenshotViewerIndex + 1}`;
  if (count) count.textContent = `${screenshotViewerIndex + 1} / ${modalShotList.length}`;
}

function closeScreenshotViewer() {
  const viewer = $("screenshotViewer");
  if (!viewer) return;
  viewer.classList.remove("open");
  viewer.setAttribute("aria-hidden", "true");
}

function moveScreenshotViewer(direction) {
  if (!modalShotList.length) return;
  screenshotViewerIndex = (screenshotViewerIndex + direction + modalShotList.length) % modalShotList.length;
  updateScreenshotViewer();
}

// =====================================
// GAME DETAILS MODAL (FULL STEAMDB + AMBIENT BACKDROP)
// =====================================
let activeHlsInstance = null;

function buildMovieCandidates(movieId) {
  if (!movieId) return { direct: [], hls: [] };
  const id = encodeURIComponent(String(movieId).trim());
  return {
    direct: [
      `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/movie_max.mp4`,
      `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/movie480.mp4`,
      `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/movie_max_vp9.webm`,
      `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/movie480_vp9.webm`,
      `https://cdn.akamai.steamstatic.com/steam/apps/${id}/movie_max.mp4`,
      `https://cdn.akamai.steamstatic.com/steam/apps/${id}/movie480.mp4`,
      `https://cdn.akamai.steamstatic.com/steam/apps/${id}/movie_max_vp9.webm`,
      `https://cdn.akamai.steamstatic.com/steam/apps/${id}/movie480_vp9.webm`
    ],
    hls: [
      `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/hls_264_master.m3u8`,
      `https://cdn.akamai.steamstatic.com/steam/apps/${id}/hls_264_master.m3u8`
    ]
  };
}

function stopModalTrailer() {
  if (activeHlsInstance) {
    try { activeHlsInstance.destroy(); } catch {}
    activeHlsInstance = null;
  }
  const hero = $("modalHero");
  const stage = $("modalTrailerStage");
  const toggleBtn = $("trailerToggleBtn");
  const label = $("trailerBtnLabel");
  if (hero) hero.classList.remove("playing-trailer");
  if (stage) {
    stage.replaceChildren();
    stage.hidden = true;
  }
  if (toggleBtn) {
    toggleBtn.classList.remove("playing");
    const icon = toggleBtn.querySelector(".trailer-play-icon");
    if (icon) icon.textContent = "▶";
  }
  if (label) label.textContent = tr("watchTrailer");
}


const steamDetailsCache = {};

const KNOWN_STEAM_META = {
  "1174180": { developers: "Rockstar Games", publishers: "Rockstar Games", releaseDate: "Dec 5, 2019", metacritic: 93, movieId: "256768371" },
  "271590": { developers: "Rockstar North", publishers: "Rockstar Games", releaseDate: "Apr 14, 2015", metacritic: 96, movieId: "256757115" },
  "3240220": { developers: "Rockstar North", publishers: "Rockstar Games", releaseDate: "Mar 4, 2025", metacritic: 90, movieId: "257107222" },
  "1091500": { developers: "CD PROJEKT RED", publishers: "CD PROJEKT RED", releaseDate: "Dec 10, 2020", metacritic: 86, movieId: "256987022" },
  "292030": { developers: "CD PROJEKT RED", publishers: "CD PROJEKT RED", releaseDate: "May 18, 2015", metacritic: 93, movieId: "256927226" },
  "1245620": { developers: "FromSoftware, Inc.", publishers: "FromSoftware, Inc., Bandai Namco Entertainment", releaseDate: "Feb 25, 2022", metacritic: 94, movieId: "256875736" },
  "1817070": { developers: "Insomniac Games, Nixxes Software", publishers: "PlayStation Publishing LLC", releaseDate: "Aug 12, 2022", metacritic: 87, movieId: "256900965" },
  "1817190": { developers: "Insomniac Games, Nixxes Software", publishers: "PlayStation Publishing LLC", releaseDate: "Nov 18, 2022", metacritic: 88, movieId: "256916834" },
  "1593500": { developers: "Santa Monica Studio, Jetpack Interactive", publishers: "PlayStation Publishing LLC", releaseDate: "Jan 14, 2022", metacritic: 93, movieId: "256864004" },
  "2322010": { developers: "Santa Monica Studio, Jetpack Interactive", publishers: "PlayStation Publishing LLC", releaseDate: "Sep 19, 2024", metacritic: 90, movieId: "257056584" },
  "1888930": { developers: "Naughty Dog LLC, Iron Galaxy Studios", publishers: "PlayStation Publishing LLC", releaseDate: "Mar 28, 2023", metacritic: 88, movieId: "256938184" },
  "2050650": { developers: "CAPCOM Co., Ltd.", publishers: "CAPCOM Co., Ltd.", releaseDate: "Mar 24, 2023", metacritic: 91, movieId: "256936971" },
  "1196590": { developers: "CAPCOM Co., Ltd.", publishers: "CAPCOM Co., Ltd.", releaseDate: "May 7, 2021", metacritic: 83, movieId: "256833537" },
  "1086940": { developers: "Larian Studios", publishers: "Larian Studios", releaseDate: "Aug 3, 2023", metacritic: 96, movieId: "256961448" },
  "2358720": { developers: "Game Science", publishers: "Game Science", releaseDate: "Aug 20, 2024", metacritic: 81, movieId: "257048430" },
  "1145360": { developers: "Supergiant Games", publishers: "Supergiant Games", releaseDate: "Sep 17, 2020", metacritic: 93, movieId: "256801252" },
  "413150": { developers: "ConcernedApe", publishers: "ConcernedApe", releaseDate: "Feb 26, 2016", metacritic: 89, movieId: "256660296" },
  "1172470": { developers: "Respawn", publishers: "Electronic Arts", releaseDate: "Nov 4, 2020", metacritic: 88, movieId: "257072009" },
  "730": { developers: "Valve", publishers: "Valve", releaseDate: "Aug 21, 2012", metacritic: 83, movieId: "256972290" },
  "570": { developers: "Valve", publishers: "Valve", releaseDate: "Jul 9, 2013", metacritic: 90, movieId: "256692021" },
  "1222140": { developers: "Quantic Dream", publishers: "Quantic Dream", releaseDate: "Jun 18, 2020", metacritic: 80, movieId: "256789505" },
  "108710": { developers: "Remedy Entertainment", publishers: "Remedy Entertainment", releaseDate: "Feb 16, 2012", metacritic: 83, movieId: "81414" },
  "870780": { developers: "Remedy Entertainment", publishers: "505 Games", releaseDate: "Aug 27, 2020", metacritic: 85, movieId: "256798377" },
  "1716740": { developers: "Bethesda Game Studios", publishers: "Bethesda Softworks", releaseDate: "Sep 6, 2023", metacritic: 85, movieId: "256967419" },
  "1551360": { developers: "Playground Games", publishers: "Xbox Game Studios", releaseDate: "Nov 9, 2021", metacritic: 92, movieId: "256859129" },
  "1293830": { developers: "Playground Games", publishers: "Xbox Game Studios", releaseDate: "Mar 9, 2021", metacritic: 88, movieId: "256820720" },
  "1938090": { developers: "Treyarch, Raven Software, Infinity Ward", publishers: "Activision", releaseDate: "Oct 28, 2022", metacritic: 79, movieId: "257068757" },
  "2669320": { developers: "EA Canada & EA Romania", publishers: "Electronic Arts", releaseDate: "Sep 27, 2024", metacritic: 76, movieId: "257059411" },
  "1808500": { developers: "Embark Studios", publishers: "Embark Studios", releaseDate: "2025", metacritic: 0, movieId: "257071525" },
  "2807960": { developers: "Battlefield Studios", publishers: "Electronic Arts", releaseDate: "2025", metacritic: 0, movieId: "257116180" },
  "1063730": { developers: "Amazon Games", publishers: "Amazon Games", releaseDate: "Sep 28, 2021", metacritic: 70, movieId: "257064691" },
  "359550": { developers: "Ubisoft Montreal", publishers: "Ubisoft", releaseDate: "Dec 1, 2015", metacritic: 79, movieId: "257031984" },
  "223850": { developers: "2K Czech, Hangar 13", publishers: "2K", releaseDate: "May 19, 2020", metacritic: 72, movieId: "256785568" },
  "360430": { developers: "Hangar 13", publishers: "2K", releaseDate: "Oct 7, 2016", metacritic: 62, movieId: "256785571" },
  "243470": { developers: "Ubisoft Montreal", publishers: "Ubisoft", releaseDate: "May 26, 2014", metacritic: 77, movieId: "2032356" },
  "2239550": { developers: "Ubisoft Toronto", publishers: "Ubisoft", releaseDate: "Jan 26, 2023", metacritic: 76, movieId: "256926705" },
  "1222700": { developers: "Hazelight Studios", publishers: "Electronic Arts", releaseDate: "Jun 18, 2020", metacritic: 78, movieId: "256789217" },
  "1659040": { developers: "IO Interactive A/S", publishers: "IO Interactive A/S", releaseDate: "Jan 20, 2022", metacritic: 87, movieId: "256927481" }
};

function cleanListOrString(val) {
  if (val == null) return "";
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return "";
    if ((trimmed.startsWith("[") && trimmed.endsWith("]")) || (trimmed.startsWith("{") && trimmed.endsWith("}"))) {
      try {
        return cleanListOrString(JSON.parse(trimmed));
      } catch {
        // Ignore invalid JSON string
      }
    }
    return trimmed;
  }
  if (Array.isArray(val)) {
    return val
      .map(x => (typeof x === "object" ? (x.name || x.description || x.title || "") : String(x)))
      .map(s => s.trim())
      .filter(Boolean)
      .join(", ");
  }
  if (typeof val === "object") {
    if (val.date) return String(val.date).trim();
    return String(val.name || val.description || val.title || "").trim();
  }
  return String(val).trim();
}

function deepFindMeta(game, keys) {
  if (!game || typeof game !== "object") return "";
  const containers = [game, game.steam, game.details, game.data, game.info, game.meta, game.appdetails].filter(
    c => c && typeof c === "object"
  );
  for (const container of containers) {
    for (const k of keys) {
      const found = cleanListOrString(container[k]);
      if (found) return found;
    }
  }
  return "";
}

function parseSupportedLanguages(rawHtml) {
  if (!rawHtml) return { list: [], hasArabic: false, display: "" };
  const plain = String(rawHtml)
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/languages with full audio support/gi, "")
    .replace(/\*/g, "")
    .trim();

  const list = plain
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);

  const hasArabic = list.some(l => /arabic|عربي/i.test(l));
  if (!list.length) return { list: [], hasArabic: false, display: "" };

  const preview = list.slice(0, 4).join(", ");
  const extraCount = list.length > 4 ? (currentLang === "ar" ? ` (+${list.length - 4} أخرى)` : ` (+${list.length - 4} more)`) : "";
  return {
    list,
    hasArabic,
    display: `${preview}${extraCount}`
  };
}

function renderModalDlcs(dlcs) {
  const dlcSection = $("modalDlcSection");
  const dlcList = $("modalDlcList");
  if (!dlcSection || !dlcList) return;

  const valid = Array.isArray(dlcs) ? dlcs.filter(Boolean) : [];
  dlcList.replaceChildren();
  if (!valid.length) {
    dlcSection.hidden = true;
    return;
  }

  dlcSection.hidden = false;
  valid.slice(0, 5).forEach(dlc => {
    const row = document.createElement("div");
    row.className = "dlc-row";
    const name = document.createElement("span");
    name.className = "dlc-name";
    name.textContent = typeof dlc === "string" ? dlc : (dlc.name || dlc.title || "Expansion Pack");

    const price = document.createElement("span");
    price.className = "dlc-price";
    if (typeof dlc === "object" && dlc.priceText) {
      price.textContent = dlc.priceText;
    } else if (typeof dlc === "object" && dlc.price != null) {
      price.textContent = Number(dlc.price) === 0 ? tr("freeDlc") : money(dlc.price);
    } else {
      price.textContent = tr("addonDlc");
    }
    row.append(name, price);
    dlcList.appendChild(row);
  });
}

function ensureHlsLibrary() {
  if (window.Hls) return Promise.resolve(window.Hls);
  return new Promise(resolve => {
    const existing = document.querySelector('script[data-hls-lib]');
    if (existing) {
      existing.addEventListener("load", () => resolve(window.Hls || null), { once: true });
      existing.addEventListener("error", () => resolve(null), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/hls.js@1.5.15/dist/hls.min.js";
    script.dataset.hlsLib = "1";
    script.onload = () => resolve(window.Hls || null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });
}

function renderTrailerFallback(stage, appId, gameName) {
  const card = document.createElement("div");
  card.className = "trailer-fallback-card";
  const msg = document.createElement("p");
  msg.textContent = tr("trailerFallbackMsg");
  const link = document.createElement("a");
  link.className = "trailer-steam-link";
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.href = appId
    ? `https://store.steampowered.com/app/${encodeURIComponent(appId)}/`
    : `https://store.steampowered.com/search/?term=${encodeURIComponent(gameName || "")}`;
  link.textContent = tr("watchOnSteam");
  card.append(msg, link);
  stage.replaceChildren(card);
}

function bindModalTrailer(sources, hlsSources = [], appId = "", gameName = "") {
  const directSources = [...new Set((Array.isArray(sources) ? sources : [sources]).filter(Boolean))];
  const m3u8Sources = [...new Set((Array.isArray(hlsSources) ? hlsSources : [hlsSources]).filter(Boolean))];
  const trailerBtn = $("trailerToggleBtn");
  const hero = $("modalHero");
  const trailerStage = $("modalTrailerStage");
  if (!trailerBtn || !hero || !trailerStage) return;
  if (!directSources.length && !m3u8Sources.length && !appId) return;

  trailerBtn.hidden = false;
  trailerBtn.onclick = async () => {
    const isPlaying = !trailerStage.hidden;
    if (isPlaying) {
      stopModalTrailer();
      return;
    }

    hero.classList.add("playing-trailer");
    trailerStage.hidden = false;
    trailerBtn.classList.add("playing");
    const playIcon = trailerBtn.querySelector(".trailer-play-icon");
    if (playIcon) playIcon.textContent = "✕";
    $("trailerBtnLabel").textContent = tr("closeTrailer");

    const video = document.createElement("video");
    video.controls = true;
    video.autoplay = true;
    video.playsInline = true;
    trailerStage.replaceChildren(video);

    const tryPlayHlsOrFallback = async () => {
      for (const m3u8Url of m3u8Sources) {
        if (video.canPlayType("application/vnd.apple.mpegurl")) {
          video.src = m3u8Url;
          try {
            await video.play();
            return;
          } catch {
            // Try next
          }
        }
        const HlsLib = await ensureHlsLibrary();
        if (HlsLib && HlsLib.isSupported()) {
          const played = await new Promise(resolve => {
            if (activeHlsInstance) {
              try { activeHlsInstance.destroy(); } catch {}
            }
            const hls = new HlsLib({ enableWorker: true });
            activeHlsInstance = hls;
            let settled = false;
            const done = ok => {
              if (settled) return;
              settled = true;
              if (!ok) {
                try { hls.destroy(); } catch {}
                if (activeHlsInstance === hls) activeHlsInstance = null;
              }
              resolve(ok);
            };
            hls.loadSource(m3u8Url);
            hls.attachMedia(video);
            hls.on(HlsLib.Events.MANIFEST_PARSED, () => {
              video.play().catch(() => {});
              done(true);
            });
            hls.on(HlsLib.Events.ERROR, (_ev, data) => {
              if (data && data.fatal) done(false);
            });
          });
          if (played) return;
        }
      }
      renderTrailerFallback(trailerStage, appId, gameName);
    };

    if (!directSources.length) {
      await tryPlayHlsOrFallback();
      return;
    }

    let idx = 0;
    const tryNextDirect = () => {
      if (idx >= directSources.length) {
        tryPlayHlsOrFallback();
        return;
      }
      const nextUrl = directSources[idx++];
      video.src = nextUrl;
      video.load();
      video.play().catch(() => {});
    };

    video.onerror = tryNextDirect;
    tryNextDirect();
  };
}

function renderSteamMetaGrid(game, extra = {}) {
  const metaGrid = $("modalMetaGrid");
  if (!metaGrid) return;
  metaGrid.replaceChildren();

  const appId = steamAppId(game);
  const known = appId ? (KNOWN_STEAM_META[appId] || {}) : {};

  const dev = cleanListOrString(extra.developers)
    || deepFindMeta(game, ["developers", "developer", "dev", "studio", "maker"])
    || known.developers
    || "Loading...";

  const pub = cleanListOrString(extra.publishers)
    || deepFindMeta(game, ["publishers", "publisher", "pub", "company"])
    || known.publishers
    || "Loading...";

  const rel = cleanListOrString(extra.releaseDate)
    || deepFindMeta(game, ["release_date", "releaseDate", "released", "release"])
    || known.releaseDate
    || "—";

  const storageSize = extra.storage || extractStorageSize(game);
  const platformsArr = extra.platforms || (Array.isArray(game.platforms) ? game.platforms : ["Windows PC"]);
  const platformsText = cleanListOrString(platformsArr) || "Windows PC";

  const rawLangs = extra.supportedLanguages || game.supported_languages || game.languages || "";
  const langInfo = parseSupportedLanguages(rawLangs);

  const metaItems = [
    [tr("metaDev"), dev],
    [tr("metaPub"), pub],
    [tr("metaRel"), rel],
    [tr("metaPlat"), platformsText]
  ];
  if (storageSize) metaItems.push([tr("metaDisk"), storageSize]);
  if (langInfo.display) metaItems.push([tr("metaLang"), langInfo.display]);

  metaItems.forEach(([label, val]) => {
    const cell = document.createElement("div");
    cell.className = "steam-meta-cell";
    const k = document.createElement("span");
    k.className = "meta-k";
    k.textContent = label;
    const v = document.createElement("strong");
    v.className = "meta-v";
    v.textContent = val;
    cell.append(k, v);
    metaGrid.appendChild(cell);
  });

  if (langInfo.hasArabic && !$("modalRatings")?.querySelector(".arabic-badge")) {
    const arBadge = document.createElement("span");
    arBadge.className = "arabic-badge";
    arBadge.textContent = tr("arabicSupported");
    $("modalRatings")?.appendChild(arBadge);
  }
}

async function fetchSteamDlcDetails(dlcIds) {
  if (!Array.isArray(dlcIds) || !dlcIds.length) return [];
  const subset = dlcIds.slice(0, 5).map(String);
  const batchUrl = `https://store.steampowered.com/api/appdetails?appids=${encodeURIComponent(subset.join(","))}&filters=basic,price_overview&l=english`;
  const json = await fetchSteamJsonViaProxy(batchUrl, `/api/steam/dlcs/${encodeURIComponent(subset.join(","))}`);
  if (!json) return [];

  const results = [];
  for (const id of subset) {
    const d = json?.[id]?.data;
    if (d && d.name) {
      let priceText = tr("addonDlc");
      if (d.is_free) priceText = tr("freeDlc");
      else if (d.price_overview?.final_formatted) priceText = d.price_overview.final_formatted;
      results.push({ name: d.name, priceText });
    }
  }
  return results;
}

function renderMetacriticBadge(score) {
  const ratings = $("modalRatings");
  if (!ratings) return;
  ratings.querySelectorAll(".metacritic-badge").forEach(node => node.remove());
  const badge = document.createElement("span");
  badge.className = "metacritic-badge";
  const value = Number(score || 0);
  if (value > 0) {
    badge.innerHTML = `<span class="meta-num">${value}</span> ${tr("metacritic")}`;
  } else {
    badge.textContent = currentLang === "ar" ? "ميتاكريتيك: لا يوجد تقييم نقدي" : "METACRITIC: NOT RATED";
    badge.title = currentLang === "ar" ? "لا تتوفر درجة نقدية منشورة لهذه اللعبة" : "No published Metacritic critic score is available for this game.";
  }
  ratings.appendChild(badge);
}

async function hydrateRealSteamDetails(game) {
  const appId = steamAppId(game);
  if (!appId) {
    renderSteamMetaGrid(game, { developers: "—", publishers: "—" });
    return;
  }

  // Trigger live Steam User Reviews fetch in parallel
  hydrateSteamReviews(game);

  const known = KNOWN_STEAM_META[appId] || {};
  const knownMovie = buildMovieCandidates(known.movieId);

  if (steamDetailsCache[appId]) {
    const cached = steamDetailsCache[appId];
    if (activeModalGameId === Number(game.id)) {
      renderSteamMetaGrid(game, cached);
      renderMetacriticBadge(cached.metacritic);
      if (cached.dlcs?.length) renderModalDlcs(cached.dlcs);
      if (cached.trailerSources?.length || cached.hlsSources?.length) {
        bindModalTrailer(cached.trailerSources, cached.hlsSources, appId, game.n);
      }
    }
    return;
  }

  // Try US store first, then GB fallback if region/age restricted
  const urlsToTry = [
    `https://store.steampowered.com/api/appdetails?appids=${encodeURIComponent(appId)}&l=english&cc=us`,
    `https://store.steampowered.com/api/appdetails?appids=${encodeURIComponent(appId)}&l=english&cc=gb`
  ];

  let payload = null;
  for (const apiUrl of urlsToTry) {
    const json = await fetchSteamJsonViaProxy(apiUrl, `/api/steam/appdetails/${encodeURIComponent(appId)}`);
    const candidate = json?.[appId]?.data || json?.data || null;
    if (candidate && typeof candidate === "object" && (candidate.developers || candidate.publishers || candidate.name)) {
      payload = candidate;
      break;
    }
  }

  if (payload) {
    const platforms = [];
    if (payload.platforms?.windows) platforms.push("Windows");
    if (payload.platforms?.mac) platforms.push("macOS");
    if (payload.platforms?.linux) platforms.push("Linux");

    const trailerSources = [];
    const hlsSources = [];
    if (Array.isArray(payload.movies) && payload.movies.length) {
      for (const m of payload.movies) {
        if (!m || typeof m !== "object") continue;
        const addUrl = (arr, u) => {
          if (typeof u === "string" && u.trim()) {
            arr.push(u.trim().replace(/^http:\/\//i, "https://"));
          }
        };
        addUrl(trailerSources, m.mp4?.max);
        addUrl(trailerSources, m.mp4?.["480"]);
        addUrl(trailerSources, m.webm?.max);
        addUrl(trailerSources, m.webm?.["480"]);
        addUrl(hlsSources, m.hls_h264);
        if (m.id) {
          const c = buildMovieCandidates(m.id);
          trailerSources.push(...c.direct);
          hlsSources.push(...c.hls);
        }
        if (trailerSources.length || hlsSources.length) break;
      }
    }

    // Merge known movieId fallbacks (covers Cyberpunk 2077, GTA V, etc.)
    trailerSources.push(...knownMovie.direct);
    hlsSources.push(...knownMovie.hls);

    const parsed = {
      developers: cleanListOrString(payload.developers) || known.developers || "—",
      publishers: cleanListOrString(payload.publishers) || known.publishers || "—",
      releaseDate: cleanListOrString(payload.release_date) || known.releaseDate || "—",
      platforms: platforms.length ? platforms : ["Windows PC"],
      metacritic: Number(payload.metacritic?.score || known.metacritic || 0),
      supportedLanguages: payload.supported_languages || "",
      requirements: payload.pc_requirements || {},
      trailerSources: [...new Set(trailerSources)],
      hlsSources: [...new Set(hlsSources)],
      dlcs: []
    };

    steamDetailsCache[appId] = parsed;

    if (activeModalGameId === Number(game.id)) {
      renderSteamMetaGrid(game, parsed);
      renderMetacriticBadge(parsed.metacritic);
      if (parsed.trailerSources.length || parsed.hlsSources.length) {
        bindModalTrailer(parsed.trailerSources, parsed.hlsSources, appId, game.n);
      }
    }

    if (Array.isArray(payload.dlc) && payload.dlc.length) {
      const fetchedDlcs = await fetchSteamDlcDetails(payload.dlc);
      parsed.dlcs = fetchedDlcs;
      if (fetchedDlcs.length && activeModalGameId === Number(game.id)) {
        renderModalDlcs(fetchedDlcs);
      }
    }
  } else if (activeModalGameId === Number(game.id)) {
    const fallbackParsed = {
      developers: deepFindMeta(game, ["developers", "developer", "dev"]) || known.developers || "—",
      publishers: deepFindMeta(game, ["publishers", "publisher", "pub"]) || known.publishers || "—",
      releaseDate: deepFindMeta(game, ["release_date", "releaseDate", "released"]) || known.releaseDate || "—",
      trailerSources: knownMovie.direct,
      hlsSources: knownMovie.hls
    };
    renderSteamMetaGrid(game, fallbackParsed);
    if (fallbackParsed.trailerSources.length || fallbackParsed.hlsSources.length) {
      bindModalTrailer(fallbackParsed.trailerSources, fallbackParsed.hlsSources, appId, game.n);
    }
  }
}



// =====================================
// FEATURE #9: FEATURED SPOTLIGHT CAROUSEL
// =====================================
function initSpotlightCarousel() {
  const section = $("spotlightSection");
  if (!section || !games.length) return;

  spotlightGames = [...games]
    .sort((a, b) => calcDiscount(b) - calcDiscount(a) || Number(b.p || 0) - Number(a.p || 0))
    .slice(0, 4);

  if (!spotlightGames.length) {
    section.hidden = true;
    return;
  }

  section.hidden = false;
  spotlightIndex = 0;
  renderSpotlightSlide();

  if (spotlightTimer) clearInterval(spotlightTimer);
  spotlightTimer = setInterval(() => {
    spotlightIndex = (spotlightIndex + 1) % spotlightGames.length;
    renderSpotlightSlide();
  }, 6000);
}

function renderSpotlightSlide() {
  if (!spotlightGames.length) return;
  const game = spotlightGames[spotlightIndex];
  const bg = $("spotlightBg");
  const title = $("spotlightTitle");
  const desc = $("spotlightDesc");
  const actions = $("spotlightActions");
  const dots = $("spotlightDots");

  if (bg) {
    const cands = heroImageCandidates(game);
    if (cands.length) bindImageWithFallback(bg, cands, () => {});
  }
  if (title) title.textContent = game.n || "FEATURED GAME";
  if (desc) {
    const enDesc = String(game.description || "Discover one of our top highlighted deals in Shadow Mark Store.")
      .replace(/\s+/g, " ")
      .trim();
    if (currentLang === "ar") {
      const cachedAr = getLocalArabicDesc(game);
      desc.textContent = cachedAr || enDesc;
      if (!cachedAr && game.description) {
        const targetGameId = game.id;
        translateTextToArabic(enDesc).then(arText => {
          if (arText && arText !== enDesc) {
            descArCache[String(targetGameId)] = arText;
            saveStorage(DESC_AR_CACHE_KEY, descArCache);
            if (currentLang === "ar" && spotlightGames[spotlightIndex]?.id === targetGameId && $("spotlightDesc")) {
              $("spotlightDesc").textContent = arText;
            }
          }
        });
      }
    } else {
      desc.textContent = enDesc;
    }
  }

  if (actions) {
    actions.replaceChildren();
    const disc = calcDiscount(game);
    const priceBox = document.createElement("div");
    priceBox.className = "spotlight-price-box";
    if (disc > 0) {
      const b = document.createElement("span");
      b.className = "spotlight-disc";
      b.textContent = `-${disc}%`;
      const s = document.createElement("s");
      s.textContent = money(game.o);
      priceBox.append(b, s);
    }
    const strong = document.createElement("strong");
    strong.textContent = money(game);
    priceBox.appendChild(strong);

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "add";
    addBtn.dataset.a = game.id;
    addBtn.style.height = "40px";
    addBtn.style.padding = "0 18px";
    addBtn.innerHTML = `<span class="btn-label">${tr("addToCart")}</span><span class="btn-icon">+</span>`;

    const detBtn = document.createElement("button");
    detBtn.type = "button";
    detBtn.className = "details-btn";
    detBtn.dataset.details = game.id;
    detBtn.style.height = "40px";
    detBtn.style.padding = "0 16px";
    detBtn.textContent = tr("viewDetailsBtn");

    actions.append(priceBox, addBtn, detBtn);
  }

  if (dots) {
    dots.replaceChildren();
    spotlightGames.forEach((_, idx) => {
      const d = document.createElement("button");
      d.type = "button";
      d.className = "spotlight-dot" + (idx === spotlightIndex ? " on" : "");
      d.setAttribute("aria-label", `Slide ${idx + 1}`);
      d.onclick = () => {
        spotlightIndex = idx;
        renderSpotlightSlide();
      };
      dots.appendChild(d);
    });
  }
}

// =====================================
// FEATURE #3: RECENTLY VIEWED HELPERS
// =====================================
function recordRecentlyViewed(gameId) {
  const id = Number(gameId);
  if (!id) return;
  recentIds = [id, ...recentIds.filter(x => Number(x) !== id)].slice(0, 4);
  saveStorage(STORAGE_RECENT_KEY, recentIds);
  renderRecentlyViewed();
}

function renderRecentlyViewed() {
  const strip = $("recentStrip");
  const list = $("recentList");
  if (!strip || !list) return;

  const validGames = recentIds.map(byId).filter(Boolean).slice(0, 4);
  if (!validGames.length) {
    strip.hidden = true;
    list.replaceChildren();
    return;
  }

  strip.hidden = false;
  list.replaceChildren();
  validGames.forEach(game => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "recent-item";
    btn.dataset.details = game.id;

    const img = document.createElement("img");
    img.className = "recent-thumb";
    img.alt = game.n || "";
    const cands = cardImageCandidates(game);
    if (cands.length) bindImageWithFallback(img, cands, () => img.remove());

    const meta = document.createElement("div");
    meta.className = "recent-meta";

    const name = document.createElement("span");
    name.className = "recent-name";
    name.textContent = game.n || "Unknown";

    const price = document.createElement("span");
    price.className = "recent-price";
    price.textContent = money(game);

    meta.append(name, price);
    btn.append(img, meta);
    list.appendChild(btn);
  });
}

// =====================================
// FEATURE #2: SIMILAR / RELATED GAMES
// =====================================
function renderRelatedGames(currentGame) {
  const section = $("modalRelatedSection");
  const grid = $("modalRelatedGrid");
  if (!section || !grid) return;

  const targetGenres = new Set(genresOf(currentGame).map(g => g.toLowerCase()));
  const scored = games
    .filter(g => Number(g.id) !== Number(currentGame.id))
    .map(g => {
      const overlap = genresOf(g).filter(x => targetGenres.has(x.toLowerCase())).length;
      return { game: g, overlap, discount: calcDiscount(g) };
    })
    .sort((a, b) => b.overlap - a.overlap || b.discount - a.discount)
    .slice(0, 3)
    .map(x => x.game);

  grid.replaceChildren();
  if (!scored.length) {
    section.hidden = true;
    return;
  }

  section.hidden = false;
  scored.forEach(rel => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "related-card";
    card.onclick = () => {
      openGameDetails(rel.id);
      const panel = $("modalPanel");
      if (panel) panel.scrollTo({ top: 0, behavior: "smooth" });
    };

    const img = document.createElement("img");
    img.alt = rel.n || "";
    const cands = cardImageCandidates(rel);
    if (cands.length) bindImageWithFallback(img, cands, () => img.remove());

    const body = document.createElement("div");
    body.className = "related-card-body";

    const title = document.createElement("span");
    title.className = "related-card-title";
    title.textContent = rel.n || "Game";

    const bottom = document.createElement("div");
    bottom.className = "related-card-bottom";

    const price = document.createElement("span");
    price.className = "related-card-price";
    price.textContent = money(rel);

    bottom.appendChild(price);
    const disc = calcDiscount(rel);
    if (disc > 0) {
      const badge = document.createElement("span");
      badge.className = "related-card-badge";
      badge.textContent = `-${disc}%`;
      bottom.appendChild(badge);
    }

    body.append(title, bottom);
    card.append(img, body);
    grid.appendChild(card);
  });
}

// =====================================
// FEATURE #1: COMPARE GAMES LOGIC
// =====================================
function toggleCompareGame(gameId) {
  const id = Number(gameId);
  if (!id) return;
  if (compareIds.includes(id)) {
    compareIds = compareIds.filter(x => x !== id);
  } else {
    if (compareIds.length >= 3) {
      compareIds.shift();
    }
    compareIds.push(id);
  }
  updateCompareDock();
  renderGames();
}

function updateCompareDock() {
  const dock = $("compareDock");
  const itemsWrap = $("compareDockItems");
  const openBtn = $("openCompareBtn");
  if (!dock || !itemsWrap || !openBtn) return;

  const selected = compareIds.map(byId).filter(Boolean);
  if (!selected.length) {
    dock.classList.remove("open");
    itemsWrap.replaceChildren();
    return;
  }

  dock.classList.add("open");
  itemsWrap.replaceChildren();
  selected.forEach(g => {
    const chip = document.createElement("div");
    chip.className = "compare-chip";
    const name = document.createElement("span");
    name.textContent = g.n;
    const rm = document.createElement("button");
    rm.type = "button";
    rm.textContent = "×";
    rm.setAttribute("aria-label", "Remove from compare");
    rm.onclick = () => toggleCompareGame(g.id);
    chip.append(name, rm);
    itemsWrap.appendChild(chip);
  });

  openBtn.disabled = selected.length < 2;
  openBtn.textContent = tr("compareBtn")(selected.length);
}

function compareRequirementValue(game, key, type = "minimum") {
  const cached = steamDetailsCache[steamAppId(game)] || {};
  const req = game.requirements || {};
  const cachedReq = cached.requirements || {};
  const pc = req.pc || req;
  const html = type === "recommended"
    ? (pc.recommended || cachedReq.recommended || "")
    : (pc.minimum || cachedReq.minimum || pc.recommended || cachedReq.recommended || "");
  const lines = plainRequirement(html);
  const aliases = {
    os: /^OS\s*:/i,
    processor: /^Processor\s*:/i,
    graphics: /^Graphics\s*:/i,
    memory: /^Memory\s*:/i,
    storage: /^(Storage|Hard Drive|Hard Disk)\s*:/i,
    sound: /^Sound Card\s*:/i
  };
  const line = lines.find(value => aliases[key]?.test(value));
  return line ? line.replace(/^[^:]+:\s*/i, "") : "—";
}

async function hydrateCompareDetails(game) {
  // One canonical Steam metadata cache is shared by the details modal and comparison.
  // This prevents one view from overwriting or bypassing fields fetched by the other.
  await hydrateRealSteamDetails(game);
}

function openCompareModal() {
  const selected = compareIds.map(byId).filter(Boolean);
  if (selected.length < 2) return;
  const wrap = $("compareTableWrap");
  if (!wrap) return;

  const renderTable = () => {
    const lowestPrice = Math.min(...selected.map(g => Number(g.p || 0)));
    const highestDiscount = Math.max(...selected.map(g => calcDiscount(g)));
    const rows = [
      { label: tr("cmpPrice"), render: g => { const val = Number(g.p || 0); return `<span class="${val === lowestPrice ? "compare-win" : ""}">${money(val)}${val === lowestPrice ? tr("cmpBest") : ""}</span>`; } },
      { label: tr("cmpDiscount"), render: g => { const d = calcDiscount(g); return d ? `<span class="${d === highestDiscount && d > 0 ? "compare-win" : ""}">-${d}%</span>` : "—"; } },
      { label: tr("cmpGenres"), render: g => genresOf(g).map(trGenre).join(" • ") || "—" },
      { label: tr("cmpDev"), render: g => steamDetailsCache[steamAppId(g)]?.developers || deepFindMeta(g, ["developers", "developer"]) || (KNOWN_STEAM_META[steamAppId(g)] || {}).developers || "—" },
      { label: currentLang === "ar" ? "الناشر" : "PUBLISHER", render: g => steamDetailsCache[steamAppId(g)]?.publishers || deepFindMeta(g, ["publishers", "publisher"]) || (KNOWN_STEAM_META[steamAppId(g)] || {}).publishers || "—" },
      { label: tr("cmpRel"), render: g => steamDetailsCache[steamAppId(g)]?.releaseDate || deepFindMeta(g, ["release_date", "releaseDate"]) || (KNOWN_STEAM_META[steamAppId(g)] || {}).releaseDate || "—" },
      { label: "METACRITIC", render: g => {
        const score = Number(steamDetailsCache[steamAppId(g)]?.metacritic || g.metacritic || (KNOWN_STEAM_META[steamAppId(g)] || {}).metacritic || 0);
        return score > 0 ? `<strong class="meta-num">${score}</strong> / 100` : (currentLang === "ar" ? "لا يوجد تقييم نقدي" : "Not rated");
      } },
      { label: currentLang === "ar" ? "المنصات" : "PLATFORMS", render: g => cleanListOrString(steamDetailsCache[steamAppId(g)]?.platforms || g.platforms || ["Windows PC"]) || "—" },
      { label: currentLang === "ar" ? "اللغات" : "LANGUAGES", render: g => { const raw = steamDetailsCache[steamAppId(g)]?.supportedLanguages || g.supported_languages || g.languages || ""; return parseSupportedLanguages(raw).display || cleanListOrString(raw) || "—"; } },
      { label: currentLang === "ar" ? "نظام التشغيل (الحد الأدنى)" : "MINIMUM OS", render: g => compareRequirementValue(g, "os") },
      { label: currentLang === "ar" ? "المعالج (الحد الأدنى)" : "MINIMUM PROCESSOR", render: g => compareRequirementValue(g, "processor") },
      { label: tr("cmpGpu"), render: g => compareRequirementValue(g, "graphics") },
      { label: tr("cmpRam"), render: g => compareRequirementValue(g, "memory") },
      { label: tr("cmpStorage"), render: g => extractStorageSize(g) || compareRequirementValue(g, "storage") },
      { label: currentLang === "ar" ? "المعالج (الموصى به)" : "RECOMMENDED PROCESSOR", render: g => compareRequirementValue(g, "processor", "recommended") },
      { label: currentLang === "ar" ? "كارت الشاشة (الموصى به)" : "RECOMMENDED GRAPHICS", render: g => compareRequirementValue(g, "graphics", "recommended") },
      { label: currentLang === "ar" ? "الذاكرة (الموصى بها)" : "RECOMMENDED MEMORY", render: g => compareRequirementValue(g, "memory", "recommended") },
      { label: tr("cmpAction"), render: g => `<button class="add" type="button" data-a="${g.id}" style="width:100%"><span class="btn-label">${tr("addToCart")}</span><span class="btn-icon">+</span></button>` }
    ];

    let html = `<table class="compare-table"><thead><tr><th class="row-label">${tr("cmpFeature")}</th>`;
    selected.forEach(g => {
      const imgUrl = steamHeaderUrl(g) || g.image || "";
      html += `<th><div class="compare-game-head">${imgUrl ? `<img src="${imgUrl}" alt="">` : ""}<strong>${g.n}</strong></div></th>`;
    });
    html += `</tr></thead><tbody>`;
    rows.forEach(row => {
      html += `<tr><th class="row-label">${row.label}</th>`;
      selected.forEach(g => html += `<td>${row.render(g)}</td>`);
      html += `</tr>`;
    });
    html += `</tbody></table>`;
    wrap.innerHTML = html;
  };

  renderTable();
  const modal = $("compareModal");
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  Promise.all(selected.map(hydrateCompareDetails)).then(() => {
    if (modal.classList.contains("open")) renderTable();
  });
}

function closeCompareModal() {
  const modal = $("compareModal");
  if (!modal) return;
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
}

// =====================================
// FEATURE #6: SKELETON LOADING & 3D CARD TILT
// =====================================
function renderSkeletonCards(count = 8) {
  const grid = $("grid");
  if (!grid) return;
  grid.innerHTML = "";
  for (let i = 0; i < count; i++) {
    const sk = document.createElement("div");
    sk.className = "skeleton-card";
    sk.innerHTML = `
      <div class="skeleton-art"></div>
      <div class="skeleton-body">
        <div class="skeleton-line w-75"></div>
        <div class="skeleton-line w-50"></div>
        <div class="skeleton-line w-100"></div>
      </div>
    `;
    grid.appendChild(sk);
  }
}

function attach3DTilt(card) {
  const glare = document.createElement("div");
  glare.className = "card-glare";
  card.appendChild(glare);

  card.addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse") return;
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const rx = ((y / rect.height) - 0.5) * -7;
    const ry = ((x / rect.width) - 0.5) * 7;
    card.style.transform = `perspective(850px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-6px)`;
    card.style.setProperty("--gx", `${x}px`);
    card.style.setProperty("--gy", `${y}px`);
  });

  card.addEventListener("pointerleave", () => {
    card.style.transform = "";
  });
}

function openGameDetails(id) {
  const game = byId(id);
  if (!game) return;
  activeModalGameId = Number(game.id);
  recordRecentlyViewed(game.id);
  stopModalTrailer();

  $("modalTitle").textContent = game.n || "GAME DETAILS";

  // 1. Live SteamDB Player Stats
  hydrateLiveSteamStats(game, $("modalLiveStats"));

  // 2. Description
  const rawEnDesc = String(game.description || (currentLang === "ar" ? "لا يوجد وصف متاح." : "No description provided.")).replace(/\s+/g, " ").trim();
  const descriptionNode = $("modalDescription");
  const descriptionToggle = $("descriptionToggle");
  const descriptionLimit = 280;

  const applyModalDescText = textVal => {
    const cleanText = String(textVal || "").trim();
    descriptionNode.dataset.expanded = "false";
    const needsExpansion = cleanText.length > descriptionLimit;
    descriptionNode.textContent = needsExpansion
      ? cleanText.slice(0, descriptionLimit).trimEnd() + "…"
      : cleanText;
    descriptionToggle.hidden = !needsExpansion;
    descriptionToggle.textContent = tr("readMore");
    descriptionToggle.onclick = () => {
      const expanded = descriptionNode.dataset.expanded === "true";
      descriptionNode.dataset.expanded = expanded ? "false" : "true";
      descriptionNode.textContent = expanded
        ? cleanText.slice(0, descriptionLimit).trimEnd() + "…"
        : cleanText;
      descriptionToggle.textContent = expanded ? tr("readMore") : tr("showLess");
    };
  };

  if (currentLang === "ar") {
    const cachedAr = getLocalArabicDesc(game);
    applyModalDescText(cachedAr || rawEnDesc);
    if (!cachedAr && game.description) {
      const targetId = Number(game.id);
      translateTextToArabic(rawEnDesc).then(arText => {
        if (arText && arText !== rawEnDesc) {
          descArCache[String(targetId)] = arText;
          saveStorage(DESC_AR_CACHE_KEY, descArCache);
          if (currentLang === "ar" && activeModalGameId === targetId) {
            applyModalDescText(arText);
          }
        }
      });
    }
  } else {
    applyModalDescText(rawEnDesc);
  }

  // 3. Hero Banner + Ambient Blurred Game Backdrop + Dominant Color Extraction
  const heroArt = $("modalHeroArt");
  const ambientBg = $("modalAmbientBg");
  heroArt.replaceChildren();

  const heroCandidates = heroImageCandidates(game);
  const backdropCandidates = [...new Set([...cardImageCandidates(game), ...heroCandidates])];

  if (ambientBg) {
    ambientBg.style.opacity = "0";
    if (backdropCandidates.length) {
      bindImageWithFallback(
        ambientBg,
        backdropCandidates,
        () => { ambientBg.style.opacity = "0"; },
        loadedBg => {
          ambientBg.style.opacity = "1";
          applyDominantColorTint(loadedBg);
        }
      );
    }
  }

  if (heroCandidates.length) {
    const modalImage = document.createElement("img");
    modalImage.alt = game.n ? `${game.n} artwork` : "Game artwork";
    bindImageWithFallback(
      modalImage,
      heroCandidates,
      () => modalImage.remove(),
      loadedSrc => {
        applyDominantColorTint(loadedSrc);
      }
    );
    heroArt.appendChild(modalImage);
  }

  // 4. Transparent Steam Logo Overlay (logo.png)
  const logoImg = $("modalSteamLogo");
  const logoUrl = game.logo || libraryLogoUrl(game);
  if (logoImg) {
    logoImg.hidden = true;
    logoImg.removeAttribute("src");
    if (logoUrl) {
      logoImg.onload = () => { logoImg.hidden = false; };
      logoImg.onerror = () => { logoImg.hidden = true; };
      logoImg.src = logoUrl;
    }
  }

  // 5. Official Steam Trailer Toggle (directly on Hero Artwork)
  const appIdForTrailer = steamAppId(game);
  const knownMovieInit = buildMovieCandidates((KNOWN_STEAM_META[appIdForTrailer] || {}).movieId);
  const trailerUrl = trailerUrlOf(game);
  const initDirect = [...new Set([trailerUrl, ...knownMovieInit.direct].filter(Boolean))];
  const initHls = [...new Set(knownMovieInit.hls)];
  const trailerBtn = $("trailerToggleBtn");
  if (trailerBtn) trailerBtn.hidden = true;
  if (initDirect.length || initHls.length) {
    bindModalTrailer(initDirect, initHls, appIdForTrailer, game.n);
  }

  // 6. ALWAYS 3 genres — ALL framed with yellow border
  const genres = $("modalGenres");
  genres.replaceChildren();
  genresOf(game).forEach(label => {
    const chip = document.createElement("span");
    chip.className = "spec-chip";
    chip.textContent = trGenre(label);
    genres.appendChild(chip);
  });

  // 7. Live Players + User Reviews & Metacritic & Arabic Support Badges
  const ratings = $("modalRatings");
  const liveStatsNode = $("modalLiveStats");
  ratings.replaceChildren();
  if (liveStatsNode) ratings.appendChild(liveStatsNode);

  const reviewScore = Number(game.reviewPercent || game.positivePercent || 0);
  const reviewCount = Number(game.reviewCount || game.totalReviews || 0);
  const reviewSummary = String(game.reviewSummary || "").trim();

  if (reviewSummary || reviewScore > 0) {
    const revBadge = document.createElement("span");
    revBadge.className = "steam-review-badge" + (reviewScore > 0 && reviewScore < 70 ? " mixed" : "");
    const rawLbl = (reviewSummary || (reviewScore >= 95 ? "OVERWHELMINGLY POSITIVE" : reviewScore >= 80 ? "VERY POSITIVE" : reviewScore >= 70 ? "MOSTLY POSITIVE" : "MIXED")).toUpperCase();
    const labelText = currentLang === "ar" ? (REVIEW_AR[rawLbl] || rawLbl) : rawLbl;
    const pctPart = reviewScore > 0 ? ` (${reviewScore}%${reviewCount > 0 ? " of " + formatInt(reviewCount) : ""})` : "";
    revBadge.textContent = `★ ${labelText}${pctPart}`;
    ratings.appendChild(revBadge);
  }

  const metaScore = Number(game.metacritic || 0);
  if (metaScore > 0) {
    const metaBadge = document.createElement("span");
    metaBadge.className = "metacritic-badge";
    metaBadge.innerHTML = `<span class="meta-num">${metaScore}</span> ${tr("metacritic")}`;
    ratings.appendChild(metaBadge);
  }

  const langs = Array.isArray(game.languages) ? game.languages.join(" ") : String(game.languages || "");
  if (game.arabicSupport === true || /arabic|عربي/i.test(langs)) {
    const arBadge = document.createElement("span");
    arBadge.className = "arabic-badge";
    arBadge.textContent = tr("arabicSupported");
    ratings.appendChild(arBadge);
  }

  // 8. Steam Metadata Grid (Developer, Publisher, Release Date, Platforms, Storage) + Real Steam AppDetails Hydration
  renderSteamMetaGrid(game);
  hydrateRealSteamDetails(game);

  // 9. 4 Photos from game
  const rawShots = [...(game.screenshots || []), ...(game.images || [])]
    .map(screenshotUrl)
    .filter(Boolean);
  modalShotList = [...new Set(rawShots)].slice(0, 4);
  renderModalScreenshots();

  // 10. Modern Purchase Bar + SteamDB Historical Low
  const purchase = $("modalPurchase");
  purchase.replaceChildren();

  const discountPct = calcDiscount(game);
  const currPriceVal = Number(game.p || 0);
  const historicalLow = Number(game.historicalLow || game.lowestPrice || 0);

  const priceMeta = document.createElement("div");
  priceMeta.className = "purchase-meta";

  const tagRow = document.createElement("div");
  tagRow.className = "purchase-tag-row";

  const priceTag = document.createElement("span");
  priceTag.className = "purchase-tag";
  priceTag.textContent = discountPct > 0 ? tr("specialOffer") : tr("standardEdition");
  tagRow.appendChild(priceTag);

  if (historicalLow > 0) {
    const lowBadge = document.createElement("span");
    const isAtLow = currPriceVal <= historicalLow + 0.01;
    lowBadge.className = "historical-low-badge" + (isAtLow ? " is-lowest" : "");
    lowBadge.textContent = isAtLow
      ? tr("historicalLow")(money(historicalLow))
      : tr("lowestRecorded")(money(historicalLow));
    tagRow.appendChild(lowBadge);
  } else if (discountPct >= 50) {
    const lowBadge = document.createElement("span");
    lowBadge.className = "historical-low-badge is-lowest";
    lowBadge.textContent = tr("deepDiscount")(discountPct);
    tagRow.appendChild(lowBadge);
  }

  const priceRow = document.createElement("div");
  priceRow.className = "purchase-numbers";

  if (discountPct > 0) {
    const discountBadge = document.createElement("span");
    discountBadge.className = "purchase-discount";
    discountBadge.textContent = `-${discountPct}%`;
    priceRow.appendChild(discountBadge);

    const oldPrice = document.createElement("s");
    oldPrice.textContent = money(game.o);
    priceRow.appendChild(oldPrice);
  }

  const currentPrice = document.createElement("strong");
  // Use the catalog selling price here, matching the storefront card.
  // Passing the whole game object can override it with live Steam regional pricing.
  currentPrice.textContent = money(game.p);
  priceRow.appendChild(currentPrice);

  priceMeta.append(tagRow, priceRow);

  const addBtn = document.createElement("button");
  addBtn.className = "purchase-add";
  addBtn.type = "button";
  addBtn.dataset.a = game.id;
  addBtn.innerHTML = `<span class="btn-label">${tr("addToCart")}</span><span class="btn-icon">+</span>`;

  purchase.append(priceMeta, addBtn);

  // 11. DLCs & Expansions (rendered from game.dlcs or hydrated live from Steam DLC IDs)
  renderModalDlcs(game.dlcs);

  // 12. System Requirements
  const specs = $("modalSpecs");
  specs.replaceChildren();
  const req = game.requirements || {};
  const pc = req.pc || req;
  const groups = [
    [tr("minimum"), plainRequirement(pc.minimum)],
    [tr("recommended"), plainRequirement(pc.recommended)]
  ];

  groups.forEach(([heading, lines]) => {
    const block = document.createElement("section");
    block.className = "spec-card";
    const h = document.createElement("h4");
    h.textContent = heading;
    block.appendChild(h);

    if (!lines.length) {
      const p = document.createElement("p");
      p.className = "spec-empty";
      p.textContent = tr("specsUnavailable");
      block.appendChild(p);
    } else {
      const ul = document.createElement("ul");
      lines.forEach(line => {
        const li = document.createElement("li");
        li.textContent = trSpecLine(line);
        ul.appendChild(li);
      });
      block.appendChild(ul);
    }
    specs.appendChild(block);
  });

  // 13. Similar / Related Games
  renderRelatedGames(game);

  const modal = $("gameModal");
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
}

function closeGameDetails() {
  const modal = $("gameModal");
  if (!modal) return;
  stopModalTrailer();
  activeModalGameId = null;
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("modal-open");
}

// =====================================
// FLASHLIGHT (CENTERED + AMBIENT) & TICKER
// =====================================
const heroSection = $("heroSection");
if (heroSection) {
  heroSection.classList.add("ambient");
  heroSection.addEventListener("pointermove", event => {
    const rect = heroSection.getBoundingClientRect();
    heroSection.classList.remove("ambient");
    heroSection.style.setProperty("--mx", (event.clientX - rect.left) + "px");
    heroSection.style.setProperty("--my", (event.clientY - rect.top) + "px");
    const hint = $("hint");
    if (hint) hint.style.opacity = "0";
  });
}

const ticker = "NEW DROPS ★ WEEKEND SALE UP TO 70% OFF ★ MARK YOUR FAVORITES ★ PLAY IN THE DARK ★ ";
if ($("tickTxt")) {
  $("tickTxt").textContent = ticker.repeat(4);
}

// =====================================
// CATEGORIES FILTER
// =====================================
function refreshCategories() {
  const used = new Set();
  games.forEach(game => {
    genresOf(game).forEach(genre => used.add(genre));
  });
  categories = [...used].sort((a, b) => a.localeCompare(b));
  if (cat !== "All" && !used.has(cat)) {
    cat = "All";
  }
  renderCategories();
}

function renderCategories() {
  const container = $("chips");
  if (!container) return;

  container.innerHTML = "";
  const visibleCategories = categories.slice(0, 3);
  const hiddenCategories = categories.slice(3);

  ["All", ...visibleCategories].forEach(category => {
    const button = document.createElement("button");
    button.className = "chip" + (category === cat ? " on" : "");
    button.textContent = trGenre(category);
    button.addEventListener("click", () => {
      cat = category;
      renderCategories();
      renderGames();
    });
    container.appendChild(button);
  });

  if (hiddenCategories.length) {
    const moreWrap = document.createElement("div");
    moreWrap.className = "category-more-wrap";

    const moreButton = document.createElement("button");
    moreButton.type = "button";
    moreButton.className = "chip category-more";
    moreButton.textContent = tr("moreBtn");
    moreButton.setAttribute("aria-expanded", "false");

    const menu = document.createElement("div");
    menu.className = "category-more-menu";
    menu.hidden = true;

    hiddenCategories.forEach(category => {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "category-more-option" + (category === cat ? " on" : "");
      option.textContent = trGenre(category);
      option.addEventListener("click", () => {
        cat = category;
        renderCategories();
        renderGames();
      });
      menu.appendChild(option);
    });

    moreButton.addEventListener("click", () => {
      const isOpen = !menu.hidden;
      menu.hidden = isOpen;
      moreButton.setAttribute("aria-expanded", String(!isOpen));
      moreButton.textContent = isOpen ? tr("moreBtn") : tr("lessBtn");
    });

    moreWrap.append(moreButton, menu);
    container.appendChild(moreWrap);
  }
}

// =====================================
// UNIFORM GAME CARDS RENDERER + SORTING
// =====================================
function sortGamesList(list) {
  const copy = [...list];
  if (sortBy === "discount") {
    copy.sort((a, b) => calcDiscount(b) - calcDiscount(a));
  } else if (sortBy === "price-asc") {
    copy.sort((a, b) => Number(a.p || 0) - Number(b.p || 0));
  } else if (sortBy === "price-desc") {
    copy.sort((a, b) => Number(b.p || 0) - Number(a.p || 0));
  } else if (sortBy === "name-asc") {
    copy.sort((a, b) => String(a.n || "").localeCompare(String(b.n || "")));
  }
  return copy;
}

function buildGameCard(game, index) {
    const discountPct = calcDiscount(game);

    const card = document.createElement("article");
    card.className = "card";
    card.style.animationDelay = Math.min(index * 40, 320) + "ms";

    const art = document.createElement("div");
    art.className = "art";
    art.dataset.details = game.id;

    const candidates = cardImageCandidates(game);
    if (candidates.length) {
      const img = document.createElement("img");
      img.alt = game.n ? `${game.n} cover` : "Game cover";
      img.loading = "lazy";
      bindImageWithFallback(img, candidates, () => img.remove());
      art.appendChild(img);
    }

    if (discountPct > 0) {
      const sale = document.createElement("div");
      sale.className = "sale c";
      sale.textContent = `-${discountPct}%`;
      card.appendChild(sale);
    }

    const star = document.createElement("button");
    star.className = "mark" + (marked[game.id] ? " on" : "");
    star.textContent = "★";
    star.dataset.m = game.id;
    star.setAttribute("aria-label", "Mark " + game.n);
    card.appendChild(star);

    const info = document.createElement("div");
    info.className = "info";

    const title = document.createElement("h3");
    title.className = "game-title";
    title.textContent = game.n || "Unknown Game";
    title.title = game.n || "";

    // ALWAYS 3 genres in every card
    const genresWrap = document.createElement("div");
    genresWrap.className = "card-genres";
    genresOf(game).forEach(g => {
      const pill = document.createElement("span");
      pill.className = "card-genre-pill";
      pill.textContent = trGenre(g);
      genresWrap.appendChild(pill);
    });

    const bottom = document.createElement("div");
    bottom.className = "card-bottom";

    const offer = document.createElement("div");
    offer.className = "card-offer";

    const price = document.createElement("div");
    price.className = "price c";
    if (discountPct > 0) {
      const old = document.createElement("s");
      old.textContent = money(game.o);
      price.appendChild(old);
    }
    const curr = document.createElement("span");
    curr.className = "current-price";
    curr.textContent = money(game);
    price.appendChild(curr);

    offer.appendChild(price);

    if (discountPct > 0) {
      const badge = document.createElement("span");
      badge.className = "card-discount";
      badge.textContent = `-${discountPct}%`;
      offer.appendChild(badge);
    }

    const actions = document.createElement("div");
    actions.className = "card-actions";

    const add = document.createElement("button");
    add.className = "add";
    add.dataset.a = game.id;
    add.innerHTML = `<span class="btn-label">${tr("addToCart")}</span><span class="btn-icon">+</span>`;
    add.setAttribute("aria-label", `Add ${game.n || "game"} to cart`);

    const details = document.createElement("button");
    details.className = "details-btn";
    details.textContent = tr("detailsBtn");
    details.dataset.details = game.id;

    const isCompared = compareIds.includes(Number(game.id));
    const cmpBtn = document.createElement("button");
    cmpBtn.type = "button";
    cmpBtn.className = "compare-card-btn" + (isCompared ? " on" : "");
    cmpBtn.dataset.cmp = game.id;
    cmpBtn.title = "Compare game";
    cmpBtn.textContent = isCompared ? "⇄ ✓" : "⇄";

    actions.append(add, details, cmpBtn);
    bottom.append(offer, actions);
    info.append(title, genresWrap, bottom);
    card.append(art, info);

    attach3DTilt(card);
    return card;
}

// ---- Home page sections: reuse the exact same card (buildGameCard) ----
function renderHomeSections() {
  const offers = $("offersGrid"), featured = $("featuredGrid"), recent = $("recentGrid");
  if (!offers && !featured && !recent) return;
  const shop = games.filter(g => g.productType !== "giftcard");
  const fill = (el, list) => {
    if (!el) return;
    el.innerHTML = "";
    list.slice(0, 4).forEach((g, i) => el.appendChild(buildGameCard(g, i)));
    const sec = el.closest(".home-sec");
    if (sec) sec.hidden = !list.length;
  };
  fill(offers, shop.filter(g => calcDiscount(g) > 0).sort((a, b) => calcDiscount(b) - calcDiscount(a)));
  fill(featured, shop);                       // catalog order = "Featured"
  fill(recent, [...shop].reverse());          // newest entries are at the end of the catalog
}

function renderGames() {
  const grid = $("grid");
  const resultsCount = $("resultsCount");
  if (!grid) return;
  renderHomeSections();

  const filtered = sortGamesList(
    games.filter(game => game.productType !== "giftcard" && (() => {
      const genres = genresOf(game);
      const matchesCategory = cat === "All" || genres.includes(cat);
      const matchesSearch = String(game.n || "").toLowerCase().includes(term);
      const matchesMarked = !onlyMarked || !!marked[game.id];
      const priceUsd = Number(game.p || 0);
      const disc = calcDiscount(game);
      let matchesQuick = true;
      if (quickFilter === "under10") matchesQuick = priceUsd > 0 && priceUsd <= 10;
      else if (quickFilter === "under20") matchesQuick = priceUsd > 0 && priceUsd <= 20;
      else if (quickFilter === "disc50") matchesQuick = disc >= 50;
      else if (quickFilter === "free") matchesQuick = priceUsd === 0;
      return matchesCategory && matchesSearch && matchesMarked && matchesQuick;
    })())
  );

  if (resultsCount) {
    resultsCount.textContent = games.length ? tr("gamesCount")(filtered.length) : "";
  }

  grid.innerHTML = "";

  if (!filtered.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = games.length ? tr("noGamesFiltered") : tr("noGamesYet");
    grid.appendChild(empty);
    return;
  }

  filtered.forEach((game, index) => {
    grid.appendChild(buildGameCard(game, index));
  });
}

// =====================================
// PERSISTENT CART & FAVORITES
// =====================================
function syncSavedStateWithCatalog() {
  if (!games.length) return;
  const validIds = new Set(games.map(g => Number(g.id)));
  cart = Array.isArray(cart) ? cart.map(Number).filter(id => validIds.has(id)) : [];
  saveStorage(STORAGE_CART_KEY, cart); syncCartCounter();

  const cleanMarked = {};
  Object.keys(marked || {}).forEach(id => {
    if (marked[id] && validIds.has(Number(id))) {
      cleanMarked[id] = true;
    }
  });
  marked = cleanMarked;
  saveStorage(STORAGE_MARKED_KEY, marked);
}

const PROMO_CODES = {
  SHADOW10: 0.10,
  VIP15: 0.15,
  MARK20: 0.20,
  SAVE25: 0.25
};

let appliedPromo = "";
let appliedDiscountRate = 0;
let suggestionCounter = Math.floor(Math.random() * 100);

function resolvePromoDiscount(code) {
  const clean = String(code || "").trim().toUpperCase();
  if (!clean) return 0;
  if (Object.prototype.hasOwnProperty.call(PROMO_CODES, clean)) {
    return PROMO_CODES[clean];
  }
  return 0;
}

function getGroupedCartItems() {
  const map = new Map();
  cart.forEach(rawId => {
    const id = Number(rawId);
    const game = byId(id);
    if (!game) return;
    if (!map.has(id)) {
      map.set(id, { game, qty: 0 });
    }
    map.get(id).qty += 1;
  });
  return [...map.values()];
}

function getDiscountRate() {
  return appliedPromo ? appliedDiscountRate : 0;
}

function getCartSubtotal() {
  return getGroupedCartItems().reduce((sum, entry) => {
    return sum + Number(entry.game.p || 0) * entry.qty;
  }, 0);
}

function getCartFinalTotal() {
  const sub = getCartSubtotal();
  return Math.max(0, sub - sub * getDiscountRate());
}

function syncCheckoutButtonState() {
  const btn = $("checkout");
  const chk = $("confirmOrderCheck");
  if (!btn) return;
  btn.disabled = !(cart.length > 0 && chk && chk.checked);
}

function setDrawerOpen(open) {
  $("drawer")?.classList.toggle("open", open);
  $("drawerBackdrop")?.classList.toggle("open", open);
}

function pickCrossCategorySuggestions() {
  if (!Array.isArray(games) || !games.length) return [];
  const cartIds = new Set(cart.map(Number));
  const cartCategories = new Set();

  cart.forEach(id => {
    const g = byId(id);
    if (!g) return;
    const list = Array.isArray(g.genres) && g.genres.length ? g.genres : (g.g ? [g.g] : []);
    list.forEach(c => cartCategories.add(String(c).trim().toLowerCase()));
  });

  const diffCatGames = games.filter(g => {
    if (cartIds.has(Number(g.id))) return false;
    const list = Array.isArray(g.genres) && g.genres.length ? g.genres : (g.g ? [g.g] : []);
    const primary = String(list[0] || g.g || "General").trim().toLowerCase();
    return !cartCategories.has(primary);
  });

  const pool = diffCatGames.length ? diffCatGames : games.filter(g => !cartIds.has(Number(g.id)));
  if (!pool.length) return [];

  const ordered = [...pool];
  const shift = Math.abs(suggestionCounter) % ordered.length;
  for (let i = 0; i < shift; i++) {
    ordered.push(ordered.shift());
  }

  const picked = [];
  const seenCats = new Set();
  for (const g of ordered) {
    const list = Array.isArray(g.genres) && g.genres.length ? g.genres : (g.g ? [g.g] : []);
    const catLabel = String(list[0] || g.g || "General");
    const catKey = catLabel.toLowerCase();
    if (!seenCats.has(catKey)) {
      picked.push({ game: g, category: catLabel });
      seenCats.add(catKey);
    }
    if (picked.length >= 2) break;
  }

  if (picked.length < 2) {
    for (const g of ordered) {
      if (picked.some(item => Number(item.game.id) === Number(g.id))) continue;
      const list = Array.isArray(g.genres) && g.genres.length ? g.genres : (g.g ? [g.g] : []);
      picked.push({ game: g, category: String(list[0] || g.g || "General") });
      if (picked.length >= 2) break;
    }
  }

  return picked;
}

function renderCartSuggestions() {
  const listEl = $("cartSuggestionsList");
  if (!listEl) return;
  const picks = pickCrossCategorySuggestions();
  if (!picks.length) {
    listEl.innerHTML = `<p class="empty">${tr("noMoreSuggestions")}</p>`;
    return;
  }

  listEl.innerHTML = picks.map(({ game, category }) => `
    <div class="cart-sug-card">
      <div class="cart-sug-meta">
        <div class="cart-sug-cat">${escapeHtml(category)}</div>
        <div class="cart-sug-title">${escapeHtml(game.n)}</div>
        <div class="cart-sug-price">${money(game)}</div>
      </div>
      <button type="button" class="cart-sug-add" data-sug-add="${game.id}">+</button>
    </div>
  `).join("");
}

function applyPromoCodeValue(rawCode) {
  const normalized = String(rawCode || "").trim().toUpperCase();
  const statusEl = $("promoStatus");
  if (!normalized) {
    appliedPromo = "";
    appliedDiscountRate = 0;
    localStorage.removeItem(STORAGE_PROMO_KEY);
    if (statusEl) {
      statusEl.textContent = "";
      statusEl.className = "promo-status";
    }
    drawCart();
    return;
  }

  const rate = resolvePromoDiscount(normalized);
  if (rate > 0) {
    appliedPromo = normalized;
    appliedDiscountRate = rate;
    localStorage.setItem(STORAGE_PROMO_KEY, appliedPromo);
    const pct = Math.round(rate * 100);
    if (statusEl) {
      statusEl.textContent = tr("promoApplied")(normalized, pct);
      statusEl.className = "promo-status ok";
    }
  } else {
    appliedPromo = "";
    appliedDiscountRate = 0;
    if (statusEl) {
      statusEl.textContent = tr("promoInvalid");
      statusEl.className = "promo-status err";
    }
  }
  drawCart();
}


function syncCartCounter() {
  const badge = $("cartCount");
  if (badge) badge.textContent = String(cart.length);
  const btn = $("cartBtn");
  if (btn) btn.setAttribute("aria-label", (typeof currentLang !== "undefined" && currentLang === "ar")
    ? `السلة (${cart.length})` : `Cart (${cart.length})`);
}

function drawCart() {
  syncCartCounter();
  const cartButton = $("cartBtn");
  const items = $("items");
  const totalElement = $("total");
  const subtotalEl = $("subtotalVal");
  if (!cartButton || !items || !totalElement) return;

  cartButton.setAttribute("aria-label", tr("cartBtn")(cart.length));
  items.innerHTML = "";

  const grouped = getGroupedCartItems();
  if (!grouped.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = tr("cartEmpty");
    items.appendChild(empty);
  } else {
    grouped.forEach(({ game, qty }) => {
      const card = document.createElement("div");
      card.className = "cart-item-card";

      const cover = document.createElement("div");
      cover.className = "cart-item-cover";
      cover.dataset.details = game.id;
      const candidates = cardImageCandidates(game);
      if (candidates.length) {
        const img = document.createElement("img");
        img.alt = game.n ? `${game.n} cover` : "Game cover";
        img.loading = "lazy";
        bindImageWithFallback(img, candidates, () => img.remove());
        cover.appendChild(img);
      }

      const body = document.createElement("div");
      body.className = "cart-item-body";

      const top = document.createElement("div");
      top.className = "cart-item-top";

      const title = document.createElement("div");
      title.className = "cart-item-title";
      title.textContent = game.n || "Unknown Game";
      title.dataset.details = game.id;

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "cart-item-remove";
      remove.textContent = "×";
      remove.dataset.removeId = game.id;
      remove.setAttribute("aria-label", "Remove " + game.n);

      top.append(title, remove);

      const genresWrap = document.createElement("div");
      genresWrap.className = "cart-item-genres";
      genresOf(game).forEach(g => {
        const pill = document.createElement("span");
        pill.className = "cart-item-genre";
        pill.textContent = trGenre(g);
        genresWrap.appendChild(pill);
      });

      const bottom = document.createElement("div");
      bottom.className = "cart-item-bottom";

      const qtyBox = document.createElement("div");
      qtyBox.className = "cart-qty-box";

      const decBtn = document.createElement("button");
      decBtn.type = "button";
      decBtn.className = "cart-qty-btn";
      decBtn.textContent = "−";
      decBtn.dataset.qtyDec = game.id;

      const qtyVal = document.createElement("span");
      qtyVal.className = "cart-qty-val";
      qtyVal.textContent = String(qty);

      const incBtn = document.createElement("button");
      incBtn.type = "button";
      incBtn.className = "cart-qty-btn";
      incBtn.textContent = "+";
      incBtn.dataset.qtyInc = game.id;

      qtyBox.append(decBtn, qtyVal, incBtn);

      const prices = document.createElement("div");
      prices.className = "cart-item-prices";
      const unitPrice = Number(game.p || 0);
      const lineTotal = unitPrice * qty;
      prices.innerHTML = `
        <span class="cart-item-unit">${money(game)}</span>
        <span class="cart-item-line-total">${money({ ...game, _qtyOverride: qty })}</span>
      `;

      bottom.append(qtyBox, prices);
      body.append(top, genresWrap, bottom);
      card.append(cover, body);
      items.appendChild(card);
    });
  }

  const subtotal = getCartSubtotal();
  const rate = getDiscountRate();
  const discountAmount = subtotal * rate;
  const finalTotal = Math.max(0, subtotal - discountAmount);

  if (subtotalEl) subtotalEl.textContent = money(subtotal);

  const discountRow = $("discountRow");
  const discountVal = $("discountVal");
  if (discountRow && discountVal) {
    if (cart.length > 0 && rate > 0) {
      discountRow.style.display = "flex";
      discountVal.textContent = `- ${money(discountAmount)} (${Math.round(rate * 100)}%)`;
    } else {
      discountRow.style.display = "none";
    }
  }

  totalElement.textContent = money(finalTotal);
  renderCartSuggestions();
  syncCheckoutButtonState();
}

function drawMarked() {
  const button = $("markedBtn");
  if (!button) return;
  const count = Object.values(marked).filter(Boolean).length;
  const badge = $("markedCount");
  if (badge) badge.textContent = String(count);
  button.setAttribute("aria-label", tr("markedBtn")(count));
  button.style.borderColor = onlyMarked ? "#ffc81e" : "";
}

document.addEventListener("click", event => {
  const add = event.target.closest("[data-a]");
  const mark = event.target.closest("[data-m]");
  const cmp = event.target.closest("[data-cmp]");
  const remove = event.target.closest("[data-r]");
  const details = event.target.closest("[data-details]");
  const closeModal = event.target.closest("[data-close-modal]");

  if (cmp) {
    toggleCompareGame(cmp.dataset.cmp);
    return;
  }
  if (details && !add && !mark && !cmp) openGameDetails(details.dataset.details);
  if (closeModal) closeGameDetails();

  if (add) {
    const gameId = Number(add.dataset.a);
    const game = byId(gameId);
    cart.push(gameId);
    saveStorage(STORAGE_CART_KEY, cart); syncCartCounter();
    drawCart();

    if (game) {
      showToast(game.n, money(game));
    }

    add.classList.remove("added-pop");
    void add.offsetWidth;
    add.classList.add("added-pop");
    add.innerHTML = `<span class="btn-label">${tr("added")}</span><span class="btn-icon">✓</span>`;
    add.disabled = true;

    const cartButton = $("cartBtn");
    if (cartButton) {
      cartButton.classList.remove("cart-bump");
      void cartButton.offsetWidth;
      cartButton.classList.add("cart-bump");
      window.setTimeout(() => cartButton.classList.remove("cart-bump"), 650);
    }

    window.setTimeout(() => {
      add.innerHTML = `<span class="btn-label">${tr("addToCart")}</span><span class="btn-icon">+</span>`;
      add.disabled = false;
      add.classList.remove("added-pop");
    }, 1050);
  }

  if (mark) {
    const id = mark.dataset.m;
    marked[id] = !marked[id];
    if (!marked[id]) delete marked[id];
    saveStorage(STORAGE_MARKED_KEY, marked);
    drawMarked();
    renderGames();
  }

  if (remove) {
    cart.splice(Number(remove.dataset.r), 1);
    saveStorage(STORAGE_CART_KEY, cart); syncCartCounter();
    drawCart();
  }
});

$("items")?.addEventListener("click", e => {
  const incBtn = e.target.closest("[data-qty-inc]");
  const decBtn = e.target.closest("[data-qty-dec]");
  const remBtn = e.target.closest("[data-remove-id]");

  if (incBtn) {
    cart.push(Number(incBtn.dataset.qtyInc));
    saveStorage(STORAGE_CART_KEY, cart); syncCartCounter();
    drawCart();
  } else if (decBtn) {
    const targetId = Number(decBtn.dataset.qtyDec);
    const idx = cart.findIndex(x => Number(x) === targetId);
    if (idx !== -1) {
      cart.splice(idx, 1);
      saveStorage(STORAGE_CART_KEY, cart); syncCartCounter();
      drawCart();
    }
  } else if (remBtn) {
    const targetId = Number(remBtn.dataset.removeId);
    cart = cart.filter(x => Number(x) !== targetId);
    saveStorage(STORAGE_CART_KEY, cart); syncCartCounter();
    drawCart();
  }
});

if ($("q")) {
  $("q").addEventListener("input", event => {
    term = event.target.value.toLowerCase().trim();
    renderGames();
  });
}

if ($("sortSelect")) {
  $("sortSelect").addEventListener("change", event => {
    sortBy = event.target.value;
    renderGames();
  });
}

if ($("markedBtn")) {
  $("markedBtn").addEventListener("click", () => {
    onlyMarked = !onlyMarked;
    drawMarked();
    renderGames();
    $("games")?.scrollIntoView({ behavior: "smooth" });
  });
}

if ($("cartBtn")) {
  $("cartBtn").addEventListener("click", (e) => {
    e.preventDefault();
    window.location.href = "cart.html";
  });
}

if ($("refreshSugBtn")) {
  $("refreshSugBtn").addEventListener("click", () => {
    suggestionCounter += 1;
    renderCartSuggestions();
  });
}

if ($("applyPromoBtn")) {
  $("applyPromoBtn").addEventListener("click", () => {
    applyPromoCodeValue($("promoCodeInput")?.value || "");
  });
}

if ($("promoCodeInput")) {
  $("promoCodeInput").addEventListener("input", e => {
    applyPromoCodeValue(e.target.value);
  });
  $("promoCodeInput").addEventListener("keydown", e => {
    if (e.key === "Enter") {
      e.preventDefault();
      applyPromoCodeValue(e.target.value);
    }
  });
}

$("confirmOrderCheck")?.addEventListener("change", () => {
  syncCheckoutButtonState();
});

$("cartSuggestionsList")?.addEventListener("click", e => {
  const sugBtn = e.target.closest("[data-sug-add]");
  if (!sugBtn) return;
  const gameId = Number(sugBtn.dataset.sugAdd);
  const game = byId(gameId);
  if (!game) return;
  cart.push(gameId);
  saveStorage(STORAGE_CART_KEY, cart); syncCartCounter();
  suggestionCounter += 1;
  drawCart();
  showToast(game.n, money(game));
});

if ($("closeCart")) {
  $("closeCart").addEventListener("click", () => setDrawerOpen(false));
}
if ($("drawerBackdrop")) {
  $("drawerBackdrop").addEventListener("click", () => setDrawerOpen(false));
}

if ($("checkout")) {
  // The homepage cart drawer is only a cart preview. Route customers to the
  // dedicated cart page, where billing details, payment method and full
  // receipt line-items are collected before creating the order.
  $("checkout").addEventListener("click", () => {
    if (!cart.length) {
      syncCheckoutButtonState();
      return;
    }
    window.location.assign("cart.html");
  });
}

$("screenshotViewer")?.addEventListener("click", event => {
  if (event.target.id === "screenshotViewer" || event.target.closest(".screenshot-viewer-close")) closeScreenshotViewer();
  if (event.target.closest(".screenshot-viewer-arrow.prev")) moveScreenshotViewer(-1);
  if (event.target.closest(".screenshot-viewer-arrow.next")) moveScreenshotViewer(1);
});

if ($("currencySelect")) {
  $("currencySelect").value = currentCurrency;
  $("currencySelect").addEventListener("change", e => {
    currentCurrency = e.target.value;
    localStorage.setItem(STORAGE_CURRENCY_KEY, currentCurrency);
    renderSpotlightSlide();
    renderRecentlyViewed();
    renderGames();
    drawCart();
    if ($("compareModal")?.classList.contains("open")) openCompareModal();
    if (activeModalGameId) openGameDetails(activeModalGameId);
  });
}

$("quickFilters")?.addEventListener("click", e => {
  const btn = e.target.closest("[data-qf]");
  if (!btn) return;
  quickFilter = btn.dataset.qf;
  document.querySelectorAll("#quickFilters .qf-pill").forEach(el => {
    el.classList.toggle("on", el === btn);
  });
  renderGames();
});

$("spotlightPrev")?.addEventListener("click", () => {
  if (!spotlightGames.length) return;
  spotlightIndex = (spotlightIndex - 1 + spotlightGames.length) % spotlightGames.length;
  renderSpotlightSlide();
});

$("spotlightNext")?.addEventListener("click", () => {
  if (!spotlightGames.length) return;
  spotlightIndex = (spotlightIndex + 1) % spotlightGames.length;
  renderSpotlightSlide();
});

$("clearRecentBtn")?.addEventListener("click", () => {
  recentIds = [];
  saveStorage(STORAGE_RECENT_KEY, recentIds);
  renderRecentlyViewed();
});

$("openCompareBtn")?.addEventListener("click", openCompareModal);
$("clearCompareBtn")?.addEventListener("click", () => {
  compareIds = [];
  updateCompareDock();
  renderGames();
});
$("closeCompareModal")?.addEventListener("click", closeCompareModal);
$("compareModal")?.addEventListener("click", e => {
  if (e.target.id === "compareModal") closeCompareModal();
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    closeScreenshotViewer();
    closeCompareModal();
    closeGameDetails();
  }
  if ($("screenshotViewer")?.classList.contains("open")) {
    if (event.key === "ArrowRight") moveScreenshotViewer(1);
    if (event.key === "ArrowLeft") moveScreenshotViewer(-1);
  }
});

// =====================================
// INIT STORE
// =====================================
function normalizeCatalogItem(raw) {
  if (!raw || typeof raw !== "object") return null;
  const genres = Array.isArray(raw.genres) ? raw.genres : (raw.g ? [raw.g] : ["Uncategorized"]);
  const name = raw.n ?? raw.name ?? "Unknown Game";
  const price = Number(raw.p ?? raw.price ?? 0) || 0;
  const oldPrice = Number(raw.o ?? raw.oldPrice ?? 0) || 0;
  const cats = Array.isArray(raw.steamCategories) ? Array.from(new Set(raw.steamCategories)) : [];
  return {
    ...raw,
    id: Number(raw.id || 0),
    n: name,
    name: name,
    g: raw.g || genres[0] || "Uncategorized",
    genres: genres,
    p: price,
    price: price,
    o: oldPrice,
    oldPrice: oldPrice,
    a: raw.a || raw.colorA || "#ffc81e",
    b: raw.b || raw.colorB || "#151515",
    steamCategories: cats
  };
}

async function loadStore() {
  const grid = $("grid");
  try {
    renderSkeletonCards(8);
    let rawList = null;
    try {
      const response = await fetch("/api/games");
      if (response.ok) {
        const data = await response.json();
        rawList = Array.isArray(data) ? data : (Array.isArray(data?.products) ? data.products : null);
      }
    } catch {}
    if (!rawList || !rawList.length) {
      for (const fallbackUrl of ["products.json", "/products.json", "games.json", "/games.json"]) {
        try {
          const fallbackRes = await fetch(fallbackUrl, { cache: "no-store" });
          if (fallbackRes.ok) {
            const fallbackData = await fallbackRes.json();
            const parsedList = Array.isArray(fallbackData)
              ? fallbackData
              : (Array.isArray(fallbackData?.products) ? fallbackData.products : (Array.isArray(fallbackData?.games) ? fallbackData.games : []));
            if (Array.isArray(parsedList) && parsedList.length) {
              rawList = parsedList;
              break;
            }
          }
        } catch {}
      }
      if (!rawList || !rawList.length) throw new Error("Could not load games catalog");
    }

    games = rawList.map(normalizeCatalogItem).filter(Boolean);
    hydrateStorefrontSteamPrices(games);
    syncSavedStateWithCatalog();
    initSpotlightCarousel();
    refreshCategories();
    renderRecentlyViewed();
    renderGames();
    const savedPromo = localStorage.getItem(STORAGE_PROMO_KEY);
    if (savedPromo && $("promoCodeInput")) {
      $("promoCodeInput").value = savedPromo;
      applyPromoCodeValue(savedPromo);
    }
    drawCart();
    drawMarked();
  } catch (error) {
    console.error("Shadow Mark:", error);
    if (grid) {
      grid.innerHTML = '<p class="empty">Could not load games. Check the server.</p>';
    }
  }
}

// =====================================
// FEATURE #4: FLASH SALE COUNTDOWN TIMER
// =====================================
function initFlashSaleTimer() {
  const STORAGE_END_KEY = "shadow_mark_flash_end_v1";
  let endTs = Number(localStorage.getItem(STORAGE_END_KEY) || 0);
  const now = Date.now();
  // Set a rolling 2d 14h 35m countdown if expired or missing
  if (!endTs || endTs <= now + 60000) {
    endTs = now + ((2 * 86400) + (14 * 3600) + (35 * 60)) * 1000;
    localStorage.setItem(STORAGE_END_KEY, String(endTs));
  }

  const pad = n => String(Math.max(0, Math.floor(n))).padStart(2, "0");
  const updateClock = () => {
    const diff = Math.max(0, endTs - Date.now());
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);
    const secs = Math.floor((diff % 60000) / 1000);
    if ($("ftDays")) $("ftDays").textContent = pad(days);
    if ($("ftHours")) $("ftHours").textContent = pad(hours);
    if ($("ftMins")) $("ftMins").textContent = pad(mins);
    if ($("ftSecs")) $("ftSecs").textContent = pad(secs);
  };

  updateClock();
  setInterval(updateClock, 1000);
}

// =====================================
// FEATURE #4: GRID / COMPACT LIST VIEW
// =====================================
const STORAGE_VIEW_KEY = "shadow_mark_view_v1";
let currentView = localStorage.getItem(STORAGE_VIEW_KEY) || "grid";

function applyViewMode(mode) {
  currentView = mode === "list" ? "list" : "grid";
  localStorage.setItem(STORAGE_VIEW_KEY, currentView);
  const grid = $("grid");
  if (grid) grid.classList.toggle("list-view", currentView === "list");
  $("gridViewBtn")?.classList.toggle("on", currentView === "grid");
  $("listViewBtn")?.classList.toggle("on", currentView === "list");
}

$("gridViewBtn")?.addEventListener("click", () => applyViewMode("grid"));
$("listViewBtn")?.addEventListener("click", () => applyViewMode("list"));
applyViewMode(currentView);

// =====================================
// FEATURE #5: 100% AR / EN LANGUAGE TOGGLE
// =====================================
function applyLanguage(lang) {
  currentLang = lang === "ar" ? "ar" : "en";
  localStorage.setItem(STORAGE_LANG_KEY, currentLang);
  const t = DICT[currentLang];
  document.documentElement.lang = currentLang;
  document.documentElement.dir = t.dir;
  document.title = currentLang === "ar" ? "متجر شادو مارك | SHADOW MARK STORE" : "SHADOW MARK STORE";

  if ($("langToggleBtn")) $("langToggleBtn").textContent = t.toggleLabel;
  if ($("q")) $("q").placeholder = t.searchPlaceholder;
  document.querySelectorAll(".tagline").forEach(el => { el.textContent = t.tagline; });
  document.querySelectorAll(".cta").forEach(el => { el.textContent = t.exploreCta; });
  if ($("hint")) $("hint").textContent = t.hint;
  if ($("tickTxt")) $("tickTxt").textContent = t.ticker.repeat(4);

  if ($("spotlightTag")) $("spotlightTag").textContent = t.spotlightTag;
  if ($("ftLabel")) $("ftLabel").textContent = t.endsIn;
  const ftUnits = document.querySelectorAll("#flashTimer .ft-unit");
  if (ftUnits[0]) ftUnits[0].innerHTML = `<strong id="ftDays">${$("ftDays")?.textContent || "02"}</strong>${t.dayUnit}`;
  if (ftUnits[1]) ftUnits[1].innerHTML = `<strong id="ftHours">${$("ftHours")?.textContent || "14"}</strong>${t.hourUnit}`;
  if (ftUnits[2]) ftUnits[2].innerHTML = `<strong id="ftMins">${$("ftMins")?.textContent || "35"}</strong>${t.minUnit}`;
  if (ftUnits[3]) ftUnits[3].innerHTML = `<strong id="ftSecs">${$("ftSecs")?.textContent || "00"}</strong>${t.secUnit}`;

  if ($("recentTitle")) $("recentTitle").textContent = t.recentTitle;
  if ($("clearRecentBtn")) $("clearRecentBtn").textContent = t.clearHistory;
  if ($("collectionHeading")) $("collectionHeading").textContent = t.collectionHeading;
  if ($("collectionSub")) $("collectionSub").textContent = t.collectionSub;
  if ($("sortLabel")) $("sortLabel").textContent = t.sortLabel;

  const sortSel = $("sortSelect");
  if (sortSel) {
    [...sortSel.options].forEach(opt => {
      if (t.sortOptions[opt.value]) opt.textContent = t.sortOptions[opt.value];
    });
  }

  if ($("qfLabel")) $("qfLabel").textContent = t.qfLabel;
  document.querySelectorAll("#quickFilters .qf-pill").forEach(btn => {
    const key = btn.dataset.qf;
    if (t.qfPills[key]) btn.textContent = t.qfPills[key];
  });

  if ($("cartHeading")) $("cartHeading").textContent = t.cartHeading;
  if ($("cartTotalLabel")) $("cartTotalLabel").textContent = t.cartTotalLabel;
  if ($("checkout")) $("checkout").textContent = t.checkout;
  if ($("checkoutNote")) $("checkoutNote").textContent = t.checkoutNote;
  if ($("confirmOrderLabel")) $("confirmOrderLabel").textContent = t.confirmOrderLabel;
  if ($("freeShippingNote")) $("freeShippingNote").textContent = t.freeShippingLabel;
  if ($("deliveryLabel")) $("deliveryLabel").textContent = t.deliveryLabel;
  if ($("deliveryWindowVal")) $("deliveryWindowVal").textContent = t.deliveryWindowVal;
  if ($("cartSugTitle")) $("cartSugTitle").textContent = t.cartSugTitle;
  if ($("refreshSugBtn")) $("refreshSugBtn").textContent = t.refreshSugBtn;
  if ($("applyPromoBtn")) $("applyPromoBtn").textContent = t.applyPromoBtn;
  if ($("promoCodeInput")) $("promoCodeInput").placeholder = t.promoPlaceholder;
  if ($("discountLabel")) $("discountLabel").textContent = t.discountLabel;
  if ($("paymentPrefLabel")) $("paymentPrefLabel").textContent = t.paymentPrefLabel;
  const paySel = $("paymentMethodSelect");
  if (paySel) {
    if (paySel.options[0]) paySel.options[0].textContent = t.payVodafoneCash;
    if (paySel.options[1]) paySel.options[1].textContent = t.payInstaPay;
    if (paySel.options[2]) paySel.options[2].textContent = t.payCard;
    if (paySel.options[3]) paySel.options[3].textContent = t.payWallet;
  }
  if ($("regionPrefLabel")) $("regionPrefLabel").textContent = t.regionLabel;
  if ($("regionPrefVal")) $("regionPrefVal").textContent = t.regionEgypt;
  if ($("accountPrefLabel")) $("accountPrefLabel").textContent = t.accountLabel;
  const accSel = $("accountModeSelect");
  if (accSel) {
    if (accSel.options[0]) accSel.options[0].textContent = t.yourAccount;
    if (accSel.options[1]) accSel.options[1].textContent = t.newAccount;
  }

  if ($("modalKicker")) $("modalKicker").textContent = t.modalKicker;
  if ($("galleryTitle")) $("galleryTitle").textContent = t.galleryTitle;
  if ($("storeGallery")) $("storeGallery").setAttribute("aria-label", t.galleryTitle);
  if ($("screenshotViewer")) $("screenshotViewer").setAttribute("aria-label", currentLang === "ar" ? "عارض صور اللعبة" : "Game photo viewer");
  if ($("dlcSectionTitle")) $("dlcSectionTitle").textContent = t.dlcTitle;
  if ($("specSectionTitle")) $("specSectionTitle").textContent = t.specTitle;
  if ($("descriptionToggle") && $("descriptionToggle").hidden === false) $("descriptionToggle").textContent = t.readMore;


  if ($("relatedSectionTitle")) $("relatedSectionTitle").textContent = t.relatedTitle;
  if ($("clearCompareBtn")) $("clearCompareBtn").textContent = t.clearBtn;
  if ($("compareKicker")) $("compareKicker").textContent = t.compareKicker;
  if ($("compareTitle")) $("compareTitle").textContent = t.compareTitle;
  if ($("footerCopy")) $("footerCopy").textContent = t.footerCopy;

  // Re-render all dynamic components in the selected language
  renderCategories();
  renderSpotlightSlide();
  renderRecentlyViewed();
  renderGames();
  drawCart();
  drawMarked();
  updateCompareDock();
  if ($("compareModal")?.classList.contains("open")) openCompareModal();
  if (activeModalGameId) openGameDetails(activeModalGameId);
}

$("langToggleBtn")?.addEventListener("click", () => {
  applyLanguage(currentLang === "en" ? "ar" : "en");
});

applyLanguage(currentLang);
initFlashSaleTimer();
if ($("cartBtn")) $("cartBtn").setAttribute("aria-label", currentLang === "ar" ? `السلة (${cart.length})` : `Cart (${cart.length})`);

function refreshCartFromStorage() {
  const latest = loadStorage(STORAGE_CART_KEY, []);
  cart = Array.isArray(latest) ? latest : [];
  syncCartCounter();
}
window.addEventListener("pageshow", refreshCartFromStorage);
window.addEventListener("storage", (e) => {
  if (e.key === STORAGE_CART_KEY) refreshCartFromStorage();
});
refreshCartFromStorage();

loadStore();

// Lightweight pointer spotlight: update only when the pointer moves.
// The previous perpetual requestAnimationFrame loop ran forever while idle.
(function () {
  let scheduled = false;
  let lastX = 0, lastY = 0;
  function applyPointer() {
    scheduled = false;
    document.documentElement.style.setProperty("--mx", `${lastX.toFixed(1)}px`);
    document.documentElement.style.setProperty("--my", `${lastY.toFixed(1)}px`);
  }
  function onMove(x, y) {
    lastX = x; lastY = y;
    if (!scheduled) { scheduled = true; requestAnimationFrame(applyPointer); }
  }
  window.addEventListener("pointermove", e => onMove(e.clientX, e.clientY), { passive: true });
  window.addEventListener("touchmove", e => {
    if (e.touches && e.touches[0]) onMove(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });
})();

function flyToCart(imgEl, cartBtnEl) {
  if (!imgEl || !cartBtnEl) return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const srcRect = imgEl.getBoundingClientRect();
  const dstRect = cartBtnEl.getBoundingClientRect();
  if (!srcRect.width || !dstRect.width) return;

  const clone = imgEl.cloneNode(true);
  Object.assign(clone.style, {
    position: "fixed",
    left: `${srcRect.left}px`,
    top: `${srcRect.top}px`,
    width: `${srcRect.width}px`,
    height: `${srcRect.height}px`,
    zIndex: "9999",
    pointerEvents: "none",
    borderRadius: "8px",
    opacity: "0.95",
    transition: "transform 0.55s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.55s ease"
  });
  document.body.appendChild(clone);

  const dx = (dstRect.left + dstRect.width / 2) - (srcRect.left + srcRect.width / 2);
  const dy = (dstRect.top + dstRect.height / 2) - (srcRect.top + srcRect.height / 2);

  requestAnimationFrame(() => {
    clone.style.transform = `translate(${dx}px, ${dy}px) scale(0.2)`;
    clone.style.opacity = "0.2";
  });

  clone.addEventListener("transitionend", () => {
    clone.remove();
  }, { once: true });
}

document.addEventListener("click", (e) => {
  const addBtn = e.target.closest("[data-a]");
  if (addBtn) {
    const card = addBtn.closest(".card");
    const coverImg = card ? card.querySelector(".art img") : null;
    const cartBtn = document.getElementById("cartBtn");
    flyToCart(coverImg, cartBtn);
  }
  const starBtn = e.target.closest("[data-m]");
  if (starBtn) {
    starBtn.classList.remove("burst");
    void starBtn.offsetWidth;
    starBtn.classList.add("burst");
  }
});
