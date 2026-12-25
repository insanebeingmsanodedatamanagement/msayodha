# The Android app

A small app with the whole game inside it. Fights against the CPU and Practice need no internet. It asks for one permission only: internet, for playing friends.

## Build it

Needs Java 17 or newer, the Android build tools (36) and the platform file `android.jar` (36).

```
node android/build.mjs --sdk <build-tools folder> --platform <android.jar> --key <keystore file> --pass <password file> --server https://your-game-address
```

- `--server` is the public address of your game. Without it the app works, but playing online with friends is switched off.
- The version comes from `package.json`. Raise it for every update, or phones refuse to install over the old one.
- Result: `android/MSA-Yodha.apk`.

## The signing key

Every update must be signed with the same key. Keep the key and its password in two safe places, and never put them in the project, on GitHub or in a message. If the key is lost, installed copies can't be updated.

## Put it on a phone

1. Send the APK to the phone and open it.
2. Android asks to allow installs from that app (Files, Chrome or similar). Allow it, then press Install.
3. Play Protect may say it doesn't know the developer. That is normal for an app that isn't in the Play Store.

Needs Android 8 or newer.

## Rules for sharing it with the public

- Android is starting to require that the developer of every app has a confirmed identity, also outside the Play Store. It started in some countries in 2026 and is planned for the rest later. Register at https://developer.android.com/developer-verification with your name and this app's id, `com.msayodha.game`.
- The Play Store needs a developer account (one payment), an AAB file instead of an APK, a privacy policy address (`/privacy.html` on your game's site), an age rating and the data safety form. The game has cartoon violence and a horror character, so answer the age questions honestly.
- iPhone: there is no APK. Open the game's https address in Safari, then Share, then Add to Home Screen.
