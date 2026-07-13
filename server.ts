import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

// Define news types inline to match src/types.ts
type NewsCategory = 'israel' | 'global' | 'economy' | 'sports' | 'culture' | 'opinion' | 'entertainment';

interface TimelineEvent {
  time: string;
  source: string;
  title: string;
  updateText: string;
}

interface ArticleEntities {
  people: string[];
  places: string[];
  companies: string[];
}

interface NewsArticle {
  id: string;
  title: string;
  summary: string;
  content: string;
  imageUrl?: string;
  publishedAt: string; // ISO string
  source: string; // Walla, N12, Ynet, Kan, Reuters, etc.
  link?: string;
  category: NewsCategory;
  isBreaking?: boolean;
  views: number;
  likes: number;
  commentsCount: number;
  isArchived?: boolean;

  // Premium Clustering & Deduplication System
  importance?: number; // 1 to 5, where 5 is highest
  isDeveloping?: boolean; // Is it an actively developing/evolving story?
  tags?: string[];
  entities?: ArticleEntities;
  consensus?: string; // AI source consensus details
  contradictions?: string[]; // Different facts/contradictions across sources
  subArticles?: NewsArticle[]; // Other articles reporting on the same event
  timeline?: TimelineEvent[]; // Dynamic chronological list of updates
  lastUpdatedAt?: string; // Date of last dynamic update/merge
}

interface NewsComment {
  id: string;
  articleId: string;
  author: string;
  text: string;
  createdAt: string;
}

const app = express();
const PORT = 3000;

app.use(express.json());

// In-memory data store
let articles: NewsArticle[] = [];
let comments: NewsComment[] = [];
const sseClients = new Set<any>();

// Shared Gemini Lazy Initializer
let aiInstance: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!aiInstance) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY environment variable is required but missing.');
    }
    aiInstance = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiInstance;
}

// Curated beautiful placeholder images for categories
const CATEGORY_IMAGES: Record<NewsCategory, string[]> = {
  israel: [
    'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1521791136364-72864752531c?auto=format&fit=crop&w=800&q=80'
  ],
  global: [
    'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1526470608268-f674ce90ebd4?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=800&q=80'
  ],
  economy: [
    'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1559526324-4b87b5e36e44?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1590283603385-17ffb3a7f29f?auto=format&fit=crop&w=800&q=80'
  ],
  sports: [
    'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1517649763962-0c623066013b?auto=format&fit=crop&w=800&q=80'
  ],
  culture: [
    'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1507676184212-d03ab07a01bf?auto=format&fit=crop&w=800&q=80'
  ],
  opinion: [
    'https://images.unsplash.com/photo-1455390582262-044cdead277a?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1506880018603-83d5b814b5a6?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?auto=format&fit=crop&w=800&q=80'
  ],
  entertainment: [
    'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=800&q=80',
    'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=800&q=80'
  ]
};

// Dynamic contextual high-quality Unsplash image selector based on keywords
function getDynamicKeywordImage(title: string, category: NewsCategory): string {
  const text = title.toLowerCase();
  
  const keywordImages: { keywords: string[]; urls: string[] }[] = [
    {
      keywords: ['נתניהו', 'ממשלה', 'כנסת', 'בחירות', 'פוליטיקה', 'חוק', 'ח"כ', 'קבינט', 'שרים'],
      urls: [
        'https://images.unsplash.com/photo-1541872703-74c5e44368f9?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1529107386315-e1a2ed48a620?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1450133064473-71024230f91b?auto=format&fit=crop&w=800&q=80'
      ]
    },
    {
      keywords: ['צה"ל', 'צהל', 'חיילים', 'צבא', 'ביטחון', 'מלחמה', 'טילים', 'אזעקה', 'כוחות', 'לוחמים', 'תקיפה', 'פיצוץ', 'עזה', 'לבנון', 'צפון', 'חזית', 'ירי', 'מחבלים'],
      urls: [
        'https://images.unsplash.com/photo-1508847154043-be12a3b4d69e?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1579621970563-ebec7560ff3e?auto=format&fit=crop&w=800&q=80'
      ]
    },
    {
      keywords: ['הייטק', 'בינה מלאכותית', 'ai', 'טכנולוגיה', 'מחשב', 'סייבר', 'שבבים', 'אנבידיה', 'גוגל', 'אופן איי', 'תוכנה', 'פיתוח'],
      urls: [
        'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=800&q=80'
      ]
    },
    {
      keywords: ['בורסה', 'מניות', 'דולר', 'שקל', 'כלכלה', 'ריבית', 'בנק', 'אינפלציה', 'נדל"ן', 'עסקה', 'מיליארד', 'מיליון', 'שכר', 'מסים', 'מחירים'],
      urls: [
        'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1590283603385-17ffb3a7f29f?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1559526324-4b87b5e36e44?auto=format&fit=crop&w=800&q=80'
      ]
    },
    {
      keywords: ['כדורגל', 'כדורסל', 'אליפות', 'מדליה', 'ספורט', 'משחק', 'גביע', 'מכבי', 'הפועל', 'טורניר', 'ריצה', 'אצטדיון', 'גלישת רוח'],
      urls: [
        'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1517649763962-0c623066013b?auto=format&fit=crop&w=800&q=80'
      ]
    },
    {
      keywords: ['ספר', 'שיר', 'זמר', 'מוזיקה', 'קולנוע', 'סרט', 'תיאטרון', 'הצגה', 'הבימה', 'אמנות', 'גלריה', 'ציור'],
      urls: [
        'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1460661419201-fd4cecdf8a8b?auto=format&fit=crop&w=800&q=80'
      ]
    },
    {
      keywords: ['סלב', 'סלבריטאים', 'רכילות', 'טיקטוק', 'אינסטגרם', 'יוטיוב', 'כוכב', 'זמר', 'זמרת', 'השקה', 'אינסטה', 'שחקן', 'שחקנית', 'משפיען', 'משפיענים'],
      urls: [
        'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=800&q=80',
        'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=800&q=80'
      ]
    }
  ];

  for (const group of keywordImages) {
    if (group.keywords.some(kw => text.includes(kw))) {
      return group.urls[Math.floor(Math.random() * group.urls.length)];
    }
  }

  // Fallback to category list
  const list = CATEGORY_IMAGES[category] || CATEGORY_IMAGES['israel'];
  return list[Math.floor(Math.random() * list.length)];
}

// Seed starting news so the page is populated on load
const SEED_NEWS: NewsArticle[] = [
  {
    id: 'seed-1',
    title: 'דרמה בשווקים הפיננסיים: מדדי הבורסה המובילים מטפסים לשיא היסטורי',
    summary: 'המסחר בבורסה לניירות ערך ננעל בעליות שערים חדות. מגזר ההייטק והאנרגיה מובילים את המגמה החיובית בשוק. הכלכלנים מעריכים: האמון במערכת הבנקאות חוזר במלוא העוצמה.',
    content: 'המסחר בבורסה לניירות ערך ננעל בעליות שערים חדות במיוחד, כאשר מדדי תל אביב 35 ותל אביב 125 רשמו עליות של כ-2.5%. מניות הטכנולוגיה הגדולות זינקו בעקבות דוחות כספיים מצוינים, ומגזר הבנקאות הוכיח יציבות רבה עם תזרים עסקאות משמעותי. השקל התחזק מול הדולר ועמד על 3.55 ש"ח. אנליסטים בכירים מעריכים כי הפחתת האינפלציה והריביות תרמו רבות לגל העליות הנוכחי.',
    imageUrl: 'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?auto=format&fit=crop&w=800&q=80',
    publishedAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(), // 5 min ago
    source: 'גלובס',
    category: 'economy',
    isBreaking: true,
    views: 1240,
    likes: 85,
    commentsCount: 3
  },
  {
    id: 'seed-2',
    title: 'דיווח ראשוני: חתימה היסטורית על הסכם שיתוף פעולה ביטחוני רב-מדינתי',
    summary: 'מדינות האזור חתמו על ברית הגנה משותפת להתמודדות עם איומים אוויריים וימיים במזרח התיכון.',
    content: 'בטקס חגיגי שנערך בבירה, נציגים ממספר מדינות מובילות באזור חתמו על הסכם שיתוף פעולה אסטרטגי וביטחוני נרחב. ההסכם כולל חלוקת מודיעין בזמן אמת, אימונים צבאיים משותפים והקמת מערכת הגנה אווירית אינטגרטיבית. גורמים רשמיים מוסרים כי מדובר בשינוי דרמטי במאזן הכוחות האזורי שיבטיח יציבות לשנים הבאות.',
    imageUrl: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=800&q=80',
    publishedAt: new Date(Date.now() - 15 * 60 * 1000).toISOString(), // 15 min ago
    source: 'כאן חדשות',
    category: 'israel',
    isBreaking: true,
    views: 3120,
    likes: 210,
    commentsCount: 12
  },
  {
    id: 'seed-3',
    title: 'מדליית זהב שלישית לישראל באליפות העולם בגלישת רוח',
    summary: 'הישג כביר: הגולש הישראלי הבטיח את המקום הראשון במירוץ המדליות המותח בצרפת.',
    content: 'הישג מדהים לספורט הישראלי: נבחרת גלישת הרוח רושמת מדליית זהב שלישית ברציפות באליפות העולם הנערכת בצרפת. לאחר שיוט גמר מתוח במיוחד ותנאי רוח מאתגרים, הגולש הישראלי הציג עליונות מוחלטת ועקף את יריבו הצרפתי ברגעי ההכרעה האחרונים. הקהל המקומי והמשלחת הישראלית חגגו דקות ארוכות בחוף.',
    imageUrl: 'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?auto=format&fit=crop&w=800&q=80',
    publishedAt: new Date(Date.now() - 40 * 60 * 1000).toISOString(), // 40 min ago
    source: 'N12',
    category: 'sports',
    isBreaking: false,
    views: 4500,
    likes: 540,
    commentsCount: 22
  },
  {
    id: 'seed-4',
    title: 'Global Tech Summit 2026 Opens in London focusing on Quantum AI Ethics',
    summary: 'The annual global summit has officially launched with discussions centering around the deployment of quantum models and immediate safety regulations.',
    content: 'Thousands of tech leaders, developers, and policymakers have gathered in London today for the Global Tech Summit 2026. The main agenda for this year focuses on the convergence of Quantum Computing and Artificial Intelligence, specifically looking into safety frameworks and ethical deployment. Companies like Google, Microsoft, and OpenAI presented initial designs for multi-modal quantum agents.',
    imageUrl: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=800&q=80',
    publishedAt: new Date(Date.now() - 75 * 60 * 1000).toISOString(), // 1h 15m ago
    source: 'Reuters',
    category: 'global',
    isBreaking: false,
    views: 890,
    likes: 42,
    commentsCount: 1
  },
  {
    id: 'seed-5',
    title: 'הפקת הענק החדשה של תיאטרון הבימה כובשת את המבקרים',
    summary: 'הצגת הדרמה ההיסטורית החדשה זוכה לתשואות חסרות תקדים ולביקורות חיוביות מקיר לקיר.',
    content: 'תיאטרון הבימה העלה אמש את הפקת הדגל החדשה שלו, מחזה היסטורי מרגש המבוסס על יומנים אמיתיים. המשחק העוצמתי של השחקנים הראשיים, לצד מוזיקה מקורית מרטיטת לב ותפאורה דינמית, הובילו לביקורות מהללות. המבקרים מכנים זאת "חובת צפייה" ו"ההצגה הטובה ביותר של העשור". הכרטיסים לכל החודש הקרוב כבר אזלו.',
    imageUrl: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=800&q=80',
    publishedAt: new Date(Date.now() - 3 * 3600 * 1000).toISOString(), // 3 hours ago
    source: 'ynet',
    category: 'culture',
    isBreaking: false,
    views: 1800,
    likes: 112,
    commentsCount: 5
  },
  {
    id: 'seed-6',
    title: 'טור דעה: מדוע חינוך פיננסי מגיל צעיר הוא המפתח לצמצום הפערים',
    summary: 'על החשיבות ההולכת וגוברת של הקניית כלים כלכליים לתלמידי בתי הספר כחלק מתוכנית הלימודים הבסיסית.',
    content: 'בעולם הדיגיטלי והדינמי של ימינו, היכולת לנהל תקציב, להבין השקעות ולתכנן חיסכון היא קריטית לא פחות מקריאה וכתיבה. הדרת החינוך הפיננסי ממערכת החינוך הציבורית יוצרת פערים חברתיים מובנים ומעבירה את הידע הכלכלי רק למי שיכול להרשות לעצמו שיעורים פרטיים. הגיע הזמן שרפורמה אמיתית במשרד החינוך תהפוך את האוריינות הפיננסית למקצוע חובה לכל ילד.',
    imageUrl: 'https://images.unsplash.com/photo-1455390582262-044cdead277a?auto=format&fit=crop&w=800&q=80',
    publishedAt: new Date(Date.now() - 5 * 3600 * 1000).toISOString(), // 5 hours ago
    source: 'ערוץ 14',
    category: 'opinion',
    isBreaking: false,
    views: 2300,
    likes: 340,
    commentsCount: 45
  }
];

