# Android preview 0.3.12

Page-generated downloads are transferred in chunks to temporary app storage before
the Android file picker opens. Voodoo no longer applies the 20 MB limit. Large
downloads need enough free space for both the temporary file and the saved copy.

Open **Tools → Check for Android updates** to find the rolling preview APK.
Install it over preview 0.3.9 or newer if your installed APK uses the persistent
development key. Android keeps the existing preview profile. The original
release package requires an APK signed with its original release key.

Verification on a physical Android device is pending.
