# NOIR for Android

NOIR targets Android 16 (API 36), with Android 10 (API 29) as the minimum for permission-free gallery writes. Use a current Android System WebView. The package is `io.github.imdanialrashidi.noir`. Increment both versionCode and versionName in android/app/build.gradle before each release.

## Local development

Install Node 26, pnpm 12.29.0, JDK 21, the Android SDK command line tools and Python 3. Set JAVA_HOME and ANDROID_HOME and add sdkmanager and adb to PATH. From the repository root run

```sh
sdkmanager "platform-tools" "platforms;android-36" "build-tools;35.0.0"
pnpm install --frozen-lockfile
BASE_PATH=/ pnpm build
pnpm exec cap sync android
(cd android && ./gradlew assembleDebug)
apk=android/app/build/outputs/apk/debug/app-debug.apk
"$ANDROID_HOME/build-tools/35.0.0/apksigner" verify --verbose "$apk"
python3 android/verify.py "$apk"
adb install -r "$apk"
```

Repeat the build and sync after every web change. Run `pnpm exec cap open android` to debug in Android Studio. Debug and release builds use different signatures. Back up exports and recipes before uninstalling to change signatures. Uninstalling clears private project data.

The APK loads /app/index.html and the bundled web build. Native mode skips service worker registration. AndroidX selects a single photo using [Photo Picker or the system document picker](https://developer.android.com/training/data-storage/shared/photo-picker). The selected content URI is read once into a Blob. Project recovery uses the same IndexedDB autosave as the web app. Killing the process during selection can require selecting again. Saves write pending [MediaStore](https://developer.android.com/training/data-storage/shared/media) entries under Pictures/NOIR. Share uses temporary private copies and read-only URI grants. Chunk offsets and byte counts must match before publishing. On launch or a failed export the app purges interrupted staging data and shared cache files older than one day. Clear all local data also removes recent shared copies. Gallery images and copies saved by recipients remain untouched. No broad file access is requested.

For a device smoke test, launch in airplane mode, edit the sample, select a photo and cancel once, pick a local photo, edit and background the app, force-stop and reopen a saved project. Check back navigation, gallery output, dimensions, and that a receiving app can read a shared image. Test an older Android version and one with gesture navigation.

## Owner-controlled release

Keep the original signing key backed up outside the repository. For a local signed build, complete the web build and sync above. Set KEYSTORE to the absolute path of your JKS file and KEY_ALIAS to its alias. Export STORE_PASSWORD and KEY_PASSWORD through a secret manager, then run

```sh
(cd android && ./gradlew assembleRelease)
signer="$ANDROID_HOME/build-tools/35.0.0/apksigner"
"$signer" sign --ks "$KEYSTORE" --ks-key-alias "$KEY_ALIAS" \
  --ks-pass env:STORE_PASSWORD --key-pass env:KEY_PASSWORD \
  --out android/NOIR.apk android/app/build/outputs/apk/release/app-release-unsigned.apk
"$signer" verify --verbose --print-certs android/NOIR.apk
```

Set up the GitHub environment `android-release` with required reviewers, trusted release tags and protected branches. Store four environment secrets there. ANDROID_KEYSTORE_BASE64 is the single-line base64 representation of the JKS. ANDROID_KEY_ALIAS, ANDROID_STORE_PASSWORD and ANDROID_KEY_PASSWORD match the local settings.

The Android workflow builds debug artifacts on main pushes, pull requests and manual runs. Use Run workflow with sign enabled for a private signed artifact. Publishing a GitHub Release from a trusted tag triggers the signing job and attaches NOIR.apk after approval. The stable URL is https://github.com/imdanialrashidi/noir-app/releases/latest/download/NOIR.apk once a non-prerelease with that asset is public. Rebuild the website with the download enabled only after checking that URL.
