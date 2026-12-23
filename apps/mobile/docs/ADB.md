# ADB cheat sheet

Connect to a physical Android device from the command line (no Android Studio needed).

## Quick start (wireless, phone already paired)

```bash
# 1. Find the phone's IP:port
adb mdns services

# 2. Connect using the IP:port from the line ending in _adb-tls-connect._tcp
adb connect 192.168.100.121:44181

# 3. Confirm (should say "device")
adb devices -l

# 4. Build & install
pnpm expo run:android --device
```

The port changes every time Wireless debugging is toggled or the phone reboots, so re-run `adb mdns services` to get the new one.

## First-time setup

On the phone: Settings → About phone → tap **Build number** 7 times → Developer options.

### USB (most reliable)

1. Enable **USB debugging**.
2. Plug in, accept the "Allow USB debugging?" prompt.
3. `adb devices`. `unauthorized` means you still need to accept the prompt on the phone.

### Wireless pairing (Android 11+)

1. Same Wi-Fi network as the computer.
2. Developer options → **Wireless debugging** → **Pair device with pairing code**.
3. Pair using the pairing IP:port and the 6-digit code:

   ```bash
   adb pair 192.168.100.121:37123
   ```

4. Connect using the IP:port on the main Wireless debugging screen (a different port from pairing):

   ```bash
   adb connect 192.168.100.121:44181
   ```

## Listing devices and ports

```bash
adb devices -l          # connected devices; for IP connections the serial is ip:port
adb mdns services       # devices discovered on the network, with ip:port
adb shell ip route      # phone's IP (look for "src 192.168.x.x"), no port
```

In `adb mdns services` output:

- `_adb-tls-connect._tcp` means the phone is ready to `adb connect`
- `_adb-tls-pairing._tcp` means the phone is waiting to be paired

## Common mistakes

| Command | Why it fails |
| --- | --- |
| `adb connect adb-1262...-z8nn65` | That's an mDNS service name, not a hostname. Use the IP:port. |
| `adb connect 127.0.0.1:44181` | 127.0.0.1 is your computer, not the phone. |

## "Device was replaced after discovery (transport X became Y)"

adb auto-connected through mDNS (the `adb-..._adb-tls-connect._tcp` name) and then reconnected
partway through an install. Expo was still using the old connection, so the install failed.
Fix: turn off auto-connect and connect explicitly by IP.

```bash
adb kill-server && ADB_MDNS_AUTO_CONNECT=0 adb start-server
adb connect <phone-ip>:<port>
```

Or just use a USB cable.

## Handy extras

```bash
adb disconnect                          # drop all wireless connections
adb -s <serial> install app-debug.apk   # target one device when several are connected
adb reverse tcp:8081 tcp:8081           # let the phone reach Metro over USB
adb logcat *:E                          # error logs from the device
adb kill-server && adb start-server     # restart adb when things get weird
```
