import React, { useState, useEffect } from "react";
import { getAppDefinition } from "../../appCatalog";
import { useSystem } from "../../context/SystemContext";
import { useWindow } from "../../context/WindowContext";
import { WIFI_SSID } from "../../networkState";
import { ramSpeedMHz, readBiosSettings } from "../Boot/biosSettings";
import { OS_USER } from "../../osUser";
import { NETWORK_INFO, SYSTEM_INFO } from "../../systemInfo";
import { matchesSearch } from "../../turkish";
import {
  Cpu,
  HardDrive,
  ListCollapse,
  Activity,
  Memory,
  History,
  Monitor,
  Search,
  Pause,
  Play,
  Users,
  List,
  Server,
  Power,
  Wifi,
  WifiOff,
} from "../Common/FluentIcons";
import { AppWindowIcon, DiscordIcon } from "../Common/Win11Icons";
import {
  formatNetRate,
  formatNumber,
  formatPercent,
  formatUptime,
  processId,
} from "./taskmgrFormat";
import "./taskmgr.css";

type TabId =
  | "processes"
  | "performance"
  | "history"
  | "startup"
  | "users"
  | "details"
  | "services";
type Resource = "cpu" | "memory" | "disk" | "network" | "gpu";

const TABS: { id: TabId; label: string; Icon: typeof Cpu }[] = [
  { id: "processes", label: "İşlemler", Icon: ListCollapse },
  { id: "performance", label: "Performans", Icon: Activity },
  { id: "history", label: "Uygulama geçmişi", Icon: History },
  { id: "startup", label: "Başlangıç uygulamaları", Icon: Power },
  { id: "users", label: "Kullanıcılar", Icon: Users },
  { id: "details", label: "Ayrıntılar", Icon: List },
  { id: "services", label: "Hizmetler", Icon: Server },
];

/** Executable names where they differ from the app id. */
const EXECUTABLES: Record<string, string> = {
  edge: "chrome",
  cmd: "WindowsTerminal",
  settings: "SystemSettings",
  calculator: "CalculatorApp",
  paint: "mspaint",
  vscode: "Code",
  camera: "WindowsCamera",
  imageviewer: "Photos",
  store: "WinStore.App",
  taskmgr: "Taskmgr",
  torrent: "qbittorrent",
};

const APP_HISTORY: [appId: string, cpuTime: string, network: string, priority: string][] = [
  ["edge", "14 dk 22 sn", "125,4 MB", "Normal"],
  ["paint", "2 dk 15 sn", "0 KB", "Normal"],
  ["vscode", "8 dk 40 sn", "12,8 MB", "Yüksek"],
  ["minesweeper", "45 sn", "0 KB", "Düşük"],
  ["notepad", "1 dk 4 sn", "0 KB", "Normal"],
];

const SERVICES: [name: string, pid: number, description: string, running: boolean, group: string][] = [
  ["AudioSrv", 912, "Windows Ses", true, "LocalService"],
  ["Dnscache", 1044, "DNS İstemcisi", true, "NetworkService"],
  ["Spooler", 0, "Yazdırma Biriktiricisi", false, "LocalSystem"],
  ["WinDefend", 1560, "Microsoft Defender Virüsten Koruma Hizmeti", true, "LocalSystem"],
  ["wuauserv", 0, "Windows Update", false, "LocalSystem"],
];

const SAMPLE_MS = 1200;
/** Samples that cover the 60 seconds a graph shows. */
const HISTORY_LENGTH = 60_000 / SAMPLE_MS + 1;
/** Top of the network graph, in Kbps. */
const NET_SCALE = 1500;

const randomInt = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const readUsage = (): Record<Resource, number> => ({
  cpu: randomInt(4, 11),
  memory: randomInt(18, 19),
  disk: Math.random() < 0.25 ? randomInt(5, 39) : randomInt(0, 2),
  network: randomInt(100, 1299),
  gpu: randomInt(3, 8),
});

const readCoreLoads = () =>
  Array.from({ length: SYSTEM_INFO.cpuThreads }, () =>
    Math.random() < 0.05 ? randomInt(15, 94) : randomInt(1, 8),
  );

