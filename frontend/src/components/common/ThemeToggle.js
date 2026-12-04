import React, { useEffect, useState } from 'react';
import { Sun, Moon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

const ThemeToggle = ({ className = '' }) => {
  const { t } = useTranslation();
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'light');

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('theme', theme);
  }, [theme]);

  const toggle = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

  return (
    <button
      aria-label={t('app.theme.toggle', { defaultValue: 'Toggle theme' })}
      onClick={toggle}
      className={`p-1.5 rounded hover:bg-gray-100 dark:hover:bg-gray-700 ${className}`}
      title={theme === 'dark'
        ? t('app.theme.switchToLight', { defaultValue: 'Switch to light mode' })
        : t('app.theme.switchToDark', { defaultValue: 'Switch to dark mode' })}
    >
      {theme === 'dark' ? (
        <Sun size={18} className="text-gray-600 dark:text-gray-200" />
      ) : (
        <Moon size={18} className="text-gray-600" />
      )}
    </button>
  );
};

export default ThemeToggle;

