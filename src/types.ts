export interface Channel {
  id: string;
  name: string;
  handle?: string;
  logo: string | null;
}

export type LayoutTemplate =
  | 'classic-split'
  | 'cinematic-full'
  | 'breaking-news'
  | 'modern-magazine'
  | 'floating-glass'
  | 'split-dualtone';

export type LengthMode = 'snappy' | 'standard' | 'detailed';
export type ScriptMode = 'cyrillic' | 'latin';
export type PanelTheme = 'dark' | 'light' | 'obsidian' | 'tinted';
export type HeadingFont = 'Oswald' | 'Bebas Neue' | 'Montserrat' | 'Plus Jakarta Sans' | 'Roboto Serif';
export type AccentColor = '#D6293D' | '#EAB308' | '#2563EB' | '#10B981' | '#8B5CF6' | '#EC4899';

export interface PostContent {
  heading: string;
  body: string;
  category: string;
  dateStr: string;
  showCategory: boolean;
  showDate: boolean;
  youtubeTitle: string;
  youtubeHashtags: string[];
  youtubeDescription: string;
  photoKeywords: string[];
  visualEntities?: string[];
  aiImagePrompt: string;
}

export interface CanvasStyleConfig {
  template: LayoutTemplate;
  panelTheme: PanelTheme;
  accentColor: string;
  bgColor: string;
  headingColor: string;
  bodyColor: string;
  headingFont: HeadingFont;
  headingFontSize: number;
  bodyFontSize: number;
  imgZoom: number;
  imgPosX: number;
  imgPosY: number;
  imgHeightRatio?: number; // 0.20 to 0.65 (percentage of canvas height for photo)
  autoCrop: boolean;
  autoColors: boolean;
  badgePosition: 'top-left' | 'top-right' | 'bottom-left';
  badgeStyle: 'glass-pill' | 'solid-accent' | 'minimal';
  overlayDarkness: number; // 0 to 100
}

export interface PhotoResult {
  url: string;
  thumb: string;
  title: string;
  source: string;
  isOriginal?: boolean;
}
