"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, Share, X } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Chrome/Edge/Android fire this before offering install; it is not in lib.dom yet. */
type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISSED_KEY = "paytrail:installDismissedAt";
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function recentlyDismissed(): boolean {
  try {
    const at = Number(window.localStorage.getItem(DISMISSED_KEY));
    return Number.isFinite(at) && at > 0 && Date.now() - at < SNOOZE_MS;
  } catch {
    return false; // storage blocked: just show the prompt
  }
}

function rememberDismissal() {
  try {
    window.localStorage.setItem(DISMISSED_KEY, String(Date.now()));
  } catch {
    // ignore
  }
}

const noopSubscribe = () => () => {};

/** iPhone/iPad never fire beforeinstallprompt, so they get a manual hint instead. */
function showIosHint(): boolean {
  const ua = navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua) || (ua.includes("Mac") && navigator.maxTouchPoints > 1);
  return isIos && !isStandalone() && !recentlyDismissed();
}

/** Install banner: the native prompt where available, "Add to Home Screen" instructions on iOS. */
export function InstallPrompt() {
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);
  const [hidden, setHidden] = useState(false);
  const iosHint = useSyncExternalStore(noopSubscribe, showIosHint, () => false);

  useEffect(() => {
    function onBeforeInstall(e: Event) {
      e.preventDefault(); // keep the event so the banner can trigger it
      if (isStandalone() || recentlyDismissed()) return;
      setInstallEvent(e as InstallEvent);
    }
    function onInstalled() {
      setInstallEvent(null);
    }
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (hidden || (!installEvent && !iosHint)) return null;

  function dismiss() {
    rememberDismissal();
    setHidden(true);
  }

  async function install() {
    if (!installEvent) return;
    await installEvent.prompt();
    const { outcome } = await installEvent.userChoice;
    // The event can only be used once
    setInstallEvent(null);
    if (outcome === "dismissed") rememberDismissal();
  }

  return (
    <div
      role="region"
      aria-label="Install PayTrail"
      className="fixed inset-x-3 bottom-24 z-40 rounded-xl border bg-background p-3 shadow-lg md:inset-x-auto md:bottom-4 md:right-4 md:w-80"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-semibold">Install PayTrail</p>
          {installEvent ? (
            <p className="text-xs text-muted-foreground">
              Add it to your home screen for one-tap access, like an app.
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Tap <Share className="mx-0.5 inline size-3.5 align-text-bottom" aria-label="Share" /> in Safari, then
              &quot;Add to Home Screen&quot;.
            </p>
          )}
          {installEvent && (
            <Button size="sm" className="mt-1" onClick={install}>
              <Download aria-hidden /> Install
            </Button>
          )}
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Not now" onClick={dismiss}>
          <X aria-hidden />
        </Button>
      </div>
    </div>
  );
}
