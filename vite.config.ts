import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

export default defineConfig({
  base: './',
  plugins: [{
    name: 'distribution-notices',
    generateBundle() {
      const licenses = [
        ['LICENSE', 'LICENSE'],
        ['licenses/DM-Sans.txt', 'src/assets/DM-Sans-LICENSE.txt'],
        ...['react', 'react-dom', 'scheduler'].map(name => ['licenses/' + name + '.txt', 'node_modules/' + name + '/LICENSE']),
      ];
      for (const [fileName, source] of licenses) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(source) });
      }
    },
  }],
});
