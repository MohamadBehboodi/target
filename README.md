# تارگت (Target) — Personal KPI & Goal Gap Engine

موتور کراس‌پلتفرم، داینامیک و آفلاین‌محور تعریف، پایش روزانه و تحلیل شکاف اهداف شخصی.

## وضعیت فعلی: فاز ۲ (هسته داده، تقویم و موتور ارزیابی)
- **فاز ۱ (تکمیل‌شده):** اسکفولدینگ React 18 + TypeScript Strict + Vite 5 + Tailwind RTL/LTR + فونت لوکال Vazirmatn + Zustand + Dexie IndexedDB + ناوبری ریسپانسیو
- **فاز ۲ (تکمیل‌شده):**
  - مدل‌های داده کامل (`src/core/types/`) و الگوی Repository روی Dexie (`src/core/storage/repositories.ts`)
  - موتور تقویم دوگانه شمسی/میلادی (`src/core/calendar/`) با محاسبه‌گر دقیق بازه‌های روزانه، هفتگی (شنبه تا جمعه)، ماهانه و سفارشی + قوانین روز هفته
  - پارسر و ارزیاب ریاضی کاملاً ایزوله و ایمن بدون `eval()` (`src/core/engine/formulaEvaluator.ts`)
  - موتور ارزیابی خالص و تحلیل شکاف برای هر ۸ نوع پارامتر + امتیاز وزن‌دار هدف (`src/core/engine/evaluator.ts`)
  - قالب آماده «سبک زندگی سالم» و لودر/اکسپورتر عمومی قالب‌ها (`src/core/seeds/`)
  - مجموعه کامل تست‌های واحد Vitest (شامل تست Repositoryها با `fake-indexeddb`)

## اجرای پروژه در سیستم لوکال
```bash
npm install
npm run typecheck
npm run test
npm run dev
```
