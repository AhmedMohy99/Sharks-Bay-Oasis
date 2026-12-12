// "A day by the Red Sea": the homepage as one day at Shark's Bay Oasis, from before dawn to
// after dark. Every chapter is anchored to real photographs; the times shown next to photos are
// their camera capture times (EXIF), never invented. Copy only describes what the resort offers
// elsewhere on this site (see src/content/pages.ts and docs/content-inventory.md).
// All text here is also editable per language in Admin → Website editor once built.
import type { L } from '../i18n';

export type ChapterId = 'before-dawn' | 'sunrise' | 'morning' | 'blue-hours' | 'afternoon' | 'sunset' | 'after-dark';

export interface Chapter {
  id: ChapterId;
  num: string;
  name: L;
  /** Short line for the chapter navigator. */
  hint: L;
  /** The day indicator's sun position (0 = horizon left, 1 = horizon right; night uses the moon). */
  sun: number;
}

export const chapters: Chapter[] = [
  { id: 'before-dawn', num: '01', name: { en: 'Before dawn', ar: 'قبل الفجر' }, hint: { en: 'Arrival', ar: 'الوصول' }, sun: 0 },
  { id: 'sunrise', num: '02', name: { en: 'Sunrise', ar: 'الشروق' }, hint: { en: 'Discover the resort', ar: 'اكتشف المنتجع' }, sun: 0.08 },
  { id: 'morning', num: '03', name: { en: 'The morning', ar: 'الصباح' }, hint: { en: 'Your apartment', ar: 'شقتك' }, sun: 0.26 },
  { id: 'blue-hours', num: '04', name: { en: 'The blue hours', ar: 'الساعات الزرقاء' }, hint: { en: 'Beach & Red Sea', ar: 'الشاطئ والبحر الأحمر' }, sun: 0.5 },
  { id: 'afternoon', num: '05', name: { en: 'Afternoon', ar: 'العصر' }, hint: { en: 'Pools & gardens', ar: 'المسابح والحدائق' }, sun: 0.72 },
  { id: 'sunset', num: '06', name: { en: 'Sunset', ar: 'الغروب' }, hint: { en: 'The story of Shark’s Bay', ar: 'حكاية خليج القرش' }, sun: 0.94 },
  { id: 'after-dark', num: '07', name: { en: 'After dark', ar: 'بعد حلول الظلام' }, hint: { en: 'Evenings & your stay', ar: 'الأمسيات وإقامتك' }, sun: 1 },
];

/** Camera capture times (EXIF, local time of the shoot) for photos shown with a time stamp. */
export const shotAt: Record<string, string> = {
  'day/dawn-tiran': '05:35', 'day/dawn-tiran-tall': '05:35', 'resort/pool-evening': '05:32',
  'beach/sunset': '05:47', 'beach/jetty': '05:54', 
  'day/basata-cafe': '06:10', 'beach/boats': '06:21', 'resort/pool-gardens': '06:46',
  'day/morning-twin': '07:00', 'day/morning-bedroom': '07:09', 'day/morning-living': '07:26', 'day/morning-lounge': '07:37',
  'resort/bougainvillea': '13:01', 'resort/pools-overview': '14:01', 'resort/pool-sea-view': '14:14', 'resort/pool-panorama': '14:35',
  'day/balcony-chairs': '15:13', 'resort/pool-apartments': '15:18', 'day/bedroom-sea-view': '15:22', 'day/pool-gazebo': '15:25', 'resort/garden-path': '15:37',
  'beach/arch': '15:38', 'beach/gazebo': '15:41', 'day/basata-bar': '15:50',
  'resort/gardens': '17:06',
  'day/night-moon': '21:49', 'dining/basata-night': '22:22', 'day/night-pool': '22:23', 'day/night-path': '22:34', 'day/night-apartments': '22:41', 'day/night-avenue': '22:53',
};

