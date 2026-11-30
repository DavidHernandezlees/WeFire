# Breakwater

An original offline, single-player Android cover shooter. Defend a coastal relay by tracking airborne drones, firing from three cover positions, and moving when a jammer or carrier marks your position.

## Play

Download [Breakwater.apk](downloads/Breakwater.apk) and open it on an Android 8.1 (API 27) or newer device with a current Android System WebView. On Windows, you can drag the APK onto a running LDPlayer instance. Start **Breakwater**, select **First Light**, and tap **Deploy mission**. The Android app runs in landscape and requests no permissions.

| Action | Touch | Mouse or keyboard |
| --- | --- | --- |
| Aim | Tap or drag directly over the arena | Move the mouse |
| Fire and expose the operator | Hold FIRE | Hold left click or Space |
| Return to cover | Release FIRE | Release click or Space |
| Change cover | Tap ‹ or › | A / D or arrow keys |
| Reload | Tap the ammo counter | R |
| Restore up to 40 integrity | Tap + while damaged | H |
| Pause | Tap Ⅱ or press Android Back | P or Escape |

An empty magazine triggers a reload. Ordinary drone fire hits an exposed operator. Jammers and the carrier can damage the marked cover position even while the operator is crouched. Each deployment includes one medkit. Leaving the app pauses a mission. Closing the app or choosing Campaign ends the current attempt.

## Campaign

| Mission | Encounter | Three-star goals |
| --- | --- | --- |
| First Light | Scouts and strikers over Kestrel Dock | Clear all waves, finish with at least 50% integrity, reach 45% accuracy |
| Crosswind | Greywater Pier in a squall, with cover-marking jammers | Clear all waves, finish with at least 55% integrity, reach 50% accuracy |
| Last Signal | The Beacon Nine carrier and its escort at dusk | Clear all waves, finish with at least 60% integrity, reach 55% accuracy |

Clear a mission to unlock the next one. Your best star count for each mission and your sound setting are saved on the device.

## Edit the game

The Android activity hosts a local HTML Canvas game. Its JavaScript uses no frameworks, package managers, or remote services. The game also opens directly in a current desktop browser at `app/src/main/assets/game/index.html`. Browser and Android saves are independent.

| File under app/src/main | Purpose |
| --- | --- |
| assets/game/engine.js | Mission definitions, drone types, aim, damage, waves, cover, scoring |
| assets/game/render.js | Animated drones, operator, cover, lighting, weather, effects |
| assets/game/app.js | Input, menus, audio synthesis, pause, and saving |
| assets/game/index.html and style.css | Layout and controls |
| assets/game/harbor.jpg | Original illustrated harbor backdrop shared by the three missions |
| java/studio/northline/breakwater/MainActivity.java | Android lifecycle, landscape view, local asset loading |

## Build on Windows

**Android Studio.** Open the folder containing `settings.gradle`. Install Android SDK Platform 35 and the build tools requested by Studio, then select **Build APK(s)**. The project uses Gradle 8.9 and Android Gradle Plugin 8.7.3. The first Gradle sync needs network access unless those dependencies are already cached. The resulting Android Studio debug APK is in `app/build/outputs/apk/debug/`.

**Offline SDK build.** With Python 3.9+, JDK 17 or 21, Android SDK Platform 35 or 36, and stable Android Build-Tools installed locally, run this command in the project folder. Replace the SDK path with your installation.

```powershell
python tools/build_android.py --sdk "C:\Program Files (x86)\Android\android-sdk"
```

The script compiles, packages, aligns, signs, and verifies `build/Breakwater.apk`. It creates a local development signing key on the first build. Android requires the same signing key for in-place updates. A build signed with your own key can be installed on a fresh emulator, or after uninstalling the supplied build. Uninstalling clears local progress.

**Gameplay checks.** With Node.js installed, run `node tools/test_game.js` for the campaign, scoring, damage, reload, and cover tests.
