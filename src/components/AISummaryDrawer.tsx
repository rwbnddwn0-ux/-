import React, { useState, useEffect, useRef } from 'react';
import { NewsArticle, NewsComment } from '../types';
import { X, Sparkles, MessageSquare, Send, ThumbsUp, Eye, Clock, ExternalLink, ShieldAlert, Layers, Split, Milestone, Zap } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { getRelativeTimeHebrew, getSourceColor } from '../utils';
import LazyImage from './LazyImage';

interface AISummaryDrawerProps {
  article: NewsArticle | null;
  tick: number;
  onClose: () => void;
  onLike: (id: string) => void;
  onSelectArticle?: (article: NewsArticle) => void;
  allArticles?: NewsArticle[];
}

interface SummaryResult {
  summaryBullets: string[];
  editorialAnalysis: string;
}

type DrawerTab = 'unified' | 'timeline' | 'sources';

export default function AISummaryDrawer({ article, tick, onClose, onLike, onSelectArticle, allArticles }: AISummaryDrawerProps) {
  const [comments, setComments] = useState<NewsComment[]>([]);
  const [commentAuthor, setCommentAuthor] = useState('');
  const [commentText, setCommentText] = useState('');
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  
  const [aiSummary, setAiSummary] = useState<SummaryResult | null>(null);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<DrawerTab>('unified');
  const [selectedSourceArticle, setSelectedSourceArticle] = useState<NewsArticle | null>(null);

  const commentsEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (article) {
      // Record view count
      fetch(`/api/news/${article.id}/view`, { method: 'POST' }).catch(() => {});
      
      // Fetch comments
      fetchComments();
      
      // Reset states
      setAiSummary(null);
      setSummaryError(null);
      setCommentAuthor('');
      setCommentText('');
      setActiveTab('unified');
      setSelectedSourceArticle(null);
    }
  }, [article]);

  const fetchComments = async () => {
    if (!article) return;
    try {
      const res = await fetch(`/api/news/${article.id}/comments`);
      if (res.ok) {
        const data = await res.json();
        setComments(data);
      }
    } catch (e) {
      console.error('Error fetching comments:', e);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!article || !commentAuthor.trim() || !commentText.trim()) return;

    setIsSubmittingComment(true);
    try {
      const res = await fetch(`/api/news/${article.id}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          author: commentAuthor,
          text: commentText
        })
      });

      if (res.ok) {
        const newComment = await res.json();
        setComments(prev => [newComment, ...prev]);
        setCommentText('');
        setTimeout(() => {
          commentsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 100);
      }
    } catch (err) {
      console.error('Error adding comment:', err);
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const handleGenerateSummary = async () => {
    if (!article) return;
    setIsSummarizing(true);
    setSummaryError(null);
    try {
      const res = await fetch('/api/news/summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: article.title,
          summary: article.summary,
          content: article.content,
          source: article.source
        })
      });

      if (res.ok) {
        const data = await res.json();
        setAiSummary(data);
      } else {
        const errorData = await res.json();
        setSummaryError(errorData.error || 'נכשל ביצירת סיכום בינה מלאכותית.');
      }
    } catch (err: any) {
      setSummaryError('שגיאת תקשורת עם השרת: ' + err.message);
    } finally {
      setIsSummarizing(false);
    }
  };

  if (!article) return null;

  const isHebrew = !['bbc', 'cnn', 'reuters', 'ap', 'bloomberg'].includes(article.source.toLowerCase());
  const allSubArticles = article.subArticles || [];
  const hasSubArticles = allSubArticles.length > 0;

  // Compile full source list for selection
  const sourcesList = [
    { source: article.source, title: article.title, content: article.content, link: article.link, publishedAt: article.publishedAt },
    ...allSubArticles.map(sa => ({ source: sa.source, title: sa.title, content: sa.content, link: sa.link, publishedAt: sa.publishedAt }))
  ];

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex justify-end" dir="rtl">
        {/* Backdrop overlay */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.6 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/85 backdrop-blur-sm cursor-pointer"
        />

        {/* Drawer Content */}
        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 20, stiffness: 150 }}
          className="relative w-full max-w-2xl h-full bg-brand-dark border-l border-brand-border shadow-2xl flex flex-col z-10 overflow-hidden"
        >
          {/* Header */}
          <div className="p-4 border-b border-brand-border bg-brand-card/80 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <span className={`text-xs px-2 py-0.5 rounded font-bold uppercase ${getSourceColor(article.source)}`}>
                {article.source}
              </span>
              
              {article.isDeveloping && (
                <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded font-semibold animate-pulse flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  ידיעה מתפתחת
                </span>
              )}

              <span className="text-zinc-500 text-xs font-mono flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {getRelativeTimeHebrew(article.publishedAt, tick)}
              </span>
            </div>
            
            <button
              onClick={onClose}
              className="p-1.5 hover:bg-brand-border rounded-lg text-zinc-400 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Premium Multi-Source Segment Tabs */}
          {hasSubArticles && (
            <div className="bg-brand-card border-b border-brand-border px-4 py-2 flex gap-2 shrink-0">
              <button
                onClick={() => { setActiveTab('unified'); setSelectedSourceArticle(null); }}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === 'unified' 
                    ? 'bg-red-600 text-white shadow-lg shadow-red-600/10' 
                    : 'text-zinc-400 hover:text-zinc-200 bg-brand-dark/40 hover:bg-brand-dark/80'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                סיקור מאוחד
              </button>

              <button
                onClick={() => { setActiveTab('timeline'); setSelectedSourceArticle(null); }}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === 'timeline' 
                    ? 'bg-red-600 text-white shadow-lg shadow-red-600/10' 
                    : 'text-zinc-400 hover:text-zinc-200 bg-brand-dark/40 hover:bg-brand-dark/80'
                }`}
              >
                <Milestone className="w-3.5 h-3.5" />
                ציר זמן
              </button>

              <button
                onClick={() => { setActiveTab('sources'); setSelectedSourceArticle(null); }}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === 'sources' 
                    ? 'bg-red-600 text-white shadow-lg shadow-red-600/10' 
                    : 'text-zinc-400 hover:text-zinc-200 bg-brand-dark/40 hover:bg-brand-dark/80'
                }`}
              >
                <Split className="w-3.5 h-3.5" />
                השוואת מקורות ({sourcesList.length})
              </button>
            </div>
          )}

          {/* Body Content - Scrollable */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            
            {/* 1. UNIFIED COVERAGE TAB OR SINGLE ARTICLE DEFAULT */}
            {(!hasSubArticles || activeTab === 'unified') && (
              <>
                {/* Article Image */}
                {article.imageUrl && (
                  <div className="w-full h-64 rounded-xl overflow-hidden relative border border-brand-border/60 bg-zinc-950">
                    <LazyImage
                      src={article.imageUrl}
                      alt={article.title}
                      size="large"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                {/* Title & Stats */}
                <div className="space-y-3 text-right" dir={isHebrew ? 'rtl' : 'ltr'}>
                  <h1 className="text-2xl font-extrabold text-zinc-100 font-display leading-tight">
                    {article.title}
                  </h1>
                  
                  <div className="flex items-center justify-between text-zinc-500 text-xs py-2 border-y border-brand-border/40">
                    <div className="flex items-center gap-4">
                      <span className="flex items-center gap-1.5"><Eye className="w-4 h-4" />{article.views} צפיות</span>
                      <button
                        onClick={() => onLike(article.id)}
                        className="flex items-center gap-1.5 text-zinc-400 hover:text-red-500 cursor-pointer"
                      >
                        <ThumbsUp className="w-4 h-4" />
                        <span>{article.likes} אהבו</span>
                      </button>
                    </div>

                    {article.link && (
                      <a
                        href={article.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-red-500 hover:underline flex items-center gap-1 font-semibold"
                      >
                        <span>קרא במקור</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                {/* AI Multi-Source Consensus & Contradiction Box */}
                {hasSubArticles && (article.consensus || (article.contradictions && article.contradictions.length > 0)) && (
                  <div className="bg-brand-card rounded-xl p-5 border border-brand-border/80 space-y-4 text-right">
                    <div className="flex items-center gap-2 border-b border-brand-border/40 pb-3">
                      <Sparkles className="w-5 h-5 text-red-500" />
                      <div>
                        <h3 className="text-zinc-100 font-bold font-display text-sm">איחוד ואימות סיקור (AI Verification)</h3>
                        <p className="text-zinc-500 text-[10px]">מנוע החדשות סינכרן והשווה בין {sourcesList.length} מקורות שונים בזמן אמת</p>
                      </div>
                    </div>

                    {/* Consensus Facts */}
                    {article.consensus && (
                      <div className="space-y-1">
                        <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-wider block">עובדות מוסכמות (קונצנזוס):</span>
                        <p className="text-zinc-300 text-xs leading-relaxed bg-emerald-500/5 p-3 rounded-lg border border-emerald-500/10">
                          {article.consensus}
                        </p>
                      </div>
                    )}

                    {/* Contradictions & Reporting Gaps */}
                    {article.contradictions && article.contradictions.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <span className="text-[10px] text-amber-400 font-bold uppercase tracking-wider block">פערים וחילוקי דעות בין הדיווחים:</span>
                        <ul className="space-y-1 bg-amber-500/5 p-3 rounded-lg border border-amber-500/10">
                          {article.contradictions.map((diff, i) => (
                            <li key={i} className="text-zinc-300 text-xs flex items-start gap-1.5 leading-relaxed">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0 mt-1.5" />
                              <span>{diff}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {/* Interactive AI Summarizer Widget (For deep summary bullet-points on demand) */}
                <div className="bg-brand-card rounded-xl p-5 border border-brand-border/80 text-right">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 bg-red-600/10 rounded-lg text-red-500">
                        <Sparkles className="w-5 h-5 animate-pulse" />
                      </div>
                      <div>
                        <h3 className="text-zinc-100 font-bold font-display text-sm">סיכום נקודות מפתח AI</h3>
                        <p className="text-zinc-500 text-[10px]">ניתוח מורפולוגי וקטגוריאלי מלא</p>
                      </div>
                    </div>

                    {!aiSummary && !isSummarizing && (
                      <button
                        onClick={handleGenerateSummary}
                        className="bg-red-600 hover:bg-red-500 active:scale-95 text-white text-xs font-semibold px-4 py-2 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer shadow-lg hover:shadow-red-600/20"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        חלץ נקודות מפתח
                      </button>
                    )}
                  </div>

                  {isSummarizing && (
                    <div className="py-8 flex flex-col items-center justify-center space-y-3">
                      <div className="w-8 h-8 border-4 border-red-600/20 border-t-red-600 rounded-full animate-spin" />
                      <p className="text-zinc-400 text-xs font-medium animate-pulse">הבינה המלאכותית מנתחת ומסכמת את הכתבה...</p>
                    </div>
                  )}

                  {summaryError && (
                    <div className="p-3 bg-red-900/10 border border-red-500/20 rounded-lg flex items-start gap-2.5 text-red-400 text-xs">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>נכשל ביצירת סיכום: {summaryError}</span>
                    </div>
                  )}

                  {aiSummary && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="space-y-4"
                    >
                      <ul className="space-y-2.5">
                        {aiSummary.summaryBullets.map((bullet, index) => (
                          <li key={index} className="flex items-start gap-2 text-zinc-300 text-sm leading-relaxed">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0 mt-2" />
                            <span>{bullet}</span>
                          </li>
                        ))}
                      </ul>

                      <div className="mt-4 pt-3 border-t border-brand-border/40">
                        <span className="text-[10px] text-red-500 font-bold uppercase tracking-wider block mb-1">ניתוח העורך (AI):</span>
                        <p className="text-zinc-400 text-xs italic leading-relaxed">
                          "{aiSummary.editorialAnalysis}"
                        </p>
                      </div>
                    </motion.div>
                  )}
                </div>

                {/* Standard/Representative Main Content */}
                <div className="space-y-6 text-right leading-relaxed" dir={isHebrew ? 'rtl' : 'ltr'}>
                  <div className="space-y-3">
                    <h2 className="text-lg font-bold text-zinc-300 border-r-4 border-red-600 pr-3">סיקור ופרטי האירוע</h2>
                    <p className="text-zinc-300 text-sm font-sans whitespace-pre-wrap leading-relaxed">
                      {article.content || article.summary}
                    </p>
                  </div>

                  {/* Recommendations inside the drawer */}
                  {(article as any).recommendedArticles && (article as any).recommendedArticles.length > 0 && (
                    <div className="pt-6 border-t border-brand-border/40 space-y-3">
                      <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-wider font-mono flex items-center justify-end gap-1.5">
                        <span>כתבות קשורות ומומלצות עבורך</span>
                        <Sparkles className="w-3.5 h-3.5 text-red-500" />
                      </h3>
                      
                      <div className="grid grid-cols-1 gap-2.5">
                        {(article as any).recommendedArticles.map((rec: any) => (
                          <button
                            key={rec.id}
                            onClick={() => {
                              if (onSelectArticle) {
                                // Find full article in allArticles list
                                const fullArt = allArticles?.find(a => a.id === rec.id);
                                if (fullArt) {
                                  onSelectArticle(fullArt);
                                }
                              }
                            }}
                            className="w-full flex items-center justify-between p-3 rounded-lg bg-brand-card/30 border border-brand-border/40 hover:border-red-500/50 hover:bg-brand-card/60 transition-all text-right cursor-pointer group"
                          >
                            <div className="flex-1 space-y-1.5 pr-2 min-w-0">
                              <div className="flex items-center gap-1.5 justify-end flex-wrap">
                                <span className={`text-[9px] px-1.5 py-0.2 rounded font-bold uppercase ${getSourceColor(rec.source)}`}>
                                  {rec.source}
                                </span>
                                <span className="text-[10px] text-zinc-500 font-mono">
                                  {getRelativeTimeHebrew(rec.publishedAt, tick)}
                                </span>
                              </div>
                              <h4 className="text-zinc-300 font-semibold text-xs leading-snug line-clamp-1 group-hover:text-red-500 transition-colors">
                                {rec.title}
                              </h4>
                            </div>

                            {rec.imageUrl && (
                              <div className="w-12 h-12 rounded overflow-hidden shrink-0 bg-brand-dark border border-brand-border/40">
                                <LazyImage
                                  src={rec.imageUrl}
                                  alt={rec.title}
                                  size="thumb"
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                              </div>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* 2. CHRONOLOGICAL TIMELINE TAB */}
            {hasSubArticles && activeTab === 'timeline' && (
              <div className="space-y-6 text-right">
                <div className="border-b border-brand-border/60 pb-3">
                  <h2 className="text-lg font-bold text-zinc-200">ציר זמן מתפתח (Live Timeline)</h2>
                  <p className="text-zinc-500 text-xs">סדר כרונולוגי של הדיווחים כפי שהתקבלו במערכת המאוחזרת</p>
                </div>

                <div className="relative border-r-2 border-brand-border/80 mr-4 pr-6 space-y-8 py-2">
                  {article.timeline && article.timeline.map((event, idx) => (
                    <div key={idx} className="relative">
                      {/* Timeline Dot Indicator */}
                      <span className={`absolute top-1.5 right-[-31px] w-4 h-4 rounded-full border-4 border-brand-dark flex items-center justify-center ${
                        idx === (article.timeline?.length || 1) - 1 ? 'bg-emerald-500 animate-pulse' : 'bg-red-600'
                      }`} />

                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs">
                          <span className={`font-bold px-1.5 py-0.5 rounded ${getSourceColor(event.source)}`}>
                            {event.source}
                          </span>
                          <span className="text-zinc-500 font-mono">
                            {getRelativeTimeHebrew(event.time, tick)}
                          </span>
                        </div>
                        <h4 className="text-zinc-200 font-bold text-sm">
                          {event.title}
                        </h4>
                        <p className="text-zinc-400 text-xs leading-relaxed bg-brand-card/40 p-2.5 rounded-lg border border-brand-border/40">
                          {event.updateText}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 3. SOURCE COMPARISON TAB */}
            {hasSubArticles && activeTab === 'sources' && (
              <div className="space-y-6 text-right">
                <div className="border-b border-brand-border/60 pb-3">
                  <h2 className="text-lg font-bold text-zinc-200">השוואת דיווחי המקורות המלאים</h2>
                  <p className="text-zinc-500 text-xs">בחר ספק חדשות כדי לצפות בניסוח ובכתבה המקורית שלו על האירוע</p>
                </div>

                {/* Sources Select Buttons */}
                <div className="flex flex-wrap gap-2">
                  {sourcesList.map((src, i) => {
                    const isSelected = selectedSourceArticle ? selectedSourceArticle.source === src.source : i === 0;
                    return (
                      <button
                        key={i}
                        onClick={() => setSelectedSourceArticle(src as any)}
                        className={`px-3 py-2 rounded-lg text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                          isSelected 
                            ? 'bg-zinc-800 border-zinc-700 text-zinc-100 shadow-lg' 
                            : 'bg-brand-card border-brand-border/40 text-zinc-400 hover:text-zinc-200 hover:border-brand-border'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${getSourceColor(src.source)}`} />
                        <span>כתבת {src.source}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Display Selected Original Source Content */}
                {(() => {
                  const currentSrc = selectedSourceArticle || sourcesList[0];
                  return (
                    <motion.div
                      key={currentSrc.source}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="bg-brand-card border border-brand-border rounded-xl p-5 space-y-4"
                    >
                      <div className="flex items-center justify-between border-b border-brand-border/60 pb-3">
                        <div className="flex items-center gap-2">
                          <span className={`text-xs px-2 py-0.5 rounded font-bold uppercase ${getSourceColor(currentSrc.source)}`}>
                            {currentSrc.source}
                          </span>
                          <span className="text-zinc-500 text-xs font-mono">
                            פורסם במקור {getRelativeTimeHebrew(currentSrc.publishedAt, tick)}
                          </span>
                        </div>

                        {currentSrc.link && (
                          <a
                            href={currentSrc.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-red-500 text-xs hover:underline flex items-center gap-1"
                          >
                            <span>לינק לכתבה</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>

                      <h3 className="text-zinc-100 font-bold text-base leading-snug">
                        {currentSrc.title}
                      </h3>

                      <p className="text-zinc-300 text-sm leading-relaxed whitespace-pre-wrap">
                        {currentSrc.content || currentSrc.title}
                      </p>
                    </motion.div>
                  );
                })()}
              </div>
            )}

            {/* Shared Comments Section (Global to the event cluster) */}
            <div className="space-y-4 pt-6 border-t border-brand-border">
              <h3 className="text-lg font-bold text-zinc-200 font-display flex items-center gap-2 justify-end">
                <span>תגובות קוראים ({comments.length})</span>
                <MessageSquare className="w-5 h-5 text-zinc-400" />
              </h3>

              {/* Comment submission form */}
              <form onSubmit={handleAddComment} className="bg-brand-card/60 border border-brand-border/60 rounded-xl p-4 space-y-3">
                <div className="grid grid-cols-1 gap-3">
                  <input
                    type="text"
                    placeholder="השם שלך"
                    required
                    value={commentAuthor}
                    onChange={(e) => setCommentAuthor(e.target.value)}
                    className="bg-brand-dark/80 border border-brand-border rounded-lg px-3 py-2 text-zinc-200 text-xs outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500"
                  />
                  <textarea
                    placeholder="כתוב תגובה מקצועית ומכבדת..."
                    required
                    rows={3}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    className="bg-brand-dark/80 border border-brand-border rounded-lg px-3 py-2 text-zinc-200 text-xs outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500 resize-none"
                  />
                </div>
                
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isSubmittingComment || !commentAuthor.trim() || !commentText.trim()}
                    className="bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-white font-semibold text-xs px-4 py-2 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5 rotate-180" />
                    <span>שלח תגובה</span>
                  </button>
                </div>
              </form>

              {/* Comments Thread */}
              <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                <div ref={commentsEndRef} />
                {comments.length === 0 ? (
                  <p className="text-zinc-500 text-center text-xs py-4">אין תגובות עדיין. היה הראשון להגיב!</p>
                ) : (
                  comments.map(c => (
                    <div key={c.id} className="bg-brand-card/40 border border-brand-border/30 rounded-lg p-3 space-y-1.5 text-right">
                      <div className="flex items-center justify-between">
                        <span className="text-zinc-500 text-[10px] font-mono">{getRelativeTimeHebrew(c.createdAt, tick)}</span>
                        <span className="text-zinc-200 font-bold text-xs">{c.author}</span>
                      </div>
                      <p className="text-zinc-300 text-xs leading-relaxed">{c.text}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
