import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        onClick={install}
        className="px-3 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-[#262B36] text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#1B1F27] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
      >
        <Download className="w-3.5 h-3.5 text-blue-500" />
        Install Offline App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className="px-3 py-2 text-xs font-medium rounded-lg border border-neutral-200 dark:border-[#262B36] text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-[#1B1F27] whitespace-nowrap shrink-0"
        >
          Install App
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="w-full max-w-sm rounded-xl bg-white dark:bg-[#13161C] border border-neutral-200 dark:border-[#262B36] p-5 shadow-xl space-y-3">
              <h3 className="text-base font-display font-bold">Install Walid Design Kit Offline</h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
                Tap the Share button in Safari, then choose Add to Home Screen to launch Walid Design Kit offline.
              </p>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
