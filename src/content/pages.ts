// Editorial copy for the main pages. Rewritten from the old site's own
// statements (About page, room descriptions) — no new facts are introduced.
import type { L, LList } from '../i18n';

export const home = {
  meta: {
    title: { en: "Shark's Bay Oasis — Red Sea Apartments in Shark’s Bay, Sharm El Sheikh", ar: 'شاركس باي أواسيس — شقق على البحر الأحمر في خليج القرش، شرم الشيخ' } as L,
    description: {
      en: 'Self-catering apartments above a private beach in Shark’s Bay, Sharm El Sheikh: terraced pools with sea views, a walk-in coral reef and diving on your doorstep.',
      ar: 'شقق للإقامة الذاتية فوق شاطئ خاص في خليج القرش بشرم الشيخ: مسابح متدرجة بإطلالات بحرية وشعاب مرجانية يمكن الوصول إليها من الشاطئ والغوص على عتبة بابك.',
    } as L,
  },
  hero: {
    eyebrow: { en: 'Shark’s Bay · Sharm El Sheikh', ar: 'خليج القرش · شرم الشيخ' } as L,
    lines: { en: ['Where the Red Sea', 'becomes your <em>everyday</em>'], ar: ['حيث يصبح البحر الأحمر', '<em>جزءًا من يومك</em>'] } as LList,
    text: {
      en: 'Apartments of your own, pools terraced down the hillside, gardens in bloom — and a walk-in coral bay just below.',
      ar: 'شقة خاصة بك، ومسابح متدرجة على سفح التل، وحدائق مزهرة — وخليج مرجاني تنزل إليه مباشرة على بعد خطوات.',
    } as L,
    scroll: { en: 'Scroll to explore', ar: 'مرر للاستكشاف' } as L,
  },
  intro: {
    eyebrow: { en: 'Welcome', ar: 'أهلًا بكم' } as L,
    title: { en: 'A residential resort, made for <em>slow days</em> by the sea', ar: 'منتجع سكني صُمم لأيام <em>هادئة</em> بجوار البحر' } as L,
    body: {
      en: [
        'Shark’s Bay Oasis climbs the hillside above Shark’s Bay, its whitewashed buildings and terraced pools looking out across the Red Sea. Space and greenery shaped every part of it — lawns between the apartments, palms along the paths, and pools on different levels so there is always a quiet corner.',
        'Here you live in an apartment rather than a room: a kitchenette, a living area, a balcony for long breakfasts. It suits families who want to be together without being on top of one another, and divers who want the reef a few steps from their door.',
      ],
      ar: [
        'يصعد شاركس باي أواسيس سفح التل فوق خليج القرش، بمبانيه البيضاء ومسابحه المتدرجة المطلة على البحر الأحمر. شكّلت المساحة والخضرة كل جزء فيه — مروج بين الشقق ونخيل على امتداد الممرات ومسابح على مستويات مختلفة، فهناك دائمًا ركن هادئ.',
        'تقيم هنا في شقة لا في غرفة: مطبخ صغير ومنطقة معيشة وشرفة لإفطار طويل. يناسب المنتجع العائلات التي ترغب في قضاء الوقت معًا براحة، والغواصين الذين يريدون الشعاب على بعد خطوات من بابهم.',
      ],
    } as LList,
    facts: [
      { value: '3', label: { en: 'apartment types', ar: 'أنواع من الشقق' } as L },
      { value: '6', label: { en: 'pools on terraced levels', ar: 'مسابح على مستويات متدرجة' } as L },
      { value: '2 pm', valueAr: '2 م', label: { en: 'check-in · 12 noon check-out', ar: 'تسجيل الوصول · المغادرة 12 ظهرًا' } as L },
    ],
  },
  gardens: {
    eyebrow: { en: 'Pools & gardens', ar: 'المسابح والحدائق' } as L,
    title: { en: 'Terraces of water, <em>green and light</em>', ar: 'مدرجات من الماء <em>والخضرة والضوء</em>' } as L,
    text: {
      en: 'The resort steps down the hillside towards the sea, and its pools follow — each on its own level, several looking straight out over the Red Sea. Between them: lawns, palms, bougainvillea and quiet paths.',
      ar: 'ينحدر المنتجع على سفح التل نحو البحر، وتتبعه المسابح — كل منها على مستواه الخاص، ويطل عدد منها مباشرة على البحر الأحمر. وبينها مروج ونخيل وزهور الجهنمية وممرات هادئة.',
    } as L,
    captions: [
      { en: 'Pools on different levels, several facing the sea', ar: 'مسابح على مستويات مختلفة، يطل عدد منها على البحر' },
      { en: 'Bougainvillea and palms between the apartments', ar: 'الجهنمية والنخيل بين الشقق' },
      { en: 'Lawns and gardens in front of the buildings', ar: 'مروج وحدائق أمام المباني' },
    ] as L[],
  },
  beach: {
    eyebrow: { en: 'The beach', ar: 'الشاطئ' } as L,
    title: { en: 'Step off the sand, <em>straight onto the reef</em>', ar: 'من الرمال <em>مباشرة إلى الشعاب</em>' } as L,
    text: {
      en: 'Shark’s Bay is one of the few places on this coast where you can walk straight into the sea, with abundant coral just beyond. The resort’s private beach keeps the character of old Sinai: soft sand, palm-thatched umbrellas and water clear enough to see the reef from the jetty.',
      ar: 'خليج القرش من الأماكن القليلة على هذا الساحل التي يمكنك فيها النزول إلى البحر مباشرة، مع شعاب مرجانية وفيرة على مقربة. ويحتفظ الشاطئ الخاص بالمنتجع بطابع سيناء القديمة: رمال ناعمة ومظلات من سعف النخيل ومياه صافية تُرى فيها الشعاب من على الرصيف.',
    } as L,
    points: [
      { en: 'Private beach', ar: 'شاطئ خاص' },
      { en: 'Walk-in sea', ar: 'نزول مباشر إلى البحر' },
      { en: 'Snorkelling from the shore', ar: 'غطس سطحي من الشاطئ' },
    ] as L[],
  },
  dining: {
    eyebrow: { en: 'Dining', ar: 'المطاعم' } as L,
    title: { en: 'Lantern light at <em>Basata Café</em>', ar: 'ضوء الفوانيس في <em>بساطة كافيه</em>' } as L,
    text: {
      en: 'Low cushions, woven rugs and lanterns after dark bring the spirit of old Sinai to the edge of the bay. By day, the beach restaurant and mocktail bar serve dishes and cold drinks a few steps from the sand — and every apartment has its own kitchenette.',
      ar: 'وسائد منخفضة وسجاد منسوج وفوانيس بعد حلول الظلام تحمل روح سيناء القديمة إلى حافة الخليج. وفي النهار، يقدم مطعم الشاطئ وبار الموكتيل الأطباق والمشروبات الباردة على بعد خطوات من الرمال — ولكل شقة مطبخها الصغير.',
    } as L,
    venues: [
      { en: 'Basata Café', ar: 'بساطة كافيه' },
      { en: 'Beach Restaurant & Mocktail Bar', ar: 'مطعم الشاطئ وبار الموكتيل' },
      { en: 'Your own kitchenette', ar: 'مطبخك الخاص' },
    ] as L[],
  },
  apartments: {
    eyebrow: { en: 'Stay', ar: 'الإقامة' } as L,
    title: { en: 'Apartments with room to <em>breathe</em>', ar: 'شقق تمنحك <em>مساحة</em> للراحة' } as L,
    text: {
      en: 'Every apartment is air-conditioned and self-catering, with a kitchenette, living area and a balcony or terrace over the pools.',
      ar: 'جميع الشقق مكيفة ومجهزة للإقامة الذاتية، مع مطبخ صغير ومنطقة معيشة وشرفة أو تراس يطل على المسابح.',
    } as L,
  },
  experiences: {
    eyebrow: { en: 'Experiences', ar: 'التجارب' } as L,
    title: { en: 'Below the surface, <em>and beyond the coast</em>', ar: 'تحت سطح الماء <em>وما وراء الساحل</em>' } as L,
    text: {
      en: 'Dive centres in the bay, water sports on sheltered water and the Sinai desert behind the coast.',
      ar: 'مراكز غوص في الخليج ورياضات مائية في مياه هادئة وصحراء سيناء خلف الساحل.',
    } as L,
  },
  why: {
    eyebrow: { en: 'Why Shark’s Bay Oasis', ar: 'لماذا شاركس باي أواسيس' } as L,
    title: { en: 'Small details that make a <em>big difference</em>', ar: 'تفاصيل صغيرة تصنع <em>فرقًا كبيرًا</em>' } as L,
    items: [
      { icon: 'wave', title: { en: 'A walk-in sea', ar: 'نزول مباشر إلى البحر' }, text: { en: 'Shark’s Bay is one of the few places in the area where you can walk straight into the sea — with abundant coral just beyond.', ar: 'خليج القرش من الأماكن القليلة في المنطقة التي يمكنك فيها النزول إلى البحر مباشرة — مع شعاب مرجانية وفيرة على مقربة.' } },
      { icon: 'area', title: { en: 'Space of your own', ar: 'مساحتك الخاصة' }, text: { en: 'Apartments with living areas, kitchenettes and balconies — one or two bedrooms for couples, families and friends travelling together.', ar: 'شقق بمناطق معيشة ومطابخ صغيرة وشرفات — بغرفة أو غرفتي نوم للأزواج والعائلات والأصدقاء.' } },
      { icon: 'view', title: { en: 'Pools with a view', ar: 'مسابح بإطلالة' }, text: { en: 'Pools on different levels of the resort, several looking directly out over the Red Sea.', ar: 'مسابح على مستويات مختلفة من المنتجع، يطل عدد منها مباشرة على البحر الأحمر.' } },
      { icon: 'pin', title: { en: 'Close to the airport', ar: 'قريب من المطار' }, text: { en: 'Around 5 km from Sharm El Sheikh International Airport, on Airport Road at Shark’s Bay. Free private parking on site.', ar: 'على بعد نحو 5 كم من مطار شرم الشيخ الدولي، على طريق المطار في خليج القرش. موقف سيارات خاص مجاني.' } },
    ] as { icon: 'wave' | 'area' | 'view' | 'pin'; title: L; text: L }[],
  },
  gallery: {
    eyebrow: { en: 'Gallery', ar: 'معرض الصور' } as L,
    title: { en: 'See it for <em>yourself</em>', ar: 'شاهد <em>بنفسك</em>' } as L,
  },
  location: {
    eyebrow: { en: 'Location', ar: 'الموقع' } as L,
    title: { en: 'On the bay, minutes from the <em>airport</em>', ar: 'على الخليج، على بعد دقائق من <em>المطار</em>' } as L,
    text: {
      en: 'Shark’s Bay Oasis sits on Airport Road at Shark’s Bay, north of central Sharm El Sheikh and around 5 km from Sharm El Sheikh International Airport.',
      ar: 'يقع شاركس باي أواسيس على طريق المطار في خليج القرش، شمال وسط شرم الشيخ وعلى بعد نحو 5 كم من مطار شرم الشيخ الدولي.',
    } as L,
  },
  cta: {
    eyebrow: { en: 'Plan your stay', ar: 'خطط لإقامتك' } as L,
    title: { en: 'Your apartment by the Red Sea is <em>waiting</em>', ar: 'شقتك على البحر الأحمر <em>بانتظارك</em>' } as L,
    text: {
      en: 'Tell us your dates and who is travelling. Our reservations team will check availability and reply with a personal quote.',
      ar: 'أخبرنا بتواريخك ومن سيرافقك. سيتحقق فريق الحجوزات من التوفر ويرسل إليك عرض سعر خاصًا.',
    } as L,
  },
};

