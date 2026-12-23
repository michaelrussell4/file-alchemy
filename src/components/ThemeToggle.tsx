import { useEffect, useState } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import {
  applyColorScheme,
  readColorScheme,
  resolveEffectiveTheme,
  type ColorSchemePreference,
} from '../utils/theme';

export function ThemeToggle() {
  const [pref, setPref] = useState<ColorSchemePreference>(() => readColorScheme());
  const [effective, setEffective] = useState<'light' | 'dark'>(() => resolveEffectiveTheme(readColorScheme()));

  useEffect(() => {
    applyColorScheme(pref);
    setEffective(resolveEffectiveTheme(pref));
  }, [pref]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      if (pref === 'light dark') {
        setEffective(mq.matches ? 'dark' : 'light');
      }
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [pref]);

  const cycle = () => {
    setPref((cur) => {
      if (cur === 'light dark') return effective === 'dark' ? 'light' : 'dark';
      if (cur === 'light') return 'dark';
      return 'light dark';
    });
  };

  const label =
    pref === 'light dark'
      ? `Theme: System (${effective})`
      : pref === 'dark'
        ? 'Theme: Dark'
        : 'Theme: Light';

  return (
    <button
      type="button"
      onClick={cycle}
      title={`${label} — click to cycle`}
      aria-label={label}
      className="lab-btn-ghost inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
    >
      {pref === 'light dark' ? (
        <Monitor className="w-3.5 h-3.5 text-[#14B8A6]" />
      ) : pref === 'dark' ? (
        <Moon className="w-3.5 h-3.5 text-[#818CF8]" />
      ) : (
        <Sun className="w-3.5 h-3.5 text-[#F97316]" />
      )}
      <span className="hidden sm:inline font-medium">
        {pref === 'light dark' ? 'Auto' : pref === 'dark' ? 'Dark' : 'Light'}
      </span>
    </button>
  );
}