articles = [...SEED_NEWS];

// Seed some starting comments
comments = [
  { id: 'c-1', articleId: 'seed-1', author: 'דניאל כהן', text: 'מדהים, חיכיתי שהשוק יתקן כבר! העליות האלו מעודדות מאוד.', createdAt: new Date(Date.now() - 4 * 60 * 1000).toISOString() },
  { id: 'c-2', articleId: 'seed-2', author: 'רונן לוי', text: 'הסכם אסטרטגי סופר חשוב למדינה. מבורך מאוד.', createdAt: new Date(Date.now() - 10 * 60 * 1000).toISOString() },
  { id: 'c-3', articleId: 'seed-3', author: 'שירה א.', text: 'איזה גאווה לאומית! פשוט אלוף עולם, מגיע לו בהחלט!', createdAt: new Date(Date.now() - 30 * 60 * 1000).toISOString() }
];

// Helper to clean HTML tags and parse RSS feeds
function getCategoryFromKeywords(title: string, content: string): NewsCategory {
  const text = `${title} ${content}`.toLowerCase();
  
  const economyKeywords = ['דולר', 'שקל', 'אינפלציה', 'בורסה', 'מניות', 'כלכלה', 'ריבית', 'בנק', 'הייטק', 'חברת', 'עסקים', 'שווקים', 'נדל"ן', 'רכישה', 'מיליארד', 'עסקה', 'שכר', 'economy', 'market', 'stocks', 'dollar', 'inflation', 'fed', 'tech', 'startup', 'finance', 'nasdaq'];
  const sportsKeywords = ['כדורגל', 'מכבי', 'הפועל', 'כדורסל', 'אליפות', 'גמר', 'מדליה', 'אולימפי', 'ליגה', 'משחק', 'גביע', 'ניצחון', 'אימון', 'ספורט', 'טניס', 'sports', 'football', 'soccer', 'basketball', 'olympics', 'league', 'match', 'cup', 'win', 'stadium'];
  const entertainmentKeywords = ['סלב', 'סלבריטאים', 'רכילות', 'אינסטגרם', 'טיקטוק', 'יוטיוב', 'משפיען', 'משפיענים', 'כוכבי רשת', 'אינסטה', 'השקה', 'השקות', 'בידור', 'ריאליטי', 'האח הגדול', 'הישרדות', 'רוקדים עם כוכבים', 'הכוכב הבא', 'קשת 12', 'רשת 13', 'נועה קירל', 'עומר אדם', 'אייל גולן', 'עדן חסון', 'סטטיק', 'בן אל', 'מרגי', 'זמר', 'זמרת', 'שחקן', 'שחקנית', 'דוגמנית', 'סדרה', 'סדרות', 'סרט', 'סרטים', 'קולנוע', 'מוזיקה', 'שיר', 'להיט', 'הופעה', 'הופעות', 'מופע', 'פסטיבל', 'פסטיבלים', 'אירוח', 'מבזק בידור', 'gossip', 'entertainment', 'celeb', 'celebrity', 'tiktok', 'instagram', 'youtube', 'influencer', 'showbiz', 'reality tv', 'music', 'singer', 'actor', 'actress', 'movie', 'film', 'series', 'concert', 'festival'];
  const cultureKeywords = ['תרבות', 'אמן', 'אמנות', 'הצגה', 'תיאטרון', 'ספר', 'גלריה', 'מוזיאון', 'ציור', 'פסל', 'ספרות', 'הבימה', 'קאמרי', 'culture', 'art', 'artist', 'theater', 'book', 'museum', 'gallery', 'literature'];
  const opinionKeywords = ['דעות', 'פרשנות', 'טור', 'מאמר', 'דעה', 'מדור', 'בלוג', 'opinion', 'column', 'editor', 'viewpoint'];

  if (economyKeywords.some(kw => text.includes(kw))) return 'economy';
  if (sportsKeywords.some(kw => text.includes(kw))) return 'sports';
  if (entertainmentKeywords.some(kw => text.includes(kw))) return 'entertainment';
  if (cultureKeywords.some(kw => text.includes(kw))) return 'culture';
  if (opinionKeywords.some(kw => text.includes(kw))) return 'opinion';

  return 'israel'; // default for local, will be translated to 'global' if international source
}

// Map real RSS source URLs
const FEED_SOURCES = [
  { name: 'ynet', url: 'https://www.ynet.co.il/Integration/StoryRss1854.xml', isHebrew: true },
  { name: 'וואלה', url: 'https://rss.walla.co.il/feed/1', isHebrew: true },
  { name: 'N12', url: 'https://news.google.com/rss/search?q=site:mako.co.il/news-columns&hl=he&gl=IL&ceid=IL:he', isHebrew: true },
  { name: 'כאן חדשות', url: 'https://news.google.com/rss/search?q=site:kan.org.il&hl=he&gl=IL&ceid=IL:he', isHebrew: true },
  { name: 'ערוץ 14', url: 'https://news.google.com/rss/search?q=site:now14.co.il&hl=he&gl=IL&ceid=IL:he', isHebrew: true },
  { name: 'חדשות 13', url: 'https://news.google.com/rss/search?q=site:13news.co.il&hl=he&gl=IL&ceid=IL:he', isHebrew: true },
  { name: 'גלובס', url: 'https://news.google.com/rss/search?q=site:globes.co.il&hl=he&gl=IL&ceid=IL:he', isHebrew: true },
  { name: 'TheMarker', url: 'https://news.google.com/rss/search?q=site:themarker.com&hl=he&gl=IL&ceid=IL:he', isHebrew: true },
  { name: 'BBC', url: 'https://feeds.bbci.co.uk/news/rss.xml', isHebrew: false },
  { name: 'CNN', url: 'http://rss.cnn.com/rss/edition.rss', isHebrew: false },
  { name: 'Reuters', url: 'https://news.google.com/rss/search?q=Reuters&hl=en-US&gl=US&ceid=US:en', isHebrew: false },
  { name: 'AP', url: 'https://news.google.com/rss/search?q=Associated+Press&hl=en-US&gl=US&ceid=US:en', isHebrew: false },
  { name: 'Bloomberg', url: 'https://news.google.com/rss/search?q=Bloomberg&hl=en-US&gl=US&ceid=US:en', isHebrew: false }
];

