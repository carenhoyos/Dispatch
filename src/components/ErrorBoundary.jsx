import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-8 max-w-lg mx-auto my-12 rounded-3xl bg-white dark:bg-[#15181B] border border-[#E5E7EB] dark:border-zinc-800 text-center shadow-lg space-y-4">
          <div className="w-12 h-12 rounded-full bg-rose-50 text-[#FE1E2E] flex items-center justify-center mx-auto text-xl">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h3 className="text-base font-black text-[#1A1D20] dark:text-zinc-50">
            Hubo una inconsistencia temporal en esta sección
          </h3>
          <p className="text-xs text-[#717171] leading-relaxed">
            Se evitó la pantalla en blanco. Puedes reiniciar esta vista sin perder el estado de la conexión ni los datos de despacho.
          </p>
          {this.state.error && (
            <div className="p-2.5 rounded-xl bg-[#F8F9FA] dark:bg-zinc-900 border border-[#E5E7EB] dark:border-zinc-800 text-[11px] font-mono text-[#FE1E2E] truncate">
              {this.state.error.message || String(this.state.error)}
            </div>
          )}
          <button
            onClick={() => {
              this.setState({ hasError: false, error: null });
              if (this.props.onReset) this.props.onReset();
            }}
            className="px-5 py-2.5 rounded-xl bg-[#FE1E2E] hover:bg-[#D61826] text-white text-xs font-bold transition-all shadow-sm inline-flex items-center gap-2"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Recargar Sección</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}