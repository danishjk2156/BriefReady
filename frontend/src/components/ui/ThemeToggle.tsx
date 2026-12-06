'use client';

import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/components/ui/ThemeProvider';
import { getButtonClasses, type ButtonSurface } from '@/components/ui/Button';

export interface ThemeToggleProps {
  className?: string;
  surface?: ButtonSurface;
  size?: 'sm' | 'md';
}

export function ThemeToggle({ className = '', surface = 'light', size = 'sm' }: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      className={getButtonClasses({ variant: 'icon', size, surface, className })}
    >
      {theme === 'dark' ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
}
