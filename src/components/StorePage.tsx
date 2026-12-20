import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  KeyRound,
  Minus,
  Package,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import type {
  AccountType,
  CartEntry,
  PaymentMethod,
  StoreApiResponse,
  StoreItem,
  StoreOrder,
} from '../types';
import { apiRequest } from '../utils/api';
import {
  computeCartSummary,
  filterStoreItems,
  formatArticleDate,
  formatKhr,
  formatUsd,
  generateQrMatrix,
  updateCartQuantity,
} from '../utils/storeLogic';

interface RecentSupportEntry {
  id: string;
  playerName: string;
  accountType: AccountType;
  itemName: string;
  createdAt: string;
}

interface VerifiedPlayer {
  username: string;
  accountType: AccountType;
  notice: string;
}

interface StorePageProps {
  store: StoreApiResponse | null;
  loading: boolean;
  error: string | null;
  cart: CartEntry[];
  onUpdateCart: (next: CartEntry[]) => void;
  onBackHome: () => void;
  onRetry: () => void;
}

function CategoryGlyph({ category }: { category: string }) {
  const lower = category.toLowerCase();
  if (lower.includes('rank')) return <Crown className="h-6 w-6" />;
  if (lower.includes('key')) return <KeyRound className="h-6 w-6" />;
  if (lower.includes('cosmetic')) return <Sparkles className="h-6 w-6" />;
  return <Package className="h-6 w-6" />;
}

function PaymentQrCode({ seed }: { seed: string }) {
  const matrix = useMemo(() => generateQrMatrix(seed, 21), [seed]);
  return (
    <div className="inline-flex flex-col items-center rounded-xl border border-slate-200 bg-white p-3">
      <div className="mb-2 flex w-full items-center justify-between px-1 text-[10px] font-bold tracking-wide text-[#007496]">
        <span>KHQR</span>
        <span>USD / KHR</span>
      </div>
      <svg
        viewBox="0 0 21 21"
        className="h-36 w-36"
        role="img"
        aria-label={`Payment QR code for reference ${seed}`}
      >
        <rect width="21" height="21" fill="#FFFFFF" />
        {matrix.map((row, r) =>
          row.map((cell, c) =>
            cell ? <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#0F172A" /> : null
          )
        )}
      </svg>
    </div>
  );
}

const ACCOUNT_OPTIONS: Array<{ id: AccountType; label: string; hint: string }> = [
  {
    id: 'cracked',
    label: 'Cracked',
    hint: 'Offline mode: register (/register) and join CLUBKHMER before paying.',
  },
  {
    id: 'premium',
    label: 'Premium',
    hint: 'Java Edition: joins without login or register. Checked via Mojang.',
  },
  {
    id: 'bedrock',
    label: 'Bedrock',
    hint: 'Bedrock crossplay: joins port 19132 without login or register.',
  },
];

