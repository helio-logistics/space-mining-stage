export const SUPPORTED_LOCALES = ['en','zh-CN','zh-Hant','es','ar','hi','pt','fr','de','ja','ru','ko','id','tr','it','nl','pl','vi','th','fa','ur','bn','ms','fil','sw','ha','he'];
export const RTL_LOCALES = new Set(['ar','fa','ur','he']);

const NATIVE = { en:'English','zh-CN':'简体中文','zh-Hant':'繁體中文',es:'Español',ar:'العربية',hi:'हिन्दी',pt:'Português',fr:'Français',de:'Deutsch',ja:'日本語',ru:'Русский',ko:'한국어',id:'Indonesia',tr:'Türkçe',it:'Italiano',nl:'Nederlands',pl:'Polski',vi:'Tiếng Việt',th:'ไทย',fa:'فارسی',ur:'اردو',bn:'বাংলা',ms:'Melayu',fil:'Filipino',sw:'Kiswahili',ha:'Hausa',he:'עברית' };

const COPY = {
  en: { map:'Star map',estimate:'Space mining estimate',ecosystem:'RE8CH ecosystem',about:'About',live:'LIVE',search:'Search asteroids',overview:'Overview',approaches:'Approaches',featured:'Featured',optical:'Optical',iron:'Fe–Ni',gold:'Au / PGM',rare:'Rare earth',water:'Hydration',history:'History',now:'Live now',sources:'Data & assumptions',target:'Target',launch:'Launch',commodity:'Commodity',mission:'Mission',payload:'Outbound payload',isp:'Deep-space Isp',platform:'Spacecraft platform',capture:'Capture system',operations:'Mission operations',returnSystem:'Return system',contingency:'Contingency',price:'Fair price',oreMass:'Returned ore',grade:'Recoverable grade',recovery:'Recovery',route:'Transfer route',travel:'One-way time',deltaV:'Round-trip Δv proxy',propellant:'Propellant',cost:'Estimated process cost',recovered:'Recovered commodity',fairValue:'Earth fair value',ratio:'VALUE / COST',exact:'Enter exact value',apply:'Apply',cancel:'Cancel',noResults:'No matching targets',details:'Orbit & provenance',confidence:'Confidence',diameter:'Diameter',distance:'Distance',velocity:'Velocity' },
  'zh-CN': { map:'星图',estimate:'太空挖矿方案估价',ecosystem:'RE8CH 生态',about:'关于',live:'直播',search:'搜索小行星',overview:'总览',approaches:'近期接近',featured:'精选目标',optical:'光学',iron:'铁镍',gold:'金/铂族',rare:'稀土',water:'含水',history:'历史',now:'当前直播',sources:'数据与假设',target:'勘探目标',launch:'发射产品',commodity:'商品基准',mission:'任务参数',payload:'出发载荷',isp:'深空发动机 Isp',platform:'航天器平台',capture:'捕获系统',operations:'任务运营',returnSystem:'返航系统',contingency:'预备金',price:'公允价格',oreMass:'返航矿石',grade:'可回收品位',recovery:'提取回收率',route:'传递路线',travel:'单程时间',deltaV:'往返 Δv 代理值',propellant:'推进剂质量',cost:'过程成本预估',recovered:'回收商品质量',fairValue:'地面公允价值',ratio:'价值 / 成本',exact:'输入精确数值',apply:'应用',cancel:'取消',noResults:'没有匹配目标',details:'轨道与来源',confidence:'置信度',diameter:'直径',distance:'距离',velocity:'速度' },
  'zh-Hant': { map:'星圖',estimate:'太空採礦方案估價',search:'搜尋小行星',overview:'總覽',approaches:'近期接近',featured:'精選目標',optical:'光學',iron:'鐵鎳',gold:'金／鉑族',rare:'稀土',water:'含水',target:'勘探目標',launch:'發射產品',commodity:'商品基準',payload:'出發載荷',price:'公允價格',cost:'過程成本預估',fairValue:'地面公允價值' },
  es:{map:'Mapa estelar',estimate:'Estimador de minería espacial',search:'Buscar asteroides',overview:'Vista general',approaches:'Aproximaciones',featured:'Destacados',target:'Objetivo',launch:'Lanzamiento',commodity:'Mineral',cost:'Coste estimado',fairValue:'Valor justo'},
  ar:{map:'خريطة النجوم',estimate:'تقدير مشروع التعدين الفضائي',search:'بحث عن كويكبات',overview:'نظرة عامة',approaches:'اقترابات',featured:'مختارة',target:'الهدف',launch:'الإطلاق',commodity:'المعدن',cost:'التكلفة المقدرة',fairValue:'القيمة العادلة'},
  hi:{map:'तारा मानचित्र',estimate:'अंतरिक्ष खनन अनुमान',search:'क्षुद्रग्रह खोजें',overview:'अवलोकन',target:'लक्ष्य',launch:'प्रक्षेपण',commodity:'खनिज',cost:'अनुमानित लागत',fairValue:'उचित मूल्य'},
  pt:{map:'Mapa estelar',estimate:'Estimativa de mineração espacial',search:'Buscar asteroides',overview:'Visão geral',target:'Alvo',launch:'Lançamento',commodity:'Mineral',cost:'Custo estimado',fairValue:'Valor justo'},
  fr:{map:'Carte stellaire',estimate:'Estimation minière spatiale',search:'Rechercher des astéroïdes',overview:'Vue générale',target:'Cible',launch:'Lancement',commodity:'Minerai',cost:'Coût estimé',fairValue:'Juste valeur'},
  de:{map:'Sternkarte',estimate:'Weltraumbergbau-Kalkulation',search:'Asteroiden suchen',overview:'Übersicht',target:'Ziel',launch:'Start',commodity:'Rohstoff',cost:'Geschätzte Kosten',fairValue:'Fairer Wert'},
  ja:{map:'星図',estimate:'宇宙採掘プラン見積り',search:'小惑星を検索',overview:'全体',target:'対象',launch:'打上げ',commodity:'鉱物',cost:'推定コスト',fairValue:'公正価値'},
  ru:{map:'Звёздная карта',estimate:'Оценка космической добычи',search:'Поиск астероидов',overview:'Обзор',target:'Цель',launch:'Запуск',commodity:'Сырьё',cost:'Оценка затрат',fairValue:'Справедливая стоимость'},
  ko:{map:'성도',estimate:'우주 채굴 계획 견적',search:'소행성 검색',overview:'개요',target:'대상',launch:'발사',commodity:'광물',cost:'예상 비용',fairValue:'공정 가치'},
  id:{map:'Peta bintang',estimate:'Estimasi penambangan antariksa',search:'Cari asteroid',overview:'Ikhtisar',target:'Target',launch:'Peluncuran',commodity:'Mineral',cost:'Perkiraan biaya',fairValue:'Nilai wajar'},
  tr:{map:'Yıldız haritası',estimate:'Uzay madenciliği tahmini',search:'Asteroit ara',overview:'Genel bakış',target:'Hedef',launch:'Fırlatma',commodity:'Maden',cost:'Tahmini maliyet',fairValue:'Makul değer'},
  it:{map:'Mappa stellare',estimate:'Stima estrazione spaziale',search:'Cerca asteroidi',overview:'Panoramica',target:'Obiettivo',launch:'Lancio',commodity:'Minerale',cost:'Costo stimato',fairValue:'Valore equo'},
  nl:{map:'Sterrenkaart',estimate:'Raming ruimtemijnbouw',search:'Asteroïden zoeken',overview:'Overzicht',target:'Doel',launch:'Lancering',commodity:'Grondstof',cost:'Geschatte kosten',fairValue:'Reële waarde'},
  pl:{map:'Mapa gwiazd',estimate:'Wycena górnictwa kosmicznego',search:'Szukaj asteroid',overview:'Przegląd',target:'Cel',launch:'Start',commodity:'Surowiec',cost:'Szacowany koszt',fairValue:'Wartość godziwa'},
  vi:{map:'Bản đồ sao',estimate:'Ước tính khai khoáng không gian',search:'Tìm tiểu hành tinh',overview:'Tổng quan',target:'Mục tiêu',launch:'Phóng',commodity:'Khoáng sản',cost:'Chi phí ước tính',fairValue:'Giá trị hợp lý'},
  th:{map:'แผนที่ดาว',estimate:'ประมาณการเหมืองอวกาศ',search:'ค้นหาดาวเคราะห์น้อย',overview:'ภาพรวม',target:'เป้าหมาย',launch:'การปล่อย',commodity:'แร่',cost:'ต้นทุนประมาณการ',fairValue:'มูลค่ายุติธรรม'},
  fa:{map:'نقشه ستاره‌ای',estimate:'برآورد معدن‌کاری فضایی',search:'جستجوی سیارک',overview:'نمای کلی',target:'هدف',launch:'پرتاب',commodity:'ماده معدنی',cost:'هزینه برآوردی',fairValue:'ارزش منصفانه'},
  ur:{map:'ستاروں کا نقشہ',estimate:'خلائی کان کنی تخمینہ',search:'سیارچے تلاش کریں',overview:'جائزہ',target:'ہدف',launch:'لانچ',commodity:'معدن',cost:'تخمینی لاگت',fairValue:'منصفانہ قدر'},
  bn:{map:'তারার মানচিত্র',estimate:'মহাকাশ খনন মূল্যায়ন',search:'গ্রহাণু খুঁজুন',overview:'সারাংশ',target:'লক্ষ্য',launch:'উৎক্ষেপণ',commodity:'খনিজ',cost:'আনুমানিক খরচ',fairValue:'ন্যায্য মূল্য'},
  ms:{map:'Peta bintang',estimate:'Anggaran perlombongan angkasa',search:'Cari asteroid',overview:'Gambaran',target:'Sasaran',launch:'Pelancaran',commodity:'Mineral',cost:'Anggaran kos',fairValue:'Nilai saksama'},
  fil:{map:'Mapa ng bituin',estimate:'Tantiya sa pagmimina sa kalawakan',search:'Maghanap ng asteroid',overview:'Pangkalahatan',target:'Target',launch:'Paglunsad',commodity:'Mineral',cost:'Tinatayang gastos',fairValue:'Makatarungang halaga'},
  sw:{map:'Ramani ya nyota',estimate:'Makadirio ya uchimbaji angani',search:'Tafuta asteroidi',overview:'Muhtasari',target:'Lengo',launch:'Uzinduzi',commodity:'Madini',cost:'Gharama iliyokadiriwa',fairValue:'Thamani ya haki'},
  ha:{map:'Taswirar taurari',estimate:'Kiyasin hakar ma’adinan sarari',search:'Nemo asteroid',overview:'Bayani',target:'Manufa',launch:'Harba',commodity:'Ma’adani',cost:'Kudin da aka kiyasta',fairValue:'Darajar adalci'},
  he:{map:'מפת כוכבים',estimate:'אומדן כריית חלל',search:'חיפוש אסטרואידים',overview:'סקירה',target:'יעד',launch:'שיגור',commodity:'מחצב',cost:'עלות משוערת',fairValue:'שווי הוגן'}
};

