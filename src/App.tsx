import React, { useState, useEffect, useRef } from 'react';
import { getRelativeTimeHebrew, getSourceColor } from './utils';
import { NewsArticle, NewsCategory } from './types';
import { 
  Globe, 
  Search, 
  Newspaper, 
  Flame, 
  TrendingUp, 
  Radio, 
  Calendar, 
  BookOpen, 
  ChevronLeft, 
  ShieldAlert, 
  Bell, 
  BellOff,
  SlidersHorizontal,
  Home,
  Shield,
  Clock
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import BreakingTicker from './components/BreakingTicker';
import ArticleCard from './components/ArticleCard';
import AISummaryDrawer from './components/AISummaryDrawer';
import StatsPanel from './components/StatsPanel';
import LiveStatus from './components/LiveStatus';
import LazyImage from './components/LazyImage';

export default function App() {
  // Primary States
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [trending, setTrending] = useState<NewsArticle[]>([]);
  const [mostRead, setMostRead] = useState<NewsArticle[]>([]);
  
  const [selectedCategory, setSelectedCategory] = useState<NewsCategory | 'all' | 'archive'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedArticle, setSelectedArticle] = useState<NewsArticle | null>(null);
  
  // Real-time synchronization states
  const [isSyncing, setIsSyncing] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);
  
  // Dynamic tick state to force recalculating timestamps (replaces freezing)
  const [tick, setTick] = useState(0);
  
  // Audio Notifications for simulated live breaking bulletins
  const [soundEnabled, setSoundEnabled] = useState(false);
  const audioContextRef = useRef<AudioContext | null>(null);

  // Offline status tracking state
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  // Load cached data from localStorage on initialization
  useEffect(() => {
    try {
      const cachedArticles = localStorage.getItem('ynon-news-articles-cache');
      const cachedTrending = localStorage.getItem('ynon-news-trending-cache');
      const cachedMostRead = localStorage.getItem('ynon-news-mostread-cache');
      const cachedTime = localStorage.getItem('ynon-news-lastsync-cache');

      if (cachedArticles) {
        setArticles(JSON.parse(cachedArticles));
      }
      if (cachedTrending) {
        setTrending(JSON.parse(cachedTrending));
      }
      if (cachedMostRead) {
        setMostRead(JSON.parse(cachedMostRead));
      }
      if (cachedTime) {
        setLastSyncTime(new Date(cachedTime));
      }
    } catch (err) {
      console.warn('Failed to load cached news state:', err);
    }
  }, []);

  // Listen to network status changes
  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      handleFullRefresh();
    };
    const handleOffline = () => {
      setIsOffline(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [selectedCategory, searchQuery]);

  // Play subtle synth ping when a live breaking news arrives
  const playPing = () => {
    if (!soundEnabled) return;
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      const ctx = audioContextRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
      
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime); // High A pitch
      osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.3); // Drop to mid A
      
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start();
      osc.stop(ctx.currentTime + 0.5);
    } catch (e) {
      console.warn('Could not play notification audio:', e);
    }
  };

  // Fetch all articles
  const fetchArticles = async (silent = false) => {
    if (!silent) setIsSyncing(true);
    try {
      const isArchive = selectedCategory === 'archive';
      const categoryParam = (!isArchive && selectedCategory !== 'all') ? `category=${selectedCategory}` : '';
      const searchParam = searchQuery ? `search=${encodeURIComponent(searchQuery)}` : '';
      const archiveParam = isArchive ? 'includeArchived=true' : '';
      const query = [categoryParam, searchParam, archiveParam].filter(Boolean).join('&');
      
      const res = await fetch(`/api/news?${query}`);
      if (res.ok) {
        const data = await res.json();
        let fetched = data.articles;
        if (isArchive) {
          fetched = fetched.filter((a: any) => a.isArchived);
        }
        setArticles(fetched);
        setLastSyncTime(new Date());

        // Cache general list to localStorage for offline access
        if (!searchQuery && selectedCategory === 'all') {
          try {
            localStorage.setItem('ynon-news-articles-cache', JSON.stringify(fetched));
            localStorage.setItem('ynon-news-lastsync-cache', new Date().toISOString());
          } catch (cacheErr) {
            console.warn('Failed to write articles cache:', cacheErr);
          }
        }
      } else {
        throw new Error(`Server returned status ${res.status}`);
      }
    } catch (e) {
      console.error('Error fetching articles:', e);
      // Fallback to cache
      try {
        const cachedArticles = localStorage.getItem('ynon-news-articles-cache');
        if (cachedArticles && !searchQuery && selectedCategory === 'all') {
          setArticles(JSON.parse(cachedArticles));
          const cachedTime = localStorage.getItem('ynon-news-lastsync-cache');
          if (cachedTime) {
            setLastSyncTime(new Date(cachedTime));
          }
        }
      } catch (cacheErr) {
        console.warn('Failed to load articles from local cache upon error:', cacheErr);
      }
    } finally {
      if (!silent) setIsSyncing(false);
    }
  };

  // Fetch Trending and Most Read stats
  const fetchStats = async () => {
    try {
      const res = await fetch('/api/news/stats');
      if (res.ok) {
        const data = await res.json();
        setTrending(data.trending);
        setMostRead(data.mostRead);

        try {
          localStorage.setItem('ynon-news-trending-cache', JSON.stringify(data.trending));
          localStorage.setItem('ynon-news-mostread-cache', JSON.stringify(data.mostRead));
        } catch (cacheErr) {
          console.warn('Failed to write stats cache:', cacheErr);
        }
      } else {
        throw new Error(`Server returned status ${res.status}`);
      }
    } catch (e) {
      console.error('Error fetching stats:', e);
      // Fallback to cache
      try {
        const cachedTrending = localStorage.getItem('ynon-news-trending-cache');
        const cachedMostRead = localStorage.getItem('ynon-news-mostread-cache');
        if (cachedTrending) {
          setTrending(JSON.parse(cachedTrending));
        }
        if (cachedMostRead) {
          setMostRead(JSON.parse(cachedMostRead));
        }
      } catch (cacheErr) {
        console.warn('Failed to load stats from local cache upon error:', cacheErr);
      }
    }
  };

  // Complete revalidation (Server Refresh)
  const handleFullRefresh = async () => {
    setIsSyncing(true);
    await Promise.all([fetchArticles(), fetchStats()]);
    setTick(t => t + 1); // recalculate times
    setIsSyncing(false);
  };

  // Hook 1: Poll feeds & statistics periodically on the client (Revalidation & Fallback)
  useEffect(() => {
    fetchArticles();
    fetchStats();

    // Pull statistics every 10 seconds
    const statsInterval = setInterval(fetchStats, 10000);
    // Silent articles poll every 10 seconds to catch updates
    const pollInterval = setInterval(() => fetchArticles(true), 10000);

    return () => {
      clearInterval(statsInterval);
      clearInterval(pollInterval);
    };
  }, [selectedCategory, searchQuery]);

  // Hook 2: Dynamic time age tick (runs every 10 seconds to recalculate timestamps)
  useEffect(() => {
    const timeInterval = setInterval(() => {
      setTick(t => t + 1);
    }, 10000);

    return () => clearInterval(timeInterval);
  }, []);

  // Hook 3: Page Visibility & Window Focus Auto-Refresh
  useEffect(() => {
    const handleRevalidation = () => {
      if (document.visibilityState === 'visible') {
        console.log('Visibility revalidated: Page active, forcing full news refresh.');
        handleFullRefresh();
      }
    };

    const handleWindowFocus = () => {
      console.log('Focus revalidated: Tab focused, forcing full news refresh.');
      handleFullRefresh();
    };

    document.addEventListener('visibilitychange', handleRevalidation);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      document.removeEventListener('visibilitychange', handleRevalidation);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [selectedCategory, searchQuery]);

  // Hook 4: Establish Server-Sent Events (SSE) Stream Connection for immediate newsroom pushes
  useEffect(() => {
    if (isOffline) {
      setSseConnected(false);
      return;
    }

    let sse: EventSource | null = null;
    let retryTimeoutId: any = null;

    const connectSSE = () => {
      if (!navigator.onLine) {
        setSseConnected(false);
        return;
      }

      sse = new EventSource('/api/news/stream');

      sse.onopen = () => {
        console.log('Connected to Newsroom SSE Stream.');
        setSseConnected(true);
      };

      sse.onerror = () => {
        setSseConnected(false);
        sse?.close();
        if (navigator.onLine) {
          console.warn('SSE connection failed. Retrying in 5 seconds...');
          retryTimeoutId = setTimeout(connectSSE, 5000);
        }
      };

      sse.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          
          if (payload.type === 'new-article') {
            const newArt: NewsArticle = payload.data;
            
            // Prepend new article if it doesn't already exist
            setArticles(prev => {
              const exists = prev.some(a => a.id === newArt.id || a.title === newArt.title);
              if (exists) return prev;
              
              // Increment ticks and play sound
              playPing();
              setTick(t => t + 1);
              return [newArt, ...prev];
            });

            // Refresh stats to include new counts
            fetchStats();
          } else if (payload.type === 'article-update') {
            const updateData = payload.data;
            setArticles(prev => prev.map(art => {
              if (art.id === updateData.id) {
                return {
                  ...art,
                  ...updateData
                };
              }
              return art;
            }));

            // Real-time update inside the active article detail drawer
            setSelectedArticle(current => {
              if (current && current.id === updateData.id) {
                return {
                  ...current,
                  ...updateData
                };
              }
              return current;
            });

            fetchStats();
          } else if (payload.type === 'stats-update') {
            const { trending, mostRead } = payload.data;
            setTrending(trending);
            setMostRead(mostRead);
          }
        } catch (e) {
          // Heartbeats / pings ignore
        }
      };
    };

    connectSSE();

    return () => {
      sse?.close();
      if (retryTimeoutId) clearTimeout(retryTimeoutId);
    };
  }, [soundEnabled, isOffline]);

  // Handle Like Action
  const handleLikeArticle = async (e: React.MouseEvent | null, id: string) => {
    if (e) e.stopPropagation();
    try {
      const res = await fetch(`/api/news/${id}/like`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        // Update local state instantly, but SSE will also sync
        setArticles(prev => prev.map(art => {
          if (art.id === id) {
            return { ...art, likes: data.likes };
          }
          return art;
        }));
        
        // Also update selected article modal if open
        if (selectedArticle && selectedArticle.id === id) {
          setSelectedArticle(prev => prev ? { ...prev, likes: data.likes } : null);
        }
        
        fetchStats();
      }
    } catch (err) {
      console.error('Error liking article:', err);
    }
  };

  // Categories Hebrew translation
  const CATEGORIES = [
    { value: 'all', label: 'כל החדשות' },
    { value: 'israel', label: 'ביטחון ומדיניות' },
    { value: 'global', label: 'חדשות בעולם' },
    { value: 'economy', label: 'כלכלה וטכנולוגיה' },
    { value: 'sports', label: 'ספורט' },
    { value: 'culture', label: 'תרבות וחברה' },
    { value: 'entertainment', label: 'בידור ופנאי' },
    { value: 'opinion', label: 'דעות ופרשנות' },
    { value: 'archive', label: 'ארכיון כתבות' }
  ];

  // Determine Main Headline (highest priority, highest views, newest)
  const headlineCandidates = articles.filter(a => !a.isArchived && a.imageUrl);
  const mainHeadline = headlineCandidates.length > 0 ? headlineCandidates[0] : null;
  const remainingArticles = mainHeadline 
    ? articles.filter(a => a.id !== mainHeadline.id) 
    : articles;

  return (
    <div className="min-h-screen bg-brand-dark text-zinc-100 flex flex-col font-sans antialiased selection:bg-red-600 selection:text-white" dir="rtl">
      {/* Top Professional Ticker Rail */}
      <BreakingTicker 
        articles={articles} 
        onSelectArticle={(art) => setSelectedArticle(art)} 
      />

      {/* Main App Bar / Header */}
      <header className="bg-brand-dark/95 backdrop-blur-md border-b border-brand-border sticky top-0 z-40 px-4 md:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center gap-4">
          {/* Logo / Branding */}
          <div className="flex items-center gap-2 select-none">
            <div className="w-8 h-8 rounded-lg bg-red-600 flex items-center justify-center font-display font-black text-white text-base tracking-tighter glow-red">
              YN
            </div>
            <div className="text-right">
              <h1 className="font-display font-extrabold text-sm md:text-base tracking-tight leading-none text-white">
                YNON NEWS
              </h1>
              <span className="text-[10px] text-red-500 font-bold uppercase tracking-widest font-mono">
                מערכת חדשות אוטומטית בזמן אמת
              </span>
            </div>
          </div>
        </div>

        {/* Categories Tab selector (Desktop scrollable) */}
        <nav className="hidden lg:flex items-center gap-1 overflow-x-auto max-w-2xl px-2 scrollbar-none">
          {CATEGORIES.map(cat => (
            <button
              key={cat.value}
              onClick={() => setSelectedCategory(cat.value as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                selectedCategory === cat.value
                  ? 'bg-red-600 text-white shadow-lg shadow-red-600/10'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-800/40'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </nav>

        {/* Live status indicators & audio notification triggers */}
        <div className="flex items-center gap-3">
          {/* Sound alert trigger */}
          <button
            onClick={() => setSoundEnabled(prev => !prev)}
            className={`p-2 rounded-lg border transition-all cursor-pointer ${
              soundEnabled 
                ? 'bg-red-600/10 border-red-500/30 text-red-500' 
                : 'bg-zinc-800/30 border-brand-border text-zinc-500 hover:text-zinc-300'
            }`}
            title={soundEnabled ? 'צליל מבזקים פעיל' : 'הפעל צליל במבזק חדש'}
          >
            {soundEnabled ? <Bell className="w-4 h-4 animate-bounce" /> : <BellOff className="w-4 h-4" />}
          </button>

          {/* Quick sync badge */}
          <div className="hidden sm:block">
            <div className="flex items-center gap-1.5 bg-zinc-800/40 px-2.5 py-1 rounded-lg border border-brand-border/40 text-[10px] font-mono text-zinc-400">
              <span className={`w-1.5 h-1.5 rounded-full ${isOffline ? 'bg-amber-500 animate-pulse' : sseConnected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
              <span>{isOffline ? 'מצב לא מקוון' : sseConnected ? 'סינכרון חי פעיל' : 'מתחבר'}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Offline Alert Banner */}
      <AnimatePresence>
        {isOffline && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="bg-amber-500/15 border-b border-amber-500/20 text-amber-500 text-xs px-4 py-2.5 text-center flex items-center justify-center gap-2 font-bold"
          >
            <ShieldAlert className="w-4 h-4 text-amber-500 animate-pulse shrink-0" />
            <span>החיבור לרשת אבד. האפליקציה פועלת כעת במצב לא מקוון ומציגה נתונים השמורים בזיכרון המקומי.</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Sub Header (Mobile categories list & Search bar) */}
      <section className="bg-brand-dark/30 border-b border-brand-border/50 py-3 px-4 md:px-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row-reverse gap-4 items-center justify-between">
          
          {/* Search bar inputs */}
          <div className="relative w-full md:max-w-xs">
            <Search className="absolute right-3 top-2.5 w-4 h-4 text-zinc-500" />
            <input
              type="text"
              placeholder="חיפוש כתבה, מקור או אירוע..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-brand-card/60 border border-brand-border rounded-xl pr-9 pl-3 py-2 text-xs text-zinc-200 placeholder:text-zinc-500 outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 transition-colors"
            />
          </div>

          {/* Mobile Tab Scroll list */}
          <div className="lg:hidden w-full overflow-x-auto pb-1 flex gap-1.5 select-none scrollbar-none">
            {CATEGORIES.map(cat => (
              <button
                key={cat.value}
                onClick={() => setSelectedCategory(cat.value as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                  selectedCategory === cat.value
                    ? 'bg-red-600 text-white'
                    : 'text-zinc-400 hover:text-white bg-brand-card/30 border border-brand-border/40'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

        </div>
      </section>

      {/* Main Grid Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Right side news feed column (8 cols) */}
        <div className="lg:col-span-8 space-y-8">
          
          {/* Search/Filter Title */}
          {(searchQuery || selectedCategory !== 'all') && (
            <div className="flex items-center justify-between text-right">
              <button
                onClick={() => {
                  setSelectedCategory('all');
                  setSearchQuery('');
                }}
                className="text-xs text-red-500 hover:underline font-bold"
              >
                נקה סינון
              </button>
              <h2 className="text-zinc-300 font-bold text-sm">
                תוצאות סינון עבור: <span className="text-white">"{CATEGORIES.find(c => c.value === selectedCategory)?.label}"</span> {searchQuery && <span>+ "{searchQuery}"</span>} ({articles.length} כתבות)
              </h2>
            </div>
          )}

          {articles.length === 0 ? (
            <div className="py-20 flex flex-col items-center justify-center text-center space-y-3">
              <Newspaper className="w-12 h-12 text-zinc-600 stroke-1" />
              <div className="space-y-1">
                <h3 className="text-zinc-300 font-bold">לא נמצאו כתבות</h3>
                <p className="text-zinc-500 text-xs">מערכת האגרגציה מחפשת כעת מקורות חדשים. אנא המתן או רענן.</p>
              </div>
              <button
                onClick={handleFullRefresh}
                className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold rounded-lg text-zinc-300 transition-colors cursor-pointer"
              >
                חפש שוב
              </button>
            </div>
          ) : (
            <>
              {/* Primary Main Headline Card (Only if not filtering/searching) */}
              {mainHeadline && !searchQuery && selectedCategory === 'all' && (
                <div className="space-y-3 text-right">
                  <h2 className="text-zinc-400 font-bold text-xs uppercase tracking-widest font-mono">כותרת ראשית</h2>
                  <motion.div
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    onClick={() => setSelectedArticle(mainHeadline)}
                    className="relative bg-brand-card rounded-2xl overflow-hidden border border-brand-border/80 cursor-pointer group shadow-2xl transition-all duration-300 hover:border-brand-border/100"
                  >
                    <div className="relative h-64 md:h-[400px] w-full bg-zinc-950 overflow-hidden">
                      <LazyImage
                        src={mainHeadline.imageUrl}
                        alt=""
                        size="large"
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-700"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-brand-dark via-brand-dark/40 to-transparent" />
                      
                      {/* Source overlay tag */}
                      <div className="absolute top-4 right-4 flex gap-2">
                        <span className={`text-[10px] px-2.5 py-1 rounded font-black uppercase shadow-lg tracking-wider ${getSourceColor(mainHeadline.source)}`}>
                          {mainHeadline.source}
                        </span>
                        {mainHeadline.isBreaking && (
                          <span className="bg-red-600 text-white font-bold text-[10px] px-2 py-1 rounded shadow-lg uppercase tracking-wider animate-pulse">
                            מבזק חי
                          </span>
                        )}
                      </div>

                      {/* Title & info Overlay */}
                      <div className="absolute bottom-0 right-0 left-0 p-6 space-y-3">
                        <span className="text-red-500 text-[10px] font-bold tracking-widest font-mono uppercase block">
                          מבזק חם • {getRelativeTimeHebrew(mainHeadline.publishedAt, tick)}
                        </span>
                        
                        <h2 className="text-white font-black text-xl md:text-3xl font-display leading-tight group-hover:text-red-400 transition-colors">
                          {mainHeadline.title}
                        </h2>
                        
                        <p className="text-zinc-300 text-xs md:text-sm max-w-3xl line-clamp-2 font-light leading-relaxed">
                          {mainHeadline.summary}
                        </p>
                      </div>
                    </div>
                  </motion.div>
                </div>
              )}

              {/* Feed Grid (Standard articles) */}
              <div className="space-y-4 text-right">
                <h2 className="text-zinc-400 font-bold text-xs uppercase tracking-widest font-mono">
                  {mainHeadline && !searchQuery && selectedCategory === 'all' ? 'חדשות נוספות' : 'מבזקים אחרונים'}
                </h2>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {remainingArticles.map(art => (
                    <ArticleCard
                      key={art.id}
                      article={art}
                      tick={tick}
                      onSelect={(item) => setSelectedArticle(item)}
                      onLike={handleLikeArticle}
                    />
                  ))}
                </div>
              </div>
            </>
          )}

        </div>

        {/* Left Side Info Panel / Sidebar (4 cols) */}
        <aside className="lg:col-span-4 space-y-6">
          
          {/* Connection active controller */}
          <LiveStatus 
            isConnected={sseConnected} 
            isSyncing={isSyncing} 
            lastSyncTime={lastSyncTime} 
            onRefresh={handleFullRefresh} 
          />

          {/* Quick News stats panel */}
          <StatsPanel
            trending={trending}
            mostRead={mostRead}
            tick={tick}
            onSelectArticle={(art) => setSelectedArticle(art)}
          />

          {/* Guidelines / Source list */}
          <div className="bg-brand-card/20 border border-brand-border/40 rounded-xl p-4 space-y-3 text-right">
            <h4 className="text-zinc-400 font-bold text-xs uppercase tracking-wider font-mono flex items-center justify-end gap-1.5">
              <span>ספקי מידע מסונכרנים</span>
              <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-500" />
            </h4>
            <p className="text-zinc-500 text-[11px] leading-relaxed">
              מערכת האגרגציה סורקת ומנרמלת במקביל מקורות פדרטיביים חוקיים:
            </p>
            <div className="flex flex-wrap gap-1.5 justify-end">
              {['וואלה', 'ynet', 'N12', 'כאן חדשות', 'ערוץ 14', 'חדשות 13', 'גלובס', 'TheMarker', 'BBC', 'CNN', 'Reuters', 'AP', 'Bloomberg'].map(s => (
                <span key={s} className="bg-brand-card text-zinc-400 text-[10px] px-2 py-0.5 rounded border border-brand-border/40 font-semibold uppercase">
                  {s}
                </span>
              ))}
            </div>
          </div>

        </aside>

      </main>

      {/* Slide-over Detailed AI Summary & Comments Drawer */}
      <AISummaryDrawer
        article={selectedArticle}
        tick={tick}
        onClose={() => setSelectedArticle(null)}
        onLike={(id) => handleLikeArticle(null, id)}
        allArticles={articles}
        onSelectArticle={(art) => setSelectedArticle(art)}
      />

      {/* Footer */}
      <footer className="bg-brand-dark border-t border-brand-border py-6 mt-12 text-center text-xs text-zinc-600">
        <div className="max-w-7xl mx-auto px-4 space-y-2">
          <p>© 2026 NewsFlash מוקד מידע ארצי בזמן אמת. כל הזכויות שמורות.</p>
          <p className="text-[10px] text-zinc-700">הפעילות באפליקציה מתבצעת בכפוף לחוקי השימוש והקניין הרוחני של ספקי המידע המקוריים.</p>
        </div>
      </footer>
    </div>
  );
}
