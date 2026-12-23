// Connects adb to a phone on this network that has wireless debugging turned on.
const { execFileSync } = require("node:child_process");

const SERVICE = "_adb-tls-connect._tcp";
const ATTEMPTS = 5;

function adb(...args) {
  try {
    return execFileSync("adb", args, { encoding: "utf8", timeout: 15_000 });
  } catch (error) {
    if (error.code === "ENOENT") {
      console.error("adb not found. Add Android SDK platform-tools to your PATH.");
      process.exit(1);
    }
    return `${error.stdout ?? ""}${error.stderr ?? ""}`;
  }
}

// Serials can contain spaces ("adb-XYZ (2)._adb-tls-connect._tcp"), so split on tabs.
function connectedWirelessDevice() {
  return adb("devices")
    .split("\n")
    .map((line) => line.trim().split("\t"))
    .find(([serial, state]) => state === "device" && /_adb-tls-connect|:\d+$/.test(serial))?.[0];
}

// One phone can be listed more than once, with stale ports that refuse connections.
function discoveredAddresses() {
  return adb("mdns", "services")
    .split("\n")
    .filter((line) => line.includes(SERVICE))
    .map((line) => line.trim().split(/\s+/).at(-1));
}

async function main() {
  adb("start-server");

  let found = false;
  // Discovery takes a few seconds after the adb server starts.
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const connected = connectedWirelessDevice();
    if (connected) {
      console.log(`Connected: ${connected}`);
      return;
    }

    for (const address of discoveredAddresses()) {
      found = true;
      // `adb connect` exits 0 even when it fails, so read what it printed.
      const output = adb("connect", address).trim();
      console.log(output);
      if (/^(already )?connected to /m.test(output)) return;
    }

    if (attempt < ATTEMPTS) await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  console.error(
    found
      ? [
          "Found a device but could not connect to it.",
          "Turn Wireless debugging off and on again on the phone.",
          "If this computer was never paired, choose 'Pair device with pairing code' and run:",
          "  adb pair <ip>:<pairing port>",
        ].join("\n")
      : [
          "No device found.",
          "On the phone: Settings > Developer options > Wireless debugging > turn it on.",
          "The phone and this computer must be on the same Wi-Fi network.",
        ].join("\n"),
  );
  process.exitCode = 1;
}

main();
