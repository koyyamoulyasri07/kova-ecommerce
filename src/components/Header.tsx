import { useEffect, useRef, useState } from 'react';
import {
  Heart,
  Menu,
  Moon,
  Search,
  ShoppingBag,
  Sun,
  User,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { formatMoney } from '../lib/format.ts';
import type { StoreSettings, UserProfile } from '../types.ts';
import { MediaImage } from './MediaImage.tsx';

interface Suggestion {
  id: number;
  slug: string;
  name: string;
  priceCents: number;
  category: string;
  imageUrl: string;
}

interface HeaderProps {
  route: string;
  navigate: (to: string) => void;
  user: UserProfile | null;
  cartCount: number;
  wishlistCount: number;
  dark: boolean;
  onToggleDark: () => void;
  currency: 'USD' | 'INR';
  onToggleCurrency: () => void;
  onOpenCart: () => void;
  onOpenAuth: () => void;
  announcement?: StoreSettings['announcement'];
}

export function Header({
  route,
  navigate,
  user,
  cartCount,
  wishlistCount,
  dark,
  onToggleDark,
  currency,
  onToggleCurrency,
  onOpenCart,
  onOpenAuth,
  announcement,
}: HeaderProps) {
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 60);
    }
  }, [searchOpen]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await apiFetch<{ suggestions: Suggestion[] }>(
          `/api/products/suggest?q=${encodeURIComponent(trimmed)}`,
        );
        setSuggestions(res.suggestions || []);
      } catch {
        setSuggestions([]);
      } finally {
        setSearching(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [query]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      navigate(`/shop?search=${encodeURIComponent(query.trim())}`);
      setSearchOpen(false);
      setQuery('');
    }
  };

  const navLinks = [
    { label: 'Shop', to: '/shop' },
    { label: 'Audio', to: '/shop?category=audio' },
    { label: 'Footwear', to: '/shop?category=footwear' },
    { label: 'Timepieces', to: '/shop?category=timepieces' },
    ...(user?.role === 'admin'
      ? [{ label: 'Admin', to: '/admin' }]
      : [{ label: 'About', to: '/about' }]),
  ];

  return (
    <div className="sticky top-0 z-40">
      {announcement?.enabled && !bannerDismissed && (
        <div className="bg-[#111111] text-white dark:bg-zinc-900 dark:text-zinc-100 border-b border-transparent dark:border-zinc-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-8 flex items-center justify-between gap-4 text-xs">
            <span className="truncate mx-auto">
              {announcement.text}{' '}
              <button
                type="button"
                onClick={() => navigate('/shop')}
                className="underline underline-offset-2 hover:opacity-80 ml-1 font-medium cursor-pointer"
              >
                {announcement.linkText || 'Shop'}
              </button>
            </span>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              aria-label="Dismiss announcement"
              className="p-1 hover:opacity-75 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <header className="bg-[#FAFAFA]/95 dark:bg-[#0A0A0B]/95 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Brand wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle menu"
              className="md:hidden p-2 -ml-2 text-zinc-700 dark:text-zinc-300 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="font-display font-bold text-xl tracking-[0.14em] text-[#111111] dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              KOVA
            </button>
          </div>

          {/* Zone 2: Clean single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-600 dark:text-zinc-400">
            {navLinks.map((link) => {
              const isActive =
                link.to === '/shop'
                  ? route === '/shop'
                  : route.startsWith(link.to);
              return (
                <button
                  key={link.label}
                  type="button"
                  onClick={() => navigate(link.to)}
                  className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer hover:text-[#111111] dark:hover:text-white ${
                    isActive
                      ? 'text-[#111111] dark:text-white underline underline-offset-8 decoration-2'
                      : ''
                  }`}
                >
                  {link.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Essential commerce affordances */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleCurrency}
              title="Toggle currency"
              className="hidden sm:inline-flex px-2 py-1 text-xs font-mono text-zinc-600 dark:text-zinc-400 hover:text-[#111111] dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              {currency}
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search catalog"
              className="p-2 text-zinc-700 dark:text-zinc-300 hover:text-[#111111] dark:hover:text-white cursor-pointer"
            >
              <Search className="w-[18px] h-[18px]" />
            </button>

            <button
              type="button"
              onClick={onToggleDark}
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 text-zinc-700 dark:text-zinc-300 hover:text-[#111111] dark:hover:text-white cursor-pointer"
            >
              {dark ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>

            <button
              type="button"
              onClick={() => navigate('/wishlist')}
              aria-label="Wishlist"
              className="relative p-2 text-zinc-700 dark:text-zinc-300 hover:text-[#111111] dark:hover:text-white cursor-pointer"
            >
              <Heart className="w-[18px] h-[18px]" />
              {wishlistCount > 0 && (
                <span className="absolute top-1 right-1 text-[10px] font-mono font-semibold text-[#111111] dark:text-white bg-zinc-200 dark:bg-zinc-700 rounded-full min-w-[15px] h-[15px] flex items-center justify-center px-0.5 tabular-nums">
                  {wishlistCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => (user ? navigate('/account') : onOpenAuth())}
              aria-label="Account"
              className="p-2 text-zinc-700 dark:text-zinc-300 hover:text-[#111111] dark:hover:text-white flex items-center gap-1.5 cursor-pointer"
            >
              <User className="w-[18px] h-[18px]" />
              {user && (
                <span className="hidden lg:inline text-xs font-medium max-w-[90px] truncate">
                  {user.name.split(' ')[0]}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenCart}
              aria-label="Shopping bag"
              className="relative p-2 text-zinc-700 dark:text-zinc-300 hover:text-[#111111] dark:hover:text-white flex items-center gap-1 cursor-pointer"
            >
              <ShoppingBag className="w-[18px] h-[18px]" />
              <span className="text-xs font-mono tabular-nums">{cartCount}</span>
            </button>
          </div>
        </div>

        {/* Live Search Autocomplete Panel */}
        {searchOpen && (
          <div className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214]">
            <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4">
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-3">
                <Search className="w-4 h-4 text-zinc-400 shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search headphones, runners, chronographs, lamps..."
                  className="w-full bg-transparent text-sm text-[#111111] dark:text-white placeholder:text-zinc-400 outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="text-xs text-zinc-500 hover:text-[#111111] dark:hover:text-white cursor-pointer"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  aria-label="Close search"
                  className="p-1 text-zinc-500 hover:text-[#111111] dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </form>

              {(searching || suggestions.length > 0 || query.trim().length > 1) && (
                <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                  {searching ? (
                    <p className="text-xs text-zinc-500">Searching catalog...</p>
                  ) : suggestions.length === 0 ? (
                    <p className="text-xs text-zinc-500">No direct matches for &ldquo;{query}&rdquo;.</p>
                  ) : (
                    <div className="grid sm:grid-cols-2 gap-3">
                      {suggestions.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            navigate(`/product/${s.slug}`);
                            setSearchOpen(false);
                            setQuery('');
                          }}
                          className="flex items-center gap-3 text-left p-2 rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-800/70 transition-colors cursor-pointer"
                        >
                          <MediaImage
                            src={s.imageUrl}
                            alt={s.name}
                            className="w-14 h-11 object-cover rounded bg-zinc-100 dark:bg-zinc-800 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[#111111] dark:text-white truncate">
                              {s.name}
                            </div>
                            <div className="text-xs text-zinc-500 font-mono tabular-nums">
                              {s.category} · {formatMoney(s.priceCents, currency)}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <nav className="md:hidden border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121214] px-4 py-4 flex flex-col gap-3 text-sm font-medium">
            {navLinks.map((link) => (
              <button
                key={link.label}
                type="button"
                onClick={() => {
                  navigate(link.to);
                  setMobileMenuOpen(false);
                }}
                className="text-left py-2 text-zinc-800 dark:text-zinc-200 border-b border-zinc-100 dark:border-zinc-800/60 last:border-0 cursor-pointer"
              >
                {link.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                onToggleCurrency();
                setMobileMenuOpen(false);
              }}
              className="text-left py-2 text-zinc-500 font-mono text-xs cursor-pointer"
            >
              Currency: {currency} (tap to switch)
            </button>
          </nav>
        )}
      </header>
    </div>
  );
}
