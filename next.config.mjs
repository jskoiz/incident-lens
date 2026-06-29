/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Cerebras credentials are read server-side only and never exposed to the client.
  env: {
    NEXT_PUBLIC_DEFAULT_MODEL: process.env.CEREBRAS_MODEL || "gemma-4-31b",
  },
};

export default nextConfig;