export const about = {
  meta: {
    title: { en: 'About the Resort', ar: 'عن المنتجع' } as L,
    description: {
      en: 'Discover Shark’s Bay Oasis: a residential resort of whitewashed apartments, terraced pools and gardens above a private walk-in beach in Shark’s Bay, Sharm El Sheikh.',
      ar: 'اكتشف شاركس باي أواسيس: منتجع سكني من الشقق البيضاء والمسابح المتدرجة والحدائق فوق شاطئ خاص في خليج القرش، شرم الشيخ.',
    } as L,
  },
  title: { en: 'Nature first, <em>comfort</em> always', ar: 'الطبيعة أولًا، و<em>الراحة</em> دائمًا' } as L,
  lead: {
    en: 'A self-contained haven of beauty and tranquillity on the shore of the Red Sea — with the taste of old Sinai.',
    ar: 'ملاذ متكامل من الجمال والهدوء على شاطئ البحر الأحمر — بنكهة سيناء القديمة.',
  } as L,
  chapters: [
    {
      eyebrow: { en: 'The resort', ar: 'المنتجع' },
      title: { en: 'Your senses come to life', ar: 'حواسك تنبض بالحياة' },
      body: {
        en: ['As you step through the gates you are met by style and serenity: white walls, wooden balconies, palms and bougainvillea, and the sea at the end of every path.', 'Luxury in space and greenery was the basis of the resort’s planning — giving every residence the elegance, comfort and calm it deserves.'],
        ar: ['ما إن تعبر البوابة حتى تستقبلك الأناقة والسكينة: جدران بيضاء وشرفات خشبية ونخيل وزهور الجهنمية، والبحر في نهاية كل ممر.', 'كانت رحابة المساحة والخضرة أساس تخطيط المنتجع — لتمنح كل مسكن ما يستحقه من أناقة وراحة وهدوء.'],
      },
      photo: 'resort/bougainvillea',
    },
    {
      eyebrow: { en: 'Family', ar: 'العائلة' },
      title: { en: 'Time to be together', ar: 'وقت للاجتماع' },
      body: {
        en: ['There are times when a family simply needs to get together. Apartments with shared living space, a children’s playground, and pools and a beach for every age make Shark’s Bay Oasis a place where everyone brings home their own memories.'],
        ar: ['هناك أوقات تحتاج فيها العائلة ببساطة إلى الاجتماع. شقق بمساحات معيشة مشتركة وملعب للأطفال ومسابح وشاطئ يناسب كل الأعمار تجعل من شاركس باي أواسيس مكانًا يعود منه كل فرد بذكرياته الخاصة.'],
      },
      photo: 'resort/pool-bridge',
    },
    {
      eyebrow: { en: 'Night', ar: 'الليل' },
      title: { en: 'Evenings of stillness', ar: 'أمسيات من السكون' },
      body: {
        en: ['When the heat of the day fades, the resort grows quiet. Sit by the pools and gardens, listen to the sea, and let the day go.'],
        ar: ['حين تخفت حرارة النهار، يهدأ المنتجع. اجلس بجوار المسابح والحدائق واستمع إلى البحر ودع اليوم يمضي.'],
      },
      // A real night photograph; the About hero already shows the pools at dusk.
      photo: 'dining/basata-night',
    },
  ] as { eyebrow: L; title: L; body: LList; photo: string }[],
  // Undated archive prints from the owner: describe only what the photos show.
  archive: {
    eyebrow: { en: 'From the archive', ar: 'من الأرشيف' } as L,
    title: { en: 'Where it all <em>began</em>', ar: 'حيث بدأت <em>الحكاية</em>' } as L,
    text: {
      en: 'Long before the gardens and pools, Shark’s Bay was reed huts, palm-thatch shade and a Bedouin tent on the sand, with the bay’s name laid out on the hillside. These photographs from the early days show the bay as its first guests knew it.',
      ar: 'قبل الحدائق والمسابح بزمن طويل، كان خليج القرش أكواخًا من البوص وظلالًا من سعف النخيل وخيمة بدوية على الرمال، واسم الخليج مرسوم على التل. تُظهر هذه الصور من الأيام الأولى الخليج كما عرفه ضيوفه الأوائل.',
    } as L,
    photos: ['archive/bay-sign', 'archive/beach-camp', 'archive/evening-gathering', 'archive/beach-umbrellas-sign', 'archive/thatched-restaurant', 'archive/bedouin-dress', 'archive/beach-from-sea', 'archive/coral-rocks'],
  },
};

