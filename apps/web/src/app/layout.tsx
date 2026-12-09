import type { Metadata, Viewport } from "next";
import { Beth_Ellen, Inter, Inter_Tight, JetBrains_Mono, Lora } from "next/font/google";
import Script from "next/script";
import type { ReactNode } from "react";
import { Providers } from "./providers";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
// Headings + amounts: Inter Tight. The one emphasised headline word: Lora italic. The wordmark only: Beth Ellen.
const display = Inter_Tight({ subsets: ["latin"], weight: "500", variable: "--font-inter-tight", display: "swap" });
const accent = Lora({ subsets: ["latin"], weight: "400", style: "italic", variable: "--font-lora", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-jetbrains", display: "swap" }); // receipts + labels
const script = Beth_Ellen({ subsets: ["latin"], weight: "400", variable: "--font-beth-ellen", display: "swap" });

export const metadata: Metadata = {
  title: { default: "SplitGuys", template: "%s · SplitGuys" },
  description: "Split expenses with friends. Open source.",
  appleWebApp: { title: "SplitGuys", statusBarStyle: "default" }, // iPhone "Add to Home Screen"
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
};
export const viewport: Viewport = {
  themeColor: "#F7F5F0", // public pages are always light; (app)/layout adds the dark variant
};

// Theme override (Account → Light/Dark/System) applied before paint to avoid a flash.
const themeScript = `try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${inter.variable} ${display.variable} ${accent.variable} ${script.variable} ${mono.variable}`} suppressHydrationWarning>
      <body>
        <Script id="theme" strategy="beforeInteractive">{themeScript}</Script>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
