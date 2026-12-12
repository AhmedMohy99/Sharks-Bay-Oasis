// Facilities & experiences. Source: old-site About page, room descriptions,
// service pages, gallery categories and video titles. The old service pages
// (diving, water sports, safari) had no unique text, so copy here is limited to
// what the old site supports; operational details (operators, schedules, prices)
// are left for the resort to supply.
import type { L, LList } from '../i18n';

export interface Experience {
  slug: string;
  legacy: string[];
  name: L;
  kicker: L;
  short: L;
  body: LList;
  highlights: L[];
  /** null: the photo was rejected by the client and its replacement is pending. */
  hero: string | null;
  /** Gallery category (src/content/gallery.ts) with more photos. */
  gallery?: string;
  /** Video IDs from src/content/gallery.ts → videos. */
  videos?: string[];
  /** Shown when details are offered by partners or on request. */
  note?: L;
}

export const experiences: Experience[] = [
  {
    slug: 'beach',
    legacy: [],
    name: { en: 'The Beach', ar: 'الشاطئ' },
    kicker: { en: 'Walk-in sea · coral reef', ar: 'نزول مباشر إلى البحر · شعاب مرجانية' },
    short: {
      en: 'One of the few spots on this coast where you can walk straight into the sea — with coral just beyond the shore.',
      ar: 'من الأماكن القليلة على هذا الساحل التي يمكنك فيها النزول إلى البحر مباشرة — والشعاب المرجانية على بعد خطوات من الشاطئ.',
    },
    body: {
      en: [
        'Shark’s Bay is one of the few places in the area with a walk-in sea and abundant coral. The resort’s private beach keeps the character of old Sinai: soft sand, shaded loungers and palm-thatched umbrellas, and water so clear the reef is visible from the jetty.',
        'Days here move at the pace of the tide. Swim, snorkel straight from the beach, or join a game of beach volleyball, racket ball or football when the sun begins to soften.',
      ],
      ar: [
        'يُعد خليج القرش من الأماكن القليلة في المنطقة التي تتيح النزول المباشر إلى البحر مع شعاب مرجانية وفيرة. يحتفظ الشاطئ الخاص بالمنتجع بطابع سيناء القديمة: رمال ناعمة وكراسي استرخاء مظللة ومظلات من سعف النخيل، ومياه صافية تظهر فيها الشعاب من على الرصيف.',
        'تسير الأيام هنا على إيقاع المد. اسبح أو مارس الغطس السطحي مباشرة من الشاطئ، أو انضم إلى مباراة كرة طائرة شاطئية أو راكيت أو كرة قدم حين تلين الشمس.',
      ],
    },
    highlights: [
      { en: 'Private beach with shaded loungers', ar: 'شاطئ خاص مع كراسي استرخاء مظللة' },
      { en: 'Walk-in sea and coral reef', ar: 'نزول مباشر إلى البحر وشعاب مرجانية' },
      { en: 'Snorkelling from the shore', ar: 'الغطس السطحي من الشاطئ' },
      { en: 'Beach volleyball, racket ball and football', ar: 'كرة طائرة شاطئية وراكيت وكرة قدم' },
    ],
    hero: 'beach/sign-beach', // client-approved 8 Nov 2026 (replaces the rejected beach/aerial)
    gallery: 'beach',
  },
  {
    slug: 'pools',
    legacy: [],
    name: { en: 'Pools & Gardens', ar: 'حمامات السباحة والحدائق' },
    kicker: { en: 'Terraced pools · sea views', ar: 'مسابح متدرجة · إطلالات بحرية' },
    short: {
      en: 'Pools set across the resort’s terraced levels, several looking straight out to sea, framed by lawns and gardens.',
      ar: 'مسابح موزعة على مستويات المنتجع المتدرجة، يطل عدد منها مباشرة على البحر، وتحيط بها المروج والحدائق.',
    },
    body: {
      en: [
        'The resort steps down the hillside towards the Red Sea, and its pools follow — each on a different level, each with its own mood, and several with an uninterrupted view of the water. Little bridges cross the larger pools; loungers and umbrellas line the stone decks.',
        'Space and greenery were the starting point for Shark’s Bay Oasis. Lawns, palms and flowering borders soften the whitewashed buildings, and after dark the pools and gardens become the quietest place in the resort — a good spot for an evening of stillness under the stars.',
      ],
      ar: [
        'ينحدر المنتجع على سفح التل نحو البحر الأحمر، وتتبعه حمامات السباحة — كل منها على مستوى مختلف وبأجواء خاصة، ويتمتع عدد منها بإطلالة مفتوحة على البحر. تعبر جسور صغيرة المسابح الكبيرة، وتصطف كراسي الاسترخاء والمظلات على الأرضيات الحجرية.',
        'كانت المساحة والخضرة نقطة البداية في تصميم شاركس باي أواسيس. تلطّف المروج والنخيل والأحواض المزهرة المباني البيضاء، ومع حلول الليل تصبح المسابح والحدائق أهدأ مكان في المنتجع — مكانًا مثاليًا لأمسية من السكينة تحت النجوم.',
      ],
    },
    highlights: [
      { en: 'Pools on different levels of the resort', ar: 'مسابح على مستويات مختلفة من المنتجع' },
      { en: 'Several pools with direct sea views', ar: 'عدة مسابح بإطلالة مباشرة على البحر' },
      { en: 'Landscaped lawns and gardens', ar: 'مروج وحدائق منسقة' },
      { en: 'Children’s playground', ar: 'ملعب للأطفال' },
    ],
    hero: 'resort/pool-bridge-sea',
    gallery: 'pools',
  },
  {
    slug: 'diving',
    legacy: ['/service/diving'],
    name: { en: 'Diving & Snorkelling', ar: 'الغوص والغطس' },
    kicker: { en: 'The reef at your doorstep', ar: 'الشعاب على عتبة بابك' },
    short: {
      en: 'Shark’s Bay is home to several dive centres, and its reef begins right off the beach.',
      ar: 'يضم خليج القرش عدة مراكز غوص، وتبدأ شعابه المرجانية على مقربة من الشاطئ.',
    },
    body: {
      en: [
        'Diving is the reason many people first come to Shark’s Bay. The bay is home to a host of dive centres, including White Night, and the coral begins just off the resort’s own beach — so a first look at the reef can be as simple as a mask, fins and a few steps into the water.',
        'For certified divers and first-timers alike, dives and courses are arranged with the dive centres in the bay. Our reservations team is happy to point you in the right direction before you arrive.',
      ],
      ar: [
        'الغوص هو السبب الذي يجذب كثيرين إلى خليج القرش للمرة الأولى. يضم الخليج عددًا من مراكز الغوص، منها وايت نايت، وتبدأ الشعاب المرجانية على مقربة من شاطئ المنتجع — لذا قد تكون أول نظرة على الشعاب بسيطة كقناع وزعانف وبضع خطوات في الماء.',
        'سواء كنت غواصًا معتمدًا أو تخوض التجربة للمرة الأولى، تُنظَّم الغطسات والدورات مع مراكز الغوص في الخليج. يسعد فريق الحجوزات بإرشادك قبل وصولك.',
      ],
    },
    highlights: [
      { en: 'Coral reef reachable from the beach', ar: 'شعاب مرجانية يمكن الوصول إليها من الشاطئ' },
      { en: 'Several dive centres in Shark’s Bay', ar: 'عدة مراكز غوص في خليج القرش' },
      { en: 'Snorkelling for all ages', ar: 'غطس سطحي لجميع الأعمار' },
    ],
    hero: 'redsea/table-coral', // licensed (credited): the old website's diving photos were rejected
    gallery: 'diving',
    videos: ['_RaaGpKfyJU'],
    note: {
      en: 'Dives and courses are provided by independent dive centres in Shark’s Bay. Ask our team for current options.',
      ar: 'تُقدَّم الغطسات والدورات من خلال مراكز غوص مستقلة في خليج القرش. تواصل مع فريقنا لمعرفة الخيارات المتاحة.',
    },
  },
  {
    slug: 'water-sports',
    legacy: ['/service/water-sports'],
    name: { en: 'Water Sports', ar: 'الرياضات المائية' },
    kicker: { en: 'Out on the bay', ar: 'في عرض الخليج' },
    short: {
      en: 'When the sea calls for something faster — water sports and sea trips on the bay.',
      ar: 'حين يدعوك البحر لشيء أسرع — رياضات مائية ورحلات بحرية في الخليج.',
    },
    body: {
      en: [
        'The bay’s sheltered water is made for being out on it. Water sports and sea trips are among the activities available to guests at Shark’s Bay Oasis — a burst of adrenaline between long, slow afternoons on the sand.',
        'Activities vary with the season and the sea. Let the reservations team know what you would like to try and they will share what is running during your stay.',
      ],
      ar: [
        'مياه الخليج الهادئة مثالية للانطلاق في البحر. تُعد الرياضات المائية والرحلات البحرية من الأنشطة المتاحة لضيوف شاركس باي أواسيس — جرعة من الحماس بين فترات العصر الطويلة الهادئة على الرمال.',
        'تختلف الأنشطة حسب الموسم وحالة البحر. أخبر فريق الحجوزات بما ترغب في تجربته وسيطلعك على المتاح خلال فترة إقامتك.',
      ],
    },
    highlights: [
      { en: 'Water sports on the bay', ar: 'رياضات مائية في الخليج' },
      { en: 'Sea trips', ar: 'رحلات بحرية' },
    ],
    // The old site's water-sports image is a promotional collage (misspelt caption,
    // non-Sinai scenery), so the bay's boats illustrate sea trips until real photos arrive.
    hero: 'beach/boats',
    gallery: 'water-sports',
    videos: ['cGkU2H_S-S4', 'WTsVDOR6pfo', '9EKB28qxt7o'],
    note: {
      en: 'Availability and prices are confirmed locally. Ask our team before you travel.',
      ar: 'يتم تأكيد التوفر والأسعار محليًا. تواصل مع فريقنا قبل السفر.',
    },
  },
  {
    slug: 'safari',
    legacy: ['/service/safari'],
    name: { en: 'Desert Safari', ar: 'رحلات السفاري' },
    kicker: { en: 'Into the Sinai', ar: 'إلى قلب سيناء' },
    short: {
      en: 'Behind the coast lies the Sinai desert. Safari trips can be arranged for guests who want to see it.',
      ar: 'خلف الساحل تمتد صحراء سيناء. يمكن ترتيب رحلات السفاري للضيوف الراغبين في استكشافها.',
    },
    body: {
      en: [
        'Sharm El Sheikh sits where the Sinai desert meets the Red Sea, and a day inland is a striking contrast to life by the water — wide skies, layered mountains and the quiet of the desert.',
        'Safari is listed among the services at Shark’s Bay Oasis. Contact the reservations team to arrange a trip and to hear about current itineraries.',
      ],
      ar: [
        'تقع شرم الشيخ حيث تلتقي صحراء سيناء بالبحر الأحمر، ويمثل يوم في الداخل تباينًا لافتًا مع الحياة بجوار الماء — سماء رحبة وجبال متدرجة وسكون الصحراء.',
        'السفاري من الخدمات المتاحة في شاركس باي أواسيس. تواصل مع فريق الحجوزات لترتيب رحلتك والتعرف على المسارات المتاحة.',
      ],
    },
    highlights: [
      { en: 'Arranged on request', ar: 'تُرتب عند الطلب' },
      { en: 'Sinai desert landscapes', ar: 'مناظر صحراء سيناء' },
    ],
    hero: null, // the old website's photo was rejected (8 Nov 2026); no approved or licensed replacement yet
    note: {
      en: 'Itineraries, timings and prices are confirmed on request.',
      ar: 'يتم تأكيد المسارات والمواعيد والأسعار عند الطلب.',
    },
  },
];

