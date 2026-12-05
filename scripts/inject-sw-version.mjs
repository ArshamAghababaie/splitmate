import { readFileSync, writeFileSync } from "fs";

// Stamps the service worker cache name with the build id so every deploy
// ships a byte-different sw.js (which is what triggers the browser update).
// `--restore` puts the placeholder back after a local build so the stamped
// file never gets committed; on Vercel the checkout is thrown away anyway.

const swPath = "./public/sw.js";
const PLACEHOLDER = '"splitmate-v__BUILD_ID__"';
const STAMPED = /"splitmate-v[^"_]+"/;
// Normalise first, so a stamp left behind by an interrupted build is reused.
const content = readFileSync(swPath, "utf-8").replace(STAMPED, PLACEHOLDER);

if (process.argv.includes("--restore")) {
  const restored = content.replace(STAMPED, PLACEHOLDER);
  if (restored !== readFileSync(swPath, "utf-8")) {
    writeFileSync(swPath, restored);
    console.log("SW inject: placeholder restored.");
  }
} else {
  const buildId = process.env.VERCEL_GIT_COMMIT_SHA ?? Date.now().toString();
  const updated = content.replace(PLACEHOLDER, `"splitmate-v${buildId}"`);
  if (!content.includes(PLACEHOLDER)) {
    console.error("SW inject: placeholder not found in public/sw.js — refusing to build an unversioned service worker.");
    process.exit(1);
  }
  writeFileSync(swPath, updated);
  console.log(`Service worker versioned: splitmate-v${buildId}`);
}
