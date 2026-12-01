import React from 'react';
import { Car, Film, MapPin } from 'lucide-react';

export type WorkspaceTab = 'drive' | 'atlas' | 'cinereel';

interface WorkspaceHeaderProps {
  activeTab: WorkspaceTab;
  captureCount: number;
  onSelectTab: (tab: WorkspaceTab) => void;
}

export const WorkspaceHeader: React.FC<WorkspaceHeaderProps> = ({
  activeTab,
  captureCount,
  onSelectTab,
}) => {
  const tabs: Array<{
    id: WorkspaceTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    { id: 'drive', label: '3D Drive', icon: <Car className="w-3.5 h-3.5" /> },
    { id: 'atlas', label: 'Bengaluru Atlas', icon: <MapPin className="w-3.5 h-3.5" /> },
    {
      id: 'cinereel',
      label: 'CineReel Lab',
      icon: <Film className="w-3.5 h-3.5" />,
      badge: captureCount > 0 ? captureCount : undefined,
    },
  ];

  return (
    <nav
      aria-label="Workspace Switcher"
      data-testid="workspace-switcher"
      className="absolute top-3 left-1/2 -translate-x-1/2 z-40 pointer-events-auto flex items-center gap-1 rounded-2xl border border-stone-700/90 p-1 shadow-2xl"
      style={{ backgroundColor: 'rgba(14, 18, 24, 0.94)' }}
    >
      {tabs.map((tab) => {
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            data-testid={`tab-${tab.id}`}
            onClick={(e) => {
              e.currentTarget.blur();
              onSelectTab(tab.id);
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold tracking-wide flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              active
                ? 'bg-yellow-400 text-stone-950 shadow-sm'
                : 'text-stone-200 hover:bg-stone-800 hover:text-yellow-300'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span
                className={`px-1.5 py-0.2 rounded-md text-[10px] font-black tabular-nums ${
                  active ? 'bg-stone-950 text-yellow-300' : 'bg-emerald-600 text-white'
                }`}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
};
