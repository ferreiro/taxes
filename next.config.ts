import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // Pin the workspace root to this project. A stray package.json/lockfile in a
  // parent directory (e.g. ~/package.json) otherwise makes Turbopack infer the
  // wrong root and fail to resolve modules like `tw-animate-css`.
  turbopack: {
    root: path.resolve(__dirname),
  },
};

export default nextConfig;