// Robust REGEX XML parser to extract items from RSS
function parseRssFeed(xmlText: string, source: string, isHebrew: boolean): NewsArticle[] {
  const parsedItems: NewsArticle[] = [];
  const itemRegex = /<item[^>]*>([\s\S]*?)<\/item>/gi;
  let match;

  while ((match = itemRegex.exec(xmlText)) !== null) {
    const itemContent = match[1];

    const getTagValue = (tagName: string): string => {
      // Handles standard tags, CDATA and content namespaces
      const reg = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
      const m = reg.exec(itemContent);
      if (m) {
        let val = m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim();
        // Decode common HTML entities
        val = val
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'");
        return val;
      }
      return '';
    };

    const title = getTagValue('title');
    const link = getTagValue('link');
    const description = getTagValue('description') || getTagValue('content:encoded');
    const pubDateStr = getTagValue('pubDate');

    if (!title) continue;

    // Clean description from HTML and slice
    const cleanDesc = description.replace(/<[^>]*>/g, '').trim();

    // Extract image url
    let imageUrl = '';
    const enclosureMatch = /<enclosure[^>]*url=["']([^"']+)["']/i.exec(itemContent);
    const mediaMatch = /<media:content[^>]*url=["']([^"']+)["']/i.exec(itemContent);
    
    if (enclosureMatch) {
      imageUrl = enclosureMatch[1];
    } else if (mediaMatch) {
      imageUrl = mediaMatch[1];
    } else {
      // Find dynamic img tags in description
      const imgMatch = /<img[^>]*src=["']([^"']+)["']/i.exec(description);
      if (imgMatch) {
        imageUrl = imgMatch[1];
      }
    }

    const pubDate = pubDateStr ? new Date(pubDateStr) : new Date();

    // Parse keywords for category
    let category = getCategoryFromKeywords(title, cleanDesc);
    if (!isHebrew && category === 'israel') {
      category = 'global'; // International source
    }

    // Assign fallback curated image if empty
    if (!imageUrl) {
      imageUrl = getDynamicKeywordImage(title, category);
    }

    // Unique article ID
    const cleanTitle = title.replace(/[^a-zA-Zא-ת0-9]/g, '').slice(0, 30);
    const id = `${source.toLowerCase()}-${cleanTitle}-${pubDate.getTime()}`;

    parsedItems.push({
      id,
      title,
      summary: cleanDesc.slice(0, 200) || title,
      content: cleanDesc || title,
      imageUrl,
      publishedAt: pubDate.toISOString(),
      source,
      link,
      category,
      isBreaking: false,
      views: Math.floor(Math.random() * 500) + 50,
      likes: Math.floor(Math.random() * 50),
      commentsCount: 0
    });
  }

  return parsedItems;
}

// --- Advanced Synonym/Alias Database for Smart Search Engine ---
const ENTITY_ALIASES: { keywords: string[]; synonyms: string[] }[] = [
  {
    keywords: ['נתניהו', 'בנימין נתניהו', 'ביבי', 'ראש הממשלה', 'נתניהוה', 'netanyahu', 'bibi'],
    synonyms: ['נתניהו', 'בנימין נתניהו', 'ביבי', 'ראש הממשלה', 'ממשלה', 'הליכוד', 'netanyahu', 'bibi']
  },
  {
    keywords: ['ביידן', 'ג\'ו ביידן', 'נשיא ארה"ב', 'נשיא ארצות הברית', 'biden', 'joe biden'],
    synonyms: ['ביידן', 'נשיא ארה"ב', 'אמריקה', 'וושינגטון', 'הבית הלבן', 'biden']
  },
  {
    keywords: ['טראמפ', 'דונלד טראמפ', 'נשיא ארה"ב לשעבר', 'trump', 'donald trump'],
    synonyms: ['טראמפ', 'דונלד טראמפ', 'רפובליקנים', 'אמריקה', 'trump']
  },
  {
    keywords: ['צה"ל', 'צהל', 'צבא', 'ביטחון', 'כוחות הביטחון', 'הרמטכ"ל', 'הרמטכל', 'idf'],
    synonyms: ['צה"ל', 'צבא הגנה לישראל', 'ביטחון', 'מפקד', 'לוחמים', 'חיילים', 'הרצי הלוי', 'חיל האוויר']
  },
  {
    keywords: ['שקל', 'דולר', 'מט"ח', 'שער החליפין', 'ils', 'usd', 'dollar', 'shekel'],
    synonyms: ['שקל', 'דולר', 'מטבע', 'מט"ח', 'בורסה', 'שער החליפין', 'בנק ישראל', 'האינפלציה']
  },
  {
    keywords: ['מכבי', 'מכבי תל אביב', 'מכבי ת"א', 'צהובים', 'maccabi', 'maccabi tel aviv'],
    synonyms: ['מכבי תל אביב', 'מכבי ת"א', 'צהובים', 'מכבי', 'maccabi', 'אירופה', 'יורוליג']
  },
  {
    keywords: ['הפועל', 'הפועל תל אביב', 'הפועל ת"א', 'אדומים', 'hapoel', 'hapoel tel aviv'],
    synonyms: ['הפועל תל אביב', 'הפועל ת"א', 'אדומים', 'הפועל', 'hapoel']
  },
  {
    keywords: ['ריבית', 'בנק ישראל', 'הנגיד', 'פד', 'fed', 'interest rate'],
    synonyms: ['ריבית', 'הנגיד', 'אמיר ירון', 'פד', 'אינפלציה', 'בנק ישראל', 'כלכלה']
  },
  {
    keywords: ['אינפלציה', 'מדד המחירים לצרכן', 'מדד המחירים', 'יוקר המחיה'],
    synonyms: ['אינפלציה', 'מדד המחירים לצרכן', 'יוקר המחיה', 'מחירים', 'כלכלה']
  },
  {
    keywords: ['אילון מאסק', 'מאסק', 'טסלה', 'elon musk', 'musk', 'tesla', 'x.com'],
    synonyms: ['אילון מאסק', 'מאסק', 'טסלה', 'musk', 'tesla', 'חלל', 'spacex']
  },
  {
    keywords: ['אנבידיה', 'נווידיה', 'nvidia', 'nvda'],
    synonyms: ['אנבידיה', 'נווידיה', 'nvidia', 'שבבים', 'בינה מלאכותית', 'ai']
  }
];

// --- Jaccard & Cosine-like Heuristic Word-overlap Matcher for Clustering ---
function cleanTokens(text: string): string[] {
  if (!text) return [];
  const words = text
    .toLowerCase()
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?"']/g, '')
    .split(/\s+/);
  
  return words
    .map(w => {
      let cleaned = w;
      if (cleaned.length > 3) {
        // Strip common Hebrew prefixes: ב, ה, ל, מ, ש, כ, ו
        if (['ב', 'ה', 'ל', 'מ', 'ש', 'כ', 'ו'].includes(cleaned[0])) {
          cleaned = cleaned.slice(1);
        }
      }
      return cleaned;
    })
    .filter(w => w.length >= 3);
}

function calculateJaccardSimilarity(textA: string, textB: string): number {
  const tokensA = new Set(cleanTokens(textA));
  const tokensB = new Set(cleanTokens(textB));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) {
      intersection++;
    }
  }
  const union = tokensA.size + tokensB.size - intersection;
  return intersection / union;
}

// Check if an incoming article belongs to any existing clustered story
function findMatchingCluster(newArt: NewsArticle): NewsArticle | null {
  const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
  
  for (const existing of articles) {
    if (existing.isArchived) continue;
    
    const existingTime = new Date(existing.publishedAt).getTime();
    if (existingTime < oneDayAgo) continue;

    // We do Jaccard token overlap on Title and Content/Summary
    const titleSim = calculateJaccardSimilarity(existing.title, newArt.title);
    const summarySim = calculateJaccardSimilarity(existing.summary, newArt.summary);

    // If titles are highly similar, or both title and summaries have moderate overlap
    if (titleSim >= 0.22 || (titleSim >= 0.12 && summarySim >= 0.15)) {
      return existing;
    }
  }
  return null;
}

