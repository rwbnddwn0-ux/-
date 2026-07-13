import { NewsArticle } from '../types';
import { Radio } from 'lucide-react';

interface BreakingTickerProps {
  articles: NewsArticle[];
  onSelectArticle: (article: NewsArticle) => void;
}

export default function BreakingTicker({ articles, onSelectArticle }: BreakingTickerProps) {
  const breakingItems = articles.filter(a => a.isBreaking).slice(0, 8);
  const displayItems = breakingItems.length > 0 ? breakingItems : articles.slice(0, 6);

  if (displayItems.length === 0) return null;

  return (
    <div id="breaking-ticker" className="bg-brand-dark border-y border-brand-border h-12 flex items-center overflow-hidden relative select-none">
      <div className="absolute right-0 top-0 bottom-0 bg-red-600 px-4 flex items-center gap-2 z-10 font-bold text-white text-xs tracking-wider shadow-lg">
        <Radio className="w-4 h-4 animate-pulse" />
        <span className="font-display uppercase">מבזק חי</span>
      </div>
      
      <div className="flex items-center w-full h-full pr-28 pl-4">
        <div className="animate-ticker flex items-center gap-16 whitespace-nowrap">
          {/* Render twice for seamless infinite scroll */}
          {[...displayItems, ...displayItems].map((item, idx) => (
            <button
              key={`${item.id}-${idx}`}
              onClick={() => onSelectArticle(item)}
              className="flex items-center gap-3 text-zinc-300 hover:text-red-500 font-medium text-sm transition-colors text-right cursor-pointer"
            >
              <span className="w-2 h-2 rounded-full bg-red-500 animate-ping shrink-0" />
              <span className="text-zinc-500 text-xs font-mono shrink-0">
                [{new Date(item.publishedAt).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}]
              </span>
              <span className="font-semibold text-zinc-400 shrink-0">{item.source}:</span>
              <span className="hover:underline">{item.title}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
