import { SYSTEM_INFO } from "../../systemInfo";

/**
 * What "Kaydet ve Çık" stores in the BIOS setup. The POST screen reads the same
 * values, so they take effect at the next start, as on a real board.
 */
export interface BiosSettings {
  gameBoost: boolean;
  /** On: the memory runs at its rated speed instead of the JEDEC default. */
  axmp: boolean;
  bootMode: "UEFI" | "CSM";
  fastBoot: boolean;
  secureBoot: boolean;
  /** Asked before the setup opens. */
  adminPassword: string;
  /** Asked when the PC starts. */
  userPassword: string;
  /** Fan speed (%) at each of FAN_TEMPS. */
  fanSpeeds: number[];
  /** BOOT_DEVICES ids, first one is tried first. */
  bootOrder: string[];
}

export const FAN_TEMPS = [20, 45, 65, 85] as const;

export const BOOT_DEVICES: Record<string, string> = {
  ssd: "UEFI Sabit Disk: Windows Boot Manager (SSD)",
  usb: "USB Bellek: Generic Flash Drive",
  cd: "CD/DVD Sürücüsü",
  net: "Ağdan Önyükleme (PXE)",
};

export const DEFAULT_BIOS_SETTINGS: BiosSettings = {
  gameBoost: false,
  axmp: true,
  bootMode: "UEFI",
  fastBoot: false,
  secureBoot: true,
  adminPassword: "",
  userPassword: "",
  fanSpeeds: [20, 45, 70, 100],
  bootOrder: Object.keys(BOOT_DEVICES),
};

const KEY = "win11_bios_settings";

const isValid: { [K in keyof BiosSettings]: (value: unknown) => boolean } = {
  gameBoost: (value) => typeof value === "boolean",
  axmp: (value) => typeof value === "boolean",
  bootMode: (value) => value === "UEFI" || value === "CSM",
  fastBoot: (value) => typeof value === "boolean",
  secureBoot: (value) => typeof value === "boolean",
  adminPassword: (value) => typeof value === "string",
  userPassword: (value) => typeof value === "string",
  fanSpeeds: (value) =>
    Array.isArray(value) &&
    value.length === FAN_TEMPS.length &&
    value.every((speed) => Number.isInteger(speed) && speed >= 0 && speed <= 100),
  bootOrder: (value) =>
    Array.isArray(value) &&
    value.length === Object.keys(BOOT_DEVICES).length &&
    Object.keys(BOOT_DEVICES).every((id) => value.includes(id)),
};

/** Saved settings, with the default for everything missing or damaged. */
export const parseBiosSettings = (raw: string | null): BiosSettings => {
  try {
    const saved: unknown = JSON.parse(raw ?? "null");
    if (!saved || typeof saved !== "object") return DEFAULT_BIOS_SETTINGS;
    const entries = Object.entries(saved).filter(([key, value]) =>
      Object.hasOwn(isValid, key) && isValid[key as keyof BiosSettings](value),
    );
    return { ...DEFAULT_BIOS_SETTINGS, ...Object.fromEntries(entries) };
  } catch {
    return DEFAULT_BIOS_SETTINGS;
  }
};

const load = () => {
  try {
    return parseBiosSettings(localStorage.getItem(KEY));
  } catch {
    return DEFAULT_BIOS_SETTINGS;
  }
};

let current: BiosSettings | undefined;

export const readBiosSettings = (): BiosSettings => (current ??= load());

export const saveBiosSettings = (settings: BiosSettings) => {
  current = settings;
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* storage unavailable: the choice lasts for this session */
  }
};

export const sameBiosSettings = (a: BiosSettings, b: BiosSettings) =>
  (Object.keys(DEFAULT_BIOS_SETTINGS) as (keyof BiosSettings)[]).every(
    (key) => String(a[key]) === String(b[key]),
  );

export const ramSpeedMHz = (settings: BiosSettings): number =>
  settings.axmp ? SYSTEM_INFO.ramSpeed : SYSTEM_INFO.ramJedecSpeed;

/** Fan speed (%) the curve gives at a temperature. */
export const fanSpeedAt = (temp: number, speeds: number[]): number => {
  const next = FAN_TEMPS.findIndex((point) => temp <= point);
  if (next === 0) return speeds[0];
  if (next < 0) return speeds[speeds.length - 1];
  const from = FAN_TEMPS[next - 1];
  const share = (temp - from) / (FAN_TEMPS[next] - from);
  return Math.round(speeds[next - 1] + share * (speeds[next] - speeds[next - 1]));
};
