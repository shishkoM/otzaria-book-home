(() => {
  'use strict';

  // UI-only translations. Torah/book/plugin/card names and user content are
  // intentionally not translated unless the surrounding UI phrase is known.
  const EN = {
    'דף הבית':'Home','איתור ספר':'Find a book','כולל ספרים אישיים':'Include personal books','חיפוש באוצריא':'Search in Otzaria','פתח את החיפוש המובנה של אוצריא':'Open Otzaria’s built-in search','חיפוש בתוך הספרים':'Search in books','חפש בתוך הספרים':'Search in books',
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
    'אישור':'OK','המשך בעריכה':'Continue editing','חזור לטיוטה הקודמת':'Restore previous draft','חזרה לברירת מחדל':'Reset to default','פירוט תוצאות לפי ספר':'Results by book','טען תוצאות נוספות':'Load more results',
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

  let lang = 'he';
  const attrs = ['title', 'aria-label', 'placeholder'];
  const sacredSelectors = '[data-i18n-skip], .book-title, .card-shortcut-name, .plugin-shortcut-name, .closed-history-item-title, .content-result-title, .content-result-book, .result-title, .book-name, .editor-book-title';
  let translatedTextNodes = new WeakMap();
  let translatedAttrs = new WeakMap();

  function normalizeLanguage(language) {
    const value = String(language ?? '').trim().toLowerCase();
    return (value === 'en' || value.startsWith('en-') || value.startsWith('english')) ? 'en' : 'he';
  }

  function translateText(text) {
    if (lang !== 'en') return String(text ?? '');
    const raw = String(text ?? '');
    const trimmed = raw.trim();
    if (!trimmed) return raw;
    if (EN[trimmed]) return raw.replace(trimmed, EN[trimmed]);
    // Mixed UI + sacred content: translate only the interface prefix and keep
    // the book/example itself untouched.
    if (/^איתור ספר,\s*לדוגמא:\s*/u.test(trimmed)) {
      return raw.replace(trimmed, trimmed.replace(/^איתור ספר,\s*לדוגמא:\s*/u, 'Find a book, for example: '));
    }
    if (/^איתור ספר,\s*לדוגמה:\s*/u.test(trimmed)) {
      return raw.replace(trimmed, trimmed.replace(/^איתור ספר,\s*לדוגמה:\s*/u, 'Find a book, for example: '));
    }

    const patterns = [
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
      [/^קבוצה (\d+)$/u, 'Group $1'], [/^אופן פתיחה לקבוצה (\d+)$/u, 'Opening mode for group $1'],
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
    for (const [re, replacement] of patterns) {
      if (re.test(trimmed)) return raw.replace(trimmed, trimmed.replace(re, replacement));
    }
    return raw;
  }

  function shouldSkip(element) {
    return !!element?.closest?.(sacredSelectors);
  }

  function originalText(node) {
    if (!translatedTextNodes.has(node)) translatedTextNodes.set(node, node.nodeValue ?? '');
    return translatedTextNodes.get(node) ?? '';
  }

  function originalAttr(element, attr) {
    let originals = translatedAttrs.get(element);
    if (!originals) { originals = new Map(); translatedAttrs.set(element, originals); }
    if (!originals.has(attr)) originals.set(attr, element.getAttribute(attr) || '');
    return originals.get(attr) || '';
  }

  function translateTextNode(node) {
    if (lang !== 'en' || !node || node.nodeType !== Node.TEXT_NODE) return;
    const parent = node.parentElement;
    if (!parent || shouldSkip(parent) || ['SCRIPT','STYLE','NOSCRIPT'].includes(parent.tagName)) return;
    const source = originalText(node);
    const after = translateText(source);
    if (node.nodeValue !== after) node.nodeValue = after;
  }

  function translateElement(element) {
    if (lang !== 'en' || !(element instanceof Element) || shouldSkip(element)) return;
    for (const attr of attrs) {
      if (!element.hasAttribute(attr)) continue;
      const source = originalAttr(element, attr);
      const after = translateText(source);
      if (element.getAttribute(attr) !== after) element.setAttribute(attr, after);
    }
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) translateTextNode(node);
  }

  // Dynamic renderers often reuse existing elements and replace textContent.
  // Observe those text changes too, but always translate from the saved Hebrew
  // source and ignore mutations produced by our own translation.
  let translating = false;
  const observer = new MutationObserver((mutations) => {
    if (lang !== 'en' || translating) return;
    translating = true;
    try {
      for (const mutation of mutations) {
        if (mutation.type === 'attributes') {
          const element = mutation.target;
          const attr = mutation.attributeName;
          if (element instanceof Element && attrs.includes(attr) && !shouldSkip(element)) {
            const current = element.getAttribute(attr) || '';
            if (/[֐-׿]/u.test(current)) {
              let originals = translatedAttrs.get(element);
              if (!originals) { originals = new Map(); translatedAttrs.set(element, originals); }
              originals.set(attr, current);
            }
            const source = originalAttr(element, attr);
            const after = translateText(source);
            if (element.getAttribute(attr) !== after) element.setAttribute(attr, after);
          }
          continue;
        }
        if (mutation.type === 'characterData') {
          const node = mutation.target;
          // A renderer changed this node after its previous translation:
          // the new Hebrew value becomes the new source.
          if (node.nodeValue && /[\u0590-\u05FF]/u.test(node.nodeValue)) {
            translatedTextNodes.set(node, node.nodeValue);
          }
          translateTextNode(node);
          continue;
        }
        for (const node of mutation.addedNodes) {
          if (node.nodeType === Node.TEXT_NODE) translateTextNode(node);
          else if (node instanceof Element) translateElement(node);
        }
      }
    } finally {
      translating = false;
    }
  });

  function restoreHebrewUi() {
    translating = true;
    try {
      const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (translatedTextNodes.has(node)) node.nodeValue = translatedTextNodes.get(node);
      }
      for (const element of document.querySelectorAll('*')) {
        const originals = translatedAttrs.get(element);
        if (originals) for (const [attr, original] of originals) element.setAttribute(attr, original);
      }
    } finally {
      translatedTextNodes = new WeakMap();
      translatedAttrs = new WeakMap();
      translating = false;
    }
  }

  function setLanguage(language, direction) {
    const next = normalizeLanguage(language);
    if (lang === 'en' && next !== 'en') restoreHebrewUi();
    lang = next;
    const root = document.documentElement;
    root.lang = next;
    root.dir = next === 'en' ? 'ltr' : (direction === 'ltr' ? 'ltr' : 'rtl');
    if (document.body) document.body.dir = root.dir;
    if (next === 'en' && document.body) {
      translating = true;
      try { translateElement(document.body); } finally { translating = false; }
    }
  }

  observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: attrs });
  function t(value) {
    return lang === 'en' ? translateText(String(value ?? '')) : String(value ?? '');
  }

  window.HomeI18n = { setLanguage, translateText, t, get language() { return lang; } };
})();
