import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { MobileFrame } from "@/core/ui/MobileFrame";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "HomeOps AI", template: "%s · HomeOps AI" },
  applicationName: "HomeOps AI",
  description: "Escanea tu refri, planea tu menú y compra solo lo que falta.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "HomeOps AI",
  },
  icons: {
    apple: "/icons/apple-touch-icon.png",
  },
  formatDetection: { telephone: false },
  // Next.js emite el estándar `mobile-web-app-capable`; Safari iOS antiguo lee la variante de Apple.
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#2e7d32",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-MX">
      <body>
        <MobileFrame>{children}</MobileFrame>
      </body>
    </html>
  );
}
