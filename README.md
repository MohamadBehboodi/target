# تارگت (Target) — نسخه ۱.۰
**موتور کراس‌پلتفرم، داینامیک و آفلاین‌محور تعریف، پایش روزانه و تحلیل شکاف اهداف شخصی (Personal KPI & Goal Gap Engine)**

---

## ویژگی‌های کلیدی نسخه ۱.۰
* **معماری ۱۰۰٪ اسکیما‌محور (Zero Hardcoded Metrics):** تعریف نامحدود موضوعات/اهداف و پشتیبانی بومی از هر ۸ الگوی پارامتر (`numeric_min`، `numeric_max` با زیرسقف `subLimits`، `numeric_range`، `whitelist`، `blacklist`، `composite_checklist`، `boolean` و `formula` ایمن بدون `eval()`).
* **اولویت بومی با فارسی (RTL) و تقویم شمسی:** فونت آفلاین `Vazirmatn`، چیدمان منطقی RTL/LTR، تقویم دوگانه شمسی/میلادی با ذخیره کلید ISO میلادی در دیتابیس، و تم تاریک (Slate 950) / روشن / خودکار.
* **فرم‌ساز خودکار زیر ۴۵ ثانیه:** نوار تاریخ ۷ روزه شمسی/میلادی، ویجت‌های سریع `+/-`، اسلایدر، چیپ‌های Whitelist/Blacklist، قوانین روز هفته (مانند ناهار پنج‌شنبه و جمعه) و ذخیره آنی در IndexedDB.
* **داشبورد تحلیلی و تحلیل شکاف:** نمودار عقربه‌ای، کارت‌های KPI، پنل دقیق کسری/سهمیه/موارد خارج از لیست، نمودارهای Recharts (روند، رادار، انحراف از استاندارد)، نقشه حرارتی ۸ هفته‌ای و صفحه Drill-down هر پارامتر.
* **بکاپ، اکسل و اعلان‌ها:** Export/Import کامل دیتابیس (JSON با دو حالت جایگزینی و ادغام)، خروجی CSV سازگار با اکسل فارسی (UTF-8 BOM) و یادآور روزانه از طریق `platformBridge.ts`.
* **کدبیس واحد برای ۵ پلتفرم:** Web/PWA (شامل نصب آفلاین روی آیفون)، Android (APK/AAB)، iOS (IPA)، Windows (EXE/MSI) و macOS (DMG).

---

## اجرای لوکال و بررسی تست‌ها
```bash
npm install
npm run typecheck
npm run test
npm run dev
```

---

## راهنمای دقیق بیلد و انتشار روی ۵ پلتفرم

### ۱. نسخه وب و PWA (بهترین راه برای نصب مستقیم روی آیفون و دسکتاپ)
```bash
npm run build
npm run preview
```
پوشه `dist/` یک PWA کاملاً آفلاین (دارای Service Worker، Manifest و فونت لوکال `Vazirmatn`) است.
* **انتشار رایگان آنلاین:** پوشه پروژه را به **Vercel**، **Cloudflare Pages** یا **GitHub Pages** متصل کنید (Build Command: `npm run build`، Output Directory: `dist`).
* **نصب روی آیفون دوستان (بدون اکانت پولی اپل):** لینک سایت را در **Safari** باز کرده، دکمه **Share** را بزنید و گزینه **Add to Home Screen** را انتخاب کنید.

---

### ۲. خروجی اندروید (APK / AAB) با Capacitor
**پیش‌نیازها:** نصب **Android Studio** و **JDK 17+**.

۱. نصب پکیج‌های Capacitor و پلاگین‌های بومی (فقط بار اول):
```bash
npm install @capacitor/core @capacitor/filesystem @capacitor/share @capacitor/local-notifications @capacitor/haptics
npm install -D @capacitor/cli @capacitor/android
```
۲. ساخت پوشه پروژه اندروید (فقط بار اول):
```bash
npm run build
npx cap add android
```
۳. همگام‌سازی کد وب با پروژه اندروید و باز کردن در Android Studio:
```bash
npm run cap:sync
npm run cap:android
```
۴. در **Android Studio** از منوی بالا مسیر زیر را برای ساخت فایل نصبی انتخاب کنید:
`Build → Build Bundle(s) / APK(s) → Build APK(s)`
فایل نهایی در مسیر `android/app/build/outputs/apk/` ساخته می‌شود و قابل ارسال مستقیم در تلگرام/واتساپ است.

---

### ۳. خروجی آیفون (IPA / TestFlight) با Capacitor
**پیش‌نیازها:** سیستم **macOS** با **Xcode** و **CocoaPods**.

```bash
npm install @capacitor/core @capacitor/filesystem @capacitor/share @capacitor/local-notifications @capacitor/haptics
npm install -D @capacitor/cli @capacitor/ios
npm run build
npx cap add ios
npm run cap:sync
npm run cap:ios
```
در Xcode تیم توسعه‌دهنده (Signing & Capabilities) را تنظیم کرده و از مسیر `Product → Archive` خروجی TestFlight یا App Store بگیرید.

---

### ۴. خروجی ویندوز (EXE / MSI) با Tauri v2
پیکربندی کامل Rust و قابلیت‌های Tauri v2 در پوشه `src-tauri/` آماده است.

**پیش‌نیازها روی ویندوز:**
1. نصب **Rust** از `https://rustup.rs`
2. نصب **Microsoft C++ Build Tools** (بخش Desktop development with C++)
3. نصب بودن **WebView2** (در ویندوز ۱۰/۱۱ معمولاً به صورت پیش‌فرض نصب است)

**دستورات نصب CLI و ساخت نصاب ویندوز:**
```bash
npm install -D @tauri-apps/cli@^2
# اجرای محیط توسعه دسکتاپ:
npm run tauri:dev
# ساخت فایل نصاب نهایی (.exe و .msi):
npm run tauri:build
```
فایل‌های نصبی سبک (معمولاً زیر ۱۵ مگابایت) در مسیر زیر تولید می‌شوند:
* `src-tauri/target/release/bundle/msi/`
* `src-tauri/target/release/bundle/nsis/`

---

### ۵. خروجی مک (DMG / APP) با Tauri v2
**پیش‌نیازها روی macOS:** نصب **Xcode Command Line Tools** (`xcode-select --install`) و **Rust** (`https://rustup.rs`).

```bash
npm install -D @tauri-apps/cli@^2
npm run tauri:build
```
فایل نصبی نهایی در مسیر `src-tauri/target/release/bundle/dmg/` تولید می‌شود.
