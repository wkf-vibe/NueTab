export type WidgetId = 'widget-header' | 'widget-search' | 'widget-grid';
export type BgType = 'bing' | 'color' | 'image' | 'video';
export type BgFit = 'cover' | 'contain' | 'repeat';
export type NavMode = 'scroll' | 'click';
export type HeaderAlign = 'left' | 'center' | 'right' | 'split';
export type LinkTarget = '_self' | '_blank';
export type SearchStyle = 'dark' | 'light' | 'glass';
export type ShortcutLoc = 'main' | 'extended' | 'both';

export interface WeatherConfig {
  city: string;
  lat: number;
  lon: number;
}

export interface WeatherCache extends WeatherConfig {
  temperature: number;
  weathercode: number;
  updatedAt: number;
}

export interface Settings {
  gridCols: number;
  iconRadius: number;
  iconOpacity: number;
  bgBlur: number;
  widgetGap: number;
  gridPadding: number;
  pagePadH: number;
  bgType: BgType;
  bgValue: string;
  bgFit: BgFit;
  navMode: NavMode;
  headerAlign: HeaderAlign;
  linkTarget: LinkTarget;
  searchStyle: SearchStyle;
  searchRadius: number;
  searchSuggestions: boolean;
  showWeather: boolean;
  hideShortcutLabels: boolean;
  iconSource: string;
  timeColor: string;
  dateColor: string;
  weatherColor: string;
  accentColor: string;
  weather: WeatherConfig;
  currEngine: string;
  layoutOrder: WidgetId[];
}

export interface Engine {
  id: string;
  name: string;
  url: string;
  icon: string;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
}

export interface Shortcut {
  id: string;
  name: string;
  url: string;
  icon: string;
  iconColor: string;
  svgSize: number;
  cat: string;
  loc: ShortcutLoc;
}

export interface NueTabData {
  _savedAt: number;
  _resetAt: number;
  settings: Settings;
  engines: Engine[];
  categories: Category[];
  shortcuts: Shortcut[];
}

export interface ThemePreset {
  id: string;
  name: string;
  preview: string;
  settings: Partial<Settings>;
}

export interface IncomingShortcut {
  id?: string;
  name?: string;
  url: string;
  icon?: string;
  iconColor?: string;
  svgSize?: number;
  cat?: string;
  loc?: ShortcutLoc;
}

export interface BookmarkNode {
  id: string;
  parentId?: string;
  title: string;
  url?: string;
  type?: 'bookmark' | 'folder' | 'separator';
  children?: BookmarkNode[];
}

export interface HistoryItem {
  id?: string;
  url?: string;
  title?: string;
  lastVisitTime?: number;
}
