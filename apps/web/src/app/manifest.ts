import type { MetadataRoute } from "next";

// Served at /manifest.webmanifest. Lets iPhone/Android users install the web app; no service worker.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SplitGuys",
    short_name: "SplitGuys",
    description: "Split expenses with friends. Open source.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#F7F5F0", // --bg (paper)
    theme_color: "#F7F5F0",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
