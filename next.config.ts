import type { NextConfig } from "next";

const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin
  : "";
const dev = process.env.NODE_ENV !== "production";
const csp = [
  "default-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  // Next inlines its bootstrap script; 'unsafe-eval' is only needed by the dev server.
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  `connect-src 'self' ${supabaseHost}${dev ? " ws:" : ""}`.trim(),
  "frame-src 'self'",
  "frame-ancestors 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const nextConfig: NextConfig = {
  // Native or WASM packages that must be loaded from node_modules, not bundled.
  serverExternalPackages: ["@electric-sql/pglite", "@napi-rs/canvas", "pdfjs-dist", "sharp", "postgres"],
  // Files the server opens by path at run time.
  outputFileTracingIncludes: {
    "/api/**": [
      "./public/fonts/*.ttf",
      "./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
      "./node_modules/pdfjs-dist/standard_fonts/**",
      "./node_modules/pdfjs-dist/cmaps/**",
      "./node_modules/@napi-rs/canvas*/**",
    ],
  },
  // Never ship local data, and leave out binaries Vercel's glibc runtime cannot use.
  outputFileTracingExcludes: {
    "/**": [
      "./.data/**",
      "./tests/**",
      "./docs/**",
      "./scripts/**",
      "./*.pdf",
      "./node_modules/@napi-rs/canvas-*-musl/**",
      "./node_modules/@img/*musl*/**",
      "./node_modules/@img/sharp-wasm32/**",
    ],
  },
  // Keep the project folder free of generated tooling files.
  agentRules: false,
  experimental: { agentUpgrade: false },
  poweredByHeader: false,
  images: { formats: ["image/webp"] },
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
  async headers() {
    return [
      {
        // API file responses set their own, stricter policy.
        source: "/((?!api/).*)",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
        ],
      },
    ];
  },
};
export default nextConfig;
