export function getRelativeTimeHebrew(isoString: string, _tick: number = 0): string {
  const now = new Date();
  const date = new Date(isoString);
  const diffMs = now.getTime() - date.getTime();
  
  if (diffMs < 0) return 'עכשיו';
  
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 10) return 'הרגע';
  if (diffSec < 60) return `לפני ${diffSec} שניות`;
  
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `לפני ${diffMin} דקות`;
  
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    if (diffHours === 1) return 'לפני שעה';
    if (diffHours === 2) return 'לפני שעתיים';
    return `לפני ${diffHours} שעות`;
  }
  
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'אתמול';
  if (diffDays === 2) return 'שלשום';
  return `לפני ${diffDays} ימים`;
}

// Map english sources to right category and visual icons
export function getSourceColor(source: string): string {
  const s = source.toLowerCase();
  if (s.includes('ynet')) return 'bg-red-600 text-white';
  if (s.includes('סלבס')) return 'bg-fuchsia-600 text-white';
  if (s.includes('walla') || s.includes('וואלה')) return 'bg-blue-900 text-white';
  if (s.includes('n12') || s.includes('mako')) return 'bg-red-700 text-white';
  if (s.includes('קשת')) return 'bg-violet-600 text-white';
  if (s.includes('רשת')) return 'bg-rose-600 text-white';
  if (s.includes('כאן')) return 'bg-sky-600 text-white';
  if (s.includes('ערוץ 14') || s.includes('14')) return 'bg-indigo-700 text-white';
  if (s.includes('חדשות 13') || s.includes('13')) return 'bg-orange-600 text-white';
  if (s.includes('globes') || s.includes('גלובס')) return 'bg-yellow-600 text-black';
  if (s.includes('themarker')) return 'bg-emerald-700 text-white';
  if (s.includes('bbc')) return 'bg-red-800 text-white';
  if (s.includes('cnn')) return 'bg-red-600 text-white';
  if (s.includes('bloomberg')) return 'bg-amber-600 text-white';
  if (s.includes('reuters')) return 'bg-orange-500 text-white';
  if (s.includes('ap') || s.includes('associated')) return 'bg-zinc-700 text-white';
  return 'bg-zinc-800 text-zinc-300';
}
