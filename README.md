# Breakwater for Android

## Install alongside 全民突击

Install `WeFire-Companion-4.34.0.apk` on Android 8.1 or newer. It has its own Android package name and includes a byte-for-byte copy of the original signed WeFire 4.34.0 APK.

- If the original game is installed, choose **Open 全民突击**. Android opens that installation with its existing data. The Unity client uses its original version, update and sign-in services.
- On a fresh device, choose **Save original APK**, save it to Downloads, open the saved APK to install it, and return to the companion.
- Choose **Play Breakwater offline** for the independently implemented campaign. The companion stores its offline progress separately from other installations.

Build from the project root with Python, a JDK and the Android SDK described below. Set `JAVA_HOME` to the JDK and supply your copy of the original signed APK.

```powershell
python tools/build_wefire_companion.py "D:\Steven\全民突击_4.34.0_APKPure.apk" --sdk "C:\Program Files (x86)\Android\android-sdk"
```

The builder verifies the original APK's SHA-256 before packaging and again after signing the companion. The output is `build/WeFire-Companion-4.34.0.apk`.

## Full WeFire Unity client

Use the full-content build to run the original 4.34.0 Android client. Its **全民突击** launcher opens Tencent’s original policy activity, which names `com.tencent.WeFire.MainActivity` as the game activity. A second launcher, **Breakwater Offline**, opens the editable JavaScript campaign. The two modes have different gameplay and progression.

Build on Windows with Python 3.9+, a JDK 17 or newer, Android SDK Platform 35 or newer, current Android Build-Tools with 16 KiB zip alignment support, and SDK Command-line Tools installed under `cmdline-tools/latest`. Set `JAVA_HOME` to the JDK and run this command from the checkout, using the path to your local 4.34.0 APK and SDK.

```powershell
python tools/build_unity_client.py "D:\Steven\全民突击_4.34.0_APKPure.apk" --sdk "C:\Program Files (x86)\Android\android-sdk"
```

The output is `build/WeFire-Unity-4.34.0.apk`. The builder checks the supplied APK’s SHA-256, retains the original Android classes and resources, appends two offline activity declarations, and compiles the offline Java classes into a second DEX. It checks each original payload file after signing, including all 16,858 files under `assets/bin/Data/` and all 40 native libraries for ARM64 and ARMv7. Original Unity and IL2CPP code is included in its compiled form. The original C# source and Unity Editor project are unavailable from this build.

For installation, use a fresh ARM-compatible Android device or emulator profile. The combined APK uses the original package name, `com.tencent.WeFire`, and a development signing key. Android requires a matching signer to update an installed copy, so a publisher-signed installation cannot accept this APK as an update. Original startup checks, sign-in, updates and network services still run as implemented by the original client. Use **Breakwater Offline** for the separately implemented local campaign.

## Offline-only APK

Breakwater is an independently implemented cover shooter based on the campaign rules found in 全民突击 (WeFire) 4.34.0. Install [the signed APK](downloads/Breakwater.apk) on Android 8.1 or newer with a current Android System WebView. Open **Campaign → Deploy → Deploy** to play the first mission. Solo play and bot matches work offline without an account. On Windows, you can also open `app/src/main/assets/game/operations.html` in a modern browser.

## Campaign and reference coverage

The supplied Android package identifies itself as `com.tencent.WeFire` version `4.34.0`. It is 733,957,483 bytes. The packaged Unity data identifies Unity 2017.4.40f1, and the ARM libraries include the IL2CPP runtime.

| Feature | What Breakwater implements |
| --- | --- |
| Five campaign chapters | 12, 8, 6, 12, and 8 stages respectively. Each stage has four difficulty variants. |
| 184 objective sets | Three star conditions per variant, time limits and failure conditions where defined, original stage titles and prerequisite stage IDs. Best stars persist on the device. |
| Example missions | Normal 1-4 requires clearing the area, using a grenade, and destroying a transport. Normal 1-7 requires a clear, medkit use and at least 50% health. Hard 1-7 instead requires a four-elimination chain and 60% health alongside a clear. |
| Combat space | 133 variants use relative cover and enemy positions calculated from their own client prefabs. Three use another difficulty of the same stage. The other 48 use an independently arranged arena. Coordinates are scaled to fit the new camera. |
| Campaign waves | Version 2.1 plays 997 waves from 142 stage variants using the client’s infantry and vehicle rosters, passenger lists, spawn intervals and active-enemy limits. The first mission sends 2, 3, 3 and 3 infantry. All 42 remaining variants use generated encounters, including 12 where the fixed roster alone cannot satisfy the mission requirements. |
| Named targets and hostages | Recorded waves credit unit groups from the client’s soldier table. For example, the two grenadiers in Normal 1-3 have different unit IDs, and both count toward the same headshot objective. |
| Arena rules | 23 standard arena records supply team sizes, movement mode, score limits, round length, respawn delays and spawn protection. Select **Arena → Match rules** for offline play or select the rules when creating a private room. Team configurations without a matching record use practice rules. The arena scenery is shared. |
| Local progression | Earn credits and XP, upgrade three components for each gun, improve armor and mercenaries, and upgrade the mounted vehicle. Sweep a three-star mission for XP. |
| Additional modes | Endless challenge with score banking, a four-wave co-op raid with revives, and team arena in cover or free-movement variants. Bot practice works offline. A private room server supports multiple players on one network. |

