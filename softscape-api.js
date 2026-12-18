// Lapisan data langsung (live fetch), pencarian dwibahasa, dan aturan bisnis Softscape Deco.
// Kompatibel dengan <script> peramban (window.SoftscapeAPI) dan Node.js (module.exports).
(function (root) {
  'use strict';

  const WHATSAPP_NUMBER = '6289652646027';
  const USD_TO_IDR = 16000;
  const PRODUCTS_BASE = 'https://dummyjson.com/products';
  const API_LIMIT = 12;
  const SEARCH_LIMIT = 30;
  const LEGACY_CACHE_KEY = 'softscape-catalog-v1';
  const REQUEST_TIMEOUT_MS = 8000;
  const RETRY_DELAY_MS = 300;

  const CATEGORIES = [
    { slug: 'all', label: 'Semua' },
    { slug: 'home-decoration', label: 'Home Decor' },
    { slug: 'furniture', label: 'Wood Furniture' },
    { slug: 'kitchen-accessories', label: 'Kitchen & Brew' },
    { slug: 'fragrances', label: 'Home Fragrances' }
  ];

  const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.slug, c.label]));
  const CATEGORIES_I18N = {
    id: CATEGORIES,
    en: [
      { slug: 'all', label: 'All' },
      { slug: 'home-decoration', label: 'Home Decor' },
      { slug: 'furniture', label: 'Wood Furniture' },
      { slug: 'kitchen-accessories', label: 'Kitchen & Brew' },
      { slug: 'fragrances', label: 'Home Fragrances' }
    ]
  };
  const CATEGORY_MAP_I18N = {
    id: CATEGORY_MAP,
    en: Object.fromEntries(CATEGORIES_I18N.en.map((c) => [c.slug, c.label]))
  };
  const FETCH_CATEGORIES = CATEGORIES.filter((c) => c.slug !== 'all');
  const ALLOWED_CATEGORIES = new Set(FETCH_CATEGORIES.map((c) => c.slug));
  const SORT_PARAMS = {
    popular: { sortBy: 'rating', order: 'desc' },
    'price-asc': { sortBy: 'price', order: 'asc' },
    'price-desc': { sortBy: 'price', order: 'desc' },
    'name-asc': { sortBy: 'title', order: 'asc' }
  };
  const VALID_SORTS = new Set(Object.keys(SORT_PARAMS));
  const VALID_SIMULATIONS = new Set(['error', 'empty', 'habis']);

  // Bersihkan sisa cache lama agar setiap muat ulang langsung mengambil data live dari jaringan.
  try {
    if (root && root.sessionStorage) root.sessionStorage.removeItem(LEGACY_CACHE_KEY);
  } catch (_) {}

  const idrFormatter = new Intl.NumberFormat('id-ID');

  // Terjemahan kurasi Bahasa Indonesia (EYD V) untuk seluruh 45 produk DummyJSON di 4 kategori Softscape Deco.
  const PRODUCT_TRANSLATIONS_ID = {
    'decoration swing': ['Ayunan Hias Gantung', 'Hiasan gantung bergaya elegan untuk mempercantik sudut ruangan. Dibuat dengan detail halus yang menghadirkan sentuhan hangat dan manis di rumah Anda.'],
    'family tree photo frame': ['Bingkai Foto Pohon Keluarga', 'Cara hangat dan penuh makna untuk memajang kenangan keluarga tercinta. Dilengkapi beberapa slot foto untuk merangkai kisah orang-orang terdekat Anda.'],
    'house showpiece plant': ['Tanaman Hias Pajangan Rumah', 'Tanaman artifisial yang menghadirkan nuansa hijau alami di dalam rumah tanpa perlu perawatan rutin. Praktis untuk menyegarkan meja, rak, maupun sudut ruang.'],
    'plant pot': ['Pot Tanaman Minimalis', 'Wadah bergaya rapi untuk memajang tanaman favorit Anda. Desainnya yang modern mudah dipadukan dengan dekorasi dalam ruang maupun teras rumah.'],
    'table lamp': ['Lampu Meja Modern', 'Penerangan meja yang fungsional sekaligus dekoratif untuk ruang tamu atau kamar tidur. Desainnya memberi cahaya hangat untuk suasana santai maupun aktivitas membaca.'],
    'annibale colombo bed': ['Ranjang Annibale Colombo', 'Rangka tempat tidur mewah dan elegan yang dibuat dari material pilihan berkualitas tinggi. Menghadirkan kenyamanan istirahat sekaligus tampilan kamar tidur yang berkelas.'],
    'annibale colombo sofa': ['Sofa Annibale Colombo', 'Sofa duduk yang anggun dan empuk dengan desain menawan serta lapisan kain premium. Cocok menjadi pusat kenyamanan di ruang tamu keluarga Anda.'],
    'bedside table african cherry': ['Meja Nakas Kayu Ceri Afrika', 'Meja samping tempat tidur bergaya hangat dan fungsional untuk kamar tidur. Dilengkapi ruang simpan yang praktis dengan sentuhan warna kayu ceri yang elegan.'],
    'knoll saarinen executive conference chair': ['Kursi Kerja Eksekutif Knoll Saarinen', 'Kursi modern dan ergonomis dengan siluet klasik yang tak lekang waktu. Nyaman digunakan untuk ruang kerja di rumah maupun ruang rapat.'],
    'wooden bathroom sink with mirror': ['Wastafel Kamar Mandi Kayu dengan Cermin', 'Perpaduan unik antara meja wastafel kayu hangat dan cermin senada. Menghadirkan suasana kamar mandi yang rapi, alami, dan menawan.'],
    'calvin klein ck one': ['Calvin Klein CK One', 'Wewangian uniseks klasik dari Calvin Klein yang dikenal dengan aroma segar dan bersih. Ringan, serbaguna, dan nyaman dipakai sepanjang hari.'],
    'chanel coco noir eau de': ['Chanel Coco Noir Eau de Parfum', 'Wewangian elegan dan memikat dari Chanel dengan perpaduan aroma jeruk bali, mawar, dan kayu cendana. Cocok untuk melengkapi suasana malam yang istimewa.'],
    'dior j adore': ['Dior J\'adore', 'Wewangian bunga yang mewah dari Dior dengan harmoni kenanga, mawar, dan melati. Memancarkan kesan feminin yang lembut dan anggun.'],
    'dolce shine eau de': ['Dolce Shine Eau de Parfum', 'Wewangian buah yang cerah dari Dolce & Gabbana dengan paduan mangga, melati, dan kayu lembut. Menghadirkan aroma ceria yang segar dan penuh semangat.'],
    'gucci bloom eau de': ['Gucci Bloom Eau de Parfum', 'Wewangian bunga yang menawan dari Gucci dengan aroma sedap malam, melati, dan bunga ceguk. Terasa modern, lembut, dan romantis.'],
    'bamboo spatula': ['Spatula Bambu Alami', 'Alat masak serbaguna yang terbuat dari bambu ramah lingkungan. Nyaman dipakai untuk membalik, mengaduk, dan menyajikan aneka hidangan.'],
    'black aluminium cup': ['Cangkir Aluminium Hitam', 'Cangkir modern dan tahan lama yang cocok untuk minuman panas maupun dingin. Balutan warna hitamnya memberi kesan rapi pada koleksi perlengkapan seduh Anda.'],
    'black whisk': ['Pengocok Adonan Hitam', 'Perlengkapan dapur andalan untuk mengocok telur, saus, dan adonan hingga rata. Gagangnya ergonomis dengan tampilan ramping yang praktis disimpan.'],
    'boxed blender': ['Blender Meja Ringkas', 'Blender bertenaga dengan ukuran ringkas untuk membuat jus, smoothie, dan berbagai olahan minuman. Praktis digunakan dengan beragam fungsi dapur harian.'],
    'carbon steel wok': ['Wajan Baja Karbon', 'Wajan masak serbaguna untuk menumis, menggoreng, dan memasak api besar. Konstruksinya kokoh agar panas tersebar merata untuk hasil masakan yang lezat.'],
    'chopping board': ['Talenan Dapur Serbaguna', 'Alas potong penting untuk menyiapkan bahan masakan sehari-hari. Terbuat dari bahan awet yang memberi permukaan aman dan higienis saat memotong.'],
    'citrus squeezer yellow': ['Pemeras Jeruk Kuning', 'Alat praktis untuk memeras sari jeruk dan lemon dengan cepat tanpa repot. Warna kuning cerahnya memberi sentuhan segar di meja dapur.'],
    'egg slicer': ['Pemotong Telur Rebus', 'Alat bantu praktis untuk mengiris telur rebus menjadi potongan yang rapi dan merata. Cocok untuk pelengkap salad, roti lapis, dan aneka sajian sarapan.'],
    'electric stove': ['Kompor Listrik Portabel', 'Solusi memasak ringkas dan efisien yang mudah dipindahkan. Ideal untuk dapur mungil atau sebagai tungku tambahan saat memasak banyak hidangan.'],
    'fine mesh strainer': ['Saringan Kawat Halus', 'Saringan serbaguna untuk menyaring cairan maupun mengayak bahan kering. Anyaman halusnya membantu menghasilkan tekstur masakan dan kue yang lebih lembut.'],
    fork: ['Garpu Makan Klasik', 'Alat makan bergaya sederhana untuk berbagai kebutuhan santap dan penyajian. Bahannya kokoh dengan bentuk ergonomis yang nyaman dipakai setiap hari.'],
    glass: ['Gelas Minum Bening', 'Gelas serbaguna berdesain elegan untuk menikmati berbagai jenis minuman. Kaca beningnya menonjolkan warna dan kesegaran sajian Anda.'],
    'grater black': ['Parutan Serbaguna Hitam', 'Alat dapur praktis untuk memarut keju, sayuran, dan aneka bahan lainnya. Desainnya ramping dengan mata parut tajam agar persiapan masak lebih cepat.'],
    'hand blender': ['Blender Tangan Praktis', 'Alat dapur serbaguna untuk menghaluskan, mencampur, dan mengaduk sup atau saus langsung di wadahnya. Ukurannya ringkas dengan motor yang bertenaga.'],
    'ice cube tray': ['Cetakan Es Batu', 'Aksesori praktis untuk membuat es batu rapi di rumah. Cocok menjaga minuman tetap dingin sekaligus menambah variasi penyajian segar.'],
    'kitchen sieve': ['Ayakan Dapur Halus', 'Ayakan serbaguna untuk mengayak tepung serta menyaring bahan kering dan basah. Jaring halusnya memastikan hasil olahan kue dan masakan lebih rata.'],
    knife: ['Pisau Dapur Tajam', 'Pisau andalan untuk mencincang, mengiris, dan memotong dadu aneka bahan makanan. Bilahnya tajam dengan gagang ergonomis yang mantap digenggam.'],
    'lunch box': ['Kotak Bekal Sekat', 'Wadah makanan portabel yang praktis untuk membawa bekal ke kampus atau kantor. Dilengkapi sekat agar aneka lauk dan nasi tetap terpisah rapi.'],
    'microwave oven': ['Oven Microwave Ringkas', 'Perangkat dapur serbaguna untuk memanaskan, mencairkan bahan beku, dan memasak dengan cepat. Ukurannya pas untuk berbagai tata letak dapur.'],
    'mug tree stand': ['Rak Gantung Mug', 'Penyangga mug bergaya rapi untuk menghemat ruang di meja dapur atau sudut seduh. Membuat cangkir favorit mudah dijangkau dan tertata menarik.'],
    pan: ['Wajan Penggorengan Antilengket', 'Wajan masak penting untuk menggoreng, menumis, dan menyiapkan hidangan harian. Lapisan antilengketnya memudahkan proses memasak sekaligus mudah dibersihkan.'],
    plate: ['Piring Saji Klasik', 'Piring makan bergaya bersih untuk menyajikan hidangan utama maupun camilan. Bahannya awet dan serasi dipakai untuk santap harian atau jamuan khusus.'],
    'red tongs': ['Penjepit Makanan Merah', 'Penjepit dapur serbaguna untuk membalik masakan maupun mengambil hidangan saji. Warna merah cerahnya memberi aksen ceria pada perlengkapan masak.'],
    'silver pot with glass cap': ['Panci Perak Bertutup Kaca', 'Panci masak elegan dan fungsional untuk merebus, mengukus ringan, dan memasak kuah. Tutup kacanya memudahkan Anda memantau masakan tanpa membukanya.'],
    'slotted turner': ['Sutil Berlubang', 'Alat masak praktis untuk membalik dan mengangkat makanan dari wajan. Celah lubangnya membantu meniriskan minyak berlebih saat menggoreng atau menumis.'],
    'spice rack': ['Rak Bumbu Dapur', 'Wadah penata praktis agar aneka bumbu dan rempah tersimpan rapi. Membuat bahan masakan mudah dijangkau sehingga area dapur tetap lega.'],
    spoon: ['Sendok Makan Klasik', 'Sendok serbaguna untuk mengaduk, mencicipi, dan menikmati hidangan sehari-hari. Bentuknya ergonomis dengan bahan kokoh yang nyaman digunakan.'],
    tray: ['Nampan Saji Serbaguna', 'Nampan fungsional sekaligus dekoratif untuk menyajikan camilan, teh, atau kopi. Desainnya rapi dan cocok untuk menjamu tamu di rumah.'],
    'wooden rolling pin': ['Penggilas Adonan Kayu', 'Alat panggang klasik untuk meratakan adonan roti, kue, atau piza. Permukaannya halus dengan gagang kokoh agar ketebalan adonan tetap seragam.'],
    'yellow peeler': ['Pengupas Buah dan Sayur Kuning', 'Alat praktis untuk mengupas kulit buah dan sayuran dengan cepat dan tipis. Warna kuning cerahnya menghadirkan sentuhan ceria di dapur Anda.']
  };

  // Glosarium cadangan ringkas bila DummyJSON menambahkan produk baru di luar daftar kurasi.
  const FALLBACK_GLOSSARY_EN_ID = [
    ['table lamp', 'lampu meja'], ['photo frame', 'bingkai foto'], ['chopping board', 'talenan'],
    ['cutting board', 'talenan'], ['ice cube', 'es batu'], ['lunch box', 'kotak bekal'],
    ['spice rack', 'rak bumbu'], ['rolling pin', 'penggilas adonan'], ['living room', 'ruang tamu'],
    ['wooden', 'kayu'], ['ceramic', 'keramik'], ['bamboo', 'bambu'], ['glass', 'kaca'],
    ['steel', 'baja'], ['brass', 'kuningan'], ['black', 'hitam'], ['white', 'putih'],
    ['red', 'merah'], ['yellow', 'kuning'], ['green', 'hijau'], ['blue', 'biru'],
    ['silver', 'perak'], ['gold', 'emas'], ['lamp', 'lampu'], ['vase', 'vas'], ['pot', 'pot'],
    ['plant', 'tanaman'], ['candle', 'lilin'], ['mirror', 'cermin'], ['basket', 'keranjang'],
    ['chair', 'kursi'], ['table', 'meja'], ['bed', 'ranjang'], ['shelf', 'rak'],
    ['rack', 'rak'], ['cup', 'cangkir'], ['bowl', 'mangkuk'], ['plate', 'piring'],
    ['tray', 'nampan'], ['spoon', 'sendok'], ['fork', 'garpu'], ['knife', 'pisau'],
    ['pan', 'wajan'], ['kettle', 'teko'], ['bottle', 'botol'], ['jar', 'stoples'],
    ['perfume', 'parfum'], ['fragrance', 'wewangian'], ['kitchen', 'dapur'], ['home', 'rumah'],
    ['decor', 'dekorasi'], ['decoration', 'hiasan'], ['with', 'dengan'], ['for', 'untuk']
  ];

  // Padanan istilah Indonesia ke Inggris agar pencarian UI cocok dengan data DummyJSON.
  const SEARCH_SYNONYMS = {
    'tempat tidur': ['bed', 'bedframe', 'bedside', 'mattress'],
    'kamar mandi': ['bathroom', 'sink', 'vanity', 'mirror'],
    'hiasan ruang': ['decor', 'home decor', 'decoration'],
    'perabotan kayu': ['furniture', 'wood furniture', 'wood'],
    'dapur & seduh': ['kitchen', 'kitchen & brew'],
    'aroma ruang': ['fragrance', 'home fragrances', 'perfume'],
    perabotan: ['furniture', 'wood furniture'],
    lampu: ['lamp', 'light', 'lighting', 'lantern', 'bulb'],
    vas: ['vase', 'pot', 'planter'],
    pot: ['pot', 'planter', 'vase'],
    tanaman: ['plant', 'potted', 'fern', 'succulent', 'foliage', 'tree', 'houseplant'],
    daun: ['leaf', 'leaves', 'foliage', 'plant', 'fern'],
    bunga: ['flower', 'floral', 'rose', 'bloom', 'blossom'],
    hiasan: ['decor', 'decoration', 'decorative', 'ornament', 'accent', 'frame', 'sculpture'],
    pajangan: ['showpiece', 'decor', 'ornament'],
    dekorasi: ['decor', 'decoration', 'decorative', 'ornament', 'home'],
    kursi: ['chair', 'stool', 'seat', 'armchair', 'bench', 'recliner'],
    bangku: ['stool', 'bench', 'chair'],
    meja: ['table', 'desk', 'stand', 'nightstand', 'console'],
    nakas: ['bedside', 'nightstand'],
    sofa: ['sofa', 'couch', 'loveseat', 'sectional'],
    kasur: ['bed', 'mattress', 'bedside'],
    ranjang: ['bed', 'bedframe', 'mattress'],
    lemari: ['cabinet', 'wardrobe', 'cupboard', 'dresser', 'nightstand'],
    cermin: ['mirror', 'vanity'],
    wastafel: ['sink', 'basin', 'bathroom'],
    bingkai: ['frame', 'photo', 'picture'],
    foto: ['photo', 'picture', 'frame'],
    ayunan: ['swing'],
    pohon: ['tree', 'plant'],
    kayu: ['wood', 'wooden', 'oak', 'walnut', 'bamboo', 'timber', 'teak'],
    bambu: ['bamboo', 'wood'],
    keramik: ['ceramic', 'porcelain', 'clay', 'pottery'],
    kaca: ['glass', 'crystal', 'mirror'],
    besi: ['iron', 'steel', 'metal'],
    kuningan: ['brass', 'gold', 'metal'],
    rak: ['rack', 'shelf', 'shelves', 'stand', 'holder', 'organizer', 'bookcase'],
    sendok: ['spoon', 'ladle', 'scoop', 'cutlery', 'utensil'],
    garpu: ['fork', 'cutlery', 'utensil'],
    pisau: ['knife', 'knives', 'blade', 'cleaver', 'cutter', 'slicer', 'peeler'],
    spatula: ['spatula', 'turner', 'scraper', 'utensil'],
    sutil: ['turner', 'spatula'],
    sumpit: ['chopsticks'],
    cangkir: ['cup', 'mug', 'teacup', 'saucer'],
    gelas: ['glass', 'tumbler', 'cup', 'mug', 'goblet'],
    mug: ['mug', 'cup', 'teacup'],
    teko: ['kettle', 'teapot', 'pitcher', 'jug'],
    botol: ['bottle', 'flask', 'jar'],
    stoples: ['jar', 'container', 'canister'],
    toples: ['jar', 'container', 'canister'],
    kotak: ['box', 'container', 'case', 'tray'],
    bekal: ['lunch', 'box'],
    cetakan: ['tray', 'ice cube'],
    kompor: ['stove'],
    telur: ['egg', 'slicer'],
    penggilas: ['rolling', 'pin'],
    piring: ['plate', 'dish', 'platter', 'saucer', 'dinnerware'],
    mangkuk: ['bowl', 'basin', 'dish'],
    mangkok: ['bowl', 'basin', 'dish'],
    nampan: ['tray', 'platter', 'serving'],
    wajan: ['pan', 'wok', 'skillet', 'frying'],
    panci: ['pot', 'pan', 'saucepan', 'kettle', 'cookware', 'wok'],
    saringan: ['strainer', 'sieve', 'colander', 'filter', 'mesh'],
    ayakan: ['sieve', 'strainer'],
    parutan: ['grater', 'zester', 'shredder'],
    talenan: ['chopping board', 'cutting board', 'board'],
    pengocok: ['whisk', 'beater', 'mixer'],
    penjepit: ['tongs', 'clip', 'holder'],
    pengupas: ['peeler', 'cutter'],
    pemeras: ['juicer', 'squeezer', 'press'],
    bumbu: ['spice', 'seasoning', 'pepper', 'salt', 'mill'],
    kopi: ['coffee', 'espresso', 'mug', 'cup'],
    teh: ['tea', 'teapot', 'kettle', 'mug'],
    seduh: ['coffee', 'tea', 'kettle', 'cup', 'mug'],
    dapur: ['kitchen', 'cooking', 'cookware', 'utensil'],
    parfum: ['perfume', 'fragrance', 'eau de', 'cologne', 'scent', 'spray'],
    wewangian: ['fragrance', 'perfume', 'scent'],
    aroma: ['fragrance', 'scent', 'aroma', 'perfume', 'eau de', 'notes'],
    wangi: ['fragrance', 'scent', 'perfume', 'floral', 'fresh', 'aromatic', 'eau de'],
    hitam: ['black', 'dark'],
    putih: ['white', 'ivory', 'cream'],
    merah: ['red', 'crimson', 'rose'],
    biru: ['blue', 'navy'],
    hijau: ['green', 'emerald', 'olive'],
    kuning: ['yellow', 'gold'],
    emas: ['gold', 'golden', 'brass'],
    perak: ['silver', 'steel', 'chrome'],
    cokelat: ['brown', 'walnut', 'wood'],
    dinding: ['wall', 'hanging'],
    gantung: ['hanging', 'wall', 'swing'],
    pria: ['men', 'masculine', 'man', 'homme'],
    wanita: ['women', 'feminine', 'woman', 'femme']
  };

  function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // Frasa majemuk dicocokkan lebih dulu sebelum token tunggal.
  const MULTI_WORD_KEYS = Object.keys(SEARCH_SYNONYMS)
    .filter((key) => key.includes(' '))
    .sort((a, b) => b.length - a.length)
    .map((key) => ({ key, re: new RegExp('(?:^|\\s)' + escapeRegExp(key) + '(?=\\s|$)', 'g') }));

  // Sinonim pendek (<= 3 huruf) memakai batas kata agar tidak memicu cocok semu (mis. "pan" di "expand").
  const SHORT_SYNONYM_RE = Object.create(null);
  for (const list of Object.values(SEARCH_SYNONYMS)) {
    for (const term of list) {
      if (term.length <= 3 && !SHORT_SYNONYM_RE[term]) {
        SHORT_SYNONYM_RE[term] = new RegExp('\\b' + escapeRegExp(term) + '(?:e?s)?\\b');
      }
    }
  }

  function cleanStr(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function normalizeLang(lang) {
    return cleanStr(lang).toLowerCase() === 'en' ? 'en' : 'id';
  }

  function getCategories(lang) {
    return CATEGORIES_I18N[normalizeLang(lang)].map((c) => ({ slug: c.slug, label: c.label }));
  }

  function getCategoryLabel(slug, lang) {
    const map = CATEGORY_MAP_I18N[normalizeLang(lang)];
    return Object.prototype.hasOwnProperty.call(map, slug) ? map[slug] : cleanStr(slug);
  }

  function normalizeTitleKey(title) {
    return cleanStr(title).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function applyGlossaryFallback(text, titleCase) {
    let out = cleanStr(text);
    if (!out) return '';
    for (let i = 0; i < FALLBACK_GLOSSARY_EN_ID.length; i++) {
      const pair = FALLBACK_GLOSSARY_EN_ID[i];
      out = out.replace(new RegExp('\\b' + escapeRegExp(pair[0]) + '\\b', 'gi'), pair[1]);
    }
    if (titleCase) {
      return out.replace(/\b([a-z])([a-z]*)/gi, (word, first, rest) => {
        const lower = word.toLowerCase();
        return (lower === 'dan' || lower === 'dengan' || lower === 'untuk') ? lower : first.toUpperCase() + rest;
      });
    }
    return out.charAt(0).toUpperCase() + out.slice(1);
  }

  function translateProductToId(titleEn, descriptionEn, hasRawTitle) {
    const entry = PRODUCT_TRANSLATIONS_ID[normalizeTitleKey(titleEn)];
    if (entry) {
      return { titleId: entry[0], descriptionId: descriptionEn ? entry[1] : '' };
    }
    return {
      titleId: hasRawTitle ? applyGlossaryFallback(titleEn, true) : 'Produk Tanpa Nama',
      descriptionId: descriptionEn ? applyGlossaryFallback(descriptionEn, false) : ''
    };
  }

  function localizeProduct(product, lang) {
    if (!product || typeof product !== 'object') return product;
    const isEn = normalizeLang(lang) === 'en';
    const title = isEn
      ? (typeof product.titleEn === 'string' && product.titleEn ? product.titleEn : product.title)
      : (typeof product.titleId === 'string' && product.titleId ? product.titleId : product.title);
    const description = isEn
      ? (typeof product.descriptionEn === 'string' ? product.descriptionEn : product.description)
      : (typeof product.descriptionId === 'string' ? product.descriptionId : product.description);
    return Object.assign({}, product, { title, description });
  }

  function nonNegNumber(value, fallback) {
    const num = Number(value);
    return Number.isFinite(num) && num >= 0 ? num : fallback;
  }

  function createAbortError(reason) {
    if (reason instanceof Error && reason.name === 'AbortError') return reason;
    const err = new Error('Permintaan katalog dibatalkan.');
    err.name = 'AbortError';
    return err;
  }

  function toIdr(usdPrice) {
    const num = Number(usdPrice);
    const safe = Number.isFinite(num) && num > 0 ? num : 0;
    const rounded = Math.round(safe * (USD_TO_IDR / 1000)) * 1000;
    return 'Rp' + idrFormatter.format(rounded);
  }

  function buildWhatsAppUrl(product, qty = 1, lang = 'id') {
    const parsedQty = Math.floor(Number(qty));
    const count = Number.isFinite(parsedQty) && parsedQty >= 1 ? parsedQty : 1;
    const activeLang = normalizeLang(lang);
    const localized = localizeProduct(product, activeLang);
    const title = cleanStr(localized && localized.title)
      || (activeLang === 'en' ? 'Softscape Deco Product' : 'Produk Softscape Deco');
    const price = nonNegNumber(product && product.price, 0);
    const stock = Number(product && product.stock);
    const inStock = Number.isFinite(stock) && stock > 0;
    const message = activeLang === 'en'
      ? (inStock
        ? "Hello Softscape Deco, I'd like to order " + title + ' (' + count + 'x, estimated ' + toIdr(price * count) + '). Is it still in stock?'
        : 'Hello Softscape Deco, I saw that ' + title + ' is currently out of stock. Please let me know when it is restocked.')
      : (inStock
        ? 'Halo Softscape Deco, saya tertarik memesan ' + title + ' (' + count + 'x, estimasi ' + toIdr(price * count) + '). Apakah stoknya masih tersedia?'
        : 'Halo Softscape Deco, saya melihat ' + title + ' sedang habis. Mohon kabari jika sudah restock ya.');
    return 'https://wa.me/' + WHATSAPP_NUMBER + '?text=' + encodeURIComponent(message).replace(/'/g, '%27');
  }

  function normalizeProduct(raw, fallbackSlug, lang) {
    if (!raw || typeof raw !== 'object') return null;
    const id = Number.isFinite(Number(raw.id)) ? Number(raw.id) : 0;
    const rawImages = Array.isArray(raw.images)
      ? raw.images.map(cleanStr).filter((u, i, arr) => u && arr.indexOf(u) === i)
      : [];
    const thumb = cleanStr(raw.thumbnail) || rawImages[0] || '';
    const images = rawImages.length ? rawImages : (thumb ? [thumb] : []);
    const tags = Array.isArray(raw.tags)
      ? raw.tags.map(cleanStr).filter((t, i, arr) => t && arr.indexOf(t) === i)
      : [];
    const rawTitle = cleanStr(raw.title);
    const titleEn = rawTitle || 'Untitled Product';
    const descriptionEn = cleanStr(raw.description);
    const { titleId, descriptionId } = translateProductToId(titleEn, descriptionEn, Boolean(rawTitle));
    const isEn = normalizeLang(lang) === 'en';
    return {
      id,
      title: isEn ? titleEn : titleId,
      description: isEn ? descriptionEn : descriptionId,
      titleId,
      descriptionId,
      titleEn,
      descriptionEn,
      price: nonNegNumber(raw.price, 0),
      rating: Math.min(5, nonNegNumber(raw.rating, 0)),
      stock: Math.floor(nonNegNumber(raw.stock, 0)),
      brand: cleanStr(raw.brand),
      sku: cleanStr(raw.sku) || ('SD-' + id),
      category: cleanStr(raw.category) || fallbackSlug,
      thumbnail: thumb,
      images,
      tags
    };
  }

  function delay(ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal && signal.aborted) {
        reject(createAbortError(signal.reason));
        return;
      }
      const onAbort = () => {
        clearTimeout(timer);
        reject(createAbortError(signal.reason));
      };
      const timer = setTimeout(() => {
        if (signal) signal.removeEventListener('abort', onAbort);
        resolve();
      }, ms);
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
    });
  }

  function fetchJsonWithTimeout(fetchImpl, url, callerSignal, timeoutMs) {
    return new Promise((resolve, reject) => {
      if (callerSignal && callerSignal.aborted) {
        reject(createAbortError(callerSignal.reason));
        return;
      }
      const controller = new AbortController();
      let settled = false;
      let timedOut = false;

      const cleanup = () => {
        clearTimeout(timer);
        if (callerSignal) callerSignal.removeEventListener('abort', onCallerAbort);
      };

      const finishReject = (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      };

      const onCallerAbort = () => {
        controller.abort(callerSignal.reason);
        finishReject(createAbortError(callerSignal.reason));
      };

      const timer = setTimeout(() => {
        timedOut = true;
        controller.abort();
        const err = new Error('Permintaan melebihi batas waktu.');
        err.isTimeout = true;
        finishReject(err);
      }, timeoutMs);

      if (callerSignal) callerSignal.addEventListener('abort', onCallerAbort, { once: true });

      Promise.resolve()
        .then(() => fetchImpl(url, { signal: controller.signal, cache: 'no-store' }))
        .then((res) => {
          if (!res || !res.ok) {
            const status = res ? Number(res.status) || 0 : 0;
            const err = new Error('HTTP ' + status);
            err.status = status;
            err.retryable = status >= 500 && status < 600;
            throw err;
          }
          return res.json();
        })
        .then((data) => {
          if (settled) return;
          settled = true;
          cleanup();
          resolve(data);
        })
        .catch((err) => {
          if (timedOut) {
            const timeoutErr = new Error('Permintaan melebihi batas waktu.');
            timeoutErr.isTimeout = true;
            finishReject(timeoutErr);
          } else if (callerSignal && callerSignal.aborted) {
            finishReject(createAbortError(callerSignal.reason));
          } else {
            finishReject(err);
          }
        });
    });
  }

  async function fetchJsonWithRetry(url, label, fetchImpl, signal, lang) {
    const isEn = lang === 'en';
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await fetchJsonWithTimeout(fetchImpl, url, signal, REQUEST_TIMEOUT_MS);
      } catch (err) {
        if ((signal && signal.aborted) || (err && err.name === 'AbortError')) {
          throw createAbortError(signal ? signal.reason : err);
        }
        const isRetryable = err && !err.isTimeout && (err.retryable || !('status' in err));
        if (attempt === 0 && isRetryable) {
          await delay(RETRY_DELAY_MS, signal);
          continue;
        }
        if (err && err.isTimeout) {
          throw new Error(isEn ? label + ' timed out.' : label + ' melebihi batas waktu tunggu.');
        }
        if (err && err.status) {
          throw new Error(isEn
            ? label + ' failed to load (HTTP ' + err.status + ').'
            : label + ' gagal dimuat (HTTP ' + err.status + ').');
        }
        throw new Error(isEn
          ? label + ' failed to load due to a network issue.'
          : label + ' gagal dimuat karena gangguan jaringan.');
      }
    }
    return null;
  }

  function buildCategoryUrl(slug, sortParam) {
    return PRODUCTS_BASE + '/category/' + encodeURIComponent(slug)
      + '?limit=' + API_LIMIT
      + '&sortBy=' + sortParam.sortBy
      + '&order=' + sortParam.order;
  }

  function getPrimarySearchTerm(rawQuery) {
    const groups = expandQuery(rawQuery);
    if (!groups.length) return '';
    // Jika ada sinonim Indonesia->Inggris, kirim istilah Inggris utama pertama agar DummyJSON mengenali kueri.
    for (const group of groups) {
      if (group.length > 1) return group[1];
    }
    return cleanStr(rawQuery);
  }

  function buildSearchUrl(term, sortParam) {
    return PRODUCTS_BASE + '/search?q=' + encodeURIComponent(term)
      + '&limit=' + SEARCH_LIMIT
      + '&sortBy=' + sortParam.sortBy
      + '&order=' + sortParam.order;
  }

  async function fetchCatalog(options) {
    const opts = options || {};
    const signal = opts.signal;
    const catRaw = cleanStr(opts.category);
    const activeCategory = catRaw && catRaw !== 'all' && ALLOWED_CATEGORIES.has(catRaw) ? catRaw : 'all';
    const query = cleanStr(opts.query);
    const sortKey = VALID_SORTS.has(opts.sortBy) ? opts.sortBy : 'popular';
    const sortParam = SORT_PARAMS[sortKey];
    const activeLang = normalizeLang(opts.lang);
    const isEn = activeLang === 'en';
    const inStockOnly = Boolean(opts.inStockOnly);
    const search = typeof opts.search === 'string'
      ? opts.search
      : (root && root.location && typeof root.location.search === 'string' ? root.location.search : '');
    const fetchImpl = Object.prototype.hasOwnProperty.call(opts, 'fetchImpl')
      ? opts.fetchImpl
      : (root ? root.fetch : undefined);

    if (signal && signal.aborted) {
      throw createAbortError(signal.reason);
    }

    const params = new URLSearchParams(search);
    const simRaw = cleanStr(params.get('simulasi')).toLowerCase();
    const simulated = VALID_SIMULATIONS.has(simRaw) ? simRaw : null;

    if (simulated === 'error') {
      throw new Error(isEn
        ? 'Simulated connection issue: the catalog server is currently unreachable.'
        : 'Simulasi gangguan koneksi: server katalog tidak dapat dihubungi saat ini.');
    }
    if (simulated === 'empty') {
      return { products: [], fromCache: false, warnings: [], simulated: 'empty' };
    }

    if (typeof fetchImpl !== 'function') {
      throw new Error(isEn
        ? 'Fetch is not available in this environment.'
        : 'Fungsi fetch tidak tersedia di lingkungan ini.');
    }

    const targetCategories = activeCategory === 'all'
      ? FETCH_CATEGORIES
      : FETCH_CATEGORIES.filter((c) => c.slug === activeCategory);

    const tasks = targetCategories.map((cat) => {
      const catLabel = getCategoryLabel(cat.slug, activeLang);
      const reqLabel = isEn ? catLabel + ' category' : 'Kategori ' + catLabel;
      return fetchJsonWithRetry(buildCategoryUrl(cat.slug, sortParam), reqLabel, fetchImpl, signal, activeLang)
        .then((data) => {
          const list = Array.isArray(data && data.products) ? data.products : [];
          return list.map((item) => normalizeProduct(item, cat.slug, activeLang)).filter(Boolean);
        });
    });

    if (query) {
      const primaryTerm = getPrimarySearchTerm(query);
      tasks.push(
        fetchJsonWithRetry(buildSearchUrl(primaryTerm, sortParam), isEn ? 'Catalog search' : 'Pencarian katalog', fetchImpl, signal, activeLang)
          .then((data) => {
            const list = Array.isArray(data && data.products) ? data.products : [];
            return list.map((item) => normalizeProduct(item, '', activeLang)).filter(Boolean);
          })
      );
    }

    const results = await Promise.allSettled(tasks);

    if (signal && signal.aborted) {
      throw createAbortError(signal.reason);
    }

    const byId = new Map();
    const warnings = [];
    let succeeded = 0;

    for (const res of results) {
      if (res.status === 'fulfilled') {
        succeeded++;
        for (const item of res.value) {
          if (ALLOWED_CATEGORIES.has(item.category) && !byId.has(item.id)) {
            byId.set(item.id, item);
          }
        }
      } else {
        if (res.reason && res.reason.name === 'AbortError') throw res.reason;
        warnings.push(res.reason && res.reason.message
          ? res.reason.message
          : (isEn ? 'Some categories failed to load.' : 'Sebagian kategori gagal dimuat.'));
      }
    }

    if (succeeded === 0) {
      if (tasks.length === 1 && warnings.length === 1) {
        throw new Error(warnings[0]);
      }
      throw new Error(isEn
        ? 'All catalog categories failed to load. Please check your internet connection and try again.'
        : 'Seluruh kategori katalog gagal dimuat. Periksa koneksi internet Anda lalu coba lagi.');
    }

    const merged = Array.from(byId.values());
    if (merged.length === 0 && !query && !inStockOnly) {
      throw new Error(isEn
        ? 'No products are currently returned by the catalog server.'
        : 'Data produk dari server katalog sedang kosong.');
    }

    let products = filterAndSortProducts(merged, {
      query,
      category: activeCategory,
      sortBy: sortKey,
      inStockOnly: false,
      lang: activeLang
    });

    if (simulated === 'habis') {
      for (let i = 0; i < Math.min(2, products.length); i++) {
        products[i].stock = 0;
      }
    }

    if (inStockOnly) {
      products = products.filter((p) => Number(p.stock) > 0);
    }

    return { products, fromCache: false, warnings, simulated };
  }

  function normalizeProductDetail(raw, lang) {
    const base = normalizeProduct(raw, '', lang);
    if (!base) return null;
    if (cleanStr(raw.warrantyInformation)) base.warrantyInformation = cleanStr(raw.warrantyInformation);
    if (cleanStr(raw.shippingInformation)) base.shippingInformation = cleanStr(raw.shippingInformation);
    if (cleanStr(raw.returnPolicy)) base.returnPolicy = cleanStr(raw.returnPolicy);
    if (raw.dimensions && typeof raw.dimensions === 'object') base.dimensions = raw.dimensions;
    if (Array.isArray(raw.reviews)) base.reviews = raw.reviews;
    return base;
  }

  async function fetchProductById(id, options) {
    const opts = options || {};
    const activeLang = normalizeLang(opts.lang);
    const isEn = activeLang === 'en';
    const numId = Number(id);
    if (!Number.isInteger(numId) || numId <= 0) {
      throw new Error(isEn ? 'Invalid product ID.' : 'ID produk tidak valid.');
    }
    const signal = opts.signal;
    const fetchImpl = Object.prototype.hasOwnProperty.call(opts, 'fetchImpl')
      ? opts.fetchImpl
      : (root ? root.fetch : undefined);

    if (signal && signal.aborted) {
      throw createAbortError(signal.reason);
    }
    if (typeof fetchImpl !== 'function') {
      throw new Error(isEn
        ? 'Fetch is not available in this environment.'
        : 'Fungsi fetch tidak tersedia di lingkungan ini.');
    }

    const url = PRODUCTS_BASE + '/' + encodeURIComponent(String(numId));
    const data = await fetchJsonWithRetry(url, isEn ? 'Product details' : 'Detail produk', fetchImpl, signal, activeLang);
    const product = normalizeProductDetail(data, activeLang);
    if (!product) {
      throw new Error(isEn ? 'Invalid product detail payload.' : 'Data detail produk tidak valid.');
    }
    return product;
  }

  function expandQuery(rawQuery) {
    let remaining = cleanStr(rawQuery).toLowerCase().replace(/\s+/g, ' ');
    if (!remaining) return [];
    const groups = [];
    for (const phrase of MULTI_WORD_KEYS) {
      phrase.re.lastIndex = 0;
      if (phrase.re.test(remaining)) {
        groups.push([phrase.key].concat(SEARCH_SYNONYMS[phrase.key]));
        phrase.re.lastIndex = 0;
        remaining = remaining.replace(phrase.re, ' ').replace(/\s+/g, ' ').trim();
      }
    }
    if (remaining) {
      for (const token of remaining.split(' ')) {
        if (!token) continue;
        const syns = SEARCH_SYNONYMS[token];
        groups.push(syns ? [token].concat(syns) : [token]);
      }
    }
    return groups;
  }

  function matchesGroup(haystack, group) {
    if (haystack.includes(group[0])) return true;
    for (let i = 1; i < group.length; i++) {
      const term = group[i];
      const re = SHORT_SYNONYM_RE[term];
      if (re ? re.test(haystack) : haystack.includes(term)) return true;
    }
    return false;
  }

  function filterAndSortProducts(products, options) {
    if (!Array.isArray(products)) return [];
    const opts = options || {};
    const q = cleanStr(opts.query).toLowerCase().replace(/\s+/g, ' ');
    const category = opts.category || 'all';
    const sortBy = opts.sortBy || 'popular';
    const inStockOnly = Boolean(opts.inStockOnly);
    const hasLang = Object.prototype.hasOwnProperty.call(opts, 'lang') && opts.lang !== undefined;
    const activeLang = normalizeLang(opts.lang);
    const groups = q ? expandQuery(q) : [];

    const filtered = products.filter((p) => {
      if (!p || typeof p !== 'object') return false;
      if (category !== 'all' && p.category !== category) return false;
      if (inStockOnly && !(Number(p.stock) > 0)) return false;
      if (!q) return true;
      const tags = Array.isArray(p.tags) ? p.tags.join(' ') : '';
      const hay = (
        (p.title || '') + ' ' +
        (p.titleId || '') + ' ' +
        (p.titleEn || '') + ' ' +
        (p.description || '') + ' ' +
        (p.descriptionId || '') + ' ' +
        (p.descriptionEn || '') + ' ' +
        (p.brand || '') + ' ' +
        tags + ' ' +
        (CATEGORY_MAP_I18N.id[p.category] || '') + ' ' +
        (CATEGORY_MAP_I18N.en[p.category] || p.category || '')
      ).toLowerCase();
      if (hay.includes(q)) return true;
      for (const group of groups) {
        if (!matchesGroup(hay, group)) return false;
      }
      return true;
    });

    const num = (v) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : 0;
    };
    const titleForSort = (p) => {
      if (activeLang === 'en') return String(p.titleEn || p.title || '');
      return String(p.titleId || p.title || '');
    };

    if (sortBy === 'price-asc') {
      filtered.sort((a, b) => (num(a.price) - num(b.price)) || (num(a.id) - num(b.id)));
    } else if (sortBy === 'price-desc') {
      filtered.sort((a, b) => (num(b.price) - num(a.price)) || (num(a.id) - num(b.id)));
    } else if (sortBy === 'name-asc') {
      filtered.sort((a, b) => titleForSort(a).localeCompare(titleForSort(b), activeLang) || (num(a.id) - num(b.id)));
    } else {
      filtered.sort((a, b) => (num(b.rating) - num(a.rating)) || (num(a.id) - num(b.id)));
    }

    return hasLang ? filtered.map((p) => localizeProduct(p, activeLang)) : filtered;
  }

  function readUrlState(search) {
    try {
      const raw = typeof search === 'string'
        ? search
        : (root && root.location && typeof root.location.search === 'string' ? root.location.search : '');
      const params = new URLSearchParams(raw);
      const query = params.get('q') || '';
      const catRaw = cleanStr(params.get('kategori'));
      const category = Object.prototype.hasOwnProperty.call(CATEGORY_MAP, catRaw) ? catRaw : 'all';
      const sortRaw = cleanStr(params.get('urut'));
      const sortBy = VALID_SORTS.has(sortRaw) ? sortRaw : 'popular';
      const stokRaw = cleanStr(params.get('stok')).toLowerCase();
      const inStockOnly = stokRaw === '1' || stokRaw === 'true';
      const pidRaw = cleanStr(params.get('produk'));
      const pid = pidRaw ? Number(pidRaw) : NaN;
      const productId = Number.isInteger(pid) && pid > 0 ? pid : null;
      const simRaw = cleanStr(params.get('simulasi')).toLowerCase();
      const simulasi = VALID_SIMULATIONS.has(simRaw) ? simRaw : null;
      const lang = normalizeLang(params.get('lang'));
      return { query, category, sortBy, inStockOnly, productId, simulasi, lang };
    } catch (_) {
      return { query: '', category: 'all', sortBy: 'popular', inStockOnly: false, productId: null, simulasi: null, lang: 'id' };
    }
  }

  function writeUrlState(state) {
    if (!state || typeof state !== 'object') return null;
    try {
      const loc = root && root.location;
      const hist = root && root.history;
      if (!loc || typeof loc.search !== 'string' || !hist || typeof hist.replaceState !== 'function') {
        return null;
      }
      const params = new URLSearchParams(loc.search);
      const has = (key) => Object.prototype.hasOwnProperty.call(state, key);

      if (has('query')) {
        const q = cleanStr(state.query);
        if (q) params.set('q', q);
        else params.delete('q');
      }
      if (has('category')) {
        const cat = cleanStr(state.category);
        if (cat && cat !== 'all' && Object.prototype.hasOwnProperty.call(CATEGORY_MAP, cat)) {
          params.set('kategori', cat);
        } else {
          params.delete('kategori');
        }
      }
      if (has('sortBy')) {
        const sort = cleanStr(state.sortBy);
        if (sort && sort !== 'popular' && VALID_SORTS.has(sort)) params.set('urut', sort);
        else params.delete('urut');
      }
      if (has('inStockOnly')) {
        if (state.inStockOnly) params.set('stok', '1');
        else params.delete('stok');
      }
      if (has('productId')) {
        const pid = Number(state.productId);
        if (Number.isInteger(pid) && pid > 0) params.set('produk', String(pid));
        else params.delete('produk');
      }
      if (has('simulasi')) {
        const sim = cleanStr(state.simulasi).toLowerCase();
        if (VALID_SIMULATIONS.has(sim)) params.set('simulasi', sim);
        else params.delete('simulasi');
      }
      if (has('lang')) {
        if (normalizeLang(state.lang) === 'en') params.set('lang', 'en');
        else params.delete('lang');
      }

      const qs = params.toString();
      const pathname = typeof loc.pathname === 'string' ? loc.pathname : '';
      const hash = typeof loc.hash === 'string' ? loc.hash : '';
      const nextUrl = pathname + (qs ? '?' + qs : '') + hash;
      const currentUrl = pathname + loc.search + hash;
      if (nextUrl !== currentUrl) {
        hist.replaceState(null, '', nextUrl);
      }
      return nextUrl;
    } catch (_) {
      return null;
    }
  }

  const SoftscapeAPI = {
    WHATSAPP_NUMBER,
    USD_TO_IDR,
    CATEGORIES,
    CATEGORY_MAP,
    CATEGORIES_I18N,
    getCategories,
    getCategoryLabel,
    localizeProduct,
    toIdr,
    buildWhatsAppUrl,
    fetchCatalog,
    fetchProductById,
    filterAndSortProducts,
    readUrlState,
    writeUrlState
  };

  if (root) root.SoftscapeAPI = SoftscapeAPI;
  if (typeof module === 'object' && module && module.exports) {
    module.exports = SoftscapeAPI;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