// Homepage heritage story built on the owner's undated archive prints (src/assets/photos/archive,
// untouched files). Describe only what the photographs show: no dates, names, founders or "firsts"
// until the owner confirms them (docs/heritage-story.md). `period` stays "Undated" until a date is
// verified; it is a visible line so editors can change it in the CMS.
export const heritage = {
  eyebrow: { en: 'The story of Shark’s Bay', ar: 'حكاية خليج القرش' } as L,
  title: { en: 'Every place has a story. <em>Ours began by the Red Sea.</em>', ar: 'لكل مكان حكاية، <em>وحكايتنا بدأت على شاطئ البحر الأحمر.</em>' } as L,
  lead: {
    en: 'Before the resort became what it is today, there was a simpler story shaped by the sea, the mountains and the spirit of Sinai.',
    ar: 'قبل أن يصبح المنتجع ما هو عليه اليوم، كانت هناك حكاية أبسط شكّلها البحر والجبال وروح سيناء.',
  } as L,
  note: {
    en: 'Photographs from the Shark’s Bay archive. Their dates are not recorded, so each one is described by what it shows.',
    ar: 'صور من أرشيف خليج القرش. تواريخها غير مسجلة، لذلك نصف كل صورة بما تُظهره.',
  } as L,
  period: { en: 'Undated archive photograph', ar: 'صورة أرشيفية غير مؤرخة' } as L,
  chapters: [
    {
      title: { en: 'The bay and the hills', ar: 'الخليج والتلال' },
      text: {
        en: 'A curve of sand below bare desert hills, the Sinai mountains on the horizon, and the bay’s name laid out in large letters on the slope above the beach.',
        ar: 'منحنى من الرمال أسفل تلال صحراوية جرداء، وجبال سيناء في الأفق، واسم الخليج مكتوب بحروف كبيرة على المنحدر فوق الشاطئ.',
      },
      photo: 'archive/bay-sign',
      extra: 'archive/beach-from-sea',
    },
    {
      title: { en: 'Shade on the sand', ar: 'ظلال على الرمال' },
      text: {
        en: 'Palm-thatch umbrellas set out along the shore, reed-walled huts behind them, and a long Bedouin tent pitched on the open sand.',
        ar: 'مظلات من سعف النخيل مصفوفة على الشاطئ، وخلفها أكواخ بجدران من البوص، وخيمة بدوية طويلة منصوبة على الرمال المفتوحة.',
      },
      photo: 'archive/beach-umbrellas-sign',
      extra: 'archive/beach-camp',
    },
    {
      title: { en: 'Around the table', ar: 'حول المائدة' },
      text: {
        en: 'Guests at wooden tables under a reed-and-palm roof hung with woven lampshades, and evenings spent sitting together, wrapped in traditional cloaks.',
        ar: 'ضيوف إلى طاولات خشبية تحت سقف من البوص والسعف تتدلى منه أغطية مصابيح منسوجة، وأمسيات يجلس فيها الناس معًا ملتفين بالعباءات التقليدية.',
      },
      photo: 'archive/thatched-restaurant',
      extra: 'archive/evening-gathering',
    },
    {
      title: { en: 'The spirit of Sinai', ar: 'روح سيناء' },
      text: {
        en: 'Embroidered Bedouin dress worn against the night air, and the limestone rocks and clear water of the coast just beyond.',
        ar: 'زي بدوي مطرز يلتف به أصحابه في هواء الليل، وصخور الحجر الجيري والمياه الصافية على الساحل غير بعيد.',
      },
      photo: 'archive/bedouin-dress',
      extra: 'archive/coral-rocks',
    },
  ] as { title: L; text: L; photo: string; extra: string }[],
  // Pairs are matched by subject only; the copy says so, and never claims the same viewpoint.
  compare: {
    eyebrow: { en: 'Then and today', ar: 'بين الأمس واليوم' } as L,
    title: { en: 'The same sea, <em>a new chapter</em>', ar: 'البحر نفسه، <em>وفصل جديد</em>' } as L,
    text: {
      en: 'Drag to move between an archive photograph and the resort today. Each pair is matched by subject, not by exact viewpoint.',
      ar: 'اسحب للتنقل بين صورة من الأرشيف والمنتجع اليوم. كل زوج من الصور متشابه في الموضوع، لا في زاوية التصوير نفسها.',
    } as L,
    then: { en: 'Then', ar: 'الأمس' } as L,
    now: { en: 'Today', ar: 'اليوم' } as L,
    control: { en: 'Compare then and today', ar: 'قارن بين الأمس واليوم' } as L,
    pairs: [
      { label: { en: 'The bay from the water', ar: 'الخليج من البحر' }, then: 'archive/beach-from-sea', now: 'beach/bay-panorama' },
      { label: { en: 'Under the thatch', ar: 'تحت سقف القش' }, then: 'archive/thatched-restaurant', now: 'beach/gazebo' },
    ] as { label: L; then: string; now: string }[],
  },
  more: { en: 'More from the archive', ar: 'المزيد من الأرشيف' } as L,
};

