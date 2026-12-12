import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useGlobalSearchParams, useSegments } from 'expo-router';

import { useResponsiveLayout } from '@/src/hooks/useResponsiveLayout';

export type ActiveDesktopRoom =
  | { kind: 'dm'; convoId: string; title?: string; memberCount?: string; roomId: string }
  | { kind: 'spaces'; did: string; title?: string; roomId: string }
  | { kind: 'feed'; uri: string; title?: string; roomId: string }
  | { kind: 'hashtag'; tag: string; roomId: string }
  | { kind: 'search'; query: string; roomId: string };

interface DesktopShellContextValue {
  isDesktop: boolean;
  isWideDesktop: boolean;
  infoPanelOpen: boolean;
  setInfoPanelOpen: (open: boolean) => void;
  toggleInfoPanel: () => void;
  activeRoom: ActiveDesktopRoom | null;
}

const DesktopShellContext = createContext<DesktopShellContextValue>({
  isDesktop: false,
  isWideDesktop: false,
  infoPanelOpen: false,
  setInfoPanelOpen: () => undefined,
  toggleInfoPanel: () => undefined,
  activeRoom: null,
});

function safeDecode(value: string | undefined): string {
  if (!value) return '';
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function DesktopShellProvider({ children }: { children: React.ReactNode }) {
  const { isDesktop, isWideDesktop } = useResponsiveLayout();
  const [infoPanelOverride, setInfoPanelOverride] = useState<boolean | null>(null);
  const segments = useSegments();
  const params = useGlobalSearchParams<{
    convoId?: string;
    did?: string;
    uri?: string;
    tag?: string;
    q?: string;
    title?: string;
    memberCount?: string;
  }>();

  const infoPanelOpen = infoPanelOverride ?? isWideDesktop;

  const setInfoPanelOpen = useCallback((open: boolean) => {
    setInfoPanelOverride(open);
  }, []);

  const toggleInfoPanel = useCallback(() => {
    setInfoPanelOverride((prev) => !(prev ?? isWideDesktop));
  }, [isWideDesktop]);

  const activeRoom = useMemo<ActiveDesktopRoom | null>(() => {
    if (segments[0] !== 'room') return null;
    const sub = segments[1];
    if (sub === 'dm' && segments[2] !== 'info' && params.convoId) {
      return {
        kind: 'dm',
        convoId: params.convoId,
        title: params.title,
        memberCount: params.memberCount,
        roomId: `dm:${params.convoId}`,
      };
    }
    if (sub === 'bluelines-chat' && params.did) {
      const peerDid = safeDecode(params.did);
      return {
        kind: 'spaces',
        did: peerDid,
        title: params.title,
        roomId: `spaces:${peerDid}`,
      };
    }
    if (sub === 'feed' && params.uri) {
      const feedUri = safeDecode(params.uri);
      return {
        kind: 'feed',
        uri: feedUri,
        title: params.title,
        roomId: `feed:${feedUri}`,
      };
    }
    if (sub === 'hashtag' && params.tag) {
      const tag = safeDecode(params.tag);
      return {
        kind: 'hashtag',
        tag,
        roomId: `hashtag:${tag}`,
      };
    }
    if (sub === 'search' && params.q) {
      const q = safeDecode(params.q);
      return {
        kind: 'search',
        query: q,
        roomId: `search:${q}`,
      };
    }
    return null;
  }, [segments, params]);

  const value = useMemo<DesktopShellContextValue>(
    () => ({
      isDesktop,
      isWideDesktop,
      infoPanelOpen,
      setInfoPanelOpen,
      toggleInfoPanel,
      activeRoom,
    }),
    [isDesktop, isWideDesktop, infoPanelOpen, setInfoPanelOpen, toggleInfoPanel, activeRoom]
  );

  return (
    <DesktopShellContext.Provider value={value}>
      {children}
    </DesktopShellContext.Provider>
  );
}

export function useDesktopShell() {
  return useContext(DesktopShellContext);
}
