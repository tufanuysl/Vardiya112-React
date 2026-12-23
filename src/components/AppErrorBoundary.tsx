import React from 'react';

interface State {
  error: Error | null;
  copied: boolean;
}

/**
 * Beklenmeyen bir hatada boş ekran yerine açıklama ve yeniden başlatma düğmesi gösterir.
 * Uygulama stillerine güvenmez; hata, stil yüklenmeden de oluşabilir.
 */
export class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { error: null, copied: false };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    console.error('Uygulama hatası:', error, info.componentStack);
  }

  private copy = async () => {
    const { error } = this.state;
    try {
      await navigator.clipboard.writeText(
        `Vardiya 112 hatası\n${new Date().toLocaleString('tr-TR')}\n${error?.message}\n${(error?.stack || '').slice(0, 1500)}`
      );
      this.setState({ copied: true });
    } catch {
      // Pano kapalı olabilir; mesaj zaten ekranda yazıyor.
    }
  };

  render() {
    const { error, copied } = this.state;
    if (!error) return this.props.children;
    const light = document.documentElement.getAttribute('data-theme') === 'light';
    const button: React.CSSProperties = {
      minHeight: 48,
      width: '100%',
      borderRadius: 99,
      font: 'inherit',
      fontSize: 15,
      fontWeight: 700,
      cursor: 'pointer',
    };
    return (
      <div
        role="alert"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 999,
          overflow: 'auto',
          display: 'grid',
          placeItems: 'center',
          padding: 24,
          textAlign: 'center',
          background: light ? '#F8FAFC' : '#090D16',
          color: light ? '#0F172A' : '#F1F5F9',
          fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
        }}
      >
        <div style={{ width: '100%', maxWidth: 320 }}>
          <svg viewBox="0 0 220 60" width="220" style={{ display: 'block', margin: '0 auto' }} fill="none" stroke="#E11D48" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 34h56l8-9 8 18 10-36 11 48 9-31 7 10h12" />
            <path d="M142 34h74" opacity=".35" strokeDasharray="2 12" />
          </svg>
          <h1 style={{ fontSize: 24, lineHeight: 1.2, fontWeight: 800, margin: '20px 0 10px' }}>
            Uygulama beklenmedik şekilde durdu
          </h1>
          <p style={{ fontSize: 15, lineHeight: 1.55, margin: '0 0 24px', color: light ? '#475569' : '#CBD5E1' }}>
            Kayıtlı nöbetlerin ve ayarların silinmedi. Yeniden başlatınca kaldığın yerden devam edebilirsin.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{ ...button, border: 0, background: '#E11D48', color: '#fff' }}
          >
            Yeniden başlat
          </button>
          <button
            type="button"
            onClick={() => void this.copy()}
            style={{ ...button, marginTop: 10, background: 'transparent', color: 'inherit', border: `1px solid ${light ? '#CBD5E1' : '#334155'}` }}
          >
            {copied ? 'Kopyalandı' : 'Hata bilgisini kopyala'}
          </button>
          <p style={{ fontSize: 12, margin: '18px 0 0', overflowWrap: 'anywhere', color: light ? '#64748B' : '#94A3B8' }}>
            {error.message.slice(0, 160)}
          </p>
        </div>
      </div>
    );
  }
}