interface ProcessStats {
  cpu: number;
  ram: number;
  disk: number;
  net: number;
}

const nextProcessStats = (old?: ProcessStats): ProcessStats =>
  old
    ? {
        cpu: clamp(old.cpu + Math.random() * 0.4 - 0.2, 0.1, 4),
        ram: clamp(old.ram + randomInt(-3, 3), 30, 400),
        disk: clamp(old.disk + Math.random() * 0.4 - 0.2, 0, 3),
        net: clamp(old.net + randomInt(-3, 3), 0, 12),
      }
    : {
        cpu: Math.random() * 0.8 + 0.1,
        ram: randomInt(50, 90),
        disk: Math.random() * 0.6,
        net: randomInt(0, 12),
      };

const GraphLine: React.FC<{ history: number[]; width: number; height: number; max: number }> = ({
  history,
  width,
  height,
  max,
}) => {
  const step = width / (history.length - 1);
  const line = history
    .map((value, index) => `${index * step},${height - Math.min(1, value / max) * height}`)
    .join(" ");
  return (
    <>
      <polygon className="perf-area" points={`0,${height} ${line} ${width},${height}`} />
      <polyline className="perf-line" vectorEffect="non-scaling-stroke" points={line} />
    </>
  );
};

const Sparkline: React.FC<{ history: number[]; max?: number }> = ({ history, max = 100 }) => (
  <span className="perf-sidebar-item-sparkline">
    <svg viewBox="0 0 120 30" preserveAspectRatio="none" className="sparkline-svg" aria-hidden="true">
      <GraphLine history={history} width={120} height={30} max={max} />
    </svg>
  </span>
);

const LargeGraph: React.FC<{ history: number[]; max?: number; label: string }> = ({
  history,
  max = 100,
  label,
}) => (
  <svg
    viewBox="0 0 450 180"
    preserveAspectRatio="none"
    className="perf-large-svg"
    role="img"
    aria-label={label}
  >
    {[45, 90, 135].map((y) => (
      <line key={y} x1="0" y1={y} x2="450" y2={y} className="grid-line" vectorEffect="non-scaling-stroke" />
    ))}
    {[90, 180, 270, 360].map((x) => (
      <line key={x} x1={x} y1="0" x2={x} y2="180" className="grid-line" vectorEffect="non-scaling-stroke" />
    ))}
    <GraphLine history={history} width={450} height={180} max={max} />
  </svg>
);

const Spec: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="perf-spec-row">
    <span className="spec-label">{label}</span>
    <span className="spec-value">{children}</span>
  </div>
);

const Stat: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="stat-box">
    <span className="stat-box-label">{label}</span>
    <span className="stat-box-value">{children}</span>
  </div>
);

const gb = (value: number) => `${formatNumber(value)} GB`;

