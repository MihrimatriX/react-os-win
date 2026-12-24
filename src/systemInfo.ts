/**
 * The simulated PC. POST, BIOS, Settings, Task Manager and Terminal all read
 * from here so they describe the same machine.
 */
export const SYSTEM_INFO = {
  os: "Windows 11 Pro",
  version: "26H2",
  build: "26300.7462",
  cpu: "AMD EPYC 9965 192-Core Processor",
  cpuShort: "AMD EPYC 9965",
  cpuCores: 192,
  cpuThreads: 384,
  cpuBaseGHz: 2.25,
  ramGB: 256,
  ramType: "DDR5 ECC RDIMM",
  /** Running speed: the A-XMP profile is on unless the BIOS turns it off. */
  ramSpeed: 4800,
  ramJedecSpeed: 3200,
  gpu: "NVIDIA RTX 6000 Ada Generation",
  gpuShort: "NVIDIA RTX 6000",
  gpuMemoryGB: 48,
  disk: "Samsung MZ-V8P2T0 NVMe M.2",
  diskTotalGB: 1862,
  diskUsedGB: 622,
  board: "MSI Server Board EPYC-D8 (MS-S996)",
  bios: "MSI Click BIOS 5 (E7S99AMS)",
  browser: "Google Chrome",
} as const;

/** The PC is on Wi-Fi; no cable is plugged into its Ethernet port. */
export const NETWORK_INFO = {
  ipv4: "192.168.1.104",
  subnet: "255.255.255.0",
  gateway: "192.168.1.1",
  dns: "1.1.1.1",
  linkMbps: 1000,
} as const;
