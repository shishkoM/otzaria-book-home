# דף הבית לאוצריא (book-home)

תוסף דף בית משודרג לתוכנת אוצריא.

**גרסה:** 0.1.6 (beta)

**גרסת אוצריא מינימלית:** 0.9.98

## התקנה

הורידו את [`book-home-0.1.6.otzplugin`](book-home-0.1.6.otzplugin) והתקינו דרך מנגנון התוספים של אוצריא.

## פיתוח

קובצי המקור נמצאים בתיקייה הראשית. התוסף נשאר JavaScript רגיל, והחבילה מכילה את כל קובצי הריצה המקומיים. אין צורך ב־Node, ב־Python או בהורדת ספריות כדי להשתמש בתוסף.

לבדיקות פיתוח נדרשים Node 20 ומעלה ו־Python 3.9 ומעלה:

```sh
npm ci --ignore-scripts
npm run check
npm test
npm run measure:selection
npm run measure:runtime
npm run package
npm run verify:package
```

`scripts/package.py` אורז רק את רשימת קובצי הריצה המפורשת, בודק התאמה בין שם החבילה לגרסה שב־manifest, ומשווה כל קובץ בארכיון למקור. קובצי בדיקות, תיעוד ותלויות פיתוח אינם נכללים. באותה סביבת Python/zlib, בנייה חוזרת מפיקה אותם bytes ו־SHA-256. המקורות נשלחים ללא minification ולכן אינם מצריכים source maps.

לבדיקת דפדפן ייעודית:

```sh
npx playwright install chromium
npm run test:browser
npm run test:browser -- --package book-home-0.1.6.otzplugin --stress
```

אפשר להגדיר `CHROMIUM_PATH` לקובץ הפעלה קיים. הפקודה מפעילה את ארבע בדיקות הדפדפן: תרגום ואבחון, עורך, אתחול/ספרייה/תמונות וחיפוש. `--package` מאמת ופורס חבילה זמנית כדי להריץ את אותן בדיקות על הקבצים הארוזים; `--stress` כולל כרטיס של 200 ספרים ו־100 כללים. `HEAP_SNAPSHOTS=1` שומר צילומי heap בתיקיית `artifacts/` במהלך מבחן 50 מחזורי יצירה/הסרה באנגלית. בדיקות אלו נפרדות מבדיקות הרגרסיה הקטנות ואינן מחליפות בדיקה באוצריא וב־WebView2.

## בדיקות ביצועים

[פרוטוקול מדידה](docs/performance.md) מפרט את מצב האבחון, התקציבים, המדידה החוזרת וגבולות הראיות. [מעקב אחר Issue #1](docs/issue-1-verification.md) מרכז את ההחלטות ואת הבדיקות הנדרשות לכל סעיף.
