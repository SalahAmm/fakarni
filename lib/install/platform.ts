export type InstallPlatform =
  | "installed"
  | "promptable"
  | "ios"
  | "in-app"
  | "desktop"
  | "unsupported";

export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  );
}

export function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
}

export function isInAppBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  return /FBAN|FBAV|Instagram|WhatsApp|Line\/|Snapchat/i.test(navigator.userAgent);
}

export function detectInstallPlatform(hasPrompt: boolean): InstallPlatform {
  if (isStandalone()) return "installed";
  if (isInAppBrowser()) return "in-app";
  if (isIos()) return "ios";
  if (hasPrompt) return "promptable";
  if (typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches) {
    return "unsupported";
  }
  return "desktop";
}
