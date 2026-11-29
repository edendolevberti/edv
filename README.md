# Eden Dolev — האתר (edendolev.vercel.app)

אתר סטטי שנבנה מקובצי JSON. Vercel מריץ `npm run build` בכל push ומגיש את התיקייה `dist/`.

```
data/site.json            ← טקסטים: הירו, שירותים, מספרים, תהליך, עליי, ניסיון, יצירת קשר, רשתות חברתיות
data/projects.json        ← רשימת העבודות (הסדר בקובץ = הסדר באתר)
data/case-studies/<slug>.json ← עמוד הפרויקט של כל עבודה: צבעים, פונטים וטקסטים
data/testimonials.json    ← המלצות
data/faq.json             ← שאלות נפוצות
media/                    ← תמונות מקור (site/, projects/)
src/                      ← עיצוב: style.css, case.css, app.js, icons.mjs
build.mjs                 ← המחולל → dist/
tools/                    ← screenshot.mjs, analyze.mjs, serve.mjs
```

## עבודה מקומית
```bash
npm install
npm run build             # בודק את ה-JSON ובונה את dist/
node tools/serve.mjs      # תצוגה מקדימה ב-http://localhost:4321
```
העלאה לאוויר: `git push` ל-`main` (Vercel מעדכן לבד). ענף אחר = קישור תצוגה מקדימה.

## הוספת עבודה חדשה
1. מוסיפים פרויקט ל-`data/projects.json`:
   ```json
   { "slug": "my-client", "name": "My Client", "subtitle": "תחום", "type": "website",
     "url": "https://example.co.il/", "desktop": "projects/my-client-desktop.png",
     "mobile": "projects/my-client-mobile.png", "description": "...", "tags": ["אתר תדמית"] }
   ```
   - `type`: `website` (אתרי תדמית) או `store` (חנויות וקטלוגים).
   - `featured: true` — מופיע ראשון/בהירו. `hidden: true` — מוסתר בלי למחוק.
   - `slug` באותיות לטיניות קטנות ומקפים בלבד. זו גם הכתובת: `/work/<slug>/`.
2. מצלמים את האתר: `node tools/screenshot.mjs my-client` (צריך Chrome או Edge מותקנים).
3. מנתחים את האתר ומצלמים אותו לכל האורך: `node tools/analyze.mjs my-client`. הפקודה כותבת צבעים, פונטים ומבנה ל-`tools/analysis/my-client.json`.
4. יוצרים את `data/case-studies/my-client.json` (אפשר להעתיק קובץ קיים):
   - `theme` — הצבעים והפונטים של האתר עצמו (מתוך הניתוח). `fonts` הוא החלק של Google Fonts אחרי `css2?`.
   - `headline`, `intro`, `challenge`, `approach`, `meta`, `designNotes`, `ux`, `features`.

הבנייה עוצרת עם הודעה ברורה כשמשהו חסר (תמונה, קובץ עמוד פרויקט, שדה חובה).

## המלצות
ב-`data/testimonials.json`: מחליפים את `quote` בהמלצה האמיתית ומוחקים את `"placeholder": true`. כל עוד ההמלצה מסומנת כזמנית, היא מופיעה עם מסגרת מקווקוות ותגית "טקסט זמני", והבנייה מציגה אזהרה.


## תמונת השיתוף (וואטסאפ / פייסבוק)
התמונה שמופיעה כששולחים קישור לאתר: `media/site/og.jpg`. נוצרת עם `node tools/og.mjs` (לוגו ED זוהר על רקע כהה, שם ותיאור מתוך `data/site.json`). אחרי שינוי מריצים שוב, ואז build ו-push.

## תמונות ההירו
ב-`data/site.json` → `hero`: `desktopProject` (המסך הגדול) ו-`mobileProject` (הטלפון). שני השדות מקבלים slug של פרויקט מ-`projects.json`.
