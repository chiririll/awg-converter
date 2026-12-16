import { useEffect, useState } from 'react';

type Theme = 'auto' | 'light' | 'dark';
const nextTheme: Record<Theme, Theme> = { auto: 'light', light: 'dark', dark: 'auto' };

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>('auto');
  const label = `Theme: ${theme}. Switch to ${nextTheme[theme]}.`;

  useEffect(() => {
    if (theme === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
  }, [theme]);

  return (
    <button className="key-button theme-toggle" type="button" aria-label={label} title={label} onClick={() => setTheme(nextTheme[theme])}>
      {theme === 'auto' ? 'A' : (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {theme === 'light' ? (
            <>
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42m0-14.14-1.42 1.42m-11.3 11.3-1.42 1.42" />
            </>
          ) : (
            <path d="M21 12.8A9 9 0 0 1 11.2 3 9 9 0 1 0 21 12.8Z" />
          )}
        </svg>
      )}
    </button>
  );
}
