import { RefreshCw, Radio, Server, Check } from 'lucide-react';
import { motion } from 'motion/react';

interface LiveStatusProps {
  isConnected: boolean;
  isSyncing: boolean;
  lastSyncTime: Date | null;
  onRefresh: () => void;
}

export default function LiveStatus({ isConnected, isSyncing, lastSyncTime, onRefresh }: LiveStatusProps) {
  return (
    <div className="bg-brand-card/80 backdrop-blur-md border border-brand-border/60 rounded-xl p-3 flex flex-row-reverse items-center justify-between text-right shadow-lg select-none">
      <div className="flex items-center gap-2">
        <div className="text-right">
          <div className="flex items-center gap-1.5 justify-end">
            <span className="text-zinc-100 font-semibold text-xs font-display">
              {isConnected ? 'עדכון אוטומטי פעיל' : 'מתחבר למוקד החדשות...'}
            </span>
            <span className="relative flex h-2 w-2">
              {isConnected && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              )}
              <span className={`relative inline-flex rounded-full h-2 w-2 ${isConnected ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
            </span>
          </div>
          <p className="text-[10px] text-zinc-500 mt-0.5">
            {lastSyncTime ? (
              <span>סונכרן לאחרונה: {lastSyncTime.toLocaleTimeString('he-IL')}</span>
            ) : (
              <span>מתחבר...</span>
            )}
          </p>
        </div>
        <div className="p-2 bg-brand-border/30 rounded-lg text-zinc-400">
          <Radio className={`w-4 h-4 ${isConnected ? 'text-emerald-500 animate-pulse' : 'text-amber-500'}`} />
        </div>
      </div>

      <button
        onClick={onRefresh}
        disabled={isSyncing}
        className="flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-zinc-300 hover:text-white transition-all px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer active:scale-95"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-red-500' : ''}`} />
        <span>רענן כעת</span>
      </button>
    </div>
  );
}