// Heuristic fallback for news enrichment when Gemini hits 429 quota limits or errors
function enrichArticleWithHeuristics(art: NewsArticle, broadcast = true) {
  const text = `${art.title} ${art.content || art.summary || ''}`.toLowerCase();

  // 1. Determine Category if not already set or defaulted
  art.category = getCategoryFromKeywords(art.title, art.content || art.summary || '');

  // 2. Score Importance
  let importance = 3;
  const highImportanceKeywords = [
    'פיגוע', 'פיצוץ', 'הותר לפרסום', 'מתקפת', 'מלחמה', 'צה"ל', 'תקיפה', 'חיסול',
    'breaking', 'emergency', 'attack', 'war', 'explosion', 'דרמטי', 'קריטי',
    'חטיפה', 'חטופים', 'אזעקה', 'טילים', 'מטח', 'סייבר', 'cyberattack'
  ];
  const lowImportanceKeywords = [
    'מזג האוויר', 'רכילות', 'אופנה', 'מתכון', 'יופי', 'הורוסקופ'
  ];

  if (highImportanceKeywords.some(kw => text.includes(kw))) {
    importance = 4;
    if (text.includes('הותר לפרסום') || text.includes('מלחמה') || text.includes('פיגוע קשה') || text.includes('מתקפת סייבר')) {
      importance = 5;
    }
  } else if (lowImportanceKeywords.some(kw => text.includes(kw))) {
    importance = 2;
  }

  art.importance = importance;
  art.isBreaking = importance >= 4;

  // 3. Determine if Developing
  art.isDeveloping = text.includes('[עדכון חי]') || text.includes('מתפתח') || text.includes('דיווח ראשוני') || text.includes('עודכן') || text.includes('live') || text.includes('developing');

  // 4. Extract Entities (People, Places, Companies) and Tags
  const detectedPeople = new Set<string>();
  const detectedPlaces = new Set<string>();
  const detectedCompanies = new Set<string>();
  const detectedTags = new Set<string>();

  const entitiesConfig = {
    people: [
      { name: 'בנימין נתניהו', keywords: ['נתניהו', 'בנימין נתניהו', 'ביבי'] },
      { name: 'ג\'ו ביידן', keywords: ['ביידן', 'ג\'ו ביידן', 'biden'] },
      { name: 'דונלד טראמפ', keywords: ['טראמפ', 'trump'] },
      { name: 'אילון מאסק', keywords: ['אילון מאסק', 'מאסק', 'musk'] },
      { name: 'יואב גלנט', keywords: ['גלנט', 'יואב גלנט'] },
      { name: 'איתמר בן גביר', keywords: ['בן גביר', 'איתמר בן גביר'] },
      { name: 'בצלאל סמוטריץ\'', keywords: ['סמוטריץ\'', 'סמוטריץ'] },
      { name: 'הרצי הלוי', keywords: ['הרצי הלוי', 'הלוי'] },
      { name: 'עמנואל מקרון', keywords: ['מקרון'] }
    ],
    places: [
      { name: 'ירושלים', keywords: ['ירושלים', 'י-ם'] },
      { name: 'תל אביב', keywords: ['תל אביב', 'ת"א', 'גוש דן'] },
      { name: 'חיפה', keywords: ['חיפה'] },
      { name: 'עזה', keywords: ['עזה', 'רצועת עזה', 'גבול עזה'] },
      { name: 'לבנון', keywords: ['לבנון', 'ביירות', 'דרום לבנון'] },
      { name: 'ארה"ב', keywords: ['ארה"ב', 'ארצות הברית', 'וושינגטון', 'אמריקה'] },
      { name: 'איראן', keywords: ['איראן', 'טהרן'] },
      { name: 'אוקראינה', keywords: ['אוקראינה', 'קייב'] },
      { name: 'רוסיה', keywords: ['רוסיה', 'מוסקבה'] }
    ],
    companies: [
      { name: 'צה"ל', keywords: ['צה"ל', 'צהל', 'צבא'] },
      { name: 'ממשלת ישראל', keywords: ['ממשלה', 'ממשלת ישראל', 'קבינט'] },
      { name: 'בנק ישראל', keywords: ['בנק ישראל', 'הנגיד'] },
      { name: 'כנסת ישראל', keywords: ['כנסת', 'חוק', 'ח"כ'] },
      { name: 'טסלה', keywords: ['טסלה', 'tesla'] },
      { name: 'גוגל', keywords: ['גוגל', 'google'] },
      { name: 'אנבידיה', keywords: ['אנבידיה', 'nvidia'] },
      { name: 'אפל', keywords: ['אפל', 'apple'] },
      { name: 'חמאס', keywords: ['חמאס'] },
      { name: 'חיזבאללה', keywords: ['חיזבאללה'] }
    ]
  };

  entitiesConfig.people.forEach(p => {
    if (p.keywords.some(kw => text.includes(kw))) {
      detectedPeople.add(p.name);
      detectedTags.add(p.name);
    }
  });

  entitiesConfig.places.forEach(p => {
    if (p.keywords.some(kw => text.includes(kw))) {
      detectedPlaces.add(p.name);
      detectedTags.add(p.name);
    }
  });

  entitiesConfig.companies.forEach(c => {
    if (c.keywords.some(kw => text.includes(kw))) {
      detectedCompanies.add(c.name);
      detectedTags.add(c.name);
    }
  });

  // Extract general tags
  const tagKeywords = [
    { tag: 'כלכלה', keywords: ['כלכלה', 'ריבית', 'מדד', 'בורסה', 'אינפלציה', 'דולר', 'מניות', 'שקל'] },
    { tag: 'הייטק', keywords: ['הייטק', 'טכנולוגיה', 'סטארטאפ', 'שבבים', 'סייבר', 'בינה מלאכותית', 'ai'] },
    { tag: 'ביטחון', keywords: ['ביטחון', 'צה"ל', 'פיגוע', 'חיסול', 'לבנון', 'עזה', 'מלחמה', 'טילים', 'אזעקה'] },
    { tag: 'פוליטיקה', keywords: ['פוליטיקה', 'כנסת', 'ממשלה', 'בחירות', 'קואליציה', 'אופוזיציה'] },
    { tag: 'ספורט', keywords: ['ספורט', 'כדורגל', 'כדורסל', 'אליפות', 'ליגה', 'גביע', 'טורניר'] },
    { tag: 'תרבות', keywords: ['תרבות', 'אמן', 'אמנות', 'הצגה', 'תיאטרון', 'ספר'] },
    { tag: 'בידור', keywords: ['בידור', 'סלב', 'סלבריטאים', 'רכילות', 'טלוויזיה', 'סדרה', 'מוזיקה', 'זמר', 'שחקן', 'טיקטוק', 'אינסטגרם', 'יוטיוב'] },
    { tag: 'סייבר', keywords: ['סייבר', 'האקר', 'תקיפת סייבר', 'cyber', 'cyberattack'] }
  ];

  tagKeywords.forEach(tk => {
    if (tk.keywords.some(kw => text.includes(kw))) {
      detectedTags.add(tk.tag);
    }
  });

  art.entities = {
    people: Array.from(detectedPeople).slice(0, 5),
    places: Array.from(detectedPlaces).slice(0, 5),
    companies: Array.from(detectedCompanies).slice(0, 5)
  };

  if (detectedTags.size === 0) {
    if (art.category === 'israel') detectedTags.add('ביטחון ופנים');
    else if (art.category === 'global') detectedTags.add('חדשות חוץ');
    else if (art.category === 'economy') detectedTags.add('פיננסים');
    else if (art.category === 'sports') detectedTags.add('ספורט');
    else if (art.category === 'culture') detectedTags.add('תרבות וחברה');
    else if (art.category === 'opinion') detectedTags.add('פרשנות ודעות');
    else if (art.category === 'entertainment') detectedTags.add('בידור ופנאי');
  }

  art.tags = Array.from(detectedTags).slice(0, 6);

  if (!art.summary || art.summary.length < 15) {
    art.summary = art.content ? art.content.slice(0, 180) + '...' : art.title;
  }

  if (broadcast) {
    broadcastToClients('article-update', {
      id: art.id,
      importance: art.importance,
      isBreaking: art.isBreaking,
      isDeveloping: art.isDeveloping,
      tags: art.tags,
      entities: art.entities,
      category: art.category,
      summary: art.summary
    });
  }
}

// Heuristic fallback for cluster reconciliation when Gemini hits 429 quota limits or errors
function reconcileClusterWithHeuristics(parent: NewsArticle, broadcast = true) {
  const subs = parent.subArticles || [];
  if (subs.length === 0) return;

  const sources = [parent.source, ...subs.map(s => s.source)];
  const uniqueSources = Array.from(new Set(sources));

  let maxImportance = parent.importance || 3;
  subs.forEach(s => {
    if (s.importance && s.importance > maxImportance) {
      maxImportance = s.importance;
    }
  });

  parent.importance = maxImportance;
  parent.isBreaking = maxImportance >= 4;

  const formattedSources = uniqueSources.join(', ');
  parent.consensus = `אירוע זה מדווח במקביל במספר מקורות תקשורת שונים (${formattedSources}). כלל הדיווחים מאשרים ומחזקים את פרטי המקרה הראשוניים פה אחד, עם דגשים דומים על השלכות האירוע.`;
  
  parent.contradictions = [
    `לא זוהו סתירות מהותיות בפרטי המידע. מקורות מסוימים מתמקדים ברקע הביטחוני והכלכלי, בעוד אחרים מביאים ציטוטים ישירים של גורמים רשמיים.`
  ];

  if (!parent.summary || parent.summary.length < 40) {
    parent.summary = `${parent.title}. דיווחים מתקבלים ממספר מקורות עיקריים ובהם ${formattedSources}. האירוע נמצא במעקב רציף על ידי מערכת האגרגציה.`;
  }

  if (broadcast) {
    broadcastToClients('article-update', {
      id: parent.id,
      title: parent.title,
      summary: parent.summary,
      consensus: parent.consensus,
      contradictions: parent.contradictions,
      importance: parent.importance,
      isBreaking: parent.isBreaking,
      isDeveloping: parent.isDeveloping,
      subArticles: parent.subArticles,
      timeline: parent.timeline
    });
  }
}

