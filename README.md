<img src="app/logo.png" width="72" alt="">

# Nero tweaks

A Windows app that tunes a PC for games. It changes documented Windows settings, shows what each one does, and can put every value back.

![The Nero tweaks dashboard](docs/dashboard.png)

## Download

Needs 64-bit Windows 10 or 11.

| Edition | Installer (recommended) | Portable |
|---|---|---|
| Normal | [Download](https://github.com/emilfurst21-del/nero-tweaks/releases/latest/download/Nero.tweaks.Normal.Setup.exe) | [Download](https://github.com/emilfurst21-del/nero-tweaks/releases/latest/download/Nero.tweaks.Normal.exe) |
| Pro | [Download](https://github.com/emilfurst21-del/nero-tweaks/releases/latest/download/Nero.tweaks.Pro.Setup.exe) | [Download](https://github.com/emilfurst21-del/nero-tweaks/releases/latest/download/Nero.tweaks.Pro.exe) |
| Ultimate | [Download](https://github.com/emilfurst21-del/nero-tweaks/releases/latest/download/Nero.tweaks.Ultimate.Setup.exe) | [Download](https://github.com/emilfurst21-del/nero-tweaks/releases/latest/download/Nero.tweaks.Ultimate.exe) |

The installer sets the app up for your user and starts fast. The portable file needs no install, but it unpacks itself on every start, so it opens slower.

The files are not code signed, so Windows SmartScreen warns the first time. Choose **More info**, then **Run anyway**. All versions are on the [Releases](https://github.com/emilfurst21-del/nero-tweaks/releases) page.

The downloads are version 1.0.0. The features marked *1.1* below are in the source code and not in the downloads yet.

## What it does

- **Fortnite**: reads your graphics settings, applies an FPS profile and keeps a copy of your own.
- **Game Boost**: closes background apps before you play and opens them again after.
- **Games** *(1.1)*: graphics card, priority and Game Boost for each Epic and Steam game, graphics presets for games with a readable settings file, and FPS measured before and after a change.
- **Aim** *(1.1)*: an aim trainer, a sensitivity finder, and a check of the mouse's real DPI and report rate.
- **Macros** *(1.1)*: an editor with keyboard, mouse and controller triggers, plus a double-click filter for worn mouse buttons. F9 pauses and F10 stops everything.
- **Tweaks**: Windows settings for performance, input, power, network and privacy, plus services and preinstalled apps.
- **Network**: live ping, DNS speed test, cable before Wi-Fi, and response times to game server regions.
- **Devices**: keyboard, mouse and controller tests, stick drift, and a sensitivity converter.
- **Clean up**: temp files, shader caches, startup apps and running programs.
- **Memory and storage** *(1.1)*: clears the RAM cache, warns about programs that keep growing, and finds large files, old downloads and old Windows files.
- **PC check** *(1.1)*: screen Hz, memory speed, graphics driver, Resizable BAR, drives and heat.
- **Look and language** *(1.1)*: your own background, English or Swedish, and a setup file you can save and share.
- **Restore**: puts back the original values and makes Windows restore points.

| Tweaks | Clean up |
|---|---|
| ![Tweaks page with a switch for each Windows setting](docs/tweaks.png) | ![Clean up page with the size of each kind of leftover file](docs/cleanup.png) |

## Editions

One code base builds three editions. Pages that are not part of an edition are visible but locked.

| | Normal | Pro | Ultimate |
|---|---|---|---|
| Fortnite, Game Boost, basic tweaks, aim, clean up, memory, storage, PC check, restore | Yes | Yes | Yes |
| Network, games, FPS measuring, input, CPU and GPU tuning, startup apps, debloat | | Yes | Yes |
| Advanced tweaks, services, controller, macros, Max FPS mode | | | Yes |

## Run from source

Needs [Node.js](https://nodejs.org) 22 or newer.

```
npm ci
npm start
```

This starts Ultimate. Set the `NERO_EDITION` environment variable to `normal` or `pro` for the others. On macOS and Linux the app opens with sample data only.

## Build

On Windows:

```
npm run build
npm run build -- pro
```

The first command builds all editions into `dist`, the second only Pro. The build also compiles the macro helper, `helper/input.cs`, with the C# compiler that comes with Windows. Builds made on macOS or Linux have no macro helper.

## Test

```
node tests/smoke.js "dist/win-unpacked/Nero tweaks.exe" ultimate
```

On Windows this applies real tweaks and restores them again. GitHub Actions runs it for every edition on each push.

## What it touches

- Original values are saved in `GamingTweaks\backup.json` in your user folder before the first change.
- Settings that affect every user go through the normal Windows admin prompt.
- Nothing about you or your PC is collected, and the app has no server. It asks GitHub for the newest version number when it starts; you can switch that off in Settings. The network page contacts Cloudflare, Google, Quad9 and Amazon addresses when you run its tests.

## Good to know

Epic counts macros in Fortnite as cheating and can ban the account. Macros are off while Fortnite runs unless you change that, and the Fortnite presets stay hidden until you accept a warning. Other online games often have similar rules.

Not affiliated with Epic Games, Microsoft or any other company named in the app. FPS gains shown before you apply are estimates.

The bundled fonts, Inter and Chakra Petch, are under the SIL Open Font License. See `app/fonts`.
