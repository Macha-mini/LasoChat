import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme as useSystemColorScheme } from 'react-native';

import { usePreferencesStore } from '@/src/store/preferencesStore';
import {
  ACCENT_COLOR_PRESETS,
  BUBBLE_COLOR_PRESETS,
  CHAT_BG_PRESETS,
  DarkPalette,
  hexToRgba,
  isLightHexColor,
  LightPalette,
  type ThemePalette,
} from './colors';

interface ThemeContextValue {
  palette: ThemePalette;
  isDark: boolean;
}

const ThemeContext = createContext<ThemeContextValue>({
  palette: LightPalette,
  isDark: false,
});

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useSystemColorScheme();
  const themeMode = usePreferencesStore((s) => s.themeMode);
  const chatBgPreset = usePreferencesStore((s) => s.chatBgPreset);
  const bubbleColorPreset = usePreferencesStore((s) => s.bubbleColorPreset);
  const accentColorPreset = usePreferencesStore((s) => s.accentColorPreset);
  const chatTextTone = usePreferencesStore((s) => s.chatTextTone);

  const value = useMemo<ThemeContextValue>(() => {
    const resolvedScheme =
      themeMode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : themeMode;
    const isDark = resolvedScheme === 'dark';
    const base = isDark ? DarkPalette : LightPalette;
    const bgPreset = CHAT_BG_PRESETS.find((p) => p.id === chatBgPreset) ?? CHAT_BG_PRESETS[0];
    const bubblePreset =
      BUBBLE_COLOR_PRESETS.find((p) => p.id === bubbleColorPreset) ??
      BUBBLE_COLOR_PRESETS[0];
    const accentPreset =
      ACCENT_COLOR_PRESETS.find((p) => p.id === accentColorPreset) ??
      ACCENT_COLOR_PRESETS[0];

    const accent = isDark ? accentPreset.dark : accentPreset.light;
    const chatBackground = isDark ? bgPreset.dark : bgPreset.light;
    const bubbleSelf = isDark ? bubblePreset.dark : bubblePreset.light;
    const bubbleSelfIsLight = isLightHexColor(bubbleSelf);

    const bgIsLight =
      chatTextTone === 'dark'
        ? true
        : chatTextTone === 'light'
          ? false
          : isLightHexColor(chatBackground);

    return {
      isDark,
      palette: {
        ...base,
        accent,
        brandGreen: accent,
        brandBlue: accent,
        badgeBg: accent,
        headerBg: hexToRgba(base.surface, 0.86),
        chatBackground,
        chatHeaderBg: hexToRgba(chatBackground, 0.86),
        chatHeaderText: bgIsLight ? '#11181C' : '#FFFFFF',
        chatHeaderSubText: bgIsLight
          ? 'rgba(17, 24, 28, 0.72)'
          : 'rgba(255, 255, 255, 0.82)',
        chatOverlayText: bgIsLight
          ? 'rgba(17, 24, 28, 0.88)'
          : 'rgba(255, 255, 255, 0.94)',
        chatOverlayTextMuted: bgIsLight
          ? 'rgba(17, 24, 28, 0.65)'
          : 'rgba(255, 255, 255, 0.84)',
        bubbleSelf,
        bubbleSelfText: bubbleSelfIsLight ? '#11181C' : '#FFFFFF',
      },
    };
  }, [
    themeMode,
    systemScheme,
    chatBgPreset,
    bubbleColorPreset,
    accentColorPreset,
    chatTextTone,
  ]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme() {
  return useContext(ThemeContext);
}
