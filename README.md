# Ninjago iOS restoration

An unofficial offline adaptation for iOS 15 and later. The build reads a local copy of the ARMv7 v1.0 IPA and packages converted game data in a new ARM64 app. The original game, its music and all extracted resources stay outside Git. Supply your own copy for personal use.

## Playing

Use landscape orientation. Hold left or right to run. Tap jump again in midair for a double jump. Move against a wall while airborne to climb it. Hold attack to swing a sword. Element pickups change the active ninja and give ranged attacks. Collect all four elements to reveal the golden bell. Ten ordinary pickups turn the player into Sensei Wu temporarily.

Each stage opens with a four-second camera fly-in and its own sound cue. Tap anywhere during the fly-in to speed it up. On a new save the tutorial waits for movement, jump and attack before enemies spawn. Tap its skip button to play immediately.

Use **Animations** on the stage menu to see ten additional clips. Switch moves with the arrows, tap the name to cycle through characters, or pause in the top right. The viewer is new. The original triggers for these clips are unknown.

Cumulative defeats earn medals. Bronze unlocks the next arena. Spend level points on damage, lives or speed. In a browser, arrow keys move, Space jumps, X attacks and Escape pauses.

| Arena | Bronze | Silver | Gold |
| --- | ---: | ---: | ---: |
| Monastery | 5 | 20 | 50 |
| Desert | 10 | 50 | 100 |
| Frozen Wastelands | 15 | 75 | 150 |
| Caves of Despair | 20 | 100 | 200 |
| Tree Tops | 50 | 150 | 250 |
| Temple of Light | 75 | 200 | 500 |

## What is preserved

The converter reads the six arenas, platform collisions, spawn coordinates, enemy sequences and timing, character meshes and skeletons, animation tracks, texture atlases, music, effects, level names and medal thresholds from the local Unity 4 release. The runtime uses Three.js and a local WKWebView. No server or network connection is required to play the packaged app.

The camera uses the stored starting positions, rotations and arc heights. The renderer plays recovered animation tracks for stage scenery and characters, including rolls, landings, transformations and boss attacks. The tutorial, combat, camera interpolation, elemental effects, lighting, menus and progress storage are new implementations. Timing and appearance differ from the 2013 release. The original Unity executable and managed assemblies do not run. Old save imports, account services and remote leaderboards are not implemented. No separate opening movie was found in this IPA. Progress is local to the installation.

## Local build

Use Python 3.12 and npm. On macOS, install Xcode with the iPhoneOS SDK. On Linux, install the LLVM 19 Mach-O linker as `ld64.lld-19` or set `LD64` to its path. The Linux build uses Zig's Clang frontend and declarations of public iOS APIs. Apple supplies the implementations on-device.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
npm ci --ignore-scripts
python tools/extract.py /path/to/your-original.ipa
python tools/build.py
python tools/verify.py
```

Output is `build/FinalBattle-arm64.ipa`. It requires personal signing and provisioning before installation. Its default bundle ID is `org.meerkatologyx.finalbattle`. Use a unique identifier for your own signing team. Keep the IPA outside version control. Only the tested input hash is accepted because the converter relies on version-specific Unity object layouts.

The GitHub Actions workflow builds only the native host with Xcode and checks a synthetic WebGL page in a simulator. No original game files are available to CI. To use that runner's device executable locally, set `IOS_HOST` to its extracted path before running the build step.

For the optional packaged game tests install Python Playwright and Chromium, then run `python tools/test_game.py`. The test serves the unpacked web payload on loopback, checks controls and progression, and captures the six stages under `build/`. It does not install the IPA.

Three.js is distributed under the MIT license. Its license is included with the bundled library. Original game assets and trademarks belong to their respective owners.

To repeat the offline file-origin check, install Playwright WebKit with the required system libraries and run `python tools/test_offline.py`. This catches restrictions on loading textures from disk that a loopback server can hide. It runs WebKit on the development machine and does not verify device signing or installation.
