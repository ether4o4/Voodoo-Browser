# Android preview 0.3.11

Tap a page-generated download to choose a folder and save the file. Voodoo handles
both WebView download requests and top-level `blob:` links. The limit is 20 MB
(20,000,000 bytes) per blob. Regular HTTPS downloads use the Android download
manager. Downloads stay disabled while Tor is active.

The APK uses the persistent development signature and updates previews 0.3.9
and 0.3.10 in place. Device-level verification is pending.
