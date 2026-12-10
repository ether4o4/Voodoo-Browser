# Android preview 0.3.15

Extension storage and response encoding now run off Android’s UI thread. Completed extension messages release their pending timeouts promptly. This reduces browser-side overhead for extensions with busy panels such as Sider.

This preview uses the persistent development key and updates matching previews from 0.3.9 onward in place. Physical-device performance verification is pending.
