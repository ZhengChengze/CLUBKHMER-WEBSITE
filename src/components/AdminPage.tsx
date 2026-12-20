import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  FileJson,
  Gamepad2,
  LayoutDashboard,
  LogOut,
  Moon,
  Newspaper,
  Pencil,
  Plus,
  Server,
  Shield,
  ShoppingBag,
  Sun,
  Trash2,
  Users,
} from 'lucide-react';
import type { LanguageCode } from '../hooks/useLanguage';
import type { ThemeMode } from '../hooks/useTheme';
import { getTranslations } from '../i18n/translations';
import type {
  AdminRole,
  AuthStatusResponse,
  GameMode,
  NewsArticle,
  OrderStatus,
  PaymentMethod,
  PublicAdmin,
  ServerRecord,
  ServerScope,
  StoreFileResponse,
  StoreOrder,
} from '../types';
import { apiRequest } from '../utils/api';
import { formatArticleDate, formatUsd } from '../utils/storeLogic';
import { ClubKhmerIcon } from './BrandMark';
import { LanguageToggle } from './LanguageToggle';

type AdminTab = 'overview' | 'modes' | 'news' | 'accounts' | 'store' | 'servers';

interface AdminPageProps {
  token: string | null;
  currentAdmin: PublicAdmin | null;
  server: ServerRecord | undefined;
  theme: ThemeMode;
  lang: LanguageCode;
  onSetTheme: (theme: ThemeMode) => void;
  onSetLang: (lang: LanguageCode) => void;
  onAuthSuccess: (token: string, admin: PublicAdmin) => void;
  onLogout: () => void;
  onBackHome: () => void;
  onPublicDataChanged: () => void;
}

