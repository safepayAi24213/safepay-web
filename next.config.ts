import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin the workspace root to this folder. Without this, Next picks up the
  // stray /Users/mac/Documents/package-lock.json and warns about an inferred
  // root. (Next's own warning recommends setting turbopack.root.)
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
