export type NewsCategory = 'israel' | 'global' | 'economy' | 'sports' | 'culture' | 'opinion' | 'entertainment';

export interface TimelineEvent {
  time: string;
  source: string;
  title: string;
  updateText: string;
}

export interface ArticleEntities {
  people: string[];
  places: string[];
  companies: string[];
}

export interface NewsArticle {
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

export interface NewsComment {
  id: string;
  articleId: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface NewsStats {
  trending: NewsArticle[];
  mostRead: NewsArticle[];
}

