import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import withSerwistInit from "@serwist/next";

const nextConfig: NextConfig = {
  // A package-lock.json in a parent folder (for example C:\Users\you) confuses root detection
  turbopack: { root: process.cwd() },
};

// @serwist/next is a webpack plugin, so it is set up only for `next build --webpack`. Even creating it
// makes it warn under Turbopack, so `next dev` and `next start` get the plain config: a fast dev
// server and no service worker caching anything while developing.
export default function config(phase: string): NextConfig {
  if (phase !== PHASE_PRODUCTION_BUILD) return nextConfig;

  // Revision for the precached offline page: the commit when git is available (it is not on every
  // build machine), otherwise a fresh id per build.
  const revision = spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf-8" }).stdout?.trim() || randomUUID();

  const withSerwist = withSerwistInit({
    swSrc: "src/app/sw.ts",
    swDest: "public/sw.js",
    additionalPrecacheEntries: [{ url: "/~offline", revision }],
    // A reload when the connection returns would wipe a half-filled payment form
    reloadOnOnline: false,
  });
  return withSerwist(nextConfig);
}
