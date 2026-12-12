// "Our History" page (/our-history). Accuracy rules (docs/our-history.md):
// - Facts only from the official website (address, walk-in sea and corals, four pools on
//   different levels, diving centres), from a public source listed in docs/our-history.md
//   (Sharm El Sheikh and bay history), or from what a photograph visibly shows.
// - Resort facts confirmed by management (2026-11-08): opened in 2005; the archive prints are
//   the resort's own. No other unconfirmed dates (construction, renovation, ownership), and
//   no claim about when a print was taken. Archive prints stay "Undated".
// - Every line is a plain text element, so the admin's visual editor can change it per language.
//   Chapters are top-level sections (publish/hide, reorder). Milestones, archive prints,
//   then/today pairs and "today" cards are list items (add by duplicating, hide, reorder).
import type { L, LList } from '../i18n';

export const history = {
  meta: {
    title: { en: 'Our History', ar: 'تاريخنا' } as L,
    description: {
      en: 'The story of Shark’s Bay Oasis in Sharm El Sheikh: the bay, its archive photographs, and the resort as it is today.',
      ar: 'حكاية شاركس باي أواسي في شرم الشيخ: الخليج، وصور الأرشيف، والمنتجع كما هو اليوم.',
    } as L,
  },
  chapter: { en: 'Chapter', ar: 'الفصل' } as L,
  chapters: { en: 'Chapters', ar: 'الفصول' } as L,
  undated: { en: 'Undated archive print', ar: 'صورة أرشيفية غير مؤرخة' } as L,
  then: { en: 'Then', ar: 'الأمس' } as L,
  now: { en: 'Today', ar: 'اليوم' } as L,
  compareControl: { en: 'Move between then and today', ar: 'تنقّل بين الأمس واليوم' } as L,
  viewArchive: { en: 'View the archive print', ar: 'عرض الصورة الأرشيفية' } as L,

  beginning: {
    label: { en: 'The beginning', ar: 'البداية' } as L,
    title: { en: 'A story that begins <em>on the sand</em>', ar: 'حكاية تبدأ <em>على الرمال</em>' } as L,
    lead: {
      en: 'Before the hotels, the roads and the airport lights, this was a quiet cove on the edge of the Sinai: a strip of sand, a reef you could walk out to, and a bare hillside with only the bay’s name laid out on the slope. This is the story of that bay, and of the resort that grew up on the hill above it, told through the resort’s own photographs.',
      ar: 'قبل الفنادق والطرق وأضواء المطار، كان هنا خليج هادئ على طرف سيناء: شريط من الرمال، وشعاب يمكنك أن تمشي إليها، وتل أجرد لا يظهر عليه سوى اسم الخليج مرسومًا على المنحدر. هذه حكاية ذلك الخليج، وحكاية المنتجع الذي نشأ على التل فوقه، نرويها من خلال صور المنتجع نفسه.',
    } as L,
    cue: { en: 'Begin the story', ar: 'ابدأ الحكاية' } as L,
    photo: 'archive/bay-sign',
  },

  place: {
    label: { en: 'The place', ar: 'المكان' } as L,
    title: { en: 'Between the mountains <em>and the reef</em>', ar: 'بين الجبال <em>والشعاب المرجانية</em>' } as L,
    body: {
      en: [
        'Shark’s Bay lies on the Red Sea coast of South Sinai, a few minutes from Sharm El Sheikh’s airport, which is why our address is still Airport Road. Behind it rise the Sinai mountains; in front, the sea is shallow enough to walk straight in.',
        'For most of its history Sharm El Sheikh was a fishing town. When Sinai returned to Egypt in 1982, there were three resorts on this whole coast; by 2000 there were ninety-one. Through all of it, Shark’s Bay stayed one of the quietest corners: one of the few places in the area with a walk-in sea and abundant coral, where the sun comes up beside Tiran Island.',
      ],
      ar: [
        'يقع خليج القرش على ساحل البحر الأحمر في جنوب سيناء، على بُعد دقائق من مطار شرم الشيخ، ولهذا ما زال عنواننا طريق المطار. خلفه ترتفع جبال سيناء، وأمامه بحر ضحل يمكنك أن تمشي إليه مباشرة.',
        'كانت شرم الشيخ معظم تاريخها بلدة صيد. وحين عادت سيناء إلى مصر عام 1982، لم يكن على هذا الساحل كله سوى ثلاثة منتجعات، وبحلول عام 2000 صارت واحدًا وتسعين. وطوال ذلك بقي خليج القرش من أهدأ أركانه: من الأماكن القليلة في المنطقة التي تجمع بين النزول المباشر إلى البحر ووفرة الشعاب المرجانية، حيث تشرق الشمس بجوار جزيرة تيران.',
      ],
    } as LList,
    facts: [
      { k: { en: 'Coast', ar: 'الساحل' }, v: { en: 'Red Sea, South Sinai', ar: 'البحر الأحمر، جنوب سيناء' } },
      { k: { en: 'Address', ar: 'العنوان' }, v: { en: 'Airport Road, Shark’s Bay, Sharm El Sheikh', ar: 'طريق المطار، خليج القرش، شرم الشيخ' } },
      { k: { en: 'Coordinates', ar: 'الإحداثيات' }, v: { en: '27.954° N, 34.385° E', ar: '27.954° شمالًا، 34.385° شرقًا' } },
      { k: { en: 'The sea', ar: 'البحر' }, v: { en: 'Walk-in entry, coral from the shore', ar: 'نزول مباشر، وشعاب مرجانية من الشاطئ' } },
    ] as { k: L; v: L }[],
    photos: { wide: 'beach/bay-aerial', then: 'archive/coral-rocks', sea: 'resort/sunset-tiran' },
  },

  early: {
    label: { en: 'The early days', ar: 'الأيام الأولى' } as L,
    title: { en: 'From the <em>archive</em>', ar: 'من <em>الأرشيف</em>' } as L,
    text: {
      en: 'The bay’s diving story starts in 1982, when a Bedouin fisherman named Umbarak, still known to everyone as Umbi, gave up fishing for diving and built a few huts on this beach for Sharm’s first divers. His diving village is still our neighbour on the bay. These prints from Shark’s Bay Oasis’s own archive show those simple years of reed huts, palm shade and Bedouin tents. Their dates were never written down, so we describe each one only by what it shows.',
      ar: 'تبدأ حكاية الغوص في الخليج عام 1982، حين ترك صياد بدوي اسمه مبارك، ويعرفه الجميع حتى اليوم باسم «أمبي»، الصيدَ إلى الغوص، وبنى بضعة أكواخ على هذا الشاطئ لأوائل الغواصين في شرم. وما زالت قريته للغوص جارتنا على الخليج. وتُظهر هذه الصور من أرشيف شاركس باي أواسي نفسه تلك السنوات البسيطة: أكواخ البوص، وظلال السعف، والخيام البدوية. لم تُدوَّن تواريخها، لذلك نصف كل صورة بما تُظهره فقط.',
    } as L,
    ask: { en: 'Do you remember the bay in its early years? Share your photographs and stories with us', ar: 'هل تتذكر الخليج في سنواته الأولى؟ شاركنا صورك وحكاياتك' } as L,
    prints: [
      { photo: 'archive/beach-from-sea', text: { en: 'The beach from the water: reed huts on the sand, white arches and steps on the hillside.', ar: 'الشاطئ من البحر: أكواخ من البوص على الرمال، وأقواس بيضاء ودرجات على سفح التل.' } },
      { photo: 'archive/beach-camp', text: { en: 'A long Bedouin tent and reed shelters pitched on open sand beside the bay.', ar: 'خيمة بدوية طويلة وعرائش من البوص منصوبة على الرمال المفتوحة بجوار الخليج.' } },
      { photo: 'archive/thatched-restaurant', text: { en: 'Guests at wooden tables under a roof of reed and palm, hung with woven lampshades.', ar: 'ضيوف إلى طاولات خشبية تحت سقف من البوص والسعف تتدلى منه أغطية مصابيح منسوجة.' } },
      { photo: 'archive/evening-gathering', text: { en: 'An evening gathering in traditional Bedouin dress.', ar: 'سهرة بالزي البدوي التقليدي.' } },
      { photo: 'archive/bedouin-dress', text: { en: 'Embroidered Bedouin dress, worn against the night air.', ar: 'زي بدوي مطرز في هواء الليل.' } },
    ] as { photo: string; text: L }[],
  },

  evolution: {
    label: { en: 'The evolution', ar: 'التحوّل' } as L,
    title: { en: 'The same bay, <em>a changing shore</em>', ar: 'الخليج نفسه، <em>وشاطئ يتغيّر</em>' } as L,
    text: {
      en: 'Drag across each pair to move between an archive print and the bay today. The pairs are matched by place and subject, not by the exact viewpoint.',
      ar: 'اسحب عبر كل زوج من الصور للتنقل بين صورة أرشيفية والخليج اليوم. الأزواج متشابهة في المكان والموضوع، لا في زاوية التصوير نفسها.',
    } as L,
    pairs: [
      {
        title: { en: 'The name on the hillside', ar: 'الاسم على التل' },
        then: 'archive/bay-sign', now: 'beach/sign-beach',
        text: { en: 'Then, the bay’s name laid out on a bare slope above the huts. Today, the Shark’s Bay Oasis sign stands over the beach, with the terraced café on the hillside below it.', ar: 'بالأمس، اسم الخليج مرسوم على منحدر أجرد فوق الأكواخ. واليوم، تعلو لافتة شاركس باي أواسي الشاطئ، والمقهى المدرّج على سفح التل أسفلها.' },
      },
      {
        title: { en: 'The bay from the water', ar: 'الخليج من البحر' },
        then: 'archive/beach-from-sea', now: 'beach/bay-panorama',
        text: { en: 'The beach seen from the sea, then and today.', ar: 'الشاطئ كما يُرى من البحر، بالأمس واليوم.' },
      },
      {
        title: { en: 'Under the thatch', ar: 'تحت سقف القش' },
        then: 'archive/thatched-restaurant', now: 'beach/gazebo',
        text: { en: 'Shade of reed and palm by the sea, then and today.', ar: 'ظل من البوص والسعف بجوار البحر، بالأمس واليوم.' },
      },
    ] as { title: L; then: string; now: string; text: L }[],
    timelineTitle: { en: 'Milestones', ar: 'محطات' } as L,
    // Dates here are public facts about Sharm El Sheikh and the bay, each with a source in
    // docs/our-history.md. The resort's own dates are added in the admin (duplicate an item)
    // once management confirms them.
    milestones: [
      { when: { en: 'Before 1982', ar: 'قبل 1982' }, title: { en: 'A fishing coast', ar: 'ساحل للصيادين' }, text: { en: 'Sharm El Sheikh was a fishing town and a military post. Shark’s Bay was a cove of sand and coral, known to the fishermen who worked this coast.', ar: 'كانت شرم الشيخ بلدة صيد وموقعًا عسكريًا، وكان خليج القرش خليجًا صغيرًا من الرمال والشعاب، يعرفه الصيادون الذين عملوا على هذا الساحل.' }, href: '#the-place' },
      { when: { en: '1982', ar: '1982' }, title: { en: 'Sinai returns to Egypt', ar: 'عودة سيناء إلى مصر' }, text: { en: 'Under the Egypt–Israel peace treaty, Sinai returned to Egypt and Sharm El Sheikh was named the City of Peace. There were three resorts on the whole coast.', ar: 'بموجب معاهدة السلام المصرية الإسرائيلية عادت سيناء إلى مصر، وسُمّيت شرم الشيخ مدينة السلام. ولم يكن على الساحل كله سوى ثلاثة منتجعات.' }, href: '#the-place' },
      { when: { en: '1982 – 1983', ar: '1982 – 1983' }, title: { en: 'The first divers’ huts', ar: 'أكواخ الغواصين الأولى' }, text: { en: 'In the bay itself, the Bedouin fisherman Umbarak turned his two fishing boats into dive boats and built a few huts on the beach for the first divers to find the reef.', ar: 'في الخليج نفسه، حوّل الصياد البدوي مبارك قاربَي صيده إلى قاربَي غوص، وبنى بضعة أكواخ على الشاطئ لأوائل الغواصين الذين اكتشفوا الشعاب.' }, href: '#early-days' },
      { when: { en: 'Undated · the archive years', ar: 'غير مؤرخ · سنوات الأرشيف' }, title: { en: 'Reed huts and a name on the hill', ar: 'أكواخ من البوص واسم على التل' }, text: { en: 'Reed-walled huts, palm-thatch shade and a Bedouin tent on open sand, as the archive prints show.', ar: 'أكواخ بجدران من البوص، وظلال من سعف النخيل، وخيمة بدوية على الرمال المفتوحة، كما تُظهر صور الأرشيف.' }, href: '#early-days' },
      { when: { en: '1982 – 2000', ar: '1982 – 2000' }, title: { en: 'From three resorts to ninety-one', ar: 'من ثلاثة منتجعات إلى واحد وتسعين' }, text: { en: 'Sharm El Sheikh grew into one of the great diving destinations of the Red Sea. Shark’s Bay kept its quieter pace.', ar: 'نمت شرم الشيخ لتصبح من أهم وجهات الغوص في البحر الأحمر، وحافظ خليج القرش على إيقاعه الهادئ.' }, href: '#evolution' },
      { when: { en: '2005', ar: '2005' }, title: { en: 'Shark’s Bay Oasis opens', ar: 'افتتاح شاركس باي أواسي' }, text: { en: 'On the hillside above the bay, Shark’s Bay Oasis opens its doors to its first guests.', ar: 'على التل فوق الخليج، يفتح شاركس باي أواسي أبوابه لضيوفه الأوائل.' }, href: '#today' },
      { when: { en: 'Today', ar: 'اليوم' }, title: { en: 'Shark’s Bay Oasis', ar: 'شاركس باي أواسي' }, text: { en: 'On the hill above the bay: a residential resort of whitewashed apartments, with four pools on different levels, some facing the sea, gardens and a private walk-in beach.', ar: 'على التل فوق الخليج: منتجع سكني من الشقق البيضاء، بأربعة مسابح على مستويات مختلفة يطل بعضها على البحر، وحدائق، وشاطئ خاص بنزول مباشر إلى البحر.' }, href: '#today' },
    ] as { when: L; title: L; text: L; href: string }[],
  },

  today: {
    label: { en: 'Shark’s Bay Oasis today', ar: 'شاركس باي أواسي اليوم' } as L,
    title: { en: 'The resort <em>today</em>', ar: 'المنتجع <em>اليوم</em>' } as L,
    text: {
      en: 'The bare hillside of the old photographs is now covered in whitewashed apartments, gardens and four pools on different levels. Below them, the bay is much as the first divers found it: a walk-in sea, coral a few steps from the sand, beach restaurants, and diving straight from the shore.',
      ar: 'التل الأجرد في الصور القديمة تكسوه اليوم شقق بيضاء وحدائق وأربعة مسابح على مستويات مختلفة. وتحتها يبقى الخليج كما وجده أوائل الغواصين تقريبًا: بحر تنزل إليه مباشرة، وشعاب على بُعد خطوات من الرمال، ومطاعم على الشاطئ، وغوص من الشاطئ مباشرة.',
    } as L,
    cards: [
      { photo: 'day/pools-aerial', title: { en: 'Pools & gardens', ar: 'المسابح والحدائق' }, path: '/experiences/pools' },
      { photo: 'resort/balcony-view', title: { en: 'The apartments', ar: 'الشقق' }, path: '/accommodation' },
      { photo: 'beach/jetty', title: { en: 'The beach', ar: 'الشاطئ' }, path: '/experiences/beach' },
      { photo: 'redsea/butterflyfish', title: { en: 'Diving & snorkelling', ar: 'الغوص والغطس' }, path: '/experiences/diving' },
      { photo: 'resort/garden-steps', title: { en: 'The gardens', ar: 'الحدائق' }, path: '/about' },
      { photo: 'day/basata-bar', title: { en: 'Dining', ar: 'المطاعم' }, path: '/dining' },
    ] as { photo: string; title: L; path: string }[],
  },

  continues: {
    label: { en: 'The story continues', ar: 'الحكاية مستمرة' } as L,
    title: { en: 'The next chapter <em>is yours</em>', ar: 'الفصل القادم <em>لك</em>' } as L,
    text: {
      en: 'The same sea, the same mountains, the same sunrise beside Tiran. Come and add your own page to the story.',
      ar: 'البحر نفسه، والجبال نفسها، والشروق نفسه بجوار تيران. تعال وأضف صفحتك إلى الحكاية.',
    } as L,
    explore: { en: 'Explore the resort', ar: 'اكتشف المنتجع' } as L,
    stay: { en: 'Discover your stay', ar: 'اكتشف إقامتك' } as L,
    photo: 'resort/sunset-tiran',
  },
};
