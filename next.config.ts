import type { NextConfig } from "next";

// HomeOps AI no usa Cache Components: todas las pantallas dependen de la sesión del usuario y de
// RLS, así que se renderizan de forma dinámica en cada petición (research R1).
const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