export const TaskManagerApp: React.FC = () => {
  const { allWindows, closeWindow } = useWindow();
  const { isOnline, installedAppIds } = useSystem();
  const [activeTab, setActiveTab] = useState<TabId>("processes");
  const [selectedProcId, setSelectedProcId] = useState<string | null>(null);
  const [procFilter, setProcFilter] = useState("");
  const [paused, setPaused] = useState(false);

  const [selectedPerfResource, setSelectedPerfResource] = useState<Resource>("cpu");
  const [cpuGraphMode, setCpuGraphMode] = useState<"overall" | "logical">("logical");
  const [coreLoads, setCoreLoads] = useState<number[]>(readCoreLoads);
  const [history, setHistory] = useState<Record<Resource, number[]>>(() => {
    const samples = Array.from({ length: HISTORY_LENGTH }, readUsage);
    const of = (resource: Resource) => samples.map((sample) => sample[resource]);
    return {
      cpu: of("cpu"),
      memory: of("memory"),
      disk: of("disk"),
      network: of("network").map((value) => (isOnline ? value : 0)),
      gpu: of("gpu"),
    };
  });
  const [uptime, setUptime] = useState(() => performance.now());
  const [processStats, setProcessStats] = useState<Record<string, ProcessStats>>({});

  const current = (resource: Resource) => history[resource][HISTORY_LENGTH - 1];
  const cpu = current("cpu");
  const ram = current("memory");
  const disk = current("disk");
  const net = isOnline ? current("network") : 0;
  const gpu = current("gpu");

  const cpuSpeed = `${formatNumber(SYSTEM_INFO.cpuBaseGHz + cpu * 0.015, 2)} GHz`;
  const ramUsed = (SYSTEM_INFO.ramGB * ram) / 100;
  const sharedGpuGB = SYSTEM_INFO.ramGB / 2;
  const gpuUsed = (SYSTEM_INFO.gpuMemoryGB * gpu) / 100;
  const sharedGpuUsed = (sharedGpuGB * ram) / 100;

  // Keyed on the id list so dragging/focusing windows doesn't restart the timer.
  const windowIdsKey = JSON.stringify(allWindows.map((win) => win.id));

  useEffect(() => {
    if (paused) return;
    const ids = JSON.parse(windowIdsKey) as string[];
    const updateStats = () =>
      setProcessStats((prev) =>
        Object.fromEntries(ids.map((id) => [id, nextProcessStats(prev[id])])),
      );
    const first = window.setTimeout(updateStats, 0);
    const interval = window.setInterval(updateStats, 2000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(interval);
    };
  }, [windowIdsKey, paused]);

  useEffect(() => {
    if (paused) return;
    // The PC has been on since the page was loaded.
    const clock = window.setInterval(() => setUptime(performance.now()), 1000);
    const graphs = window.setInterval(() => {
      const usage = readUsage();
      if (!isOnline) usage.network = 0;
      setHistory((prev) => {
        const push = (resource: Resource) => [...prev[resource].slice(1), usage[resource]];
        return {
          cpu: push("cpu"),
          memory: push("memory"),
          disk: push("disk"),
          network: push("network"),
          gpu: push("gpu"),
        };
      });
      setCoreLoads(readCoreLoads());
    }, SAMPLE_MS);
    return () => {
      window.clearInterval(clock);
      window.clearInterval(graphs);
    };
  }, [paused, isOnline]);

  const visibleProcesses = allWindows.filter((win) =>
    matchesSearch(procFilter, win.title, getAppDefinition(win.appId).title, win.appId),
  );
  const selectedProcess = allWindows.find((win) => win.id === selectedProcId);

  const endTaskButton = (
    <button
      type="button"
      className="taskmgr-end-btn"
      disabled={!selectedProcess}
      onClick={() => {
        if (selectedProcess) closeWindow(selectedProcess.id);
        setSelectedProcId(null);
      }}
    >
      Görevi sonlandır
    </button>
  );

  const selectableRow = (id: string) => ({
    className: selectedProcId === id ? "selected" : undefined,
    "aria-selected": selectedProcId === id,
    tabIndex: 0,
    onClick: () => setSelectedProcId(id),
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      setSelectedProcId(id);
    },
  });

  const resources: {
    id: Resource;
    title: string;
    value: string;
    desc: string;
    Icon: typeof Cpu;
    max?: number;
  }[] = [
    { id: "cpu", title: "CPU", value: formatPercent(cpu), desc: cpuSpeed, Icon: Cpu },
    {
      id: "memory",
      title: "Bellek",
      value: formatPercent(ram),
      desc: `${formatNumber(ramUsed)}/${SYSTEM_INFO.ramGB} GB`,
      Icon: Memory,
    },
    { id: "disk", title: "Disk 0 (C:)", value: formatPercent(disk), desc: "SSD", Icon: HardDrive },
    {
      id: "network",
      title: "Wi-Fi",
      value: formatNetRate(net),
      desc: isOnline ? WIFI_SSID : "Bağlı değil",
      Icon: isOnline ? Wifi : WifiOff,
      max: NET_SCALE,
    },
    {
      id: "gpu",
      title: "GPU 0",
      value: formatPercent(gpu),
      desc: SYSTEM_INFO.gpuShort,
      Icon: Monitor,
    },
  ];

  return (
    <div className="taskmgr-container">
      {/* Sidebar Navigation — Win11 style */}
      <nav className="taskmgr-sidebar" aria-label="Görev Yöneticisi">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`taskmgr-sidebar-item ${activeTab === item.id ? "active" : ""}`}
            onClick={() => setActiveTab(item.id)}
            title={item.label}
            aria-label={item.label}
            aria-current={activeTab === item.id ? "page" : undefined}
          >
            <item.Icon size={18} strokeWidth={1.85} />
            <span>{item.label}</span>
          </button>
        ))}
        <button
          type="button"
          className="taskmgr-sidebar-item taskmgr-pause"
          onClick={() => setPaused((value) => !value)}
          title={paused ? "Güncellemeyi sürdür" : "Güncellemeyi duraklat"}
          aria-label={paused ? "Güncellemeyi sürdür" : "Güncellemeyi duraklat"}
        >
          {paused ? <Play size={18} /> : <Pause size={18} />}
          <span>{paused ? "Sürdür" : "Duraklat"}</span>
        </button>
      </nav>

      {/* Main Details Area */}
      <div className="taskmgr-main">
        {activeTab === "processes" && (
          <div className="taskmgr-tab-view processes">
            <div className="taskmgr-toolbar">
              <div className="taskmgr-toolbar-left">
                <h2>İşlemler</h2>
                <div className="taskmgr-search">
                  <Search size={14} />
                  <input
                    value={procFilter}
                    onChange={(e) => setProcFilter(e.target.value)}
                    placeholder="İşlem ara"
                    aria-label="İşlem ara"
                  />
                </div>
              </div>
              <div className="taskmgr-toolbar-right">{endTaskButton}</div>
            </div>

            <div className="processes-table-wrapper">
              <table className="processes-table" role="grid" aria-label="İşlemler">
                <thead>
                  <tr>
                    <th className="col-name">Ad</th>
                    <th className="col-status">Durum</th>
                    <th className="col-metric">CPU</th>
                    <th className="col-metric">Bellek</th>
                    <th className="col-metric">Disk</th>
                    <th className="col-metric">Ağ</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleProcesses.map((win) => {
                    const stats = processStats[win.id];
                    return (
                      <tr key={win.id} {...selectableRow(win.id)}>
                        <td className="col-name">
                          <span className="proc-icon-wrap">
                            <AppWindowIcon appId={win.appId} size={16} />
                          </span>
                          <span>{win.title}</span>
                        </td>
                        <td>
                          <span className={`status-badge ${win.isMinimized ? "stopped" : "running"}`}>
                            {win.isMinimized ? "Askıda" : "Çalışıyor"}
                          </span>
                        </td>
                        <td className="col-metric cpu">{formatPercent(stats?.cpu ?? 0, 1)}</td>
                        <td className="col-metric">{formatNumber(stats?.ram ?? 0)} MB</td>
                        <td className="col-metric">{formatNumber(stats?.disk ?? 0)} MB/sn</td>
                        <td className="col-metric">
                          {formatNetRate(isOnline ? (stats?.net ?? 0) : 0)}
                        </td>
                      </tr>
                    );
                  })}
                  {visibleProcesses.length === 0 && (
                    <tr>
                      <td colSpan={6} className="processes-empty">
                        Aramanızla eşleşen işlem yok.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "performance" && (
          <div className="taskmgr-tab-view performance">
            <div className="perf-split-layout">
              <div className="perf-sidebar">
                {resources.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    className={`perf-sidebar-item perf-${item.id} ${selectedPerfResource === item.id ? "active" : ""}`}
                    onClick={() => setSelectedPerfResource(item.id)}
                    aria-pressed={selectedPerfResource === item.id}
                  >
                    <span className="perf-sidebar-item-meta">
                      <span className="perf-sidebar-item-title-box">
                        <item.Icon size={12} className="perf-sidebar-icon" />
                        <span className="perf-sidebar-item-title">{item.title}</span>
                      </span>
                      <span className="perf-sidebar-item-percent">{item.value}</span>
                    </span>
                    <span className="perf-sidebar-item-desc">{item.desc}</span>
                    <Sparkline history={history[item.id]} max={item.max} />
                  </button>
                ))}
              </div>

              <div className="perf-details-panel">
                {selectedPerfResource === "cpu" && (
                  <div className="perf-resource-panel perf-cpu animate-fade-in">
                    <div className="perf-resource-header">
                      <div>
                        <div className="perf-resource-name">CPU</div>
                        <div className="perf-resource-model">{SYSTEM_INFO.cpu}</div>
                      </div>
                      <button
                        type="button"
                        className="perf-graph-toggle-btn"
                        onClick={() =>
                          setCpuGraphMode((mode) => (mode === "overall" ? "logical" : "overall"))
                        }
                      >
                        {cpuGraphMode === "overall"
                          ? "Mantıksal işlemcileri göster"
                          : "Genel kullanımı göster"}
                      </button>
                    </div>
                    <div className="perf-graph-container">
                      {cpuGraphMode === "logical" ? (
                        <div
                          className="cores-grid"
                          role="img"
                          aria-label={`${SYSTEM_INFO.cpuThreads} mantıksal işlemcinin kullanımı`}
                        >
                          {coreLoads.map((load, index) => (
                            <div
                              key={index}
                              className="core-cell"
                              style={{ "--load": `${5 + load * 0.95}%` } as React.CSSProperties}
                              title={`İşlemci ${index}: ${formatPercent(load)}`}
                            />
                          ))}
                        </div>
                      ) : (
                        <LargeGraph history={history.cpu} label="CPU kullanımı grafiği" />
                      )}
                      <div className="perf-graph-label">
                        {cpuGraphMode === "logical"
                          ? `${SYSTEM_INFO.cpuThreads} mantıksal işlemci`
                          : "60 saniye"}
                      </div>
                      <div className="perf-graph-overlay-percent">
                        Kullanım: {formatPercent(cpu)}
                      </div>
                    </div>

                    <div className="perf-specs-grid">
                      <div className="perf-stats-dashboard">
                        <div className="stats-row-top">
                          <Stat label="Kullanım">{formatPercent(cpu)}</Stat>
                          <Stat label="Hız">{cpuSpeed}</Stat>
                        </div>
                        <div className="stats-row-middle">
                          <Stat label="İşlemler">308</Stat>
                          <Stat label="İş parçacıkları">4519</Stat>
                          <Stat label="Tanıtıcılar">147336</Stat>
                        </div>
                        <div className="stats-row-bottom">
                          <Stat label="Çalışma süresi">{formatUptime(uptime)}</Stat>
                        </div>
                      </div>

                      <div className="perf-spec-column">
                        <Spec label="Temel hız">{formatNumber(SYSTEM_INFO.cpuBaseGHz, 2)} GHz</Spec>
                        <Spec label="Yuvalar">1</Spec>
                        <Spec label="Çekirdekler">{SYSTEM_INFO.cpuCores}</Spec>
                        <Spec label="Mantıksal işlemciler">{SYSTEM_INFO.cpuThreads}</Spec>
                        <Spec label="Sanallaştırma">Etkin</Spec>
                        <Spec label="L1 önbellek">15,0 MB</Spec>
                        <Spec label="L2 önbellek">192 MB</Spec>
                        <Spec label="L3 önbellek">384 MB</Spec>
                      </div>
                    </div>
                  </div>
                )}

                {selectedPerfResource === "memory" && (
                  <div className="perf-resource-panel perf-memory animate-fade-in">
                    <div className="perf-resource-header">
                      <div>
                        <div className="perf-resource-name">Bellek</div>
                        <div className="perf-resource-model">
                          {SYSTEM_INFO.ramGB} GB {SYSTEM_INFO.ramType}
                        </div>
                      </div>
                    </div>
                    <div className="perf-graph-container">
                      <LargeGraph history={history.memory} label="Bellek kullanımı grafiği" />
                      <div className="perf-graph-label">60 saniye</div>
                      <div className="perf-graph-overlay-percent">
                        Bellek kullanımı: {gb(ramUsed)} ({formatPercent(ram)})
                      </div>
                    </div>

                    <div className="perf-specs-grid">
                      <div className="perf-spec-column">
                        <Spec label="Kullanımda">{gb(ramUsed)}</Spec>
                        <Spec label="Kullanılabilir">{gb(SYSTEM_INFO.ramGB - ramUsed)}</Spec>
                        <Spec label="Taahhüt edilen">{formatNumber(ramUsed + 4.2)}/312 GB</Spec>
                        <Spec label="Önbelleğe alınan">12,4 GB</Spec>
                      </div>
                      <div className="perf-spec-column">
                        <Spec label="Hız">{ramSpeedMHz(readBiosSettings())} MHz</Spec>
                        <Spec label="Kullanılan yuvalar">8/16</Spec>
                        <Spec label="Form faktörü">RDIMM</Spec>
                        <Spec label="Donanıma ayrılmış">1,2 GB</Spec>
                      </div>
                    </div>
                  </div>
                )}

                {selectedPerfResource === "disk" && (
                  <div className="perf-resource-panel perf-disk animate-fade-in">
                    <div className="perf-resource-header">
                      <div>
                        <div className="perf-resource-name">Disk 0 (C:)</div>
                        <div className="perf-resource-model">{SYSTEM_INFO.disk}</div>
                      </div>
                    </div>
                    <div className="perf-graph-container">
                      <LargeGraph history={history.disk} label="Disk etkin süre grafiği" />
                      <div className="perf-graph-label">60 saniye</div>
                      <div className="perf-graph-overlay-percent">
                        Etkin süre: {formatPercent(disk)}
                      </div>
                    </div>

                    <div className="perf-specs-grid">
                      <div className="perf-spec-column">
                        <Spec label="Etkin süre">{formatPercent(disk)}</Spec>
                        <Spec label="Ortalama yanıt süresi">
                          {formatNumber(disk > 0 ? 0.8 + disk * 0.15 : 0.1)} ms
                        </Spec>
                        <Spec label="Okuma hızı">{formatNumber(disk > 1 ? disk * 24.5 : 0)} MB/sn</Spec>
                        <Spec label="Yazma hızı">{formatNumber(disk > 2 ? disk * 12.8 : 0)} MB/sn</Spec>
                      </div>
                      <div className="perf-spec-column">
                        <Spec label="Kapasite">{formatNumber(SYSTEM_INFO.diskTotalGB / 1000, 2)} TB</Spec>
                        <Spec label="Sistem diski">Evet</Spec>
                        <Spec label="Bölüm stili">GPT</Spec>
                        <Spec label="Sıcaklık">42 °C</Spec>
                      </div>
                    </div>
                  </div>
                )}

                {selectedPerfResource === "network" && (
                  <div className="perf-resource-panel perf-network animate-fade-in">
                    <div className="perf-resource-header">
                      <div>
                        <div className="perf-resource-name">Wi-Fi</div>
                        <div className="perf-resource-model">
                          {isOnline ? WIFI_SSID : "Bağlı değil"}
                        </div>
                      </div>
                    </div>
                    <div className="perf-graph-container">
                      <LargeGraph history={history.network} max={NET_SCALE} label="Wi-Fi aktarım hızı grafiği" />
                      <div className="perf-graph-label">60 saniye</div>
                      <div className="perf-graph-overlay-percent">
                        Aktarım hızı: {formatNetRate(net)}
                      </div>
                    </div>

                    <div className="perf-specs-grid">
                      <div className="perf-spec-column">
                        <Spec label="Alma hızı">{formatNetRate(net)}</Spec>
                        <Spec label="Gönderme hızı">{formatNetRate(net * 0.08)}</Spec>
                        <Spec label="Bağlantı türü">Wi-Fi</Spec>
                        <Spec label="Durum">{isOnline ? "Bağlı" : "Bağlı değil"}</Spec>
                      </div>
                      {isOnline && (
                        <div className="perf-spec-column">
                          <Spec label="Bağlantı hızı">{NETWORK_INFO.linkMbps} Mbps</Spec>
                          <Spec label="IPv4 adresi">{NETWORK_INFO.ipv4}</Spec>
                          <Spec label="Ağ geçidi">{NETWORK_INFO.gateway}</Spec>
                          <Spec label="DNS sunucusu">{NETWORK_INFO.dns}</Spec>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {selectedPerfResource === "gpu" && (
                  <div className="perf-resource-panel perf-gpu animate-fade-in">
                    <div className="perf-resource-header">
                      <div>
                        <div className="perf-resource-name">GPU 0</div>
                        <div className="perf-resource-model">{SYSTEM_INFO.gpu}</div>
                      </div>
                    </div>
                    <div className="perf-graph-container">
                      <LargeGraph history={history.gpu} label="GPU kullanımı grafiği" />
                      <div className="perf-graph-label">60 saniye</div>
                      <div className="perf-graph-overlay-percent">
                        GPU kullanımı: {formatPercent(gpu)} · Sıcaklık: 58 °C
                      </div>
                    </div>

                    <div className="perf-specs-grid">
                      <div className="perf-spec-column">
                        <Spec label="GPU kullanımı">{formatPercent(gpu)}</Spec>
                        <Spec label="Ayrılmış GPU belleği">
                          {formatNumber(gpuUsed)}/{gb(SYSTEM_INFO.gpuMemoryGB)}
                        </Spec>
                        <Spec label="Paylaşılan GPU belleği">
                          {formatNumber(sharedGpuUsed)}/{gb(sharedGpuGB)}
                        </Spec>
                        <Spec label="Toplam GPU belleği">
                          {formatNumber(gpuUsed + sharedGpuUsed)}/
                          {gb(SYSTEM_INFO.gpuMemoryGB + sharedGpuGB)}
                        </Spec>
                      </div>
                      <div className="perf-spec-column">
                        <Spec label="Sürücü sürümü">552.22</Spec>
                        <Spec label="Sürücü tarihi">16.04.2026</Spec>
                        <Spec label="DirectX sürümü">12 (FL 12.2)</Spec>
                        <Spec label="Fiziksel konum">PCI veri yolu 1, aygıt 0, işlev 0</Spec>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === "history" && (
          <div className="taskmgr-tab-view">
            <div className="taskmgr-header">
              <h2>Uygulama geçmişi</h2>
              <span className="taskmgr-desc">Geçerli kullanıcı hesabının kaynak kullanımı.</span>
            </div>
            <div className="processes-table-wrapper">
              <table className="processes-table">
                <thead>
                  <tr>
                    <th>Uygulama</th>
                    <th>CPU süresi</th>
                    <th>Ağ kullanımı</th>
                    <th>Öncelik</th>
                  </tr>
                </thead>
                <tbody>
                  {APP_HISTORY.map(([appId, cpuTime, network, priority]) => (
                    <tr key={appId}>
                      <td className="col-name">
                        <span className="proc-icon-wrap">
                          <AppWindowIcon appId={appId} size={16} />
                        </span>
                        {getAppDefinition(appId).title}
                      </td>
                      <td>{cpuTime}</td>
                      <td>{network}</td>
                      <td>{priority}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "startup" && (
          <div className="taskmgr-tab-view">
            <div className="taskmgr-toolbar">
              <div className="taskmgr-toolbar-left">
                <h2>Başlangıç uygulamaları</h2>
              </div>
            </div>
            <div className="processes-table-wrapper">
              <table className="processes-table">
                <thead>
                  <tr>
                    <th>Ad</th>
                    <th>Yayımcı</th>
                    <th>Durum</th>
                    <th>Başlangıç etkisi</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="col-name">
                      <span className="proc-icon-wrap">
                        <AppWindowIcon appId="edge" size={16} />
                      </span>
                      Google Chrome
                    </td>
                    <td>Google LLC</td>
                    <td>Etkin</td>
                    <td>Orta</td>
                  </tr>
                  {installedAppIds.includes("fdm") && (
                    <tr>
                      <td className="col-name">
                        <span className="proc-icon-wrap">
                          <AppWindowIcon appId="fdm" size={16} />
                        </span>
                        Free Download Manager
                      </td>
                      <td>FreeDownloadManager.ORG</td>
                      <td>Etkin</td>
                      <td>Düşük</td>
                    </tr>
                  )}
                  <tr>
                    <td className="col-name">
                      <span className="proc-icon-wrap">
                        <DiscordIcon size={16} />
                      </span>
                      Discord
                    </td>
                    <td>Discord Inc.</td>
                    <td>Devre dışı</td>
                    <td>Yüksek</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "users" && (
          <div className="taskmgr-tab-view">
            <div className="taskmgr-toolbar">
              <div className="taskmgr-toolbar-left">
                <h2>Kullanıcılar</h2>
              </div>
            </div>
            <div className="processes-table-wrapper">
              <table className="processes-table">
                <thead>
                  <tr>
                    <th>Kullanıcı</th>
                    <th>Durum</th>
                    <th className="col-metric">CPU</th>
                    <th className="col-metric">Bellek</th>
                    <th className="col-metric">Disk</th>
                    <th className="col-metric">Ağ</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="col-name">
                      <span className="proc-icon-wrap">
                        <Users size={16} />
                      </span>
                      <strong>{OS_USER.displayName}</strong>
                    </td>
                    <td>
                      <span className="status-badge running">Etkin</span>
                    </td>
                    <td className="col-metric cpu">{formatPercent(cpu)}</td>
                    <td className="col-metric">{formatPercent(ram)}</td>
                    <td className="col-metric">{formatPercent(disk)}</td>
                    <td className="col-metric">{formatNetRate(net)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "details" && (
          <div className="taskmgr-tab-view">
            <div className="taskmgr-toolbar">
              <div className="taskmgr-toolbar-left">
                <h2>Ayrıntılar</h2>
              </div>
              <div className="taskmgr-toolbar-right">{endTaskButton}</div>
            </div>
            <div className="processes-table-wrapper">
              <table className="processes-table" role="grid" aria-label="Ayrıntılar">
                <thead>
                  <tr>
                    <th>Ad</th>
                    <th>PID</th>
                    <th>Durum</th>
                    <th>Kullanıcı adı</th>
                    <th className="col-metric">CPU</th>
                    <th className="col-metric">Bellek</th>
                  </tr>
                </thead>
                <tbody>
                  {allWindows.map((win) => (
                    <tr key={win.id} {...selectableRow(win.id)}>
                      <td className="col-name">
                        <span className="proc-icon-wrap">
                          <AppWindowIcon appId={win.appId} size={16} />
                        </span>
                        {EXECUTABLES[win.appId] ?? win.appId}.exe
                      </td>
                      <td>{processId(win.id)}</td>
                      <td>{win.isMinimized ? "Askıda" : "Çalışıyor"}</td>
                      <td>{OS_USER.displayName}</td>
                      <td className="col-metric cpu">
                        {formatPercent(processStats[win.id]?.cpu ?? 0, 1)}
                      </td>
                      <td className="col-metric">
                        {formatNumber(processStats[win.id]?.ram ?? 0)} MB
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "services" && (
          <div className="taskmgr-tab-view">
            <div className="taskmgr-toolbar">
              <div className="taskmgr-toolbar-left">
                <h2>Hizmetler</h2>
              </div>
            </div>
            <div className="processes-table-wrapper">
              <table className="processes-table">
                <thead>
                  <tr>
                    <th>Ad</th>
                    <th>PID</th>
                    <th>Açıklama</th>
                    <th>Durum</th>
                    <th>Grup</th>
                  </tr>
                </thead>
                <tbody>
                  {SERVICES.map(([name, pid, description, running, group]) => (
                    <tr key={name}>
                      <td>{name}</td>
                      <td>{pid || ""}</td>
                      <td>{description}</td>
                      <td>
                        <span className={`status-badge ${running ? "running" : "stopped"}`}>
                          {running ? "Çalışıyor" : "Durduruldu"}
                        </span>
                      </td>
                      <td>{group}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default TaskManagerApp;
