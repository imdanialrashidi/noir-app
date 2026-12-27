import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "io.github.imdanialrashidi.noir",
  appName: "NOIR",
  webDir: "dist",
  loggingBehavior: "none",
  plugins: {
    SystemBars: {
      style: "DARK",
      insetsHandling: "native",
      initialViewportFitValueHint: "cover",
    },
  },
  server: { appStartPath: "/app/index.html" },
};
export default config;
