import React from 'react';
import { NewsArticle } from '../types';
import { getRelativeTimeHebrew, getSourceColor } from '../utils';
import { Eye, ThumbsUp, MessageSquare, Clock, ArrowLeft, Layers, Zap } from 'lucide-react';
import { motion } from 'motion/react';
import LazyImage from './LazyImage';

interface ArticleCardProps {
  key?: string;
  article: NewsArticle;
  tick: number;
  onSelect: (article: NewsArticle) => void;
  onLike: (e: React.MouseEvent, id: string) => void;
  isCompact?: boolean;
}

export default function ArticleCard({ article, tick, onSelect, onLike, isCompact = false }: ArticleCardProps) {
  const isHebrew = !['bbc', 'cnn', 'reuters', 'ap', 'bloomberg'].includes(article.source.toLowerCase());
  const subSources = article.subArticles && article.subArticles.length > 0 
    ? Array.from(new Set(article.subArticles.map(sub => sub.source)))
    : [];

  if (isCompact) {
    return (
      <motion.div
        layout
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        onClick={() => onSelect(article)}
        className="flex gap-4 p-3.5 border-b border-brand-border hover:bg-brand-card/50 cursor-pointer transition-all duration-200 text-right group relative"
        dir={isHebrew ? 'rtl' : 'ltr'}
      >
        {article.imageUrl && (
          <div className="w-20 h-20 rounded-lg overflow-hidden shrink-0 relative bg-zinc-900 border border-brand-border/40">
            <LazyImage
              src={article.imageUrl}
              alt=""
              size="thumb"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
            {article.isDeveloping && (
              <div className="absolute top-1 right-1 bg-emerald-500 text-white p-0.5 rounded-full shadow animate-pulse">
                <Zap className="w-2.5 h-2.5" />
              </div>
            )}
          </div>
        )}
        <div className="flex flex-col justify-between flex-1 min-w-0">
          <div>
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold uppercase ${getSourceColor(article.source)}`}>
                {article.source}
              </span>
              
              {article.isDeveloping && (
                <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded font-medium animate-pulse flex items-center gap-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  מתפתח
                </span>
              )}

              <span className="text-zinc-500 text-[11px] font-mono flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {getRelativeTimeHebrew(article.publishedAt, tick)}
              </span>
            </div>
            <h4 className="text-zinc-200 font-bold text-sm leading-snug line-clamp-2 group-hover:text-red-500 transition-colors">
              {article.title}
            </h4>
          </div>

          <div className="flex items-center justify-between gap-2 mt-1">
            <div className="flex items-center gap-3 text-zinc-500 text-[11px]">
              <span className="flex items-center gap-1"><Eye className="w-3 h-3" />{article.views}</span>
              <span className="flex items-center gap-1"><ThumbsUp className="w-3 h-3" />{article.likes}</span>
              <span className="flex items-center gap-1"><MessageSquare className="w-3 h-3" />{article.commentsCount}</span>
            </div>

            {subSources.length > 0 && (
              <span className="text-[10px] bg-red-500/10 text-red-400 border border-red-500/20 px-1.5 py-0.5 rounded font-semibold flex items-center gap-1">
                <Layers className="w-2.5 h-2.5" />
                +{subSources.length} מקורות
              </span>
            )}
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      whileHover={{ y: -4 }}
      onClick={() => onSelect(article)}
      className="bg-brand-card border border-brand-border/60 hover:border-brand-border rounded-xl overflow-hidden cursor-pointer flex flex-col h-full shadow-lg group transition-all duration-300 text-right"
      dir={isHebrew ? 'rtl' : 'ltr'}
    >
      {/* Article Image */}
      {article.imageUrl && (
        <div className="h-48 w-full overflow-hidden relative bg-zinc-900 border-b border-brand-border/40 shrink-0">
          <LazyImage
            src={article.imageUrl}
            alt=""
            size="medium"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
          {article.isBreaking && (
            <div className="absolute top-3 right-3 bg-red-600 text-white font-bold text-[10px] px-2.5 py-1 rounded shadow-lg uppercase tracking-wider animate-pulse flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-white rounded-full inline-block" />
              מבזק חי
            </div>
          )}
          
          {article.isDeveloping && (
            <div className="absolute top-3 left-3 bg-emerald-600 text-white font-bold text-[10px] px-2.5 py-1 rounded shadow-lg uppercase tracking-wider flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-white rounded-full inline-block animate-ping" />
              ידיעה מתפתחת
            </div>
          )}

          <div className="absolute bottom-3 right-3 flex items-center gap-1 bg-brand-dark/80 backdrop-blur-md text-zinc-300 text-[10px] px-2 py-0.5 rounded border border-brand-border/40 font-mono">
            <Clock className="w-3 h-3" />
            {getRelativeTimeHebrew(article.publishedAt, tick)}
          </div>
        </div>
      )}

      {/* Card Body */}
      <div className="p-5 flex flex-col justify-between flex-1">
        <div>
          <div className="flex items-center gap-2 mb-3 flex-wrap">
            <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase tracking-wider ${getSourceColor(article.source)}`}>
              {article.source}
            </span>
            <span className="text-[10px] bg-brand-border text-zinc-400 px-2 py-0.5 rounded uppercase font-semibold">
              {article.category === 'israel' ? 'ביטחון ומדיניות' :
               article.category === 'global' ? 'בעולם' :
               article.category === 'economy' ? 'כלכלה וטק' :
               article.category === 'sports' ? 'ספורט' :
               article.category === 'culture' ? 'תרבות וחברה' :
               article.category === 'entertainment' ? 'בידור ופנאי' : 'דעות'}
            </span>
            
            {/* Importance ranking indicator */}
            {article.importance && article.importance >= 4 && (
              <span className="text-[10px] bg-red-500/10 text-red-400 border border-red-500/20 px-2 py-0.5 rounded font-semibold flex items-center gap-0.5">
                דרגת עניין גבוהה
              </span>
            )}
          </div>

          <h3 className="text-zinc-100 font-bold text-lg leading-snug group-hover:text-red-500 transition-colors line-clamp-2">
            {article.title}
          </h3>

          <p className="text-zinc-400 text-sm mt-2 line-clamp-3 leading-relaxed">
            {article.summary}
          </p>

          {/* Render Tags if available */}
          {article.tags && article.tags.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-3">
              {article.tags.slice(0, 3).map((tag, idx) => (
                <span key={idx} className="text-[10px] bg-brand-dark/60 text-zinc-400 border border-brand-border/40 px-1.5 py-0.5 rounded">
                  #{tag}
                </span>
              ))}
            </div>
          )}

          {/* Unified sources indicators */}
          {subSources.length > 0 && (
            <div className="mt-4 p-2 bg-brand-dark/40 border border-brand-border/30 rounded-lg flex items-center justify-between text-[11px] text-zinc-400">
              <span className="flex items-center gap-1 font-medium">
                <Layers className="w-3.5 h-3.5 text-red-500" />
                סיקור מאוחד ממספר מקורות במקביל
              </span>
              <div className="flex gap-1.5">
                {subSources.slice(0, 3).map((src, i) => (
                  <span key={i} className="text-zinc-300 font-bold">
                    {src}
                  </span>
                ))}
                {subSources.length > 3 && <span className="text-zinc-500">+{subSources.length - 3}</span>}
              </div>
            </div>
          )}
        </div>

        {/* Card Footer */}
        <div className="mt-5 pt-4 border-t border-brand-border/40 flex items-center justify-between text-zinc-500 text-xs shrink-0">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5 hover:text-zinc-300 transition-colors">
              <Eye className="w-4 h-4" />
              {article.views}
            </span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onLike(e, article.id);
              }}
              className="flex items-center gap-1.5 hover:text-red-500 hover:scale-110 transition-all cursor-pointer animate-none"
            >
              <ThumbsUp className="w-4 h-4" />
              {article.likes}
            </button>
            <span className="flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4" />
              {article.commentsCount}
            </span>
          </div>

          <div className="text-red-500 font-bold flex items-center gap-1 group-hover:translate-x-[-4px] transition-transform">
            <span>לסיקור המלא</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </div>
        </div>
      </div>
    </motion.div>
  );
}