export function StorePage({
  store,
  loading,
  error,
  cart,
  onUpdateCart,
  onBackHome,
  onRetry,
}: StorePageProps) {
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState<'cart' | 'payment' | 'receipt'>('cart');

  // Mandatory player verification state (Cracked / Premium / Bedrock)
  const [accountType, setAccountType] = useState<AccountType>('cracked');
  const [playerInput, setPlayerInput] = useState('');
  const [crackedRegisteredConfirmed, setCrackedRegisteredConfirmed] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifiedPlayer, setVerifiedPlayer] = useState<VerifiedPlayer | null>(null);

  // Payment fields
  const [contactEmail, setContactEmail] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('aba_khqr');
  const [paymentReference, setPaymentReference] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<StoreOrder | null>(null);
  const [recentOrders, setRecentOrders] = useState<RecentSupportEntry[]>([]);

  useEffect(() => {
    let active = true;
    apiRequest<{ recent: RecentSupportEntry[] }>('/api/store/recent')
      .then((res) => {
        if (active) setRecentOrders(res.recent);
      })
      .catch(() => {
        if (active) setRecentOrders([]);
      });
    return () => {
      active = false;
    };
  }, [confirmedOrder]);

  const khrRate = store?.paymentConfig.khrRate ?? 4100;
  const cartSummary = useMemo(() => computeCartSummary(cart, khrRate), [cart, khrRate]);

  const allItems = store?.items ?? [];
  const categories = useMemo(() => {
    const set = new Set(allItems.map((i) => i.category));
    return ['All', ...Array.from(set)];
  }, [allItems]);

  const filteredItems = useMemo(() => {
    return filterStoreItems(allItems, 'CLUBKHMER', categoryFilter, searchQuery);
  }, [allItems, categoryFilter, searchQuery]);

  const rankItems = useMemo(
    () => filteredItems.filter((item) => item.category.toLowerCase().includes('rank')),
    [filteredItems]
  );

  const otherItems = useMemo(
    () => filteredItems.filter((item) => !item.category.toLowerCase().includes('rank')),
    [filteredItems]
  );

  const activeAccountMeta = ACCOUNT_OPTIONS.find((opt) => opt.id === accountType)!;

  const qrSeed = useMemo(
    () =>
      `CLUBKHMER-${accountType}-${cartSummary.subtotalUsd.toFixed(2)}-${
        verifiedPlayer?.username || 'PLAYER'
      }`,
    [accountType, cartSummary.subtotalUsd, verifiedPlayer]
  );

  const resetVerification = () => {
    setVerifiedPlayer(null);
    setVerifyError(null);
  };

  const handleVerifyAccount = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setVerifyError(null);
    setVerifying(true);
    try {
      const res = await apiRequest<{
        verified: boolean;
        username: string;
        accountType: AccountType;
        notice: string;
      }>('/api/players/verify', {
        method: 'POST',
        body: {
          username: playerInput,
          accountType,
          registeredConfirmed: crackedRegisteredConfirmed,
        },
      });
      setVerifiedPlayer({
        username: res.username,
        accountType: res.accountType,
        notice: res.notice,
      });
    } catch (err) {
      setVerifiedPlayer(null);
      setVerifyError(err instanceof Error ? err.message : 'Unable to verify username.');
    } finally {
      setVerifying(false);
    }
  };

  const addToCart = (item: StoreItem) => {
    const existing = cart.find((e) => e.item.id === item.id);
    if (existing) {
      onUpdateCart(updateCartQuantity(cart, item.id, existing.quantity + 1));
    } else {
      onUpdateCart([...cart, { item, quantity: 1 }]);
    }
    setCheckoutStep('cart');
    setDrawerOpen(true);
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifiedPlayer) {
      setFormError('Verify your in-game username first before paying.');
      return;
    }
    setFormError(null);
    setSubmitting(true);
    try {
      const response = await apiRequest<{ order: StoreOrder }>('/api/orders', {
        method: 'POST',
        body: {
          playerName: verifiedPlayer.username,
          accountType: verifiedPlayer.accountType,
          playerVerified: true,
          targetServer: 'CLUBKHMER',
          contactEmail,
          paymentMethod,
          paymentReference,
          notes,
          items: cart.map((entry) => ({
            itemId: entry.item.id,
            quantity: entry.quantity,
          })),
        },
      });
      setConfirmedOrder(response.order);
      onUpdateCart([]);
      setCheckoutStep('receipt');
      setPaymentReference('');
      setNotes('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to submit your order.');
    } finally {
      setSubmitting(false);
    }
  };

  const renderVerificationForm = (compact = false) => (
    <div className={compact ? 'space-y-3' : 'space-y-3.5'}>
      <div>
        <div className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
          Account Type
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {ACCOUNT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setAccountType(opt.id);
                resetVerification();
              }}
              className={`min-h-[36px] rounded-lg border text-xs font-semibold transition-colors ${
                accountType === opt.id
                  ? 'border-[#00b4df] bg-[#e8f8fd] text-[#007496] dark:bg-[#082c3a] dark:text-[#1abce3]'
                  : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900 dark:border-slate-700 dark:bg-[#0B1218] dark:text-slate-300'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {activeAccountMeta.hint}
        </p>
      </div>

      <div>
        <label
          htmlFor={compact ? 'chk-verify-ign' : 'sidebar-verify-ign'}
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          {accountType === 'bedrock' ? 'Bedrock Gamertag' : 'In-Game Username'}
        </label>
        <input
          id={compact ? 'chk-verify-ign' : 'sidebar-verify-ign'}
          type="text"
          value={playerInput}
          onChange={(e) => {
            setPlayerInput(e.target.value);
            resetVerification();
          }}
          placeholder={accountType === 'bedrock' ? 'e.g. .PlayerName' : 'e.g. PlayerName'}
          className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#0B1218] dark:text-white"
        />
      </div>

      {accountType === 'cracked' && (
        <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
          <input
            type="checkbox"
            checked={crackedRegisteredConfirmed}
            onChange={(e) => {
              setCrackedRegisteredConfirmed(e.target.checked);
              resetVerification();
            }}
            className="mt-0.5 h-4 w-4 shrink-0 accent-[#007496]"
          />
          <span>I have registered and joined CLUBKHMER with this offline account.</span>
        </label>
      )}

      {verifyError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {verifyError}
        </div>
      )}

      {verifiedPlayer ? (
        <div
          data-testid="player-verified-badge"
          className="rounded-lg border border-[#00b4df]/40 bg-[#e8f8fd] p-3 text-xs text-slate-800 dark:bg-[#082c3a] dark:text-slate-100"
        >
          <div className="flex items-center gap-1.5 font-bold text-[#007496] dark:text-[#1abce3]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              Verified: {verifiedPlayer.username} ({verifiedPlayer.accountType})
            </span>
          </div>
          <p className="mt-1 text-slate-600 dark:text-slate-300">{verifiedPlayer.notice}</p>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => handleVerifyAccount()}
          disabled={verifying || !playerInput.trim()}
          className="flex min-h-[40px] w-full items-center justify-center rounded-lg bg-[#007496] px-4 text-xs font-bold text-white transition-colors hover:bg-[#045e7a] disabled:opacity-50 dark:bg-[#00b4df] dark:text-slate-950 dark:hover:bg-[#1abce3]"
        >
          {verifying ? 'Verifying...' : 'Verify Game Name'}
        </button>
      )}
    </div>
  );

  const renderPackageCard = (item: StoreItem, highlight = false) => (
    <article
      key={item.id}
      className={`flex flex-col justify-between overflow-hidden rounded-xl border bg-white transition-all hover:-translate-y-0.5 dark:bg-[#111A22] ${
        highlight
          ? 'border-[#00b4df] shadow-sm'
          : 'border-slate-200 hover:border-[#00b4df]/70 dark:border-slate-800'
      }`}
    >
      <div
        className={`h-1.5 w-full ${
          highlight ? 'bg-gradient-to-r from-[#00b4df] to-[#007496]' : 'bg-slate-200 dark:bg-slate-800'
        }`}
      />
      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex items-start justify-between gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#e8f8fd] text-[#007496] dark:bg-[#082c3a] dark:text-[#1abce3]">
              <CategoryGlyph category={item.category} />
            </div>
            {item.badge && (
              <span className="text-xs font-bold text-[#007496] dark:text-[#55cceb]">
                {item.badge}
              </span>
            )}
          </div>

          <div className="mt-4 text-xs font-medium text-slate-500 dark:text-slate-400">
            CLUBKHMER · {item.category}
          </div>
          <h3 className="mt-1 font-display-tight text-2xl font-extrabold text-slate-900 dark:text-white">
            {item.name}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {item.description}
          </p>

          <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-sm text-slate-700 dark:border-slate-800 dark:text-slate-300">
            {item.perks.map((perk) => (
              <li key={perk} className="flex items-start gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#00b4df]" />
                <span>{perk}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-6 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {formatUsd(item.priceUsd)}
            </span>
            <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {formatKhr(item.priceUsd, khrRate)}
            </span>
          </div>

          <button
            type="button"
            disabled={!item.inStock}
            onClick={() => addToCart(item)}
            className="flex min-h-[42px] w-full items-center justify-center rounded-lg bg-[#007496] px-4 text-sm font-bold text-white transition-colors hover:bg-[#045e7a] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#00b4df] dark:text-slate-950 dark:hover:bg-[#1abce3]"
          >
            {item.inStock ? 'Add to Cart' : 'Out of Stock'}
          </button>
        </div>
      </div>
    </article>
  );

  return (
    <main className="pb-20">
      {/* Store Banner */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-b from-[#e8f8fd] to-white dark:border-slate-800 dark:from-[#082433] dark:to-[#0B1218]">
        <div className="portal-grid-bg pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="relative mx-auto flex max-w-7xl flex-col justify-between gap-5 px-4 py-10 sm:px-6 md:flex-row md:items-end lg:px-8">
          <div>
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#007496] hover:underline dark:text-[#55cceb]"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to home</span>
            </button>
            <h1 className="mt-3 font-display-tight text-4xl font-extrabold text-slate-900 sm:text-5xl dark:text-white">
              CLUBKHMER Store
            </h1>
            <p className="mt-2 max-w-2xl text-base text-slate-600 dark:text-slate-300">
              Verify your Cracked, Premium Java, or Bedrock account first before completing payment.
            </p>
          </div>

          {!store?.comingSoon && (
            <button
              type="button"
              onClick={() => {
                setCheckoutStep('cart');
                setDrawerOpen(true);
              }}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#007496] px-5 py-2 text-sm font-bold text-white transition-colors hover:bg-[#045e7a] dark:bg-[#00b4df] dark:text-slate-950 dark:hover:bg-[#1abce3] whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>Cart ({cartSummary.itemCount})</span>
            </button>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left Sidebar: Always shows Verify Game Account (Cracked / Premium / Bedrock) */}
          <aside className="space-y-6 lg:col-span-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111A22]">
              <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <User className="h-4 w-4 text-[#007496] dark:text-[#1abce3]" />
                <span>Verify Game Account</span>
              </div>
              {renderVerificationForm(false)}
            </div>

            {!store?.comingSoon && categories.length > 1 && (
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111A22]">
                <div className="px-2 pb-2 text-xs font-bold text-slate-500 dark:text-slate-400">
                  Categories
                </div>
                <div className="space-y-1">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`flex min-h-[38px] w-full items-center justify-between rounded-lg px-3 text-left text-sm font-semibold transition-colors ${
                        categoryFilter === cat
                          ? 'bg-[#007496] text-white dark:bg-[#00b4df] dark:text-slate-950'
                          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>{cat}</span>
                      <span className="font-mono text-xs tabular-nums opacity-80">
                        {cat === 'All'
                          ? allItems.length
                          : allItems.filter((i) => i.category === cat).length}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111A22]">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Recent Supporters
              </h2>
              {recentOrders.length === 0 ? (
                <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  No purchases yet. Completed orders will appear here.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                  {recentOrders.map((entry) => (
                    <li key={entry.id} className="py-2.5 text-xs">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {entry.playerName}{' '}
                        <span className="font-normal capitalize text-slate-500">
                          ({entry.accountType})
                        </span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-400">
                        {entry.itemName} · {formatArticleDate(entry.createdAt)}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>

          {/* Right Main Store Canvas */}
          <div className="lg:col-span-9">
            {loading && (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-72 animate-pulse rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900"
                  />
                ))}
              </div>
            )}

            {!loading && error && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-8 text-center dark:border-red-900/60 dark:bg-red-950/30">
                <p className="text-sm font-medium text-red-700 dark:text-red-300">{error}</p>
                <button
                  type="button"
                  onClick={onRetry}
                  className="mt-4 rounded-lg bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800"
                >
                  Try again
                </button>
              </div>
            )}

            {!loading && !error && store?.comingSoon && (
              <section
                data-testid="store-coming-soon"
                className="rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center sm:p-16 dark:border-slate-800 dark:bg-[#111A22]"
              >
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl bg-[#e8f8fd] text-[#007496] dark:bg-[#082c3a] dark:text-[#1abce3]">
                  <Clock className="h-7 w-7" />
                </div>
                <h2 className="mt-5 font-display-tight text-4xl font-extrabold text-slate-900 dark:text-white">
                  Coming soon
                </h2>
                <p className="mx-auto mt-3 max-w-md text-base leading-relaxed text-slate-600 dark:text-slate-300">
                  No ranks or items are listed yet. Complete item data in{' '}
                  <span className="font-mono text-sm text-[#007496] dark:text-[#55cceb]">
                    data/store-items.json
                  </span>{' '}
                  to open the store.
                </p>
                {store.reason && (
                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                    Current status: {store.reason}
                  </p>
                )}
              </section>
            )}

            {!loading && !error && store && !store.comingSoon && (
              <div className="space-y-10">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div className="text-sm text-slate-600 dark:text-slate-400">
                    Showing{' '}
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {filteredItems.length}
                    </span>{' '}
                    package{filteredItems.length === 1 ? '' : 's'}
                  </div>

                  <div className="relative">
                    <label htmlFor="store-search" className="sr-only">
                      Search store items
                    </label>
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="store-search"
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search ranks or packs"
                      className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#00b4df] focus:outline-none sm:w-64 dark:border-slate-700 dark:bg-[#111A22] dark:text-white"
                    />
                  </div>
                </div>

                {filteredItems.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-12 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-[#111A22] dark:text-slate-400">
                    No store items match your current filter.
                  </div>
                ) : (
                  <>
                    {rankItems.length > 0 && (
                      <section>
                        <h2 className="mb-4 font-display-tight text-2xl font-extrabold text-slate-900 sm:text-3xl dark:text-white">
                          Ranks
                        </h2>
                        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                          {rankItems.map((item) => renderPackageCard(item, item.featured))}
                        </div>
                      </section>
                    )}

                    {otherItems.length > 0 && (
                      <section>
                        <h2 className="mb-4 font-display-tight text-2xl font-extrabold text-slate-900 sm:text-3xl dark:text-white">
                          Packages
                        </h2>
                        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                          {otherItems.map((item) => renderPackageCard(item, false))}
                        </div>
                      </section>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Cart & Checkout Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Shopping cart and checkout"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0E161D]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {checkoutStep === 'cart' && `Your Cart (${cartSummary.itemCount})`}
                {checkoutStep === 'payment' && 'Verify & Pay'}
                {checkoutStep === 'receipt' && 'Order Confirmed'}
              </h2>
              <button
                type="button"
                aria-label="Close cart drawer"
                onClick={() => setDrawerOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">
              {checkoutStep === 'cart' && (
                <>
                  {cart.length === 0 ? (
                    <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                      Your cart is empty.
                    </div>
                  ) : (
                    <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                      {cart.map((entry) => (
                        <li key={entry.item.id} className="flex items-start justify-between gap-4 py-4">
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-slate-900 dark:text-white">
                              {entry.item.name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {formatUsd(entry.item.priceUsd)} each
                            </div>
                            <div className="mt-3 inline-flex items-center gap-2 rounded-lg border border-slate-200 p-0.5 dark:border-slate-700">
                              <button
                                type="button"
                                aria-label={`Decrease quantity for ${entry.item.name}`}
                                onClick={() =>
                                  onUpdateCart(updateCartQuantity(cart, entry.item.id, entry.quantity - 1))
                                }
                                className="rounded p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="min-w-[24px] text-center font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-white">
                                {entry.quantity}
                              </span>
                              <button
                                type="button"
                                aria-label={`Increase quantity for ${entry.item.name}`}
                                onClick={() =>
                                  onUpdateCart(updateCartQuantity(cart, entry.item.id, entry.quantity + 1))
                                }
                                className="rounded p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="flex flex-col items-end gap-2 shrink-0">
                            <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                              {formatUsd(entry.item.priceUsd * entry.quantity)}
                            </span>
                            <button
                              type="button"
                              aria-label={`Remove ${entry.item.name}`}
                              onClick={() => onUpdateCart(updateCartQuantity(cart, entry.item.id, 0))}
                              className="text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}

              {checkoutStep === 'payment' && (
                <div className="space-y-5">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#111A22]">
                    <h3 className="mb-2 text-xs font-bold text-slate-900 dark:text-white">
                      Step 1: Verify Game Account
                    </h3>
                    {renderVerificationForm(true)}
                  </div>

                  {verifiedPlayer && (
                    <form id="custom-checkout-form" onSubmit={handleCheckoutSubmit} className="space-y-4">
                      {formError && (
                        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                          {formError}
                        </div>
                      )}

                      <div>
                        <label htmlFor="chk-email" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Receipt email
                        </label>
                        <input
                          id="chk-email"
                          type="email"
                          required
                          value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#111A22] dark:text-white"
                        />
                      </div>

                      <div>
                        <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Payment method
                        </div>
                        <div className="mt-1.5 grid grid-cols-3 gap-2">
                          {(
                            [
                              { id: 'aba_khqr', label: 'ABA KHQR' },
                              { id: 'wing', label: 'Wing' },
                              { id: 'bank_transfer', label: 'Bank' },
                            ] as Array<{ id: PaymentMethod; label: string }>
                          ).map((method) => (
                            <button
                              key={method.id}
                              type="button"
                              onClick={() => setPaymentMethod(method.id)}
                              className={`min-h-[40px] rounded-lg border text-xs font-semibold transition-colors ${
                                paymentMethod === method.id
                                  ? 'border-[#00b4df] bg-[#e8f8fd] text-[#007496] dark:bg-[#082c3a] dark:text-[#1abce3]'
                                  : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-[#111A22] dark:text-slate-300'
                              }`}
                            >
                              {method.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#111A22]">
                        {paymentMethod === 'aba_khqr' && (
                          <div className="flex flex-col items-center text-center">
                            <PaymentQrCode seed={qrSeed} />
                            <p className="mt-3 text-xs font-semibold text-slate-900 dark:text-white">
                              Pay to {store?.paymentConfig.abaReceiver ?? 'CLUBKHMER Network'}
                            </p>
                            <p className="mt-1 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                              {formatUsd(cartSummary.subtotalUsd)} · {formatKhr(cartSummary.subtotalUsd, khrRate)}
                            </p>
                          </div>
                        )}
                        {paymentMethod === 'wing' && (
                          <div className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                            <p className="font-semibold text-slate-900 dark:text-white">
                              Wing Account: {store?.paymentConfig.wingReceiver ?? '012 000 000'}
                            </p>
                            <p>
                              Send {formatUsd(cartSummary.subtotalUsd)} ({formatKhr(cartSummary.subtotalUsd, khrRate)}) and enter the TID below.
                            </p>
                          </div>
                        )}
                        {paymentMethod === 'bank_transfer' && (
                          <div className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {store?.paymentConfig.bankReceiver ?? 'ACLEDA / ABA USD Account'}
                            </p>
                            <p>
                              Transfer {formatUsd(cartSummary.subtotalUsd)} and include {verifiedPlayer.username} in the note.
                            </p>
                          </div>
                        )}
                      </div>

                      <div>
                        <label htmlFor="chk-ref" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Payment transaction ID / reference
                        </label>
                        <input
                          id="chk-ref"
                          type="text"
                          required
                          value={paymentReference}
                          onChange={(e) => setPaymentReference(e.target.value)}
                          placeholder="e.g. ABA-892410"
                          className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#111A22] dark:text-white"
                        />
                      </div>

                      <div>
                        <label htmlFor="chk-notes" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Optional note
                        </label>
                        <input
                          id="chk-notes"
                          type="text"
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#00b4df] focus:outline-none dark:border-slate-700 dark:bg-[#111A22] dark:text-white"
                        />
                      </div>
                    </form>
                  )}
                </div>
              )}

              {checkoutStep === 'receipt' && confirmedOrder && (
                <div className="space-y-5">
                  <div className="rounded-xl border border-[#00b4df]/30 bg-[#e8f8fd] p-5 text-center dark:bg-[#082c3a]">
                    <CheckCircle2 className="mx-auto h-10 w-10 text-[#007496] dark:text-[#1abce3]" />
                    <h3 className="mt-3 text-lg font-bold text-slate-900 dark:text-white">
                      Order Submitted
                    </h3>
                    <p className="mt-1 font-mono text-sm font-semibold text-[#007496] dark:text-[#55cceb]">
                      {confirmedOrder.id}
                    </p>
                    <p className="mt-2 text-xs text-slate-700 dark:text-slate-300">
                      Delivering to <span className="font-semibold">{confirmedOrder.playerName}</span> (
                      {confirmedOrder.accountType}) on CLUBKHMER after verifying reference{' '}
                      <span className="font-mono font-semibold">{confirmedOrder.paymentReference}</span>.
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-slate-200 bg-slate-50 px-6 py-4 dark:border-slate-800 dark:bg-[#111A22]">
              {checkoutStep === 'cart' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-600 dark:text-slate-400">Subtotal</span>
                    <div className="text-right">
                      <div className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatUsd(cartSummary.subtotalUsd)}
                      </div>
                      <div className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {formatKhr(cartSummary.subtotalUsd, khrRate)}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={cart.length === 0}
                    onClick={() => {
                      setFormError(null);
                      setCheckoutStep('payment');
                    }}
                    className="flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#007496] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#045e7a] disabled:opacity-50 dark:bg-[#00b4df] dark:text-slate-950"
                  >
                    Continue to Verify & Pay
                  </button>
                </div>
              )}

              {checkoutStep === 'payment' && (
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setCheckoutStep('cart')}
                    className="min-h-[44px] rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    form="custom-checkout-form"
                    disabled={!verifiedPlayer || submitting}
                    className="flex min-h-[44px] flex-1 items-center justify-center rounded-lg bg-[#007496] px-4 text-sm font-semibold text-white disabled:opacity-50 dark:bg-[#00b4df] dark:text-slate-950"
                  >
                    {submitting
                      ? 'Submitting...'
                      : verifiedPlayer
                        ? `Confirm Order (${formatUsd(cartSummary.subtotalUsd)})`
                        : 'Verify Username First'}
                  </button>
                </div>
              )}

              {checkoutStep === 'receipt' && (
                <button
                  type="button"
                  onClick={() => {
                    setCheckoutStep('cart');
                    setDrawerOpen(false);
                  }}
                  className="flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#007496] px-4 text-sm font-semibold text-white dark:bg-[#00b4df] dark:text-slate-950"
                >
                  Done
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
