Rx Pad — portable version
=========================

Everything in this folder is self-contained: run RxPad.exe. Your prescriptions,
patients, back-ups and PDFs stay inside the "RxPad-data" folder created next to
the exe — copy the whole folder to a USB stick and your data travels with it.

Do not delete "portable.txt": that file is what keeps Rx Pad in portable mode.
Without it, Rx Pad stores data in %APPDATA%\RxPad instead.

Requirement: Microsoft Edge WebView2 (already installed on Windows 10/11 that
have been updated). If the window stays empty, install the "Evergreen Standalone
Installer" from https://developer.microsoft.com/microsoft-edge/webview2/

Two things to know:
- Keep this folder on a local disk or a USB stick. WebView2 does not support its
  data folder on network shares or FAT32.
- Run one copy at a time; a second launch just brings the open window forward.
