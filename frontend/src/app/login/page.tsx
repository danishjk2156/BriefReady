'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, LogIn } from 'lucide-react';
import { useAuth } from '@/components/auth/AuthProvider';
import { BrandMark } from '@/components/ui/BrandMark';
import { useToast } from '@/components/ui/Toast';
import { ApiError } from '@/lib/apiClient';
import { getSafeRedirectPath } from '@/lib/safeRedirect';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();
  const { showToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const nextPath = getSafeRedirectPath(searchParams.get('next'));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!email.trim() || !password) {
      setErrorMsg('Please enter your email and password.');
      return;
    }
    setIsSubmitting(true);
    try {
      await login(email.trim(), password);
      showToast('Signed in successfully.', 'success');
      router.replace(nextPath);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'Could not sign in.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-canvas)] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--bg-surface)] p-6 shadow-xl">
        <div className="mb-5 flex items-center justify-between">
          <Link href="/" aria-label="BriefReady Home">
            <BrandMark />
          </Link>
          <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
            Sign in
          </span>
        </div>

        <h1 className="font-editorial text-2xl font-medium text-[var(--text-primary)]">
          Sign in to BriefReady
        </h1>
        <p className="mt-1 font-sans text-xs text-[var(--text-secondary)]">
          Access your saved briefs and shared team workspaces across devices.
        </p>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-3.5">
          <div>
            <label htmlFor="login-email" className="mb-1 block font-sans text-xs font-medium text-[var(--text-secondary)]">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@studio.com"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg-canvas)] px-3 py-2 font-sans text-sm text-[var(--text-primary)] focus:border-[var(--brand)] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="mb-1 block font-sans text-xs font-medium text-[var(--text-secondary)]">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--bg-canvas)] px-3 py-2 font-sans text-sm text-[var(--text-primary)] focus:border-[var(--brand)] focus:outline-none"
            />
          </div>

          {errorMsg ? (
            <p role="alert" className="rounded-lg bg-[var(--danger-soft)] px-3 py-2 font-sans text-xs text-[var(--danger)]">
              {errorMsg}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--brand)] px-4 py-2.5 font-sans text-sm font-semibold text-[var(--on-brand)] transition-colors hover:bg-[var(--brand-hover)] disabled:opacity-60"
          >
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <LogIn className="h-4 w-4" aria-hidden="true" />}
            <span>{isSubmitting ? 'Signing in…' : 'Sign in'}</span>
          </button>
        </form>

        <p className="mt-4 text-center font-sans text-xs text-[var(--text-muted)]">
          Need an account?{' '}
          <Link
            href={nextPath !== '/workspace' ? `/register?next=${encodeURIComponent(nextPath)}` : '/register'}
            className="font-medium text-[var(--brand)] hover:underline"
          >
            Create account
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg-canvas)]" />}>
      <LoginForm />
    </Suspense>
  );
}