export function AdminPage({
  token,
  currentAdmin,
  server,
  theme,
  lang,
  onSetTheme,
  onSetLang,
  onAuthSuccess,
  onLogout,
  onBackHome,
  onPublicDataChanged,
}: AdminPageProps) {
  const t = getTranslations(lang);
  const at = t.admin;
  const st = t.store;

  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Setup & Login fields
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Console state
  const [tab, setTab] = useState<AdminTab>('overview');
  const [bannerMsg, setBannerMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [modesList, setModesList] = useState<GameMode[]>([]);
  const [newsList, setNewsList] = useState<NewsArticle[]>([]);
  const [adminsList, setAdminsList] = useState<PublicAdmin[]>([]);
  const [ordersList, setOrdersList] = useState<StoreOrder[]>([]);
  const [storeFile, setStoreFile] = useState<StoreFileResponse | null>(null);
  const [storeDraftRaw, setStoreDraftRaw] = useState('');

  // Game Mode form state
  const [editingModeId, setEditingModeId] = useState<string | null>(null);
  const [modeName, setModeName] = useState('');
  const [modeCategory, setModeCategory] = useState('Survival');
  const [modeVersion, setModeVersion] = useState('1.21.4');
  const [modeMaxPlayers, setModeMaxPlayers] = useState('100');
  const [modeDescription, setModeDescription] = useState('');

  // News form state
  const [editingNewsId, setEditingNewsId] = useState<string | null>(null);
  const [newsTitle, setNewsTitle] = useState('');
  const [newsServer, setNewsServer] = useState<ServerScope>('CLUBKHMER');
  const [newsCategory, setNewsCategory] = useState('Update');
  const [newsSummary, setNewsSummary] = useState('');
  const [newsContent, setNewsContent] = useState('');
  const [newsPinned, setNewsPinned] = useState(false);
  const [newsPublished, setNewsPublished] = useState(true);

  // New Admin form state
  const [newAdminUsername, setNewAdminUsername] = useState('');
  const [newAdminDisplay, setNewAdminDisplay] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<AdminRole>('editor');
  const [newAdminPassword, setNewAdminPassword] = useState('');

  // Reset password inline state
  const [resetTargetId, setResetTargetId] = useState<string | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState('');

  // Server IP & settings form state
  const [serverAddress, setServerAddress] = useState('');
  const [serverBedrockPort, setServerBedrockPort] = useState('19132');
  const [serverVersion, setServerVersion] = useState('');
  const [serverTagline, setServerTagline] = useState('');
  const [serverBusy, setServerBusy] = useState(false);

  useEffect(() => {
    if (server) {
      setServerAddress(server.address);
      setServerBedrockPort(String(server.bedrockPort));
      setServerVersion(server.version);
      setServerTagline(server.tagline);
    }
  }, [server?.id, server?.address, server?.bedrockPort, server?.version, server?.tagline]);

  const showNotice = useCallback((kind: 'ok' | 'err', text: string) => {
    setBannerMsg({ kind, text });
    window.setTimeout(() => {
      setBannerMsg((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const loadAuthStatus = useCallback(async () => {
    setAuthLoading(true);
    try {
      const status = await apiRequest<AuthStatusResponse>('/api/auth/status');
      setAuthStatus(status);
    } catch {
      setAuthError(at.authReachError);
    } finally {
      setAuthLoading(false);
    }
  }, [at.authReachError]);

  const loadAdminWorkspace = useCallback(async () => {
    if (!token) return;
    try {
      const [modesRes, newsRes, accountsRes, ordersRes, fileRes] = await Promise.all([
        apiRequest<{ modes: GameMode[] }>('/api/admin/modes', { token }),
        apiRequest<{ articles: NewsArticle[] }>('/api/admin/news', { token }),
        apiRequest<{ admins: PublicAdmin[] }>('/api/admin/accounts', { token }),
        apiRequest<{ orders: StoreOrder[] }>('/api/admin/orders', { token }),
        apiRequest<StoreFileResponse>('/api/admin/store-file', { token }),
      ]);
      setModesList(modesRes.modes);
      setNewsList(newsRes.articles);
      setAdminsList(accountsRes.admins);
      setOrdersList(ordersRes.orders);
      setStoreFile(fileRes);
      setStoreDraftRaw(fileRes.raw);
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Failed to load admin data.');
    }
  }, [token, showNotice]);

  useEffect(() => {
    loadAuthStatus();
  }, [loadAuthStatus]);

  useEffect(() => {
    if (token && currentAdmin) {
      loadAdminWorkspace();
    }
  }, [token, currentAdmin, loadAdminWorkspace]);

  const handleFirstRunSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (password !== confirmPassword) {
      setAuthError(at.passwordsMismatch);
      return;
    }
    setAuthBusy(true);
    try {
      const res = await apiRequest<{ token: string; admin: PublicAdmin }>('/api/auth/setup', {
        method: 'POST',
        body: { username, displayName, password },
      });
      setPassword('');
      setConfirmPassword('');
      onAuthSuccess(res.token, res.admin);
      await loadAuthStatus();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Setup failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await apiRequest<{ token: string; admin: PublicAdmin }>('/api/auth/login', {
        method: 'POST',
        body: { username, password },
      });
      setPassword('');
      onAuthSuccess(res.token, res.admin);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  // ── Game Modes CRUD ─────────────────────────────────────────────────────
  const resetModeForm = () => {
    setEditingModeId(null);
    setModeName('');
    setModeCategory('Survival');
    setModeVersion(server?.version || '1.21.4');
    setModeMaxPlayers('100');
    setModeDescription('');
  };

  const startEditMode = (mode: GameMode) => {
    setEditingModeId(mode.id);
    setModeName(mode.name);
    setModeCategory(mode.category);
    setModeVersion(mode.version);
    setModeMaxPlayers(String(mode.maxPlayers));
    setModeDescription(mode.description);
    setTab('modes');
  };

  const handleSaveMode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const parsedMax = Number(modeMaxPlayers);
    if (!Number.isInteger(parsedMax) || parsedMax < 1 || parsedMax > 5000) {
      showNotice('err', 'Max players must be a whole number between 1 and 5000.');
      return;
    }
    try {
      const payload = {
        name: modeName,
        category: modeCategory,
        version: modeVersion,
        maxPlayers: parsedMax,
        description: modeDescription,
      };
      if (editingModeId) {
        await apiRequest(`/api/admin/modes/${editingModeId}`, {
          method: 'PUT',
          token,
          body: payload,
        });
        showNotice('ok', at.notices.modeUpdated);
      } else {
        await apiRequest('/api/admin/modes', {
          method: 'POST',
          token,
          body: payload,
        });
        showNotice('ok', at.notices.modeCreated);
      }
      resetModeForm();
      await loadAdminWorkspace();
      onPublicDataChanged();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Unable to save game mode.');
    }
  };

  const handleDeleteMode = async (id: string) => {
    if (!token) return;
    try {
      await apiRequest(`/api/admin/modes/${id}`, { method: 'DELETE', token });
      if (editingModeId === id) resetModeForm();
      showNotice('ok', at.notices.modeDeleted);
      await loadAdminWorkspace();
      onPublicDataChanged();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Unable to delete game mode.');
    }
  };

  // ── News CRUD ───────────────────────────────────────────────────────────
  const resetNewsForm = () => {
    setEditingNewsId(null);
    setNewsTitle('');
    setNewsServer('CLUBKHMER');
    setNewsCategory('Update');
    setNewsSummary('');
    setNewsContent('');
    setNewsPinned(false);
    setNewsPublished(true);
  };

  const startEditNews = (article: NewsArticle) => {
    setEditingNewsId(article.id);
    setNewsTitle(article.title);
    setNewsServer('CLUBKHMER');
    setNewsCategory(article.category);
    setNewsSummary(article.summary);
    setNewsContent(article.content);
    setNewsPinned(article.pinned);
    setNewsPublished(article.published);
    setTab('news');
  };

  const handleSaveNews = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    try {
      const payload = {
        title: newsTitle,
        server: newsServer,
        category: newsCategory,
        author: currentAdmin?.displayName || 'Server Staff',
        summary: newsSummary,
        content: newsContent,
        pinned: newsPinned,
        published: newsPublished,
      };
      if (editingNewsId) {
        await apiRequest(`/api/admin/news/${editingNewsId}`, {
          method: 'PUT',
          token,
          body: payload,
        });
        showNotice('ok', at.notices.newsUpdated);
      } else {
        await apiRequest('/api/admin/news', {
          method: 'POST',
          token,
          body: payload,
        });
        showNotice('ok', at.notices.newsPublished);
      }
      resetNewsForm();
      await loadAdminWorkspace();
      onPublicDataChanged();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Unable to save news article.');
    }
  };

  const handleDeleteNews = async (id: string) => {
    if (!token) return;
    try {
      await apiRequest(`/api/admin/news/${id}`, { method: 'DELETE', token });
      if (editingNewsId === id) resetNewsForm();
      showNotice('ok', at.notices.newsDeleted);
      await loadAdminWorkspace();
      onPublicDataChanged();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Unable to delete news article.');
    }
  };

  // ── Admin Accounts CRUD ─────────────────────────────────────────────────
  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    try {
      await apiRequest('/api/admin/accounts', {
        method: 'POST',
        token,
        body: {
          username: newAdminUsername,
          displayName: newAdminDisplay,
          role: newAdminRole,
          password: newAdminPassword,
        },
      });
      setNewAdminUsername('');
      setNewAdminDisplay('');
      setNewAdminPassword('');
      setNewAdminRole('editor');
      showNotice('ok', at.notices.adminCreated);
      await loadAdminWorkspace();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Unable to create admin account.');
    }
  };

  const handleToggleAdminActive = async (target: PublicAdmin) => {
    if (!token) return;
    try {
      await apiRequest(`/api/admin/accounts/${target.id}`, {
        method: 'PATCH',
        token,
        body: { active: !target.active },
      });
      showNotice('ok', at.notices.adminToggled(target.username, target.active));
      await loadAdminWorkspace();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Unable to update admin status.');
    }
  };

  const handleResetAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !resetTargetId) return;
    try {
      await apiRequest(`/api/admin/accounts/${resetTargetId}`, {
        method: 'PATCH',
        token,
        body: { newPassword: resetPasswordValue },
      });
      setResetTargetId(null);
      setResetPasswordValue('');
      showNotice('ok', at.notices.adminPasswordUpdated);
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Unable to reset password.');
    }
  };

  const handleDeleteAdmin = async (target: PublicAdmin) => {
    if (!token) return;
    try {
      await apiRequest(`/api/admin/accounts/${target.id}`, {
        method: 'DELETE',
        token,
      });
      showNotice('ok', at.notices.adminDeleted(target.username));
      await loadAdminWorkspace();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Unable to delete admin account.');
    }
  };

  // ── Orders & Store File ─────────────────────────────────────────────────
  const handleOrderStatus = async (orderId: string, status: OrderStatus) => {
    if (!token) return;
    try {
      await apiRequest(`/api/admin/orders/${orderId}`, {
        method: 'PATCH',
        token,
        body: { status },
      });
      showNotice('ok', at.notices.orderUpdated(orderId));
      await loadAdminWorkspace();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Unable to update order.');
    }
  };

  const handleSaveStoreFile = async (rawToSave: string) => {
    if (!token) return;
    try {
      const res = await apiRequest<{
        comingSoon: boolean;
        itemCount: number;
      }>('/api/admin/store-file', {
        method: 'PUT',
        token,
        body: { raw: rawToSave },
      });
      showNotice(
        'ok',
        res.comingSoon ? at.notices.storeEmptySaved : at.notices.storeActiveSaved(res.itemCount)
      );
      await loadAdminWorkspace();
      onPublicDataChanged();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Unable to save store file.');
    }
  };

  // ── Server IP & Maintenance Controls ────────────────────────────────────
  const handleSaveServerConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !server) return;
    const parsedPort = Number(serverBedrockPort);
    if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
      showNotice('err', 'Bedrock port must be between 1 and 65535.');
      return;
    }
    setServerBusy(true);
    try {
      await apiRequest(`/api/admin/servers/${server.id}`, {
        method: 'PATCH',
        token,
        body: {
          address: serverAddress.trim(),
          bedrockPort: parsedPort,
          version: serverVersion.trim(),
          tagline: serverTagline.trim(),
        },
      });
      showNotice('ok', at.notices.serverSaved);
      onPublicDataChanged();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Unable to save server settings.');
    } finally {
      setServerBusy(false);
    }
  };

  const handleToggleServerStatus = async () => {
    if (!token || !server) return;
    try {
      const nextStatus = server.status === 'maintenance' ? 'online' : 'maintenance';
      await apiRequest(`/api/admin/servers/${server.id}`, {
        method: 'PATCH',
        token,
        body: { status: nextStatus },
      });
      showNotice(
        'ok',
        nextStatus === 'maintenance' ? at.notices.serverMaintOn : at.notices.serverMaintOff
      );
      onPublicDataChanged();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Unable to update server status.');
    }
  };

  const getOrderBankLabel = (method: PaymentMethod, sourceBank?: string) => {
    if (sourceBank && sourceBank.trim().length > 0) return sourceBank;
    return st.bankLabelsShort[method] ?? method;
  };

  // ── Unauthenticated Screen (Custom Auth — No Google Accounts) ───────────
  if (!token || !currentAdmin) {
    const showSetup = Boolean(authStatus?.needsSetup);

    return (
      <div className="min-h-screen bg-slate-50 px-4 py-10 dark:bg-[#0B1218]">
        <div className="mx-auto flex max-w-md flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#007496] hover:underline dark:text-[#55cceb]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{at.backToFront}</span>
          </button>

          <div className="flex items-center gap-2">
            <LanguageToggle lang={lang} onSetLang={onSetLang} ariaLabel={t.common.languageLabel} />
            <button
              type="button"
              aria-label={`Switch to ${theme === 'dark' ? 'White' : 'Dark'} theme`}
              onClick={() => onSetTheme(theme === 'dark' ? 'light' : 'dark')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#00b4df] dark:border-slate-700 dark:bg-[#111A22] dark:text-slate-200"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span>{theme === 'dark' ? t.common.white : t.common.dark}</span>
            </button>
          </div>
        </div>

        <div className="mx-auto mt-10 max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-[#111A22]">
          <div className="flex items-center gap-3">
            <ClubKhmerIcon size={40} />
            <div>
              <h1 className="font-display-tight text-2xl font-extrabold text-slate-900 dark:text-white">
                {at.portalTitle}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {at.portalSubtitle}
              </p>
            </div>
          </div>

          {authLoading ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              {at.checkingStatus}
            </div>
          ) : (
            <>
              <p className="mt-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {showSetup ? at.setupIntro : at.loginIntro}
              </p>

              {authError && (
                <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                  {authError}
                </div>
              )}

              {showSetup ? (
                <form onSubmit={handleFirstRunSetup} className="mt-6 space-y-4">
                  <div>
                    <label htmlFor="setup-user" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {at.ownerUsername}
                    </label>
                    <input
                      id="setup-user"
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="e.g. admin"
                      autoComplete="username"
                      className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="setup-display" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {at.displayName}
                    </label>
                    <input
                      id="setup-display"
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. Server Owner"
                      className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="setup-pass" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {at.passwordMin}
                    </label>
                    <input
                      id="setup-pass"
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="new-password"
                      className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="setup-confirm" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {at.confirmPassword}
                    </label>
                    <input
                      id="setup-confirm"
                      type="password"
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      autoComplete="new-password"
                      className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#007496] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#045e7a] disabled:opacity-50 dark:bg-[#00b4df] dark:text-slate-950 dark:hover:bg-[#1abce3]"
                  >
                    {authBusy ? at.creatingAccount : at.createOwnerBtn}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleLogin} className="mt-6 space-y-4">
                  <div>
                    <label htmlFor="login-user" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {at.username}
                    </label>
                    <input
                      id="login-user"
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder={at.usernamePlaceholder}
                      autoComplete="username"
                      className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="login-pass" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {at.password}
                    </label>
                    <input
                      id="login-pass"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={at.passwordPlaceholder}
                      autoComplete="current-password"
                      className="mt-1.5 min-h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#007496] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#045e7a] disabled:opacity-50 dark:bg-[#00b4df] dark:text-slate-950 dark:hover:bg-[#1abce3]"
                  >
                    {authBusy ? at.signingIn : at.signInBtn}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  // ── Authenticated Admin Control Console ─────────────────────────────────
  const isOwner = currentAdmin.role === 'owner';
  const canEditContent = currentAdmin.role === 'owner' || currentAdmin.role === 'editor';
  const canManageServer = isOwner || currentAdmin.role === 'moderator';
  const pendingOrders = ordersList.filter((o) => o.status === 'pending_verification').length;
  const liveOnline = server?.onlinePlayers ?? 0;

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: at.tabs.overview, icon: LayoutDashboard },
    { id: 'modes', label: at.tabs.modes, icon: Gamepad2 },
    { id: 'news', label: at.tabs.news, icon: Newspaper },
    { id: 'accounts', label: at.tabs.accounts, icon: Users },
    { id: 'store', label: at.tabs.store, icon: ShoppingBag },
    { id: 'servers', label: at.tabs.servers, icon: Server },
  ];

  const sourceLabel =
    server?.realtimeSource === 'live_ip'
      ? at.sourceLive
      : server?.realtimeSource === 'maintenance'
        ? at.sourceMaintenance
        : at.sourceOffline;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B1218]">
      <div className="flex min-h-screen flex-col lg:flex-row">
        {/* Sidebar */}
        <aside className="w-full border-b border-slate-200 bg-white lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r dark:border-slate-800 dark:bg-[#0E161D]">
          <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <ClubKhmerIcon size={28} />
              <span className="font-display-tight text-xl font-extrabold text-slate-900 dark:text-white">
                {at.sidebarTitle}
              </span>
            </div>
          </div>

          <nav aria-label="Admin sections" className="flex gap-1 overflow-x-auto p-3 lg:flex-col">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex min-h-[40px] items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#e8f8fd] text-[#007496] dark:bg-[#082c3a] dark:text-[#1abce3]'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="border-t border-slate-200 p-4 lg:mt-auto dark:border-slate-800">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              {currentAdmin.displayName}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              @{currentAdmin.username} · {currentAdmin.role}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onBackHome}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{at.frontPageBtn}</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-slate-700 dark:text-red-400 dark:hover:bg-red-950/30"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{at.signOutBtn}</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="flex-1 min-w-0">
          <header className="flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-8 dark:border-slate-800 dark:bg-[#0E161D]">
            <div className="truncate text-sm font-medium text-slate-600 dark:text-slate-400">
              CLUBKHMER <span aria-hidden="true">/</span>{' '}
              <span className="font-semibold text-slate-900 dark:text-white">
                {navItems.find((i) => i.id === tab)?.label}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <LanguageToggle lang={lang} onSetLang={onSetLang} ariaLabel={t.common.languageLabel} />
              <button
                type="button"
                onClick={() => onSetTheme(theme === 'dark' ? 'light' : 'dark')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#00b4df] dark:border-slate-700 dark:bg-[#111A22] dark:text-slate-200"
              >
                {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                <span>{theme === 'dark' ? t.common.white : t.common.dark}</span>
              </button>
            </div>
          </header>

          <main className="mx-auto max-w-6xl p-4 sm:p-8">
            {bannerMsg && (
              <div
                role="status"
                className={`mb-6 rounded-lg border px-4 py-3 text-sm font-medium ${
                  bannerMsg.kind === 'ok'
                    ? 'border-[#00b4df]/40 bg-[#e8f8fd] text-[#045e7a] dark:bg-[#082c3a] dark:text-[#55cceb]'
                    : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300'
                }`}
              >
                {bannerMsg.text}
              </div>
            )}

            {/* ── OVERVIEW TAB ── */}
            {tab === 'overview' && (
              <div className="space-y-8">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111A22]">
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {at.kpiOnline(sourceLabel)}
                    </div>
                    <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#007496] dark:text-[#1abce3]">
                      {liveOnline}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111A22]">
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {at.kpiModes}
                    </div>
                    <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                      {modesList.length}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111A22]">
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {at.kpiNews}
                    </div>
                    <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                      {newsList.length}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111A22]">
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {at.kpiPendingOrders}
                    </div>
                    <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                      {pendingOrders}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111A22]">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {at.storeCatalogStatus}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                      {at.fileLabel}{' '}
                      <span className="font-mono text-xs text-[#007496] dark:text-[#55cceb]">
                        {storeFile?.filePath ?? 'data/store-items.json'}
                      </span>
                    </p>
                    <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                      {storeFile?.comingSoon
                        ? at.storeStatusEmpty
                        : at.storeStatusActive(storeFile?.itemCount ?? 0)}
                    </p>
                    <button
                      type="button"
                      onClick={() => setTab('store')}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#007496] px-4 py-2 text-xs font-semibold text-white hover:bg-[#045e7a] dark:bg-[#00b4df] dark:text-slate-950"
                    >
                      <FileJson className="h-3.5 w-3.5" />
                      <span>{at.manageStoreBtn}</span>
                    </button>
                  </section>

                  <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111A22]">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {at.quickActions}
                    </h2>
                    <div className="mt-4 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          resetModeForm();
                          setTab('modes');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#007496] px-4 py-2 text-xs font-semibold text-white hover:bg-[#045e7a] dark:bg-[#00b4df] dark:text-slate-950"
                      >
                        <Gamepad2 className="h-3.5 w-3.5" />
                        <span>{at.addModeBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          resetNewsForm();
                          setTab('news');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{at.postNewsBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('servers')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Shield className="h-3.5 w-3.5" />
                        <span>{at.serverIpBtn}</span>
                      </button>
                    </div>
                  </section>
                </div>
              </div>
            )}

            {/* ── CUSTOM GAME MODES TAB ── */}
            {tab === 'modes' && (
              <div className="space-y-8">
                {canEditContent && (
                  <form
                    onSubmit={handleSaveMode}
                    className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111A22]"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                          {editingModeId ? at.modes.editTitle : at.modes.addTitle}
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {at.modes.subtitle}
                        </p>
                      </div>
                      {editingModeId && (
                        <button
                          type="button"
                          onClick={resetModeForm}
                          className="text-xs font-medium text-slate-500 hover:underline dark:text-slate-400"
                        >
                          {at.modes.cancelEdit}
                        </button>
                      )}
                    </div>

                    <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <label htmlFor="mode-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {at.modes.nameLabel}
                        </label>
                        <input
                          id="mode-name"
                          type="text"
                          required
                          value={modeName}
                          onChange={(e) => setModeName(e.target.value)}
                          placeholder={at.modes.namePlaceholder}
                          className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                        />
                      </div>

                      <div>
                        <label htmlFor="mode-cat" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {at.modes.catLabel}
                        </label>
                        <input
                          id="mode-cat"
                          type="text"
                          required
                          value={modeCategory}
                          onChange={(e) => setModeCategory(e.target.value)}
                          placeholder={at.modes.catPlaceholder}
                          className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                        />
                      </div>

                      <div>
                        <label htmlFor="mode-ver" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {at.modes.verLabel}
                        </label>
                        <input
                          id="mode-ver"
                          type="text"
                          required
                          value={modeVersion}
                          onChange={(e) => setModeVersion(e.target.value)}
                          placeholder="1.21.4"
                          className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                        />
                      </div>

                      <div>
                        <label htmlFor="mode-max" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {at.modes.maxLabel}
                        </label>
                        <input
                          id="mode-max"
                          type="number"
                          required
                          min={1}
                          max={5000}
                          value={modeMaxPlayers}
                          onChange={(e) => setModeMaxPlayers(e.target.value)}
                          className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                        />
                      </div>
                    </div>

                    <div className="mt-4">
                      <label htmlFor="mode-desc" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {at.modes.descLabel}
                      </label>
                      <textarea
                        id="mode-desc"
                        rows={2}
                        required
                        minLength={5}
                        maxLength={280}
                        value={modeDescription}
                        onChange={(e) => setModeDescription(e.target.value)}
                        placeholder={at.modes.descPlaceholder}
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                      />
                    </div>

                    <div className="mt-4 flex justify-end">
                      <button
                        type="submit"
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#007496] px-5 text-sm font-semibold text-white hover:bg-[#045e7a] dark:bg-[#00b4df] dark:text-slate-950 dark:hover:bg-[#1abce3]"
                      >
                        <Plus className="h-4 w-4" />
                        <span>{editingModeId ? at.modes.saveChanges : at.modes.addSubmit}</span>
                      </button>
                    </div>
                  </form>
                )}

                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111A22]">
                  <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-[#0E161D] dark:text-slate-400">
                        <th className="px-4 py-3">{at.modes.colMode}</th>
                        <th className="px-4 py-3">{at.modes.colCategory}</th>
                        <th className="px-4 py-3">{at.modes.colVersion}</th>
                        <th className="px-4 py-3 text-right">{at.modes.colSlots}</th>
                        {canEditContent && <th className="px-4 py-3 text-right">{at.modes.colActions}</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {modesList.length === 0 ? (
                        <tr>
                          <td colSpan={canEditContent ? 5 : 4} className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                            {at.modes.empty}
                          </td>
                        </tr>
                      ) : (
                        modesList.map((mode) => (
                          <tr key={mode.id}>
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {mode.name}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400">
                                {mode.description}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                              {mode.category}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                              {mode.version}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-900 dark:text-white">
                              {mode.maxPlayers}
                            </td>
                            {canEditContent && (
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    aria-label={`Edit mode "${mode.name}"`}
                                    onClick={() => startEditMode(mode)}
                                    className="rounded p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Delete mode "${mode.name}"`}
                                    onClick={() => handleDeleteMode(mode.id)}
                                    className="rounded p-1.5 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ── NEWS POSTS TAB ── */}
            {tab === 'news' && (
              <div className="space-y-8">
                {canEditContent && (
                  <form
                    onSubmit={handleSaveNews}
                    className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111A22]"
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                        {editingNewsId ? at.news.editTitle : at.news.addTitle}
                      </h2>
                      {editingNewsId && (
                        <button
                          type="button"
                          onClick={resetNewsForm}
                          className="text-xs font-medium text-slate-500 hover:underline dark:text-slate-400"
                        >
                          {at.news.cancelEdit}
                        </button>
                      )}
                    </div>

                    <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div className="sm:col-span-2">
                        <label htmlFor="news-title" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {at.news.titleLabel}
                        </label>
                        <input
                          id="news-title"
                          type="text"
                          required
                          value={newsTitle}
                          onChange={(e) => setNewsTitle(e.target.value)}
                          placeholder={at.news.titlePlaceholder}
                          className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                        />
                      </div>

                      <div>
                        <label htmlFor="news-cat" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {at.news.catLabel}
                        </label>
                        <input
                          id="news-cat"
                          type="text"
                          required
                          value={newsCategory}
                          onChange={(e) => setNewsCategory(e.target.value)}
                          placeholder={at.news.catPlaceholder}
                          className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                        />
                      </div>
                    </div>

                    <div className="mt-4">
                      <label htmlFor="news-summary" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {at.news.summaryLabel}
                      </label>
                      <input
                        id="news-summary"
                        type="text"
                        required
                        value={newsSummary}
                        onChange={(e) => setNewsSummary(e.target.value)}
                        placeholder={at.news.summaryPlaceholder}
                        className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                      />
                    </div>

                    <div className="mt-4">
                      <label htmlFor="news-body" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {at.news.bodyLabel}
                      </label>
                      <textarea
                        id="news-body"
                        rows={5}
                        required
                        value={newsContent}
                        onChange={(e) => setNewsContent(e.target.value)}
                        placeholder={at.news.bodyPlaceholder}
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                      />
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-5 text-sm text-slate-700 dark:text-slate-300">
                        <label className="inline-flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={newsPinned}
                            onChange={(e) => setNewsPinned(e.target.checked)}
                            className="h-4 w-4 accent-[#007496]"
                          />
                          <span>{at.news.pinLabel}</span>
                        </label>
                        <label className="inline-flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={newsPublished}
                            onChange={(e) => setNewsPublished(e.target.checked)}
                            className="h-4 w-4 accent-[#007496]"
                          />
                          <span>{at.news.pubLabel}</span>
                        </label>
                      </div>

                      <button
                        type="submit"
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#007496] px-5 text-sm font-semibold text-white hover:bg-[#045e7a] dark:bg-[#00b4df] dark:text-slate-950 dark:hover:bg-[#1abce3]"
                      >
                        <Plus className="h-4 w-4" />
                        <span>{editingNewsId ? at.news.saveChanges : at.news.publishBtn}</span>
                      </button>
                    </div>
                  </form>
                )}

                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111A22]">
                  <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-[#0E161D] dark:text-slate-400">
                        <th className="px-4 py-3">{at.news.colTitle}</th>
                        <th className="px-4 py-3">{at.news.colCategory}</th>
                        <th className="px-4 py-3">{at.news.colStatus}</th>
                        <th className="px-4 py-3">{at.news.colDate}</th>
                        {canEditContent && <th className="px-4 py-3 text-right">{at.news.colActions}</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {newsList.length === 0 ? (
                        <tr>
                          <td colSpan={canEditContent ? 5 : 4} className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                            {at.news.empty}
                          </td>
                        </tr>
                      ) : (
                        newsList.map((article) => (
                          <tr key={article.id}>
                            <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                              {article.title}
                              {article.pinned && (
                                <span className="ml-2 text-xs font-semibold text-[#007496] dark:text-[#1abce3]">
                                  {at.news.pinned}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                              {article.category}
                            </td>
                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                              {article.published ? at.news.published : at.news.draft}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                              {formatArticleDate(article.publishedAt)}
                            </td>
                            {canEditContent && (
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    aria-label={`Edit "${article.title}"`}
                                    onClick={() => startEditNews(article)}
                                    className="rounded p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Delete "${article.title}"`}
                                    onClick={() => handleDeleteNews(article.id)}
                                    className="rounded p-1.5 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ── ADMIN ACCOUNTS TAB ── */}
            {tab === 'accounts' && (
              <div className="space-y-8">
                {isOwner && (
                  <form
                    onSubmit={handleCreateAdmin}
                    className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111A22]"
                  >
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      {at.accounts.addTitle}
                    </h2>
                    <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <label htmlFor="adm-user" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {at.accounts.username}
                        </label>
                        <input
                          id="adm-user"
                          type="text"
                          required
                          value={newAdminUsername}
                          onChange={(e) => setNewAdminUsername(e.target.value)}
                          placeholder="e.g. editor_kh"
                          className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                        />
                      </div>
                      <div>
                        <label htmlFor="adm-display" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {at.accounts.displayName}
                        </label>
                        <input
                          id="adm-display"
                          type="text"
                          required
                          value={newAdminDisplay}
                          onChange={(e) => setNewAdminDisplay(e.target.value)}
                          placeholder="e.g. Dara Editor"
                          className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                        />
                      </div>
                      <div>
                        <label htmlFor="adm-role" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {at.accounts.role}
                        </label>
                        <select
                          id="adm-role"
                          value={newAdminRole}
                          onChange={(e) => setNewAdminRole(e.target.value as AdminRole)}
                          className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                        >
                          <option value="owner">{at.accounts.roleOwner}</option>
                          <option value="editor">{at.accounts.roleEditor}</option>
                          <option value="moderator">{at.accounts.roleMod}</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="adm-pass" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {at.accounts.tempPassword}
                        </label>
                        <input
                          id="adm-pass"
                          type="password"
                          required
                          minLength={8}
                          value={newAdminPassword}
                          onChange={(e) => setNewAdminPassword(e.target.value)}
                          placeholder={at.accounts.tempPlaceholder}
                          className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                        />
                      </div>
                    </div>
                    <div className="mt-4 flex justify-end">
                      <button
                        type="submit"
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#007496] px-5 text-sm font-semibold text-white hover:bg-[#045e7a] dark:bg-[#00b4df] dark:text-slate-950"
                      >
                        <Plus className="h-4 w-4" />
                        <span>{at.accounts.createBtn}</span>
                      </button>
                    </div>
                  </form>
                )}

                {resetTargetId && (
                  <form
                    onSubmit={handleResetAdminPassword}
                    className="flex flex-col gap-3 rounded-xl border border-[#00b4df]/40 bg-[#e8f8fd] p-4 sm:flex-row sm:items-end dark:bg-[#082c3a]"
                  >
                    <div className="flex-1">
                      <label htmlFor="reset-pwd" className="block text-xs font-semibold text-slate-800 dark:text-white">
                        {at.accounts.newPassword}
                      </label>
                      <input
                        id="reset-pwd"
                        type="password"
                        required
                        minLength={8}
                        value={resetPasswordValue}
                        onChange={(e) => setResetPasswordValue(e.target.value)}
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="min-h-[40px] rounded-lg bg-[#007496] px-4 text-xs font-semibold text-white dark:bg-[#00b4df] dark:text-slate-950"
                      >
                        {at.accounts.updatePasswordBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setResetTargetId(null);
                          setResetPasswordValue('');
                        }}
                        className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-[#111A22] dark:text-slate-200"
                      >
                        {t.common.cancel}
                      </button>
                    </div>
                  </form>
                )}

                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111A22]">
                  <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-[#0E161D] dark:text-slate-400">
                        <th className="px-4 py-3">{at.accounts.colAccount}</th>
                        <th className="px-4 py-3">{at.accounts.colRole}</th>
                        <th className="px-4 py-3">{at.accounts.colStatus}</th>
                        <th className="px-4 py-3">{at.accounts.colLastLogin}</th>
                        {isOwner && <th className="px-4 py-3 text-right">{at.accounts.colActions}</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {adminsList.map((admin) => (
                        <tr key={admin.id}>
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-900 dark:text-white">
                              {admin.displayName}
                            </div>
                            <div className="font-mono text-xs text-slate-500 dark:text-slate-400">
                              @{admin.username}
                            </div>
                          </td>
                          <td className="px-4 py-3 capitalize text-slate-700 dark:text-slate-300">
                            {admin.role}
                          </td>
                          <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                            {admin.active ? at.accounts.active : at.accounts.disabled}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                            {admin.lastLoginAt ? formatArticleDate(admin.lastLoginAt) : at.accounts.never}
                          </td>
                          {isOwner && (
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-2 text-xs font-semibold">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetTargetId(admin.id);
                                    setResetPasswordValue('');
                                  }}
                                  className="rounded px-2 py-1 text-[#007496] hover:bg-slate-100 dark:text-[#55cceb] dark:hover:bg-slate-800"
                                >
                                  {at.accounts.resetPassword}
                                </button>
                                {admin.id !== currentAdmin.id && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleToggleAdminActive(admin)}
                                      className="rounded px-2 py-1 text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                                    >
                                      {admin.active ? at.accounts.disable : at.accounts.enable}
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`Delete admin ${admin.username}`}
                                      onClick={() => handleDeleteAdmin(admin)}
                                      className="rounded p-1.5 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ── STORE & ORDERS TAB ── */}
            {tab === 'store' && (
              <div className="space-y-8">
                <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111A22]">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                        {at.store.catalogTitle(storeFile?.filePath ?? 'data/store-items.json')}
                      </h2>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                        {at.store.catalogDesc}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#007496] dark:text-[#1abce3]">
                      {storeFile?.comingSoon
                        ? at.store.showingComingSoon
                        : at.store.liveItems(storeFile?.itemCount ?? 0)}
                    </span>
                  </div>

                  {isOwner && (
                    <>
                      <label htmlFor="store-json-editor" className="sr-only">
                        Store items JSON content
                      </label>
                      <textarea
                        id="store-json-editor"
                        rows={10}
                        value={storeDraftRaw}
                        onChange={(e) => setStoreDraftRaw(e.target.value)}
                        className="mt-4 w-full rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-slate-100"
                      />
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setStoreDraftRaw('[]');
                              handleSaveStoreFile('[]');
                            }}
                            className="min-h-[38px] rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            {at.store.emptyFileBtn}
                          </button>
                          {storeFile?.example && (
                            <button
                              type="button"
                              onClick={() => setStoreDraftRaw(storeFile.example)}
                              className="min-h-[38px] rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              {at.store.loadExampleBtn}
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleSaveStoreFile(storeDraftRaw)}
                          className="min-h-[38px] rounded-lg bg-[#007496] px-5 text-xs font-semibold text-white hover:bg-[#045e7a] dark:bg-[#00b4df] dark:text-slate-950"
                        >
                          {at.store.saveFileBtn}
                        </button>
                      </div>
                    </>
                  )}
                </section>

                <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111A22]">
                  <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {at.store.ordersTitle(ordersList.length)}
                    </h2>
                  </div>
                  <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-[#0E161D] dark:text-slate-400">
                        <th className="px-4 py-3">{at.store.colOrderId}</th>
                        <th className="px-4 py-3">{at.store.colPlayer}</th>
                        <th className="px-4 py-3">{at.store.colPayment}</th>
                        <th className="px-4 py-3 text-right">{at.store.colTotal}</th>
                        <th className="px-4 py-3">{at.store.colStatus}</th>
                        {canEditContent && <th className="px-4 py-3 text-right">{at.store.colAction}</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {ordersList.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                            {at.store.emptyOrders}
                          </td>
                        </tr>
                      ) : (
                        ordersList.map((order) => (
                          <tr key={order.id}>
                            <td className="px-4 py-3 font-mono text-xs text-slate-700 dark:text-slate-300">
                              {order.id}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-1.5 font-medium text-slate-900 dark:text-white">
                                <span>{order.playerName}</span>
                                {order.playerVerified && (
                                  <CheckCircle2
                                    className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                                    aria-label="Verified player account"
                                  />
                                )}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400">
                                {at.store.accountLabels[order.accountType] ?? order.accountType} · {order.contactEmail}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {getOrderBankLabel(order.paymentMethod, order.sourceBank)}
                              </div>
                              <div className="font-mono text-slate-500 dark:text-slate-400">
                                Ref: {order.paymentReference}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-white">
                              {formatUsd(order.totalUsd)}
                            </td>
                            <td className="px-4 py-3 text-xs font-medium text-slate-700 dark:text-slate-300">
                              {at.store.statusLabels[order.status] ?? order.status}
                            </td>
                            {canEditContent && (
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex gap-2 text-xs font-semibold">
                                  {order.status !== 'completed' && (
                                    <button
                                      type="button"
                                      onClick={() => handleOrderStatus(order.id, 'completed')}
                                      className="rounded px-2 py-1 text-[#007496] hover:bg-slate-100 dark:text-[#1abce3] dark:hover:bg-slate-800"
                                    >
                                      {at.store.complete}
                                    </button>
                                  )}
                                  {order.status !== 'refunded' && (
                                    <button
                                      type="button"
                                      onClick={() => handleOrderStatus(order.id, 'refunded')}
                                      className="rounded px-2 py-1 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
                                    >
                                      {at.store.refund}
                                    </button>
                                  )}
                                </div>
                              </td>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </section>
              </div>
            )}

            {/* ── SERVER STATUS & IP TAB ── */}
            {tab === 'servers' && server && (
              <div className="space-y-6">
                <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111A22]">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h2 className="font-display-tight text-2xl font-extrabold text-slate-900 dark:text-white">
                        {server.name}
                      </h2>
                      <div className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                        {server.address} · {at.servers.bedrockPortFmt(server.bedrockPort)} · {sourceLabel}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm font-semibold tabular-nums text-[#007496] dark:text-[#1abce3]">
                        {at.servers.onlineFmt(server.onlinePlayers ?? 0, server.maxPlayers)}
                      </span>
                      {canManageServer && (
                        <button
                          type="button"
                          onClick={handleToggleServerStatus}
                          className="min-h-[38px] rounded-lg border border-slate-300 px-3.5 text-xs font-semibold text-slate-800 hover:border-[#00b4df] dark:border-slate-700 dark:text-slate-200"
                        >
                          {server.status === 'maintenance' ? at.servers.exitMaint : at.servers.setMaint}
                        </button>
                      )}
                    </div>
                  </div>

                  {canManageServer && (
                    <form onSubmit={handleSaveServerConfig} className="mt-6 border-t border-slate-200 pt-6 dark:border-slate-800">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {at.servers.settingsTitle}
                      </h3>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {at.servers.settingsDesc}
                      </p>

                      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        <div>
                          <label htmlFor="srv-ip" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {at.servers.ipLabel}
                          </label>
                          <input
                            id="srv-ip"
                            type="text"
                            required
                            value={serverAddress}
                            onChange={(e) => setServerAddress(e.target.value)}
                            placeholder="play.clubkhmer.net"
                            className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                          />
                        </div>

                        <div>
                          <label htmlFor="srv-port" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {at.servers.portLabel}
                          </label>
                          <input
                            id="srv-port"
                            type="number"
                            required
                            min={1}
                            max={65535}
                            value={serverBedrockPort}
                            onChange={(e) => setServerBedrockPort(e.target.value)}
                            className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                          />
                        </div>

                        <div>
                          <label htmlFor="srv-ver" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {at.servers.verLabel}
                          </label>
                          <input
                            id="srv-ver"
                            type="text"
                            required
                            value={serverVersion}
                            onChange={(e) => setServerVersion(e.target.value)}
                            placeholder="1.21.4"
                            className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                          />
                        </div>
                      </div>

                      <div className="mt-4">
                        <label htmlFor="srv-tagline" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {at.servers.taglineLabel}
                        </label>
                        <input
                          id="srv-tagline"
                          type="text"
                          required
                          minLength={5}
                          maxLength={140}
                          value={serverTagline}
                          onChange={(e) => setServerTagline(e.target.value)}
                          className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
                        />
                      </div>

                      <div className="mt-5 flex justify-end">
                        <button
                          type="submit"
                          disabled={serverBusy}
                          className="min-h-[40px] rounded-lg bg-[#007496] px-5 text-sm font-semibold text-white hover:bg-[#045e7a] disabled:opacity-50 dark:bg-[#00b4df] dark:text-slate-950"
                        >
                          {serverBusy ? at.servers.saving : at.servers.saveBtn}
                        </button>
                      </div>
                    </form>
                  )}
                </section>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
