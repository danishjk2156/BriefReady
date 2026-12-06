'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { AppHeader } from '@/components/ui/AppHeader';
import { PageScrollProgress } from '@/components/ui/PageScrollProgress';

const OWN_CHROME_ROUTES = ['/'];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '/';
  const hasOwnChrome = OWN_CHROME_ROUTES.includes(pathname) || pathname.startsWith('/workspace');
  const isClientRoute = pathname.startsWith('/c/');

  return (
    <div className="flex min-h-screen flex-col">
      <PageScrollProgress />
      {hasOwnChrome ? null : <AppHeader variant={isClientRoute ? 'client' : 'workspace'} />}
      <main className="flex-1">{children}</main>
    </div>
  );
}
