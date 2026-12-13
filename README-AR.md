# حاسبني — Android wrapper (Capacitor)

نقل ملف الويب الأصلي V7.5 إلى مشروع Android باستخدام Capacitor مع الحفاظ على ملف HTML كما هو.

- اسم التطبيق: حاسبني
- Android applicationId: `app.netlify.hasebni.twa`
- مصدر الواجهة: `www/index.html`

## البناء
شغّل GitHub Actions workflow باسم Hasebni Android Build. الناتج الحالي APK تجريبي Debug فقط.

## تنبيهات
هذا ليس إصدار Release صالحاً لتحديث Google Play. يلزم التوقيع بمفتاح الرفع الأصلي وإجراء اختبارات فعلية قبل النشر.
لا يوجد oauth.html ضمن الملفات المستلمة؛ يجب فحص Google OAuth والروابط العميقة.
يجب اختبار التخزين المحلي وPDF والطباعة والكاميرا والباركود والمشاركة وWhatsApp والنسخ الاحتياطي والاستعادة.
لا تحذف بيانات التطبيق الحالي قبل إنشاء نسخة احتياطية قابلة للاستعادة والتحقق منها.