export function normalizeLocale(value) { const v=String(value??'').trim().toLowerCase(); if(!v)return null; return SUPPORTED_LOCALES.find((x)=>x.toLowerCase()===v) || SUPPORTED_LOCALES.find((x)=>v.startsWith(x.toLowerCase().split('-')[0])) || null; }
export function getLocale() { const query=typeof location==='undefined'?null:normalizeLocale(new URLSearchParams(location.search).get('lang')); let saved=null; try { saved=normalizeLocale(localStorage.getItem('re8ch-locale-choice')); } catch {} const browser=typeof navigator==='undefined'?null:normalizeLocale(navigator.language); return query || saved || browser || 'zh-CN'; }
export const locale = getLocale();
export function t(key) { return COPY[locale]?.[key] || COPY.en[key] || key; }
export function formatNumber(value, options={}) { return new Intl.NumberFormat(locale, options).format(value); }
export function formatCurrency(value) { return new Intl.NumberFormat(locale,{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:2}).format(value||0); }
export function languageOptions(pathname=typeof location==='undefined'?'/':location.pathname) { return SUPPORTED_LOCALES.map((value)=>({label:NATIVE[value],value,href:`${pathname}?lang=${encodeURIComponent(value)}`})); }
export function initUi(page) {
  document.documentElement.lang=locale; document.documentElement.dir=RTL_LOCALES.has(locale)?'rtl':'ltr';
  document.querySelectorAll('[data-i18n]').forEach((node)=>{ node.textContent=t(node.dataset.i18n); });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((node)=>{ node.placeholder=t(node.dataset.i18nPlaceholder); });
  const nav=document.querySelector('re8ch-navigator'); const footer=document.querySelector('re8ch-footer');
  const links=[{label:{en:t('map')},href:`/?lang=${locale}`,current:page==='map'},{label:{en:t('estimate')},href:`/mission.html?lang=${locale}`,current:page==='mission'},{label:{en:t('ecosystem')},href:'#re8chFooter'},{label:{en:t('about')},href:'https://re8ch.com/zh/about'}];
  for (const component of [nav,footer]) { if (!component) continue; component.setAttribute('locale',locale); component.setAttribute('language-options',JSON.stringify(languageOptions())); }
  nav?.setAttribute('links',JSON.stringify(links));
  return {locale,t};
}
