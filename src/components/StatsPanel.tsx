import { NewsArticle } from '../types';
import { getRelativeTimeHebrew, getSourceColor } from '../utils';
import { TrendingUp, BookOpen, Clock } from 'lucide-react';

interface StatsPanelProps {
  trending: NewsArticle[];
  mostRead: NewsArticle[];
  tick: number;
  onSelectArticle: (article: NewsArticle) => void;
}

export default function StatsPanel({ trending, mostRead, tick, onSelectArticle }: StatsPanelProps) {
  return (
    <div className="space-y-6">
      {/* Trending Section */}
      <div className="bg-brand-card/30 border border-brand-border/60 rounded-xl p-4 space-y-4 text-right">
        <h3 className="text-zinc-200 font-bold text-sm font-display flex items-center justify-end gap-2 pb-2 border-b border-brand-border/40">
          <span>הכי מדוברים עכשיו</span>
          <TrendingUp className="w-4 h-4 text-red-500" />
        </h3>

        <div className="space-y-3">
          {trending.length === 0 ? (
            <p className="text-zinc-500 text-xs text-center">מחשב נתונים...</p>
          ) : (
            trending.map((art, index) => (
              <button
                key={art.id}
                onClick={() => onSelectArticle(art)}
                className="w-full flex items-start gap-3 hover:bg-brand-card/60 p-2 rounded-lg transition-all text-right cursor-pointer group"
              >
                <span className="text-zinc-600 font-mono font-bold text-lg leading-none shrink-0 w-5">
                  {index + 1}
                </span>
                
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={`text-[9px] px-1 py-0.2 rounded font-bold uppercase ${getSourceColor(art.source)}`}>
                      {art.source}
                    </span>
                    <span className="text-zinc-500 text-[10px] font-mono flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {getRelativeTimeHebrew(art.publishedAt, tick)}
                    </span>
                  </div>
                  <h4 className="text-zinc-300 group-hover:text-red-500 transition-colors font-semibold text-xs leading-snug line-clamp-2">
                    {art.title}
                  </h4>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Most Read Section */}
      <div className="bg-brand-card/30 border border-brand-border/60 rounded-xl p-4 space-y-4 text-right">
        <h3 className="text-zinc-200 font-bold text-sm font-display flex items-center justify-end gap-2 pb-2 border-b border-brand-border/40">
          <span>הכי נקראים</span>
          <BookOpen className="w-4 h-4 text-red-500" />
        </h3>

        <div className="space-y-3">
          {mostRead.length === 0 ? (
            <p className="text-zinc-500 text-xs text-center">מחשב נתונים...</p>
          ) : (
            mostRead.map((art, index) => (
              <button
                key={art.id}
                onClick={() => onSelectArticle(art)}
                className="w-full flex items-start gap-3 hover:bg-brand-card/60 p-2 rounded-lg transition-all text-right cursor-pointer group"
              >
                <span className="text-zinc-600 font-mono font-bold text-lg leading-none shrink-0 w-5">
                  {index + 1}
                </span>
                
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={`text-[9px] px-1 py-0.2 rounded font-bold uppercase ${getSourceColor(art.source)}`}>
                      {art.source}
                    </span>
                    <span className="text-zinc-500 text-[10px] font-mono">
                      {art.views} צפיות
                    </span>
                  </div>
                  <h4 className="text-zinc-300 group-hover:text-red-500 transition-colors font-semibold text-xs leading-snug line-clamp-2">
                    {art.title}
                  </h4>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
