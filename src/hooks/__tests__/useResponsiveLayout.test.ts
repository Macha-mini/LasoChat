import {
  DESKTOP_BREAKPOINT,
  getResponsiveLayout,
  WIDE_DESKTOP_BREAKPOINT,
} from '@/src/hooks/useResponsiveLayout';

describe('getResponsiveLayout', () => {
  it('returns mobile layout below desktop breakpoint', () => {
    const layout = getResponsiveLayout(DESKTOP_BREAKPOINT - 1, 844);
    expect(layout.isDesktop).toBe(false);
    expect(layout.isWideDesktop).toBe(false);
  });

  it('returns 3-column desktop layout between breakpoints', () => {
    const layout = getResponsiveLayout(DESKTOP_BREAKPOINT, 800);
    expect(layout.isDesktop).toBe(true);
    expect(layout.isWideDesktop).toBe(false);
  });

  it('returns 4-column wide desktop layout at or above wide breakpoint', () => {
    const layout = getResponsiveLayout(WIDE_DESKTOP_BREAKPOINT, 900);
    expect(layout.isDesktop).toBe(true);
    expect(layout.isWideDesktop).toBe(true);
  });
});
