# Ninjago iOS restoration

An unofficial offline adaptation for iOS 15 and later. The build reads a local copy of the ARMv7 v1.0 IPA and packages converted game data in a new ARM64 app. The original game, its music and all extracted resources stay outside Git. Supply your own copy for personal use.

## Playing

Use landscape orientation. Hold left or right to run. Tap jump again in midair for a double jump. Move against a wall while airborne to climb it. Hold attack to swing a sword. Element pickups change the active ninja and give ranged attacks. Collect all four elements to reveal the golden bell. Ten ordinary pickups turn the player into Sensei Wu temporarily.

Each stage opens with a four-second camera fly-in and its own sound cue. Tap anywhere during the fly-in to speed it up. On a new save the tutorial highlights movement, jump and attack on the controls. Items and enemies appear after the tutorial. Tap its skip button to play immediately. Replay from the results screen skips the fly-in and keeps the stage music going.

Use **Animations** on the stage menu to see ten additional clips. Switch moves with the arrows, tap the name to cycle through characters, or pause in the top right. The viewer is new. The original triggers for these clips are unknown.

Cumulative defeats earn medals. Bronze unlocks the next arena. Spend level points on damage, lives or speed. Each five segments earn one rank, up to three ranks per attribute. Existing 1.0.2 ranks are retained at their prior cost. In a browser, arrow keys move, Space jumps, X attacks and Escape pauses.

| Arena | Bronze | Silver | Gold |
| --- | ---: | ---: | ---: |
| Monastery | 5 | 20 | 50 |
| Desert | 10 | 50 | 100 |
| Frozen Wastelands | 15 | 75 | 150 |
| Caves of Despair | 20 | 100 | 200 |
| Tree Tops | 50 | 150 | 250 |
| Temple of Light | 75 | 200 | 500 |

## Gameplay and sound in 1.0.7

The original spawners warn for one second before an enemy appears. A first pickup pulses its icon. The fourth distinct element pulses all four icons in sequence. Half a second later, the golden bell appears and the simulation stops for two seconds. The camera returns to the player after 1.5 seconds. See the supplied recording around 1:26. A fall now costs one heart during ordinary play. With lives left, the camera targets the respawn point at one second and the player returns half a second later. A fatal fall skips the combat shatter.

The converter reads ten scene emitters across the six arenas. Clouds, sand, snow, mountain lights, rock fragments, dust and fire run with their scenes. In Tree Tops, entering either upper wall trigger emits ten leaves. The ice light uses the alpha channels of 32 source frames at 30 frames per second. A separate batch holds translucent particles and the player's shadow. Position spreads, light projection, particle motion, camera easing and attack visuals are approximations of Unity's output.

The title loader, footer buttons, level card, options trim, character badges, upgrade portraits and rank controls use the original artwork. The startup loader is shorter on fast devices. The upgrade board follows the recording at 3:35. Gameplay includes the original loading loop, fall sound, popup cue and Sensei Wu's looping shield effect. No verified gameplay trigger was found for the ten cinematic tracks or the alternate boss swing.

## Lightning, shockwaves and defeat in 1.0.6

The converter keeps the orientation and thickness of the original solid stage boxes. Jay's lightning uses a 0.2-unit radius, no gravity, no friction and full bounce. A swept collision check covers platform edges, walls, slopes and undersides. The tail follows each turn until the bolt hits an enemy or expires. The reference at 17:01–17:04 shows overlapping paths in Tree Tops.

At 1:29–1:31, Cole's ground wave leaves the center clear. The effect now uses the transparent ring map, with separate dust puffs. The previous floor effect stretched a line gradient across a rectangle.

At 1:51–1:57, the player breaks into pieces and the camera moves closer. The original game sets time to 0.1 speed for two seconds and schedules the results after one second of game time. That yields 2.8 seconds of real time. The camera then pulls out to the respawn point. The board and footer enter over 0.6 seconds and a newly earned medal appears after 1.5 seconds. The screen uses the original packed font, panel trim, XP bar, stat strips, button slices and medal animation. The new version uses approximate fragment velocities and camera easing.

