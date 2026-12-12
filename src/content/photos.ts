// Photo metadata: alt text, focal point, gallery category and the original
// file on the old website. `scripts/import-photos.mjs` copies each `source`
// into src/assets/photos/<key>.jpg. All photos are the property's own, except the licensed
// "redsea/" photos at the end, which carry a credit.
// Sources starting with "owner: Drive sharksbay/…" are camera originals from the owner's
// Google Drive folder, cropped by scripts/import-drive-photos.mjs (see docs/image-replacement-map.md).
import type { L } from '../i18n';

export type GalleryCategory = 'resort' | 'apartments' | 'pools' | 'beach' | 'diving' | 'dining' | 'activities' | 'heritage';

export interface PhotoMeta {
  alt: L;
  source: string;
  category: GalleryCategory;
  focus?: string;
  /** Excluded from the gallery grid (e.g. near-duplicates kept for layout use). */
  hidden?: boolean;
  /** Licensed photo that is not the property's own: shown with this credit next to the image. */
  credit?: { text: string; source: string; license: string; licenseUrl: string };
}

const p = (source: string, category: GalleryCategory, en: string, ar: string, focus?: string, hidden?: boolean): PhotoMeta =>
  ({ source, category, alt: { en, ar }, focus, hidden });

export const photoMeta: Record<string, PhotoMeta> = {
  // Resort & pools
  'resort/pool-bridge-sea': p('owner: Drive sharksbay/476A3374.JPG', 'pools', 'Terraced pool with a wooden footbridge, whitewashed apartments and the Red Sea beyond', 'مسبح متدرج يعبره جسر خشبي، وشقق بيضاء والبحر الأحمر في الأفق', '50% 50%'),
  'resort/pool-panorama': p('owner: Drive sharksbay/476A3422.JPG', 'pools', 'Pool and terraces above the bay, with boats on the Red Sea', 'مسبح ومدرجات فوق الخليج مع قوارب في البحر الأحمر', '50% 55%'),
  'resort/sunset-tiran': p('owner: Drive sharksbay/476A3652.JPG', 'resort', 'Sunrise over the pools and the Red Sea, with the sun coming up beside Tiran Island', 'شروق الشمس فوق المسابح والبحر الأحمر، والشمس تشرق بجوار جزيرة تيران', '50% 50%'),
  'resort/entrance': p('owner: Drive sharksbay/DSC_5805.jpg', 'resort', 'The Shark’s Bay Oasis entrance arch', 'بوابة مدخل شاركس باي أواسيس'),
  'resort/lobby': p('owner: Drive sharksbay/476A4162.JPG', 'resort', 'Reception with a mosaic desk beneath a large marine mural', 'مكتب الاستقبال المزين بالفسيفساء أسفل جدارية بحرية كبيرة'),
  'resort/lobby-lounge': p('owner: Drive sharksbay/476A3289.JPG', 'resort', 'Lobby seating area with tall windows', 'منطقة جلوس في الردهة بنوافذ عالية'),
  'resort/pools-terrace': p('owner: Drive sharksbay/476A3313.JPG', 'pools', 'Two connected pools on a stone terrace overlooking the bay', 'مسبحان متصلان على تراس حجري يطل على الخليج'),
  'resort/pools-overview': p('owner: Drive sharksbay/476A3374.JPG', 'pools', 'Pools and lawns stepping down towards the sea', 'مسابح ومروج تنحدر نحو البحر'),
  'resort/pool-sea-view': p('owner: Drive sharksbay/476A3394.JPG', 'pools', 'Round pool with the sea and Shark’s Bay coastline behind', 'مسبح دائري خلفه البحر وساحل خليج القرش'),
  'resort/pool-hillside': p('owner: Drive sharksbay/476A3422.JPG', 'pools', 'Pool with loungers set into the hillside above the bay', 'مسبح مع كراسي استرخاء على سفح التل فوق الخليج'),
  'resort/balcony-view': p('owner: Drive sharksbay/476A3445.JPG', 'apartments', 'Balcony with a table and chairs looking out over the resort to the sea', 'شرفة بطاولة وكراسٍ تطل على المنتجع والبحر', '50% 45%'),
  'resort/pool-apartments': p('owner: Drive sharksbay/476A3523.JPG', 'pools', 'Pool with steps and loungers in front of the apartment buildings', 'مسبح بدرجات وكراسي استرخاء أمام المباني السكنية'),
  'resort/pool-evening': p('owner: Drive sharksbay/476A3643.JPG', 'pools', 'Pool terrace in the first light of morning, with the sun on the horizon', 'تراس المسبح في أول ضوء الصباح، والشمس على الأفق'),
  'resort/bougainvillea': p('owner: Drive sharksbay/476A3301.JPG', 'resort', 'Apartments and pool below the Sinai mountains', 'الشقق والمسبح أسفل جبال سيناء'),
  'resort/gardens': p('owner: Drive sharksbay/DSC_6088.jpg', 'resort', 'Lawn with stepping stones in front of the apartment buildings', 'مرج بأحجار ممشى أمام المباني السكنية'),
  'resort/garden-steps': p('client-approved 2026-11-08: DJI_20261018161028_0224_D.JPG', 'resort', 'Garden steps between a flowering tree and palms, with a glimpse of the sea', 'درجات الحديقة بين شجرة مزهرة ونخيل، مع لمحة من البحر', '50% 62%'),
  'resort/garden-path': p('owner: Drive sharksbay/DSC_5884.jpg', 'resort', 'Paved path curving between clipped hedges below the apartment buildings', 'ممر مرصوف ينحني بين أسوار نباتية مشذبة أسفل المباني السكنية'),
  'resort/pool-bridge': p('owner: Drive sharksbay/DSC_5817.jpg', 'pools', 'Pool footbridge with apartments on both sides', 'جسر المسبح والشقق على الجانبين'),
  'resort/pool-terrace': p('owner: Drive sharksbay/DSC_5906.jpg', 'pools', 'Pool with loungers and umbrellas in front of the apartments', 'مسبح مع كراسي استرخاء ومظلات أمام الشقق'),
  'resort/driveway': p('owner: Drive sharksbay/DSC_5811.jpg', 'resort', 'Landscaped driveway leading down towards the sea', 'طريق منسق ينحدر نحو البحر'),
  'resort/walkway': p('owner: Drive sharksbay/DSC_5888.jpg', 'resort', 'Paved walkway with a sea view at the end', 'ممر مرصوف ينتهي بإطلالة على البحر'),
  'resort/pool-gardens': p('owner: Drive sharksbay/476A3880.JPG', 'pools', 'Pool with a thatched gazebo and footbridge among the apartments', 'مسبح مع كوخ مظلل وجسر صغير بين الشقق'),

  // Apartment interiors (shared across apartment types — type-specific photography is still needed)
  'interiors/living-kitchenette': p('owner: Drive sharksbay/DSC_6051.jpg', 'apartments', 'Apartment living room with a sofa, TV and a sliding door to the terrace', 'غرفة معيشة في الشقة مع أريكة وتلفزيون وباب منزلق إلى التراس'),
  'interiors/bedroom': p('owner: Drive sharksbay/DSC_6065.jpg', 'apartments', 'Apartment bedroom with a double bed and balcony door', 'غرفة نوم بسرير مزدوج وباب يؤدي إلى الشرفة'),
  'interiors/twin-bedroom': p('owner: Drive sharksbay/DSC_6069.jpg', 'apartments', 'Twin bedroom with wooden headboards', 'غرفة نوم بسريرين منفصلين بألواح رأس خشبية'),

  // Beach
  // Approved by the client, 8 Nov 2026 (replacing the rejected beach photos; see docs/client-feedback-2026-11.md).
  'beach/bay-aerial': p('client-approved 2026-11-08: DJI_0266.DNG (drone raw, developed with its own lens profile)', 'beach', 'The bay from the air: the resort, the beach and jetties, and boats on the Red Sea', 'الخليج من الجو: المنتجع والشاطئ والأرصفة والقوارب في البحر الأحمر', '42% 62%'),
  'beach/sign-beach': p('client-approved 2026-11-08: DJI_20261103071853_0878_D.JPG', 'beach', 'Thatched shades on the beach below the Shark’s Bay Oasis sign and the terraced café', 'مظلات من القش على الشاطئ أسفل لافتة شاركس باي أواسي والمقهى المدرّج', '56% 55%'),
  'beach/sunset': p('owner: Drive sharksbay/476A3672.JPG', 'beach', 'Early morning sun on the beach, the jetty and the bay', 'شمس الصباح الباكر على الشاطئ والرصيف والخليج'),
  'beach/jetty': p('owner: Drive sharksbay/476A3705.JPG', 'beach', 'Floating jetty leading to the beach and the resort above the bay', 'رصيف عائم يؤدي إلى الشاطئ والمنتجع فوق الخليج'),
  'beach/bay-panorama': p('owner: Drive sharksbay/DSC_1380.JPG', 'beach', 'The beach and the stone tower seen from the water', 'الشاطئ والبرج الحجري من البحر'),
  'beach/shoreline': p('owner: Drive sharksbay/DSC_6235.jpg', 'beach', 'The bay from the sea, with the resort on the hillside and the Sinai mountains', 'الخليج من البحر، والمنتجع على سفح التل وجبال سيناء', undefined, true),
  'beach/boats': p('owner: Drive sharksbay/476A3818.JPG', 'beach', 'Boats in the bay seen from the tower walkway', 'قوارب في الخليج من ممشى البرج'),
  'beach/gazebo': p('owner: Drive sharksbay/476A3592.JPG', 'beach', 'Bedouin-style seating under a thatched roof, open to the sea', 'جلسة بدوية تحت سقف من القش مطلة على البحر'),
  'beach/arch': p('owner: Drive sharksbay/476A3582.JPG', 'beach', 'Stone archway over a path leading down towards the beach', 'قوس حجري فوق ممر يؤدي إلى الشاطئ', '50% 50%'),

  // Night: the illuminated rock garden (not a dining photo; categorised as resort, 8 Nov 2026)
  'dining/basata-night': p('owner: Drive sharksbay/DSC_6146.jpg', 'resort', 'Illuminated rock garden below the apartments at night', 'حديقة صخرية مضاءة أسفل الشقق ليلًا', '50% 50%'),

  // Diving, water sports, safari: the old website's photos were rejected by the client
  // (8 Nov 2026) and removed; see the licensed Red Sea photos at the end of this file.

  // "A day by the Red Sea" chapters (scripts/import-day-photos.mjs). Camera originals; the
  // capture time in each comment is from the file's EXIF and decides the chapter.
  'day/dawn-tiran': p('owner: Drive sharksbay/476A3652.JPG', 'resort', 'The sun rising beside Tiran Island over the Red Sea, above the resort’s pools and apartments', 'الشمس تشرق بجوار جزيرة تيران فوق البحر الأحمر، أعلى مسابح المنتجع وشققه', '44% 40%', true), // 05:35
  'day/dawn-tiran-tall': p('owner: Drive sharksbay/476A3652.JPG', 'resort', 'The sun rising beside Tiran Island over the Red Sea, above the resort’s pool', 'الشمس تشرق بجوار جزيرة تيران فوق البحر الأحمر، أعلى مسبح المنتجع', '40% 50%', true), // 05:35
  'day/morning-bedroom': p('owner: Drive sharksbay/476A3960.JPG', 'apartments', 'Apartment bedroom with a double bed in morning light', 'غرفة نوم بسرير مزدوج في ضوء الصباح'), // 07:09
  'day/morning-twin': p('owner: Drive sharksbay/476A3913.JPG', 'apartments', 'Twin bedroom with a door open to the balcony', 'غرفة نوم بسريرين وباب مفتوح على الشرفة'), // 07:00
  'day/morning-living': p('owner: Drive sharksbay/476A4032.JPG', 'apartments', 'Apartment living room with a sofa, arched doorway and kitchenette', 'غرفة معيشة في الشقة بأريكة ومدخل مقوس ومطبخ صغير'), // 07:26
  'day/morning-lounge': p('owner: Drive sharksbay/476A4095.JPG', 'apartments', 'Apartment lounge with two sofas and a coffee table', 'صالة الشقة بأريكتين وطاولة قهوة'), // 07:37
  'day/bedroom-sea-view': p('owner: Drive sharksbay/476A3543.JPG', 'apartments', 'Bedroom with the balcony door open to the sea', 'غرفة نوم بباب شرفة مفتوح على البحر', '40% 50%'), // 15:22
  'day/balcony-chairs': p('owner: Drive sharksbay/476A3497.JPG', 'apartments', 'Balcony chairs under a white arch, looking out to the pool and the sea', 'كراسي الشرفة تحت قوس أبيض تطل على المسبح والبحر', '50% 55%'), // 15:13
  // Was a lobby photo filed under this name; now the client-approved drone photo of the pools.
  'day/pools-aerial': p('client-approved 2026-11-08: DJI_0258.DNG (drone raw, developed with its own lens profile)', 'pools', 'The pools, the little bridge and the sun terrace seen from above, with the apartments and the Sinai mountains', 'المسابح والجسر الصغير والتراس المشمس من أعلى، مع الشقق وجبال سيناء'),
  'day/pool-gazebo': p('owner: Drive sharksbay/DSC_5857.jpg', 'pools', 'Turquoise pool with a wooden footbridge and a thatched gazebo', 'مسبح فيروزي بجسر خشبي وكوخ من القش', '55% 50%'), // 15:25
  'day/basata-bar': p('owner: Drive sharksbay/_ALX9391.JPG', 'dining', 'Colourful beach bar with mosaic walls and stairs below a thatched roof', 'بار الشاطئ الملون بجدران فسيفساء ودرج أسفل سقف من القش'), // 15:50
  'day/basata-cafe': p('owner: Drive sharksbay/476A3773.JPG', 'dining', 'Painted stairs and thatched shelters of the beach café', 'الدرج الملون وعرائش القش في مقهى الشاطئ'), // 06:10
  'day/night-pool': p('owner: Drive sharksbay/DSC_6150.jpg', 'pools', 'The pool lit at night, seen from an apartment terrace', 'المسبح مضاءً ليلًا من تراس إحدى الشقق'), // 22:23
  'day/night-avenue': p('owner: Drive sharksbay/DSC_6190.jpg', 'resort', 'Palm-lined avenue to the illuminated Shark’s Bay Oasis entrance at night', 'شارع تصطف على جانبيه أشجار النخيل يؤدي إلى مدخل شاركس باي أواسيس المضاء ليلًا', '50% 55%'), // 22:53
  'day/night-apartments': p('owner: Drive sharksbay/DSC_6182.jpg', 'resort', 'Apartments and garden lights on the lawn at night', 'الشقق وأضواء الحديقة على المرج ليلًا'), // 22:41
  'day/night-path': p('owner: Drive sharksbay/DSC_6167.jpg', 'resort', 'Lantern-lit stone path between the gardens at night', 'ممر حجري تضيئه الفوانيس بين الحدائق ليلًا'), // 22:34
  'day/night-moon': p('owner: Drive sharksbay/DSC_6100.jpg', 'resort', 'The illuminated rock garden under the moon', 'الحديقة الصخرية المضاءة تحت القمر', '50% 60%'), // 21:49

  // Archive: scanned prints of the bay's early days, supplied by the owner on 2026-11-02.
  // Undated, so captions describe only what is visible.
  'archive/bay-sign': p('owner: archive print 7', 'heritage', 'The early beach at Shark’s Bay, with reed huts and the SHARK-BAY sign on the hillside', 'شاطئ خليج القرش في بداياته، مع أكواخ من البوص ولافتة SHARK-BAY على التل', '55% 55%'),
  'archive/beach-umbrellas-sign': p('owner: archive print 2', 'heritage', 'Thatched umbrellas on the beach below the Shark Bay sign and the Sinai mountains', 'مظلات من القش على الشاطئ أسفل لافتة خليج القرش وجبال سيناء', '50% 60%'),
  'archive/beach-camp': p('owner: archive print 1', 'heritage', 'A Bedouin tent and reed shelters on the sand beside the bay', 'خيمة بدوية وعرائش من البوص على الرمال بجوار الخليج', '45% 60%'),
  'archive/thatched-restaurant': p('owner: archive print 8', 'heritage', 'Guests at wooden tables under a palm-thatched roof', 'ضيوف إلى طاولات خشبية تحت سقف من سعف النخيل'),
  'archive/beach-from-sea': p('owner: archive print 6', 'heritage', 'The beach seen from the water, with whitewashed arches and steps on the hillside', 'الشاطئ من البحر، مع أقواس بيضاء ودرجات على سفح التل', '60% 40%'),
  'archive/coral-rocks': p('owner: archive print 4', 'heritage', 'Fossil coral rocks in clear water at the edge of the bay', 'صخور مرجانية متحجرة في مياه صافية عند طرف الخليج'),
  'archive/evening-gathering': p('owner: archive print 3', 'heritage', 'An evening gathering in traditional Bedouin dress', 'سهرة بالزي البدوي التقليدي', '50% 35%'),
  'archive/bedouin-dress': p('owner: archive print 5', 'heritage', 'Two guests in traditional Bedouin dress at night', 'ضيفان بالزي البدوي التقليدي ليلًا', '50% 35%'),

  // The Red Sea around Sharm El Sheikh: licensed photographs, not the property's own (the old
  // website's diving photos were rejected by the client, 8 Nov 2026). Kept out of the gallery
  // (hidden) because the gallery shows only the resort's own photos. Each shows its credit;
  // docs/photo-credits.md records source, licence and changes (resized to 3200px, cropped on display).
  'redsea/butterflyfish': { ...p("Wikimedia Commons, Peces mariposa del mar Rojo (Chaetodon semilarvatus), Temple, Sharm el-Sheij, Egipto, 2022-03-26, DD 16.jpg (Diego Delso, CC BY-SA 4.0)", 'diving', "Bluecheek butterflyfish over coral at Temple reef, Sharm El Sheikh", "سمك الفراشة أزرق الخد فوق الشعاب في موقع تمبل، شرم الشيخ", '50% 45%', true), credit: { text: 'Diego Delso, delso.photo', source: "https://commons.wikimedia.org/wiki/File:Peces_mariposa_del_mar_Rojo_(Chaetodon_semilarvatus),_Temple,_Sharm_el-Sheij,_Egipto,_2022-03-26,_DD_16.jpg", license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/' } },
  'redsea/table-coral': { ...p("Wikimedia Commons, Coral (Acropora hyacinthus), parque nacional Ras Muhammad, Egipto, 2022-03-28, DD 97.jpg (Diego Delso, CC BY-SA 4.0)", 'diving', "Table coral on the reef in Ras Mohammed National Park, near Sharm El Sheikh", "مرجان طاولي على الشعاب في محمية رأس محمد قرب شرم الشيخ", '50% 55%', true), credit: { text: 'Diego Delso, delso.photo', source: "https://commons.wikimedia.org/wiki/File:Coral_(Acropora_hyacinthus),_parque_nacional_Ras_Muhammad,_Egipto,_2022-03-28,_DD_97.jpg", license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/' } },
  'redsea/sea-fan': { ...p("Wikimedia Commons, Coral (Annella mollis), parque nacional Ras Muhammad, Egipto, 2022-03-28, DD 111.jpg (Diego Delso, CC BY-SA 4.0)", 'diving', "Pink sea fan and soft corals in Ras Mohammed National Park", "مروحة بحرية وردية ومرجان ناعم في محمية رأس محمد", '50% 50%', true), credit: { text: 'Diego Delso, delso.photo', source: "https://commons.wikimedia.org/wiki/File:Coral_(Annella_mollis),_parque_nacional_Ras_Muhammad,_Egipto,_2022-03-28,_DD_111.jpg", license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/' } },
  'redsea/lionfish': { ...p("Wikimedia Commons, Pez fuego diablo (Pterois miles), Temple, Sharm el-Sheij, Egipto, 2022-03-26, DD, DD 20.jpg (Diego Delso, CC BY-SA 4.0)", 'diving', "Lionfish with fins spread over the reef at Temple, Sharm El Sheikh", "سمكة الأسد بزعانف مفرودة فوق الشعاب في موقع تمبل، شرم الشيخ", '50% 40%', true), credit: { text: 'Diego Delso, delso.photo', source: "https://commons.wikimedia.org/wiki/File:Pez_fuego_diablo_(Pterois_miles),_Temple,_Sharm_el-Sheij,_Egipto,_2022-03-26,_DD,_DD_20.jpg", license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/' } },
  'redsea/moray': { ...p("Wikimedia Commons, Morena gigante (Gymnothorax javanicus), Ras Katy, Sharm el-Sheij, Egipto, 2022-03-26, DD 83.jpg (Diego Delso, CC BY-SA 4.0)", 'diving', "Giant moray among branching coral at Ras Katy, Sharm El Sheikh", "ثعبان موراي عملاق بين المرجان المتفرع في رأس كاتي، شرم الشيخ", '40% 50%', true), credit: { text: 'Diego Delso, delso.photo', source: "https://commons.wikimedia.org/wiki/File:Morena_gigante_(Gymnothorax_javanicus),_Ras_Katy,_Sharm_el-Sheij,_Egipto,_2022-03-26,_DD_83.jpg", license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/' } },
  'redsea/anemone': { ...p("Wikimedia Commons, Anémona de mar (Heteractis crispa), parque nacional Ras Muhammad, Egipto, 2022-03-29, DD 43.jpg (Diego Delso, CC BY-SA 4.0)", 'diving', "Sea anemone on the reef in Ras Mohammed National Park", "شقائق النعمان البحرية على الشعاب في محمية رأس محمد", '50% 50%', true), credit: { text: 'Diego Delso, delso.photo', source: "https://commons.wikimedia.org/wiki/File:An%C3%A9mona_de_mar_(Heteractis_crispa),_parque_nacional_Ras_Muhammad,_Egipto,_2022-03-29,_DD_43.jpg", license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/' } },
  'redsea/pufferfish': { ...p("Wikimedia Commons, Pez globo (Arothron stellatus), Ras Katy, Sharm el-Sheij, Egipto, 2022-03-26, DD 119.jpg (Diego Delso, CC BY-SA 4.0)", 'diving', "Starry pufferfish resting on the reef at Ras Katy, Sharm El Sheikh", "سمكة منتفخة مرقطة على الشعاب في رأس كاتي، شرم الشيخ", '45% 55%', true), credit: { text: 'Diego Delso, delso.photo', source: "https://commons.wikimedia.org/wiki/File:Pez_globo_(Arothron_stellatus),_Ras_Katy,_Sharm_el-Sheij,_Egipto,_2022-03-26,_DD_119.jpg", license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/' } },
};
