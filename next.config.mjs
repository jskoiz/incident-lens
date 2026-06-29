/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Pin the workspace root to this project so a lockfile in a parent directory
  // is not inferred as the root (silences the multiple-lockfiles build warning).
  outputFileTracingRoot: import.meta.dirname,
  // Keep local demos clean: the app has its own provider/runtime status UI.
  devIndicators: false,
  // Cerebras credentials are read server-side only and never exposed to the client.
  env: {
    NEXT_PUBLIC_DEFAULT_MODEL: process.env.CEREBRAS_MODEL || "gemma-4-31b",
  },
};

export default nextConfig;
