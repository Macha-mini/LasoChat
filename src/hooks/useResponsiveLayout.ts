import { useWindowDimensions } from 'react-native';

export const DESKTOP_BREAKPOINT = 900;
export const WIDE_DESKTOP_BREAKPOINT = 1200;

export function getResponsiveLayout(width: number, height: number) {
  return {
    width,
    height,
    isDesktop: width >= DESKTOP_BREAKPOINT,
    isWideDesktop: width >= WIDE_DESKTOP_BREAKPOINT,
  };
}

export function useResponsiveLayout() {
  const { width, height } = useWindowDimensions();
  return getResponsiveLayout(width, height);
}
