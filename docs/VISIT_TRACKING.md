# تتبع زيارة الزبون

كل حدث يحمل `visit_step` (رقم الخطوة) و`visit_seconds` و`page_type`، فترتيب أحداث `aq_sid` حسب `visit_step` يعطي قصة الزيارة كاملة.
قبل أي تحليل: استبعد `is_staff = true` (أجهزة فتحت لوحة الإدارة).

| السؤال | الحدث |
|---|---|
| منو شاف رسالة الإضافة وضغط "عرض السلة"؟ | `AddedMessage` (`shown` / `view_cart` / `closed`) |
| منو فتح السلة ومنين؟ | `CartOpen` (`entry`) |
| شاف شريط السلة بالموبايل؟ | `CartBarShown` |
| ضغط زر الشراء؟ وصل؟ | `CartCheckoutClick` (`entry`: `cart` أو `cart_bar`) ثم `InitiateCheckout`، والفشل `CartCheckoutNavFailed` |
| سد السلة بدون شراء؟ | `CartClose` (`seconds_open`) |
| فشلت الإضافة وليش؟ | `AddToCartFailed` (`reason`) |
| بأي خانة وقف؟ | `FormField`، `CheckoutFieldErrors`، `CheckoutLeft` (`filled_fields`، `last_step`) |
| مراجعة الطلب والدفع والشروط | `CheckoutFunnel` (`review_opened`، `payment_selected`، `terms_missing`، `back_to_edit`) |
| زر ما يسوي شي / ضغط معصب / زر معطل | `DeadTap` / `RageTap` / `DisabledTap` |
| الشاشة كبرت وحدها | `UnwantedZoom` |
| عطل، صورة مكسورة، بطء، انقطاع نت | `$exception`، `ImageBroken`، `ApiProblem`، `PageSpeed`، `ConnectionLost` |
| شكد قرأ ونزل | `PageLeave` (`visible_seconds`، `scroll_depth`) |

## ممنوع
- إرسال محتوى أي خانة. الأسماء التقنية فقط.
- نص أي زر من صفحة الشراء أو الحساب أو الفاتورة أو الإدارة.
- تسجيل فيديو لصفحات الإدارة والفواتير والحساب والطلبات.
- أي نص جديد بيه بيانات زبون لازم يحمل `data-private`.
