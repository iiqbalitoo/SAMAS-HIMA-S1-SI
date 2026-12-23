import { bindings, defineConfig } from "cf/config";
import * as astroWorker from "@astrojs/cloudflare/entrypoints/server" with {
  type: "cf-worker",
};

export default defineConfig({
  worker: {
    name: "hima-si-reporting",
    compatibilityDate: "2026-12-23",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: astroWorker,
    env: {
      DB: bindings.d1({ name: "hima-si-reporting" }),
    },
    observability: {
      enabled: true,
    },
  },
});
