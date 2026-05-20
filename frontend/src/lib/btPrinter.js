// Web Bluetooth ESC/POS thermal printer helper.
// Supports common 58mm / 80mm thermal printers (Xprinter, Epson TM, Iware, etc.).
// Pairs once via OS or browser, persists during session.

const PRINTER_SERVICES = [
  "000018f0-0000-1000-8000-00805f9b34fb", // Common ESC/POS service (Xprinter-style)
  "49535343-fe7d-4ae5-8fa9-9fafd205e455", // Microchip ISSC
  "0000ff00-0000-1000-8000-00805f9b34fb", // Generic
  "0000ffe0-0000-1000-8000-00805f9b34fb", // HM-10 / common BT serial bridge
];

let state = {
  device: null,
  characteristic: null,
};

export function isBluetoothSupported() {
  return typeof navigator !== "undefined" && !!navigator.bluetooth;
}

export function getPrinterStatus() {
  return {
    connected: !!state.characteristic,
    name: state.device?.name || null,
  };
}

export async function connectPrinter() {
  if (!isBluetoothSupported()) {
    throw new Error("Web Bluetooth is not supported in this browser. Use Chrome on Android or desktop.");
  }
  // Accept any nearby device, allow well-known printer services
  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: PRINTER_SERVICES,
  });
  device.addEventListener("gattserverdisconnected", () => {
    state.characteristic = null;
  });
  const server = await device.gatt.connect();
  const services = await server.getPrimaryServices();
  let writeChar = null;
  for (const svc of services) {
    try {
      const chars = await svc.getCharacteristics();
      for (const ch of chars) {
        if (ch.properties.write || ch.properties.writeWithoutResponse) {
          writeChar = ch;
          break;
        }
      }
      if (writeChar) break;
    } catch (err) {
      // Some services may not allow characteristic enumeration — skip and try the next one.
      console.warn("BT printer: skipping service", svc?.uuid, err?.message);
    }
  }
  if (!writeChar) {
    throw new Error("No writable characteristic found on this device. Make sure it's a thermal ESC/POS printer.");
  }
  state.device = device;
  state.characteristic = writeChar;
  return { name: device.name || "Printer", connected: true };
}

export function disconnectPrinter() {
  try { state.device?.gatt?.disconnect(); } catch (err) {
    console.warn("BT printer: disconnect failed", err?.message);
  }
  state.characteristic = null;
}

// ---- ESC/POS command builders ----
function concat(...arrays) {
  const total = arrays.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const a of arrays) {
    out.set(a, off);
    off += a.length;
  }
  return out;
}

function txt(s) {
  return new TextEncoder().encode(s);
}

// Build ESC/POS bytes: guest name + table name (if any) + seat number — NO QR
export function buildTicketBytes({ name = "", tableName = "", seatLabel = "" }) {
  const ESC = 0x1b, GS = 0x1d, LF = 0x0a;
  const INIT = new Uint8Array([ESC, 0x40]); // Initialize
  const ALIGN_CENTER = new Uint8Array([ESC, 0x61, 0x01]);
  const ALIGN_LEFT = new Uint8Array([ESC, 0x61, 0x00]);
  const BIG_SIZE = new Uint8Array([GS, 0x21, 0x11]); // double w & h
  const XL_SIZE = new Uint8Array([GS, 0x21, 0x33]); // 4x w & h (biggest)
  const NORMAL_SIZE = new Uint8Array([GS, 0x21, 0x00]);
  const BOLD_ON = new Uint8Array([ESC, 0x45, 0x01]);
  const BOLD_OFF = new Uint8Array([ESC, 0x45, 0x00]);
  const LINE = new Uint8Array([LF]);
  const FEED_AND_CUT = new Uint8Array([LF, LF, LF, LF, GS, 0x56, 0x42, 0x00]); // partial cut

  const parts = [INIT, ALIGN_CENTER, LINE];

  // Guest name — big & bold
  if (name) {
    parts.push(BIG_SIZE, BOLD_ON, txt(name.toUpperCase()), BOLD_OFF, NORMAL_SIZE, LINE, LINE);
  }

  // Table name (if any)
  if (tableName) {
    parts.push(txt("TABLE"), LINE);
    parts.push(BIG_SIZE, BOLD_ON, txt(tableName.toUpperCase()), BOLD_OFF, NORMAL_SIZE, LINE, LINE);
  }

  // Seat number — extra large so it's readable from a distance
  if (seatLabel) {
    parts.push(txt("SEAT"), LINE);
    parts.push(XL_SIZE, BOLD_ON, txt(seatLabel), BOLD_OFF, NORMAL_SIZE, LINE);
  }

  parts.push(ALIGN_LEFT, FEED_AND_CUT);
  return concat(...parts);
}

// Write bytes in chunks (~180 bytes) — most BLE printers have small MTU
async function writeBytes(bytes) {
  if (!state.characteristic) {
    throw new Error("Printer not connected. Click 'Connect Printer' first.");
  }
  const ch = state.characteristic;
  const chunkSize = 180;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.slice(i, i + chunkSize);
    if (ch.properties.writeWithoutResponse) {
      await ch.writeValueWithoutResponse(chunk);
    } else {
      await ch.writeValue(chunk);
    }
    // small delay so the printer buffer doesn't overflow
    await new Promise((r) => setTimeout(r, 30));
  }
}

export async function printTicket({ name, tableName, seatLabel }) {
  const bytes = buildTicketBytes({ name, tableName, seatLabel });
  await writeBytes(bytes);
}
