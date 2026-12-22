import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import JSZip from 'jszip';
import { isDesktopAppEnvironment } from '../desktop/windowBridge';
import { buildWindowsSourceZipBlob } from './exportWindowsSourceZip';

describe('Windows Source ZIP Exporter & Desktop Detection', () => {
  it('accurately detects Electron desktop environment via mmdElectron, nexaElectron, or userAgent', () => {
    assert.equal(isDesktopAppEnvironment({}, 'Mozilla/5.0 Chrome/130.0'), false);
    assert.equal(
      isDesktopAppEnvironment({ mmdElectron: { isElectron: true } }, 'Mozilla/5.0'),
      true
    );
    assert.equal(
      isDesktopAppEnvironment({ nexaElectron: { isElectron: true } }, 'Mozilla/5.0'),
      true
    );
    assert.equal(
      isDesktopAppEnvironment({}, 'Mozilla/5.0 Electron/33.2.0 Chrome/130.0'),
      true
    );
  });

  it('packages project source files, electron/main.cjs, electron/preload.cjs, and NSIS-only build-windows.yml into a valid ZIP', async () => {
    const mockRawFiles: Record<string, string> = {
      '/index.html': '<!doctype html><html><head><title>NEXA MUSIC</title></head></html>',
      '/package.json': JSON.stringify({
        name: 'nexa-music',
        version: '1.0.0',
        scripts: { dev: 'vite', build: 'vite build' },
      }),
      '/src/App.tsx': 'export default function App() { return null; }',
    };

    const blob = await buildWindowsSourceZipBlob(mockRawFiles);
    assert.ok(blob.size > 0);

    const buffer = Buffer.from(await blob.arrayBuffer());
    const loadedZip = await JSZip.loadAsync(buffer);

    const fileNames = Object.keys(loadedZip.files);
    assert.ok(fileNames.includes('index.html'));
    assert.ok(fileNames.includes('package.json'));
    assert.ok(fileNames.includes('src/App.tsx'));
    assert.ok(fileNames.includes('electron/main.cjs'));
    assert.ok(fileNames.includes('electron/preload.cjs'));
    assert.ok(fileNames.includes('.github/workflows/build-windows.yml'));

    const preloadContent = await loadedZip.file('electron/preload.cjs')!.async('string');
    assert.ok(preloadContent.includes("exposeInMainWorld('nexaElectron'"));
    assert.ok(preloadContent.includes('setIgnoreMouseEvents'));
    assert.ok(preloadContent.includes('onOpenFiles'));

    const mainContent = await loadedZip.file('electron/main.cjs')!.async('string');
    assert.ok(mainContent.includes('NEXA MUSIC'));
    assert.ok(mainContent.includes('nexa-media'));
    assert.ok(mainContent.includes('mmd:set-ignore-mouse'));
    assert.ok(mainContent.includes('transparent: true'));
    assert.ok(!mainContent.includes('backgroundMaterial'));

    const workflowContent = await loadedZip
      .file('.github/workflows/build-windows.yml')!
      .async('string');
    assert.ok(workflowContent.includes('windows-latest'));
    assert.ok(workflowContent.includes("node-version: '22'"));
    assert.ok(workflowContent.includes('npm install --legacy-peer-deps'));
    assert.ok(workflowContent.includes('npm run generate-icon'));
    assert.ok(workflowContent.includes('npm run build'));
    assert.ok(workflowContent.includes('npx electron-builder --win nsis --x64 --publish never'));
    assert.ok(workflowContent.includes('NEXA-MUSIC-Windows'));
    assert.ok(workflowContent.includes('if-no-files-found: error'));

    const pkgJson = JSON.parse(await loadedZip.file('package.json')!.async('string'));
    assert.equal(pkgJson.main, 'electron/main.cjs');
    assert.equal(pkgJson.productName, 'NEXA MUSIC');
    assert.deepEqual(pkgJson.dependencies, {});
    assert.ok(pkgJson.devDependencies.electron);
    assert.ok(pkgJson.devDependencies['electron-builder']);
    assert.equal(pkgJson.build.win.icon, 'build/icon.ico');
    assert.deepEqual(pkgJson.build.win.target, [{ target: 'nsis', arch: ['x64'] }]);
    assert.equal(
      pkgJson.build.win.artifactName,
      '${productName}-Setup-${version}-${arch}.${ext}'
    );
  });
});
