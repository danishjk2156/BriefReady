'use client';

import React from 'react';

interface WebGLErrorBoundaryProps {
  fallback: React.ReactNode;
  onError?: () => void;
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
}

/** Catches WebGL / Three.js context or shader runtime errors and swaps cleanly to a 3D CSS fallback. */
export class WebGLErrorBoundary extends React.Component<WebGLErrorBoundaryProps, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch() {
    this.props.onError?.();
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}
