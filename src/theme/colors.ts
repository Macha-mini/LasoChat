export type ColorSchemeMode = 'light' | 'dark';

export function isLightHexColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  // Relative luminance approximation (YIQ)
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 160;
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const ACCENT_COLOR_PRESETS = [
  { id: 'line_green', label: 'フレッシュグリーン', light: '#06C755', dark: '#06C755' },
  { id: 'bsky_blue', label: 'オーシャンブルー', light: '#006AFF', dark: '#208BFE' },
  { id: 'indigo', label: 'インディゴ', light: '#5856D6', dark: '#7A78FF' },
  { id: 'coral', label: 'コーラルピンク', light: '#F43F5E', dark: '#FB7185' },
  { id: 'amber', label: 'アンバー', light: '#EA580C', dark: '#FB923C' },
] as const;

export type AccentColorPresetId = (typeof ACCENT_COLOR_PRESETS)[number]['id'];

export const CHAT_BG_PRESETS = [
  { id: 'classic_blue', label: 'クラシックブルー', light: '#7494C0', dark: '#1C2533' },
  { id: 'sky_blue', label: 'スカイブルー', light: '#5C9CE6', dark: '#152538' },
  { id: 'mint_green', label: 'ミントグリーン', light: '#6BBFA3', dark: '#172A24' },
  { id: 'warm_gray', label: 'ウォームグレー', light: '#E5E7EB', dark: '#18181B' },
] as const;

export type ChatBgPresetId = (typeof CHAT_BG_PRESETS)[number]['id'];

export const BUBBLE_COLOR_PRESETS = [
  { id: 'default', label: 'クラシックグリーン', light: '#8CE65B', dark: '#4E9F3D' },
  { id: 'sky', label: 'ライトスカイ', light: '#A8D8FF', dark: '#1D5FA8' },
  { id: 'lavender', label: 'ラベンダー', light: '#D8CCFF', dark: '#5B46A8' },
  { id: 'peach', label: 'ピーチ', light: '#FFD4C2', dark: '#A84E32' },
  { id: 'white', label: 'シンプルホワイト', light: '#FFFFFF', dark: '#3A3A3C' },
] as const;

export type BubbleColorPresetId = (typeof BUBBLE_COLOR_PRESETS)[number]['id'];

export interface ThemePalette {
  scheme: ColorSchemeMode;
  accent: string;
  brandGreen: string;
  brandGreenDark: string;
  brandBlue: string;
  chatBackground: string;
  chatOverlayText: string;
  chatOverlayTextMuted: string;
  bubbleSelf: string;
  bubbleOther: string;
  bubbleSelfText: string;
  bubbleOtherText: string;
  quoteBgSelf: string;
  quoteBgOther: string;
  surface: string;
  surfaceSecondary: string;
  headerBg: string;
  chatHeaderBg: string;
  chatHeaderText: string;
  chatHeaderSubText: string;
  tabBarBg: string;
  separator: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  danger: string;
  likeRed: string;
  repostGreen: string;
  inputBg: string;
  badgeBg: string;
  badgeText: string;
  dimOverlay: string;
}

export const LightPalette: ThemePalette = {
  scheme: 'light',
  accent: '#06C755',
  brandGreen: '#06C755',
  brandGreenDark: '#05A847',
  brandBlue: '#06C755',
  chatBackground: '#7494C0',
  chatOverlayText: 'rgba(255, 255, 255, 0.94)',
  chatOverlayTextMuted: 'rgba(255, 255, 255, 0.85)',
  bubbleSelf: '#8CE65B',
  bubbleOther: '#FFFFFF',
  bubbleSelfText: '#11181C',
  bubbleOtherText: '#11181C',
  quoteBgSelf: 'rgba(0, 0, 0, 0.06)',
  quoteBgOther: '#F3F4F6',
  surface: '#FFFFFF',
  surfaceSecondary: '#F7F8FA',
  headerBg: 'rgba(255, 255, 255, 0.86)',
  chatHeaderBg: 'rgba(116, 148, 192, 0.86)',
  chatHeaderText: '#FFFFFF',
  chatHeaderSubText: 'rgba(255, 255, 255, 0.82)',
  tabBarBg: '#FFFFFF',
  separator: '#EFEFEF',
  textPrimary: '#1A1A1A',
  textSecondary: '#777777',
  textMuted: '#9E9E9E',
  danger: '#E53935',
  likeRed: '#F43F5E',
  repostGreen: '#10B981',
  inputBg: '#F2F3F5',
  badgeBg: '#06C755',
  badgeText: '#FFFFFF',
  dimOverlay: 'rgba(0, 0, 0, 0.58)',
};

export const DarkPalette: ThemePalette = {
  scheme: 'dark',
  accent: '#06C755',
  brandGreen: '#06C755',
  brandGreenDark: '#05A847',
  brandBlue: '#06C755',
  chatBackground: '#1C2533',
  chatOverlayText: 'rgba(255, 255, 255, 0.94)',
  chatOverlayTextMuted: 'rgba(255, 255, 255, 0.82)',
  bubbleSelf: '#4E9F3D',
  bubbleOther: '#2C2C2E',
  bubbleSelfText: '#FFFFFF',
  bubbleOtherText: '#F2F2F7',
  quoteBgSelf: 'rgba(255, 255, 255, 0.12)',
  quoteBgOther: '#3A3A3C',
  surface: '#111111',
  surfaceSecondary: '#1C1C1E',
  headerBg: 'rgba(17, 17, 17, 0.86)',
  chatHeaderBg: 'rgba(28, 37, 51, 0.86)',
  chatHeaderText: '#FFFFFF',
  chatHeaderSubText: 'rgba(255, 255, 255, 0.78)',
  tabBarBg: '#161618',
  separator: '#2A2A2C',
  textPrimary: '#F2F2F7',
  textSecondary: '#A1A1AA',
  textMuted: '#71717A',
  danger: '#EF4444',
  likeRed: '#FB7185',
  repostGreen: '#34D399',
  inputBg: '#2C2C2E',
  badgeBg: '#06C755',
  badgeText: '#FFFFFF',
  dimOverlay: 'rgba(0, 0, 0, 0.72)',
};
