import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('[NutriScan ErrorBoundary]', error);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleClearCache = () => {
    try {
      localStorage.removeItem('nutriscan_off_cache_v1');
      localStorage.removeItem('nutriscan_usda_cache_v1');
    } catch {
      // Ignore storage failures
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="min-h-dvh bg-[#07090d] text-zinc-50 flex items-center justify-center p-6">
        <div className="w-full max-w-sm rounded-3xl bg-[#111319] border border-white/10 p-6 text-center space-y-4 shadow-2xl">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6 text-amber-400" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight">Something went wrong</h1>
            <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
              Your logged food and progress are safely stored offline. Tap below to reload NutriScan AI.
            </p>
            {this.state.message && (
              <p className="text-[10px] text-zinc-500 mt-2 break-words bg-zinc-900/80 rounded-xl p-2 border border-zinc-800">
                {this.state.message}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full h-11 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reload App
            </button>
            <button
              type="button"
              onClick={this.handleClearCache}
              className="w-full h-10 rounded-2xl bg-zinc-900 border border-zinc-800 text-zinc-300 font-medium text-xs cursor-pointer"
            >
              Clear API Cache & Reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}
