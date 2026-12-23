# NutriScan AI (`com.sam.nutriscan`)

An Android-first **Smart Label & Food Scanner, Macro/Micronutrient Tracker, and Adaptive Fitness Coach** inspired by MacroFactor, built with **React, Vite, Tailwind CSS, TypeScript, and Capacitor**.

## Core Architecture & Accuracy Rule
- **Zero-Hallucination Pipeline:** Vision AI (Gemini Interactions API with strict JSON `response_format`) identifies food items, cooking methods, and estimated weight in grams. Nutrition numbers are mapped to **USDA FoodData Central API**, **Open Food Facts API** (for barcodes), and a **built-in verified local dataset** (whole foods + Indian dishes like paneer bhurji, dal tadka, roti, rajma, chole, poha, idli, dosa).
- **Local-First & Offline-Ready:** Logs, weigh-ins, and check-ins persist immediately in LocalStorage via `src/services/storage/repository.ts` (Supabase-ready schema with `userId` & ISO timestamps). Profile, API keys, and settings are stored via `@capacitor/preferences`.
- **Instant Demo Mode:** Toggle **Mock / Demo Scan Mode** in Settings to test every scan flow (Strawberries, Chicken & Rice, Paneer Bhurji, Protein Bar, Instant Noodles, Plain Greek Yogurt, and Laundry Detergent non-edible safety detection) without needing an API key.

## Features
1. **Scan Tab (Dual Mode):**
   - **Food Photo Mode:** Quick Context Hint chips (`cooked in 1 tbsp oil`, `no sugar`, `boiled`, `1 cup`, etc.), per-item **inline portion sliders** that recalculate calories, macros, and micronutrients live before logging.
   - **Label / Barcode Mode:** Edibility & Safety Badge (`🟢 Edible & Nutrient-Dense`, `🟡 Edible (Moderation)`, `🔴 Caution / Allergen / High Additives`, `⛔ Non-Edible Product`), 1–10 health score, 1-sentence reason, additives/allergens/seed oils/sugar/sodium breakdown, and live **Open Food Facts barcode lookup**.
2. **Today Tab:** Adherence-neutral Calorie Ring (calm indigo when over target — no harsh red), Protein/Carbs/Fat/Fiber bars, expandable **14-Micronutrient Profile Panel** (Vitamins A, B12, C, D, E, K, Folate; Minerals Iron, Calcium, Magnesium, Zinc, Potassium, Sodium, Omega-3), meal-grouped daily logs with inline portion editor, delete, and Quick Add (local DB + live USDA search + manual macros).
3. **Coach Tab:** Analyzes missing calories/protein/fiber/micronutrients today and recommends whole foods & absorption-boosting combos (e.g., Iron + Vitamin C). **Strictly filters out saved dislikes/avoids** (with synonym blocking such as spinach → palak/saag) and boosts liked foods.
4. **Progress Tab:** Daily weigh-ins, **EMA Weight Trend Smoothing** chart (Recharts), daily calorie bar chart, and **Adaptive TDEE Weekly Check-In** with 1-tap updated macro targets.
5. **Settings Tab:** Gemini API key & model selector (`gemini-helium`, `gemini-3.5-flash-lite`, `gemini-4-neon`), optional USDA API key, Demo Scan Mode toggle, connection test, profile & goal editor, dietary/likes/dislikes editor, JSON backup export/import, sample data seeder, and Android APK reference info.

---

## Run Locally (Web Preview)
```bash
npm install
npm run dev
```

## Build for Android APK (Capacitor + Android Studio)

1. Build the production web bundle:
```bash
npm run build
```

2. Add the Android platform (first time only):
```bash
npx cap add android
```

3. Add the required permissions inside `android/app/src/main/AndroidManifest.xml` (inside `<manifest>`):
```xml
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />
<!-- Fallback for Android 12 and below -->
<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />
<uses-feature android:name="android.hardware.camera" android:required="false" />
```

4. Sync web build & plugins to Android:
```bash
npm run cap:sync
```

5. Open in Android Studio & generate APK:
```bash
npm run cap:android
```
In Android Studio: **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

## API Keys (Optional)
- **Gemini API:** Paste your key in **Settings → Gemini API Key** (disable Demo Scan Mode to call Gemini Vision live via `https://generativelanguage.googleapis.com/v1/interactions`).
- **USDA FoodData Central:** Uses `DEMO_KEY` automatically; paste your own free key from `https://fdc.nal.usda.gov/api-key-signup.html` for higher rate limits.
- **Open Food Facts Barcode Lookup:** Requires no API key.
