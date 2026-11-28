import { Component, type ErrorInfo, type ReactNode } from 'react';
import { t } from '../../services/strings';

interface Props {
  children: ReactNode;
  onReloadSave: () => void;
  onReturnLobby: () => void;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Unexpected rendering error' };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Handled gracefully via recovery dialog
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-screen w-screen items-center justify-center bg-[#F6F5F1] p-6 text-stone-900">
          <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 shadow-xl">
            <h1 className="text-lg font-bold text-stone-900">{t('error.recoveryTitle')}</h1>
            <p className="mt-2 text-xs leading-relaxed text-stone-600">
              {t('error.recoveryBody')}
            </p>
            {this.state.message && (
              <div className="mt-3 rounded-lg bg-rose-50 p-2.5 font-mono text-[11px] text-rose-700">
                {this.state.message}
              </div>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, message: '' });
                  this.props.onReturnLobby();
                }}
                className="rounded-xl border border-stone-200 bg-stone-100 px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-200"
              >
                {t('error.returnLobby')}
              </button>
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, message: '' });
                  this.props.onReloadSave();
                }}
                className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800"
              >
                {t('error.reloadSave')}
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
