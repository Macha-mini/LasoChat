import { Directory, File, Paths } from 'expo-file-system';
import * as Font from 'expo-font';
import { Platform } from 'react-native';

import {
  type FontPresetId,
  usePreferencesStore,
} from '@/src/store/preferencesStore';

export interface FontPreset {
  id: FontPresetId;
  label: string;
  desc: string;
  fontFamily?: string;
  url?: string;
  approxSizeLabel: string;
}

export const FONT_PRESETS: FontPreset[] = [
  {
    id: 'system',
    label: 'システム標準',
    desc: '端末の標準フォント（追加容量 0MB）',
    approxSizeLabel: '標準',
  },
  {
    id: 'm_plus_1p',
    label: 'M PLUS 1p',
    desc: 'すっきり読みやすいモダンなゴシック体',
    fontFamily: 'LasoFont_MPLUS1p',
    url: 'https://raw.githubusercontent.com/google/fonts/main/ofl/mplus1p/MPLUS1p-Regular.ttf',
    approxSizeLabel: '約 2.5 MB',
  },
  {
    id: 'zen_maru',
    label: 'Zen 丸ゴシック',
    desc: 'やさしく親しみやすい丸ゴシック体',
    fontFamily: 'LasoFont_ZenMaru',
    url: 'https://raw.githubusercontent.com/google/fonts/main/ofl/zenmarugothic/ZenMaruGothic-Regular.ttf',
    approxSizeLabel: '約 2.8 MB',
  },
  {
    id: 'shippori_mincho',
    label: 'しっぽり明朝',
    desc: '落ち着いた雰囲気の明朝体',
    fontFamily: 'LasoFont_ShipporiMincho',
    url: 'https://raw.githubusercontent.com/google/fonts/main/ofl/shipporimincho/ShipporiMincho-Regular.ttf',
    approxSizeLabel: '約 3.2 MB',
  },
  {
    id: 'kaisei_decol',
    label: '解星デコル',
    desc: 'やわらかな個性のあるデザイン書体',
    fontFamily: 'LasoFont_KaiseiDecol',
    url: 'https://raw.githubusercontent.com/google/fonts/main/ofl/kaiseidecol/KaiseiDecol-Regular.ttf',
    approxSizeLabel: '約 3.0 MB',
  },
];

export function getFontPreset(fontId: FontPresetId): FontPreset {
  return FONT_PRESETS.find((p) => p.id === fontId) ?? FONT_PRESETS[0];
}

function getLocalFontFile(fontId: FontPresetId): File {
  const dir = new Directory(Paths.document, 'fonts');
  if (!dir.exists) {
    dir.create({ intermediates: true });
  }
  return new File(dir, `${fontId}.ttf`);
}

export function isFontFileInstalledLocally(fontId: FontPresetId): boolean {
  if (fontId === 'system') return true;
  if (Platform.OS === 'web') {
    return usePreferencesStore.getState().installedFontIds.includes(fontId);
  }
  try {
    const dir = new Directory(Paths.document, 'fonts');
    if (!dir.exists) return false;
    const file = new File(dir, `${fontId}.ttf`);
    return file.exists;
  } catch {
    return false;
  }
}

export async function installAndLoadFont(fontId: FontPresetId): Promise<void> {
  const preset = getFontPreset(fontId);
  if (!preset.fontFamily || !preset.url) return;

  if (!Font.isLoaded(preset.fontFamily)) {
    if (Platform.OS === 'web') {
      await Font.loadAsync({ [preset.fontFamily]: preset.url });
    } else {
      const file = getLocalFontFile(fontId);
      if (!file.exists) {
        await File.downloadFileAsync(preset.url, file);
      }
      await Font.loadAsync({ [preset.fontFamily]: file.uri });
    }
  }

  usePreferencesStore.getState().markFontInstalled(fontId);
}

export async function ensureFontLoaded(fontId: FontPresetId): Promise<boolean> {
  const preset = getFontPreset(fontId);
  if (!preset.fontFamily || !preset.url) return true;
  if (Font.isLoaded(preset.fontFamily)) return true;

  try {
    if (Platform.OS === 'web') {
      await Font.loadAsync({ [preset.fontFamily]: preset.url });
      return true;
    }
    const dir = new Directory(Paths.document, 'fonts');
    if (!dir.exists) return false;
    const file = new File(dir, `${fontId}.ttf`);
    if (!file.exists) return false;
    await Font.loadAsync({ [preset.fontFamily]: file.uri });
    return true;
  } catch {
    return false;
  }
}

export async function uninstallFont(fontId: FontPresetId): Promise<void> {
  const preset = getFontPreset(fontId);
  if (fontId === 'system') return;

  if (preset.fontFamily) {
    try {
      await Font.unloadAsync(preset.fontFamily);
    } catch {
      // Ignore if not currently loaded
    }
  }

  if (Platform.OS !== 'web') {
    try {
      const dir = new Directory(Paths.document, 'fonts');
      if (dir.exists) {
        const file = new File(dir, `${fontId}.ttf`);
        if (file.exists) {
          file.delete();
        }
      }
    } catch {
      // Non-fatal
    }
  }

  usePreferencesStore.getState().markFontUninstalled(fontId);
}
