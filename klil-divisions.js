// =========================================================================
// klil-divisions.js — שני תחומים באסקור (17.12.2026, לפי החלטות יורם)
//  * פרגולות, גדרות ושערים (כל הפרופילים הקיימים) / סיסטמות (לפי סדרה: קליל 9000, ובהמשך עוד).
//  * לקוח: "הזמנה חדשה" שואלת קודם באיזה תחום, ואז מוצגים רק הפרופילים של התחום.
//  * הזמנה או הצעה הן מתחום אחד בלבד: אי אפשר לערבב.
//  * מנהל: בלי שאלה; התחום נקבע לפי הפרופיל הראשון בסל או בהצעה.
//  * כל פרופיל שומר תחום וסדרה (division, series). בלי תחום = פרגולות.
//  * פרופיל רגיל בלי משקל מוסתר מהלקוח (חוץ מהפלסטיק KGPL7999 והמסרק KGP1312, ומכירה לפי יחידה).
//  * מחירון חלונות: אותם קודי צבע, מחיר משלו. מחירון בסיסי לכולם + מחירון לכל לקוח.
// נטען אחרי klil-app-core.js, klil-quotes.js ו-klil-admin-nav.js.
// =========================================================================
(function (window, document) {
    'use strict';
    if (window.KlilDivisions) return;

    var P = 'pergola', W = 'windows', C = 'curtain';
    var LABEL = {}; LABEL[P] = 'פרגולות, גדרות ושערים'; LABEL[W] = 'סיסטמות'; LABEL[C] = 'קיר מסך';
    // 20.12 (יורם): קיר מסך (קטלוג אקסטל M50) הוא תחום שלישי, רק למנהל בשלב הזה. כמו סיסטמות הוא לפי סדרה, ולא מתערבב עם שני האחרים
    function serDiv(d) { return d === W || d === C; }
    // 20.12 (יורם): קיר מסך נפתח ללקוח מסוים. השרת שולח את הפרופילים רק למנהל ולמי שנפתח לו, אז אם הם כאן, מותר לו
    var curtainSeen = { v: false, t: 0 };
    // 20.12: גם לפי הסימון שהשרת שולח בפרטי הלקוח המחובר, כי בחירת התחום יכולה להיפתח לפני שהקטלוג צויר
    function custFlag() { try { var c = (typeof currentLoggedCustomer !== 'undefined') ? currentLoggedCustomer : null; return !!(c && !c.isAdmin && (c.curtain === true || c.curtain === 'true')); } catch (e) { return false; } }
    function custCurtain() { if (custFlag()) return true; var n = Date.now(); if (n - curtainSeen.t > 2000) { curtainSeen.v = !!document.querySelector('.item-row[data-division="curtain"]'); curtainSeen.t = n; } return curtainSeen.v; }
    // 17.12 (יורם): כפתורי קבוצה לכל סדרה. פרופיל חדש נכנס לקבוצה לפי תחילת התיאור, או לפי שדה group שנשמר בפרופיל
    // 17.12 (יורם): כל השולבים נכנסים לכנפיים, לא לאחרים
    // 18.12 (יורם): עוד 5 סדרות של קליל, עם אותן קבוצות. פרופיל שמופיע בכמה סדרות הוא כרטיס אחד (seriesList), ובכל סדרה יש לו מספר משלו (serialBySeries)
    var GROUPS = [
        { key: 'rails', label: 'מסילות', re: /^(מסיל|מעבר|משקוף)/ },
        { key: 'sash', label: 'כנפיים', re: /^(כנף|שולב)/ },
        { key: 'jamb', label: 'מזוזות', re: /^מזוז/ },
        { key: 'other', label: 'אחרים', re: null }
    ];
    // 18.12: 4400 ו-4500 הן סדרות ציר (בלי מסילות), אז יש להן קבוצות משלהן לפי תחילת התיאור, כמו ב-9000
    var GROUPS_HINGED = [
        { key: 'frame', label: 'משקופים', re: /^משקוף/ },
        { key: 'sash', label: 'כנפיים', re: /^כנף/ },
        { key: 'mull', label: 'חציצים', re: /^חציץ/ },
        { key: 'bead', label: 'סרגלי זיגוג', re: /^סרגל/ },
        { key: 'other', label: 'אחרים', re: null }
    ];
    // 18.12 (יורם): ב-7000, 9200 ו-9400 כפתור "הלבשות", וכל ההלבשות עוברות אליו מ"אחרים"
    var GROUPS_7000 = GROUPS.slice(0, 3).concat([{ key: 'trim', label: 'הלבשות', re: /^הלבש/ }], GROUPS.slice(3));
    // 18.12 (יורם): 2000 ו-2200 מקבלות כפתורים לפי החלוקה שלהן בקטלוג של קליל. פרופיל שלא שויך נכנס לפרופילי עזר
    var GROUPS_2000 = [
        { key: 'w66', label: 'פרופילים 66 מ"מ', re: null },
        { key: 'w80', label: 'פרופילים 80 מ"מ', re: null },
        { key: 'mull', label: 'מחיצות', re: null },
        { key: 'bead', label: 'סרגלי זיגוג', re: /^סרגל/ },
        { key: 'aux', label: 'פרופילי עזר', re: null }
    ];
    var GROUPS_2200 = [
        { key: 'rails', label: 'מסילות ומזוזות', re: /^(מסיל|מזוז)/ },
        { key: 'sash', label: 'כנפיים', re: /^(כנף|שולב)/ },
        { key: 'blind', label: 'כנף עם צלון', re: null },
        { key: 'bead', label: 'סרגלי זיגוג', re: /^סרגל/ },
        { key: 'aux', label: 'פרופילי עזר', re: null }
    ];
    // 18.12 (יורם): 7500 ובלגי 1300 לפי החלוקה בקטלוג של קליל
    var GROUPS_7500 = [
        { key: 'sash', label: 'כנפיים', re: null },
        { key: 'r2', label: 'מסילות 2 נתיבים', re: null },
        { key: 'r3', label: 'מסילות 3 נתיבים', re: null },
        { key: 'pocket', label: 'חלון כיס', re: null },
        { key: 'gs', label: 'זכוכית ותריס', re: null },
        { key: 'bead', label: 'סרגלי זיגוג', re: null },
        { key: 'trim', label: 'הלבשות', re: null },
        { key: 'aux', label: 'פרופילי עזר', re: null }
    ];
    var GROUPS_1300 = [
        { key: 'shutter', label: 'תריס', re: null },
        { key: 'other', label: 'אחרים', re: null }
    ];
    var GROUPS_1700 = [
        { key: 's36', label: 'כנפיים 3-6 מ"מ', re: null },
        { key: 's1014', label: 'כנפיים 10-14 מ"מ', re: null },
        { key: 'r12', label: 'מסילות 1-2 נתיבים', re: null },
        { key: 'r3', label: 'מסילות 3 נתיבים', re: null },
        { key: 'r45', label: 'מסילות 4-5 נתיבים', re: null },
        { key: 'pocket', label: 'חלון כיס', re: null },
        { key: 'trim', label: 'הלבשות', re: null },
        { key: 'aux', label: 'פרופילי עזר', re: null }
    ];
    var GROUPS_3100 = [
        { key: 'hand', label: 'מסעדי יד', re: null },
        { key: 'glz', label: 'זיגוג', re: null },
        { key: 'post', label: 'עמודים ותחתון', re: null }
    ];
    var GROUPS_10000 = [
        { key: 'm10', label: 'מונובלוק 10', re: null },
        { key: 'm30', label: 'מונובלוק 30', re: null },
        { key: 'm40', label: 'מונובלוק 40', re: null },
        { key: 'rail', label: 'מסילות לתריס', re: null }
    ];
    var GROUPS_8300 = [
        { key: 'cl', label: 'עמודים מרכזי נמוך', re: null },
        { key: 'ch', label: 'עמודים מרכזי גבוה', re: null },
        { key: 'hts', label: 'שרוולים', re: null },
        { key: 'bl', label: 'קורות מרכזי נמוך', re: null },
        { key: 'bh', label: 'קורות מרכזי גבוה', re: null },
        { key: 'bs', label: 'קורות מפוצלות', re: null },
        { key: 'nose', label: 'אפי שור, מכסים ולחצנים', re: null },
        { key: 'hid', label: 'חלון נסתר', re: null },
        { key: 'dk', label: 'חלון DK', re: null },
        { key: 'aux', label: 'פרופילי עזר', re: null },
        { key: 'sp', label: 'פרופילים מיוחדים', re: null }
    ];
    // 18.12 (יורם): ב-8300 יותר מדי כפתורים. קורות, עמודים וחלונות הם כפתור אחד כל אחד, שפותח רשימה
    var MENUS_BY_SERIES = { '8300': [
        { key: 'mcol', label: 'עמודים', all: 'כל העמודים', sub: ['cl', 'ch'] },
        { key: 'mbeam', label: 'קורות', all: 'כל הקורות', sub: ['bl', 'bh', 'bs'] },
        { key: 'mwin', label: 'חלון נסתר ו-DK', all: 'שני החלונות', sub: ['hid', 'dk'] }
    ] };
    var GROUPS_11000 = [
        { key: 'base', label: 'בסיסים ושלבים', re: null },
        { key: 'frame', label: 'משקופים ומסגרות', re: null }
    ];
    var GROUPS_HINGED_TRIM = GROUPS_HINGED.slice(0, 4).concat([{ key: 'trim', label: 'הלבשות', re: /^הלבש/ }], GROUPS_HINGED.slice(4));
    var GROUPS_13000 = [
        { key: 'fin', label: 'גמרים', re: null },
        { key: 'other', label: 'אחרים', re: null }
    ];
    // 18.12: בלגי פלוס 7100 (הזזה), 4100 (ציר) ו-4900 SKY (סדרות שיש רק באתר של קליל), קבוצות לפי סוג הפרופיל
    var GROUPS_7100 = GROUPS.slice(0, 3).concat([{ key: 'bead', label: 'סרגלי זיגוג', re: /^סרגל/ }, { key: 'trim', label: 'הלבשות', re: /^הלבש/ }], GROUPS.slice(3));
    // 18.12: כל ההלבשות במקום אחד, לפי 5 הקבוצות של האתר של קליל; כל כרטיס נשאר גם בסדרה שלו
    var GROUPS_14000 = [
        { key: 'round', label: 'מעוגלות', re: null },
        { key: 'misc', label: 'שונות', re: null },
        { key: 'hidden', label: 'סמויות', re: null },
        { key: 'slope', label: 'משופעות', re: null },
        { key: 'slam', label: 'טריקה', re: null }
    ];
    var GROUPS_BY_SERIES = { '14000': GROUPS_14000, '7100': GROUPS_7100, '4100': GROUPS_HINGED_TRIM, '49000': GROUPS_HINGED.slice(0, 2).concat(GROUPS_HINGED.slice(3)), '5600': GROUPS_HINGED_TRIM, '7600': GROUPS_7000, '2600': GROUPS, '1600': GROUPS_7000, '12000': GROUPS.slice(0, 3), '7800': GROUPS.slice(0, 3), '5800': GROUPS_HINGED, '5400': GROUPS_HINGED, '7400': GROUPS, '13000': GROUPS_13000, '8300': GROUPS_8300, '11000': GROUPS_11000, '10000': GROUPS_10000, '4400': GROUPS_HINGED, '4500': GROUPS_HINGED, '7000': GROUPS_7000, '9200': GROUPS_7000, '9400': GROUPS_7000, '2000': GROUPS_2000, '2200': GROUPS_2200, '4750': GROUPS_HINGED, '47500': GROUPS_HINGED.slice(1), '4900': GROUPS_HINGED, '5500': GROUPS_HINGED, '55000': GROUPS_HINGED, '7500': GROUPS_7500, '1300': GROUPS_1300, '1700': GROUPS_1700, '3100': GROUPS_3100 };
    var GROUP_FALLBACK = { '14000': 'misc', '12000': 'rails', '7800': 'rails', '13000': 'other', '2000': 'aux', '2200': 'aux', '7500': 'aux', '1700': 'aux', '3100': 'hand', '10000': 'rail', '8300': 'aux', '11000': 'frame' };
    // 18.12: ל-4750WW מפתח מספרי 47500 (המספור 47501 והלאה), והשם על הכפתור 'קליל 4750WW'
    var SERIES_LABEL = { '14000': 'קליל הלבשות (כל הסדרות)', '7100': 'קליל בלגי פלוס 7100', '4100': 'קליל בלגי פלוס 4100', '49000': 'קליל 4900 SKY', '5600': 'קליל באוהאוס 5600', '7600': 'קליל באוהאוס 7600', '2600': 'קליל באוהאוס 2600', '1600': 'קליל באוהאוס 1600', '12000': 'קליל רשת באוהאוס', '7800': 'קליל באוהאוס תרמי 7800', '5800': 'קליל באוהאוס תרמי 5800', '5400': 'קליל 5400 ZeroLine', '7400': 'קליל 7400L ZeroLine', '13000': 'קליל משקוף עיוור ZeroLine', '47500': 'קליל 4750WW', '55000': 'קליל 5500D', '1300': 'קליל בלגי 1300', '1700': 'קליל בלגי 1700', '3100': 'קליל 3100 מעקים', '10000': 'קליל מונובלוקים', '8300': 'קליל 8300 מנהטן', '11000': 'קליל קלילרף' };
    var SERIES = ['9000', '1300', '1600', '1700', '2000', '2200', '2600', '3100', '4100', '4400', '4500', '4750', '47500', '4900', '5400', '5500', '55000', '5600', '5800', '7000', '7100', '7400', '7500', '7600', '7800', '8300', '9200', '9400', '10000', '11000', '12000', '13000', '14000', '49000'].map(function (k) { return { key: k, label: SERIES_LABEL[k] || ('קליל ' + k), groups: GROUPS_BY_SERIES[k] || GROUPS, fallback: GROUP_FALLBACK[k] || 'other' }; });
    var NO_WEIGHT_OK = ['KGPL7999', 'KGP1312'];
    // 17.12 (יורם): חריג לפי מק"ט. "מעבר לרשת" (03400) ו"מסילה - מכסה לנתיב" (07651) באחרים, לא במסילות. שאר ה"מעבר" נשארים במסילות.
    var GROUP_BY_CAT = { '*': { '03400': 'other', '07651': 'other' } };
    // 18.12 (יורם): ב-4400 פרופילים שעוברים מ"אחרים" לקבוצה שלהם
    GROUP_BY_CAT['4400'] = { '03400': 'other', '07651': 'other', '03811': 'frame', '04541': 'frame', '04861': 'frame', '03848': 'mull', '04289': 'sash' };
    GROUP_BY_CAT['4500'] = { '03400': 'other', '07651': 'other', '03450': 'frame', '04593': 'frame', '03811': 'frame', '03323': 'frame', '03848': 'mull', '03573': 'frame', '03662': 'frame', '03839': 'mull', '03849': 'sash', '04807': 'sash', '04821': 'frame', '04822': 'frame' };
    GROUP_BY_CAT['7000'] = { '03400': 'other', '07651': 'other', '03323': 'rails', '03662': 'rails', '03754': 'rails', '03757': 'rails', '04833': 'rails', '04973': 'rails', '06890': 'rails', '04744': 'jamb' };
    GROUP_BY_CAT['9400'] = { '03400': 'other', '07651': 'other', '05912': 'rails', '05913': 'rails', '06549': 'sash', '06600': 'sash', '06951': 'sash', '05915': 'rails', '05916': 'rails', '07417': 'sash' };
    GROUP_BY_CAT['9200'] = { '03400': 'other', '07651': 'other', '05912': 'rails', '05913': 'rails', '05915': 'rails', '05916': 'rails', '05295': 'sash', '06549': 'sash', '06600': 'sash', '06951': 'sash' };
    // 18.12: 2000 ו-2200, כל פרופיל לפי הקבוצה שלו בקטלוג של קליל (מהדורה 8)
    GROUP_BY_CAT['2000'] = {'01366': 'w66', '01444': 'w80', '01761': 'w66', '01935': 'w66', '01936': 'aux', '01989': 'aux', '02454': 'w66', '02455': 'w66', '02497': 'w66', '02498': 'bead', '02534': 'w66', '02840': 'w66', '02841': 'w66', '02949': 'w66', '02976': 'w66', '03295': 'bead', '03397': 'w66', '03473': 'w80', '03616': 'w80', '03629': 'mull', '03681': 'w66', '04587': 'bead', '04597': 'aux', '04768': 'aux', '04797': 'w66', '04799': 'bead', '04800': 'bead', '04820': 'aux', '04860': 'w66', '04875': 'bead', '04986': 'w66', '04987': 'w66', '05425': 'mull', '06113': 'bead', '03008': 'aux'};
    GROUP_BY_CAT['2200'] = {'03685': 'aux', '04604': 'aux', '04605': 'aux', '04609': 'sash', '04610': 'sash', '04611': 'sash', '04612': 'sash', '04614': 'aux', '04615': 'bead', '04616': 'bead', '04617': 'bead', '06107': 'aux', '06145': 'rails', '06163': 'blind', '06164': 'blind', '06165': 'blind', '06168': 'blind', '06184': 'aux', '06279': 'bead', '06373': 'aux', '06374': 'rails', '06375': 'rails', '06376': 'blind', '06377': 'blind', '06378': 'blind', '06379': 'blind', '06380': 'rails', '06382': 'bead', '06387': 'blind', '06388': 'blind', '06389': 'blind', '06503': 'rails', '06504': 'rails', '06677': 'blind', '06740': 'blind', '06788': 'aux', '06999': 'blind', '07300': 'blind', '07306': 'bead', '07404': 'blind', '07416': 'sash', '07691': 'sash', '04016': 'aux', '04021': 'aux', '05014': 'aux', '05153': 'aux', '02030': 'aux'};
    // 18.12 (יורם): 4750, 4750WW ו-4900 מקבלות קבוצות לפי החלוקה שלהן בקטלוג של קליל (עמוד 8)
    GROUP_BY_CAT['4750'] = {'05292': 'frame', '05293': 'frame', '06711': 'frame', '06033': 'frame', '06626': 'frame', '07398': 'frame', '07401': 'frame', '07690': 'frame', '07921': 'frame', '07999': 'frame', '07992': 'frame', '07655': 'frame', '07656': 'frame', '06143': 'sash', '06040': 'sash', '05290': 'sash', '05289': 'sash', '06863': 'sash', '05488': 'sash', '05490': 'sash', '08131': 'sash', '08137': 'sash', '07993': 'sash', '05295': 'mull', '06242': 'mull', '06745': 'mull', '06857': 'mull', '05484': 'mull', '06896': 'mull', '07994': 'mull', '05294': 'bead', '05298': 'bead', '06147': 'bead', '05297': 'bead', '05296': 'bead', '06645': 'bead', '05299': 'bead', '06642': 'bead', '06643': 'bead', '06644': 'bead', '06484': 'bead', '06768': 'bead', '06769': 'bead', '06038': 'other', '03685': 'other', '06488': 'other', '07924': 'other', '05076': 'other', '07654': 'other'};
    GROUP_BY_CAT['47500'] = {'06143': 'sash', '06040': 'sash', '05290': 'sash', '05289': 'sash', '06428': 'mull', '06429': 'mull', '06430': 'mull', '06431': 'mull', '06432': 'mull', '06592': 'mull', '05294': 'bead', '06484': 'bead', '06422': 'bead', '06434': 'bead', '06433': 'bead', '06439': 'bead'};
    GROUP_BY_CAT['4900'] = {'05276': 'frame', '06828': 'frame', '06108': 'frame', '06081': 'frame', '05273': 'frame', '05274': 'frame', '08102': 'frame', '05466': 'sash', '05467': 'sash', '05468': 'sash', '05470': 'sash', '05469': 'sash', '08104': 'sash', '08103': 'sash', '06827': 'mull', '05277': 'mull', '06109': 'mull', '06111': 'mull', '06110': 'mull', '05278': 'mull', '05280': 'bead', '05498': 'bead', '06132': 'bead', '05282': 'bead', '05284': 'bead', '06440': 'bead', '05281': 'bead', '05497': 'bead', '06133': 'bead', '05283': 'bead', '05285': 'bead', '05275': 'other', '05472': 'other', '05476': 'other', '00286': 'other', '07003': 'other', '06038': 'other'};
    // 18.12 (יורם): 5500 ו-5500D לפי החלוקה בקטלוג; ל-5500D מפתח 55000 (המספור 55001 והלאה)
    GROUP_BY_CAT['5500'] = {'00285': 'other', '03685': 'other', '05129': 'other', '06119': 'frame', '06120': 'sash', '06121': 'mull', '06122': 'mull', '06123': 'other', '06124': 'bead', '06125': 'bead', '06126': 'sash', '06127': 'frame', '06128': 'bead', '06129': 'mull', '06130': 'mull', '06131': 'mull', '06137': 'other', '06138': 'mull', '06139': 'sash', '06170': 'bead', '06171': 'sash', '06172': 'bead', '06173': 'mull', '06174': 'mull', '06178': 'other', '06224': 'sash', '06225': 'sash', '06226': 'sash', '06227': 'sash', '06269': 'frame', '06270': 'sash', '06272': 'frame', '06275': 'bead', '06276': 'mull', '06277': 'bead', '06289': 'bead', '06290': 'bead', '06292': 'sash', '06293': 'sash', '06417': 'sash', '06418': 'sash', '06419': 'sash', '06420': 'bead', '06421': 'bead', '06422': 'bead', '06488': 'other', '06540': 'sash', '06541': 'sash', '06542': 'bead', '06646': 'other', '06761': 'sash', '06762': 'sash', '06763': 'bead', '06796': 'other', '07075': 'other', '07092': 'other', '07094': 'other', '07384': 'frame', '07422': 'mull', '07440': 'sash', '07924': 'other'};
    GROUP_BY_CAT['55000'] = {'00285': 'other', '03685': 'other', '06122': 'mull', '06123': 'other', '06129': 'mull', '06130': 'mull', '06131': 'mull', '06138': 'mull', '06172': 'bead', '06173': 'mull', '06174': 'mull', '06178': 'other', '06269': 'frame', '06270': 'sash', '06272': 'frame', '06276': 'mull', '06277': 'bead', '06292': 'sash', '06293': 'sash', '06417': 'sash', '06418': 'sash', '06419': 'sash', '06420': 'bead', '06421': 'bead', '06422': 'bead', '06488': 'other', '06540': 'sash', '06541': 'sash', '06542': 'bead', '06796': 'other', '07075': 'other', '07094': 'other', '07422': 'mull'};
    GROUP_BY_CAT['7500'] = {'01612': 'trim', '02696': 'trim', '02775': 'bead', '03310': 'trim', '03311': 'trim', '03355': 'trim', '03356': 'trim', '03357': 'trim', '03358': 'trim', '03400': 'gs', '03634': 'pocket', '03646': 'gs', '03685': 'aux', '03700': 'gs', '03911': 'trim', '04184': 'trim', '04200': 'sash', '04261': 'gs', '04873': 'trim', '04874': 'trim', '04876': 'bead', '05000': 'gs', '05209': 'bead', '05212': 'bead', '05214': 'bead', '05261': 'trim', '05264': 'bead', '05958': 'r2', '05963': 'aux', '05965': 'aux', '05966': 'bead', '05970': 'r2', '05971': 'r3', '05976': 'r2', '05977': 'r3', '05987': 'aux', '05992': 'bead', '05994': 'aux', '05996': 'bead', '05999': 'r3', '06042': 'gs', '06043': 'gs', '06044': 'gs', '06045': 'gs', '06046': 'gs', '06073': 'gs', '06074': 'gs', '06148': 'aux', '06179': 'gs', '06180': 'gs', '06197': 'r3', '06198': 'r3', '06251': 'sash', '06252': 'sash', '06480': 'sash', '06481': 'sash', '06482': 'r2', '06483': 'r2', '06488': 'trim', '06507': 'sash', '06508': 'r2', '06509': 'r3', '06510': 'pocket', '06524': 'sash', '06525': 'sash', '06585': 'r2', '06586': 'r3', '06587': 'r2', '06588': 'r3', '06589': 'r2', '06590': 'r3', '06591': 'r2', '06603': 'r2', '06604': 'r3', '06646': 'trim', '06872': 'r2', '07317': 'sash', '07327': 'sash', '07412': 'r2', '07470': 'r2', '07579': 'r2', '03961': 'trim'};
    GROUP_BY_CAT['1300'] = {'02157': 'shutter', '04935': 'other', '04949': 'other', '05000': 'shutter', '05270': 'shutter', '05271': 'shutter', '05272': 'shutter', '05891': 'shutter', '05983': 'other'};
    // 18.12 (יורם): בלגי 1700 ומעקים 3100 לפי החלוקה בקטלוג
    GROUP_BY_CAT['1700'] = {'02157': 'aux', '03310': 'trim', '03355': 'trim', '03356': 'trim', '03357': 'trim', '03358': 'trim', '03699': 'aux', '03911': 'trim', '04240': 'trim', '04252': 'aux', '04253': 'aux', '04534': 'trim', '04785': 'aux', '04873': 'trim', '04874': 'trim', '04901': 's36', '04902': 's36', '04903': 's36', '04909': 'r12', '04910': 'r12', '04911': 'r12', '04914': 'r12', '04915': 'r12', '04917': 'r12', '04918': 'r12', '04919': 'r12', '04920': 'r12', '04921': 'aux', '04922': 'aux', '04923': 'r3', '04924': 'r3', '04925': 'r3', '04926': 'r3', '04928': 'r3', '04929': 's36', '04930': 's1014', '04931': 's1014', '04932': 's1014', '04933': 's1014', '04934': 'aux', '04935': 's36', '04936': 's1014', '04937': 's36', '04938': 's1014', '04941': 'pocket', '04942': 'pocket', '04949': 'aux', '04950': 'aux', '04952': 'r12', '04953': 'r12', '04954': 'r12', '04956': 'r12', '04957': 'r12', '04961': 'r3', '04962': 'r12', '04963': 'r12', '04964': 'r12', '04966': 'r12', '04967': 'r12', '05000': 'aux', '05235': 'aux', '05260': 'aux', '05266': 'pocket', '05267': 'pocket', '05268': 'pocket', '05269': 'pocket', '05270': 'aux', '05271': 'aux', '05272': 'aux', '05429': 'r45', '05430': 'r45', '05970': 'r12', '06037': 's36', '06179': 'pocket', '06180': 'pocket', '06476': 'r45', '06477': 'r45', '06478': 'r12', '06479': 'aux', '06488': 'trim', '06505': 'aux', '06925': 'r12', '06926': 'r12', '07307': 'trim', '03961': 'trim', '00115': 'aux'};
    GROUP_BY_CAT['3100'] = {'04529': 'glz', '05940': 'hand', '06185': 'hand', '06933': 'post', '07122': 'post', '07551': 'post', '60342': 'glz', '60362': 'hand', '61689': 'hand', '07550': 'hand', '62020': 'hand'};
    // 18.12 (יורם): מונובלוקים לפי החלוקה בקטלוג
    GROUP_BY_CAT['10000'] = {'03813': 'm10', '03814': 'm10', '03815': 'm10', '03816': 'm10', '03817': 'm10', '03958': 'm10', '03959': 'm10', '07383': 'm10', '03311': 'm30', '03905': 'm30', '04191': 'm30', '04276': 'm30', '04727': 'm30', '04728': 'm30', '04729': 'm30', '04730': 'm30', '04758': 'm30', '04771': 'm30', '06906': 'm30', '08141': 'm30', '04321': 'm40', '06026': 'm40', '06027': 'm40', '06153': 'm40', '06186': 'm40', '06522': 'm40', '06670': 'm40', '06671': 'm40', '06730': 'm40', '06920': 'm40', '07693': 'm40', '02652': 'rail', '03864': 'rail', '04188': 'rail', '04922': 'rail', '06079': 'rail', '06624': 'rail', '06706': 'rail', '06707': 'rail', '06757': 'rail', '06787': 'rail', '06921': 'rail', '06922': 'rail'};
    // 18.12 (יורם): 8300 וקלילרף לפי החלוקה בקטלוג
    GROUP_BY_CAT['8300'] = {"06892": "cl", "06280": "cl", "05348": "cl", "05345": "cl", "05340": "cl", "06783": "cl", "05337": "cl", "06093": "cl", "05332": "cl", "05328": "cl", "06259": "cl", "06096": "cl", "05978": "cl", "06097": "cl", "05979": "cl", "05850": "cl", "06856": "cl", "06965": "cl", "07533": "cl", "07559": "cl", "07583": "cl", "07676": "cl", "07760": "cl", "07814": "cl", "07823": "cl", "07832": "cl", "07918": "cl", "08120": "cl", "08132": "cl", "08189": "cl", "08249": "cl", "08250": "cl", "08257": "cl", "08285": "cl", "05350": "ch", "05347": "ch", "05342": "ch", "05302": "ch", "05334": "ch", "05448": "ch", "05330": "ch", "06218": "ch", "06245": "ch", "06515": "ch", "06392": "ch", "06391": "ch", "07602": "ch", "07603": "ch", "07605": "ch", "07991": "ch", "06814": "hts", "05692": "hts", "05673": "hts", "05691": "hts", "05690": "hts", "05689": "hts", "05688": "hts", "08135": "hts", "08190": "hts", "08251": "hts", "08252": "hts", "05349": "bl", "06729": "bl", "05346": "bl", "05341": "bl", "05338": "bl", "06629": "bl", "05333": "bl", "06094": "bl", "06095": "bl", "06099": "bl", "05359": "bl", "05329": "bl", "06039": "bl", "05362": "bl", "06893": "bl", "06894": "bl", "06897": "bl", "06928": "bl", "07334": "bl", "07534": "bl", "07561": "bl", "07632": "bl", "07675": "bl", "07729": "bl", "07731": "bl", "07772": "bl", "07773": "bl", "07815": "bl", "07824": "bl", "07833": "bl", "07834": "bl", "07859": "bl", "07860": "bl", "07996": "bl", "07998": "bl", "08124": "bl", "08133": "bl", "08134": "bl", "08253": "bl", "08255": "bl", "08286": "bl", "05354": "bh", "05314": "bh", "05317": "bh", "05343": "bh", "05303": "bh", "05335": "bh", "05331": "bh", "05357": "bh", "05426": "bh", "05387": "bh", "06393": "bh", "06294": "bh", "05315": "bh", "06533": "bh", "07604": "bh", "07606": "bh", "07609": "bh", "05367": "bs", "05364": "bs", "05408": "bs", "05407": "bs", "05405": "bs", "05404": "bs", "06511": "nose", "05409": "nose", "06236": "nose", "06887": "nose", "05419": "nose", "06228": "nose", "06056": "nose", "05486": "nose", "06618": "nose", "06619": "nose", "06423": "nose", "06424": "nose", "06425": "nose", "06426": "nose", "06830": "nose", "06829": "nose", "03569": "nose", "06427": "nose", "06295": "nose", "06623": "nose", "05395": "nose", "06381": "nose", "06718": "nose", "06719": "nose", "06909": "nose", "06910": "nose", "06934": "nose", "06936": "nose", "06937": "nose", "06946": "nose", "06993": "nose", "07313": "nose", "07393": "nose", "07535": "nose", "07536": "nose", "07537": "nose", "07538": "nose", "07547": "nose", "07611": "nose", "07633": "nose", "07640": "nose", "07644": "nose", "07730": "nose", "07732": "nose", "07988": "nose", "08118": "nose", "08266": "nose", "08267": "nose", "08268": "nose", "08272": "nose", "06452": "hid", "06263": "hid", "06101": "hid", "06169": "hid", "06107": "hid", "06209": "hid", "06838": "hid", "06208": "hid", "06514": "hid", "05393": "hid", "06193": "hid", "06199": "hid", "06932": "hid", "06994": "hid", "06995": "hid", "07381": "hid", "07413": "hid", "07424": "hid", "07425": "hid", "07441": "hid", "07442": "hid", "07443": "hid", "07451": "hid", "07526": "hid", "07527": "hid", "07622": "hid", "07652": "hid", "07661": "hid", "07673": "hid", "07822": "hid", "07847": "hid", "07848": "hid", "07849": "hid", "06219": "dk", "06223": "dk", "06864": "dk", "06220": "dk", "06247": "dk", "07703": "dk", "05384": "aux", "06200": "aux", "06888": "aux", "06816": "aux", "06620": "aux", "06823": "aux", "06229": "aux", "06797": "aux", "06257": "aux", "06243": "aux", "05399": "aux", "06516": "aux", "05428": "aux", "05368": "aux", "06395": "aux", "06385": "aux", "06785": "aux", "06383": "aux", "05483": "aux", "06291": "aux", "04482": "aux", "05956": "aux", "05316": "aux", "06810": "aux", "06811": "aux", "06939": "aux", "06942": "aux", "07335": "aux", "07405": "aux", "07452": "aux", "07586": "aux", "07845": "aux", "08263": "aux", "61459": "aux", "06625": "sp", "06189": "sp", "06873": "sp", "06319": "sp", "06869": "sp", "06874": "sp", "06673": "sp", "06875": "sp", "06721": "sp", "06870": "sp", "06717": "sp", "06411": "sp", "06412": "sp", "06527": "sp", "06528": "sp", "06521": "sp", "06287": "sp", "06722": "sp", "06723": "sp", "06728": "sp", "06725": "sp", "06726": "sp", "06727": "sp", "06402": "sp", "06403": "sp", "06813": "sp", "06188": "sp", "06405": "sp", "06406": "sp", "06408": "sp", "06409": "sp", "06413": "sp", "06415": "sp", "06416": "sp", "06848": "sp", "06640": "sp", "06630": "sp", "06641": "sp", "06908": "sp", "06938": "sp", "06940": "sp", "06941": "sp", "06996": "sp", "07314": "sp", "07400": "sp", "07544": "sp", "07545": "sp", "07546": "sp", "07585": "sp", "07618": "sp", "07658": "sp", "07674": "sp", "07762": "sp", "07763": "sp", "07771": "sp", "07835": "sp", "07836": "sp", "07837": "sp", "07838": "sp", "07839": "sp", "07841": "sp", "07842": "sp", "07844": "sp", "07866": "sp", "07867": "sp", "07987": "sp"};
    GROUP_BY_CAT['11000'] = {"04824": "base", "04825": "base", "04826": "base", "04827": "base", "07430": "base", "06273": "base", "06274": "base", "05481": "base", "04864": "frame", "07997": "frame", "04859": "frame", "05482": "frame", "07426": "frame", "07427": "frame", "07428": "frame"};
    // 18.12: באוהאוס ו-ZeroLine (סדרות שיש רק באתר של קליל), קבוצות לפי סוג הפרופיל
    GROUP_BY_CAT['5600'] = {"06966": "frame", "06969": "frame", "07342": "frame", "07343": "frame", "07346": "frame", "07353": "frame", "07354": "frame", "07418": "frame", "07449": "frame", "07648": "frame", "07649": "frame", "06028": "sash", "06968": "sash", "07344": "sash", "07345": "sash", "07349": "sash", "07350": "sash", "07351": "sash", "07371": "sash", "07372": "sash", "07373": "sash", "07374": "sash", "07419": "sash", "07420": "sash", "07440": "sash", "07450": "sash", "07453": "sash", "07454": "sash", "07455": "sash", "07341": "mull", "07355": "mull", "07414": "mull", "07456": "mull", "07571": "mull", "07570": "mull", "06970": "bead", "06971": "bead", "06982": "bead", "07356": "bead", "07375": "bead", "06447": "trim", "06789": "trim", "07307": "trim", "02088": "other", "03685": "other", "07136": "other", "07457": "other", "07552": "other", "07671": "other", "02013": "other"};
    GROUP_BY_CAT['7600'] = {"07491": "rails", "07492": "rails", "07493": "rails", "07520": "rails", "07521": "rails", "07522": "rails", "07523": "rails", "07529": "rails", "07541": "rails", "07542": "rails", "07543": "rails", "07624": "rails", "07625": "rails", "07620": "rails", "07466": "rails", "07971": "rails", "07733": "rails", "04252": "sash", "04253": "sash", "07483": "sash", "07484": "sash", "07485": "sash", "07486": "sash", "07487": "sash", "07488": "sash", "07489": "sash", "07490": "sash", "07516": "sash", "07525": "sash", "07553": "sash", "07554": "sash", "07584": "sash", "07641": "sash", "07642": "sash", "07643": "sash", "07464": "sash", "07465": "sash", "07467": "sash", "07469": "sash", "07494": "sash", "07495": "sash", "07496": "sash", "07600": "sash", "07645": "sash", "07646": "sash", "07647": "sash", "08119": "sash", "05922": "jamb", "07517": "jamb", "07518": "jamb", "07519": "jamb", "07623": "jamb", "03911": "trim", "02088": "other", "06971": "other", "06982": "other", "07341": "other", "07375": "other", "07571": "other", "07524": "other", "07570": "other", "05028": "other"};
    GROUP_BY_CAT['2600'] = {"07629": "rails", "07707": "rails", "07708": "rails", "07709": "rails", "07721": "rails", "07722": "rails", "07825": "rails", "07923": "rails", "07925": "rails", "07995": "rails", "07631": "sash", "07704": "sash", "07705": "sash", "07706": "sash", "07720": "sash", "07724": "sash", "07807": "sash", "07808": "sash", "07809": "sash", "07826": "sash", "07827": "sash", "07799": "sash", "07983": "sash", "07985": "sash", "07630": "jamb", "07710": "jamb", "07723": "jamb", "07711": "other", "07712": "other", "07713": "other", "07714": "other", "07715": "other", "07861": "other", "07986": "other", "07984": "other", "08106": "other", "08105": "other", "08107": "other", "08108": "other", "02097": "other", "08109": "other"};
    GROUP_BY_CAT['1600'] = {"07563": "rails", "07590": "rails", "07591": "rails", "07594": "rails", "07598": "rails", "07698": "rails", "07699": "rails", "07700": "rails", "07764": "rails", "07765": "rails", "07766": "rails", "07767": "rails", "07768": "rails", "07508": "sash", "07565": "sash", "07568": "sash", "07569": "sash", "07572": "sash", "07573": "sash", "07574": "sash", "07575": "sash", "07587": "sash", "07588": "sash", "07619": "sash", "07514": "jamb", "07593": "jamb", "07726": "jamb", "07727": "jamb", "07728": "jamb", "07737": "jamb", "07758": "trim", "07759": "trim", "02088": "other", "03685": "other", "06971": "other", "06982": "other", "07375": "other", "07571": "other", "07570": "other", "02014": "other"};
    GROUP_BY_CAT['12000'] = {"07627": "rails", "07629": "rails", "07553": "sash", "07554": "sash", "07631": "sash", "07628": "jamb", "07630": "jamb"};
    GROUP_BY_CAT['7800'] = {"07627": "rails", "07629": "rails", "S78021": "rails", "78020": "rails", "P1014": "rails", "P1015": "rails", "P1016": "rails", "P1017": "rails", "07553": "sash", "07554": "sash", "07631": "sash", "78001": "sash", "78002": "sash", "78003": "sash", "78004": "sash", "78005": "sash", "78006": "sash", "78007": "sash", "78008": "sash", "78009": "sash", "P1012": "sash", "07628": "jamb", "07630": "jamb"};
    GROUP_BY_CAT['5800'] = {"58005": "frame", "58020": "frame", "58021": "frame", "07440": "sash", "58001": "sash", "58003": "sash", "58006": "sash", "07571": "mull", "58022": "mull", "58023": "mull", "58010": "bead", "02088": "other", "58004": "other"};
    GROUP_BY_CAT['5400'] = {"06972": "frame", "07359": "frame", "06974": "sash", "07376": "sash", "07377": "sash", "07378": "sash", "07379": "sash", "07380": "sash", "06973": "mull", "06978": "mull", "06976": "bead", "06977": "bead", "07385": "bead", "07386": "bead", "07387": "bead", "07388": "bead", "07389": "bead", "07423": "other"};
    GROUP_BY_CAT['7400'] = {"07627": "rails", "07629": "rails", "07753": "rails", "07972": "rails", "07818": "rails", "07864": "rails", "07865": "rails", "07855": "rails", "07973": "rails", "07750": "rails", "07816": "rails", "07863": "rails", "07976": "rails", "08242": "rails", "08243": "rails", "08244": "rails", "08245": "rails", "S78021": "rails", "07553": "sash", "07554": "sash", "07631": "sash", "07799": "sash", "07819": "sash", "07820": "sash", "07831": "sash", "07803": "sash", "07821": "sash", "07830": "sash", "07852": "sash", "07887": "sash", "07889": "sash", "07754": "sash", "07853": "sash", "07854": "sash", "07890": "sash", "08110": "sash", "08112": "sash", "08114": "sash", "08115": "sash", "08116": "sash", "08117": "sash", "08246": "sash", "08247": "sash", "08145": "sash", "07628": "jamb", "07630": "jamb", "07755": "jamb", "07802": "jamb", "07751": "jamb", "07800": "jamb", "07752": "jamb", "07926": "other", "07978": "other"};
    GROUP_BY_CAT['13000'] = {"08231": "fin", "08232": "fin", "08233": "fin", "08234": "fin", "08235": "fin", "08237": "fin", "08227": "other", "08228": "other", "08229": "other", "08230": "other", "08236": "other", "07113": "other"};
    // 18.12: בלגי פלוס 7100, 4100 ו-4900 SKY
    GROUP_BY_CAT['7100'] = {"07941": "rails", "07943": "rails", "07946": "rails", "07950": "rails", "07953": "rails", "07954": "rails", "07955": "rails", "07956": "rails", "07959": "rails", "07960": "rails", "07939": "rails", "07942": "rails", "07945": "rails", "07949": "rails", "07951": "rails", "07957": "rails", "07958": "rails", "07944": "rails", "07952": "rails", "07977": "rails", "03646": "sash", "03700": "sash", "04200": "sash", "04252": "sash", "04253": "sash", "06046": "sash", "06510": "sash", "07933": "sash", "07935": "sash", "07936": "sash", "07937": "sash", "07932": "sash", "07934": "sash", "07979": "sash", "08218": "sash", "05994": "jamb", "06044": "jamb", "06045": "jamb", "07947": "jamb", "07879": "jamb", "07948": "jamb", "07940": "jamb", "04876": "bead", "05209": "bead", "05210": "bead", "05212": "bead", "05213": "bead", "05214": "bead", "05264": "bead", "05265": "bead", "05966": "bead", "05992": "bead", "07968": "bead", "07967": "bead", "07962": "bead", "07969": "bead", "03311": "trim", "03911": "trim", "07885": "trim", "01714": "other", "02157": "other", "03400": "other", "03685": "other", "04261": "other", "05000": "other", "05965": "other", "06179": "other", "06180": "other", "07875": "other", "07938": "other", "05139": "other"};
    GROUP_BY_CAT['4100'] = {"06475": "frame", "07870": "frame", "07893": "frame", "07895": "frame", "07956": "frame", "07957": "frame", "08194": "frame", "08196": "frame", "08208": "frame", "04200": "sash", "04253": "sash", "05208": "sash", "07899": "sash", "08195": "sash", "08211": "sash", "08212": "sash", "08213": "sash", "08214": "sash", "08197": "sash", "08198": "sash", "08215": "sash", "08209": "sash", "08200": "sash", "08206": "sash", "08207": "sash", "07875": "mull", "07872": "mull", "08203": "mull", "08201": "mull", "08202": "mull", "08205": "mull", "08204": "mull", "08210": "mull", "04876": "bead", "05209": "bead", "05210": "bead", "05212": "bead", "05213": "bead", "05214": "bead", "05239": "bead", "05264": "bead", "05265": "bead", "07885": "trim", "07911": "trim", "03685": "other", "05235": "other", "06062": "other", "07912": "other"};
    GROUP_BY_CAT['49000'] = {"06952": "frame", "07462": "frame", "05468": "sash", "06953": "sash", "06954": "sash", "06956": "sash", "06957": "sash", "06959": "sash", "06960": "sash", "07390": "sash", "07391": "sash", "07392": "sash", "06977": "bead", "07386": "bead", "07387": "bead", "07388": "bead", "06958": "bead", "00286": "other"};
    GROUP_BY_CAT['14000'] = {"01612": "round", "02362": "round", "02444": "round", "02696": "round", "02970": "round", "02971": "round", "02972": "round", "03394": "round", "03486": "round", "03665": "round", "03676": "round", "03721": "round", "04195": "round", "04240": "round", "04265": "round", "04743": "round", "04828": "round", "04832": "round", "04848": "round", "06774": "round", "06775": "round", "01820": "misc", "01821": "misc", "91104": "misc", "91106": "misc", "91842": "misc", "91846": "misc", "93416": "misc", "07922": "misc", "02330": "hidden", "02822": "hidden", "03772": "hidden", "93413": "hidden", "08287": "hidden", "02968": "slope", "02969": "slope", "03310": "slam", "03311": "slam", "03355": "slam", "03356": "slam", "03357": "slam", "03358": "slam", "03911": "slam", "04184": "slam", "04534": "slam", "04873": "slam", "04874": "slam", "05261": "slam", "06447": "slam", "06488": "slam", "06646": "slam", "06789": "slam", "06791": "slam", "07307": "slam", "03961": "slam"};
    // 20.12: קיר מסך M50, הקבוצות לפי הכותרות בקטלוג של אקסטל. חמש הקבוצות הקטנות בכפתור רשימה אחד
    var GROUPS_M50 = [
        { key: 'col', label: 'עמודים', re: null },
        { key: 'beam', label: 'קורות', re: null },
        { key: 'cover', label: 'מכסים', re: null },
        { key: 'bead', label: 'סרגלי זיגוג', re: null },
        { key: 'riser', label: 'הגבהות', re: null },
        { key: 'bond', label: 'פרופילי הדבקה', re: null },
        { key: 'frame', label: 'מסגרות', re: null },
        { key: 'exp', label: 'מחברי התפשטות', re: null },
        { key: 'aux', label: 'פרופילי עזר', re: null }
    ];
    MENUS_BY_SERIES['50000'] = [{ key: 'mmore', label: 'עזר וחיבורים', all: 'כל העזר והחיבורים', sub: ['riser', 'bond', 'frame', 'exp', 'aux'] }];
    var SERIES_C = [{ key: '50000', label: 'אקסטל M50', groups: GROUPS_M50, fallback: 'aux' }];
    var SER_ALL = SERIES.concat(SERIES_C);
    function seriesDivOf(k) { for (var i = 0; i < SERIES_C.length; i++) if (SERIES_C[i].key === k) return C; return W; }
    var st = { menuOpen: '', group: 'all', active: null, winBase: {}, winEdits: {}, winMine: null, winLoaded: false };

    // ---------- עזרים ----------
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function toast(m, t) { try { if (typeof showToast === 'function') showToast(m, t || 'info'); else alert(m); } catch (e) {} }
    function isAdmin() { try { return typeof isAdminAuthenticated !== 'undefined' && !!isAdminAuthenticated; } catch (e) { return false; } }
    function cart() { try { return (typeof orderCart !== 'undefined' && Array.isArray(orderCart)) ? orderCart : []; } catch (e) { return []; } }
    // 18.12: בזמן סינון אחד קוראים את מפת הפרופילים פעם אחת (במקום פעם לכל שורה, כ-2.4MB בכל קריאה). זה מה שהאט מעבר בין סדרות
    var emRun = null, emCache = { raw: null, map: null };
    // 18.12: הרשימה מפוענחת מחדש רק כשהיא השתנתה בדפדפן (במקום כ-2MB בכל קריאה)
    function editsRaw() { try { return (typeof safeGetStorage === 'function' && typeof STORAGE_KEY_PROFILE_EDITS !== 'undefined') ? safeGetStorage(STORAGE_KEY_PROFILE_EDITS) : null; } catch (e) { return null; } }
    // 20.12 (יורם, איטיות ברשימת הפרופילים): בתוך אותה פעולה הרשימה נקראת פעם אחת. קודם כל מספר פרופיל קרא מחדש כ-2MB מהדפדפן (פעמיים לכל אחת מ-1,906 השורות)
    var emTick = null;
    function editsMap() {
        if (emRun) return emRun;
        if (emTick) return emTick;
        var mm = editsMapRead();
        emTick = mm; setTimeout(function () { emTick = null; }, 0);
        return mm;
    }
    function editsMapRead() {
        try {
            var raw = editsRaw();
            if (typeof raw === 'string' && raw && raw === emCache.raw && emCache.map) return emCache.map;
            var m = (typeof getSavedProfileEditsMap === 'function' ? getSavedProfileEditsMap().edits : null) || {};
            if (typeof raw === 'string' && raw) { emCache.raw = raw; emCache.map = m; }
            return m;
        } catch (e) { return {}; }
    }
    function seriesLabel(k) { for (var i = 0; i < SER_ALL.length; i++) if (SER_ALL[i].key === k) return SER_ALL[i].label; return k ? ('סדרה ' + k) : ''; }
    function rowById(id) { if (!id) return null; try { return document.querySelector('.item-row[data-id="' + String(id).replace(/"/g, '') + '"]'); } catch (e) { return null; } }
    function profileDiv(id) {
        var e = editsMap()[String(id)];
        if (e && serDiv(e.division)) return { division: e.division, series: String(e.series || ''), seriesList: seriesListOf(e) };
        var r = rowById(id);
        if (r && serDiv(r.dataset.division)) return { division: r.dataset.division, series: r.dataset.series || '', seriesList: (r.dataset.slist || '').split(',').filter(Boolean) };
        return { division: P, series: '', seriesList: [] };
    }
    // כל הסדרות של פרופיל, סדרת הבית ראשונה
    function seriesListOf(e) {
        var out = [], h = e && e.series ? String(e.series) : '';
        if (h) out.push(h);
        if (e && Array.isArray(e.seriesList)) e.seriesList.forEach(function (x) { x = String(x); if (x && out.indexOf(x) === -1) out.push(x); });
        return out;
    }
    function inSer(r, s) {
        if (!s) return false;
        var l = r.dataset.slist;
        return l ? (',' + l + ',').indexOf(',' + s + ',') !== -1 : (r.dataset.series || '') === s;
    }
    function searchQ() { var si = document.getElementById('searchInput'); return si ? String(si.value || '').trim() : ''; }
    // 18.12 (יורם, איטיות בחיפוש): החיפוש רץ פעם אחת, כשמפסיקים להקליד לרגע (לא בכל אות, ולא שלוש פעמים לאות)
    var sqTimer = null, scoreEff = null;
    function runSearch() { sqTimer = null; try { if (typeof window.filterItems === 'function') window.filterItems(); } catch (e) {} try { applyFilter(); } catch (e) {} }
    function onSearchKey(ev) {
        if (!ev.target || ev.target.id !== 'searchInput') return;
        if (ev.type === 'keyup' && ev.key && ev.key.length > 1 && ev.key !== 'Enter' && ev.key !== 'Backspace' && ev.key !== 'Delete') return; // חצים, Shift וכו'
        if (sqTimer) clearTimeout(sqTimer);
        sqTimer = setTimeout(runSearch, ev.key === 'Enter' ? 0 : 250);
    }
    document.addEventListener('click', function (ev) {
        if (!st.menuOpen) return;
        var t = ev.target;
        if (t && t.closest && t.closest('.kdiv-dd')) return;
        st.menuOpen = ''; try { applyFilter(); } catch (e) {}
    }, true);
    document.addEventListener('input', onSearchKey, true);
    document.addEventListener('keyup', onSearchKey, true);
    // תיבת החיפוש קראה לחיפוש ישירות בכל אות. מעבירים את זה לחיפוש שמחכה להפסקה
    function detachInlineSearch() { var si = document.getElementById('searchInput'); if (si && si.getAttribute('onkeyup')) { si.removeAttribute('onkeyup'); si.onkeyup = null; } }
    function activeSeries() { var e = effective(); return (e && serDiv(e.division) && e.series) ? e.series : ''; }
    function itemDiv(it) {
        if (!it) return P;
        if (it.division === W || it.division === P || it.division === C) return it.division;
        return it.itemId ? profileDiv(it.itemId).division : P;
    }
    function cartDiv() {
        var c = cart();
        for (var i = 0; i < c.length; i++) if (c[i] && (c[i].itemId || c[i].division)) {
            var d = itemDiv(c[i]);
            return { division: d, series: serDiv(d) ? String(c[i].series || profileDiv(c[i].itemId).series || '') : '' };
        }
        return null;
    }
    function weightOk(row) {
        var raw = String(row.dataset.weight || '');
        if (parseFloat(raw) > 0) return true;
        if (/יחידה/.test(raw)) return true; // מכירה לפי יחידה
        return NO_WEIGHT_OK.indexOf(String(row.dataset.cat || '').trim().toUpperCase()) !== -1;
    }
    function imgOk(row) {
        var img = row.querySelector('.item-img');
        var src = img ? (img.getAttribute('src') || '') : '';
        if (!src) return false;
        try { if (typeof DEFAULT_PROFILE_SVG !== 'undefined' && src === DEFAULT_PROFILE_SVG) return false; } catch (e) {}
        return true;
    }

    // ---------- סימון השורות והסינון ----------
    var css = document.createElement('style');
    css.textContent =
        '#main-app .item-row.kdiv-out{display:none!important}' +
        'body.kdiv-cust #main-app .item-row[data-kdiv-noweight="1"]{display:none!important}' +
        '#main-app .category-section.kdiv-empty{display:none!important}' +
        '#kdivBar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:#f1f5fb;border:1px solid #c9d6ea;border-right:4px solid #c9a227;border-radius:10px;padding:6px 12px;margin:6px 0 8px;font-size:0.95rem;color:#002060}' +
        '.top-sticky-area > #kdivBar{max-width:1180px;margin:6px auto 0;box-sizing:border-box}' +
        '@media (min-width:901px){body.kdiv-stk-on .cart-section{top:calc(var(--kdiv-stk-h,140px) + 10px) !important;max-height:calc(100vh - var(--kdiv-stk-h,140px) - 30px) !important}}' +
        '#kdivBar .kdiv-swb{margin-inline-start:auto;display:flex;gap:6px;flex-wrap:wrap}' +
        '#kdivBar .kdiv-ser{font-weight:800;font-size:1.05rem}#kdivBar .kdiv-sw{background:#fff;border:1px solid #002060;color:#002060;border-radius:8px;padding:5px 12px;cursor:pointer;font-weight:700}' +
        '#main-app .category-section.kdiv-wsec > .category-title{display:none!important}' +
        // 18.12: בסדרה שבה נמצאים השורות מסודרות לפי המספר בסדרה (order), בלי להזיז אותן בדף
        '#main-app .category-section.kdiv-wsec{display:flex;flex-direction:column}' +
        // כל פרופילי הסיסטמות יושבים בקטגוריה אחת. אצל המנהל, בלי סדרה נבחרת, הכותרת שלה "סיסטמות" (השם השמור לא משתנה)
        '#main-app #cat-k9000 > .category-title{font-size:0!important}' +
        '#main-app #cat-k9000 > .category-title::after{content:"סיסטמות (כל הסדרות)";font-size:0.95rem}' +
        '.kdiv-gchip{display:inline-block;background:#fef9e7;color:#002060;border:1px solid #c9a227;border-radius:999px;padding:0 8px;font-size:0.75rem;font-weight:700;margin:2px 0 3px;white-space:nowrap}' +
        '.kdiv-btag{display:inline-block;margin-inline-end:10px;background:#fff;color:#002060;font-weight:800;padding:2px 10px;border-radius:999px;font-size:0.85rem;white-space:nowrap}' +
        '#main-app .category-section .item-row.kdiv-gout{display:none!important}' +
        '.kdiv-groups{display:flex;flex-wrap:wrap;gap:6px}.kdiv-groups button{background:#fff;border:1.5px solid #c9d6ea;color:#002060;border-radius:999px;padding:5px 14px;cursor:pointer;font-weight:700;font-size:0.9rem}' +
        '.kdiv-groups button.on{background:#002060;color:#fff;border-color:#002060}' +
        '.kdiv-dd{position:relative;display:inline-block}.kdiv-ddl{position:absolute;top:calc(100% + 4px);right:0;z-index:1001;background:#fff;border:1px solid #c9d6ea;border-radius:10px;box-shadow:0 6px 18px rgba(0,32,96,.18);padding:6px;display:flex;flex-direction:column;gap:4px;min-width:210px}' +
        '.kdiv-ddl button{text-align:right;border-radius:8px!important;white-space:nowrap}' +
        '#kdivEmpty{background:#fff7e6;border:1px solid #f0d7a1;border-radius:10px;padding:14px;margin:8px 0;color:#7a5a00;text-align:center}' +
        '.kdiv-ov{position:fixed;inset:0;background:rgba(0,20,60,.45);z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px}' +
        '.kdiv-card{background:#fff;border-radius:16px;max-width:560px;width:100%;padding:22px 22px 18px;box-shadow:0 20px 60px rgba(0,0,0,.25);direction:rtl;max-height:90vh;overflow:auto}' +
        '.kdiv-card h3{margin:0 0 4px;color:#002060;font-size:1.25rem}.kdiv-card .kdiv-sub{color:#64748b;margin:0 0 16px;font-size:0.92rem}' +
        '.kdiv-big{display:block;width:100%;text-align:right;background:#f8fafc;border:2px solid #d5deeb;border-radius:12px;padding:16px 18px;margin:0 0 10px;cursor:pointer;font-size:1.08rem;font-weight:800;color:#002060}' +
        '.kdiv-big:hover{border-color:#c9a227;background:#fffdf5}.kdiv-big small{display:block;font-weight:500;color:#64748b;font-size:0.85rem;margin-top:3px}' +
        '.kdiv-pair{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:0 0 10px}.kdiv-pair .kdiv-big{margin:0;text-align:center}' +
        '@media (max-width:420px){.kdiv-pair{grid-template-columns:1fr}}' +
        '.kdiv-pair .kdiv-big[data-v="curtain"]{grid-column:1/-1}' +
        '.kdiv-big.kdiv-blue{text-align:center;background:#002060;border-color:#002060;color:#fff;box-shadow:0 2px 8px rgba(0,32,96,.25)}' +
        '.kdiv-big.kdiv-blue:hover{background:#0a2f7a;border-color:#c9a227}.kdiv-big.kdiv-blue small{color:#dbe4f3}' +
        '.kdiv-big.kdiv-blue{position:relative}.kdiv-logo{position:absolute;top:7px;left:8px;display:flex;align-items:flex-end;direction:rtl;pointer-events:none}' +
        '.kdiv-logo img{height:18px;width:auto;display:block}.kdiv-logo .kdiv-gw{color:#EC8F56;font-family:Arial Black,Heebo,sans-serif;font-weight:900;font-size:5.4px;line-height:.78;margin:0 0 1.7px -3.9px}' +
        // 18.12 (יורם): בכניסה לסיסטמות 6 קוביות לפי הקבוצות של המחירון, ובתוך כל קובייה הסדרות שלה
        '.kdiv-tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:0 0 10px}.kdiv-tiles .kdiv-big{margin:0;min-height:96px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}' +
        '@media (max-width:560px){.kdiv-tiles{grid-template-columns:1fr 1fr}}' +
        '.kdiv-row{display:flex;gap:8px;justify-content:flex-start;margin-top:8px}.kdiv-row button{background:#fff;border:1px solid #94a3b8;border-radius:8px;padding:7px 14px;cursor:pointer}' +
        '.kdiv-row .kdiv-pri{background:#002060;color:#fff;border-color:#002060;font-weight:700}' +
        '.kdiv-tbl{width:100%;border-collapse:collapse;font-size:0.92rem}.kdiv-tbl th,.kdiv-tbl td{border-bottom:1px solid #e2e8f0;padding:6px 6px;text-align:right}' +
        '.kdiv-tbl input{width:90px;padding:5px 6px;border:1px solid #cbd5e1;border-radius:6px}.kdiv-tbl .kdiv-muted{color:#94a3b8;font-size:0.82rem}' +
        '.kdiv-field{display:flex;flex-direction:column;gap:4px}.kdiv-field select{padding:7px;border-radius:8px;border:1px solid #cbd5e1}';
    (document.head || document.documentElement).appendChild(css);

    function tagRows() {
        var m = editsMap();
        var rows = document.querySelectorAll('.item-row');
        for (var i = 0; i < rows.length; i++) {
            var r = rows[i], id = r.dataset.id;
            if (!id || r.dataset.kdivDemo === '1') continue;
            var e = m[String(id)];
            var d = (e && serDiv(e.division)) ? e.division : P;
            var s = (serDiv(d) && e && e.series) ? String(e.series) : '';
            if (r.dataset.division !== d) r.dataset.division = d;
            if ((r.dataset.series || '') !== s) r.dataset.series = s;
            var sl = (serDiv(d) && e && Array.isArray(e.seriesList) && e.seriesList.length > 1) ? seriesListOf(e).join(',') : '';
            if ((r.dataset.slist || '') !== sl) { if (sl) r.dataset.slist = sl; else delete r.dataset.slist; }
            var nw = weightOk(r) ? '' : '1';
            if ((r.dataset.kdivNoweight || '') !== nw) { if (nw) r.dataset.kdivNoweight = nw; else delete r.dataset.kdivNoweight; }
        }
    }
    function effective() {
        if (isAdmin()) return cartDiv(); // מנהל: לפי הפרופיל הראשון
        return st.active || cartDiv();
    }
    function applyFilter() { if (emRun) return applyFilterRun(); emRun = editsMap(); try { return applyFilterRun(); } finally { emRun = null; try { lastSig = stateSig(); } catch (e) {} } }
    // 18.12 (יורם, איטיות): הבדיקה ברקע (כל שנייה וחצי) מסננת מחדש רק כשמשהו השתנה
    var lastSig = '';
    function stateSig() {
        var c = cart(), raw = emCache.raw;
        return [document.querySelectorAll('#main-app .item-row').length, document.querySelectorAll('#main-app .item-row:not([data-division])').length,
            searchQ(), st.active ? st.active.division + '|' + st.active.series : '', st.group, isAdmin() ? 1 : 0, document.body && document.body.classList.contains('kdiv-cust') ? 1 : 0,
            c.length, c.map(function (x) { return x ? (x.itemId || '') + ':' + (x.series || '') : ''; }).join(','), raw ? raw.length : 0,
            document.getElementById('kdivBar') ? 1 : 0, document.getElementById('smartSearchResultsContainer') ? 1 : 0].join('#');
    }
    function applyIfChanged() { editsMap(); if (stateSig() !== lastSig) applyFilter(); }
    function applyFilterRun() {
        try { setTimeout(function () { if (typeof window.updateGlobalColorCategoryPill === 'function') window.updateGlobalColorCategoryPill(); }, 0); } catch (e) {}
        tagRows();
        // תצוגה מקדימה בלבד: שורות הדוגמה יורדות כשיש פרופילי חלונות אמיתיים
        var dm = document.getElementById('kdiv-demo-sec');
        if (dm && document.querySelector('#main-app .item-row[data-division="' + W + '"]:not([data-kdiv-demo])')) dm.remove();
        var body = document.body;
        if (!body) return;
        body.classList.toggle('kdiv-cust', !isAdmin());
        var eff = effective();
        // 18.12 (יורם): בתוך סדרה בסיסטמות, חיפוש למעלה (למשל מק"ט של קליל) מוצא פרופיל גם מסדרה אחרת של סיסטמות, כדי להוסיף אותו לאותה הזמנה. לעולם לא מפרגולות
        var xq = (eff && serDiv(eff.division) && eff.series) ? searchQ() : '';
        var rows = document.querySelectorAll('#main-app .item-row');
        for (var i = 0; i < rows.length; i++) {
            var r = rows[i], out = false, xs = false;
            if (eff) {
                var d = r.dataset.division || P;
                if (d !== eff.division) out = true;
                else if (serDiv(d) && eff.series && !inSer(r, eff.series)) { if (xq && r.dataset.kdivDemo !== '1') xs = true; else out = true; }
            } else if (!isAdmin() && r.dataset.division === W) out = true; // לקוח לפני בחירה: רק פרגולות
            if (!isAdmin() && r.dataset.division === C && !custCurtain()) out = true; // 20.12: קיר מסך רק למנהל ולמי שנפתח לו
            if (r.classList.contains('kdiv-out') !== out) r.classList.toggle('kdiv-out', out);
            if (r.classList.contains('kdiv-xs') !== xs) r.classList.toggle('kdiv-xs', xs);
        }
        var secs = document.querySelectorAll('#main-app .category-section');
        var anyVisible = false;
        for (var k = 0; k < secs.length; k++) {
            var has = false, rr = secs[k].querySelectorAll('.item-row');
            for (var j = 0; j < rr.length; j++) {
                var x = rr[j];
                if (x.classList.contains('kdiv-out') || x.classList.contains('kdiv-xs')) continue;
                if (!isAdmin() && x.dataset.kdivNoweight === '1') continue;
                has = true; break;
            }
            if (has) anyVisible = true;
            if (secs[k].classList.contains('kdiv-empty') === has) secs[k].classList.toggle('kdiv-empty', !has);
        }
        // מספר התוצאות בחיפוש סופר רק מה שהלקוח רואה (לא פרופילים מתחום אחר)
        var sb = document.getElementById('smartSearchResultsContainer');
        if (sb && sb.style.display !== 'none') {
            var tt = sb.querySelector('.category-title');
            if (tt) {
                var nv = 0, sr = sb.querySelectorAll('.item-row');
                for (var v = 0; v < sr.length; v++) if (!sr[v].classList.contains('kdiv-out') && !(!isAdmin() && sr[v].dataset.kdivNoweight === '1')) nv++;
                var nt = tt.textContent.replace(/\((\d+) פרופילים/, '(' + nv + ' פרופילים');
                if (nt !== tt.textContent) tt.textContent = nt;
            }
        }
        var gh = applyGroups(eff);
        renderBar(eff, anyVisible, gh);
        bannerTag(eff);
        updateCount();
    }
    function renderBar(eff, anyVisible, groupsHtml) {
        // 17.12 (יורם): התחום והסדרה עולים לבאנר הכחול. מתחתיו שורה אחת: שם הסדרה, כפתורי הקבוצות, ו"החלף תחום" בצד שמאל
        var wrap = document.querySelector('#main-app .main-content-wrapper > .container');
        if (!wrap) return;
        var bar = document.getElementById('kdivBar');
        if (!eff) { if (bar) bar.remove(); var e0 = document.getElementById('kdivEmpty'); if (e0) e0.remove(); return; }
        // 18.12 (יורם): במקום "החלף תחום" (שואל קודם פרגולות או סיסטמות) שני כפתורים ישירים.
        // "העבר תחום" עובר מיד לתחום השני (ההזמנה שהתחילה נשמרת בצד). "החלף סדרה" (בסיסטמות) פותח מיד את בחירת הסדרה, ואותה הזמנה ממשיכה.
        var sw = isAdmin() ? '' : ('<span class="kdiv-swb">' + (eff.division === W ? '<button type="button" class="kdiv-sw" data-kdiv="series">החלף סדרה</button>' : '') +
            '<button type="button" class="kdiv-sw" data-kdiv="todiv">העבר תחום</button></span>');
        // 18.12 (יורם): בפרגולות שם התחום כתוב בצד ימין של השורה של "העבר תחום", גם שהוא כתוב למעלה
        var pl = (eff.division === P && sw) ? '<b class="kdiv-ser">' + esc(LABEL[P]) + '</b>' : '';
        var html = (groupsHtml ? '<b class="kdiv-ser">' + esc(seriesLabel(eff.series)) + '</b><span class="kdiv-groups">' + groupsHtml + '</span>' : pl) + sw;
        if (!html) { if (bar) bar.remove(); }
        else {
            if (!bar) {
                bar = document.createElement('div'); bar.id = 'kdivBar';
                wrap.insertBefore(bar, wrap.firstChild);
                bar.addEventListener('click', function (ev) {
                    var t = ev.target;
                    var kv = t && t.getAttribute ? t.getAttribute('data-kdiv') : '';
                if (kv === 'switch') return switchDivision();
                if (kv === 'series') return switchSeries();
                if (kv === 'todiv') return switchToOther();
                    var mb = t && t.closest ? t.closest('button[data-kmenu]') : null;
                    if (mb) { var mk = mb.getAttribute('data-kmenu'); st.menuOpen = st.menuOpen === mk ? '' : mk; applyFilter(); return; }
                    var btn = t && t.closest ? t.closest('button[data-kgrp]') : null;
                    if (!btn) return;
                    st.menuOpen = '';
                    st.group = btn.getAttribute('data-kgrp');
                    var si = document.getElementById('searchInput');
                    if (si && si.value) { si.value = ''; try { window.filterItems(); } catch (e) {} }
                    applyFilter();
                });
            }
            if (bar.getAttribute('data-h') !== html) { bar.innerHTML = html; bar.setAttribute('data-h', html); }
            // 17.12 (יורם): בסיסטמות שורת הסדרה והקבוצות נשארת קבועה למעלה בגלילה, בתוך האזור הקבוע. בפרגולות היא נשארת במקום הרגיל
            var sticky = document.querySelector('#main-app .top-sticky-area');
            var home = (groupsHtml && sticky) ? sticky : wrap;
            if (bar.parentNode !== home) { if (home === wrap) wrap.insertBefore(bar, wrap.firstChild); else home.appendChild(bar); }
            // הסל בצד (במחשב) נצמד מתחת לאזור הקבוע, כדי שלא יוסתר כשהשורה נוספת אליו
            stkSync(home === sticky ? sticky : null);
        }
        var em = document.getElementById('kdivEmpty');
        if (!anyVisible) {
            if (!em) { em = document.createElement('div'); em.id = 'kdivEmpty'; if (bar && bar.parentNode === wrap) bar.insertAdjacentElement('afterend', em); else wrap.insertBefore(em, wrap.firstChild); }
            em.textContent = 'עדיין אין פרופילים ב' + (serDiv(eff.division) ? ('סדרה ' + seriesLabel(eff.series)) : 'תחום הזה') + '. הם יתווספו בקרוב.';
        } else if (em) em.remove();
    }
    function stkSync(st) {
        document.body.classList.toggle('kdiv-stk-on', !!st);
        if (st) document.documentElement.style.setProperty('--kdiv-stk-h', Math.round(st.getBoundingClientRect().height) + 'px');
    }
    window.addEventListener('resize', function () { if (document.body.classList.contains('kdiv-stk-on')) stkSync(document.querySelector('#main-app .top-sticky-area')); });
    // התחום (והסדרה) בבאנר הכחול שלמעלה. כללי: כל סדרה חדשה תופיע כאן בלי שינוי קוד
    function bannerTag(eff) {
        var banner = document.getElementById('activeOrderStatusBanner');
        if (!banner) return;
        var host = banner.firstElementChild;
        var tag = document.getElementById('kdivBannerTag');
        if (!eff || !host) { if (tag) tag.remove(); return; }
        var txt = divIcon(eff.division) + LABEL[eff.division] + (serDiv(eff.division) && eff.series ? ' · ' + seriesLabel(eff.series) : '');
        if (!tag || tag.parentNode !== host || host.firstChild !== tag) {
            if (tag) tag.remove();
            tag = document.createElement('span'); tag.id = 'kdivBannerTag'; tag.className = 'kdiv-btag';
            host.insertBefore(tag, host.firstChild); // ראשון בשורה, כדי שבטלפון לא ייחתך
        }
        if (tag.textContent !== txt) tag.textContent = txt;
    }

    // 18.12 (יורם): הקוביות בכניסה לסיסטמות. 9200, מעקים, מונובלוקים והלבשות בבייסיק; רשת באוהאוס בבאוהאוס;
    // 4900 SKY בקליל SKY; משקוף עיוור ZeroLine בזירו ליין (כמו באתר של קליל). הקוביות לא קובעות מחיר
    var TILES = [
        { k: 'BASIC', label: 'בייסיק', series: ['9000', '9200', '9400', '7000', '7500', '2000', '2200', '4400', '4500', '4750', '47500', '4900', '5500', '55000', '3100', '10000', '11000', '14000'] },
        { k: 'SKY', label: 'קליל SKY', series: ['8300', '49000'] },
        { k: 'BELGI', label: 'קליל בלגי', series: ['1300', '1700', '4100', '7100'] },
        { k: 'BAUHAUS', label: 'באוהאוס', series: ['1600', '2600', '5600', '7600', '12000'] },
        { k: 'BAUHAUS_T', label: 'באוהאוס טרמי', series: ['5800', '7800'] },
        { k: 'ZERO', label: 'זירו ליין', series: ['5400', '7400', '13000'] }
    ];
    function divIcon(d) { return d === W ? '🪟 ' : (d === C ? '🏢 ' : '🏡 '); }
    function tileSeries(t) { var out = []; t.series.forEach(function (k) { var d = seriesDef(k); if (d) out.push(d); }); return out; }
    // ---------- בחירת תחום (לקוח) ----------
    function closeOv(ov) { if (ov && ov.parentNode) ov.parentNode.removeChild(ov); }
    function pick(start) {
        return new Promise(function (resolve) {
            var ov = document.createElement('div'); ov.className = 'kdiv-ov';
            var done = function (v) { closeOv(ov); resolve(v); };
            var step1 = function () {
                ov.innerHTML = '<div class="kdiv-card"><h3>הזמנה חדשה</h3><p class="kdiv-sub">באיזה תחום ההזמנה? בהזמנה אחת אפשר לבחור פרופילים מתחום אחד בלבד.</p>' +
                    '<div class="kdiv-pair"><button type="button" class="kdiv-big kdiv-blue" data-v="' + P + '">' + esc(LABEL[P]) + '<small>הקטלוג הקיים</small></button>' +
                    '<button type="button" class="kdiv-big kdiv-blue" data-v="' + W + '"><span class="kdiv-logo" aria-hidden="true"><span class="kdiv-gw">גולן</span><img src="klil-logo-header.png" alt=""></span>' + esc(LABEL[W]) + '<small>בחירת סדרה בשלב הבא</small></button>' +
                    (custCurtain() ? '<button type="button" class="kdiv-big kdiv-blue" data-v="' + C + '">' + esc(LABEL[C]) + '<small>' + esc(SERIES_C[0].label) + '</small></button>' : '') + '</div>' +
                    '<div class="kdiv-row"><button type="button" data-v="x">ביטול</button></div></div>';
            };
            var step2 = function () {
                ov.innerHTML = '<div class="kdiv-card"><h3>' + esc(LABEL[W]) + '</h3><p class="kdiv-sub">איזו קבוצה?</p><div class="kdiv-tiles">' +
                    TILES.map(function (t) { var n = tileSeries(t).length; return '<button type="button" class="kdiv-big kdiv-blue" data-t="' + esc(t.k) + '">' + esc(t.label) + '<small>' + n + (n === 1 ? ' סדרה' : ' סדרות') + '</small></button>'; }).join('') +
                    '</div><div class="kdiv-row">' + (start === 'series' ? '' : '<button type="button" data-v="back">חזרה</button>') + '<button type="button" data-v="x">ביטול</button></div></div>';
            };
            var step3 = function (tk) {
                var t = null; for (var i = 0; i < TILES.length; i++) if (TILES[i].k === tk) t = TILES[i];
                if (!t) return step2();
                ov.innerHTML = '<div class="kdiv-card"><h3>' + esc(t.label) + '</h3><p class="kdiv-sub">איזו סדרה?</p>' +
                    tileSeries(t).map(function (s) { return '<button type="button" class="kdiv-big kdiv-blue" data-s="' + esc(s.key) + '">' + esc(s.label) + '</button>'; }).join('') +
                    '<div class="kdiv-row"><button type="button" data-v="tiles">חזרה</button><button type="button" data-v="x">ביטול</button></div></div>';
            };
            ov.addEventListener('click', function (ev) {
                var b = ev.target.closest ? ev.target.closest('button') : null;
                if (!b) { if (ev.target === ov) done(null); return; }
                var v = b.getAttribute('data-v'), s = b.getAttribute('data-s'), tk = b.getAttribute('data-t');
                if (s) return done({ division: W, series: s });
                if (tk) return step3(tk);
                if (v === 'tiles') return step2();
                if (v === P) return done({ division: P, series: '' });
                if (v === C) return done({ division: C, series: SERIES_C[0].key });
                if (v === W) return step2(); // שלב הסדרה מוצג גם כשיש סדרה אחת, כי יתווספו עוד
                if (v === 'back') return start === 'series' ? done(null) : step1();
                if (v === 'x') return done(null);
            });
            if (start === 'series') step2(); else step1();
            document.body.appendChild(ov);
        });
    }
    // ---------- כפתורי קבוצה בתוך סדרה (מסילות, כנפיים, מזוזות, אחרים) ----------
    function seriesDef(k) { for (var i = 0; i < SER_ALL.length; i++) if (SER_ALL[i].key === k) return SER_ALL[i]; return null; }
    function groupOf(row, sd) {
        if (sd.key === '14000') { var t14 = (GROUP_BY_CAT['14000'] || {})[String(row.dataset.cat || '').trim()]; if (t14) return t14; }
        var e = editsMap()[String(row.dataset.id || '')];
        if (e && e.group) return String(e.group);
        var byCat = GROUP_BY_CAT[sd.key] || GROUP_BY_CAT['*'] || {};
        var c = String(row.dataset.cat || '').trim();
        if (byCat[c]) return byCat[c];
        var d = String(row.dataset.desc || '').trim();
        var g = sd.groups;
        for (var i = 0; i < g.length; i++) if (g[i].re && g[i].re.test(d)) return g[i].key;
        return sd.fallback || 'other';
    }
    function applyGroups(eff) {
        var sd = (eff && serDiv(eff.division)) ? seriesDef(eff.series) : null;
        var rows = document.querySelectorAll('#main-app .item-row');
        var counts = { all: 0 };
        var menus = sd ? (MENUS_BY_SERIES[sd.key] || []) : [], selMenu = null;
        for (var mi = 0; mi < menus.length; mi++) if (menus[mi].key === st.group) selMenu = menus[mi];
        for (var i = 0; i < rows.length; i++) {
            var r = rows[i], gout = false;
            var mine = !!(sd && r.dataset.division === eff.division && inSer(r, eff.series) && r.dataset.kdivDemo !== '1');
            // 18.12: בסדרה שבה נמצאים, הפרופילים מסודרים לפי המספר שלהם בסדרה, והמספר בכותרת הוא של הסדרה
            var ord = mine ? (parseInt(profileNo(r.dataset.id, eff.series), 10) || 0) : 0;
            var os = ord ? String(ord) : '';
            if (r.style.order !== os) r.style.order = os;
            if (serDiv(r.dataset.division) && r.dataset.desc && !r.classList.contains('kdiv-out')) { // 18.12: רק שורות שרואים
                // פרופיל מסדרה אחרת (נמצא בחיפוש): המספר שלו בסדרה שלו, ושם הסדרה ליד
                var other = !!(sd && !mine && r.dataset.kdivDemo !== '1');
                var ser = other ? (r.dataset.series || '') : '';
                var te = r.querySelector('.item-title'), want = profileNo(r.dataset.id, ser || undefined) + '. ' + r.dataset.desc + (other && ser ? ' (' + seriesLabel(ser) + ')' : '');
                if (te && te.textContent !== want) te.textContent = want;
            }
            if (mine) {
                var g = groupOf(r, sd);
                if (r.dataset.kgroup !== g) r.dataset.kgroup = g;
                if (!(!isAdmin() && r.dataset.kdivNoweight === '1')) { counts.all++; counts[g] = (counts[g] || 0) + 1; }
                if (st.group !== 'all' && g !== st.group && !(selMenu && selMenu.sub.indexOf(g) !== -1)) gout = true;
            }
            if (r.classList.contains('kdiv-gout') !== gout) r.classList.toggle('kdiv-gout', gout);
        }
        // כותרת הסדרה בתוך הקטלוג מוסתרת, כי שם הסדרה מופיע בשורת הכפתורים
        var secs = document.querySelectorAll('#main-app .category-section');
        for (var k = 0; k < secs.length; k++) {
            var on = false;
            if (sd) { var wr = secs[k].querySelectorAll('.item-row[data-division="' + eff.division + '"]'); for (var q = 0; q < wr.length; q++) if (inSer(wr[q], eff.series)) { on = true; break; } }
            if (secs[k].classList.contains('kdiv-wsec') !== on) secs[k].classList.toggle('kdiv-wsec', on);
        }
        if (!sd) return '';
        var btn = function (g, lbl) { return '<button type="button" data-kgrp="' + g.key + '" class="' + (st.group === g.key ? 'on' : '') + '">' + esc(lbl || g.label) + ' (' + (counts[g.key] || 0) + ')</button>'; };
        var menuOf = {}; menus.forEach(function (m) { var n = 0; m.sub.forEach(function (k) { menuOf[k] = m; n += counts[k] || 0; }); counts[m.key] = n; });
        var done = {}, out = [btn({ key: 'all', label: 'הכל' })];
        sd.groups.forEach(function (g) {
            var m = menuOf[g.key];
            if (!m) { out.push(btn(g)); return; }
            if (done[m.key]) return;
            done[m.key] = 1;
            var leaf = null; sd.groups.forEach(function (x) { if (x.key === st.group && m.sub.indexOf(x.key) !== -1) leaf = x; });
            var on = st.group === m.key || !!leaf, open = st.menuOpen === m.key;
            var h = '<span class="kdiv-dd"><button type="button" data-kmenu="' + m.key + '" class="' + (on ? 'on' : '') + '">' +
                esc(leaf ? leaf.label : m.label) + ' (' + (counts[leaf ? leaf.key : m.key] || 0) + ') ▾</button>';
            if (open) {
                h += '<span class="kdiv-ddl">' + btn({ key: m.key, label: m.all });
                sd.groups.forEach(function (x) { if (m.sub.indexOf(x.key) !== -1) h += btn(x); });
                h += '</span>';
            }
            out.push(h + '</span>');
        });
        return out.join('');
    }
    // המונה "כל הפרופילים" סופר רק את התחום והסדרה שבהם נמצאים
    function updateCount() {
        var el = document.getElementById('allProfilesCountBadge');
        if (!el) return;
        var n = document.querySelectorAll('.item-row:not(.kdiv-out):not(.kdiv-xs)').length;
        if (el.textContent !== String(n)) el.textContent = n;
        // 17.12 (יורם): המועדפים נספרים רק בתחום שבו הלקוח נמצא. מועדפים של פרגולות לא נספרים בסיסטמות, ולהפך
        var fb = document.getElementById('favProfilesCountBadge');
        if (fb && typeof getCurrentUserFavorites === 'function') {
            var favs = getCurrentUserFavorites() || [], seen = {}, f = 0;
            var vis = document.querySelectorAll('#main-app .item-row:not(.kdiv-out):not(.kdiv-xs)');
            for (var i = 0; i < vis.length; i++) {
                var id = String(vis[i].dataset.id || '');
                if (!id || seen[id]) continue;
                if (!isAdmin() && vis[i].dataset.kdivNoweight === '1') continue;
                if (favs.indexOf(id) !== -1) { seen[id] = 1; f++; }
            }
            if (fb.textContent !== String(f)) fb.textContent = f;
        }
    }

    function setActive(sel) { var prev = st.active; if (!sel || !prev || prev.series !== sel.series || prev.division !== sel.division) { st.group = 'all'; st.menuOpen = ''; } st.active = sel ? { division: sel.division, series: sel.series || '' } : null; applyFilter(); }
    // 17.12 (יורם): נבחר תחום. מודיעים, כדי שהטיוטה של אותו תחום תוצע ("להמשיך או הזמנה חדשה")
    function picked(sel) { try { window.dispatchEvent(new CustomEvent('klil:division-picked', { detail: { division: sel.division, series: sel.series || '' } })); } catch (e) {} }
    // 17.12 (יורם): החלפת תחום עם סל מלא: הסל נשמר בצד כהזמנה פתוחה של התחום שלו, והסל מתרוקן
    // 18.12 (יורם): בסיסטמות אפשר לערבב סדרות באותה הזמנה (9000 ו-4500 יחד). מעבר סדרה בתוך אותו תחום משאיר את הסל כמו שהוא.
    // רק מעבר לתחום אחר (פרגולות <-> סיסטמות) שומר את הסל בצד כהזמנה פתוחה ומרוקן אותו.
    // מעבר לבחירה שכבר נעשתה: אותו תחום משאיר את הסל, תחום אחר שומר את הסל בצד ומרוקן אותו
    function goTo(sel) {
        if (!sel) return;
        var items = cart().filter(function (it) { return it && it.itemId; });
        if (!items.length) { setActive(sel); picked(sel); return; }
        if (docDiv(items) === sel.division) { setActive(sel); return; }
        var KD = window.KlilOrderDraft;
        if (!KD || typeof KD.setAside !== 'function') { toast('כדי להחליף תחום צריך קודם לרוקן את הסל. בהזמנה אחת יש תחום אחד.', 'warning'); return; }
        KD.setAside().then(function (ok) { if (ok) { applyFilter(); setActive(sel); picked(sel); } });
    }
    // "החלף סדרה": ישר לבחירת סדרה בסיסטמות, אותה הזמנה ממשיכה
    function switchSeries() { pick('series').then(goTo); }
    // "העבר תחום": מסיסטמות ישר לפרגולות; מפרגולות ישר לבחירת סדרה בסיסטמות
    function switchToOther() {
        var eff = effective();
        if (custCurtain()) return pick().then(goTo); // 20.12: שלושה תחומים: "העבר תחום" שואל לאיזה
        if (eff && eff.division === W) return goTo({ division: P, series: '' });
        pick('series').then(goTo);
    }
    function switchDivision() {
        pick().then(function (sel) {
            if (!sel) return;
            var items = cart().filter(function (it) { return it && it.itemId; });
            if (!items.length) { setActive(sel); picked(sel); return; }
            if (docDiv(items) === sel.division) { setActive(sel); return; }
            var KD = window.KlilOrderDraft;
            if (!KD || typeof KD.setAside !== 'function') { toast('כדי להחליף תחום צריך קודם לרוקן את הסל. בהזמנה אחת יש תחום אחד.', 'warning'); return; }
            KD.setAside().then(function (ok) { if (ok) { applyFilter(); setActive(sel); picked(sel); } });
        });
    }

    // ---------- עטיפות ----------
    // ---------- תחום המסמך, כדי שהלקוח תמיד יידע באיזה תחום הוא (יורם 17.12) ----------
    function docDiv(items) {
        var list = (items || []).filter(function (it) { return it && it.itemId; });
        return list.length ? itemDiv(list[0]) : P;
    }
    function docLabel(items) { return LABEL[docDiv(items)]; }
    function badgeHtml(items) {
        var d = docDiv(items), w = serDiv(d);
        return '<span class="kdiv-badge" style="display:inline-block;font-size:0.78rem;font-weight:bold;padding:2px 9px;border-radius:999px;' +
            (w ? 'background:#e0f2fe;color:#075985;border:1px solid #7dd3fc' : 'background:#f1f5f9;color:#334155;border:1px solid #cbd5e1') + '">' +
            divIcon(d) + LABEL[d] + '</span>';
    }
    function wrapCard(name) {
        var f = window[name];
        if (typeof f !== 'function' || f.__kdiv) return;
        var w = function (o) {
            var html = f.apply(this, arguments);
            try {
                var b = badgeHtml(o && o.items);
                var at = String(html).indexOf("מס' הזמנה");
                var end = at === -1 ? -1 : String(html).indexOf('</span>', at);
                return end === -1 ? b + html : html.slice(0, end + 7) + ' ' + b + html.slice(end + 7);
            } catch (e) { return html; }
        };
        w.__kdiv = true; window[name] = w;
    }

    // 18.12 (יורם): הזמנה בסיסטמות מסודרת לפי סדרות. שורה חדשה נכנסת אחרי השורה האחרונה של הסדרה שלה,
    // סדרה חדשה נכנסת בסוף. כך הסדרות לפי סדר ההופעה הראשונה, ובתוך סדרה לפי סדר ההוספה.
    function lineSeries(it) {
        if (!it) return '';
        if (it.series) return String(it.series);
        var pd = profileDiv(it.itemId);
        return serDiv(pd.division) ? (pd.series || '') : '';
    }
    // 18.12 (יורם): בסוף הזמנת סיסטמות טבלה לפי סדרה: פריטים (שורות), מוטות, ק"ג. בלי מחיר. במסך ובהדפסה
    function seriesSummary(items) {
        items = Array.isArray(items) ? items : [];
        if (!serDiv(docDiv(items))) return [];
        var out = [], by = {};
        items.forEach(function (it) {
            if (!it) return;
            var k = lineSeries(it) || '';
            if (!by[k]) { by[k] = { key: k, label: k ? seriesLabel(k) : 'ללא סדרה', group: groupOfSeries(k), items: 0, bars: 0, kg: 0 }; out.push(by[k]); }
            var q = Number(it.originalQty != null ? it.originalQty : it.qty), w = Number(it.weight);
            by[k].items += 1;
            by[k].bars += isFinite(q) ? q : 0;
            by[k].kg += isFinite(w) ? w : 0;
        });
        return out;
    }
    // 18.12 (יורם): ליד כל שורה בהזמנת סיסטמות שם הקבוצה (בייסיק, באוהאוס...), לפי הסדרה שממנה השורה נוספה
    function groupOfSeries(k) {
        k = String(k || '');
        for (var i = 0; i < TILES.length; i++) if (TILES[i].series.indexOf(k) !== -1) return TILES[i].label;
        if (seriesDivOf(k) === C) return LABEL[C];
        return '';
    }
    function lineGroup(it) {
        try { return (it && itemDiv(it) === W) ? groupOfSeries(lineSeries(it)) : ''; } catch (e) { return ''; }
    }
    function chipCart() {
        var box = document.getElementById('cart-items'); if (!box) return;
        var c = cart(), divs = box.querySelectorAll('.cart-item');
        for (var i = 0; i < divs.length; i++) {
            var g = lineGroup(c[i]), ch = divs[i].querySelector('.kdiv-gchip');
            if (!g) { if (ch) ch.remove(); continue; }
            if (!ch) {
                ch = document.createElement('span'); ch.className = 'kdiv-gchip';
                var at = divs[i].querySelector('.cart-item-details') || divs[i];
                at.insertBefore(ch, at.firstChild);
            }
            if (ch.textContent !== g) ch.textContent = g;
        }
    }
    function groupBySeries(c) {
        if (!c || c.length < 2) return false;
        var it = c[c.length - 1], k = lineSeries(it);
        if (!k) return false;
        var at = -1;
        for (var i = c.length - 2; i >= 0; i--) if (lineSeries(c[i]) === k) { at = i; break; }
        if (at === -1 || at === c.length - 2) return false;
        c.splice(c.length - 1, 1);
        c.splice(at + 1, 0, it);
        return true;
    }
    function wrapAll() {
        if (typeof window.safeSetStorage === 'function' && !window.safeSetStorage.__kdiv) {
            var oss = window.safeSetStorage;
            var wss = function () { emTick = null; return oss.apply(this, arguments); };
            wss.__kdiv = true; window.safeSetStorage = wss;
        }
        if (typeof window.renderCart === 'function' && !window.renderCart.__kdiv) {
            var orc = window.renderCart;
            var wrc = function () { var r = orc.apply(this, arguments); try { chipCart(); } catch (e) {} setTimeout(function () { try { chipCart(); } catch (e) {} }, 0); return r; };
            wrc.__kdiv = true; window.renderCart = wrc;
        }
        // 18.12 (יורם, איטיות): החיפוש בודק רק את התחום שבו נמצאים (פרופיל מתחום אחר ממילא לא מוצג)
        if (typeof window.computeSmartProfileSearchScore === 'function' && !window.computeSmartProfileSearchScore.__kdiv) {
            var os = window.computeSmartProfileSearchScore;
            var ws = function (row, q) {
                try {
                    if (row && row.dataset && row.dataset.kdivDemo !== '1') {
                        var e = scoreEff ? scoreEff.v : effective(), d = row.dataset.division || P;
                        if (e ? d !== e.division : (!isAdmin() && d === W)) return { match: false, score: 9999 };
                        if (!isAdmin() && d === C && !custCurtain()) return { match: false, score: 9999 }; // 20.12: קיר מסך רק למנהל ולמי שנפתח לו
                    }
                } catch (x) {}
                return os.apply(this, arguments);
            };
            ws.__kdiv = true; window.computeSmartProfileSearchScore = ws;
        }
        // בזמן חיפוש אחד: התחום נקבע פעם אחת והרשימה נקראת פעם אחת
        if (typeof window.filterItems === 'function' && !window.filterItems.__kdiv) {
            var ofi = window.filterItems; // 18.12: שם משלו. השם of משמש גם לכוכבים למטה, ודרס את החיפוש
            var wfi = function () {
                if (scoreEff) return ofi.apply(this, arguments);
                var own = !emRun; if (own) emRun = editsMap();
                try { scoreEff = { v: effective() }; return ofi.apply(this, arguments); } finally { scoreEff = null; if (own) emRun = null; }
            };
            wfi.__kdiv = true; window.filterItems = wfi;
        }
        if (typeof window.refreshFavoriteStarsUI === 'function' && !window.refreshFavoriteStarsUI.__kdiv) {
            var of = window.refreshFavoriteStarsUI;
            var wf = function () { var r = of.apply(this, arguments); try { updateCount(); } catch (e) {} return r; };
            wf.__kdiv = true; window.refreshFavoriteStarsUI = wf;
        }
        if (typeof window.updateActiveOrderBanner === 'function' && !window.updateActiveOrderBanner.__kdiv) {
            var ob = window.updateActiveOrderBanner;
            var wb = function () { var r = ob.apply(this, arguments); try { bannerTag(effective()); } catch (e) {} return r; };
            wb.__kdiv = true; window.updateActiveOrderBanner = wb;
        }
        wrapCard('buildCustomerModalOrderCardHtml');
        wrapCard('buildCompactSidebarOrderCardHtml');
        // מנהל שמוסיף פרופיל להזמנה קיימת: אותו תחום בלבד
        if (typeof window.addProfileToSupplierEditedOrder === 'function' && !window.addProfileToSupplierEditedOrder.__kdiv) {
            var oa = window.addProfileToSupplierEditedOrder;
            var wa = function () {
                try {
                    var clone = (typeof supplierEditingOrderClone !== 'undefined') ? supplierEditingOrderClone : null;
                    var sel = document.getElementById('supAddProfileSelect');
                    if (clone && sel && sel.value) {
                        var chk = quoteLineCheck(clone.items || [], -1, sel.value);
                        if (!chk.ok) { toast(chk.msg.replace('בהצעה אחת', 'בהזמנה אחת').replace('הצעה נפרדת', 'הזמנה נפרדת'), 'warning'); return; }
                    }
                } catch (e) {}
                return oa.apply(this, arguments);
            };
            wa.__kdiv = true; window.addProfileToSupplierEditedOrder = wa;
        }
        if (typeof window.startOrder === 'function' && !window.startOrder.__kdiv) {
            var o1 = window.startOrder;
            var w1 = function () {
                var self = this, args = arguments;
                if (isAdmin()) { st.active = null; var r = o1.apply(self, args); applyFilter(); return r; }
                var cd = cartDiv();
                if (cd) { setActive(cd); return o1.apply(self, args); }
                pick().then(function (sel) { if (!sel) return; st.active = sel; o1.apply(self, args); setActive(sel); picked(sel); });
            };
            w1.__kdiv = true; window.startOrder = w1;
        }
        if (typeof window.startBrandNewOrder === 'function' && !window.startBrandNewOrder.__kdiv) {
            var o2 = window.startBrandNewOrder;
            var w2 = function () {
                var ws = document.getElementById('welcome-screen');
                var welcomeShown = !!(ws && ws.style.display !== 'none');
                st.active = null;
                var r = o2.apply(this, arguments);
                if (!welcomeShown && !isAdmin()) pick().then(function (sel) { if (sel) { setActive(sel); picked(sel); } else applyFilter(); });
                else applyFilter();
                return r;
            };
            w2.__kdiv = true; window.startBrandNewOrder = w2;
        }
        if (typeof window.loadOrderForEditing === 'function' && !window.loadOrderForEditing.__kdiv) {
            var o3 = window.loadOrderForEditing;
            var w3 = function () { var r = o3.apply(this, arguments); st.active = cartDiv(); applyFilter(); return r; };
            w3.__kdiv = true; window.loadOrderForEditing = w3;
        }
        if (typeof window.addToCart === 'function' && !window.addToCart.__kdiv) {
            var o4 = window.addToCart;
            var w4 = function (row) {
                if (!row) return o4.apply(this, arguments);
                if (row.dataset.kdivDemo === '1') { toast('זה פרופיל לדוגמה בתצוגה המקדימה, הוא לא נכנס להזמנה.', 'info'); return; }
                var as = activeSeries();
                var pd = { division: row.dataset.division || P, series: (as && inSer(row, as)) ? as : (row.dataset.series || '') };
                var cd = cartDiv();
                if (cd && cd.division !== pd.division) {
                    toast('אי אפשר לערבב בהזמנה אחת ' + LABEL[cd.division] + ' עם ' + LABEL[pd.division] + '. פותחים הזמנה נפרדת.', 'error');
                    return;
                }
                if (pd.division === W && MF_BLOCK.indexOf(pd.series) !== -1) {
                    var ci = row.querySelector('.color-input');
                    var probe = { itemId: row.dataset.id, division: W, series: pd.series, desc: row.dataset.desc || '', cat: row.dataset.cat || '', weight: 5, qty: 1, length: 6, color: (ci && String(ci.value || '').trim()) || '' };
                    if (mfBlockedLine(probe, defColor())) { toast(MF_MSG, 'error'); return; }
                }
                var n = cart().length;
                var r = o4.apply(this, arguments);
                var c = cart();
                if (c.length > n) { var it = c[c.length - 1]; it.division = pd.division; if (pd.series) it.series = pd.series; if (groupBySeries(c)) { try { renderCart(); } catch (e) {} } }
                applyFilter();
                return r;
            };
            w4.__kdiv = true; window.addToCart = w4;
        }
        // 18.12 (יורם): הזמנה עם מיל פיניש בסדרות 4100 / 7100 לא נשלחת
        if (typeof window.placeOrder === 'function' && !window.placeOrder.__kdiv) {
            var o9 = window.placeOrder;
            var w9 = function () {
                var dc = defColor(), bad = cart().filter(function (it) { return mfBlockedLine(it, dc); });
                if (bad.length) {
                    toast(MF_MSG + ' שורות: ' + bad.map(function (it) { return (it.cat || it.desc || ''); }).join(', '), 'error');
                    return;
                }
                return o9.apply(this, arguments);
            };
            w9.__kdiv = true; window.placeOrder = w9;
        }
        // 17.12: "המחירון שלי" מציג את מחירון התחום שבו נמצאים. בסיסטמות: מחירון החלונות בלבד
        if (typeof window.openMyPriceListModal === 'function' && !window.openMyPriceListModal.__kdiv) {
            var o8 = window.openMyPriceListModal;
            var w8 = function (explicitCustId) {
                var eff = effective();
                if (eff && eff.division === W) return openWindowsMyPrices(explicitCustId);
                return o8.apply(this, arguments);
            };
            w8.__kdiv = true; window.openMyPriceListModal = w8;
        }
        if (typeof window.resetMgrForm === 'function' && !window.resetMgrForm.__kdiv) {
            var o5 = window.resetMgrForm;
            var w5 = function () { var r = o5.apply(this, arguments); ensureFormFields(); setFormFields(P, ''); seriesNote(); return r; };
            w5.__kdiv = true; window.resetMgrForm = w5;
        }
        if (typeof window.editProfileById === 'function' && !window.editProfileById.__kdiv) {
            var o6 = window.editProfileById;
            var w6 = function (id) { var r = o6.apply(this, arguments); ensureFormFields(); var pd = profileDiv(id); setFormFields(pd.division, pd.series, pd.seriesList); seriesNote(); try { var t = document.getElementById('mgrFormTitle'), no = profileNo(id); if (t && no !== String(id)) t.textContent = t.textContent.replace('#' + id, '#' + no); } catch (e) {} return r; };
            w6.__kdiv = true; window.editProfileById = w6;
        }
        if (typeof window.saveProfileFromForm === 'function' && !window.saveProfileFromForm.__kdiv) {
            var o7 = window.saveProfileFromForm;
            var w7 = async function () {
                var id = (document.getElementById('mgrFieldId') || {}).value || '';
                var r = await o7.apply(this, arguments);
                if (r !== false) setTimeout(function () { warnMissing(String(id).trim()); }, 300);
                return r;
            };
            w7.__kdiv = true; window.saveProfileFromForm = w7;
        }
    }

    // ---------- טופס פרופיל: תחום וסדרה ----------
    function ensureFormFields() {
        if (document.getElementById('mgrFieldDivision')) return;
        var cat = document.getElementById('mgrFieldCategory');
        var host = cat ? cat.closest('.mgr-field') : null;
        if (!host) return;
        var f1 = document.createElement('div'); f1.className = 'mgr-field kdiv-field';
        f1.innerHTML = '<label>תחום</label><select id="mgrFieldDivision"><option value="' + P + '">' + esc(LABEL[P]) + '</option><option value="' + W + '">' + esc(LABEL[W]) + '</option><option value="' + C + '">' + esc(LABEL[C]) + '</option></select>';
        var f2 = document.createElement('div'); f2.className = 'mgr-field kdiv-field'; f2.id = 'mgrFieldSeriesWrap';
        f2.innerHTML = '<label>סדרה</label><select id="mgrFieldSeries">' + SER_ALL.map(function (s) { return '<option value="' + esc(s.key) + '">' + esc(s.label) + '</option>'; }).join('') + '</select>';
        // 18.12: פרופיל משותף. מסמנים באילו סדרות נוספות הוא מופיע. המספר בכל סדרה נקבע בשרת ולא משתנה
        f2.innerHTML += '<div id="mgrFieldSeriesAlso" style="margin-top:6px;font-size:0.85rem;"><div style="color:#556;margin-bottom:3px;">מופיע גם ב:</div>' + SERIES.map(function (s) { return '<label style="display:inline-flex;align-items:center;gap:4px;margin-left:12px;font-weight:normal;"><input type="checkbox" data-also="' + esc(s.key) + '">' + esc(s.key) + '</label>'; }).join('') + '</div>';
        host.insertAdjacentElement('afterend', f1);
        f1.insertAdjacentElement('afterend', f2);
        document.getElementById('mgrFieldDivision').addEventListener('change', function () { seriesForDiv(this.value); newFormId(); });
        var sEl = document.getElementById('mgrFieldSeries'); if (sEl) sEl.addEventListener('change', function () { alsoSync(); newFormId(); });
    }
    // 20.12: בטופס, רשימת הסדרות לפי התחום. בקיר מסך אין "מופיע גם ב"
    function seriesForDiv(d, ser) {
        var w = document.getElementById('mgrFieldSeriesWrap'), b = document.getElementById('mgrFieldSeries'), al = document.getElementById('mgrFieldSeriesAlso');
        if (w) w.style.display = serDiv(d) ? '' : 'none';
        if (al) al.style.display = d === W ? '' : 'none';
        if (!b) return;
        for (var i = 0; i < b.options.length; i++) { var o = b.options[i], ok = seriesDivOf(o.value) === d; o.hidden = !ok; o.disabled = !ok; }
        var want = ser || b.value;
        if (seriesDivOf(want) !== d) want = (d === C ? SERIES_C[0] : SERIES[0]).key;
        b.value = want;
        alsoSync();
    }
    // 17.12: מספר סידורי לפי סדרה (9000: 9001, 9002...). השרת קובע את המספר הסופי ולא ממחזר מספר.
    function profileNo(id, ser) {
        var e = editsMap()[String(id)];
        if (e && serDiv(e.division) && e.serialBySeries && typeof e.serialBySeries === 'object') {
            var s = ser || activeSeries();
            if (s && e.serialBySeries[s]) return String(e.serialBySeries[s]);
            if (e.series && e.serialBySeries[String(e.series)]) return String(e.serialBySeries[String(e.series)]);
        }
        return (e && e.serialNo) ? String(e.serialNo) : String(id == null ? '' : id);
    }
    function nextSeriesNo(ser) {
        var base = parseInt(ser, 10); if (!(base > 0)) return '';
        var m = editsMap(), max = base;
        Object.keys(m).forEach(function (k) {
            var e = m[k] || {}, n = parseInt(e.serialNo, 10), ki = parseInt(k, 10);
            if (String(e.series || '') === String(ser) && n > max) max = n;
            var b = e.serialBySeries && parseInt(e.serialBySeries[ser], 10); if (b > max) max = b;
            if (ki > base && ki < base + 100 && ki > max) max = ki;
        });
        var next = max + 1;
        while (rowById(String(next)) || m[String(next)]) next++;
        return String(next);
    }
    // פרופיל חדש בלבד: מספר לפי הסדרה, ובפרגולות המספר הרגיל
    function newFormId() {
        var orig = document.getElementById('mgrEditOriginalId'), idEl = document.getElementById('mgrFieldId');
        if (!idEl || (orig && orig.value)) return;
        var f = formFields();
        if (serDiv(f.division)) { var n = nextSeriesNo(f.series); if (n) idEl.value = n; }
        else if (typeof window.getNextProfileId === 'function') idEl.value = window.getNextProfileId();
        seriesNote();
    }
    // בעריכת פרופיל קיים: המספר המוצג בשדה (לקריאה בלבד), והמספר הפנימי בשורה קטנה. מה שנשמר לא משתנה.
    function seriesNote() {
        var idEl = document.getElementById('mgrFieldId'); if (!idEl) return;
        var host = idEl.closest('.mgr-field'); if (!host) return;
        var n = document.getElementById('mgrFieldSerialNote'), v = document.getElementById('mgrFieldIdShown');
        var orig = (document.getElementById('mgrEditOriginalId') || {}).value || '';
        var no = orig ? profileNo(orig) : '';
        if (!orig || no === String(orig)) {
            if (n) n.remove(); if (v) v.remove(); idEl.style.display = ''; return;
        }
        if (!v) { v = document.createElement('input'); v.type = 'text'; v.id = 'mgrFieldIdShown'; v.readOnly = true; v.style.cssText = 'background:#f1f3f6;'; idEl.insertAdjacentElement('afterend', v); }
        v.value = no; idEl.style.display = 'none';
        if (!n) { n = document.createElement('div'); n.id = 'mgrFieldSerialNote'; n.style.cssText = 'font-size:0.78rem;color:#667;margin-top:4px;'; host.appendChild(n); }
        n.textContent = 'מספר פנימי של המערכת: ' + orig;
    }
    function alsoSync() {
        var b = document.getElementById('mgrFieldSeries'), h = b ? b.value : '';
        document.querySelectorAll('#mgrFieldSeriesAlso input[data-also]').forEach(function (c) {
            var me = c.getAttribute('data-also') === h; c.disabled = me; if (me) c.checked = false; c.parentNode.style.opacity = me ? '0.4' : '';
        });
    }
    function setFormFields(div, ser, list) {
        var a = document.getElementById('mgrFieldDivision'), b = document.getElementById('mgrFieldSeries'), w = document.getElementById('mgrFieldSeriesWrap');
        if (!a) return;
        a.value = serDiv(div) ? div : P;
        seriesForDiv(a.value, ser);
        var l = list || [];
        document.querySelectorAll('#mgrFieldSeriesAlso input[data-also]').forEach(function (c) { c.checked = l.indexOf(c.getAttribute('data-also')) !== -1; });
        alsoSync();
    }
    function formFields(prev) {
        var a = document.getElementById('mgrFieldDivision'), b = document.getElementById('mgrFieldSeries');
        var d = a ? a.value : ((prev && prev.division) || P);
        if (d === C) return { division: C, series: (b && seriesDivOf(b.value) === C) ? b.value : SERIES_C[0].key };
        if (d !== W) return { division: P, series: '' };
        var home = b ? b.value : ((prev && prev.series) || SERIES[0].key);
        var out = { division: W, series: home };
        var list = [home], boxes = document.querySelectorAll('#mgrFieldSeriesAlso input[data-also]');
        if (boxes.length) boxes.forEach(function (c) { var k = c.getAttribute('data-also'); if (c.checked && list.indexOf(k) === -1) list.push(k); });
        else seriesListOf(prev).forEach(function (k) { if (list.indexOf(k) === -1) list.push(k); });
        if (list.length > 1) {
            out.seriesList = list;
            var old = (prev && prev.serialBySeries) || {}, m = {};
            list.forEach(function (k) { if (old[k]) m[k] = old[k]; });
            out.serialBySeries = m;
        }
        return out;
    }
    function warnMissing(id) {
        var r = rowById(id);
        if (!r) return;
        var miss = [];
        if (!weightOk(r)) miss.push('משקל');
        if (!imgOk(r)) miss.push('תמונה');
        if (miss.length) toast('⚠️ פרופיל ' + profileNo(id) + ' נשמר, אבל חסר לו ' + miss.join(' ו') + '. ' +
            (miss.indexOf('משקל') !== -1 ? 'עד שיהיה לו משקל הוא מוסתר מהלקוחות. ' : '') + 'הרשימה ב"פרופילים עם חוסרים".', 'warning');
    }
    // 22.12 (יורם): הרשימה לפי השרת. המסך לא תמיד טוען את כל התמונות, ואז הראה "תמונה" גם כשיש
    async function missingFromServer() {
        try {
            var t = ''; try { t = window.sessionStorage.getItem('klil_auth_admin_token_v1') || window.localStorage.getItem('klil_auth_admin_token_v1') || ''; } catch (e) {}
            var c = window.supabaseClient; if (!c || !t) return null;
            var r = await c.rpc('klil_catalog_missing', { p_token: t });
            if (r.error || !r.data || !r.data.ok) return null;
            return (r.data.rows || []).map(function (x) { return { id: String(x.id), cat: x.cat || '', desc: x.desc || '', div: x.division === 'pergola' ? P : (x.division || P), miss: (x.miss || []).join(', ') }; });
        } catch (e) { return null; }
    }
    async function openMissing() {
        tagRows();
        var fromServer = await missingFromServer();
        var rows = fromServer ? [] : document.querySelectorAll('.item-row'), list = fromServer || [];
        for (var i = 0; i < rows.length; i++) {
            var r = rows[i];
            if (!r.dataset.id || r.dataset.kdivDemo === '1' || r.dataset.inactive === '1') continue;
            var m = [];
            if (!weightOk(r)) m.push('משקל');
            if (!imgOk(r)) m.push('תמונה');
            if (!String(r.dataset.desc || '').trim()) m.push('תיאור');
            if (m.length) list.push({ id: r.dataset.id, cat: r.dataset.cat || '', desc: r.dataset.desc || '', div: r.dataset.division || P, miss: m.join(', ') });
        }
        var ov = document.createElement('div'); ov.className = 'kdiv-ov';
        ov.innerHTML = '<div class="kdiv-card" style="max-width:720px"><h3>פרופילים עם חוסרים</h3><p class="kdiv-sub">לכל פרופיל צריך משקל, תיאור ותמונה. פרופיל רגיל בלי משקל מוסתר מהלקוחות עד שמשלימים. הפלסטיק KGPL7999 והמסרק KGP1312 נמכרים למטר וליחידה, ולכן אינם ברשימה.</p>' +
            (list.length ? '<table class="kdiv-tbl"><tr><th>#</th><th>מק״ט</th><th>תיאור</th><th>תחום</th><th>חסר</th><th></th></tr>' + list.map(function (x) {
                return '<tr><td>' + esc(profileNo(x.id)) + '</td><td>' + esc(x.cat) + '</td><td>' + esc(x.desc) + '</td><td>' + esc(LABEL[x.div]) + '</td><td style="color:#b45309;font-weight:700">' + esc(x.miss) + '</td>' +
                    '<td><button type="button" data-edit="' + esc(x.id) + '">עריכה</button></td></tr>';
            }).join('') + '</table>' : '<p style="color:#166534;font-weight:700">אין פרופילים עם חוסרים.</p>') +
            '<div class="kdiv-row"><button type="button" class="kdiv-pri" data-v="x">סגור</button></div></div>';
        ov.addEventListener('click', function (ev) {
            var b = ev.target.closest ? ev.target.closest('button') : null;
            if (ev.target === ov || (b && b.getAttribute('data-v') === 'x')) return closeOv(ov);
            if (b && b.getAttribute('data-edit')) { closeOv(ov); try { window.editProfileById(b.getAttribute('data-edit')); } catch (e) {} }
        });
        document.body.appendChild(ov);
    }

    // ---------- מחירון חלונות ----------
    function rowKeyOf(c) {
        if (!c) return '';
        if (c.priceListRow !== undefined && c.priceListRow !== null && c.priceListRow !== '') return String(c.priceListRow);
        var id = Number(c.id);
        return (id >= 1000 && id < 2000) ? String(id - 1000) : '';
    }
    function numMap(o) { var out = {}; if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { var v = o[k]; if (v !== null && v !== '' && isFinite(Number(v))) out[k] = Number(v); }); return out; }
    function tokens() {
        var g = function (k) { try { return window.sessionStorage.getItem(k) || window.localStorage.getItem(k) || ''; } catch (e) { return ''; } };
        return { admin: g('klil_auth_admin_token_v1'), cust: g('klil_auth_cust_token_v1') };
    }
    async function rpc(name, args) {
        if (typeof klilPriceRpc === 'function') return klilPriceRpc(name, args);
        return null;
    }
    async function loadWindowsPrices() {
        var t = tokens();
        try {
            if (isAdmin() && t.admin) {
                var r = await rpc('klil_prices_admin_get', { p_token: t.admin });
                if (r && r.ok && r.state) { st.winBase = numMap(r.state.windowsBase); st.winEdits = r.state.windowsEdits || {}; st.winLoaded = true; }
            } else if (t.cust) {
                var m = await rpc('klil_windows_prices_mine', { p_token: t.cust });
                if (m && m.ok) { st.winBase = numMap(m.base); st.winMine = numMap(m.mine); st.winLoaded = true; }
            }
        } catch (e) {}
    }
    function windowsBase() { return st.winBase || {}; }
    function customerWindowsPrices(c) {
        if (!c) return {};
        if (!isAdmin() && st.winMine) return st.winMine;
        var rk = rowKeyOf(c);
        return rk ? numMap(st.winEdits[rk]) : {};
    }
    function isWindowsItem(it) { return serDiv(itemDiv(it)); } // 20.12: גם קיר מסך עובר במסלול הסדרות. אין לו קבוצת מחיר, אז אין מחיר עד שיוחלט

    // 18.12 (יורם): מחירון קליל לסיסטמות (פברואר 2026). מחיר לק"ג = קבוצת הסדרה × קוד הצבע.
    // סדרות שלא מופיעות במחירון של קליל (9200, 4900 SKY, רשת באוהאוס, משקוף עיוור ZERO LINE) בלי קבוצה עד שיוחלט
    var WIN_GROUPS = [
        { k: 'BASIC', label: 'בייסיק', series: ['7000', '7500', '2000', '2200', '9000', '9400', '5500', '55000', '4900', '4500', '4400', '47500', '4750', '3100', '10000', '11000', '14000'] },
        { k: 'SKY', label: 'קליל SKY', series: ['8300'] },
        { k: 'BELGI', label: 'קליל בלגי', series: ['1300', '1700', '4100', '7100'] },
        { k: 'BAUHAUS', label: 'באוהאוס', series: ['1600', '2600', '5600', '7600'] },
        { k: 'BAUHAUS_T', label: 'באוהאוס טרמי', series: ['5800', '7800'] },
        { k: 'ZERO', label: 'ZERO LINE', series: ['5400', '7400'] }
    ];
    var WIN_CODES = [
        { key: 'A20', code: 'A20', label: 'לבן' },
        { key: 'A40', code: 'A40', label: 'גוונים (RAL)' },
        { key: 'A50', code: 'A50', label: 'IRON' },
        { key: 'A70', code: 'A70', label: 'מטאל' },
        { key: 'AN220', code: 'AN220', label: 'אילגון' }
    ];
    // יורם 18.12: בסדרות 4100 ו-7100 אין מיל פיניש
    var MF_BLOCK = ['4100', '7100'];
    function winGroupOf(series) {
        series = String(series || '');
        for (var i = 0; i < WIN_GROUPS.length; i++) if (WIN_GROUPS[i].series.indexOf(series) !== -1) return WIN_GROUPS[i].k;
        return '';
    }
    function windowsLinePrice(it, code, custObj) {
        var g = winGroupOf(lineSeries(it));
        if (!g || !code) return undefined;
        var key = g + '|' + code;
        var mine = numMap(customerWindowsPrices(custObj));
        if (mine[key] !== undefined) return mine[key];
        var b = numMap(st.winBase);
        return b[key] !== undefined ? b[key] : undefined;
    }
    function isRawCode(code) { return code === 'A00' || code === 'BA00' || code === 'RAW_IMPORT'; }
    function mfBlockedLine(it, defaultColor) {
        if (!it || itemDiv(it) !== W) return false;
        if (MF_BLOCK.indexOf(lineSeries(it)) === -1) return false;
        var code = '';
        try { code = window.detectPriceCodeForItem(it, defaultColor || 'לבן'); } catch (e) {}
        return isRawCode(code) || isRawCode(it.priceCode);
    }
    function defColor() { try { var g = document.getElementById('global-color'); return (g && String(g.value || '').trim()) || 'לבן'; } catch (e) { return 'לבן'; } }
    var MF_MSG = 'בסדרות 4100 ו-7100 אין מיל פיניש (MF). בוחרים צבע אחר.';
    function codesMeta() {
        // A20 = לבן בסיסטמות בלבד (יורם 17.12.2026), מופיע רק במחירון הסיסטמות
        var list = (window.KLIL_PRICE_ITEMS_META || []).filter(function (m) { return m && m.key && m.key !== 'PASS_IMPORT' && m.key !== 'A20'; });
        var ww = window.KLIL_WIN_WHITE_META;
        if (ww) { var i = list.findIndex(function (m) { return m.key === 'A40'; }); list.splice(i >= 0 ? i + 1 : 0, 0, ww); }
        return list;
    }
    function winTableHtml(cur, base, editable) {
        return WIN_GROUPS.map(function (g) {
            return '<tr><th colspan="' + (editable && base ? 4 : 3) + '" style="background:#002060;color:#fff;text-align:right">' + esc(g.label) +
                ' <span style="font-weight:400;font-size:0.78rem">(' + esc(g.series.map(function (x) { return seriesLabel(x).replace(/^קליל\s*/, ''); }).join(', ')) + ')</span></th></tr>' +
                WIN_CODES.map(function (m) {
                    var key = g.k + '|' + m.key, v = cur[key];
                    if (!editable) {
                        var ok = v !== undefined && isFinite(Number(v));
                        return '<tr><td><b>' + esc(m.code) + '</b></td><td>' + esc(m.label) + '</td><td style="text-align:left;font-weight:700;color:' + (ok ? '#15803d' : '#94a3b8') + '">' +
                            (ok ? Number(v).toFixed(2) + ' ₪ <span class="kdiv-muted">לק״ג</span>' : 'לא הוגדר') + '</td></tr>';
                    }
                    return '<tr><td><b>' + esc(m.code) + '</b></td><td>' + esc(m.label) + ' <span class="kdiv-muted">₪ לק״ג</span></td>' +
                        '<td><input type="number" step="0.01" min="0" data-code="' + esc(key) + '" value="' + (v !== undefined ? esc(v) : '') + '" placeholder="' + (base ? 'כמו בסיסי' : '') + '"></td>' +
                        (base ? '<td class="kdiv-muted">' + (base[key] !== undefined ? esc(base[key]) : '—') + '</td>' : '') + '</tr>';
                }).join('');
        }).join('');
    }
    async function openWindowsPrices(preSel, mountEl) {
        if (!isAdmin()) return;
        var inline = !!(mountEl && mountEl.nodeType === 1); // 20.12: גם בתוך חלון המחירונים, לא רק כחלון קופץ
        await loadWindowsPrices();
        var custs = [];
        try { custs = (typeof customersList !== 'undefined' ? customersList : []).filter(function (c) { return c && c.approved !== false && !c.deleted && rowKeyOf(c); }); } catch (e) {}
        custs.sort(function (a, b) { return String(a.businessName || '').localeCompare(String(b.businessName || ''), 'he'); });
        var ov = document.createElement('div'); ov.className = inline ? 'kdiv-wp-inline' : 'kdiv-ov';
        var sel = (preSel !== undefined && preSel !== null) ? String(preSel) : '';
        function draw() {
            var isBase = !sel;
            var cur = isBase ? numMap(st.winBase) : numMap(st.winEdits[sel]);
            var cust = isBase ? null : custs.filter(function (c) { return rowKeyOf(c) === sel; })[0];
            ov.innerHTML = '<div class="kdiv-card" style="max-width:' + (inline ? '760px;box-shadow:none;border:1.5px solid #cbd5e1;max-height:none' : '640px') + '"><h3>מחירון סיסטמות</h3>' +
                '<p class="kdiv-sub">מחיר לק״ג לפי קבוצת הסדרה וקוד הצבע, כמו במחירון של קליל. ללקוח בלי מחיר אישי מוצג המחיר הבסיסי.</p>' +
                '<div class="kdiv-field" style="margin-bottom:12px"><label style="font-weight:700;color:#002060">מחירון של</label><select data-k="who">' +
                '<option value="">מחירון בסיסי (לכל הלקוחות)</option>' +
                custs.map(function (c) { var k = rowKeyOf(c); return '<option value="' + esc(k) + '"' + (k === sel ? ' selected' : '') + '>' + esc(c.businessName || c.username || k) + '</option>'; }).join('') +
                '</select></div>' +
                '<table class="kdiv-tbl"><tr><th>קוד</th><th>תיאור</th><th>מחיר</th>' + (isBase ? '' : '<th>בסיסי</th>') + '</tr>' +
                winTableHtml(cur, isBase ? null : numMap(st.winBase), true) + '</table>' +
                (cust ? '' : (isBase && !Object.keys(st.winBase || {}).length ? '<p class="kdiv-muted" style="margin-top:8px">עוד אין מחירון בסיסי לסיסטמות. עד שימולא, שורת סיסטמות תצא בלי מחיר.</p>' : '')) +
                '<div class="kdiv-row" style="margin-top:14px"><button type="button" class="kdiv-pri" data-v="save">שמירה</button>' + (inline ? '' : '<button type="button" data-v="x">סגור</button>') + '</div></div>';
        }
        ov.addEventListener('change', function (ev) { if (ev.target && ev.target.getAttribute('data-k') === 'who') { sel = ev.target.value; draw(); } });
        ov.addEventListener('click', async function (ev) {
            var b = ev.target.closest ? ev.target.closest('button') : null;
            if (!inline && (ev.target === ov || (b && b.getAttribute('data-v') === 'x'))) return closeOv(ov);
            if (!b || b.getAttribute('data-v') !== 'save') return;
            var vals = {};
            ov.querySelectorAll('input[data-code]').forEach(function (inp) { var v = String(inp.value || '').trim(); if (v !== '' && isFinite(Number(v)) && Number(v) >= 0) vals[inp.getAttribute('data-code')] = Number(v); });
            var t = tokens();
            b.disabled = true;
            var args = sel ? { p_token: t.admin, p_row: sel, p_prices: vals } : { p_token: t.admin, p_base: vals };
            var r = await rpc('klil_windows_prices_admin_put', args);
            b.disabled = false;
            if (r && r.ok) {
                st.winBase = numMap(r.base); st.winEdits = r.edits || {};
                toast('✅ מחירון הסיסטמות נשמר' + (sel ? ' ללקוח' : ' (בסיסי לכולם)') + '.', 'success');
                draw();
            } else toast('השמירה לא הצליחה' + (r && r.reason === 'auth' ? ': צריך להתחבר מחדש כמנהל.' : '. נסה שוב.'), 'error');
        });
        draw();
        if (inline) { mountEl.innerHTML = ''; mountEl.appendChild(ov); } else document.body.appendChild(ov);
    }

    // ---------- "המחירון שלי" בעולם החלונות (17.12) ----------
    function findCust(explicitCustId) {
        var list = [];
        try { if (typeof loadCustomersData === 'function') loadCustomersData(); list = (typeof customersList !== 'undefined' ? customersList : []) || []; } catch (e) {}
        var c = null;
        if (explicitCustId) c = list.filter(function (x) { return x && String(x.id) === String(explicitCustId); })[0] || null;
        if (!c) { try { if (typeof getPricingCustomerForActiveOrder === 'function') c = getPricingCustomerForActiveOrder(null); } catch (e) {} }
        if (!c) {
            try {
                var me = (typeof currentLoggedCustomer !== 'undefined') ? currentLoggedCustomer : null;
                if (me && !me.isAdmin) c = list.filter(function (x) { return x && String(x.id) === String(me.id); })[0] || me;
            } catch (e) {}
        }
        return c;
    }
    async function openWindowsMyPrices(explicitCustId) {
        var cust = findCust(explicitCustId);
        if (!cust) { toast('אנא התחבר כלקוח כדי לצפות במחירון האישי שלך.', 'info'); return; }
        if (!st.winLoaded) await loadWindowsPrices();
        var mine = numMap(customerWindowsPrices(cust)), base = numMap(windowsBase());
        var unit = function (m) { try { if (typeof klilUnitText === 'function') return klilUnitText(m); } catch (e) {} return m.unitType === 'unit6m' ? 'ליחידת 6 מ׳' : (m.unitType === 'perm' ? 'למטר' : 'לק״ג'); };
        var merged = {}; Object.keys(base).forEach(function (k) { merged[k] = base[k]; }); Object.keys(mine).forEach(function (k) { merged[k] = mine[k]; });
        var rows = winTableHtml(merged, null, false);
        var any = Object.keys(mine).length || Object.keys(base).length;
        var ov = document.createElement('div'); ov.className = 'kdiv-ov';
        ov.innerHTML = '<div class="kdiv-card" style="max-width:580px"><h3>💰 ' + (isAdmin() ? 'מחירון סיסטמות של הלקוח' : 'המחירון שלי: סיסטמות') + ' · ' + esc(cust.businessName || cust.username || '') + '</h3>' +
            '<p class="kdiv-sub">מחיר לק״ג לפי קבוצת הסדרה וקוד הצבע. המחירים לפני מע״מ.</p>' +
            (any ? '' : '<p style="background:#fffbeb;border:1px solid #f59e0b;color:#92400e;padding:10px;border-radius:9px">⚠️ עדיין לא נקבע מחירון לסיסטמות.</p>') +
            '<table class="kdiv-tbl"><tr><th>קוד</th><th>תיאור</th><th style="text-align:left">מחיר</th></tr>' + rows + '</table>' +
            '<div class="kdiv-row" style="margin-top:14px"><button type="button" class="kdiv-pri" data-v="x">סגור</button></div></div>';
        ov.addEventListener('click', function (ev) {
            var b = ev.target.closest ? ev.target.closest('button') : null;
            if (ev.target === ov || (b && b.getAttribute('data-v') === 'x')) closeOv(ov);
        });
        document.body.appendChild(ov);
    }

    // ---------- הצעות מחיר (מנהל): תחום לפי הפרופיל הראשון ----------
    function quoteLineCheck(items, i, profileId) {
        var pd = profileDiv(profileId);
        for (var k = 0; k < (items || []).length; k++) {
            if (k === i || !items[k] || !items[k].itemId) continue;
            var d = itemDiv(items[k]);
            if (d !== pd.division) return { ok: false, msg: 'אי אפשר לערבב בהצעה אחת ' + LABEL[d] + ' עם ' + LABEL[pd.division] + '. פותחים הצעה נפרדת.' };
        }
        return { ok: true, division: pd.division, series: pd.series };
    }
    function quoteProfileAllowed(items, profileId) {
        var first = null;
        for (var k = 0; k < (items || []).length; k++) if (items[k] && items[k].itemId) { first = itemDiv(items[k]); break; }
        return !first || profileDiv(profileId).division === first;
    }

    // ---------- תצוגה מקדימה בלבד: שני פרופילי חלונות לדוגמה ----------
    function previewDemo() {
        var host = String(window.location.hostname || '');
        if (host.indexOf('githack') === -1 && !/[?&]divdemo=1/.test(window.location.search)) return;
        if (document.querySelector('[data-kdiv-demo="1"]')) return;
        var container = document.querySelector('.main-content-wrapper .container');
        var tmpl = document.querySelector('#main-app .item-row');
        if (!container || !tmpl) return;
        var sec = document.createElement('div'); sec.className = 'category-section'; sec.id = 'kdiv-demo-sec';
        sec.innerHTML = '<div class="category-title">קליל 9000 (דוגמה בתצוגה מקדימה)</div>';
        [['D-02977', '02977', 'דוגמה: מסגרת חלון'], ['D-03477', '03477', 'דוגמה: כנף חלון']].forEach(function (x) {
            var r = tmpl.cloneNode(true);
            r.dataset.id = x[0]; r.dataset.cat = x[1]; r.dataset.desc = x[2]; r.dataset.weight = '6';
            r.dataset.division = W; r.dataset.series = '9000'; r.dataset.kdivDemo = '1';
            var t = r.querySelector('.item-title'); if (t) t.textContent = x[2];
            sec.appendChild(r);
        });
        container.appendChild(sec);
    }


    // ---------- מחירון חלונות בכרטיס הלקוח (17.12) ----------
    function winSummaryText(c) {
        var rk = rowKeyOf(c);
        var baseN = Object.keys(st.winBase || {}).length;
        var mineN = rk ? Object.keys(numMap(st.winEdits[rk])).length : 0;
        var t = mineN ? ('אישי: ' + mineN + ' מחירים, השאר מהבסיסי') : 'בסיסי, כמו לכל הלקוחות';
        if (!baseN) t += ' · המחירון הבסיסי עוד ריק, סיסטמות יוצגו ב-₪0';
        return t;
    }
    function winCardHtml(c) {
        if (!c) return '';
        var rk = rowKeyOf(c);
        return '<div class="kdiv-wincard" style="margin-top:8px;font-size:0.82rem;color:#334155;background:#f8fafc;border:1px solid #cbd5e1;border-radius:7px;padding:5px 9px;display:inline-flex;gap:8px;align-items:center;flex-wrap:wrap">' +
            '<span>🪟 <b style="color:#002060">מחירון סיסטמות:</b> <span data-kdiv-wsum="' + esc(String(c.id)) + '">' + esc(st.winLoaded ? winSummaryText(c) : 'טוען...') + '</span></span>' +
            (rk ? '<button type="button" onclick="KlilDivisions.openWindowsPrices(\'' + esc(rk) + '\')" style="background:#002060;color:#fff;border:none;padding:3px 10px;border-radius:6px;font-size:0.76rem;font-weight:bold;cursor:pointer">✏️ שנה ללקוח</button>'
                : '<span class="kdiv-muted">(ללקוח אין שורת מחירון, לכן הוא מקבל את הבסיסי)</span>') +
            '</div>';
    }
    var winFillBusy = false;
    async function fillWinSummaries() {
        var els = document.querySelectorAll('[data-kdiv-wsum]');
        if (!els.length || winFillBusy) return;
        winFillBusy = true;
        try {
            if (!st.winLoaded) await loadWindowsPrices();
            var list = (typeof customersList !== 'undefined' ? customersList : []) || [];
            els.forEach(function (el) {
                var c = list.filter(function (x) { return x && String(x.id) === el.getAttribute('data-kdiv-wsum'); })[0];
                var t = c ? (st.winLoaded ? winSummaryText(c) : 'לא נטען') : '';
                if (el.textContent !== t) el.textContent = t;
            });
        } finally { winFillBusy = false; }
    }

    window.klilProfileNo = function (id) { try { return profileNo(id); } catch (e) { return String(id == null ? '' : id); } };
    window.KlilDivisions = {
        PERGOLA: P, WINDOWS: W, CURTAIN: C, serDiv: serDiv, SERIES: SERIES, label: function (d) { return LABEL[d] || ''; }, docDiv: docDiv, docLabel: docLabel, badgeHtml: badgeHtml,
        profileDiv: profileDiv, itemDiv: itemDiv, cartDiv: cartDiv, isWindowsItem: isWindowsItem,
        current: function () { var e = effective(); return e ? e.division : ''; },
        profileNo: profileNo, nextSeriesNo: nextSeriesNo,
        windowsBase: windowsBase, customerWindowsPrices: customerWindowsPrices, loadWindowsPrices: loadWindowsPrices,
        seriesSummary: seriesSummary, lineGroup: lineGroup,
        windowsLinePrice: windowsLinePrice, winGroupOf: winGroupOf, mfBlockedLine: mfBlockedLine, WIN_GROUPS: WIN_GROUPS,
        formFields: formFields, openMissing: openMissing, openWindowsPrices: openWindowsPrices,
        quoteLineCheck: quoteLineCheck, quoteProfileAllowed: quoteProfileAllowed, apply: applyFilter, pick: pick,
        // 17.12: מעבר לתחום של טיוטה שמורה (כפתור "המשך לערוך" כשהמסך בתחום השני)
        activate: function (div) { if (div !== P && div !== W && div !== C) return; var e = effective(); if (e && e.division === div) return; setActive({ division: div, series: div === W ? SERIES[0].key : (div === C ? SERIES_C[0].key : '') }); },
        winCardHtml: winCardHtml, fillWinSummaries: fillWinSummaries
    };

    function boot() {
        wrapAll(); detachInlineSearch(); ensureFormFields(); previewDemo(); applyFilter();
        loadWindowsPrices();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 300); });
    else setTimeout(boot, 300);
    window.addEventListener('load', function () { setTimeout(function () { wrapAll(); previewDemo(); applyFilter(); }, 800); });
    setInterval(function () { try { wrapAll(); detachInlineSearch(); previewDemo(); applyIfChanged(); fillWinSummaries(); } catch (e) {} }, 1500);
    setInterval(function () { try { loadWindowsPrices(); } catch (e) {} }, 60000);
})(window, document);
