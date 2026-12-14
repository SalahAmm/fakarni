import { Inter, Noto_Sans_Arabic } from "next/font/google";

export const latin = Inter({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--font-latin",
  display: "swap",
  preload: true,
  adjustFontFallback: true,
  fallback: ["system-ui", "-apple-system", "Segoe UI", "sans-serif"],
});

export const arabic = Noto_Sans_Arabic({
  subsets: ["arabic"],
  weight: "variable",
  variable: "--font-arabic",
  display: "swap",
  preload: true,
  adjustFontFallback: true,
  fallback: ["system-ui", "Tahoma", "sans-serif"],
});