export const dining = {
  meta: {
    title: { en: 'Dining & Cafés', ar: 'المطاعم والمقاهي' } as L,
    description: {
      en: 'Eat by the sea at Shark’s Bay Oasis: Basata Café, the beach restaurant and mocktail bar, plus kitchenettes and grocery delivery for self-catering stays.',
      ar: 'تناول طعامك بجوار البحر في شاركس باي أواسيس: بساطة كافيه ومطعم الشاطئ وبار الموكتيل، بالإضافة إلى المطابخ الصغيرة وتوصيل البقالة.',
    } as L,
  },
  title: { en: 'Eat, drink, <em>linger</em>', ar: 'كُل واشرب <em>واستمتع بوقتك</em>' } as L,
  lead: {
    en: 'From a lantern-lit Bedouin-style café to your own kitchenette, eating at Shark’s Bay Oasis follows the rhythm of your day.',
    ar: 'من مقهى بطابع بدوي تضيئه الفوانيس إلى مطبخك الخاص، تتبع تجربة الطعام في شاركس باي أواسيس إيقاع يومك.',
  } as L,
  venues: [
    {
      id: 'basata-cafe',
      name: { en: 'Basata Café', ar: 'بساطة كافيه' },
      kicker: { en: 'Café · Shark’s Bay', ar: 'مقهى · خليج القرش' },
      body: {
        en: ['Low cushions, woven rugs, palm-frond shade and lanterns after dark — Basata Café brings the spirit of old Sinai to the edge of the bay. Come for a cool drink in the afternoon or stay late under the lights.'],
        ar: ['وسائد منخفضة وسجاد منسوج وظلال سعف النخيل وفوانيس بعد حلول الظلام — يحمل بساطة كافيه روح سيناء القديمة إلى حافة الخليج. تعال لمشروب بارد بعد الظهر أو ابقَ حتى وقت متأخر تحت الأضواء.'],
      },
      photo: 'day/basata-bar',
      video: 'tLhecBT8NnE',
      legacy: ['/service/basata-cafe-sharm-el-sheikh'],
    },
    {
      id: 'beach-restaurant',
      name: { en: 'Beach Restaurant & Mocktail Bar', ar: 'مطعم الشاطئ وبار الموكتيل' },
      kicker: { en: 'By the sea', ar: 'بجوار البحر' },
      body: {
        en: ['A variety of dishes and refreshments served a few steps from the sand — easy lunches between swims and cold mocktails as the light softens over the bay.'],
        ar: ['تشكيلة من الأطباق والمرطبات على بعد خطوات من الرمال — وجبات غداء خفيفة بين جولات السباحة وموكتيلات باردة مع ميل الضوء فوق الخليج.'],
      },
      photo: 'beach/sign-beach',
      legacy: [],
    },
    {
      id: 'self-catering',
      name: { en: 'Your Own Kitchen', ar: 'مطبخك الخاص' },
      kicker: { en: 'Self-catering', ar: 'إقامة ذاتية' },
      body: {
        en: ['Every apartment has a kitchenette with kitchenware and a minibar. Shops and grocery delivery are available on request, so breakfast on the balcony can be exactly how you like it.'],
        ar: ['تحتوي كل شقة على مطبخ صغير مجهز بأدوات المطبخ وميني بار. تتوفر المتاجر وخدمة توصيل البقالة عند الطلب، ليكون إفطارك على الشرفة تمامًا كما تحب.'],
      },
      photo: 'interiors/living-kitchenette',
      legacy: [],
    },
  ] as { id: string; name: L; kicker: L; body: LList; photo: string; video?: string; legacy: string[] }[],
  note: {
    en: 'Opening hours and menus vary by season — ask the reservations team for current details.',
    ar: 'تختلف مواعيد العمل وقوائم الطعام حسب الموسم — اسأل فريق الحجوزات عن التفاصيل الحالية.',
  } as L,
};
