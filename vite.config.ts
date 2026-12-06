import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));

// 메인 앱 + experiments/<이름>/index.html 을 자동으로 찾아 각각 별도 페이지로 빌드합니다.
const input: Record<string, string> = { main: path.resolve(root, "index.html") };
const expDir = path.resolve(root, "experiments");
if (fs.existsSync(expDir)) {
  for (const name of fs.readdirSync(expDir)) {
    const html = path.join(expDir, name, "index.html");
    if (fs.existsSync(html)) input[`exp-${name}`] = html;
  }
}

export default defineConfig({
  // GitHub Actions 에서는 BASE_PATH=/<repo>/ 로 빌드합니다. 로컬 개발은 "/".
  base: process.env.BASE_PATH || "/",
  plugins: [react()],
  build: { rollupOptions: { input } },
});