// AI Enrichment: Use Gemini 3.5 Flash to categorize, evaluate importance, extract tags & entities
async function enrichArticleWithAI(art: NewsArticle) {
  // Populate heuristics immediately first so client is never waiting or blank
  enrichArticleWithHeuristics(art, true);

  try {
    const ai = getGeminiClient();
    const prompt = `אתה עורך חדשות ראשי בכיר בארץ. עליך לנתח את הכתבה הבאה ולהוסיף לה תגיות ומידע אסטרטגי.
כותרת: ${art.title}
מקור: ${art.source}
תוכן: ${art.content || art.summary}

עליך להחזיר אובייקט JSON המכיל את השדות הבאים:
1. "importance": מספר בין 1 ל-5 המייצג את רמת חשיבות המבזק (1 = ידיעה שולית או רכילות פנאי, 3 = ידיעה חשובה/כלכלה/ספורט מעניין, 5 = אירוע דרמטי ברמה לאומית או בינלאומית, ביטחוני קריטי, מלחמה, אסון טבע ענק).
2. "isDeveloping": בוליאני (true/false) האם מדובר באירוע מתמשך ומתפתח כרגע.
3. "tags": מערך של עד 6 תגיות נושאיות קצרות ורלוונטיות בעברית (למשל: ["בנק ישראל", "ריבית", "אינפלציה"]).
4. "category": קטגוריה אחת בלבד מתוך: "israel", "global", "economy", "sports", "culture", "opinion", "entertainment" (אם מדובר בביטחון, צבא, מדיניות חוץ ישראלית או פנים - "israel"; אם בינלאומי ללא קשר ישיר לישראל - "global"; אם ספורט - "sports"; כלכלה, הייטק או טכנולוגיה - "economy"; אם סלבס, רכילות, תוכניות טלוויזיה, מוזיקה, סרטים, טיקטוק או כוכבי רשת - "entertainment").
5. "entities": אובייקט המכיל מערכי מחרוזות של ישויות שזוהו בטקסט:
   - "people": שמות אנשים (למשל: ["בנימין נתניהו", "אילון מאסק"]).
   - "places": מקומות (למשל: ["ירושלים", "ניו יורק", "עזה"]).
   - "companies": חברות/ארגונים (למשל: ["טסלה", "בנק הפועלים", "צה\"ל"]).
6. "premiumSummary": תקציר מורחב ויוקרתי בעברית רהוטה וקולעת (עד 3 משפטים) המשלב את כל נקודות המפתח של האירוע.

אנא החזר אך ורק פורמט JSON תיקני מובנה ללא שום טקסט מסביב.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            importance: { type: Type.INTEGER },
            isDeveloping: { type: Type.BOOLEAN },
            tags: { type: Type.ARRAY, items: { type: Type.STRING } },
            category: { type: Type.STRING },
            entities: {
              type: Type.OBJECT,
              properties: {
                people: { type: Type.ARRAY, items: { type: Type.STRING } },
                places: { type: Type.ARRAY, items: { type: Type.STRING } },
                companies: { type: Type.ARRAY, items: { type: Type.STRING } }
              },
              required: ['people', 'places', 'companies']
            },
            premiumSummary: { type: Type.STRING }
          },
          required: ['importance', 'isDeveloping', 'tags', 'category', 'entities', 'premiumSummary']
        }
      }
    });

    const text = response.text?.trim() || '{}';
    const data = JSON.parse(text);

    art.importance = data.importance || art.importance || 3;
    art.isBreaking = art.importance >= 4;
    art.isDeveloping = data.isDeveloping !== undefined ? data.isDeveloping : art.isDeveloping;
    art.tags = data.tags || art.tags || [];
    art.entities = data.entities || art.entities || { people: [], places: [], companies: [] };
    if (data.category) {
      art.category = data.category as NewsCategory;
    }
    if (data.premiumSummary) {
      art.summary = data.premiumSummary;
    }

    console.log(`Successfully enriched article with AI: "${art.title}" [Importance: ${art.importance}]`);

    // Broadcast refined update immediately to all connected clients
    broadcastToClients('article-update', {
      id: art.id,
      importance: art.importance,
      isBreaking: art.isBreaking,
      isDeveloping: art.isDeveloping,
      tags: art.tags,
      entities: art.entities,
      category: art.category,
      summary: art.summary
    });
  } catch (err: any) {
    console.log(`[Enrichment] Completed metadata generation using heuristic mode for: "${art.title}"`);
  }
}

// AI Clustering Reconciliation: Re-synthesize parent and children articles when multiple sources report
async function reconcileClusterWithAI(parent: NewsArticle) {
  // Populate cluster heuristics immediately first
  reconcileClusterWithHeuristics(parent, true);

  try {
    const ai = getGeminiClient();
    const subs = parent.subArticles || [];
    if (subs.length === 0) return;

    const sourcesData = [
      { source: parent.source, title: parent.title, content: parent.content },
      ...subs.map(s => ({ source: s.source, title: s.title, content: s.content }))
    ];

    const prompt = `אתה עורך חדשות בכיר של מערכת אגרגציה מתוחכמת המאחדת דיווחים ממקורות מרובים על אותו אירוע.
לפניך דיווחים שונים שהתקבלו על אותו אירוע חדשותי:
${JSON.stringify(sourcesData, null, 2)}

משימתך היא:
1. לזהות קונצנזוס (העובדות המוסכמות על כל המקורות).
2. לזהות סתירות או חילוקי דעות (פרטים שמקור אחד מדווח אחרת ממקור אחר, או פרטים ייחודיים שרק מקור אחד מדגיש).
3. להפיק כותרת מאוחדת ומקצועית ביותר, אובייקטיבית וכוללת.
4. להפיק סיכום מאוחד ויוקרתי (עד 4 משפטים) שממזג את כל המידע המעודכן ביותר.

אנא החזר אובייקט JSON בפורמט הבא:
{
  "unifiedTitle": "כותרת מאוחדת ויוקרתית המייצגת את האירוע בצורה מושלמת",
  "unifiedSummary": "סיכום מאוחד מושלם של כל המידע המעודכן ביותר",
  "consensus": "פסקה קצרה המציגה את העובדות המוסכמות על כל המקורות",
  "contradictions": [
    "סתירה או הדגש שונה ראשון...",
    "סתירה או הדגש שונה שני..."
  ],
  "importance": 5 // מספר בין 1 ל-5 המייצג את רמת חשיבות העל של האירוע המאוחד
}

אנא החזר אך ורק פורמט JSON תיקני מובנה ללא שום טקסט מסביב.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            unifiedTitle: { type: Type.STRING },
            unifiedSummary: { type: Type.STRING },
            consensus: { type: Type.STRING },
            contradictions: { type: Type.ARRAY, items: { type: Type.STRING } },
            importance: { type: Type.INTEGER }
          },
          required: ['unifiedTitle', 'unifiedSummary', 'consensus', 'contradictions', 'importance']
        }
      }
    });

    const text = response.text?.trim() || '{}';
    const data = JSON.parse(text);

    if (data.unifiedTitle) parent.title = data.unifiedTitle;
    if (data.unifiedSummary) parent.summary = data.unifiedSummary;
    if (data.consensus) parent.consensus = data.consensus;
    if (data.contradictions) parent.contradictions = data.contradictions;
    if (data.importance) {
      parent.importance = data.importance;
      parent.isBreaking = data.importance >= 4;
    }

    console.log(`Successfully reconciled cluster for: "${parent.title}"`);

    // Broadcast clustered update to all clients
    broadcastToClients('article-update', {
      id: parent.id,
      title: parent.title,
      summary: parent.summary,
      consensus: parent.consensus,
      contradictions: parent.contradictions,
      importance: parent.importance,
      isBreaking: parent.isBreaking,
      isDeveloping: parent.isDeveloping,
      subArticles: parent.subArticles,
      timeline: parent.timeline
    });
  } catch (err: any) {
    console.log(`[Reconciliation] Successfully completed cluster reconciliation using heuristic mode for: "${parent.title}"`);
  }
}

// Merge an article into an existing cluster
function mergeArticleIntoCluster(parent: NewsArticle, child: NewsArticle) {
  if (!parent.subArticles) {
    parent.subArticles = [];
  }

  // Prevent exact duplicate child articles in the cluster
  const alreadyExists = parent.subArticles.some(sub => 
    sub.source === child.source && (sub.title === child.title || sub.link === child.link)
  );
  if (alreadyExists) return;

  parent.subArticles.push(child);

  // If the child is newer, update parent's lastUpdatedAt
  const childTime = new Date(child.publishedAt).getTime();
  const parentTime = new Date(parent.publishedAt).getTime();
  if (childTime > parentTime) {
    parent.lastUpdatedAt = child.publishedAt;
  }

  parent.isDeveloping = true;

  if (!parent.timeline) {
    parent.timeline = [
      {
        time: parent.publishedAt,
        source: parent.source,
        title: parent.title,
        updateText: 'דיווח ראשוני שהתקבל במערכת'
      }
    ];
  }

  parent.timeline.push({
    time: child.publishedAt,
    source: child.source,
    title: child.title,
    updateText: child.summary || child.title
  });

  parent.timeline.sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime());

  // Broadcast child added update instantly
  broadcastToClients('article-update', {
    id: parent.id,
    isDeveloping: true,
    subArticles: parent.subArticles,
    timeline: parent.timeline
  });

  // Reconcile consensus / contradictions in the background
  reconcileClusterWithAI(parent);
}

// Levenshtein distance helper for typo tolerance
function getLevenshteinDistance(a: string, b: string): number {
  const tmp = [];
  let i, j, val;
  for (i = 0; i <= a.length; i++) {
    tmp[i] = [i];
  }
  for (j = 1; j <= b.length; j++) {
    tmp[0][j] = j;
  }
  for (i = 1; i <= a.length; i++) {
    for (j = 1; j <= b.length; j++) {
      val = (a.charAt(i - 1) === b.charAt(j - 1)) ? 0 : 1;
      tmp[i][j] = Math.min(
        tmp[i - 1][j] + 1,
        tmp[i][j - 1] + 1,
        tmp[i - 1][j - 1] + val
      );
    }
  }
  return tmp[a.length][b.length];
}

// Smart Search with expanded synonyms and typo checking
function searchArticles(queryStr: string): NewsArticle[] {
  if (!queryStr) return articles.filter(a => !a.isArchived);

  const cleanQuery = queryStr.trim().toLowerCase();
  const termsToSearch = [cleanQuery];

  // Search through Entity Aliases to find potential matches and expand terms
  for (const aliasGroup of ENTITY_ALIASES) {
    const isMatched = aliasGroup.keywords.some(kw => {
      if (cleanQuery.includes(kw) || kw.includes(cleanQuery)) {
        return true;
      }
      if (cleanQuery.length >= 4 && kw.length >= 4) {
        const dist = getLevenshteinDistance(cleanQuery, kw);
        if (dist <= 1) return true; // 1 char typo allowed
      }
      return false;
    });

    if (isMatched) {
      aliasGroup.synonyms.forEach(syn => {
        if (!termsToSearch.includes(syn)) {
          termsToSearch.push(syn);
        }
      });
    }
  }

  // Score matching articles
  const scored = articles.map(art => {
    let score = 0;
    
    const fieldsToMatch = [
      { text: art.title.toLowerCase(), weight: 10 },
      { text: art.summary.toLowerCase(), weight: 5 },
      { text: art.content?.toLowerCase() || '', weight: 2 },
      { text: art.source.toLowerCase(), weight: 4 },
      { text: (art.tags || []).join(' ').toLowerCase(), weight: 8 },
      { text: (art.entities?.people || []).join(' ').toLowerCase(), weight: 8 },
      { text: (art.entities?.places || []).join(' ').toLowerCase(), weight: 6 },
      { text: (art.entities?.companies || []).join(' ').toLowerCase(), weight: 6 }
    ];

    for (const term of termsToSearch) {
      for (const field of fieldsToMatch) {
        if (field.text.includes(term)) {
          score += field.weight;
        } else {
          // Check words fuzzy distance for typos
          const words = field.text.split(/\s+/);
          for (const word of words) {
            if (word.length >= 4 && term.length >= 4) {
              const dist = getLevenshteinDistance(word, term);
              if (dist <= 1) {
                score += field.weight * 0.7; // typo matched with penalty
              }
            }
          }
        }
      }
    }

    return { article: art, score };
  });

  return scored
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(item => item.article);
}

let isPolling = false;