The Android host uses Java and the editable game uses JavaScript and Canvas. Original Unity models, animations, voices, cinematics, exact encounters, and the full original equipment and event catalogs are outside this build. The private room server runs its own match rules. Tencent account login, matchmaking, guilds, purchases, rankings, and other live services are outside its scope. The earlier three drone missions remain accessible through **Field guide → Coastal missions**.

## Controls

| Action | Mobile | Keyboard and mouse |
| --- | --- | --- |
| Aim, fire and return to cover | Touch or drag in the play area to aim. Hold FIRE to shoot and release to take cover. | Aim with the mouse. Hold the left button or Space to fire. |
| Move | Left and right arrows change cover position. Arena free movement adds forward and back. | A/D or arrows. W/S in free movement. |
| Weapons | Tap the weapon name to swap or the ammo count to reload. | Q to swap, R to reload. |
| Consumables and support | Medkit, Grenade, Rocket, Focus and UAV buttons | H, G, T, F and U respectively |
| Revive and pause | Tap Revive in co-op. The top-right pause button opens the operations menu. | E to revive. P or Escape to pause. |

In cover mode, shooting exposes the operator. Enemy types can target a cover position or damage the barricade. In mounted stages, continuous fire builds heat. A medkit heals a wounded operator. Finishing a mission scores the three objectives independently.

## Play together

1. On a host computer with Node.js 18 or newer, run `node tools/room_server.js` in this folder. The server prints a private IPv4 address and listens on port 8787.
2. Connect the players to the same network. In the Android app, open **Multiplayer** and enter that IPv4 address. Browser players can open the printed URL directly.
3. Open **Multiplayer** on the host page. One player creates a room and shares the six-digit code. The other joins with the code. The room creator taps **Start match**.
4. Co-op accepts two to four players. Arena supports 1v1, 2v2, 4v4 and 5v5. Empty arena slots use bots. A live room continues running while a player's menu is open.

Offline campaign saves are stored in the app. Browser and private-host pages have separate local storage.

## Edit and build

| Location | Contents |
| --- | --- |
| `app/src/main/assets/game/ops-rules.js` | Numeric campaign goals, failure conditions, names and unlock prerequisites |
| `ops-field.js`, `ops-context.js` in the same directory | Normalized stage-specific positions and encounter features |
| `ops-data.js`, `ops-core.js` | Equipment, profile normalization, upgrades, encounter generation, input, AI, objectives, and scoring |
| `ops-render.js`, `ops-ui.js`, `operations.html`, `operations.css` | Perspective rendering, menus, HUD, input and audio |
| `app/src/main/java/studio/northline/breakwater/` | Android lifecycle, offline game assets, private-room WebView |
| `tools/room_server.js` | Dependency-free Node.js multiplayer server |

**Android Studio.** Open the folder containing `settings.gradle`. Install Android SDK Platform 35 and the build tools requested by Studio, then choose **Build APK(s)**. The Gradle debug output is in `app/build/outputs/apk/debug/`.

**Offline SDK build.** With Python 3.9+, JDK 17 or 21, an installed Android SDK Platform 35 or newer, and stable Android Build-Tools, run the following in the project folder.

```powershell
python tools/build_android.py --sdk "C:\Program Files (x86)\Android\android-sdk"
```

The script compiles, aligns, signs and verifies `build/Breakwater.apk`. It creates a local development signing key on the first build. In-place Android updates require the same signing key. The supplied 2.1 APK uses the signing certificate from the previous release.

**Client data.** To regenerate the encounter data from your 4.34.0 APK, run `python tools/export_campaign_spawns.py PATH_TO_APK app/src/main/assets/game/ops-spawns.js`. The exporter verifies the complete layout of each fixed roster and resolves each unit against the client tables. The offline simulation advances waves after the current enemies are cleared. Unity event triggers, movement routes, repeated reinforcements, vehicle unloading animations and server-controlled encounters still need original behavior or reference captures to reproduce.

**Verification.** Node.js 18 or newer can run both suites. The operations suite advances every campaign objective set to a win with scripted eliminations, checks progression and individual mechanics, and exercises two clients against a local HTTP room. The legacy suite covers the three coastal missions.

```sh
node tools/test_operations.js
node tools/test_game.js
```

Use `node tools/test_operations.js --offline` to run the campaign, combat and two-session room-state checks in an environment that restricts local HTTP connections.
