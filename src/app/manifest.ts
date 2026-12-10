import type { MetadataRoute } from "next";

/** Manifest de la PWA (constitución II): instalable desde Safari con «Agregar a inicio». */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "HomeOps AI",
    short_name: "HomeOps",
    description: "Escanea tu refri, planea tu menú y compra solo lo que falta.",
    lang: "es-MX",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#2e7d32",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