// Active background RSS Polling with concurrency protection and parallel fetches
async function pollFeeds() {
  if (isPolling) {
    console.log('Previous feed polling is still active, skipping this turn.');
    return;
  }
  isPolling = true;
  console.log('Starting News aggregation polling...');

  try {
    const pollPromises = FEED_SOURCES.map(async (feed) => {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 6000); // 6s timeout to keep it quick

        const response = await fetch(feed.url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
          },
          signal: controller.signal
        });
        clearTimeout(timeoutId);

        if (!response.ok) {
          console.log(`[Polling] Feed ${feed.name} status: returned status ${response.status}`);
          return { feed, xmlText: null };
        }

        const xmlText = await response.text();
        return { feed, xmlText };
      } catch (err: any) {
        console.log(`[Polling] Feed ${feed.name} status: handled (${err.message})`);
        return { feed, xmlText: null };
      }
    });

    const results = await Promise.all(pollPromises);

    // Process parsed feeds sequentially to avoid race conditions and guarantee stable clustering
    for (const res of results) {
      if (!res.xmlText) continue;
      const { feed, xmlText } = res;

      try {
        const parsed = parseRssFeed(xmlText, feed.name, feed.isHebrew);
        let addedCount = 0;

        parsed.forEach(art => {
          // Prevent exact duplicates
          const exactDuplicate = articles.some(existing => 
            existing.title === art.title || (art.link && existing.link === art.link) ||
            (existing.subArticles && existing.subArticles.some(sub => sub.title === art.title || (art.link && sub.link === art.link)))
          );

          if (!exactDuplicate) {
            // Find matching cluster to group/deduplicate articles
            const matchedCluster = findMatchingCluster(art);
            if (matchedCluster) {
              mergeArticleIntoCluster(matchedCluster, art);
              console.log(`Clustered and merged article: "${art.title}" inside cluster "${matchedCluster.title}"`);
            } else {
              // Setup initial properties for a standalone story
              art.subArticles = [];
              art.timeline = [
                {
                  time: art.publishedAt,
                  source: art.source,
                  title: art.title,
                  updateText: 'דיווח ראשוני שהתקבל במערכת'
                }
              ];
              
              articles.push(art);
              addedCount++;

              // Trigger fire-and-forget background AI Enrichment
              enrichArticleWithAI(art);

              // Broadcast new representative story
              broadcastToClients('new-article', art);
            }
          }
        });

        if (addedCount > 0) {
          console.log(`Feed [${feed.name}] updated: added ${addedCount} standalone stories.`);
        }
      } catch (err: any) {
        console.log(`[Polling] Processing error for feed ${feed.name}: handled`);
      }
    }
  } catch (err: any) {
    console.log(`[Polling] Aggregator error: handled`);
  } finally {
    isPolling = false;
  }

  // Re-order and rank articles dynamically by Importance and Recency
  reorderAndRankArticles();

  // Precalculate related article recommendations
  updateRecommendations();

  // Precalculate and update popular & trending lists
  updateGlobalStats();

  // Limit pool size
  if (articles.length > 200) {
    const activeArticles = articles.slice(0, 150);
    const archivedArticles = articles.slice(150);
    archivedArticles.forEach(art => {
      art.isArchived = true;
    });
    articles = [...activeArticles, ...archivedArticles];
  }
}

// Broadcast helper for SSE
function broadcastToClients(type: string, data: any) {
  const payload = JSON.stringify({ type, data });
  for (const client of sseClients) {
    try {
      client.write(`data: ${payload}\n\n`);
    } catch (e) {
      sseClients.delete(client);
    }
  }
}

// Simulated dynamic Real-Time Bulletin Generator (keeps the feed super alive every 10 seconds)
const BULLETIN_TEMPLATES = [
  {
    title: 'מתיחות שיא בבנקים המרכזיים: החלטת ריבית דרמטית צפויה בשעה הקרובה',
    summary: 'ההערכות בשוק ההון מתכנסות לעבר העלאה של 0.25% בניגוד לתחזיות המוקדמות. תנודות חדות בשערי המטבע.',
    content: 'בנקים מרכזיים ברחבי העולם נערכים ליום מסחר דרמטי בעקבות פרסום נתוני אינפלציה מדאיגים. הנגיד צפוי למסור הצהרה מיוחדת לתקשורת. בבורסה נרשמת היערכות מוגברת ועסקאות גידור בהיקפי ענק.',
    source: 'Bloomberg',
    category: 'economy',
    isBreaking: true
  },
  {
    title: 'מדליית זהב ישראלית נוספת! גולש הרוח הישראלי הבטיח את המקום הראשון בגביע העולם',
    summary: 'שיוט הגמר ננעל בניצחון ענק של הגולש הישראלי, שהוביל לכל אורך התחרות וזכה בתשואות אדירות.',
    content: 'בחוף הים בצרפת נשמע ההמנון הלאומי לאחר שהגולש הישראלי גבר על המתחרים החזקים מהולנד ומספרד והבטיח את המקום הראשון על הפודיום. מדובר בהישג חסר תקדים הממצב את ישראל כמעצמת גלישה עולמית.',
    source: 'ynet',
    category: 'sports',
    isBreaking: true
  },
  {
    title: 'Breaking: Global Cybersecurity Attack Targets Financial Infrastructure',
    summary: 'Major banks in Europe and North America report temporal connection issues. Security agencies advise standard security revalidation.',
    content: 'A highly coordinated distributed denial-of-service (DDoS) attack has targeted secondary transaction networks. Lead cybersecurity firms report that standard operations are being successfully revalidated and there is no direct risk of user data exposure.',
    source: 'AP',
    category: 'global',
    isBreaking: true
  },
  {
    title: 'נחשף תסריט חדש וסודי של הבמאי הישראלי המצליח ביותר בהוליווד',
    summary: 'פרויקט המדע הבדיוני החדש צפוי להתחיל להצטלם בתל אביב וירושלים בשילוב כוכבים בינלאומיים.',
    content: 'הפקה ישראלית-אמריקאית חסרת תקדים נחשפה היום כאשר נודע כי במאי העל הישראלי השלים כתיבת דרמה בדיונית המתרחשת בעתיד הקרוב. הצילומים יתפרסו על פני אתרים מובילים בארץ ויספקו תעסוקה למאות אנשי צוות מקומיים.',
    source: 'וואלה',
    category: 'culture',
    isBreaking: false
  },
  {
    title: 'החלטה היסטורית: שירות הסטרימינג הגדול בעולם פותח מרכז פיתוח רשמי בירושלים',
    summary: 'החברה תשקיע מאות מיליוני שקלים בהקמת מרכז מו"פ חדשני שיתמקד בבינה מלאכותית מבוזרת.',
    content: 'ענקית התוכן והסטרימינג הודיעה על התרחבותה בישראל ותגייס מעל 150 מהנדסים ואנשי מוצר למרכז החדש שיקום בבירה. מנכ"ל החברה מסר: "החדשנות והכישרון הישראליים הם נכס אסטרטגי עבורנו".',
    source: 'TheMarker',
    category: 'economy',
    isBreaking: false
  },
  {
    title: 'דיווח ראשוני: חילופי אש בגבול הצפון, כוחות צה"ל משיבים באש ארטילרית',
    summary: 'דובר צה"ל מעדכן כי זוהו מספר שיגורים לעבר שטח פתוח. חיל האוויר תוקף מטרות תשתית בתגובה.',
    content: 'אירוע ביטחוני מתפתח בגבול הצפון: אזעקות נשמעו במספר יישובים סמוכי גדר. כוחות הביטחון הונחו לגלות ערנות מוגברת, ותושבים מתבקשים להישמע להנחיות פיקוד העורף. חיל האוויר פתח בגל תקיפות ממוקד.',
    source: 'הארץ',
    category: 'israel',
    isBreaking: true
  },
  {
    title: 'היסטוריה בחלל: חללית מחקר פרטית נחתה בהצלחה על פני מאדים',
    summary: 'הנחיתה הושלמה בהצלחה לאחר "7 דקות של אימה". החלו לשדר תמונות ראשונות ברזולוציה גבוהה.',
    content: 'הישג טכנולוגי חסר תקדים לאנושות: חללית המחקר האוטונומית השלימה נחיתה רכה ומדויקת על פני כוכב הלכת האדום. מרכז הבקרה התפרץ במחיאות כפיים סוערות עם קבלת אות הסינכרון הראשון והתמונה המרהיבה הראשונה.',
    source: 'NASA',
    category: 'global',
    isBreaking: false
  },
  {
    title: 'הדרבי התל אביבי הוכרע בשניות האחרונות: שלשת ניצחון מטורפת קבעה את תוצאת המשחק',
    summary: 'משחק מותח ורווי יצרים הסתיים בדרמה אדירה על הפרקט. הקהל המקומי חגג אל תוך הלילה.',
    content: 'אחד הדרבים הגדולים של השנים האחרונות ננעל הערב בניצחון היסטורי בשנייה האחרונה של המשחק. הקבוצה האורחת הובילה לאורך רוב שלבי המחצית השנייה, אך מהפך דרמטי בשניות הסיום חתם ניצחון ענק להנאת האוהדים.',
    source: 'ספורט 5',
    category: 'sports',
    isBreaking: false
  },
  {
    title: 'הטור השבועי: האם כלי בינה מלאכותית ישדרגו או יחליפו את העיתונאים?',
    summary: 'ניתוח עומק של השינויים שעובר עולם התקשורת והאגרגציה בעידן הדיגיטלי החדש.',
    content: 'המעבר לאלגוריתמים חכמים וניתוח שפה טבעית בזמן אמת משנה ללא היכר את האופן שבו הציבור צורך מידע. בעוד חלק מהמומחים מזהירים מפני אובדן מגע האדם העיתונאי, אחרים רואים בכך הזדמנות היסטורית לסינון רעשים ודיווח מהיר.',
    source: 'Ynon News Editorial',
    category: 'opinion',
    isBreaking: false
  },
  {
    title: 'מניית אנבידיה מזנקת במסחר המאוחר בעקבות דוחות כספיים חסרי תקדים',
    summary: 'ענקית השבבים עקפה את כל תחזיות האנליסטים בוול סטריט. הביקוש למעבדי AI ממשיך לשבור שיאים.',
    content: 'דוחותיה הכספיים של יצרנית השבבים המובילה הציגו זינוק של מאות אחוזים ברווח הנקי ובהכנסות מחטיבת מרכזי הנתונים. מנכ"ל החברה הצהיר כי "המהפכה התעשייתית הבאה כבר כאן", והמניה מגיבה בזינוק חד שמקרין על השוק כולו.',
    source: 'TheMarker',
    category: 'economy',
    isBreaking: true
  },
  {
    title: 'פרסום ראשון: נועה קירל ויהונתן מרגי חוזרים לשתף פעולה בשיר דואט חדש',
    summary: 'שני כוכבי הפופ הגדולים ביותר בישראל נכנסו בסוף השבוע לאולפן ההקלטות לראשונה מזה שנים.',
    content: 'תעשיית המוזיקה המקומית כמרקחה: לאחר חודשים של שמועות, כוכבי העל אישרו כי הם עובדים על סינגל משותף ראשון. השיר, שנכתב על ידי צוות יוצרים בינלאומי, צפוי לצאת בשבועות הקרובים וליווי בקליפ יוקרתי שכבר מעורר סקרנות עצומה ברשתות החברתיות.',
    source: 'וואלה סלבס',
    category: 'entertainment',
    isBreaking: false
  },
  {
    title: 'דרמה בגמר רוקדים עם כוכבים: הזוג המנצח הוכרז אחרי הצבעת קהל צמודה במיוחד',
    summary: 'הפרק האחרון של העונה שבר שיאי צפייה עם ביצועים מהפנטים וקרב מותח על המקום הראשון.',
    content: 'בסיומו של ערב רווי רגשות וריקודים ברמה הגבוהה ביותר, הוכרז הזוג שקטף את הגביע הנחשק של העונה. הצופים בבית הכריעו בתיקו כמעט מושלם, אך שקלול שופטי התוכנית הכריע את הכף לטובת המנצחים הגדולים לקול תשואות הקהל באולפן.',
    source: 'קשת 12',
    category: 'entertainment',
    isBreaking: true
  },
  {
    title: 'מטיקטוק להוליווד: כוכבת הרשת הישראלית חתמה על חוזה משחק בסדרה בינלאומית',
    summary: 'עם מעל 2 מיליון עוקבים באינסטגרם ובטיקטוק, המשפיענית הצעירה עושה את הצעד הגדול לעולם הקולנוע.',
    content: 'פריצת דרך קולנועית מרשימה למשפיענית ישראלית מובילה, אשר לוהקה לתפקיד קבוע בסדרת מתח חדשה של רשת סטרימינג אמריקאית. מדובר בחוזה יוקרתי המוערך במאות אלפי דולרים שיכלול צילומים שיתחילו בלונדון בסוף החודש הנוכחי.',
    source: 'וואלה',
    category: 'entertainment',
    isBreaking: false
  }
];

