import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  message: string
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'خطای نامشخص' }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('UI error:', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="grid min-h-screen place-items-center bg-[#f6f7fb] p-6" dir="rtl">
          <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <h1 className="text-lg font-bold text-slate-800">خطای غیرمنتظره</h1>
            <p className="mt-2 text-[13px] text-slate-500">
              مشکلی در نمایش صفحه رخ داد. لطفاً صفحه را تازه‌سازی کنید یا دوباره وارد شوید.
            </p>
            {this.state.message ? (
              <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-400">{this.state.message}</p>
            ) : null}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-xl bg-brand-600 px-4 py-2 text-[13px] font-medium text-white hover:bg-brand-700"
            >
              تازه‌سازی صفحه
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}