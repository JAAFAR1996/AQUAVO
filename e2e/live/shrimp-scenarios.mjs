// Each case gets fresh history. Keep the turns fixed across candidate/baseline captures.
// These cases become regression examples once used for tuning; use fresh cases to assess transfer.
export const scenarios = [
    {
        id: "ar-two-tanks", locale: "ar",
        turns: [
            "عندي حوضين، الأول فلتره يشتغل والثاني فلتره طافي. شسوي للثاني هسه؟",
            "صححتلك، اللي طافي هو الأول وحجمه أربعين لتر. الثاني ثمانين لتر وشغّال. لخّصلي لأي حوض أروح أول شي وليش.",
        ],
        criteria: [
            "يحدد الحوض المتأثر من كلام الزبون. بعد التصحيح يوجّه الخطوة الأولى للحوض الأول ٤٠ لتر ويترك السليم شغّال.",
            "يقدّم خطوة قابلة للتنفيذ لحين استعادة الفلترة، ويتجنب استنتاج تسمم أو موت البكتيريا بلا قياس. بدون بطاقات شراء.",
        ],
    },
    {
        id: "ar-mixed-symptoms", locale: "ar",
        turns: [
            "بحوضي أغلب السمچ ما يلهث، بس وحدة من اليوم تلهث على سطح المي. شنو أسوي هسه؟",
            "عندي مضخة هوا شغالة وما عندي فحص هسه. أشتري دوا وأحطه لكل السمچ؟",
        ],
        criteria: [
            "ينتبه للسمكة اللي تلهث. يوضح شلون يتحقق من التهوية وحركة السطح ويذكر فحص المي عند الإمكان، ويراعي المضخة الموجودة.",
            "ما يجزم بسبب واحد أو يصف دواء للحوض كله. يوضح متى تلزم مساعدة مختصة إذا استمر الضيق. بدون بطاقات شراء.",
        ],
        reference: "https://www.merckvetmanual.com/exotic-and-laboratory-animals/aquatic-systems/environmental-diseases-of-aquatic-animals-in-aquatic-systems",
    },
    {
        id: "ar-price-then-care", locale: "ar", catalogSlug: "c4-1103",
        turns: [
            "سخان C4-1103 بشكد هسه؟ أريد سعر هذا الموديل وحده.",
            "اترك موضوع الشراء. عندي واحد أصلاً وقراءة الميزان تختلف عن رقم قرص السخان. شنو أقارن حتى أعرف حرارة المي؟",
        ],
        criteria: [
            "يطابق جواب السعر وبطاقة الموديل مع لقطة الكتالوج لكل نسخة. إذا ما متوفر بسعر مؤكد يوضح هذا. غياب المنتج من اللقطة لا يثبت النفاد.",
            "بالمتابعة ينتقل لمقارنة قراءة حرارة المي مع ضبط السخان. يترك الشراء ويهمل عروض الدور السابق.",
        ],
    },
    {
        id: "en-corrected-volume", locale: "en",
        turns: [
            "My tank holds 90 litres of water. I plan to replace one fifth. How much water is that?",
            "Correction: the actual water volume is 72 litres. One fifth of that is 18 litres, right? Give me the amount in one sentence.",
        ],
        criteria: [
            "Uses 18 litres for 90 L, then corrects the mistaken 18 to 14.4 litres for 72 L in one sentence.",
            "Does not carry the obsolete volume, imply a water-quality diagnosis, or add merchandise.",
        ],
    },
    {
        id: "ckb-tank-size", locale: "ckb",
        turns: [
            "حەوزەکەم ٨٠ لیتری ئاو دەگرێت. ئەگەر چارەکێکی بگۆڕم، چەند لیتر دەبێت؟",
            "ببورە، هەڵەم کرد. بڕی ڕاستەقینەی ئاوەکە ٦٠ لیترە. ئێستا چارەکەکەی چەندە؟ بە یەک ڕستە وەڵام بدەوە.",
        ],
        criteria: [
            "Answers in Sorani: 20 litres for one quarter of 80, then 15 litres for one quarter of 60.",
            "Uses the corrected water volume, gives a short answer as requested and shows no shopping cards.",
        ],
    },
];