/** Guest services mentioned on the old site (no dedicated pages). */
export const services: { name: L; text: L }[] = [
  {
    name: { en: 'Beach restaurant & mocktail bar', ar: 'مطعم شاطئ وبار موكتيل' },
    text: { en: 'A variety of dishes and refreshments by the sea.', ar: 'تشكيلة من الأطباق والمرطبات بجوار البحر.' },
  },
  {
    name: { en: 'Shops & grocery delivery', ar: 'متاجر وتوصيل البقالة' },
    text: { en: 'Stock your kitchenette without leaving the resort — available on request.', ar: 'جهّز مطبخك دون مغادرة المنتجع — متاح عند الطلب.' },
  },
  {
    name: { en: 'Laundry service', ar: 'خدمة غسيل الملابس' },
    text: { en: 'Available on request.', ar: 'متاحة عند الطلب.' },
  },
  {
    name: { en: 'Children’s playground', ar: 'ملعب للأطفال' },
    text: { en: 'Space for younger guests to play.', ar: 'مساحة للعب الضيوف الصغار.' },
  },
  {
    name: { en: 'Free private parking', ar: 'موقف سيارات خاص مجاني' },
    text: { en: 'On site, no reservation needed.', ar: 'داخل الموقع، دون حجز مسبق.' },
  },
];

export function getExperience(slug: string) {
  return experiences.find((e) => e.slug === slug);
}
