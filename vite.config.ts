import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// A classic script after the root element also works when opened via file://.
function finalizePortableHtml(): Plugin {
  return {
    name: 'finalize-portable-html',
    enforce: 'post',
    closeBundle() {
      const distDir = path.resolve('dist');
      const indexPath = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexPath)) return;

      let html = fs.readFileSync(indexPath, 'utf-8');
      let extractedScript = '';
      html = html.replace(
        /<script\b[^>]*>([\s\S]*?)<\/script>/i,
        (_m, code: string) => {
          extractedScript = code;
          return '';
        }
      );

      if (extractedScript.length < 10000) {
        throw new Error(`Expected inlined JS bundle (>10KB), got ${extractedScript.length} chars!`);
      }

      html = html.replace(/<style\s+rel="stylesheet"\s+crossorigin>/gi, '<style>');
      html = html.replace(
        '</body>',
        () => `  <script>\n${extractedScript}\n  </script>\n  </body>`
      );

      fs.writeFileSync(indexPath, html, 'utf-8');
      fs.writeFileSync(path.join(distDir, 'xv6_vm_gauntlet_portable.html'), html, 'utf-8');
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile(), finalizePortableHtml()],
  build: {
    target: 'es2022',
    assetsInlineLimit: 100000000,
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        format: 'iife',
        inlineDynamicImports: true,
      },
    },
  },
});
