# Android preview 0.3.16

Extension storage updates now go only to frames that registered a storage listener. Redundant writes of unchanged scalar values are skipped, and extension port messages are encoded once for all recipients. This reduces WebView work when a busy extension is installed across many pages or frames.

This preview uses the persistent development key and updates matching previews from 0.3.9 onward in place. Physical-device performance verification is pending.
