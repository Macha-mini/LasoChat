import { render } from '@testing-library/react-native';
import React from 'react';

import { StatusBadge } from '@/src/components/bluelines/StatusBadge';
import { AppThemeProvider } from '@/src/theme/ThemeContext';

describe('StatusBadge', () => {
  test.each([
    ['callme', '通話したい'],
    ['available', '話せる'],
    ['busy', '取り込み中'],
    ['offline', 'オフライン'],
    ['hidden', 'オフライン表示'],
  ] as const)('renders accessible label for %s', async (status, expectedLabel) => {
    const { getByLabelText } = await render(
      <AppThemeProvider>
        <StatusBadge status={status} />
      </AppThemeProvider>
    );
    expect(getByLabelText(expectedLabel)).toBeTruthy();
  });
});
