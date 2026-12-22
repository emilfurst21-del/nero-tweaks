// Builds every edition, or only the ones named: node build.js pro ultimate
const { build, Platform, Arch } = require('electron-builder');

const editions = process.argv.length > 2 ? process.argv.slice(2) : ['normal', 'pro', 'ultimate'];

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
        directories: { output: 'dist' },
        electronLanguages: ['en-US'],
        win: { icon: 'app/logo.png', executableName: 'Nero tweaks' },
        portable: { artifactName: '${productName}.${ext}' },
        nsis: { artifactName: '${productName} Setup.${ext}' },
      },
    });
  }
})().catch((e) => { console.error(e); process.exit(1); });
