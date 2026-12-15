# بطاقة لاكاس الذكية للزبائن (QR + NFC + Google Sheets + Wallet)

مشروع متكامل لوضع **بطاقة ذكية عند لاكاس (الكاشير)**؛ عند مسح كود QR أو تمرير الهاتف على شريحة NFC تفتح للزبون شاشة أنيقة لتسجيل **الاسم ورقم الهاتف**، وتُحفظ بياناته مباشرة في **Google Sheets**، وتظهر له **بطاقة ولاء رقمية** جاهزة للإضافة إلى **Apple Wallet** و **Google Wallet**.

## المميزات الأساسية
- **يعمل فوراً على أندرويد وآيفون** بدون الحاجة لتثبيت أي تطبيق مسبقاً.
- **ربط مباشر مع Google Sheets** عبر Google Apps Script ([google-sheets/Code.gs](google-sheets/Code.gs)) مع منع تكرار نفس رقم الهاتف تلقائياً.
- **دعم Apple Wallet (`.pkpass`)** للآيفون عبر `passkit-generator` في [src/services/appleWallet.js](src/services/appleWallet.js).
- **دعم Google Wallet** للأندرويد عبر JWT الموقّع في [src/services/googleWallet.js](src/services/googleWallet.js).
- **خيار بديل فوري (يعمل بدون شهادات)**: حفظ البطاقة على الشاشة الرئيسية (PWA) + تحميل بطاقة اتصال المحل (`vCard .vcf`) بضغطة زر.
- **استوديو بطاقة لاكاس (`/studio`)**: تصميم جاهز للطباعة (ستاند طاولة أو بطاقة NFC) مع تحميل QR Code ودليل برمجة شريحة NFC.

---

## التشغيل المحلي السريع

1. انسخ ملف الإعدادات:
   ```powershell
   Copy-Item .env.example .env
   ```
2. عدّل اسم المحل ورقم الهاتف والواتساب داخل `.env`.
3. شغّل الخادم:
   ```powershell
   npm start
   ```
4. افتح المتصفح:
   - شاشة الزبون: `http://localhost:3000`
   - استوديو الطباعة و QR/NFC: `http://localhost:3000/studio`

---

## ربط Google Sheets (دقيقتان)

1. أنشئ جدول **Google Sheets** جديد في حسابك.
2. من القائمة العلوية اختر: **Extensions > Apps Script**.
3. انسخ محتوى الملف `google-sheets/Code.gs` بالكامل والصقه في المحرر ثم احفظ.
4. اضغط **Deploy > New deployment** واختر **Web app**:
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
5. انسخ رابط الـ Web App وضعه في `.env` أمام:
   ```env
   GOOGLE_SHEETS_WEBHOOK_URL=https://script.google.com/macros/s/XXXX/exec
   ```
6. بمجرد وضع الرابط، أي زبون يسجل عند لاكاس سيظهر اسمه ورقمه فوراً في ورقة **"الزبائن"** داخل Google Sheets.

---

## تفعيل محفظة الهاتف الرسمية (اختياري / للمرحلة الإنتاجية)

> **ملاحظة تقنية مهمة**: نظاما iOS و Android لا يسمحان بإضافة بطاقات إلى Apple Wallet أو Google Wallet بدون مفاتيح مطور رسمية معتمدة. وحتى قبل تفعيل المفاتيح، يوفر المشروع البطاقة الرقمية + التثبيت على الشاشة الرئيسية + حفظ جهة الاتصال `.vcf`.

### 1) لتفعيل Apple Wallet (آيفون):
- تحتاج حساب **Apple Developer** وإنشاء **Pass Type ID** وشهادة `.pem` مع شهادة Apple WWDR.
- ضع الملفات في مجلد `certs/` واملأ المتغيرات في `.env`:
  `APPLE_PASS_TYPE_ID`, `APPLE_TEAM_ID`, `APPLE_WWDR_CERT_PATH`, `APPLE_SIGNER_CERT_PATH`, `APPLE_SIGNER_KEY_PATH`.

### 2) لتفعيل Google Wallet (أندرويد):
- فعّل **Google Wallet API** في Google Cloud وأنشئ **Service Account** مع مفتاح JSON.
- احصل على **Issuer ID** من Google Pay & Wallet Console.
- ضع القيم في `.env`:
  `GOOGLE_WALLET_ISSUER_ID`, `GOOGLE_WALLET_SA_JSON_PATH`.

---

## النشر على الإنترنت وربطه ببطاقة لاكاس (QR + NFC)

1. ارفع المشروع على استضافة تدعم Node.js مثل **Render** أو **Railway** أو **Fly.io** (ستحصل على رابط HTTPS مثل `https://my-shop.onrender.com`).
2. ضع هذا الرابط في `BASE_URL` داخل إعدادات الاستضافة.
3. افتح `https://my-shop.onrender.com/studio` لطباعة بطاقة لاكاس وتحميل كود QR.
4. اكتب نفس الرابط على شريحة NFC (`NTAG213` أو `NTAG215`) باستخدام تطبيق **NFC Tools** المجاني.
