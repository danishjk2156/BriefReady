export function getSafeRedirectPath(nextParam: string | null | undefined, fallback = '/workspace'): string {
  if (!nextParam || typeof nextParam !== 'string') return fallback;
  const trimmed = nextParam.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return fallback;
  }
  return trimmed;
}
