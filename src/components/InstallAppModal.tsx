import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Laptop,
  Monitor,
  Smartphone,
  Terminal,
  X,
} from 'lucide-react';

export const ANDROID_APK_DOWNLOAD_URL =
  'https://github.com/mhdmelbourne28-png/personal-os/releases/latest/download/AureliaOS-Android.apk';

interface InstallAppModalProps {
  open: boolean;
  onClose: () => void;
  canInstallPwa: boolean;
  isStandalonePwa: boolean;
  onInstallPwa: () => Promise<void>;
}

/**
 * Native <dialog> modal built per Modern Web Guidance:
 * - Uses top-layer showModal() without role="dialog" or aria-modal
 * - Supports closedby="any" + pointer-bounds backdrop light-dismiss fallback
 * - Uses CSS overscroll-behavior: contain on dialog:modal & dialog::backdrop (no JS body overflow lock)
 */
export function InstallAppModal({
  open,
  onClose,
  canInstallPwa,
  isStandalonePwa,
  onInstallPwa,
}: InstallAppModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [platformTab, setPlatformTab] = useState<'android' | 'desktop'>('android');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  function handleBackdropClick(e: React.MouseEvent<HTMLDialogElement>) {
    const dialog = dialogRef.current;
    if (!dialog || e.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const clickedOutside =
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom;
    if (clickedOutside) {
      dialog.close();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="install-app-dialog-title"
      onClose={onClose}
      onClick={handleBackdropClick}
      className="atelier-dialog m-auto w-[min(94vw,680px)] max-h-[88dvh] overflow-y-auto rounded-3xl border border-white/[0.12] bg-[#121318] p-0 text-slate-100 shadow-2xl"
    >
      <div className="space-y-5 p-5 sm:p-7">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d8a84e]">
              Aurelia OS • Multi-Device Suite
            </p>
            <h2 id="install-app-dialog-title" className="mt-1 text-xl font-semibold text-slate-100">
              Install Aurelia OS on Android Phone &amp; Desktop PC
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Run Aurelia OS like a native app on Android (scrollable 4-tab APK + Widget) and as a dedicated Desktop PC window without opening browser tabs.
            </p>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close install dialog"
            className="cursor-pointer rounded-xl border border-white/[0.1] bg-white/[0.03] p-2 text-slate-400 transition hover:bg-white/[0.08] hover:text-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Platform Switcher */}
        <div role="tablist" aria-label="Target device platform" className="atelier-tablist">
          <button
            type="button"
            role="tab"
            aria-selected={platformTab === 'android'}
            onClick={() => setPlatformTab('android')}
            className="atelier-tab inline-flex items-center gap-2"
          >
            <Smartphone className="h-4 w-4" aria-hidden="true" />
            <span>Android Phone App (APK &amp; PWA)</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={platformTab === 'desktop'}
            onClick={() => setPlatformTab('desktop')}
            className="atelier-tab inline-flex items-center gap-2"
          >
            <Monitor className="h-4 w-4" aria-hidden="true" />
            <span>Desktop PC App (No Browser)</span>
          </button>
        </div>

        {/* ANDROID SECTION */}
        {platformTab === 'android' && (
          <div className="space-y-4">
            {/* Native Android APK Card */}
            <div className="atelier-well space-y-3 rounded-2xl border border-[#d8a84e]/35 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#d8a84e]/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#f4dfb4]">
                    v2.2.0 • Native Android APK
                  </span>
                  <h3 className="mt-1.5 text-base font-semibold text-slate-100">
                    Direct Aurelia OS Android APK (Watch Cloud Sync + Wake Alerts)
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">
                    36-hour multi-segment Nothing Smartwatch sleep sync (zero fake defaults), Live Health Connect + Battery diagnostics, 1-Tap Watch-to-Web Cloud sync, Guaranteed Morning Backup Wake Alert, all 10 verbatim HRCM™ affirmations with voice playback, Smart Daily To-Do carry-over, and Home-Screen Widget.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={ANDROID_APK_DOWNLOAD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#d8a84e] px-4 py-2.5 text-xs font-semibold text-[#0a0a0c] transition hover:bg-[#e5bc6c]"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Download AureliaOS-Android.apk</span>
                </a>
                <a
                  href="https://github.com/mhdmelbourne28-png/personal-os/releases/latest"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.03] px-3.5 py-2.5 text-xs font-medium text-slate-200 hover:bg-white/[0.08]"
                >
                  <span>Release Notes</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>

              <ol className="list-decimal space-y-1 pl-5 text-[11px] text-slate-400">
                <li>Tap <strong className="text-slate-200">Download AureliaOS-Android.apk</strong> on your Android phone.</li>
                <li>Open the downloaded file and allow <strong className="text-slate-200">Install unknown apps</strong> for Chrome if prompted.</li>
                <li>Long-press your Home Screen → <strong className="text-slate-200">Widgets → Aurelia OS</strong> to pin the Morning Ritual widget.</li>
              </ol>
            </div>

            {/* Web App PWA Card */}
            <div className="atelier-well space-y-3 rounded-2xl p-4 sm:p-5">
              <h3 className="text-sm font-semibold text-slate-100">
                Option 2: Full Aurelia OS Web App on Android (PWA — Smooth Scroll)
              </h3>
              <p className="text-xs leading-relaxed text-slate-400">
                Runs the entire 9-tab Aurelia OS (3-Account Auto-Sync, Cinema Atelier, Fitness Coach, Smart To-Do) full-screen with smooth native vertical touch scrolling and instant cloud updates.
              </p>

              {isStandalonePwa ? (
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Already running as an installed full-screen app!</span>
                </p>
              ) : canInstallPwa ? (
                <button
                  type="button"
                  onClick={() => void onInstallPwa()}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
                >
                  <Smartphone className="h-4 w-4" aria-hidden="true" />
                  <span>Install Aurelia OS Now (1-Tap)</span>
                </button>
              ) : (
                <p className="text-xs text-slate-300">
                  In Android Chrome, tap the <strong className="text-[#d8a84e]">⋮ menu</strong> in the top-right → tap <strong className="text-[#d8a84e]">Add to Home screen / Install app</strong>. (If you installed an older icon, remove it once and reinstall to pick up the new Aurelia OS icon and scroll fix.)
                </p>
              )}
            </div>
          </div>
        )}

        {/* DESKTOP PC SECTION */}
        {platformTab === 'desktop' && (
          <div className="space-y-4">
            {/* Option A: 1-Click Instant Windows / Mac Standalone App Launcher */}
            <div className="atelier-well space-y-3 rounded-2xl border border-[#d8a84e]/35 p-4 sm:p-5">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#d8a84e]/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#f4dfb4]">
                Fastest • 10 Seconds Setup
              </span>
              <h3 className="text-base font-semibold text-slate-100">
                1-Click Aurelia OS Desktop PC Icon (No Browser Tabs or Address Bar)
              </h3>
              <p className="text-xs leading-relaxed text-slate-400">
                Creates a dedicated Desktop &amp; Start Menu app shortcut on your PC that launches Aurelia OS in its own standalone native window—completely separate from your browser tabs.
              </p>

              <div className="flex flex-wrap gap-2.5">
                <a
                  href="/downloads/Install-Aurelia-OS-Windows.bat"
                  download="Install-Aurelia-OS-Windows.bat"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#d8a84e] px-4 py-2.5 text-xs font-semibold text-[#0a0a0c] transition hover:bg-[#e5bc6c]"
                >
                  <Monitor className="h-4 w-4" aria-hidden="true" />
                  <span>Windows 1-Click Desktop Installer (.bat)</span>
                </a>
                <a
                  href="/downloads/Install-Aurelia-OS-Mac.command"
                  download="Install-Aurelia-OS-Mac.command"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.04] px-3.5 py-2.5 text-xs font-medium text-slate-200 hover:bg-white/[0.09]"
                >
                  <Laptop className="h-4 w-4 text-[#d8a84e]" aria-hidden="true" />
                  <span>macOS Launcher (.command)</span>
                </a>
              </div>

              <p className="text-[11px] text-slate-400">
                Or directly in Chrome/Edge on PC: click the <strong className="text-slate-200">Install icon</strong> in the right side of the address bar → pin Aurelia OS to your Windows Taskbar or Mac Dock!
              </p>
            </div>

            {/* Option B: Full Standalone Electron Desktop App */}
            <div className="atelier-well space-y-3 rounded-2xl p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-[#d8a84e]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-slate-100">
                  Option 2: Standalone Aurelia OS Electron App (System Tray + Ctrl+Shift+Space Hotkey)
                </h3>
              </div>
              <p className="text-xs leading-relaxed text-slate-400">
                Includes a full native Desktop PC app in your repository&rsquo;s <code className="atelier-mono text-slate-200">desktop-app/</code> folder with System Tray minimize, Launch-on-PC-Startup, global <code className="atelier-mono text-slate-200">Ctrl+Shift+Space</code> quick summon, and a Windows <code className="atelier-mono text-slate-200">.exe</code> / macOS <code className="atelier-mono text-slate-200">.dmg</code> builder.
              </p>
              <div className="rounded-xl border border-white/[0.08] bg-[#0a0a0c] p-3">
                <code className="atelier-mono block overflow-x-auto text-[11px] text-slate-200">
                  git clone https://github.com/mhdmelbourne28-png/personal-os.git &amp;&amp; cd personal-os/desktop-app &amp;&amp; npm install &amp;&amp; npm start
                </code>
              </div>
              <p className="text-[11px] text-slate-500">
                Want a permanent Windows <code className="atelier-mono text-slate-300">.exe</code> installer? Run <code className="atelier-mono text-slate-300">npm run dist:win</code> inside <code className="atelier-mono text-slate-300">desktop-app/</code>.
              </p>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
