// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { imagetools } from "vite-imagetools";

const dirname = path.dirname(fileURLToPath(import.meta.url));


export default defineConfig({
  // Perf: build-time AVIF/WebP variants for the bundled photography, so the
  // marketing pages ship a fraction of the original JPEG weight.
  plugins: [imagetools()],
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    resolve: {
      alias: [
        // tslib@1 (pulled in by pdf-lib) ships an ESM shim that default-imports its
        // own UMD file; under the bundler's CJS interop that default is undefined and
        // destructuring `__extends` throws. Point at the real ESM build instead.
        { find: /^tslib$/, replacement: "tslib/tslib.es6.js" },
        // React Email needs entities v4; a nested v7 copy drops ./lib/decode.js and
        // breaks SSR, so pin every entities import at the hoisted 4.5.0 install.
        {
          find: /^entities\/lib\/decode\.js$/,
          replacement: path.resolve(dirname, "node_modules/entities/lib/decode.js"),
        },
        {
          find: /^entities\/lib\/encode\.js$/,
          replacement: path.resolve(dirname, "node_modules/entities/lib/encode.js"),
        },
        { find: /^entities$/, replacement: path.resolve(dirname, "node_modules/entities") },
      ],
    },
  },
});