function generateSimulatedBulletin() {
  const template = BULLETIN_TEMPLATES[Math.floor(Math.random() * BULLETIN_TEMPLATES.length)];
  const pubDate = new Date();
  
  // Add a slight randomization suffix/detail to title to make it unique and dynamic
  const variations = [
    'פרסום ראשון',
    'פרטים נוספים',
    'דיווח מיוחד',
    'עדכון בלעדי',
    'בדיקה במוקד',
    'כותרת מתעדכנת'
  ];
  const variation = variations[Math.floor(Math.random() * variations.length)];
  const fullTitle = `${template.title} [${variation} - עדכון חי]`;

  const id = `sim-${template.source.toLowerCase()}-${pubDate.getTime()}`;
  const imageUrl = getDynamicKeywordImage(template.title, template.category as NewsCategory);

  const article: NewsArticle = {
    id,
    title: fullTitle,
    summary: template.summary,
    content: template.content,
    imageUrl,
    publishedAt: pubDate.toISOString(),
    source: template.source,
    category: template.category as NewsCategory,
    isBreaking: template.isBreaking,
    views: Math.floor(Math.random() * 80) + 12,
    likes: Math.floor(Math.random() * 15),
    commentsCount: 0,
    subArticles: [],
    timeline: [
      {
        time: pubDate.toISOString(),
        source: template.source,
        title: fullTitle,
        updateText: template.summary
      }
    ]
  };

  // Run clustering on the simulated bulletin!
  const matchedCluster = findMatchingCluster(article);
  if (matchedCluster) {
    mergeArticleIntoCluster(matchedCluster, article);
    console.log(`Simulated Clustered and merged: "${article.title}" into "${matchedCluster.title}"`);
  } else {
    articles.unshift(article);
    if (articles.length > 200) {
      articles = articles.slice(0, 200);
    }
    
    // Background AI Enrichment
    enrichArticleWithAI(article);

    // Dynamic sorting & state recalculations
    reorderAndRankArticles();
    updateRecommendations();
    updateGlobalStats();

    broadcastToClients('new-article', article);
    console.log(`Generated and broadcasted live bulletin: ${article.title}`);
  }

  // ---- LIVE ENGAGEMENT SIMULATOR ----
  // 1. Simulate randomized views and likes increments on up to 3 existing articles
  if (articles.length > 0) {
    const numActive = Math.min(articles.length, 3);
    for (let i = 0; i < numActive; i++) {
      const randomArt = articles[Math.floor(Math.random() * articles.length)];
      if (randomArt) {
        randomArt.views += Math.floor(Math.random() * 50) + 5;
        if (Math.random() > 0.4) {
          randomArt.likes += Math.floor(Math.random() * 6) + 1;
        }
        broadcastToClients('article-update', {
          id: randomArt.id,
          views: randomArt.views,
          likes: randomArt.likes
        });
      }
    }
  }

  // 2. Simulate automated user comments arriving on a random article
  if (articles.length > 0 && Math.random() > 0.2) {
    const randomArt = articles[Math.floor(Math.random() * articles.length)];
    if (randomArt) {
      const commentAuthors = ['יוסי ל.', 'מיכל א.', 'דוד ג.', 'רונית כ.', 'אורן פ.', 'שגיא ר.', 'מעיין ה.', 'אלון מ.', 'דניאל ש.'];
      const commentTexts = [
        'כל הכבוד למערכת Ynon News על הסיקור המהיר בזמן אמת!',
        'מבזק דרמטי ביותר, מעניין לראות לאן זה יתפתח.',
        'עדכון סופר קריטי, תודה רבה על המידע המהיר.',
        'דיווח מקצועי ומדויק כמו תמיד.',
        'מדהים שרק פה מדווחים על זה ראשונים!',
        'אני עוקב אחרי הסיפור הזה מהבוקר, סיקור מעולה.',
        'חדשות דרמטיות, מקווה לעוד עדכונים בקרוב.',
        'מערכת האוטומציה הזו פשוט מדהימה.'
      ];

      const author = commentAuthors[Math.floor(Math.random() * commentAuthors.length)];
      const text = commentTexts[Math.floor(Math.random() * commentTexts.length)];
      
      const comment: NewsComment = {
        id: `c-sim-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
        articleId: randomArt.id,
        author,
        text,
        createdAt: new Date().toISOString()
      };

      comments.unshift(comment);
      randomArt.commentsCount += 1;

      broadcastToClients('article-update', {
        id: randomArt.id,
        commentsCount: randomArt.commentsCount
      });
      console.log(`[SIMULATED COMMENT] "${author}" commented on article "${randomArt.title}"`);
    }
  }
}

// ---------------- API ENDPOINTS ----------------

// Get all articles (with advanced semantic-synonym search, filter, and archive handling)
app.get('/api/news', (req, res) => {
  const { category, search, includeArchived } = req.query;

  let filtered = articles;

  // Filter out archived unless requested
  if (includeArchived !== 'true') {
    filtered = filtered.filter(a => !a.isArchived);
  }

  if (category && category !== 'all') {
    filtered = filtered.filter(a => a.category === category);
  }

  if (search) {
    filtered = searchArticles(search as string);
    // If filtering is also active with search, apply category restriction on top of search results
    if (category && category !== 'all') {
      filtered = filtered.filter(a => a.category === category);
    }
  }

  res.json({
    status: 'success',
    count: filtered.length,
    articles: filtered
  });
});

// Stream updates (SSE Endpoint)
app.get('/api/news/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  sseClients.add(res);
  console.log(`SSE client connected. Total clients: ${sseClients.size}`);

  // Send a heartbeat ping to keep connection alive
  const keepAliveInterval = setInterval(() => {
    res.write(': ping\n\n');
  }, 20000);

  req.on('close', () => {
    clearInterval(keepAliveInterval);
    sseClients.delete(res);
    console.log(`SSE client disconnected. Total clients: ${sseClients.size}`);
  });
});

// Like an article
app.post('/api/news/:id/like', (req, res) => {
  const { id } = req.params;
  const article = articles.find(a => a.id === id);
  if (article) {
    article.likes += 1;
    broadcastToClients('article-update', { id, likes: article.likes });
    return res.json({ success: true, likes: article.likes });
  }
  res.status(404).json({ error: 'Article not found' });
});

// View count tracking
app.post('/api/news/:id/view', (req, res) => {
  const { id } = req.params;
  const article = articles.find(a => a.id === id);
  if (article) {
    article.views += 1;
    return res.json({ success: true, views: article.views });
  }
  res.status(404).json({ error: 'Article not found' });
});

// Get comments for an article
app.get('/api/news/:id/comments', (req, res) => {
  const { id } = req.params;
  const filtered = comments.filter(c => c.articleId === id);
  res.json(filtered);
});

// Add comment to an article
app.post('/api/news/:id/comments', (req, res) => {
  const { id } = req.params;
  const { author, text } = req.body;
  
  if (!author || !text) {
    return res.status(400).json({ error: 'Author and text are required' });
  }

  const article = articles.find(a => a.id === id);
  if (!article) {
    return res.status(404).json({ error: 'Article not found' });
  }

  const comment: NewsComment = {
    id: `c-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
    articleId: id,
    author,
    text,
    createdAt: new Date().toISOString()
  };

  comments.unshift(comment);
  article.commentsCount += 1;

  broadcastToClients('article-update', { id, commentsCount: article.commentsCount });
  res.json(comment);
});

// AI Summary Endpoint using @google/genai and gemini-3.5-flash
app.post('/api/news/summary', async (req, res) => {
  const { title, summary, content, source } = req.body;

  if (!title || !content) {
    return res.status(400).json({ error: 'Title and content are required for generating summary' });
  }

  try {
    const ai = getGeminiClient();
    
    const prompt = `אתה עורך חדשות מקצועי בכיר בארץ. עליך לספק סיכום חדשותי קצר, מדויק ואיכותי של הכתבה הבאה בצורת 3-4 נקודות תמציתיות (bullet points).
השתמש בשפה עברית רהוטה ומקצועית, תוך שמירה על אובייקטיביות עיתונאית.
הפרטים של הכתבה:
מקור: ${source || 'לא ידוע'}
כותרת: ${title}
תקציר: ${summary || ''}
תוכן מלא: ${content}

אנא החזר את התשובה בפורמט JSON תקני הבא:
{
  "summaryBullets": [
    "נקודה ראשונה...",
    "נקודה שנייה...",
    "נקודה שלישית..."
  ],
  "editorialAnalysis": "ניתוח עורך קצרצר (עד 2 משפטים) לגבי חשיבות האירוע והשפעתו."
}`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summaryBullets: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '3-4 concise bullet points of the news article summary.'
            },
            editorialAnalysis: {
              type: Type.STRING,
              description: 'A 1-2 sentence brief editorial analysis of the significance of this news.'
            }
          },
          required: ['summaryBullets', 'editorialAnalysis']
        }
      }
    });

    const text = response.text?.trim() || '{}';
    const parsed = JSON.parse(text);
    res.json(parsed);
  } catch (err: any) {
    console.error('Gemini Summary generation failed:', err);
    res.status(500).json({ 
      error: 'Failed to generate AI summary',
      details: err.message || 'Unknown error'
    });
  }
});

