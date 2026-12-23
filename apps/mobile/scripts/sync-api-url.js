// Points EXPO_PUBLIC_API_URL in apps/mobile/.env at this machine's current LAN address.
const dgram = require("node:dgram");
const fs = require("node:fs");
const path = require("node:path");

const KEY = "EXPO_PUBLIC_API_URL";
const PORT = 8787;
const envPath = path.join(__dirname, "..", ".env");

// Connecting a UDP socket picks the outgoing interface without sending anything.
const socket = dgram.createSocket("udp4");

socket.on("error", (error) => {
  console.warn(`${KEY} left unchanged, no network: ${error.message}`);
  socket.close();
});

socket.connect(53, "1.1.1.1", () => {
  const line = `${KEY}=http://${socket.address().address}:${PORT}`;
  socket.close();

  const current = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
  const existing = new RegExp(`^${KEY}=.*$`, "m");
  const separator = current === "" || current.endsWith("\n") ? "" : "\n";
  const next = existing.test(current)
    ? current.replace(existing, line)
    : `${current}${separator}${line}\n`;

  if (next !== current) fs.writeFileSync(envPath, next);
  console.log(line);
});
