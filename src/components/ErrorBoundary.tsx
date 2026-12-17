import React from 'react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error?.message || 'Error inesperado en la interfaz' };
  }

  componentDidCatch(error: Error) {
    console.error('La Ceiba POS ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6">
          <div className="glass-panel bg-white/95 rounded-3xl p-6 max-w-md w-full text-center space-y-4">
            <h2 className="text-lg font-extrabold text-emerald-950">Ocurrió un inconveniente temporal</h2>
            <p className="text-xs text-emerald-800/80 bg-rose-500/10 text-rose-800 p-3 rounded-2xl font-mono break-words">
              {this.state.errorMessage}
            </p>
            <button
              onClick={() => {
                this.setState({ hasError: false, errorMessage: '' });
              }}
              className="px-5 py-2.5 rounded-2xl glass-emerald text-white text-sm font-extrabold cursor-pointer"
            >
              Continuar sin perder datos
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
