// Builds every edition, or only the ones named: node build.js pro ultimate
const { build, Platform, Arch } = require('electron-builder');
const { execFileSync } = require('child_process'), path = require('path');

const editions = process.argv.length > 2 ? process.argv.slice(2) : ['normal', 'pro', 'ultimate'];

// the macro helper is built with the C# compiler that comes with Windows
const HELPER = 'helper/Nero tweaks input.exe';
if (process.platform === 'win32') execFileSync(path.join(process.env.SystemRoot, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'), ['/nologo', '/optimize+', '/target:winexe', '/platform:x64', `/out:${path.resolve(HELPER)}`, path.resolve('helper/input.cs')], { stdio: 'inherit' });
else console.warn('Not on Windows: this build has no macro helper, so macros will not work in it.');

(async () => {
  for (const edition of editions) {
    if (!['normal', 'pro', 'ultimate'].includes(edition)) throw new Error(`Unknown edition: ${edition}`);
    const label = edition[0].toUpperCase() + edition.slice(1);
    await build({
      targets: Platform.WINDOWS.createTarget(['portable', 'nsis'], Arch.x64),
      publish: 'never',
      config: {
        appId: `com.nerotweaks.${edition}`,
        productName: `Nero tweaks ${label}`,
        // the name is also the install folder, so editions can sit side by side
        extraMetadata: { edition, name: `nero-tweaks-${edition}` },
        files: ['main.js', 'preload.js', 'app/**'],
        extraResources: process.platform === 'win32' ? [{ from: HELPER, to: path.basename(HELPER) }] : [],
        directories: { output: 'dist' },
        electronLanguages: ['en-US'],
        win: { icon: 'app/logo.png', executableName: 'Nero tweaks' },
        portable: { artifactName: '${productName}.${ext}' },
        nsis: { artifactName: '${productName} Setup.${ext}' },
      },
    });
  }
})().catch((e) => { console.error(e); process.exit(1); });
