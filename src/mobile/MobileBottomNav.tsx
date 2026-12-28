import { AnimatePresence, motion } from 'framer-motion';
import { Home, Play, Plus, Settings, Shield, Square, Users } from 'lucide-react';
import type { AppLanguage } from '../types/account';
import { getMobileDir, getMobileStrings } from './mobileStrings';

export type MobileTab = 'home' | 'accounts' | 'shield' | 'settings';

interface MobileBottomNavProps {
  language: AppLanguage;
  activeTab: MobileTab;
  quickOpen: boolean;
  onSelectTab: (tab: MobileTab) => void;
  onToggleQuick: () => void;
  onCloseQuick: () => void;
  onNewAccount: () => void;
  onOpenAll: () => void;
  onCloseAll: () => void;
}

/**
 * Clean floating liquid-glass bottom dock with sliding active bubble
 * and non-duplicating 4-action expanding '+' quick sheet.
 */
export function MobileBottomNav({
  language,
  activeTab,
  quickOpen,
  onSelectTab,
  onToggleQuick,
  onCloseQuick,
  onNewAccount,
  onOpenAll,
  onCloseAll,
}: MobileBottomNavProps) {
  const t = getMobileStrings(language);
  const dir = getMobileDir(language);

  const tabs: Array<{ id: MobileTab; label: string; icon: typeof Home }> = [
    { id: 'home', label: t.navHome, icon: Home },
    { id: 'accounts', label: t.navAccounts, icon: Users },
    { id: 'shield', label: t.navShield, icon: Shield },
    { id: 'settings', label: t.navSettings, icon: Settings },
  ];

  const quickActions = [
    {
      id: 'new',
      label: t.actionNewAccount,
      icon: Plus,
      tone: 'text-lime-300 bg-lime-400/15 border-lime-300/25',
      onClick: () => {
        onCloseQuick();
        onNewAccount();
      },
    },
    {
      id: 'open-all',
      label: t.actionOpenAll,
      icon: Play,
      tone: 'text-sky-300 bg-sky-400/15 border-sky-300/25',
      onClick: () => {
        onCloseQuick();
        onOpenAll();
      },
    },
    {
      id: 'close-all',
      label: t.actionCloseAll,
      icon: Square,
      tone: 'text-rose-300 bg-rose-400/15 border-rose-300/25',
      onClick: () => {
        onCloseQuick();
        onCloseAll();
      },
    },
    {
      id: 'tunnels',
      label: t.actionTunnels,
      icon: Shield,
      tone: 'text-emerald-300 bg-emerald-400/15 border-emerald-300/25',
      onClick: () => {
        onCloseQuick();
        onSelectTab('shield');
      },
    },
  ];

  return (
    <>
      <AnimatePresence>
        {quickOpen && (
          <motion.button
            type="button"
            aria-label={t.close}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onCloseQuick}
            className="absolute inset-0 z-30 bg-black/55 backdrop-blur-[3px]"
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {quickOpen && (
          <motion.div
            dir={dir}
            initial={{ opacity: 0, y: 20, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 430, damping: 28 }}
            className="absolute inset-x-4 bottom-[86px] z-40 rounded-[26px] border border-white/15 bg-[#111620]/90 p-3.5 shadow-[0_24px_60px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-2xl"
          >
            <p className="mb-2.5 px-1 text-[11.5px] font-semibold text-white/50">
              {t.quickMenuTitle}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {quickActions.map((action, idx) => {
                const Icon = action.icon;
                return (
                  <motion.button
                    key={action.id}
                    type="button"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ type: 'spring', stiffness: 460, damping: 26, delay: idx * 0.03 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={action.onClick}
                    className="flex items-center gap-2.5 rounded-2xl border border-white/[0.08] bg-white/[0.04] px-3 py-3 text-start transition-colors hover:bg-white/[0.09]"
                  >
                    <span
                      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${action.tone}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="truncate text-[12.5px] font-semibold text-white/90">
                      {action.label}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div
        dir={dir}
        className="pointer-events-none absolute inset-x-3.5 bottom-3.5 z-40 flex items-center gap-2.5"
      >
        <nav
          aria-label={t.navLabel}
          className="pointer-events-auto relative flex h-[60px] flex-1 items-center justify-around rounded-full border border-white/14 bg-[#11161F]/86 px-1.5 shadow-[0_14px_40px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-2xl"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  onCloseQuick();
                  onSelectTab(tab.id);
                }}
                aria-current={active ? 'page' : undefined}
                aria-label={tab.label}
                className="relative flex h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-full focus-visible:outline-none"
              >
                {active && (
                  <motion.span
                    layoutId="liquid-nav-bubble"
                    transition={{ type: 'spring', stiffness: 420, damping: 30, mass: 0.85 }}
                    className="absolute inset-x-1 inset-y-0 rounded-full border border-white/25 bg-gradient-to-b from-white/[0.20] to-white/[0.06] shadow-[0_6px_18px_rgba(14,165,233,0.22),inset_0_1px_1px_rgba(255,255,255,0.28)]"
                  />
                )}
                <motion.span
                  animate={{ y: active ? -2 : 0, scale: active ? 1.08 : 1 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 26 }}
                  className={`relative z-10 ${active ? 'text-[#38BDF8]' : 'text-white/50'}`}
                >
                  <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.3 : 1.9} />
                </motion.span>
                <span
                  className={`relative z-10 truncate text-[9.5px] font-semibold ${
                    active ? 'text-white' : 'text-white/40'
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </nav>

        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          onClick={onToggleQuick}
          aria-label={quickOpen ? t.close : t.quickMenuTitle}
          aria-expanded={quickOpen}
          style={
            quickOpen
              ? { backgroundColor: '#FFFFFF' }
              : {
                  backgroundColor: '#A3E635',
                  backgroundImage: 'linear-gradient(135deg, #BEF264 0%, #84CC16 100%)',
                }
          }
          className={`pointer-events-auto relative inline-flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-full border shadow-[0_14px_34px_rgba(0,0,0,0.65)] backdrop-blur-2xl transition-colors duration-200 ${
            quickOpen
              ? 'border-white/50 text-[#070B10]'
              : 'border-[#D9F99D]/60 text-[#071104] shadow-[0_10px_28px_rgba(163,230,53,0.42),inset_0_1px_1px_rgba(255,255,255,0.5)]'
          }`}
        >
          <motion.span
            animate={{ rotate: quickOpen ? 45 : 0 }}
            transition={{ type: 'spring', stiffness: 480, damping: 24 }}
            className="inline-flex"
          >
            <Plus className="h-6 w-6" strokeWidth={2.5} />
          </motion.span>
        </motion.button>
      </div>
    </>
  );
}