### Package size

The original input occupies 64.1 MB. Seven device-specific launch images account for 14.4 MB compressed, and the original executable and DLLs account for another 11.1 MB. The 47.3 MB 1.0.7 ARM64 adaptation uses a small native host and a different representation of meshes, textures and audio. The size difference alone cannot tell which gameplay features are present. The conversion uses the source files locally and excludes old executable code and unused launch resolutions.

## Combat effects in 1.0.5

The world pickups use the four strips of the original ElementTextures map on spheres. Each sphere drifts, flashes white when it spawns and has a separate particle effect. The HUD keeps its original icons.

The following moments in the supplied recording guided the effects. The converter reads textures and stage settings from the local IPA. The player reconstructs particle timing and collisions, so exact shapes, colors and hit timing can differ.

| Recording | What to look for |
| --- | --- |
| 0:29–0:30 | Lloyd's sword leaves green curls that expand and disappear in front of him. |
| 1:11–1:12 | A hovering fire pickup has flames above it. Zane leaves a pale slash and a trail of ice crystals. |
| 1:19–1:20 | Kai's fire spreads in a short burst. |
| 1:24–1:25 | Jay swings a blue blade and sends a separate gold bolt forward. |
| 1:29–1:30 | Cole's shockwave spreads from his feet in both directions and leaves dust behind. |
| 1:33–1:40 | Golden Lloyd transforms amid stars and emits expanding rings with each attack. |
| 11:05–11:22 | Sensei Wu's shield pulses on contact with enemies. |
| 17:02 and 17:18 | Upgraded lightning fans out. Ice darts travel in staggered parallel rows. |

The four damage ranks give Jay 1, 2, 3 and 4 bolts and Zane 1, 3, 5 and 7 darts. They extend Kai's range and Cole's shockwave radius. Each swing uses the moving SwordBase and SwordTip joints, with up to 0.30 seconds of history.

## Performance and sound

In 1.0.8, tap **Options → 3D resolution** to cycle through **Auto**, **High** and **Low**. Auto is the default and reduces resolution during sustained slow frames. High uses the full display resolution reported by WebKit, up to the GPU's drawing limits, and disables automatic downscaling. It can increase heat and battery use or reduce frame rate. Low keeps the lower setting. Changes apply immediately and persist between launches. Existing Low preferences carry over. The HUD stays at display resolution in all three modes. Limb meshes share a skeleton per material, additive particles share one draw call, and pieces reuse their geometry after an enemy breaks apart. Physics runs at 60 steps per second with interpolation for rendering.

Starting with 1.0.4, music, intro cues and short effects share a single Web Audio context. As of 1.0.7 the iOS host requests the playback category with mixing enabled, and WebKit requests playback when supported. This lets the game use the media volume with the ringer silenced. Music and effects have separate switches under Options. No HTML media player, Now Playing metadata or background audio capability is configured. The system determines whether playback controls appear. Music resumes at its previous position after pausing or toggling music. The game suspends its audio when hidden.

Music, intro cues and short effects use the supplied audio. Gameplay footage informed the timing, camera framing, tutorial prompts and menu layout. No video or audio from the recording is bundled.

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

Run `python tools/test_resolution.py` to check the packed game in WebKit at 3× pixel density, including full-size buffers, mode changes while paused, and migration from earlier saves.

To compare renderer workloads in local WebKit, run `python tools/benchmark.py path/to/old.ipa build/FinalBattle-arm64.ipa` with locally built versions. Each scene has six enemies and a 48-spark burst. A second test spawns repeated six-enemy waves in the Monastery and reports the median, 95th percentile and peak draw calls across 95 frames. This tests the cost of spawning enemies and rendering fragments. Reported frame times include a synchronous readback on the host. Device performance depends on the GPU, screen size and thermal conditions.
