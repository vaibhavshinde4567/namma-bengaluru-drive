import React from 'react';

interface PhotoModeOverlayProps {
  lastSavedInfo: string | null;
  onCapture: () => void;
  onSendToCineReel: () => void;
  onExit: () => void;
}

export const PhotoModeOverlay: React.FC<PhotoModeOverlayProps> = ({
  lastSavedInfo,
  onCapture,
  onSendToCineReel,
  onExit,
}) => {
  return (
    <div
      data-testid="photo-mode-overlay"
      className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-4"
    >
      <div className="flex items-start justify-end gap-2">
        <div
          className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-stone-600/90 p-1.5 shadow-2xl"
          style={{ backgroundColor: 'rgba(14, 18, 24, 0.86)' }}
        >
          {lastSavedInfo && (
            <span
              data-testid="photo-saved-status"
              className="px-2.5 py-1 text-xs font-extrabold text-emerald-300 tabular-nums"
            >
              {lastSavedInfo}
            </span>
          )}

          <button
            type="button"
            data-testid="capture-photo-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onCapture();
            }}
            aria-label="Save High-Resolution Screenshot"
            className="rounded-xl bg-yellow-400 hover:bg-yellow-300 active:scale-95 text-stone-950 px-3.5 py-2 text-xs font-black uppercase tracking-wider cursor-pointer flex items-center gap-1.5 shadow-md"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span>Save High-Res PNG</span>
          </button>

          <button
            type="button"
            data-testid="send-cinereel-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onSendToCineReel();
            }}
            aria-label="Send Frame to CineReel Lab"
            className="rounded-xl border border-emerald-500/80 bg-emerald-700 hover:bg-emerald-600 active:scale-95 text-white px-3 py-2 text-xs font-black uppercase tracking-wider cursor-pointer flex items-center gap-1.5 shadow-md"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="2" y="4" width="20" height="16" rx="2" />
              <polygon points="10 9 16 12 10 15 10 9" fill="currentColor" />
            </svg>
            <span>Animate in CineReel</span>
          </button>

          <button
            type="button"
            data-testid="exit-photo-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onExit();
            }}
            aria-label="Exit Photo Mode"
            title="Exit Photo Mode [O / Esc]"
            className="rounded-xl border border-stone-600 bg-stone-800/90 hover:border-yellow-400 text-stone-100 px-3 py-2 text-xs font-extrabold uppercase tracking-wider cursor-pointer"
          >
            Exit [Esc]
          </button>
        </div>
      </div>
    </div>
  );
};
