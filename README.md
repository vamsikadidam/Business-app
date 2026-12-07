# SVS & KK Catering

SVS & KK Catering is an offline Android app for rental and catering events. The app opens in Telugu. Tap **English** to switch the interface. Choose the bill language independently for each event.

## Install on the Galaxy S25 Ultra

1. Send `dist/SVS-KK-Catering.apk` to the phone as a file using a private transfer method. The APK contains the portrait, app background, and all four bill designs.
2. Open the downloaded APK on the phone and choose **Install**. If Android prompts for permission to install from that source, allow it for the app opening the file, then return to the installer. If Samsung Auto Blocker prevents the install, use a trusted installation method or temporarily allow the installation in Samsung's security settings and restore the setting afterward.
3. Open **SVS & KK Catering** from the app list. Bills show the business name, owner, and phone numbers.
4. Create an event. Add rentals, catering, or both, then add transport, a discount, or an advance where applicable. Record ingredient purchases, cook wages, and other internal spending under **Private expenses**.
5. Select **Show expense breakdown on this bill** if the customer should see the expense descriptions and amounts. The breakdown is itemized separately from the amount due.
6. Tap **Preview bill image** and check the bill. Tap **Share bill image** for WhatsApp or another app, or **Save image** for Gallery.
7. After receiving the balance, reopen the same event and tap **Record remaining payment**. For a single full payment, leave the advance blank and use the same button. Tap **Preview paid receipt** to share the final receipt.

Events are saved on the phone as you type. This version has no cross-device syncing or backups. Uninstalling the app or clearing its data erases the saved event records. Gallery images are separate from event records.

## Build on Windows

Use JDK 17, Android SDK Build-Tools 35.0.0, and the API 35 platform. Run:

```powershell
pwsh -File .\build-android.ps1 -BuildTools 'C:\path\to\build-tools\35.0.0' -AndroidJar 'C:\path\to\platforms\android-35\android.jar'
```

The script can also locate packages unpacked under `.build/build-tools` and `.build/platform`. It produces a signed APK in `dist`. Keep a private copy of both signing files under `.build`. In-place updates require the same signing key and a new version code. Send only the APK to the phone.
