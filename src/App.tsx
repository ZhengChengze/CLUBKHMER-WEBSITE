import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from './utils/api';
import { useTheme } from './hooks/useTheme';
import { useLanguage } from './hooks/useLanguage';
import { useRouter } from './hooks/useRouter';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomePage } from './components/HomePage';
import { StorePage } from './components/StorePage';
import { AdminPage } from './components/AdminPage';
import { ConnectModal } from './components/ConnectModal';
import { NewsModal } from './components/NewsModal';
import type {
  CartEntry,
  NewsArticle,
  PublicAdmin,
  ServerRecord,
  ServersApiResponse,
  StoreApiResponse,
} from './types';

export default function App() {
  const { theme, setTheme } = useTheme();
  const { lang, setLang } = useLanguage();
  const { route, navigate } = useRouter();

  const [servers, setServers] = useState<ServerRecord[]>([]);
  const [loadingServers, setLoadingServers] = useState(true);
  const [articles, setArticles] = useState<NewsArticle[]>([]);

  const [store, setStore] = useState<StoreApiResponse | null>(null);
  const [loadingStore, setLoadingStore] = useState(true);
  const [storeError, setStoreError] = useState<string | null>(null);
  const [cart, setCart] = useState<CartEntry[]>([]);

  const [connectOpen, setConnectOpen] = useState(false);
  const [selectedArticle, setSelectedArticle] = useState<NewsArticle | null>(null);

  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [currentAdmin, setCurrentAdmin] = useState<PublicAdmin | null>(null);

  const fetchServers = useCallback(async () => {
    try {
      const res = await apiRequest<ServersApiResponse>('/api/servers');
      setServers(res.servers);
    } catch {
      // retain previous snapshot
    } finally {
      setLoadingServers(false);
    }
  }, []);

  const fetchNews = useCallback(async () => {
    try {
      const res = await apiRequest<{ articles: NewsArticle[] }>('/api/news');
      setArticles(res.articles);
    } catch {
      // keep existing articles
    }
  }, []);

  const fetchStore = useCallback(async () => {
    setLoadingStore(true);
    setStoreError(null);
    try {
      const res = await apiRequest<StoreApiResponse>('/api/store');
      setStore(res);
    } catch (err) {
      setStoreError(err instanceof Error ? err.message : 'Could not load store catalog.');
    } finally {
      setLoadingStore(false);
    }
  }, []);

  useEffect(() => {
    fetchServers();
    fetchNews();
    fetchStore();
    const timer = window.setInterval(fetchServers, 15_000);
    return () => window.clearInterval(timer);
  }, [fetchServers, fetchNews, fetchStore]);

  const handlePublicDataChanged = useCallback(() => {
    fetchServers();
    fetchNews();
    fetchStore();
  }, [fetchServers, fetchNews, fetchStore]);

  const handleAuthSuccess = (token: string, admin: PublicAdmin) => {
    setAdminToken(token);
    setCurrentAdmin(admin);
  };

  const handleLogout = async () => {
    const tokenToRevoke = adminToken;
    setAdminToken(null);
    setCurrentAdmin(null);
    if (tokenToRevoke) {
      try {
        await apiRequest('/api/auth/logout', { method: 'POST', token: tokenToRevoke });
      } catch {
        // ignore network errors during logout
      }
    }
  };

  const primaryServer = servers[0];
  const cartCount = cart.reduce((sum, entry) => sum + entry.quantity, 0);

  if (route === 'admin') {
    return (
      <AdminPage
        token={adminToken}
        currentAdmin={currentAdmin}
        server={primaryServer}
        theme={theme}
        lang={lang}
        onSetTheme={setTheme}
        onSetLang={setLang}
        onAuthSuccess={handleAuthSuccess}
        onLogout={handleLogout}
        onBackHome={() => navigate('home')}
        onPublicDataChanged={handlePublicDataChanged}
      />
    );
  }

  return (
    <div className="min-h-screen bg-white text-slate-900 dark:bg-[#0B1218] dark:text-slate-100">
      <Navbar
        route={route}
        cartCount={cartCount}
        theme={theme}
        lang={lang}
        onSetTheme={setTheme}
        onSetLang={setLang}
        onNavigate={navigate}
        onOpenConnect={() => setConnectOpen(true)}
      />

      {route === 'store' ? (
        <StorePage
          lang={lang}
          store={store}
          loading={loadingStore}
          error={storeError}
          cart={cart}
          onUpdateCart={setCart}
          onBackHome={() => navigate('home')}
          onRetry={fetchStore}
        />
      ) : (
        <HomePage
          lang={lang}
          server={primaryServer}
          articles={articles}
          loading={loadingServers}
          onOpenConnect={() => setConnectOpen(true)}
          onSelectArticle={setSelectedArticle}
          onNavigateStore={() => navigate('store')}
        />
      )}

      <Footer lang={lang} serverAddress={primaryServer?.address} onNavigate={navigate} />

      <ConnectModal
        lang={lang}
        open={connectOpen}
        server={primaryServer}
        onClose={() => setConnectOpen(false)}
      />

      <NewsModal
        lang={lang}
        article={selectedArticle}
        onClose={() => setSelectedArticle(null)}
      />
    </div>
  );
}
