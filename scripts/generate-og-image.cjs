// Generates a simplified, lightweight `public/og-image.png` (800x420) by
// rendering the actual built homepage (`/`) in headless Chromium with chrome,
// headline, subheadline, and CTAs hidden — zero duplicated copy or styles to
// maintain manually.
//
// Usage:
//   npm run generate:og                # builds site, renders `/`, writes public/og-image.png
//   npm run generate:og -- --no-build  # skips `astro build` and serves existing `dist/`
//   OG_URL=http://localhost:4321 npm run generate:og  # captures a running server directly

const { execFileSync } = require("child_process");
const fs = require("fs");
const http = require("http");
const path = require("path");
const sharp = require("sharp");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const DIST_DIR = path.join(ROOT, "dist");
const OUTPUT_PATH = path.join(ROOT, "public", "og-image.png");

// Reduced-resolution 1.905:1 Open Graph card (clears every platform's >=600px
// large-card threshold while staying compact and fast to load).
const OG_W = 800;
const OG_H = 420;
const OG_ASPECT = OG_W / OG_H;

// Matches `<NycHero>`'s 620px desktop height at exact 1.905:1 OG aspect ratio
// with `<header>` hidden.
const INITIAL_VIEWPORT = {
  width: Math.round(620 * OG_ASPECT),
  height: 620,
};

// Hide site chrome and hero text/CTAs so the OG card stays a clean, simplified
// visual render of the homepage scene.
const SIMPLIFY_CSS = `
  header,
  footer,
  .skip-link,
  main > section:first-of-type > :not(#nyc-hero-bg-layer) {
    display: none !important;
  }
`;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

function startStaticServer(rootDir) {
  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent((req.url || "/").split("?")[0]);
    let filePath = path.join(
      rootDir,
      pathname === "/" ? "index.html" : pathname,
    );
    if (!filePath.startsWith(rootDir)) {
      res.writeHead(403);
      res.end("Forbidden");
      return;
    }
    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, "index.html");
    }
    if (!fs.existsSync(filePath)) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
    });
    fs.createReadStream(filePath).pipe(res);
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}/?season=classic` });
    });
  });
}

async function waitForHeroPaint(page) {
  await page.evaluate(() => document.fonts.ready);

  // Wait for `<NycBackground>` (`client:only="react"`) to finish loading and
  // drawing `skyline.png` onto its canvas.
  await page
    .waitForFunction(
      () => {
        const canvas = document.querySelector("#nyc-hero-bg-layer canvas");
        if (!canvas || canvas.width === 0 || canvas.height === 0) return false;
        const ctx = canvas.getContext("2d");
        if (!ctx) return true;
        const y = Math.floor(canvas.height * 0.85);
        const row = ctx.getImageData(0, y, canvas.width, 1).data;
        for (let i = 3; i < row.length; i += 4) {
          if (row[i] > 0) return true;
        }
        return false;
      },
      { timeout: 10_000 },
    )
    .catch(() => {
      console.warn("Warning: timed out waiting for NYC skyline canvas paint.");
    });

  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
}

async function main() {
  const skipBuild = process.argv.includes("--no-build");
  let targetUrl = process.env.OG_URL || "";
  let server = null;

  if (!targetUrl) {
    if (!skipBuild || !fs.existsSync(path.join(DIST_DIR, "index.html"))) {
      console.log("Building site for OG capture...");
      execFileSync(
        process.platform === "win32" ? "npm.cmd" : "npm",
        ["run", "build"],
        { cwd: ROOT, stdio: "inherit" },
      );
    }
    const started = await startStaticServer(DIST_DIR);
    server = started.server;
    targetUrl = started.url;
  }

  const captureUrl = new URL(targetUrl);
  if (!captureUrl.searchParams.has("season")) {
    captureUrl.searchParams.set("season", "classic");
  }
  if (!captureUrl.searchParams.has("mode")) {
    captureUrl.searchParams.set("mode", "dark");
  }

  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: INITIAL_VIEWPORT,
      deviceScaleFactor: 1,
      reducedMotion: "reduce",
      colorScheme: "dark",
    });

    const page = await context.newPage();

    // Avoid sending fake analytics hits during OG capture.
    await page.route("**/*", (route) => {
      const host = new URL(route.request().url()).hostname;
      if (
        host.includes("googletagmanager.com") ||
        host.includes("google-analytics.com")
      ) {
        return route.abort();
      }
      return route.continue();
    });

    await page.goto(captureUrl.toString(), { waitUntil: "networkidle" });
    await page.addStyleTag({ content: SIMPLIFY_CSS });
    await waitForHeroPaint(page);

    // Frame `<NycHero>` cleanly at exact OG aspect ratio if hero height changes.
    const heroHeight = await page.evaluate(() => {
      const hero = document.querySelector("main > section");
      return hero ? Math.round(hero.getBoundingClientRect().height) : 0;
    });
    if (
      heroHeight >= 400 &&
      heroHeight <= 900 &&
      heroHeight !== INITIAL_VIEWPORT.height
    ) {
      await page.setViewportSize({
        width: Math.round(heroHeight * OG_ASPECT),
        height: heroHeight,
      });
      await waitForHeroPaint(page);
    }

    const rawPng = await page.screenshot({ type: "png" });
    await sharp(rawPng)
      .resize(OG_W, OG_H, { kernel: sharp.kernel.lanczos3 })
      .png({ compressionLevel: 9, palette: true, quality: 88, effort: 10 })
      .toFile(OUTPUT_PATH);

    const distOg = path.join(DIST_DIR, "og-image.png");
    if (fs.existsSync(DIST_DIR)) {
      fs.copyFileSync(OUTPUT_PATH, distOg);
    }

    const { size } = fs.statSync(OUTPUT_PATH);
    console.log(
      `og-image.png written (${OG_W}x${OG_H}, ${(size / 1024).toFixed(1)} KB)`,
    );
  } finally {
    await browser.close();
    if (server) server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