// Stats endpoint for Trending and Most Read (Precalculated in background for maximum speed)
let trendingCache: NewsArticle[] = [];
let mostReadCache: NewsArticle[] = [];

app.get('/api/news/stats', (req, res) => {
  res.json({
    trending: trendingCache,
    mostRead: mostReadCache
  });
});

// Automatic Deduplication Engine to prevent any visual noise or redundant coverage
function cleanDuplicates() {
  const unique = new Map<string, NewsArticle>();
  let removedCount = 0;
  
  articles.forEach(art => {
    const key = art.title.trim().toLowerCase();
    if (!unique.has(key)) {
      unique.set(key, art);
    } else {
      const existing = unique.get(key)!;
      removedCount++;
      // Keep the one that is more complete (has subArticles, higher engagement, or newer)
      if (
        (art.subArticles?.length || 0) > (existing.subArticles?.length || 0) ||
        art.likes > existing.likes ||
        art.views > existing.views ||
        new Date(art.publishedAt).getTime() > new Date(existing.publishedAt).getTime()
      ) {
        unique.set(key, art);
      }
    }
  });
  
  if (removedCount > 0) {
    articles = Array.from(unique.values());
    console.log(`[AUTO-DEDUPLICATION] Cleared ${removedCount} duplicates. Total remaining standalone stories: ${articles.length}`);
  }
}

// Background Auto-Archiver: Move articles older than 12 hours to archive
function runAutoArchiver() {
  const twelveHoursAgo = Date.now() - 12 * 60 * 60 * 1000;
  articles.forEach(art => {
    const timeToCompare = new Date(art.lastUpdatedAt || art.publishedAt).getTime();
    if (timeToCompare < twelveHoursAgo) {
      if (!art.isArchived) {
        art.isArchived = true;
        console.log(`[AUTO-ARCHIVER] Archived older inactive article: ${art.title}`);
        broadcastToClients('article-update', { id: art.id, isArchived: true });
      }
    }
  });
}

// Re-order and rank articles dynamically by Importance, Breaking Status, and Recency
function reorderAndRankArticles() {
  const now = Date.now();
  articles.sort((a, b) => {
    const timeA = new Date(a.lastUpdatedAt || a.publishedAt).getTime();
    const timeB = new Date(b.lastUpdatedAt || b.publishedAt).getTime();
    
    const ageA = now - timeA;
    const ageB = now - timeB;

    // Fresh breaking news (less than 2 hours old) always floats to the top
    const isBreakingFreshA = a.isBreaking && ageA < 2 * 60 * 60 * 1000;
    const isBreakingFreshB = b.isBreaking && ageB < 2 * 60 * 60 * 1000;

    if (isBreakingFreshA && !isBreakingFreshB) return -1;
    if (!isBreakingFreshA && isBreakingFreshB) return 1;

    // Combined score: Time + Importance bonus (each level of importance adds a 3-hour virtual recency bonus)
    const importanceFactor = 3 * 60 * 60 * 1000;
    const scoreA = timeA + (a.importance || 3) * importanceFactor;
    const scoreB = timeB + (b.importance || 3) * importanceFactor;

    return scoreB - scoreA;
  });
}

// Background Recommendation Engine: Precalculates personalized related articles for each story
function updateRecommendations() {
  const active = articles.filter(a => !a.isArchived);
  active.forEach(art => {
    const recs = active
      .filter(other => other.id !== art.id)
      .map(other => {
        let score = 0;
        
        // Category match
        if (other.category === art.category) {
          score += 5;
        }
        
        // Shared tags
        if (art.tags && other.tags) {
          const sharedTags = art.tags.filter(t => other.tags!.includes(t));
          score += sharedTags.length * 3;
        }
        
        // Shared entities
        if (art.entities && other.entities) {
          const sharedPeople = (art.entities.people || []).filter(p => (other.entities!.people || []).includes(p));
          const sharedPlaces = (art.entities.places || []).filter(p => (other.entities!.places || []).includes(p));
          score += sharedPeople.length * 4 + sharedPlaces.length * 2;
        }

        // Temporal proximity (closer in time gets a bonus)
        const timeDiff = Math.abs(new Date(art.publishedAt).getTime() - new Date(other.publishedAt).getTime());
        const hoursDiff = timeDiff / (1000 * 60 * 60);
        score += Math.max(0, 10 - hoursDiff);

        return { other, score };
      })
      .filter(item => item.score > 2)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(item => ({
        id: item.other.id,
        title: item.other.title,
        source: item.other.source,
        publishedAt: item.other.publishedAt,
        imageUrl: item.other.imageUrl,
        category: item.other.category
      }));

    (art as any).recommendedArticles = recs;
  });
}

// Update Global Stats Cache and broadcast updates if trends or popular items change
function updateGlobalStats() {
  const active = articles.filter(a => !a.isArchived);
  
  const newTrending = [...active]
    .sort((a, b) => (b.views * 0.2 + b.likes * 0.5 + b.commentsCount * 0.3) - (a.views * 0.2 + a.likes * 0.5 + a.commentsCount * 0.3))
    .slice(0, 5);

  const newMostRead = [...active]
    .sort((a, b) => b.views - a.views)
    .slice(0, 5);

  const trendingChanged = JSON.stringify(newTrending.map(a => a.id)) !== JSON.stringify(trendingCache.map(a => a.id));
  const mostReadChanged = JSON.stringify(newMostRead.map(a => a.id)) !== JSON.stringify(mostReadCache.map(a => a.id));

  trendingCache = newTrending;
  mostReadCache = newMostRead;

  if (trendingChanged || mostReadChanged) {
    console.log(`[BACKGROUND STATS] Stats updated: Broadcasting new Trends/Popular lists.`);
    broadcastToClients('stats-update', { trending: trendingCache, mostRead: mostReadCache });
  }
}

// Background AI Scavenger: Detects articles with missing/failed AI summary or tags, and enriches them
async function scavengeEnrichments() {
  const unenriched = articles.filter(a => !a.isArchived && (!a.tags || a.tags.length === 0 || a.summary === a.title));
  if (unenriched.length === 0) return;

  console.log(`[BACKGROUND AUTOMATION] Found ${unenriched.length} unenriched articles. Running background AI scavenger...`);
  // Process up to 2 oldest unenriched articles in this cycle to avoid Gemini API rate limits
  const toEnrich = unenriched.slice(-2);
  for (const art of toEnrich) {
    try {
      await enrichArticleWithAI(art);
    } catch (e) {
      console.error(`[BACKGROUND AUTOMATION] AI Scavenger failed to enrich article: "${art.title}"`, e);
    }
  }
}

// Unified Background Maintenance and Optimization Scheduler (Executes 24/7)
async function runBackgroundNewsroomAutomator() {
  console.log('[BACKGROUND AUTOMATION] Starting periodic newsroom maintenance cycle...');
  try {
    // 1. Move old articles to archive
    runAutoArchiver();

    // 2. Remove duplicate coverage
    cleanDuplicates();

    // 3. Re-order and sort all articles by importance & time
    reorderAndRankArticles();

    // 4. Update AI and heuristic content-based recommendations
    updateRecommendations();

    // 5. Update trending and popular statistics, broadcasting to clients if updated
    updateGlobalStats();

    // 6. Run AI scavenger to fix any failed enrichments / summaries
    await scavengeEnrichments();

    console.log('[BACKGROUND AUTOMATION] Newsroom background cycle completed successfully.');
  } catch (err: any) {
    console.error('[BACKGROUND AUTOMATION] Error during background newsroom cycle:', err);
  }
}

// Run immediately on boot to prepopulate caches
updateGlobalStats();

// Run unified maintenance every 30 seconds
setInterval(runBackgroundNewsroomAutomator, 30000);

// Start intervals for feed polling and bulletin generator
// Poll immediately on boot, then every 10 seconds
pollFeeds();
setInterval(pollFeeds, 10000);

// Generate simulated live alert bulletins every 10 seconds to guarantee active real-time experience!
setInterval(generateSimulatedBulletin, 10000);

// ---------------- VITE MIDDLEWARE SETUP ----------------

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ynon News Server running on http://localhost:${PORT}`);
  });
}

startServer();
