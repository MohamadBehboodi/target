# تارگت (Target) — Personal KPI & Goal Gap Engine

موتور کراس‌پلتفرم، داینامیک و آفلاین‌محور تعریف، پایش روزانه و تحلیل شکاف اهداف شخصی.

## وضعیت فعلی: فاز ۱ (اسکفولدینگ و زیرساخت)
- React 18 + TypeScript (Strict Mode) + Vite 5
- Tailwind CSS با کلاس‌های منطقی (RTL / LTR) و فونت لوکال `Vazirmatn`
- مدیریت وضعیت با Zustand (`persist`)
- دیتابیس آفلاین IndexedDB با Dexie.js (`TargetPersonalKPIDB`)
- چندزبانگی (فارسی / انگلیسی) با `i18next`
- تم تاریک (Slate 950)، روشن و خودکار سیستم
- چیدمان ریسپانسیو (Sidebar جمع‌شونده در دسکتاپ + BottomNav و FAB در موبایل)
- لایه انتزاع پلتفرم (`platformBridge.ts`)

## پیش‌نیازها
- **Node.js** نسخه 18.18+ یا 20 LTS
- **npm** نسخه 9+ (همراه Node.js نصب می‌شود)
- **Git**

## اجرای پروژه در سیستم لوکال
```bash
npm install
npm run dev
```

## بررسی کیفیت کد و تست‌ها
```bash
npm run typecheck
npm run test
npm run build
```
