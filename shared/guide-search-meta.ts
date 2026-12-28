import { DEFAULT_LOCALE, type Locale } from "./i18n/locales.js";

/**
 * The search title and description of every /guides/* page, in each language
 * the guide actually exists in.
 *
 * One table because there used to be four, and none covered English or Kurdish:
 * on 2026-12-27 all 54 /en and /ckb guide URLs were live, indexable, and titled
 * either in Arabic (36) or with the store homepage's title (18).
 *
 * Seven Arabic titles were reworded to the question people type (Search
 * Console, 90 days to 2026-12-25: "كم مرة ياكل السمك الزينة في اليوم",
 * "ما افضل فلتر لحوض السمك", "هيتر حوض سمك", "مزيل كلور"). The
 * others are the titles the crawler page already had; guides missing from this
 * table keep the title in their own page definition. Every figure here is
 * copied from the guide's own text; nothing is added in the snippet that the
 * page does not say. Kurdish is model-written and not native-human reviewed.
 */
export interface GuideSearchMeta {
  readonly title: string;
  readonly description: string;
}

type GuideEntry = Partial<Record<Locale, GuideSearchMeta>>;

export const GUIDE_SEARCH_META: Readonly<Record<string, GuideEntry>> = Object.freeze({
  "/guides/feeding-table": {
    ar: {
      title: "كم مرة ياكل سمك الزينة باليوم؟ الكمية والتوقيت | AQUAVO",
      description: "كثير من الأسماك البالغة تكفيها وجبات محدودة، والصغار تحتاج وجبات أصغر وأكثر. اعرف الكمية حسب نوع السمك وحجم فمه، ومتى تطعمه وشلون تتجنب البقايا.",
    },
    en: {
      title: "How Often to Feed Aquarium Fish: Amount and Timing | AQUAVO",
      description: "How often and how much to feed aquarium fish by species, age and mouth size, when to feed them, and how to keep leftovers from spoiling the water.",
    },
    ckb: {
      title: "ڕۆژانە چەند جار خۆراک بە ماسی بدەیت؟ بڕ و کات | AQUAVO",
      description: "چەند جار و چەندە خۆراک بە ماسیی ئاکواریۆم بدەیت بەپێی جۆر و تەمەن و قەبارەی دەمی، کەی بیدەیت، و چۆن ڕێگری لە پاشماوەی خۆراک بکەیت.",
    },
  },
  "/guides/filter-choice": {
    ar: {
      title: "أفضل فلتر لحوض السمك حسب الحجم: شلون تختار | AQUAVO",
      description: "الداخلي للحوض الصغير والمتوسط، والخارجي للكبير، والإسفنجي للتفريخ والروبيان. شلون تختار فلتر حوض السمك وقوته حسب حجم الماء وعدد السمك.",
    },
    en: {
      title: "Best Aquarium Filter for Your Tank Size: How to Choose | AQUAVO",
      description: "Internal, external or sponge filter? How to choose an aquarium filter by tank size and number of fish, and how to work out the flow you need.",
    },
    ckb: {
      title: "باشترین فلتەری ئاکواریۆم بەپێی قەبارەی حەوز | AQUAVO",
      description: "فلتەری ناوەکی، دەرەکی یان ئیسفەنجی؟ چۆن فلتەری ئاکواریۆم هەڵبژێریت بەپێی قەبارەی حەوز و ژمارەی ماسی، و چۆن توانای پێویست دیاری بکەیت.",
    },
  },
  "/guides/heater-choice": {
    ar: {
      title: "كم واط هيتر حوض السمك؟ اختيار السخان حسب اللتر | AQUAVO",
      description: "القاعدة التقريبية نحو 1 واط لكل لتر ماء، وتزيد إذا الغرفة باردة. شلون تختار هيتر (سخان) حوض السمك، ووين تركبه، وشلون تستعمله بأمان.",
    },
    en: {
      title: "What Size Aquarium Heater Do I Need? Watts per Litre | AQUAVO",
      description: "How to choose an aquarium heater by water volume and room temperature, where to place it in the tank, and how to use it safely.",
    },
    ckb: {
      title: "چەند وات گەرمکەر بۆ ئاکواریۆم؟ هەڵبژاردن بەپێی لیتر | AQUAVO",
      description: "چۆن گەرمکەری ئاکواریۆم هەڵبژێریت بەپێی بڕی ئاو و گەرمیی ژوور، لە کوێی حەوزەکە دایبنێیت، و چۆن بە سەلامەتی بەکاری بهێنیت.",
    },
  },
  "/guides/water-change-schedule": {
    ar: {
      title: "كل كم يوم أغيّر ماء حوض السمك؟ جدول حسب الحجم | AQUAVO",
      description: "أقل من 60 لتر: كل 5–7 أيام 20–25%. من 60 إلى 200 لتر: كل 7–10 أيام 20–30%. أكبر من 200 لتر: كل 10–14 يوم 20–25%. مع خطوات التغيير الصحيحة.",
    },
    en: {
      title: "How Often to Change Aquarium Water: Schedule by Size | AQUAVO",
      description: "A clear aquarium water change schedule by tank size: how often, what percentage, the signs that the water needs changing now, and the correct steps.",
    },
    ckb: {
      title: "هەر چەند ڕۆژ ئاوی ئاکواریۆم بگۆڕیت؟ خشتە بەپێی قەبارە | AQUAVO",
      description: "خشتەیەکی ڕوون بۆ گۆڕینی ئاوی ئاکواریۆم بەپێی قەبارەی حەوز: هەر چەند ڕۆژ، چەند لە سەدا، نیشانەکانی پێویستیی گۆڕین، و هەنگاوە دروستەکان.",
    },
  },
  "/guides/white-scale": {
    ar: {
      title: "شلون تشيل الكلس الأبيض من زجاج حوض السمك؟ | AQUAVO",
      description: "الترسبات البيضاء كالسيوم ومغنيسيوم وما تضر السمك. تنشال بالخل الأبيض أو حمض الليمون أو المكشطة، بس اشطف الزجاج زين قبل ما يلمس ماء الحوض.",
    },
    en: {
      title: "How to Remove White Scale from Aquarium Glass | AQUAVO",
      description: "White deposits on aquarium glass are calcium and magnesium. Three ways to remove them without harsh chemicals, and why rinsing afterwards matters.",
    },
    ckb: {
      title: "چۆن کلسی سپی لەسەر شووشەی ئاکواریۆم لاببەیت؟ | AQUAVO",
      description: "نیشتەنییە سپییەکانی سەر شووشەی حەوز کالسیۆم و مەگنیسیۆمن. سێ ڕێگای لابردنیان بەبێ ماددەی کیمیایی، و بۆچی شوشتنەوەی دوای ئەوە گرنگە.",
    },
  },
  "/guides/water-conditioner-guide": {
    ar: {
      title: "مزيل الكلور لحوض السمك: شلون تستعمله وليش ضروري | AQUAVO",
      description: "شلون تختار مزيل الكلور لحوض السمك وتحسب الجرعة على الماء الجديد، وليش ترك الماء يومين مو مضمون، وشنو الفرق ويه البكتيريا النافعة والأدوية.",
    },
  },
  "/guides/aquarium-water-test-guide": {
    ar: {
      title: "فحص ماء حوض السمك: القراءات السليمة وشنو تسوي | AQUAVO",
      description: "الأمونيا صفر، النتريت صفر، والنترات منخفضة. شنو معنى كل قراءة بفحص ماء حوض السمك، ومتى تفحص، وشنو تسوي فوراً إذا ارتفعت القيم.",
    },
    en: {
      title: "Aquarium Water Test: Safe Readings and What to Do | AQUAVO",
      description: "What ammonia, nitrite, nitrate and pH readings mean in an aquarium water test, how often to test, and what to do straight away when a value rises.",
    },
    ckb: {
      title: "پشکنینی ئاوی ئاکواریۆم: خوێندنەوەی سەلامەت و هەنگاوەکان | AQUAVO",
      description: "خوێندنەوەکانی ئەمۆنیا، نایترایت، نایترات و pH لە پشکنینی ئاوی ئاکواریۆمدا چی دەگەیەنن، کەی بیپشکنیت، و ئەگەر بەرز بوون دەستبەجێ چی بکەیت.",
    },
  },
  "/guides/new-aquarium-setup-iraq": {
    ar: {
      title: "دليل تجهيز حوض سمك جديد في العراق خطوة بخطوة | AQUAVO",
      description: "دليل عملي لتجهيز حوض زينة جديد في العراق: المعدات الأساسية، ترتيب التركيب، تدوير الحوض، وأخطاء البداية، مع روابط مفيدة ومهمة.",
    },
    en: {
      title: "How to Set Up a New Fish Tank in Iraq, Step by Step | AQUAVO",
      description: "Setting up a new fish tank in Iraq: the equipment you need, the order to install it, cycling the tank before adding fish, and first-month mistakes.",
    },
    ckb: {
      title: "ئامادەکردنی ئاکواریۆمی نوێ لە عێراق هەنگاو بە هەنگاو | AQUAVO",
      description: "ئامادەکردنی حەوزی ماسیی نوێ لە عێراق: کەرەستە پێویستەکان، ڕیزبەندیی دامەزراندن، ئامادەکردنی ئاو پێش زیادکردنی ماسی، و هەڵەکانی سەرەتا.",
    },
  },
  "/guides/aquarium-decor-stones-guide": {
    ar: {
      title: "دليل ديكور وأحجار أحواض الزينة في العراق | AQUAVO",
      description: "دليل اختيار ديكور وأحجار آمنة لأحواض الزينة في العراق: تأثير الحجر على pH، غسل الديكور، والفرق بين الطبيعي والصناعي وروابط منتجات.",
    },
    en: {
      title: "Aquarium Stones and Decor: What Is Safe for Fish | AQUAVO",
      description: "Which stones and decor are safe in an aquarium, which ones raise pH, how to wash them before use, and why driftwood can tint the water yellow.",
    },
    ckb: {
      title: "بەرد و دیکۆری ئاکواریۆم: کامیان بۆ ماسی سەلامەتە؟ | AQUAVO",
      description: "کام بەرد و دیکۆر بۆ ئاکواریۆم سەلامەتە، کامیان pH بەرز دەکاتەوە، چۆن پێش بەکارهێنان بیانشۆیت، و بۆچی داری حەوز ئاوەکە زەرد دەکات.",
    },
  },
  "/guides/5-mistakes": {
    ar: {
      title: "أخطاء المبتدئين بأحواض الزينة وكيف تتجنبها | AQUAVO",
      description: "أخطاء المبتدئين في أحواض الزينة: تشغيل الحوض بسرعة، الإفراط بالتغذية، الاكتظاظ، وإهمال معالجة الماء وكيف تتجنبها مع روابط مفيدة.",
    },
    en: {
      title: "5 Common Beginner Aquarium Mistakes to Avoid | AQUAVO",
      description: "Five common mistakes beginners make with a new aquarium and how to avoid them, in a short illustrated guide from AQUAVO.",
    },
    ckb: {
      title: "٥ هەڵەی باوی سەرەتاییەکان لە ئاکواریۆمدا | AQUAVO",
      description: "پێنج هەڵەی باو کە سەرەتاییەکان لە ئاکواریۆمی نوێدا دەیکەن و چۆن خۆیان لێ بپارێزن، لە ڕێنماییەکی کورتی وێنەدار لە AQUAVO.",
    },
  },
  "/guides/algae-control": {
    ar: {
      title: "السيطرة على طحالب الحوض — الأنواع والأسباب والوقاية | AQUAVO",
      description: "دليل عملي للطحالب في حوض السمك: الأنواع الأربعة الشائعة وسبب كل نوع، خطة وقاية من أربعة محاور، ومقياس يحدد متى تكتفي بالكشط ومتى تتدخل.",
    },
    en: {
      title: "How to Control Aquarium Algae: Types, Causes, Fixes | AQUAVO",
      description: "The common types of aquarium algae, what causes each one, how to prevent it, and when scrubbing is enough and when you need to step in.",
    },
    ckb: {
      title: "کۆنترۆڵی قەوزەی ئاکواریۆم: جۆر، هۆکار و چارەسەر | AQUAVO",
      description: "جۆرە باوەکانی قەوزە لە ئاکواریۆمدا، هۆکاری هەر یەکێکیان، ڕێگاکانی خۆپاراستن، و کەی سڕینەوە بەسە و کەی دەبێت دەستێوەردان بکەیت.",
    },
  },
  "/guides/aquarium-salt": {
    ar: {
      title: "ملح الأحواض: متى يفيد ومتى يضر وكيف تحسب الجرعة | AQUAVO",
      description: "دليل استخدام ملح الأحواض: الحالات التي يفيد فيها، الأحواض التي يجب تجنبه فيها كالجمبري والنباتات، وجدول الجرعات لكل عشرة لترات مع مدة الاستخدام.",
    },
    en: {
      title: "Aquarium Salt: When It Helps, When It Harms, Dosage | AQUAVO",
      description: "When aquarium salt is useful, which tanks should avoid it, such as shrimp and planted tanks, and how to work out the dose for your water volume.",
    },
    ckb: {
      title: "خوێی ئاکواریۆم: کەی سوودی هەیە و کەی زیان دەدات | AQUAVO",
      description: "کەی خوێی ئاکواریۆم سوودبەخشە، کام حەوز دەبێت لێی دوور بکەوێتەوە وەک حەوزی ڕوبیان و ڕووەک، و چۆن بڕەکەی بەپێی ئاوی حەوز دیاری بکەیت.",
    },
  },
  "/guides/eco-friendly": {
    ar: {
      title: "دورة النيتروجين وجدول الصيانة ومعايير ماء الحوض | AQUAVO",
      description: "دليل شامل للعناية بحوض السمك: شرح دورة النيتروجين ولماذا لا تضع السمك فوراً، جدول صيانة يومي وأسبوعي وشهري، ومعايير الماء المثالية مع حدود الخطر.",
    },
    en: {
      title: "Aquarium Care Basics: Nitrogen Cycle and Maintenance | AQUAVO",
      description: "The nitrogen cycle explained, why you should not add fish on day one, a daily, weekly and monthly maintenance routine, and water values to watch.",
    },
    ckb: {
      title: "بنەماکانی چاودێریی ئاکواریۆم: سووڕی نایترۆجین و خشتە | AQUAVO",
      description: "سووڕی نایترۆجین بە سادەیی، بۆچی نابێت لە یەکەم ڕۆژدا ماسی زیاد بکەیت، خشتەی چاودێریی ڕۆژانە و هەفتانە و مانگانە، و پێوەرەکانی ئاو.",
    },
  },
  "/guides/essential-tools": {
    ar: {
      title: "الأدوات الأساسية لحوض السمك: شنو تشتري أولاً | AQUAVO",
      description: "قائمة مرتبة بالأولوية لمعدات حوض السمك: ما لا يستقر الحوض بدونه، وما هو مفيد لكن ليس ضرورة، وكيف تختار الفلتر البيولوجي المناسب لحجم حوضك.",
    },
    en: {
      title: "Essential Aquarium Equipment: What to Buy First | AQUAVO",
      description: "Aquarium equipment in order of priority: what a tank cannot run without, what is useful but optional, and how to pick the right filter for its size.",
    },
    ckb: {
      title: "کەرەستە سەرەکییەکانی ئاکواریۆم: یەکەم جار چی بکڕیت | AQUAVO",
      description: "کەرەستەی ئاکواریۆم بەپێی گرنگی: ئەوەی حەوز بەبێ ئەو کار ناکات، ئەوەی سوودبەخشە بەڵام پێویست نییە، و چۆن فلتەری گونجاو هەڵبژێریت.",
    },
  },
  "/guides/filter-media": {
    ar: {
      title: "ترتيب وسائط الفلتر: ميكانيكي وبيولوجي وكيميائي | AQUAVO",
      description: "شرح الطبقات الثلاث داخل فلتر الحوض وترتيبها الصحيح، مقارنة وسائط الفلترة البيولوجية، وقاعدة عدم تبديل كل الوسائط مرة واحدة، وعلامات تشبع الوسط.",
    },
    en: {
      title: "Aquarium Filter Media: Types and Correct Order | AQUAVO",
      description: "Mechanical, biological and chemical filter media: what each layer does, the correct order inside the filter, and why you never replace it all at once.",
    },
    ckb: {
      title: "مێدیای فلتەری ئاکواریۆم: جۆرەکان و ڕیزبەندیی دروست | AQUAVO",
      description: "مێدیای میکانیکی، بایۆلۆجی و کیمیایی: هەر چینێک چی دەکات، ڕیزبەندیی دروستیان لەناو فلتەردا، و بۆچی نابێت هەموویان پێکەوە بگۆڕیت.",
    },
  },
  "/guides/fish-hiding": {
    ar: {
      title: "أسباب اختفاء السمك في الحوض: طبيعي أم إنذار؟ | AQUAVO",
      description: "متى يكون اختفاء سمك الحوض سلوكاً طبيعياً ومتى يصبح إنذاراً، جدول تشخيص سريع يربط الحالة بالاحتمال الأقرب والخطوة التالية، وتفاصيل ضغط النقل والمطاردة.",
    },
    en: {
      title: "Why Is My Fish Hiding? Normal or a Warning Sign | AQUAVO",
      description: "When hiding is normal for aquarium fish and when it is a warning sign, with a quick table linking what you see to the likely cause and the next step.",
    },
    ckb: {
      title: "بۆچی ماسییەکەم خۆی دەشارێتەوە؟ ئاسایی یان ئاگاداری | AQUAVO",
      description: "کەی خۆشاردنەوەی ماسی ئاساییە و کەی نیشانەی ئاگادارییە، لەگەڵ خشتەیەکی خێرا کە بارودۆخەکە بە هۆکاری نزیک و هەنگاوی داهاتووەوە دەبەستێت.",
    },
  },
  "/guides/happy-fish-signs": {
    ar: {
      title: "علامات السمك الصحي وروتين المراقبة اليومي | AQUAVO",
      description: "ست علامات تدل على أن سمك الحوض بخير، روتين مراقبة يومي من دقيقتين صباحاً ومساءً، وعلامات تحذير تستدعي التدخل الفوري مثل اللهاث والحك والبقع البيضاء.",
    },
    en: {
      title: "Signs of Healthy Aquarium Fish and a Daily Check | AQUAVO",
      description: "The signs that your aquarium fish are healthy, a two-minute daily check, and the warning signs, such as gasping or white spots, that need action.",
    },
    ckb: {
      title: "نیشانەکانی ماسیی تەندروست و پشکنینی ڕۆژانە | AQUAVO",
      description: "نیشانەکانی تەندروستیی ماسیی ئاکواریۆم، چاودێرییەکی ڕۆژانەی دوو خولەکی، و نیشانە ئاگادارکەرەوەکان وەک هەناسەبڕکێ و خاڵی سپی.",
    },
  },
  "/guides/quarantine": {
    ar: {
      title: "حوض العزل: ليش تحتاجه وجدول الأسبوعين كامل | AQUAVO",
      description: "دليل حوض العزل لأسماك الزينة: مستلزماته البسيطة، جدول الأربعة عشر يوماً خطوة بخطوة، متى يكون العزل ضرورياً، وماذا تفعل إذا ظهر مرض أثناء العزل.",
    },
    en: {
      title: "Quarantine Tank for New Fish: Setup and 14-Day Plan | AQUAVO",
      description: "Why new fish need a quarantine tank, the simple equipment it takes, a 14-day plan step by step, and what to do if disease appears during it.",
    },
    ckb: {
      title: "حەوزی جیاکردنەوە بۆ ماسیی نوێ: پلانی ١٤ ڕۆژ | AQUAVO",
      description: "بۆچی ماسیی نوێ پێویستی بە حەوزی جیاکردنەوەیە، کەرەستە سادەکانی، پلانی ١٤ ڕۆژ هەنگاو بە هەنگاو، و ئەگەر نەخۆشی دەرکەوت چی بکەیت.",
    },
  },
  "/guides/tank-rescue-plan": {
    ar: {
      title: "خطة إنقاذ الحوض في ثلاثين يوماً — محطة بمحطة | AQUAVO",
      description: "خطة عملية لإنقاذ حوض متعثر خلال ثلاثين يوماً: ما تحتاج معرفته قبل البدء، محطات اليوم صفر وسبعة وأربعة عشر وواحد وعشرين وثلاثين، وماذا تفعل إذا لم تنجح الخطة.",
    },
    en: {
      title: "30-Day Aquarium Rescue Plan for a Struggling Tank | AQUAVO",
      description: "A 30-day plan for an aquarium in trouble: what to find out first, what to do on days 0, 7, 14, 21 and 30, and what to do if the plan does not work.",
    },
    ckb: {
      title: "پلانی ٣٠ ڕۆژە بۆ ڕزگارکردنی ئاکواریۆمی ماندوو | AQUAVO",
      description: "پلانێکی ٣٠ ڕۆژە بۆ ئاکواریۆمێک کە کێشەی هەیە: سەرەتا چی بزانیت، لە ڕۆژی ٠، ٧، ١٤، ٢١ و ٣٠ چی بکەیت، و ئەگەر پلانەکە سەرکەوتوو نەبوو.",
    },
  },
  "/guides/temperature-guide": {
    ar: {
      title: "درجة حرارة حوض السمك: الثبات والمدى المناسب وصيف العراق | AQUAVO",
      description: "مناطق الحرارة الآمنة لحوض السمك، المدى المناسب لكل نوع، علامات مشكلة الحرارة، وطرق آمنة لخفض حرارة الحوض في صيف العراق دون صدمة حرارية.",
    },
    en: {
      title: "Aquarium Temperature Guide: Safe Range and Summer | AQUAVO",
      description: "The safe temperature range for aquarium fish, why stability matters more than the number, and safe ways to cool a tank in the Iraqi summer.",
    },
    ckb: {
      title: "پلەی گەرمیی ئاکواریۆم: مەودای سەلامەت و هاوینی عێراق | AQUAVO",
      description: "مەودای گەرمیی سەلامەت بۆ ماسیی ئاکواریۆم، بۆچی جێگیری لە ژمارەکە گرنگترە، و ڕێگا سەلامەتەکانی دابەزاندنی گەرمی لە هاوینی عێراقدا.",
    },
  },
  "/guides/treatment-basics": {
    ar: {
      title: "أساسيات علاج أسماك الزينة قبل فتح أي دواء | AQUAVO",
      description: "الخطوات الأربع قبل علاج سمك الحوض: التشخيص قبل الدواء، عزل السمكة المريضة، قراءة التعليمات كاملة، وتغيير الماء بعد العلاج، مع أخطاء شائعة تقتل السمك.",
    },
    en: {
      title: "Before You Medicate Aquarium Fish: 4 Basic Steps | AQUAVO",
      description: "Four steps before treating aquarium fish: diagnose first, isolate the sick fish, read the full instructions, and change water after treatment.",
    },
    ckb: {
      title: "پێش چارەسەرکردنی ماسی: ٤ هەنگاوی سەرەکی | AQUAVO",
      description: "چوار هەنگاو پێش چارەسەرکردنی ماسیی ئاکواریۆم: دەستنیشانکردن، جیاکردنەوەی ماسیی نەخۆش، خوێندنەوەی ڕێنمایی، و گۆڕینی ئاو دوای چارەسەر.",
    },
  },
  "/guides/water-myths": {
    ar: {
      title: "خرافات شائعة عن ماء حوض السمك والحقيقة العلمية وراءها | AQUAVO",
      description: "أشهر الخرافات عن ماء حوض السمك: الماء الصافي ليس دليل أمان، وتغيير كل الماء ليس حلاً. الحقيقة العلمية وراء كل خرافة والأرقام التي تعتمد عليها فعلاً.",
    },
    en: {
      title: "6 Aquarium Water Myths and What Is Actually True | AQUAVO",
      description: "Clear water is not proof of safe water, and changing all of it is not a fix. Six common aquarium water myths and the facts behind each one.",
    },
    ckb: {
      title: "٦ ئەفسانە دەربارەی ئاوی ئاکواریۆم و ڕاستییەکان | AQUAVO",
      description: "ئاوی ڕوون بەڵگەی سەلامەتی نییە، و گۆڕینی هەموو ئاوەکە چارەسەر نییە. شەش ئەفسانەی باو دەربارەی ئاوی ئاکواریۆم و ڕاستیی هەر یەکێکیان.",
    },
  },
});

function cleanGuidePath(pathname: string): string {
  return pathname.split(/[?#]/, 1)[0].replace(/\/+$/, "");
}

export function guideSearchMeta(pathname: string, locale: Locale = DEFAULT_LOCALE): GuideSearchMeta | undefined {
  return GUIDE_SEARCH_META[cleanGuidePath(pathname)]?.[locale];
}

/**
 * Whether a guide has a page in this language.
 *
 * Six guides are server-rendered from the Arabic registry and have no React
 * page. /en and /ckb versions of them used to answer 200, enter the index with
 * the homepage title, and then render "page not found" to the visitor.
 */
export function guideExistsIn(pathname: string, locale: Locale): boolean {
  if (locale === DEFAULT_LOCALE) return true;
  return Boolean(guideSearchMeta(pathname, locale));
}
