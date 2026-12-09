import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  accountId: "d9d8a3bc78f13d4b150638affbdf2da2",
  worker: {
    name: "sportika",
    compatibilityDate: "2026-09-21",
    entrypoint: "../backend/src/worker.ts",
    domains: ["sportika.in", "www.sportika.in"],
    observability: {
      enabled: true,
    },
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: true,
    },
    env: {
      DB: bindings.d1({
        id: "b84ebe66-8838-4ada-a86e-900ad10ca636",
        name: "sportika-db",
      }),
      ASSETS: bindings.assets(),
      GOOGLE_CLIENT_ID: bindings.text("796302541092-v696gqbs584o3mn0ji930unu9fptn01c.apps.googleusercontent.com"),
      ADMIN_EMAIL: bindings.text("rohanpawar4046@gmail.com"),
      RESEND_FROM: bindings.text("Sportika Official <noreply@sportika.in>"),
      MAINTENANCE_MODE: bindings.text("false"),
    },
  },
});
