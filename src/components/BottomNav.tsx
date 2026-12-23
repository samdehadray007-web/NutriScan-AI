import React from 'react';
import { motion } from 'framer-motion';
import { CalendarCheck2, ScanLine, Sparkles, TrendingUp, Settings } from 'lucide-react';

export type AppTab = 'today' | 'scan' | 'coach' | 'progress' | 'settings';

interface BottomNavProps {
  activeTab: AppTab;
  onSelect: (tab: AppTab) => void;
}

const NAV_ITEMS: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'today', label: 'Today', icon: CalendarCheck2 },
  { id: 'coach', label: 'Coach', icon: Sparkles },
  { id: 'scan', label: 'Scan', icon: ScanLine },
  { id: 'progress', label: 'Progress', icon: TrendingUp },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, onSelect }) => {
  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 inset-x-0 z-40 bg-[#0d0d11]/95 backdrop-blur-xl border-t border-zinc-800/80 pb-safe"
    >
      <div className="max-w-lg mx-auto grid grid-cols-5 items-center h-16 px-1">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          const isScan = id === 'scan';

          if (isScan) {
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelect(id)}
                aria-current={isActive ? 'page' : undefined}
                className="flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer group"
              >
                <motion.span
                  whileTap={{ scale: 0.92 }}
                  transition={{ type: 'spring', stiffness: 450, damping: 24 }}
                  className={`w-11 h-11 -mt-5 rounded-2xl flex items-center justify-center shadow-lg transition-colors ${
                    isActive
                      ? 'bg-emerald-400 text-zinc-950 shadow-emerald-500/30'
                      : 'bg-zinc-100 text-zinc-950 group-hover:bg-emerald-400'
                  }`}
                >
                  <Icon className="w-5 h-5 stroke-[2.2]" />
                </motion.span>
                <span
                  className={`text-[10px] font-semibold tracking-tight ${
                    isActive ? 'text-emerald-400' : 'text-zinc-400'
                  }`}
                >
                  {label}
                </span>
              </button>
            );
          }

          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              aria-current={isActive ? 'page' : undefined}
              className="flex flex-col items-center justify-center gap-1 h-full min-h-[44px] cursor-pointer transition-colors"
            >
              <Icon
                className={`w-5 h-5 transition-colors ${
                  isActive ? 'text-emerald-400 stroke-[2.3]' : 'text-zinc-500 stroke-[1.8]'
                }`}
              />
              <span
                className={`text-[10px] font-medium tracking-tight ${
                  isActive ? 'text-zinc-100' : 'text-zinc-500'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
