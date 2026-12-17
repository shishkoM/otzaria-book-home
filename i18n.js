(() => {
  'use strict';

  // UI-only translations. Torah/book/plugin/card names and user content are
  // intentionally not translated unless the surrounding UI phrase is known.
  const EN = {
    "נמצאו שתי גרסאות שונות של הכרטיסים. אפשר לבדוק ולשלב אותן.": "Two different versions of your cards were found. You can review and combine them.",
    "לא ניתן לאמת את העותק האחרון של הכרטיסים. יש לנסות שוב לפני שמירה או ייצוא.": "Could not verify the latest copy of your cards. Retry before saving or exporting.",
    "בדיקת העותקים": "Review copies",
    "בדיקת עותקי הכרטיסים": "Review card copies",
    "אישור ושמירה": "Confirm and save",
    "הכרטיסים נשמרו. אפשר לשמור ולייצא כרגיל.": "Cards saved. You can now save and export as usual.",
    "הכרטיסים וסל המחזור מאוצריא יישמרו בסדר הקיים. גרסאות מקומיות שונות של אותו כרטיס יתווספו כעותקים נפרדים.": "The Otzaria cards and recycle bin will keep their order. Different local versions of the same card will be added as separate copies.",
    "אוצריא": "Otzaria",
    "גיבוי מקומי": "Local backup",
    "תוספות מהגיבוי המקומי": "Additions from the local backup",
    "לא ניתן לאמת את הכרטיסים העדכניים. לא נוצר גיבוי. יש לרענן ולנסות שוב.": "Could not verify the latest cards. No backup was created. Refresh and try again.",
    "עותק כרטיסים פגום. המידע חלקי והשמירה נעולה.": "A card copy is damaged. The view is partial and saving is disabled.",
    "קריאת הכרטיסים נכשלה. המידע עשוי להיות חלקי והשמירה נעולה.": "Could not read cards. Some data may be missing. Saving is disabled.",
    "הכרטיסים השתנו בדף בית אחר. יש לרענן לפני השמירה.": "Cards have changed on another home page. Refresh before saving.",
    "הכרטיסים נשמרו באוצריא. הגיבוי המקומי נכשל.": "Cards saved in Otzaria. Local backup failed.",
    "הכרטיסים השתנו בדף בית אחר. הטיוטה נשארה בעורך.": "Cards changed on another home page. Your draft is still in the editor.",
    "רענן כרטיסים ושמור את הטיוטה בעורך": "Refresh cards and keep my draft",
    "ערוך כעותק חדש": "Edit as a new copy",
    "הכרטיס המקורי השתנה. אפשר לערוך את הטיוטה כעותק.": "The original card has changed. You can edit your draft as a copy.",
    "הטיוטה נשארה בעורך. אפשר לשמור כעת.": "Your draft is still in the editor. You can save it now.",
    "ביטול מחיקה": "Undo deletion",
    "שחזור כרטיס מסל המחזור…": "Restore a card from the recycle bin…",
    "העבר לסל המחזור": "Move to recycle bin",
    "הועבר לסל המחזור": "Moved to recycle bin",
    "העברה לסל המחזור": "Move to recycle bin",
    "להעביר את הכרטיס לסל המחזור?": "Move this card to the recycle bin?",
    "אפשר לשחזר דרך הפלוס של הכרטיסים שלי.": "Use the plus under My cards to restore it.",
    "אפשר להעביר את הכרטיס לסל המחזור או להמשיך בעריכה.": "Move this card to the recycle bin or keep editing.",
    "מספר הכרטיסים שיימחקו לצמיתות": "Cards to permanently delete",
    "סל המחזור": "Recycle bin",
    "ריקון סל המחזור": "Empty recycle bin",
    "מחיקה לצמיתות": "Delete permanently",
    "שחזור": "Restore",
    "שחזר כעותק": "Restore as a copy",
    "כרטיס עם מזהה זה כבר קיים": "A card with this ID already exists",
    "הכרטיס שוחזר.": "Card restored.",
    "הכרטיס שוחזר ככרטיס מוסתר.": "Card restored as hidden.",
    "השחזור נכשל. יש לבדוק את סל המחזור.": "Restore failed. Check the recycle bin.",
    "העברה לסל המחזור נכשלה.": "Could not move the card to the recycle bin.",
    "עותק": "Copy",
    "הכרטיסים השתנו. הרשימה רועננה, יש לבדוק שוב.": "Cards changed. Review the refreshed list.",
    "הפעולה נכשלה. יש לבדוק את הקובץ ואת הרשאות השמירה ולנסות שוב.": "Operation failed. Check your file and permissions, then try again.",
    "גיבוי וייבוא כרטיסים…": "Back up or import cards…",
    "גיבוי וייבוא כרטיסים": "Back up or import cards",
    "ייצוא כרטיסים": "Export cards",
    "ייבוא כרטיסים": "Import cards",
    "תצוגה מקדימה לפני ייבוא": "Preview import",
    "ייבוא": "Import",
    "אין כרטיסים חדשים לייבוא.": "No new cards to import.",
    "כרטיסים פעילים": "Active cards",
    "ייבוא הכרטיסים הושלם.": "Cards imported.",
    "תוספות": "Additions",
    "מתוכן התנגשויות שיישמרו כעותק": "Conflicts saved as copies",
    "הגיבוי כולל כרטיסים מוסתרים, מיקומי קריאה ונתיבי ספרים. יש לשמור אותו במקום פרטי.": "The backup includes hidden cards, reading positions and book paths. Keep it private.",
    "איסוף מקורות": "Collect sources",
    "ביטול איסוף": "Cancel selection",
    "בחר מקור": "Select source",
    "הסר מהבחירה": "Remove selection",
    "מקורות שנבחרו": "Sources selected",
    "הבחירה הגיעה למגבלת הכרטיס.": "This selection exceeds the card limits.",
    "מקורות חדשים בעורך": "New sources in the editor",
    "עוד לפני": "More before",
    "עוד אחרי": "More after",
    "העתק עם הקשר": "Copy with context",
    "המשך סריקה": "Continue scanning",
    "נסרקו": "Scanned",
    "דולגו": "Skipped",
    "נותרו": "Remaining",
    "ספרים חסרי זיהוי או מעל מגבלת הגודל לא נסרקו.": "Books without an ID or over the size limit were skipped.",
    "הסריקה הגיעה למגבלת התוצאות.": "The scan reached the result limit.",
    "אוצריא לא אישרה לדף הבית לטפל בלחיצות על הפלוס. ההעדפה לא השתנתה.": "Otzaria did not grant control of the + button to Home. Your preference has not changed.",
    "חפש בכרטיס זה": "Search this card",
    "חפש בדף הבית באותו סינון": "Search here with the same filters",
    "הכרטיסים השתנו בדף בית אחר. יש לפתוח מחדש את דף הבית כדי לרענן את הסינון.": "Cards changed in another tab. Reopen the home page to refresh the filter.",
    "מקור בתוצאה המאוחדת": "Source in grouped result",
    "הוסף לכרטיס": "Add to card",
    "הרחב הקשר": "Expand context",
    "צמצם הקשר": "Collapse context",
    "טוען את ההקשר…": "Loading context…",
    "אין הקשר מאומת למיקום הזה.": "No verified context for this location.",
    "ההקשר זמין לשורות טקסט מזוהות בלבד.": "Context is available only for identified text lines.",
    "ההעתקה כוללת רק את הקטע הנבחר ואת מקורו.": "Copy includes only the selected excerpt and its source.",
    "אין קטעים סמוכים זמינים.": "No adjacent sections available.",
    "אין זיהוי ודאי של הספר והמיקום להוספה לכרטיס.": "Cannot verify the book and position for this card.",
    "השמירה הושלמה.": "Card saved.",
    "הכרטיס נשמר בגיבוי המקומי בלבד.": "Card saved to the local backup only.",
    "הכרטיסים השתנו בדף בית אחר. יש לפתוח מחדש את דף הבית לפני השמירה.": "Cards changed in another tab. Reopen the home page before saving.",
    "נסה שוב": "Try again",
    "לא ניתן לאמת את המהדורה. יש לבדוק את מזהי הספרים בכרטיס.": "Could not verify this edition. Check the book IDs in the card.",
    "בדיקת מהדורות": "Verify editions",
    "שמור שינויים מאומתים": "Save verified changes",
    "זהות מאומתת": "Verified",
    "נמצא עדכון תואם": "Matching update found",
    "לא אומת. ללא בחירה הספר יישאר כפי שהוא.": "Unverified. No change unless you select an edition.",
    "בחירת מהדורה": "Choose edition",
    "לא נמצאה מהדורה מתאימה": "No matching edition found",
    "השאר ללא שינוי": "Leave unchanged",
    "המהדורה תוחל בשמירה. המיקומים יישמרו.": "The edition will change when saved. Positions will be preserved.",
    "טעינת המהדורות נכשלה": "Could not load editions",
    "הכרטיס השתנה. יש לבדוק את המהדורות מחדש.": "This card changed. Check editions again.",
    'חיפושים והיקפים שמורים':'Saved searches and scopes',
    'שם לשמירה':'Name',
    'שמור חיפוש':'Save search',
    'שמור היקף':'Save scope',
    'חיפוש כולל את המילים, החלופות וההגדרות. היקף מחיל רק את בחירת הספרים והמסננים על חיפוש אחר.':'Save a search with its words, alternatives and settings, or reuse just the books and filters as a scope.',
    'אוצריא מחפשת בכל סדר במרווח שנבחר. בשילובים הדורשים חישוב מקומי אפשר לחפש עד ארבע מילים.':'Otzaria searches in any order within the chosen distance. Local fallback supports up to four words.',
    'חפש עכשיו':'Search now',
    'עצור חיפוש':'Stop search',
    'חזרה לכל התוצאות':'All results',
    'תוצאות לפי ספר':'Results by book',
    'העתק עמוד':'Copy page',
    'סינון הספרים שנמצאו':'Filter matching books',
    'מעבר לעמוד':'Go to page',
    'מספר עמוד':'Page number',
    'עבור':'Go',
    'מקומות נוספים בתוצאה זו':'Other locations for this result',
    'פתח בספר':'Open in book',
    'העתק עם מקור':'Copy with source',
    'הקודם':'Previous',
    'הבא':'Next',
    'טעינת החיפושים השמורים נכשלה.':'Could not load saved searches.',
    'אין מספיק מקום לשמירה. אפשר למחוק חיפוש שמור ישן.':'No space left. Delete an old saved search.',
    'השמירה נכשלה. נסה שוב.':'Could not save. Try again.',
    'בחר ספרים או מסננים לשמירת היקף.':'Choose books or filters before saving a scope.',
    'נא להזין שם לשמירה.':'Enter a name.',
    'השם כבר קיים. בחר שם אחר.':'This name is taken. Choose a different one.',
    'אין עדיין חיפושים או היקפים שמורים.':'No saved searches or scopes yet.',
    'היקף':'Scope',
    'מחק מהשמורים':'Remove from saved items',
    'אישור מחיקה':'Confirm deletion',
    'לחץ שוב לאישור מחיקה.':'Click again to confirm deletion.',
    'החיפוש נעצר. מוצגות תוצאות חלקיות.':'Search stopped. Showing partial results.',
    'החיפוש נעצר.':'Search stopped.',
    'סופר תוצאות לפי ספר…':'Counting matches by book…',
    'הספרייה השתנתה. יש להריץ שוב את החיפוש.':'The library changed. Search again.',
    'אוצריא לא החזירה ספירה לפי ספר.':'Otzaria returned no book counts.',
    'הספירה חלקית.':'Partial counts.',
    'לא ניתן לקבל כעת ספירה לפי ספר.':'Could not get book counts.',
    'החיפוש בספר נכשל. ניתן לחזור לכל התוצאות.':'Could not search this book. Return to all results.',
    'הספירה נעצרה.':'Counting stopped.',
    'לא נמצאו ספרים תואמים.':'No matching books.',
    'התצוגה המקדימה מוגבלת בספר זה.':'Preview restricted for this book.',
    'אין תצוגה מקדימה. ניתן לפתוח את המקור.':'Preview unavailable. Open the source to read it.',
    'הועתק ללוח':'Copied',
    'ההעתקה ללוח לא זמינה.':'Clipboard access is unavailable.',
    'תצוגה מקדימה ומקורות':'Preview and sources',
    'לפי ההגדרות הכלליות':'Use global settings',
    'הגדרות דף הבית':'Home settings',
    'כרטיסיות':'Tabs',
    'פתח דף בית חדש בכל לחיצה על הפלוס':'Open a new home tab with each click on +',
    'בכיבוי, הפלוס של אוצריא יחזור לדף הבית הפתוח.':'When off, the Otzaria + button returns to the existing home tab.',
    'פתיחת כמה דפי בית זמינה מאוצריא 0.9.99.':'Multiple home tabs require Otzaria 0.9.99 or later.',
    'סגור את דף הבית לאחר פתיחת תוכן':'Close the home tab after opening content',
    'רק הכרטיסייה שממנה נפתח ספר, כרטיס או תוסף תיסגר.':'Only the tab that opened the book, card or plugin will close.',
    'חיפוש':'Search',
    'העבר חיפוש בתוכן ישירות לאוצריא':'Send content searches directly to Otzaria',
    'לחיצה על Enter או על זכוכית המגדלת תפתח את החיפוש באוצריא. איתור ספר יישאר בדף הבית.':'Enter or the magnifying glass opens Otzaria search. Find a book stays on the home page.',
    'תוספים':'Plugins',
    'הצג את כל התוספים':'Show all plugins',
    'בכיבוי, אפשר לבחור אילו תוספים להסתיר. הבחירות הקודמות יישמרו.':'Turn off to choose which plugins to hide. Your previous choices are kept.',
    'הצג את סמלי החנות':'Show Store icons',
    'סמלי התוספים הרגילים אינם זמינים':'Standard plugin icons are unavailable',
    'סמלים שמורים יוצגו גם ללא חיבור ויתעדכנו כשיש תמונה חדשה.':'Saved icons are available offline and update when a new image is available.',
    'יש לאפשר לתוסף גישה לרשת באוצריא כדי לטעון את סמלי החנות.':'Allow network access for this plugin in Otzaria to load Store icons.',
    'השינויים נשמרים אוטומטית':'Changes are saved automatically',
    'שומר שינויים…':'Saving changes…',
    'לא ניתן לשמור את השינוי. ההגדרה הקודמת נשמרה.':'Could not save this change. The previous setting is still in effect.',
    'טעינת ההגדרות נכשלה. יש לפתוח את ההגדרות מחדש.':'Could not load preferences. Reopen home settings to retry.',

    'דף הבית':'Home','דף בית חדש':'New home tab','פתח דף בית נוסף':'Open another home tab','לא ניתן לפתוח דף בית נוסף. יש לבדוק את תמיכת גרסת אוצריא במופעים מרובים.':'Could not open another home tab. Check whether your Otzaria version supports multiple instances.','איתור ספר':'Find a book','כולל ספרים אישיים':'Include personal books','חיפוש באוצריא':'Search in Otzaria','פתח את החיפוש המובנה של אוצריא':'Open Otzaria’s built-in search','חיפוש בתוך הספרים':'Search in books','חפש בתוך הספרים':'Search in books',
    'כרטיסי לימוד חכמים עם חיפוש, תוכן עניינים, גיבוי, תיקון קישורים':'Smart study cards with search, a table of contents, backup and link repair',
    'התוספים שלי':'My plugins','תוספים מותקנים':'Installed plugins','הכרטיסים שלי':'My cards','כרטיסים שמורים':'Saved cards',
    'ספרים שנסגרו':'Closed books','היסטוריית ספרים שנסגרו':'Closed-book history','פתיחה מחדש במקום האחרון':'Reopen at last position',
    'רענון':'Refresh','רענון הספרים שנסגרו':'Refresh closed books','היסטוריית חיפושים':'Search history','הגדרות חיפוש':'Search settings',
    'נקה את החיפוש':'Clear search','תוצאות חיפוש':'Search results','תוצאות חיפוש בתוכן':'Content-search results','תוצאות סינון':'Filter results',
    'סינון לפי ספר או מחבר':'Filter by book or author','ללא סינון':'No filtering','חיפוש ספר או מחבר':'Search book or author','סוג החיפוש':'Search mode','כל התקופות':'All eras','כל התקופות (ללא סינון)':'All eras (no filtering)','בחר תקופה נוספת…':'Choose another era…','כל התקופות (ללא סינון)':'All eras (no filtering)','חיפוש בספרי כרטיס':'Search in card books','ללא סינון לפי כרטיס':'No card filter',
    'כל המילים':'All words','מילה אחת לפחות':'At least one word','רוב המילים':'Most words','לפחות מספר מילים':'At least N words',
    'רלוונטיות':'Relevance','סדר הספרייה':'Library order','סדר הדורות':'Generation order','באותה פסקה':'Same paragraph','לפי סעיף':'Same section',
    'תחת אותה כותרת':'Under the same heading','טקסט זהה':'Exact text','מילים חלופיות':'Alternative words','מרווח בין מילים':'Word spacing',
    'מרחק חיפוש מקורב':'Fuzzy distance','מרווח בשלילה':'Negative spacing','מרחק בשלילה':'Negative distance','מחבר':'Author','קטגוריה':'Category',
    'הוסף כרטיס':'Add card','יצירת כרטיס חדש':'Create new card','יצירת כרטיס מהספרים הפתוחים':'Create card from open books','הצגת כרטיס מוסתר':'Show hidden card','הצגת כרטיס מוסתר…':'Show hidden card…','בחר כרטיס להצגה בדף הבית':'Choose a card to show on the home page','סמן כרטיס אחד או יותר להצגה בדף הבית':'Select one or more cards to show on the home page','הצג בדף הבית':'Show on home page','הצג מסומנים בדף הבית':'Show selected on home page','אין כרטיסים מוסתרים.':'There are no hidden cards.',
    'עריכת כרטיס':'Edit card','כרטיס חדש':'New card','שם הכרטיס':'Card name','הקלד שם כרטיס…':'Enter card name…','שמור':'Save','ביטול':'Cancel','סגור':'Close',
    'אישור':'OK','המשך בעריכה':'Continue editing','חזור לטיוטה הקודמת':'Restore previous draft','חזרה לברירת מחדל':'Reset to default','פירוט תוצאות לפי ספר':'Results by book','טען תוצאות נוספות':'Load more results','העמוד הבא':'Next page','העמוד הקודם':'Previous page',
    'הוסף ספר':'Add book','חפש ספר':'Search book','הוספת ספר לפי שם':'Add book by name','הוסף מהקישורים':'Add from links',
    'הוסף מיקום נוסף לאותו ספר':'Add another position for this book','הספרים בכרטיס':'Books in card','הכרטיס ריק':'The card is empty',
    'העבר למעלה':'Move up','העבר למטה':'Move down','העבר את הספר למעלה':'Move book up','העבר את הספר למטה':'Move book down',
    'שינוי סדר הספר':'Reorder book','גרור לשינוי הסדר':'Drag to reorder','פעולות':'Actions','עריכת הכרטיס':'Edit card',
    'פתח ספרים נבחרים':'Open selected books','עדכן מהמיקומים הנוכחיים':'Update from current positions','בדוק והשלם מזהי ספרים':'Repair book identifiers',
    'העתק את רשימת הספרים':'Copy book list','הסתרה מדף הבית':'Hide from home page','הכרטיס יהיה זמין רק עבור בחירת ספרים לחיפוש':'The card will be available only for choosing books to search','מחק כרטיס':'Delete card','מחק את הכרטיס':'Delete card',
    'פתח נבחרים':'Open selected','הסר קבוצה':'Remove group','חלוקה נוספת':'Add layout group','+ הוסף קבוצה':'+ Add group',
    'אין קבוצות פתיחה':'No opening groups','הוסף קבוצות ובחר לפי שם אילו ספרים ייפתחו יחד ואיך.':'Add groups and choose by name which books open together and how.',
    'ללא הגדרה, הספרים ייפתחו בחלוניות גדולות לפי סדר הכרטיס.':'Without a layout, books open in large panes in card order.',
    'בחר פעולה…':'Choose action…','בחר מיקום מתוכן העניינים':'Choose a TOC position','מיקום':'Position','עמוד':'Page','שורה':'Line',
    'תוכן עניינים':'Table of contents','תחילת הספר':'Book beginning','ספר':'Book','טקסט':'Text','ספר טקסט':'Text book','ספר חיצוני':'External book',
    'ספרייה חיצונית':'External library','ללא':'None','ללא נתיב בספרייה':'No library path','ספרים שכבר פתוחים':'Already-open books',
    'איך לפתוח את ספרי הכרטיס?':'How should the card books open?','כשספר כבר פתוח במיקום אחר':'When a book is already open at another position',
    'פתח מחדש במיקום שבכרטיס':'Reopen at card position','פתח מחדש את כולם במיקום שבכרטיס':'Reopen all at card positions',
    'העבר למיקום שבכרטיס':'Move to card position','העבר את כולם למיקום שבכרטיס':'Move all to card positions',
    'השאר במקום הנוכחי':'Keep current position','השאר את כולם במקום הנוכחי':'Keep all current positions','ביטול פתיחת הכרטיס':'Cancel opening card',
    'הבחירה נשמרת לכרטיס זה. „שאל אותי” תציג את חלונית הבחירה בכל פתיחה.':'This choice is saved for this card. “Ask me” shows this dialog on every open.',
    'שאל אותי':'Ask me','פתח מחדש':'Reopen','פתיחה במיקום':'Opening position','המשך':'Continue','מחק':'Delete','כן, הוסף':'Yes, add',
    'לא, הצג הבא':'No, show next','עדיין אין כרטיסים.':'No cards yet.','עדיין לא נוספו ספרים לכרטיס.':'No books have been added to this card yet.',
    'אין כרגע ספרים סגורים בהיסטוריה.':'There are no closed books in history.','לא נמצאו תוספים מותקנים.':'No installed plugins found.',
    "הצגת תוספים מוסתרים": "Show hidden plugins",
    "תוספים מוסתרים": "Hidden plugins",
    "אין תוספים מוסתרים.": "There are no hidden plugins.",
    "סמן תוסף אחד או יותר להצגה בדף הבית": "Select one or more plugins to show on the home page",
    "הסתר תוסף זה": "Hide this plugin",
    "לא ניתן לשמור את תצוגת התוספים. נסה שוב.": "Could not save plugin visibility. Try again.",
    'טוען היסטוריה…':'Loading history…','טוען תוספים…':'Loading plugins…','מחפש…':'Searching…','מחפש בתוכן הספרים…':'Searching book content…',
    'לא נמצאו תוצאות בתוכן הספרים.':'No results found in book content.','לא נמצאו ספרים או מחברים':'No books or authors found',
    'לא נמצאו ספרים בשם או בנתיב זה':'No books found with this name or path','לא נמצאו ספרים בשם זה.':'No books found with this name.',
    'לא נמצאו כרטיסים מתאימים.':'No matching cards found.','שומר…':'Saving…','החיפוש נכשל':'Search failed','הפעולה נכשלה':'Action failed',
    'פתיחת הספר נכשלה.':'Could not open the book.','לא ניתן לפתוח את הספר.':'Could not open the book.','לא ניתן לפתוח את התוצאה.':'Could not open the result.','יש להזין מילות חיפוש תחילה.':'Enter search terms first.','לא ניתן לפתוח את החיפוש המובנה של אוצריא.':'Could not open Otzaria’s built-in search.',
    'ייבא כרטיסים מתוסף שערי תורה':'Import cards from שערי תורה','מקבל כרטיסים משערי תורה…':'Receiving cards from שערי תורה…',
    'שערי תורה לא החזיר כרטיסים לייבוא.':'שערי תורה returned no cards to import.','ניקוד':'Vocalization','טעמים':'Cantillation marks',
    'קידומות':'Prefixes','סיומות':'Suffixes','קידומות דקדוקיות':'Grammatical prefixes','סיומות דקדוקיות':'Grammatical suffixes',
    'כתיב מלא/חסר':'Full/defective spelling','חלק ממילה':'Partial word','שגיאות כתיב':'Spelling variants','התעלם מגרשיים':'Ignore quotation marks',
    'ראשי תיבות':'Abbreviations','מחק את כל המבואות של הספר':'Remove all entries for this book','הפרד בפסיקים':'Separate with commas',
    'אפשרויות לכל המילים':'Options for all words','אפשרויות לכל המילים המוחרגות':'Options for all excluded words',
    'אפשרויות מילה, מילים חלופיות ומרווח ידני בין כל שתי מילים סמוכות. ההגדרות מתעדכנות לפי השאילתה הנוכחית.':'Per-word options, alternatives, and manual spacing between adjacent words. Settings update from the current query.',
    'אפשרויות מנוע':'Engine options','אפשרויות מתקדמות לכל מילה':'Advanced options per word','אפשרויות נוספות':'More options','אפשרויות חיפוש נוספות':'Additional search options','אין חשיבות לסדר המילים':'Word order does not matter','התוסף מריץ את צירופי סדר המילים ומאחד את התוצאות. עד ארבע מילים בחיפוש אחד.':'The plugin searches all word-order permutations and merges the results. Up to four words per search.','חיפוש לפי ביטוי רגולרי (Regex)':'Regular expression search (Regex)','הבחנה בין אותיות גדולות וקטנות':'Case sensitive','הביטוי נבדק על שורות התוצאה שאותרו באינדקס של אוצריא. נדרש לפחות רצף מילולי אחד בביטוי כדי לצמצם את מועמדי החיפוש.':'The expression is tested against result lines found by Otzaria’s index. It must contain at least one literal sequence to narrow the candidates.',
    'בקש ספירה לפי ספר':'Request counts by book','חיפוש שלילי מתקדם':'Advanced negative search','מילים שלא יופיעו':'Excluded words',
    'התאמת מילים':'Word matching','מספר מילים נדרש':'Required word count','מספר תוצאות מרבי':'Maximum results','טווח הקרבה':'Proximity scope',
    'טווח הקרבה בשלילה':'Negative proximity scope','סדר תוצאות':'Result order','מיזוג תוצאות':'Result grouping','Facet paths מתקדמים (אחד בכל שורה)':'Advanced facet paths (one per line)',
    'מדויק':'Exact','מתקדם':'Advanced','מקורב':'Fuzzy','ספרי יסוד בלבד':'Core books only','תקופה':'Era',
    'חיפוש כרטיס':'Search cards','הוספה לכרטיס קיים':'Add to existing card','כרטיס בשם זה כבר קיים':'A card with this name already exists',
    'שם אחר לכרטיס':'Different card name','צור באותו שם':'Create with the same name','צור בשם האחר':'Create with the other name',
    'קישורי אוצריא':'Otzaria links','אפשר להדביק קישור אחד או כמה קישורים, כל אחד בשורה נפרדת.':'Paste one or more links, one per line.',
    'יש קישורים שטרם נוספו':'Some links have not been added','בתיבת הקישורים נשארו קישורים שלא נוספו לרשימת הספרים.\n    לחץ על “הוסף מהקישורים” ולאחר מכן שמור שוב.':'Some links have not been added to the book list. Click “Add from links” and save again.',
    'האם התכוונת לספר זה?':'Did you mean this book?','לאחר החיפוש תוצג תחילת הספר כדי לוודא שזה הספר המבוקש.':'After searching, the beginning of the book will be shown so you can verify it.',
    'הקלד לפחות שתי אותיות ובחר ספר מהרשימה.':'Type at least two letters and choose a book from the list.',
    'איתור ספר, לדוגמא: בראשית פרק א׳':'Find a book, for example: בראשית פרק א׳','לדוגמה: הלכות ברכות':'For example: הלכות ברכות','לדוגמה: משנה ברורה':'For example: משנה ברורה','גרסת שערי תורה נדרשת: 0.1.3':'Required שערי תורה version: 0.1.3',
    'אופן פתיחה':'Opening layout','המקום האחרון':'Last position','מיקום קבוע':'Fixed position',
    'בתיבת הקישורים נשארו קישורים שלא נוספו לרשימת הספרים. לחץ על “הוסף מהקישורים” ולאחר מכן שמור שוב.':'Some pasted links have not yet been added to the book list. Choose “Add from links” and then save again.',
    'ייבוא כרטיסים משערי תורה':'Import cards from שערי תורה','מחיקת כרטיס':'Delete card',
    'קידומות ארמיות':'Aramaic prefixes','סיומות ארמיות':'Aramaic suffixes','תרגום ארמי':'Aramaic translation',
    'הקלד מילים מוחרגות כדי להגדיר אותן בנפרד.':'Type excluded words to configure them separately.',
    'הקלד שאילתה כדי להגדיר כל מילה בנפרד.':'Type a query to configure each word separately.',
    'לפי המרווח הכללי':'Use global spacing',
    'אותו מצב מקורב של אוצריא. אינו מקבל אפשרויות מילה או פרמטרים מתקדמים.':'Otzaria’s fuzzy mode. It does not accept word options or advanced parameters.',
    'אותו מצב מתקדם של אוצריא: התאמת מילים, קרבה, חלופות, הגדרות פר־מילה, מרווחים ושלילה מתקדמת.':'Otzaria’s advanced mode: word matching, proximity, alternatives, per-word settings, spacing, and advanced negation.',
    'אותו מצב מדויק של אוצריא, כולל אפשרויות המילה שמנוע אוצריא מתיר במצב זה.':'Otzaria’s exact mode, including the word options supported by the engine in this mode.',
    '(מוסתר מדף הבית)':'(hidden from home page)','לא ניתן לטעון את הסינון':'Could not load the filter',
    'החיפוש נחתך על ידי המנוע והתוצאות חלקיות':'The search was truncated by the engine; results are partial',
    'מספר ההתאמות שאוחדו לתוצאה זו':'Number of matches merged into this result',
    'החיפוש נכשל. התוסף דורש את מנוע החיפוש העדכני של אוצריא.':'Search failed. This plugin requires Otzaria’s current search engine.',
    'טעינת תוצאות נוספות נכשלה.':'Could not load more results.',
    'נתוני הכרטיסים נוצרו בגרסה חדשה יותר. יש לעדכן את התוסף כדי למנוע פגיעה בנתונים.':'The card data was created by a newer version. Update the plugin to avoid damaging the data.',
    'לא ניתן לטעון כעת את הכרטיסים.':'Cards cannot be loaded right now.',
    'הכרטיסים שוחזרו מהעותק התקין וסונכרנו מחדש.':'Cards were restored from the valid copy and synchronized again.',
    'הכרטיסים נטענו מהעותק התקין; אחד ממקומות השמירה עדיין אינו זמין.':'Cards were loaded from the valid copy; one storage location is still unavailable.',
    'הוספת כרטיסים חסומה עד לעדכון התוסף, כדי לא לפגוע בנתונים מגרסה חדשה יותר.':'Adding cards is blocked until the plugin is updated, to protect data created by a newer version.',
    'כל הכרטיסים מוסתרים מדף הבית וזמינים בחיפוש.':'All cards are hidden from the home page and remain available for search.',
    'הצגת הכרטיסים נכשלה.':'Could not show the cards.','הסתרת הכרטיס נכשלה.':'Could not hide the card.',
    'אוצריא לא החזירה טקסט מתוך ה־PDF. ניתן לזהות את הספר לפי השם והנתיב ולאשר את הוספתו.':'Otzaria did not return text from the PDF. You can identify the book by its name and path and confirm adding it.',
    'לא נמצא טקסט להצגה בתחילת הספר.':'No text was found to display at the beginning of the book.',
    'אוצריא אינה מאפשרת כרגע להציג את עמוד ה־PDF מתוך תוסף. ניתן לזהות את הספר לפי השם והנתיב ולאשר את הוספתו.':'Otzaria currently does not allow a plugin to display the PDF page. You can identify the book by its name and path and confirm adding it.',
    'לא ניתן היה לטעון את תחילת הספר. ניתן לזהות אותו לפי השם והנתיב המופיעים למעלה.':'The beginning of the book could not be loaded. You can identify it by the name and path shown above.',
    'פרקים':'Chapters','תחילת הספר':'Beginning of book','טוען את תחילת הספר…':'Loading the beginning of the book…',
    'הספרים האלה ייפתחו זה לצד זה':'These books will open side by side','הספרים האלה ייפתחו בחלונית גדולה':'These books will open in a large pane',
    'בפתיחה זה לצד זה יש לבחור בדיוק שני ספרים.':'For side-by-side opening, select exactly two books.',
    'בחר בדיוק שני ספרים שייפתחו יחד.':'Select exactly two books to open together.',
    'בחר ספר אחד או יותר; הם ייפתחו בחלוניות גדולות לפי הסדר בכרטיס.':'Select one or more books; they will open in large panes in card order.',
    'בפתיחה זה לצד זה אפשר לבחור בדיוק שני ספרים.':'Side-by-side opening supports exactly two books.',
    'כדי ליצור קבוצת פתיחה צריך לפחות שני ספרים בכרטיס.':'At least two books are required to create an opening group.',
    'פתיחה לפי שם':'Open by name','מחק מבואה זו':'Remove this entry',
    'טיוטת עריכה אחת מושהית נשמרה.':'One suspended editing draft was saved.','כרטיס חדש ללא שם':'Unnamed new card',
    'נמצא בעריכה':'Currently being edited','טיוטה מושהית':'Suspended draft',
    'הכרטיס ישתנה רק לאחר לחיצה על שמור.':'The card will change only after you click Save.',
    'הטיוטה שנבחרה אינה זמינה עוד.':'The selected draft is no longer available.','הכרטיס שנבחר אינו זמין עוד.':'The selected card is no longer available.',
    'לא ניתן לזהות את הספר הפתוח. נסה לעבור לספר וללחוץ שוב.':'The open book could not be identified. Switch to the book and try again.',
    'עדיין אין כרטיסים שמורים. נפתח עורך ליצירת כרטיס חדש מהספר הזה.':'There are no saved cards yet. The editor was opened to create a new card from this book.',
    'יש להזין שם אחר לכרטיס.':'Enter a different card name.','גם השם הזה כבר קיים. יש לבחור שם אחר.':'That name already exists too. Choose another name.',
    'אפשר למחוק אותו, או להמשיך בעריכה ולהוסיף לו תוכן.':'You can delete it, or continue editing and add content.',
    'יש להדביק לפחות קישור אחד.':'Paste at least one link.','בודק קישורים…':'Checking links…','הוספת הקישורים נכשלה.':'Adding links failed.',
    'לא נמצאו ספרים פתוחים.':'No open books were found.','לא ניתן לקרוא את הספרים הפתוחים.':'Could not read the open books.',
    'הספר כבר פתוח':'The book is already open','בחר מה לעשות בספרים שפתוחים במיקום שונה מהמיקום השמור בכרטיס.':'Choose what to do with books that are open at a different location from the location saved in the card.',
    'החל על כל הספרים':'Apply to all books','לא נמצאו ספרים תואמים בין הספרים הפתוחים.':'No matching books were found among the open books.',
    'עדכון המיקומים נכשל.':'Updating positions failed.','כל מזהי הספרים כבר מעודכנים.':'All book identifiers are already up to date.',
    'לא ניתן להעתיק ללוח.':'Could not copy to the clipboard.','מחיקת הכרטיס נכשלה.':'Deleting the card failed.','חיפוש הספרים נכשל.':'Book search failed.',
    'אפשרות זו עדיין אינה מתאימה לגרסת אוצריא המותקנת. בעז״ה בגרסה הבאה.':'This feature is not supported by the installed Otzaria version yet.',
    'לא ניתן לקבל את הכרטיסים משערי תורה.':'Could not receive cards from שערי תורה.','לא נמצאו כרטיסים חדשים לייבוא.':'No new cards were found to import.',
    'ייבוא הכרטיסים בוטל.':'Card import was canceled.','ייבוא הכרטיסים משערי תורה נכשל ולא בוצעו שינויים.':'Importing cards from שערי תורה failed; no changes were made.',
    'התוספים מוצגים; פתיחה תתאפשר בגרסה התומכת ב־API המתאים.':'Plugins are shown; opening them requires a version that supports the relevant API.',
    'רשימת התוספים אינה זמינה בגרסת אוצריא הנוכחית.':'The plugin list is not available in the current Otzaria version.',
    'לא ניתן לטעון את היסטוריית הספרים.':'Could not load closed-book history.','החיפוש הושהה. אפשר להפעיל אותו שוב מהשדה.':'Search was suspended. You can run it again from the field.',
    '· התאמת נתיב':'· Path match','לא ניתן לחפש כעת. נסה שוב.':'Search is unavailable right now. Try again.',
    'הטיוטה הקודמת נפתחה. הטיוטה שעבדת עליה נשמרה ברקע.':'The previous draft was opened. The draft you were working on was saved in the background.',
    'יש להזין שם לכרטיס.':'Enter a card name.','שם הכרטיס יכול להכיל עד 80 תווים.':'Card name can contain up to 80 characters.',
    'יש שם ספר שטרם נוסף':'A book name has not been added yet',
    'בתיבת החיפוש נשאר שם ספר שלא נוסף לרשימת הספרים. לחץ על “חפש ספר”, אשר את הספר ולאחר מכן שמור שוב.':'A book name in the search field has not been added to the book list. Click “Search book”, confirm the book, and save again.',
    'לא ניתן ליצור כרטיס ריק. יש להוסיף לפחות ספר או מבואה אחת.':'An empty card cannot be created. Add at least one book or entry.',
    'לא ניתן לשמור כרטיס ריק.':'An empty card cannot be saved.','הכרטיס לא נשמר. יש להוסיף לפחות ספר או מבואה אחת.':'The card was not saved. Add at least one book or entry.',
    'יצירת הכרטיס בוטלה. אפשר לבחור שם אחר ולהמשיך בעריכה.':'Card creation was canceled. You can choose another name and continue editing.',
    'שמירת הכרטיס נכשלה.':'Saving the card failed.','כלים':'Tools',
    'איתור מקורות':'Reference lookup','ללא נתיב בספרייה':'No library path',
    'העבר למיקום שבכרטיס':'Go to the card position','השאר במקום הנוכחי':'Keep current position','שאל אותי':'Ask me',
    'הבחירה נשמרת לכרטיס זה. „שאל אותי” תציג את חלונית הבחירה בכל פתיחה.':'This choice is saved for this card. “Ask me” will show the choice dialog each time the card is opened.',
    'כשספר כבר פתוח במיקום אחר':'When a book is already open at another position','איך לפתוח את ספרי הכרטיס?':'How should the card books open?',
    'לא נמצאו תוספים מותקנים.':'No installed plugins were found.','אין כרגע ספרים סגורים בהיסטוריה.':'There are currently no closed books in history.',
    'פתיחה במיקום':'Open at position','כן, הוסף':'Yes, add','לא, הצג הבא':'No, show next','טקסט':'Text','ספר':'Book','ספרייה חיצונית':'External library'
  };

  Object.assign(EN, {
    'תוצאות בעמוד': 'Results per page',
    "מצב החיפוש": "Search state",
    "Regex פעיל": "Regex active",
    "חיפוש Regex": "Regex search",
    "חיפוש מתקדם": "Advanced search",
    "חיפוש מקורב": "Fuzzy search",
    "חיפוש מדויק": "Exact search",
    "סינון פעיל": "Filters active",
    "ללא סדר מילים": "Any word order",
    "חיפוש רגיל ללא סינון": "Plain search without filters",
    "Regex במנוע של אוצריא": "Regex in Otzaria’s engine",
    "לא נמצאו תוצאות בהיקף שנבחר. אפשר לנסות חיפוש רגיל ללא סינון.": "No results in the selected scope. Try plain search without filters.",
    "בחיפוש בספרייה התוסף מעדיף את מנוע Regex של אוצריא כשהביטוי מתאים לו. אחרת הוא משתמש ב־Worker מקומי; חיפוש במועמדי האינדקס מסומן כחלקי.": "For library-wide search the plugin prefers Otzaria’s Regex engine when compatible. Otherwise it uses a local worker; indexed-candidate searches are labelled partial.",
    "הכרטיס שנבחר עדיין אינו זמין": "Selected card is not available yet",
    "הכרטיס שנבחר אינו זמין לחיפוש. בחר כרטיס אחר או נקה את הסינון.": "The selected card is unavailable for searching. Choose another card or clear the filter.",
    "בסינון שנבחר אין ספרים עם זהות תקפה לחיפוש. לא בוצע חיפוש בכל הספרייה.": "The selected scope has no valid searchable book identities. No library-wide search was run.",
    "חלק מהספרים בסינון אינם נתמכים בחיפוש. הסר אותם מהסינון ונסה שוב.": "Some selected books cannot be searched. Remove them from the scope and try again.",
    "ניתן לבחור עד 100 ספרים בסינון ידני.": "Select up to 100 books in a manual filter.",
    "ניתן לבחור עד 100 ערכים בכל סוג סינון.": "Select up to 100 entries per filter dimension.",
    'חיפוש Regex הופסק:': 'Regex search stopped:',
    'הביטוי חרג ממגבלת זמן החישוב': 'The expression exceeded its computation time limit',
    'חיפוש Regex אינו זמין בתצוגה זו': 'Regex search is unavailable in this view',
    'אפשר לפתוח את החיפוש באוצריא.': 'You can open search in Otzaria.',
    'חיפוש Regex הופסק: הביטוי חרג ממגבלת זמן החישוב. אפשר לפתוח את החיפוש באוצריא.': 'Regex search stopped: the expression exceeded its computation time limit. You can open search in Otzaria.',
    'חיפוש Regex הופסק: חיפוש Regex אינו זמין בתצוגה זו. אפשר לפתוח את החיפוש באוצריא.': 'Regex search stopped: Regex search is unavailable in this view. You can open search in Otzaria.',
    '(ללא ספרים)': '(no books)',
    'טאב החיפוש של אוצריא אינו תומך במרחק או בהיקף קרבה נפרדים למילים המוחרגות. יש להשוות אותם להגדרות החיוביות לפני ההעברה.': 'Otzaria’s search tab does not support a separate distance or proximity scope for excluded words. Match them to the positive search settings before transferring.',
    'השילוב שנבחר לחיפוש בכל סדר אינו נתמך בטאב החיפוש של אוצריא.': 'The selected any-order combination is not supported in Otzaria’s search tab.',
    'העברת היקף החיפוש והאפשרויות המתקדמות לטאב דורשת אוצריא 0.9.98.1 ומעלה.': 'Transferring the search scope and advanced options to the search tab requires Otzaria 0.9.98.1 or later.',
    'ביטוי Regex נפתח לעריכה באוצריא. בדוק את התחביר ואת הרגישות לאותיות לפני הפעלה; למנועים כללים שונים.': 'The Regex expression is open for editing in Otzaria. Check syntax and case sensitivity before running it; the engines use different rules.',
    'החיפוש נפתח באוצריא עם ההיקף והאפשרויות הנתמכות. מיון וקיבוץ נקבעים בהגדרות אוצריא.': 'Search is open in Otzaria with the supported scope and options. Sorting and grouping use Otzaria’s settings.',
    'חיפוש בכל סדר עם כמה מילים מוחרגות דורש תמיכה מקורית של אוצריא. אפשר לעדכן את אוצריא או לפתוח את החיפוש בה.': 'Any-order search with multiple excluded words requires native Otzaria support. Update Otzaria or open its search.',
    'חיפוש Regex הופסק לאחר 20 שניות. אפשר לצמצם את ההיקף או לפתוח את החיפוש באוצריא.': 'Regex search stopped after 20 seconds. Narrow the scope or open search in Otzaria.',
    'הצג עוד 100 ספרים': 'Show 100 more books',
    'התוצאות חלקיות בגלל מגבלת החיפוש': 'Results are partial because a search limit was reached',
    'לא נמצאו תוצאות.': 'No results found.',
    'לא נמצאו תוצאות בכל סדרי המילים.': 'No results found in any word order.',
    'שיטת הגיבוי לחיפוש בכל סדר תומכת בעד ארבע מילים. אפשר לפתוח את החיפוש באוצריא.': 'The any-order fallback supports up to four words. You can open search in Otzaria.',
    'שיטת הגיבוי מוגבלת ל־500 תוצאות ולדף אחד לכל סדר מילים; אפשר להמשיך בחיפוש באוצריא.': 'The fallback is limited to 500 results and one page per word order; continue searching in Otzaria.',
    'ביטוי Regex ארוך מדי (עד 2,000 תווים).': 'The Regex expression is too long (maximum 2,000 characters).',
    'הספרים שנבחרו נסרקו במלואם לפי ביטוי Regex.': 'The selected books were fully scanned with the Regex expression.',
    'לביטוי Regex ללא מילה מילולית, בחר ספרים או כרטיס בסינון, או פתח את החיפוש באוצריא.': 'For a Regex expression without a literal word, select books or a card in the filter, or open search in Otzaria.',
    'לסריקת Regex ללא מילה מילולית, בחר ספרים בלי מסננים נוספים, או פתח את החיפוש באוצריא.': 'For a Regex scan without a literal word, select books without additional filters, or open search in Otzaria.',
    'בדיקת Regex חלקית בקטעי תוצאות מאונדקסים (עד 2,000 מועמדים). לסריקת ספר שלם בחר ספרים; לחיפוש בספרייה פתח את החיפוש באוצריא.': 'Partial Regex matching in indexed result snippets (up to 2,000 candidates). Select books to scan complete books; open Otzaria search to search the library.',
    'לא אותרו תוצאות בחלק שנסרק; החיפוש חלקי.': 'No matches were found in the scanned portion; the search is partial.',
    'החיפוש נכשל. אפשר לנסות שוב או לפתוח את החיפוש באוצריא.': 'Search failed. Try again or open search in Otzaria.',
    'החיפוש הושהה והתוצאות חלקיות. הקש Enter לחיפוש מחדש.': 'Search was paused and results are partial. Press Enter to search again.',
    'הספרייה השתנתה; התוצאות רועננו מהעמוד הראשון.': 'The library changed; results were refreshed from the first page.',
    'הספרייה השתנתה והרענון נכשל. התוצאות המוצגות ישנות; הקש Enter לחיפוש מחדש.': 'The library changed and refreshing failed. The displayed results are out of date; press Enter to search again.',
    'טעינת העמוד נכשלה. אפשר לנסות שוב.': 'Could not load the page. Try again.',
    'שמירה קודמת עדיין מתבצעת. יש להמתין ולנסות שוב.': 'A previous save is still in progress. Wait and try again.',
    'יש להמתין לסיום טעינת תוכן העניינים ולנסות שוב.': 'Wait for the table of contents to finish loading, then try again.',
    'לא נמצאו מיקומים בחלוקה שנבחרה.': 'No positions were found in the selected structure.',
    'תוכן העניינים נטען. בחר את המיקום הרצוי.': 'The table of contents is loaded. Choose the desired position.',
    'טעינת תוכן העניינים נכשלה. אפשר לבחור שוב ולנסות שנית.': 'Could not load the table of contents. Select it again to retry.',
    'תוכן העניינים לא נטען. אפשר להוסיף את הספר ולנסות שוב בעורך.': 'The table of contents did not load. You can add the book and try again in the editor.',
    'טעינת תוכן העניינים נכשלה. אפשר לנסות שוב.': 'Could not load the table of contents. Try again.',
    'אופן פתיחה לקבוצה': 'Opening layout for the group',
    'אפשר להוסיף עד 100 קבוצות פתיחה בכרטיס.': 'A card can contain up to 100 opening groups.',
    'שינויים שלא נשמרו בכרטיס יאבדו.': 'Unsaved card edits will be lost.',
    'טיוטות העריכה גדולות מדי לשחזור אוטומטי. יש לשמור כרטיסים או לסגור טיוטות קיימות.': 'Editing drafts are too large for automatic recovery. Save cards or close existing drafts.',
    'אין די מקום לשחזור אוטומטי של הטיוטה. יש לשמור את הכרטיס לפני יציאה; הטיוטות הקודמות לא נמחקו.': 'There is not enough space for automatic draft recovery. Save the card before leaving; previous drafts have not been deleted.',
    'שמירת הטיוטה לשחזור נכשלה. יש לשמור את הכרטיס לפני יציאה.': 'Could not save the recovery draft. Save the card before leaving.',
    'חיפוש הנתיבים אינו זמין כרגע; מוצגות תוצאות לפי שם ומראה מקום.': 'Path search is currently unavailable; showing title and reference matches.',
    'לא ניתן להשלים את החיפוש כעת. נסה שוב.': 'The search cannot be completed right now. Try again.',
    'הטיוטה הקודמת נפתחה. הטיוטה שעבדת עליה נשמרה ברקע.': 'The previous draft is open. The draft you were editing was saved in the background.',
    'יש להשלים את בחירת הספרים בקבוצות הפתיחה או להסיר קבוצה ריקה לפני השמירה.': 'Complete the book selection in the opening groups or remove empty groups before saving.'
  });

  let lang = 'he';
  const attrs = ['title', 'data-tooltip', 'aria-label', 'placeholder'];
  const sacredSelectors = [
    '[data-i18n-skip]', '.book-title', '.card-shortcut-name',
    '.plugin-shortcut-name', '.closed-history-item-title',
    '.closed-history-item-heading', '.closed-history-item-path',
    '.content-result-title', '.content-result-book', '.content-result-ref',
    '.content-result-snippet', '.content-history-query', '.content-word-card-title',
    '.result-title', '.book-name', '.editor-book-title', '.hidden-card-choice-name',
    '.preview-book-title', '.preview-book-content', '.conflict-summary-title',
    '.book-suggestion > span:first-child', '.content-scope-result:not([disabled]) > span:first-child',
    '.content-search-book-count-row > span:first-child',
    '#toolbarCardList button > span:first-child', '.card-layout-book-choice > span',
    '#content-scope-card option:not([value=""])', '.selection-item > span',
    '#content-scope-era option:not([value^="__"])'
  ].join(', ');
  let translatedTextNodes = new WeakMap();
  let translatedAttrs = new WeakMap();

  function normalizeLanguage(language) {
    const value = String(language ?? '').trim().toLowerCase();
    return (value === 'en' || value.startsWith('en-') || value.startsWith('english')) ? 'en' : 'he';
  }

  const patterns = [
    [/^כרטיס: (.+)$/u, 'Card: $1'],
    [/^עמוד\s+(\d+)$/u, 'Page $1'], [/^שורה\s+(\d+)$/u, 'Line $1'],
    [/^פריטים:\s*(\d+)$/u, 'Items: $1'], [/^ספרים:\s*(\d+)$/u, 'Books: $1'],
    [/^פתח את הכרטיס (.+)$/u, 'Open card $1'], [/^פעולות עבור (.+)$/u, 'Actions for $1'], [/^פתח את (.+)$/u, 'Open $1'],
    [/^מחבר: (.+)$/u, 'Author: $1'], [/^תקופה: (.+)$/u, 'Era: $1'], [/^פותח את „(.+)”…$/u, 'Opening “$1”…'],
    [/^הכרטיס „(.+)” נפתח\.$/u, 'Card “$1” opened.'], [/^הכרטיס „(.+)” נמחק\.$/u, 'Card “$1” deleted.'],
    [/^למחוק את הכרטיס „(.+)”\?$/u, 'Delete card “$1”?'], [/^תוכן עניינים עבור (.+)$/u, 'Table of contents for $1'],
    [/^נמצאו (\d+) לפי שם ו-(\d+) לפי נתיב\.$/u, 'Found $1 by name and $2 by path.'],
    [/^נוספו (\d+) קישורים\.$/u, 'Added $1 links.'], [/^יובאו (\d+) כרטיסים משערי תורה$/u, 'Imported $1 cards from שערי תורה'],
    [/^דולגו (\d+) כרטיסים שכבר קיימים\.$/u, 'Skipped $1 cards that already exist.'],
    [/^נמצאו (\d+) תוצאות$/u, 'Found $1 results'], [/^נמצאו (\d+) ספרים$/u, 'Found $1 books'],
    [/^הוצגו ([\d,.\u00A0]+) תוצאות$/u, 'Showing $1 results'], [/^([\d,.\u00A0]+) קבוצות$/u, '$1 groups'],
    [/^([\d,.\u00A0]+) מקומות$/u, '$1 locations'], [/^פירוט לפי ספר \((\d+)\)$/u, 'Results by book ($1)'],
    [/^לא נמצאו תוצאות לפי ההקלדה המקורית; נמצאו תוצאות לפי „(.+)”\.$/u, 'No results were found for the original typing; results were found for “$1”.'],
    [/^הוצגו (\d+) תוצאות חלקיות; החיפוש הופסק לפני השלמתו\.$/u, 'Showing $1 partial results; the search stopped before completion.'],
    [/^חיפוש ללא תלות בסדר נתמך כרגע עד ארבע מילים, כדי למנוע עומס חיפושים\.$/u, 'Order-independent search currently supports up to four words to avoid excessive searches.'],
    [/^כדי לחפש את כל המילים בכל סדר, בחר „כל המילים” בהתאמת מילים\.$/u, 'To find all words in any order, choose “All words” under word matching.'],
    [/^מחפש בכל סדרי המילים \(\d+ אפשרויות\)……$/u, 'Searching all word orders…'],
    [/^נמצאו ([\d,]+) תוצאות בחיפוש בכל סדרי המילים(?: \(הוצגה המכסה שהוגדרה\))?\.$/u, 'Found $1 results in any-order search.'],
    [/^כדי לבצע חיפוש Regex בכל הספרייה, יש לכלול בביטוי לפחות מילה מילולית אחת \(למשל „שלום”\)\.$/u, 'To search with Regex, include at least one literal word in the expression (for example, “שלום”).'],
    [/^לביטוי Regex שאין בו מילה מילולית, בחר ספרים או כרטיס בסינון החיפוש כדי לבצע סריקה מלאה\.$/u, 'For a Regex expression without a literal word, select books or a card in the search filters to run a full scan.'],
    [/^נמצאו ([\d,]+) התאמות Regex בספרים שנבחרו\.$/u, 'Found $1 Regex matches in the selected books.'],
    [/^לא נמצאו התאמות Regex בספרים שנבחרו\.$/u, 'No Regex matches were found in the selected books.'],
    [/^(.+) · טעינת תוצאות נוספות נכשלה\.$/u, '$1 · Could not load more results.'],
    [/^(.+) · לחיצה כפולה לעריכה$/u, '$1 · Double-click to edit'],
    [/^הצג (\d+) כרטיסים בדף הבית$/u, 'Show $1 cards on the home page'],
    [/^בחר את הכרטיס (.+)$/u, 'Select card $1'], [/^ייבא את הכרטיס (.+)$/u, 'Import card $1'],
    [/^הכרטיס „(.+)” הוחזר לדף הבית\.$/u, 'Card “$1” was restored to the home page.'],
    [/^(\d+) כרטיסים הוחזרו לדף הבית\.$/u, '$1 cards were restored to the home page.'],
    [/^הכרטיס „(.+)” הוסתר מדף הבית וזמין בחיפוש\.$/u, 'Card “$1” was hidden from the home page and remains available in search.'],
    [/^המיקום השמור \((.+)\)$/u, 'Saved position ($1)'], [/^פתיחה לפי שם: (.+)$/u, 'Open by name: $1'],
    [/^נוסף מיקום נוסף עבור [“„](.+)[””]\.$/u, 'Added another position for “$1”.'],
    [/^[“„](.+)[””] נוסף לכרטיס\.$/u, '“$1” was added to the card.'],
    [/^קבוצה (\d+)$/u, 'Group $1'], [/^קבוצה (\d+) · (\d+) ספרים$/u, 'Group $1 · $2 books'], [/^אופן פתיחה לקבוצה (\d+)$/u, 'Opening mode for group $1'],
    [/^העבר את [“„](.+)[””] למטה$/u, 'Move “$1” down'],
    [/^(\d+) טיוטות עריכה מושהות נשמרו\.$/u, '$1 suspended editing drafts were saved.'],
    [/^המבואה של „(.+)” במיקום זה כבר נמצאת בכרטיס\.$/u, 'The entry for “$1” at this position is already in the card.'],
    [/^„(.+)” נוסף לעורך במיקום (.+)\. שמור כדי לעדכן את הכרטיס\.$/u, '“$1” was added to the editor at $2. Save to update the card.'],
    [/^הספר „(.+)” במיקום (.+) יתווסף לעורך בלבד\.$/u, 'Book “$1” at $2 will be added to the editor only.'],
    [/^„(.+)” נוסף לכרטיס החדש במיקום (.+)\.$/u, '“$1” was added to the new card at $2.'],
    [/^(.+) חדש$/u, 'New $1'], [/^כבר קיים כרטיס בשם [“„](.+)[””]\. אפשר לבחור שם אחר, ליצור כרטיס נוסף באותו שם, או לבטל\.$/u, 'A card named “$1” already exists. Choose another name, create another card with the same name, or cancel.'],
    [/^הכרטיס [“„](.+)[””] נשאר ללא ספרים או מבואות\.$/u, 'Card “$1” has no books or entries.'],
    [/^בודק (\d+) קישורים…$/u, 'Checking $1 links…'], [/^קישור לא תקין: (.+)$/u, 'Invalid link: $1'],
    [/^הקישור אינו קישור פתיחה נתמך של אוצריא: (.+)$/u, 'The link is not a supported Otzaria opening link: $1'],
    [/^מבנה קישור לא נתמך: (.+)$/u, 'Unsupported link format: $1'], [/^ID לא תקין בקישור: (.+)$/u, 'Invalid ID in link: $1'],
    [/^ספר (\d+)$/u, 'Book $1'], [/^(\d+) ספרים פתוחים נוספו\.$/u, '$1 open books were added.'],
    [/^בכרטיס „(.+)” עדיין אין ספרים\.$/u, 'Card “$1” still has no books.'],
    [/^הכרטיס „(.+)” כבר בתהליך פתיחה\.$/u, 'Card “$1” is already being opened.'],
    [/^פתיחת הכרטיס „(.+)” בוטלה\.$/u, 'Opening card “$1” was canceled.'],
    [/^הכרטיס נפתח חלקית; לא נפתחו: (.+)\.$/u, 'The card opened partially; could not open: $1.'],
    [/^הכרטיס נפתח, אך לא ניתן היה למקד את הספר הראשון\.$/u, 'The card opened, but the first book could not be focused.'],
    [/^פתיחת הכרטיס „(.+)” נכשלה \((.+)\)\.$/u, 'Opening card “$1” failed ($2).'],
    [/^פתיחת ספרים מתוך „(.+)”$/u, 'Opening books from “$1”'],
    [/^עודכנו (\d+) מיקומים בכרטיס „(.+)”\.$/u, 'Updated $1 positions in card “$2”.'],
    [/^עודכנו בבטחה (\d+) זהויות ספרים בכרטיס „(.+)”\.$/u, 'Safely updated $1 book identities in card “$2”.'],
    [/^תיקון זהויות הספרים נכשל \((.+)\); הנתונים המקוריים נשמרו\.$/u, 'Repairing book identities failed ($1); the original data was preserved.'],
    [/^(.+) — ללא שינוי אם הספר כבר פתוח$/u, '$1 — do not move if already open'],
    [/^רשימת הספרים של „(.+)” הועתקה\.$/u, 'The book list for “$1” was copied.'],
    [/^התוסף "(.+)" מושבת באוצריא\.$/u, 'Plugin “$1” is disabled in Otzaria.'],
    [/^גרסת שערי תורה נדרשת: (.+)$/u, 'Required שערי תורה version: $1'],
    [/^נמצא כרטיס אחד: „(.+)”\. האם לייבא אותו לדף הבית\?$/u, 'One card was found: “$1”. Import it to the home page?'],
    [/^נמצאו (\d+) כרטיסים\. בחר אילו מהם לייבא לדף הבית\.$/u, '$1 cards were found. Choose which ones to import to the home page.'],
    [/^(\d+) כבר קיימים בדף הבית$/u, '$1 already exist on the home page'], [/^(\d+) לא היו תקינים$/u, '$1 were invalid'],
    [/^לא יובאו כרטיסים: (.+)\.$/u, 'No cards were imported: $1.'], [/^יובאו (\d+) כרטיסים משערי תורה$/u, 'Imported $1 cards from שערי תורה'],
    [/^(\d+) דולגו כי כבר קיימים או שדף הבית מכיל בהם יותר ספרים$/u, '$1 skipped because they already exist or the home-page version contains more books'],
    [/^(\d+) דולגו כלא תקינים$/u, '$1 skipped as invalid']
  ];

  patterns.push(
    [/^עמוד (\d+) · (\d+) תוצאות בעמוד$/u, 'Page $1 · $2 results on this page'],
    [/^נמצאו ([\d,.\u00a0]+) תוצאות$/u, 'Found $1 results'],
    [/^מחפש בכל סדרי המילים \((\d+)\/(\d+)\)…$/u, 'Searching word orders ($1/$2)…'],
    [/^התקבלו (\d+) תוצאות חלקיות; החיפוש הופסק לפני השלמתו\.$/u, 'Received $1 partial results; search stopped before completion.'],
    [/^חיפוש Regex הופסק: (.+)\. אפשר לפתוח את החיפוש באוצריא\.$/u, 'Regex search stopped: $1. You can open search in Otzaria.'],
    [/^הסריקה הוגבלה ל־8 ספרים, 1 Mi תווים לספר, 2 Mi בסך הכול ו־20 שניות\. ספרים שלא הושלמו לא נסרקו \((\d+)\); אפשר לפתוח את החיפוש באוצריא\.$/u,
      'The scan was limited to 8 books, 1 Mi characters per book, 2 Mi in total and 20 seconds. Incomplete books were skipped ($1); you can open search in Otzaria.'],
    [/^כרטיס יכול להכיל עד (\d+) ספרים, (\d+) מיקומים לספר ו־100 קבוצות פתיחה\. הנתונים לא נחתכו\.$/u,
      'A card can contain up to $1 books, $2 positions per book and 100 opening groups. The data was not truncated.'],
    [/^אפשר להוסיף עד (\d+) מיקומים לספר\.$/u, 'You can add up to $1 positions per book.'],
    [/^אפשר להוסיף עד (\d+) ספרים לכרטיס\.$/u, 'You can add up to $1 books to a card.'],
    [/^אפשר להוסיף עד (\d+) קישורים בפעולה אחת\. הקישורים נשארו בתיבה\.$/u, 'You can add up to $1 links at once. The links remain in the input.'],
    [/^ניתן לשמור עד (\d+) טיוטות\. יש לשמור או לסגור טיוטה קיימת\.$/u, 'You can keep up to $1 drafts. Save or close an existing draft.'],
    [/^אפשר לשמור עד (\d+) טיוטות\. יש לשמור או לסגור טיוטה קיימת לפני פתיחת כרטיס נוסף\.$/u,
      'You can keep up to $1 drafts. Save or close an existing draft before opening another card.'],
    [/^תוכן עניינים אינו זמין עבור “(.+)”\.$/u, 'No table of contents is available for “$1”.'],
    [/^המיקום הוסר מ“(.+)”\.$/u, 'The position was removed from “$1”.'],
    [/^מיקומים: (.+)$/u, 'Positions: $1'],
    [/^עמוד עבור (.+)$/u, 'Page for $1'], [/^שורה עבור (.+)$/u, 'Line for $1'],
    [/^העבר את “(.+)” למעלה$/u, 'Move “$1” up'],
    [/^נוסף מיקום נוסף עבור “(.+)”\. בחר את המיקום הרצוי\.$/u, 'Another position was added for “$1”. Choose the desired position.'],
    [/^נמצאו תוצאות לפי „(.+)”\. · (.+)$/u, (_, query, summary) => `Results for “${query}”. · ${translateText(summary)}`],
    [/^הספרייה השתנתה; התוצאות רועננו מהעמוד הראשון\. · (.+)$/u,
      (_, summary) => `The library changed; results were refreshed from the first page. · ${translateText(summary)}`]
  );

  function translateText(text) {
    if (lang !== 'en') return String(text ?? '');
    const raw = String(text ?? '');
    const trimmed = raw.trim();
    if (!trimmed) return raw;
    if (EN[trimmed]) return raw.replace(trimmed, () => EN[trimmed]);
    // Mixed UI + sacred content: translate only the interface prefix and keep
    // the book/example itself untouched.
    if (/^איתור ספר,\s*לדוגמא:\s*/u.test(trimmed)) {
      return raw.replace(trimmed, () => trimmed.replace(/^איתור ספר,\s*לדוגמא:\s*/u, 'Find a book, for example: '));
    }
    if (/^איתור ספר,\s*לדוגמה:\s*/u.test(trimmed)) {
      return raw.replace(trimmed, () => trimmed.replace(/^איתור ספר,\s*לדוגמה:\s*/u, 'Find a book, for example: '));
    }

    for (const [re, replacement] of patterns) {
      if (re.test(trimmed)) return raw.replace(trimmed, () => trimmed.replace(re, replacement));
    }
    // Only the known metrics-led search status is a compound UI sentence.
    // Do not split arbitrary text or book names on a middle dot.
    if (/^(?:(?:נמצאו|הוצגו) [\d,.\u00a0]+ תוצאות|לא נמצאו תוצאות\.) · /u.test(trimmed)) {
      return raw.replace(trimmed, () => trimmed.split(' · ').map(part => translateText(part)).join(' · '));
    }
    return raw;
  }

  function shouldSkip(element) {
    return !!element?.closest?.(sacredSelectors);
  }

  // Only changed strings are remembered. A record contains both the source and
  // what we wrote, so a renderer can replace a node with Hebrew OR English
  // without an old translation overwriting its new value. Weak keys allow
  // removed search/editor subtrees to be collected while English stays active.
  function translateTextNode(node) {
    if (lang !== 'en' || !node || node.nodeType !== Node.TEXT_NODE) return;
    const parent = node.parentElement;
    if (!parent || shouldSkip(parent) || ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA'].includes(parent.tagName)) return;
    const current = node.nodeValue ?? '';
    const previous = translatedTextNodes.get(node);
    const source = previous && current === previous.rendered ? previous.source : current;
    const rendered = translateText(source);
    if (source === rendered) {
      translatedTextNodes.delete(node);
      return;
    }
    translatedTextNodes.set(node, { source, rendered });
    if (current !== rendered) node.nodeValue = rendered;
  }

  function translateAttributes(element) {
    if (shouldSkip(element)) return;
    let originals = translatedAttrs.get(element);
    for (const attr of attrs) {
      if (!element.hasAttribute(attr)) {
        originals?.delete(attr);
        continue;
      }
      const current = element.getAttribute(attr) ?? '';
      const previous = originals?.get(attr);
      const source = previous && current === previous.rendered ? previous.source : current;
      const rendered = translateText(source);
      if (source === rendered) {
        originals?.delete(attr);
        continue;
      }
      if (!originals) {
        originals = new Map();
        translatedAttrs.set(element, originals);
      }
      originals.set(attr, { source, rendered });
      if (current !== rendered) element.setAttribute(attr, rendered);
    }
    if (originals?.size === 0) translatedAttrs.delete(element);
  }

  function translateElement(element) {
    if (lang !== 'en' || !(element instanceof Element) || shouldSkip(element)) return;
    translateAttributes(element);
    // Attributes on descendants need the same treatment as text nodes; newly
    // inserted fragments often contain nested buttons and inputs.
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (node.nodeType === Node.ELEMENT_NODE &&
            (shouldSkip(node) || ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA'].includes(node.tagName))) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeType === Node.TEXT_NODE) translateTextNode(node);
      else translateAttributes(node);
    }
  }

  const observerOptions = {
    subtree: true, childList: true, characterData: true,
    attributes: true, attributeFilter: attrs
  };
  let observing = false;
  function connectObserver() {
    if (lang !== 'en' || observing) return;
    observer.observe(document.documentElement, observerOptions);
    observing = true;
  }
  function disconnectObserver() {
    observer.disconnect();
    observing = false;
  }

  function mutationRoots(mutations) {
    const roots = new Set();
    function addRoot(root) {
      if (!(root instanceof Element) || !root.isConnected || shouldSkip(root)) return;
      // The Set lives only during this callback and never retains removed DOM.
      for (let parent = root.parentElement; parent; parent = parent.parentElement) {
        if (roots.has(parent)) return;
      }
      for (const existing of roots) if (root.contains(existing)) roots.delete(existing);
      roots.add(root);
    }
    for (const mutation of mutations) {
      if (mutation.type === 'attributes') {
        addRoot(mutation.target);
      } else if (mutation.type === 'characterData') {
        addRoot(mutation.target.parentElement);
      } else {
        for (const node of mutation.addedNodes) {
          addRoot(node.nodeType === Node.TEXT_NODE ? node.parentElement : node);
        }
      }
    }
    return roots;
  }

  function translateRoots(roots) {
    // Disconnect during our synchronous writes. A boolean alone cannot stop
    // MutationObserver callbacks, which are delivered in a later microtask.
    disconnectObserver();
    try {
      for (const root of roots) translateElement(root);
    } finally {
      connectObserver();
    }
  }

  const observer = new MutationObserver((mutations) => {
    if (lang === 'en') translateRoots(mutationRoots(mutations));
  });

  function restoreHebrewUi() {
    disconnectObserver();
    const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const previous = translatedTextNodes.get(node);
      // Do not overwrite a renderer update that has not reached the observer.
      if (previous && node.nodeValue === previous.rendered) node.nodeValue = previous.source;
    }
    for (const element of document.querySelectorAll('*')) {
      const originals = translatedAttrs.get(element);
      if (!originals) continue;
      for (const [attr, previous] of originals) {
        if (element.getAttribute(attr) === previous.rendered) element.setAttribute(attr, previous.source);
      }
    }
    translatedTextNodes = new WeakMap();
    translatedAttrs = new WeakMap();
  }

  function setLanguage(language, direction) {
    const next = normalizeLanguage(language);
    const previous = lang;
    if (previous === 'en' && next !== 'en') restoreHebrewUi();
    lang = next;
    const root = document.documentElement;
    root.lang = next;
    root.dir = next === 'en' ? 'ltr' : (direction === 'ltr' ? 'ltr' : 'rtl');
    if (document.body) document.body.dir = root.dir;
    if (next === 'en') {
      // Repeated activation must not rescan the whole document. Process any
      // queued application changes before disconnecting/reconnecting instead.
      const roots = previous === 'en'
        ? mutationRoots(observer.takeRecords())
        : [document.documentElement];
      translateRoots(roots);
    } else {
      disconnectObserver();
    }
  }

  function t(value) {
    return lang === 'en' ? translateText(String(value ?? '')) : String(value ?? '');
  }

  window.HomeI18n = { setLanguage, translateText, t, get language() { return lang; } };
})();