export const day = {
  meta: {
    title: { en: "Shark's Bay Oasis — A day by the Red Sea, Shark’s Bay, Sharm El Sheikh", ar: 'شاركس باي أواسيس — يوم على شاطئ البحر الأحمر، خليج القرش، شرم الشيخ' } as L,
    description: {
      en: 'Apartments above a private beach in Shark’s Bay, Sharm El Sheikh. Watch the sun rise over Tiran Island, swim in terraced pools and walk straight onto the reef.',
      ar: 'شقق فوق شاطئ خاص في خليج القرش بشرم الشيخ. شاهد الشمس تشرق بجوار جزيرة تيران، واسبح في مسابح متدرجة، وانزل مباشرة إلى الشعاب.',
    } as L,
  },

  opening: {
    place: { en: 'Shark’s Bay · Sharm El Sheikh · Egypt', ar: 'خليج القرش · شرم الشيخ · مصر' } as L,
    // From the map pin on the resort's own website (27°57'15.8"N 34°23'05.8"E), see src/content/site.ts.
    coords: { en: '27°57′ N · 34°23′ E', ar: '27°57′ شمالًا · 34°23′ شرقًا' } as L,
    stages: [
      { en: 'Before dawn', ar: 'قبل الفجر' },
      { en: 'First light', ar: 'أول ضوء' },
      { en: 'Sunrise', ar: 'الشروق' },
    ] as L[],
    now: { en: 'Now in Sharm El Sheikh', ar: 'الآن في شرم الشيخ' } as L,
    photo: { en: 'Sunrise over Tiran Island, photographed from the resort at 05:35', ar: 'الشروق فوق جزيرة تيران، صُوِّر من المنتجع في الساعة 05:35' } as L,
    title: { en: ['Where the Red Sea', 'becomes your <em>everyday</em>'], ar: ['حيث يصبح البحر الأحمر', '<em>جزءًا من يومك</em>'] },
    text: {
      en: 'Discover a place where the sea, the mountains, and the rhythm of the day come together.',
      ar: 'اكتشف مكانًا يلتقي فيه البحر والجبال وإيقاع اليوم.',
    } as L,
    explore: { en: 'Explore the resort', ar: 'استكشف المنتجع' } as L,
    stay: { en: 'Discover your stay', ar: 'اكتشف إقامتك' } as L,
    skip: { en: 'Skip intro', ar: 'تخطَّ المقدمة' } as L,
    scroll: { en: 'Begin the day', ar: 'ابدأ اليوم' } as L,
  },

  sunrise: {
    // Observable in the opening photograph and the beach photographs taken 05:35–06:00.
    statement: {
      en: 'At Shark’s Bay the sun comes up out of the sea. It rises beside <em>Tiran Island</em>, lights the water first, then the pools, then the white terraces climbing the hill — and before six the beach below is already in the sun.',
      ar: 'في خليج القرش تشرق الشمس من البحر. تطلع بجوار <em>جزيرة تيران</em>، فتضيء الماء أولًا، ثم المسابح، ثم المدرجات البيضاء الصاعدة على التل — وقبل السادسة تكون الشمس قد بلغت الشاطئ في الأسفل.',
    } as L,
    link: { en: 'About the resort', ar: 'عن المنتجع' } as L,
  },

  morning: {
    title: { en: 'Mornings of <em>your own</em>', ar: 'صباحات <em>خاصة بك</em>' } as L,
    text: {
      en: 'Here you wake up in an apartment rather than a room: a bedroom that is yours, a living area, a kitchenette for slow breakfasts and a balcony or terrace over the pools. Choose the one that fits the way you travel.',
      ar: 'هنا تستيقظ في شقة لا في غرفة: غرفة نوم خاصة بك، ومنطقة معيشة، ومطبخ صغير لإفطار هادئ، وشرفة أو تراس يطل على المسابح. اختر ما يناسب طريقة سفرك.',
    } as L,
    note: {
      en: 'Interiors photographed between 07:00 and 07:40. Each apartment page shows its own layout and photos.',
      ar: 'صُوِّرت الغرف الداخلية بين الساعة 07:00 و07:40. تعرض صفحة كل شقة تصميمها وصورها.',
    } as L,
    compare: { en: 'Compare the apartments', ar: 'قارن بين الشقق' } as L,
  },

  blue: {
    title: { en: 'Step off the sand, <em>straight onto the reef</em>', ar: 'من الرمال <em>مباشرة إلى الشعاب</em>' } as L,
    pools: {
      en: 'Up the hill, six pools on different levels catch the same blue. Several look straight out over the Red Sea; all of them are a short walk from your door.',
      ar: 'وعلى التل، تلتقط ستة مسابح على مستويات مختلفة الزرقة نفسها. يطل عدد منها مباشرة على البحر الأحمر، وجميعها على بعد خطوات من بابك.',
    } as L,
    expTitle: { en: 'Below the surface, <em>and beyond the coast</em>', ar: 'تحت سطح الماء <em>وما وراء الساحل</em>' } as L,
  },

  afternoon: {
    title: { en: 'The slow part <em>of the day</em>', ar: 'الجزء الهادئ <em>من اليوم</em>' } as L,
    text: {
      en: 'Afternoons belong to the pools and the gardens: lawns between the apartments, palms along the paths, bougainvillea on the walls, and a quiet corner on every level. Down by the sea, the Bedouin seating and the beach bar are open to the breeze.',
      ar: 'العصر للمسابح والحدائق: مروج بين الشقق، ونخيل على امتداد الممرات، وزهور الجهنمية على الجدران، وركن هادئ في كل مستوى. وعند البحر، الجلسات البدوية وبار الشاطئ مفتوحة على النسيم.',
    } as L,
    dining: {
      en: 'By day, the Beach Restaurant & Mocktail Bar serves dishes and cold drinks a few steps from the sand.',
      ar: 'في النهار، يقدم مطعم الشاطئ وبار الموكتيل الأطباق والمشروبات الباردة على بعد خطوات من الرمال.',
    } as L,
    pools: { en: 'Pools & gardens', ar: 'المسابح والحدائق' } as L,
  },

  sunset: {
    title: { en: 'As the light <em>turns</em>', ar: 'حين <em>يتبدّل</em> الضوء' } as L,
    text: {
      en: 'Late in the day the terraces soften, the lawns go quiet and the sea turns from blue to silver. It is the hour for a walk through the gardens, a last swim, or simply the balcony.',
      ar: 'في آخر النهار تهدأ المدرجات، وتسكن المروج، ويتحول البحر من الأزرق إلى الفضي. إنها ساعة التمشي بين الحدائق، أو السباحة الأخيرة، أو الجلوس على الشرفة فحسب.',
    } as L,
    gallery: { en: 'The day in pictures', ar: 'اليوم بالصور' } as L,
  },

  dark: {
    title: { en: 'When the lanterns <em>come on</em>', ar: 'حين <em>تُضاء</em> الفوانيس' } as L,
    text: {
      en: 'After dark the resort is lit softly: lanterns along the stone paths, the pools glowing between the apartments, the rock garden lit below the terraces and the palm avenue leading to the entrance.',
      ar: 'بعد حلول الظلام يُضاء المنتجع بهدوء: فوانيس على امتداد الممرات الحجرية، ومسابح تتوهج بين الشقق، وحديقة صخرية مضاءة أسفل المدرجات، وشارع النخيل المؤدي إلى المدخل.',
    } as L,
    invite: { en: 'Your day by the Red Sea <em>is waiting</em>', ar: 'يومك على شاطئ البحر الأحمر <em>بانتظارك</em>' } as L,
    inviteText: {
      en: 'Tell us your dates and who is travelling. The reservations team replies with availability and a quote — no booking engine, no automated prices.',
      ar: 'أخبرنا بمواعيدك ومن سيرافقك. يرد فريق الحجوزات بالتوفر وعرض السعر — دون محرك حجز ودون أسعار آلية.',
    } as L,
  },

  /**
   * Guest testimonials. Empty on purpose: no verified reviews were supplied, and invented quotes
   * would mislead guests. Add real ones here (with the guest's permission) and the
   * "Guests" block appears in the After dark chapter automatically.
   */
  testimonials: [] as { quote: L; name: string; origin?: L; source?: string }[],
  guests: { en: 'From our guests', ar: 'من ضيوفنا' } as L,
};
