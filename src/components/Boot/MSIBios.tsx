import React, { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  HardDrive,
  Usb,
  Disc,
  Ethernet,
  RefreshCw,
  Camera,
  Search,
  X,
  ArrowUp,
  ArrowDown,
} from "../Common/FluentIcons";
import { useFS } from "../../context/FSContext";
import { useWindow } from "../../context/WindowContext";
import { useCloseGuard } from "../../closeGuards";
import { osAlert, osAskSave } from "../../dialogs";
import { notify } from "../../notifications";
import { userPath } from "../../osUser";
import { SYSTEM_INFO } from "../../systemInfo";
import { matchesSearch } from "../../turkish";
import { BiosPasswordPrompt } from "./BiosPasswordPrompt";
import { captureElement } from "./biosScreenshot";
import {
  BOOT_DEVICES,
  FAN_TEMPS,
  fanSpeedAt,
  ramSpeedMHz,
  readBiosSettings,
  sameBiosSettings,
  saveBiosSettings,
  type BiosSettings,
} from "./biosSettings";
import "./bios.css";
import "./biosSetup.css";

interface BIOSSetupProps {
  onExit: () => void;
  isWindowed?: boolean;
}

type Tab = "home" | "settings" | "mflash" | "monitor" | "security" | "search";

const APP_NAME = "MSI Click BIOS 5";
const CPU_BOOST_GHZ = 3.7;
const FAN_MAX_RPM = 4000;
const MFLASH_MS = 3000;

const DEVICE_ICONS: Record<string, typeof HardDrive> = {
  ssd: HardDrive,
  usb: Usb,
  cd: Disc,
  net: Ethernet,
};

const MENU: { tab: Tab; title: string; subtitle: string; help: string }[] = [
  {
    tab: "settings",
    title: "AYARLAR",
    subtitle: "Anakart ayarları",
    help: "Önyükleme modu, hızlı önyükleme, işlemci ve bellek hızı seçeneklerini açar.",
  },
  {
    tab: "mflash",
    title: "M-FLASH",
    subtitle: "BIOS güncelleme",
    help: "BIOS yazılımını USB bellekteki dosyadan güncellemek için sistemi M-FLASH modunda başlatır.",
  },
  {
    tab: "monitor",
    title: "DONANIM",
    subtitle: "Sıcaklık ve fan",
    help: "İşlemci fanının hangi sıcaklıkta ne kadar hızlı döneceğini ayarlar.",
  },
  {
    tab: "security",
    title: "GÜVENLİK",
    subtitle: "Sistem koruması",
    help: "Yönetici ve kullanıcı şifreleri ile Güvenli Önyükleme seçeneği.",
  },
];

/** Everything the search finds; `id` is the row's id on its page. */
const SEARCH_ITEMS: { id: string; tab: Tab; label: string; keywords: string }[] = [
  { id: "bootMode", tab: "settings", label: "Önyükleme Modu", keywords: "boot UEFI Legacy CSM" },
  { id: "fastBoot", tab: "settings", label: "Hızlı Önyükleme", keywords: "Fast Boot POST açılış" },
  { id: "gameBoost", tab: "settings", label: "MSI Game Boost", keywords: "CPU işlemci hız aşırtma overclock" },
  { id: "axmp", tab: "settings", label: "A-XMP Profil 1", keywords: "RAM bellek DDR5 hız MHz" },
  { id: "saveExit", tab: "settings", label: "Kaydet ve Çık", keywords: "F10 çıkış" },
  { id: "mflash", tab: "mflash", label: "M-FLASH", keywords: "BIOS güncelleme USB" },
  { id: "fan", tab: "monitor", label: "Fan Hızı Eğrisi", keywords: "donanım sıcaklık soğutma RPM" },
  { id: "adminPassword", tab: "security", label: "Yönetici Şifresi", keywords: "parola kurulum" },
  { id: "userPassword", tab: "security", label: "Kullanıcı Şifresi", keywords: "parola açılış" },
  { id: "secureBoot", tab: "security", label: "Güvenli Önyükleme", keywords: "Secure Boot imza" },
];

const formatGHz = (value: number) =>
  `${value.toLocaleString("tr-TR", { minimumFractionDigits: 2 })} GHz`;

const MsiDragonLogo: React.FC = () => (
  <svg
    width="260"
    height="260"
    viewBox="0 0 120 120"
    fill="none"
    className="bios-neon-logo"
    aria-hidden="true"
    xmlns="http://www.w3.org/2000/svg"
  >
    <defs>
      <linearGradient
        id="neonDragonGrad"
        x1="0%"
        y1="0%"
        x2="100%"
        y2="100%"
      >
        <stop offset="0%" stopColor="#00f0ff" />
        <stop offset="50%" stopColor="#ff0080" />
        <stop offset="100%" stopColor="#ff0000" />
      </linearGradient>
    </defs>
    <path
      d="M 60 8 C 87 8, 107 16, 110 28 C 110 65, 98 94, 60 112 C 22 94, 10 65, 10 28 C 13 16, 33 8, 60 8 Z"
      fill="none"
      stroke="url(#neonDragonGrad)"
      strokeWidth="3"
    />
    <g transform="translate(38, 38) scale(1.8)">
      <path
        d="M16.362 10.042c-1.044.56-2.193 1.05-3.7 1.142a4.26 4.26 0 0 1-2.321-.556c-.155-.09-.51-.26-.503-.457.011-.242.582-.303.816-.306 5.262-.178 6.29-2.472 6.286-2.563 0-.083-.09.011-.09.011-1.38 1.777-4.937 1.973-4.937 1.973-.877.121-1.761-.08-2.215-.529a.794.794 0 0 1-.215-.39c-.102.122-.17.25-.291.379-.114.128-.458.499-.484.06-.019-.325.076-.393.2-.586a5.178 5.178 0 0 1 .193-.276c.374-.49.684-.997 1.123-1.402.037-.038.11-.075.09-.11a6.221 6.221 0 0 0-3.624 4.166 6.508 6.508 0 0 0-.23 1.72c0 .62.082 1.209.21 1.75.258 1.073.56 1.817 1.033 2.66.155-.211.219-.491.306-.752.098-.276.166-.642.302-.87.321-.528 2.079-.396 1.599-.763a3.613 3.613 0 0 1-.397-.359 7.083 7.083 0 0 1-.673-.831c-.412-.582-.756-1.285-.79-2.2.469 1.21 1.18 2.222 2.313 2.774.378.182.813.378 1.323.367-1.341-.253-2.162-1.285-2.717-2.374-.087-.17-.208-.332-.25-.476a.4.4 0 0 1-.011-.189c.076-.336.484-.17.726-.083a8.489 8.489 0 0 0 3.602.438 6.678 6.678 0 0 0 1.874-.476c.545-.227 1.04-.518 1.452-.896m-2.34 2.657a8.001 8.001 0 0 1-2.4-.189 3.969 3.969 0 0 1-1.754-.865c-.181-.166-.295-.469-.597-.397-.026.22.151.378.272.514a3.507 3.507 0 0 0 1.573.896c.835.257 2.003.283 2.906.038M11.35 10.22c-.178 0-.771-.098-.786.098-.012.121.245.212.381.25.53.136 1.255.086 1.784.037a8.515 8.515 0 0 0 2.098-.465c.99-.362 1.795-.88 2.457-1.55.181-.18.162-.234-.034-.067a6.365 6.365 0 0 1-1.769 1.032c-1.172.472-2.517.665-4.131.665m6.576-6.717c.136.034.299.027.37.068.133.08.133.273.224.431-.54.091-.718-.302-.972-.585.091.007.227.052.378.086M7.325 16.57c-.393-.613-2.39-3.19-.832-6.989 2.128-5.178 7.88-3.772 8.421-3.557.064-.434.257-.884.764-.994a1.712 1.712 0 0 1 .612 0c-.522.193-1.077.427-1.05.976.022.49.52.835.936.91 0 0 .33.072.567-.075a.019.019 0 0 0 .016-.012c.064-.037.12-.075.204-.105a.979.979 0 0 1 .529-.023c.049.011.143.09.227.087.052 0 .136-.076.211-.087.2-.038.397.072.582.147.125.053.465.099.488.273.011.12-.178.264-.28.34a1.765 1.765 0 0 1-.423.23c.56-.045 1.682-.48 1.512.246-.015.076-.057.14-.042.178.578-.197.76-.685.673-1.372-.076.022-.14.17-.2.215v-.004c0-.196.01-.491-.125-.612.068.359-.121.53-.382.654a6.176 6.176 0 0 0-.695-.975c-.027.113-.012.26-.046.37a.518.518 0 0 0-.438-.351c-.129-.02-.272.022-.427 0-.2-.034-.431-.174-.446-.325-.027-.25.423-.367.65-.428.049.163.117.295.17.45a1.693 1.693 0 0 1 .964-.43c.102 0 .329.037.363.113.079.162-.129.355-.19.427-.037.038-.098.08-.079.102.39-.102.567-.355.84-.544.143.189.196.59.173.858.31-.303.318-.824.291-1.376a1.761 1.761 0 0 1 .749.597 1.943 1.943 0 0 0-.68-.756c-.1-.064-.228-.094-.303-.166-.068-.068-.151-.303-.242-.322-.113-.022-.265.11-.397.118-.238.019-.367-.144-.416-.378-.578.158-.8-.197-.937-.632-.023-.075-.023-.18-.06-.264-.042-.106-.273-.212-.394-.257a1.092 1.092 0 0 0-.548-.068c-.17.026-.294.113-.491.12-.476.027-.971-.18-1.357-.37A8.289 8.289 0 0 1 12.896.113c-.03-.038-.053-.094-.11-.113.125.385.348.707.556 1.005.639.915 1.47 1.58 2.283 2.215a1.308 1.308 0 0 1-.805-.208 4.165 4.165 0 0 1-.65-.416c-.85.726-2.548.81-3.916 1.134.567-.019 1.417.163 1.916.246h-.015c-2.389.094-4.449.794-5.877 2.147.37-.136.706-.306 1.118-.405-.59.537-1.171 1.096-1.644 1.75-.468.647-.967 1.33-.986 2.404.287-.28.578-.642.979-.847a13.108 13.108 0 0 0-.85 2.268c-.197.718-.492 1.913-.02 2.582.03-.238.03-.51.19-.624.28.661.76 1.996 2.26 3.319m5.68-14.095c.114.102.333.273.465.265.208 0 .314-.189.458-.272-.719-.321-1.388-.786-2.034-1.168.098.151.227.28.355.435.239.272.477.506.756.74m-8.05 5.16c.075.155 0 .366.011.517.234-.635.688-1.134 1.119-1.572.023-.026.087-.08.049-.072-.227.11-.355.314-.665.34-.174-.196-.174-.793.06-.922.288.087.477-.162.446-.427-.056-.423-.578-.707-.816-.877.125.159.367.303.423.537.02.083.015.242-.075.268-.133.038-.208-.11-.34-.09-.114.018-.167.219-.19.359a2.76 2.76 0 0 0-.03.529c0 .087.034.219-.03.283-.08-.038-.098-.136-.132-.215-.125-.276-.34-.647-.254-1.013.057-.023.163.007.2-.03.02-.227-.143-.443-.29-.586a.983.983 0 0 0-.926-.227c.211.038.68.068.684.302 0 .087-.102.212-.129.28-.166.408.023.93.22 1.194.113.152.28.295.181.575-.128-.008-.246-.09-.363-.155-.166-.095-.34-.185-.423-.329-.083-.162-.09-.325-.204-.446-.284-.321-.896-.544-1.342-.272.378-.011.73.011.877.26a1.119 1.119 0 0 1 .12.454c.008.068-.01.16.023.208.057.098.235.083.34.144.14.08.227.298.382.435a1.02 1.02 0 0 0 .133.102c.242.143.816.196.937.446m3.046 10.057c-.578.306-.914.907-.986 1.67.113-.302.43-.46.767-.615.216-.099.601-.197.662-.397.053-.155.037-.405-.038-.507-.083-.113-.227-.147-.405-.15m1.406 2.683a1.708 1.708 0 0 0-.907 1.38c.117-.28.424-.398.734-.53.189-.076.517-.162.578-.317.045-.125.045-.326-.023-.416-.064-.095-.283-.167-.382-.121m1.701 1.625c-.321.287-.506.88-.476 1.444.08-.321.325-.446.605-.631.162-.102.491-.261.552-.42a.469.469 0 0 0-.118-.461c-.181-.151-.453-.026-.567.072m2.627.567c-.313.276-.415.831-.34 1.432.076-.302.238-.45.454-.635.128-.113.332-.264.374-.42.068-.256-.208-.51-.491-.377m.544-6.085c.174.022.34.113.476.158.011-.049-.05-.071-.08-.098-.385-.329-1.277-.196-1.473.208.034.072.155.076.173.162.016.091-.117.223-.185.295-.177.193-.344.303-.544.439-.098.068-.185.181-.302.17.06-.238.189-.333.29-.537.076-.136.25-.499.152-.646-.057-.095-.355-.046-.4-.151-.039-.087.03-.197.079-.25.14-.151.43-.234.687-.287-.393 0-1.103.132-1.27.457-.113.22-.015.53.231.556.095.306-.151.684-.333.824a.344.344 0 0 1-.15.083c-.303.038-.22-.31-.296-.53-.026-.075-.075-.139-.12-.2-.084.783.086 1.554.264 2.17-.019-.215.015-.43.151-.495.31-.151.726.075 1.089.098.378.019.597-.212.858-.22.136 0 .234.092.359.061.087-.022.159-.181.234-.28a1.017 1.017 0 0 1 .265-.256c.359-.208.73.075.967.208-.211-.39-.914-.688-1.451-.428-.113.053-.204.193-.336.265-.205.121-.48.087-.745.076-.09-.008-.189.019-.26-.042.067-.34.392-.351.634-.499.348-.208.68-.525.718-1.02 0-.068-.026-.163.027-.227.049-.068.174-.076.29-.06m3.138 5.204c-.136-.17-.446-.125-.488.087-.038.215.151.438.284.574a1.126 1.126 0 0 0 .514.36c.011 0 .019.018.022 0a1.01 1.01 0 0 1-.215-.477c-.038-.211-.026-.43-.12-.548m.585-9.343c.359.026.847.14.979.348-.087-.284-.631-1.867-3.156-1.758.503.151 1.077.321 1.512.597.132.08.325.204.302.405-.026.223-.446.434-.748.457-.325.023-.575-.128-.764-.227.321.409.847.715 1.591.635-.018-.094-.143-.204-.09-.347.038-.099.2-.125.374-.114m2.086 6.04c-.098.023-.219.163-.208.302.02.19.254.28.465.265a1.175 1.175 0 0 0 .718-.291c-.396.102-.672-.34-.975-.276m.34-.922c.235-.34.31-.896.393-1.414.042-.276.08-.529.16-.733.09-.22.241-.393.294-.616.05-.216-.038-.37-.113-.548-.174-.4-.348-.798-.673-1.002-.386-.245-.987-.177-1.535-.132a18.282 18.282 0 0 0-.767.076 5.216 5.216 0 0 1-.794.064c-1.096-.02-1.727-.548-1.848-1.542 0 0 0-.012-.011-.008-.151.99.408 1.576 1.21 1.75.064.136.21.257.162.446-.053.227-.424.234-.684.2a1.425 1.425 0 0 1-.658-.28 3.383 3.383 0 0 1-.854-1 2.699 2.699 0 0 0 2.721 1.836c.48-.034.919-.14 1.3-.287-.555 0-1.292.019-1.451-.367a.503.503 0 0 1 .06-.438c.47.056.889-.046 1.282-.068a2.744 2.744 0 0 1 .96.117 1.22 1.22 0 0 1 .642.438c.272.4.303.987.204 1.561a7.181 7.181 0 0 1-.453 1.41c-.37.922-1.111 2.317-1.697 2.835-.703.593-1.584.937-2.608 1.202a6.66 6.66 0 0 1-1.323.208c-1.054.045-1.901-.102-2.46-.598a2.445 2.445 0 0 1-.605-.914 6.474 6.474 0 0 1-.363-3.04c-.038-.007-.064.035-.083.046-.03.03-.057.065-.09.091-.371.333-1.146.813-1.834.488a.635.635 0 0 1-.314-.288c-.189-.363.095-.676.314-.846.162-.125.382-.284.654-.216.162.038.416.246.416.416 0 .098-.223.28-.394.28-.177 0-.29-.144-.377-.227-.016-.027-.046-.087-.087-.06-.19.83.986.8 1.39.404.348-.34.48-1.062.163-1.52-.189-.264-.54-.366-.93-.31-.347.053-.812.152-1.028.314-.302.235-.34.726-.46 1.111a3.651 3.651 0 0 1-.454.972c-.027.038-.072.064-.065.11.465.03.862.15 1.002.487a.907.907 0 0 1 .038.465c-.065.302-.238.555-.102.915.226.597 1.092.71 1.36 1.254.114.223.091.537.235.756.177.269.597.238.986.303.22.045.439.09.605.192.321.19.332.632.718.768.23.075.43-.038.624-.091.15-.042.31-.064.453-.09.337-.054.582.026.9.12a1.406 1.406 0 0 0 .895 0c.257-.098.443-.276.643-.438.408-.325.809-.631 1.353-.805.552-.174 1.21-.261 1.512-.643a2.124 2.124 0 0 0 .302-.839c.14-.631.344-1.202.639-1.652.151-.226.37-.4.525-.623m1.24-4.12c-.087.117-.28.132-.408.212-.027.46.476-.02.408-.216m.19 2.192c-.186.121-.553-.064-.711.095-.084.605.653.159.729-.068 0-.015 0-.03-.023-.027"
        fill="url(#neonDragonGrad)"
      />
    </g>
  </svg>
);

export const MSIBIOSSetup: React.FC<BIOSSetupProps> = ({ onExit, isWindowed = false }) => {
  const { createUniqueFile } = useFS();
  const { allWindows, activeWindowId } = useWindow();
  // The BIOS app is single-instance, so its window is the only one with this id.
  const winId = (isWindowed && allWindows.find((win) => win.appId === "bios")?.id) || "bios-setup";

  const [draft, setDraft] = useState<BiosSettings>(readBiosSettings);
  const [isLocked, setIsLocked] = useState(draft.adminPassword !== "");
  const [now, setNow] = useState(() => new Date());
  const [activeTab, setActiveTab] = useState<Tab>("home");
  const [sideTab, setSideTab] = useState<"help" | "info">("help");
  const [helpText, setHelpText] = useState(
    "Yardım almak istediğiniz seçeneğin üzerine gelin veya sol menüden bir kategori seçin.",
  );
  const [selectedDevice, setSelectedDevice] = useState(draft.bootOrder[0]);
  const [editingPassword, setEditingPassword] = useState<"adminPassword" | "userPassword" | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [query, setQuery] = useState("");
  const [focusRow, setFocusRow] = useState<string | null>(null);
  const [screenshotFlash, setScreenshotFlash] = useState(false);
  const [mflashLoading, setMflashLoading] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const mflashTimerRef = useRef<number | undefined>(undefined);
  const isCapturing = useRef(false);

  const cpuTemp = draft.gameBoost ? 48 : 36;
  const fanSpeed = fanSpeedAt(cpuTemp, draft.fanSpeeds);

  const update = (patch: Partial<BiosSettings>) => setDraft((prev) => ({ ...prev, ...patch }));

  // ── Leaving ─────────────────────────────────────────────────────────────
  const isDirty = () => !sameBiosSettings(draft, readBiosSettings());

  const save = () => {
    if (!isDirty()) return;
    saveBiosSettings(draft);
    if (!isWindowed) return;
    notify({
      appId: "bios",
      appName: APP_NAME,
      title: "BIOS ayarları kaydedildi",
      body: "Değişiklikler, bilgisayar yeniden başlatıldığında uygulanır.",
    });
  };

  const mayLeave = async () => {
    if (!isDirty()) return true;
    const answer = await osAskSave(APP_NAME, "BIOS ayarları");
    if (answer === "save") save();
    return answer !== "cancel";
  };

  useCloseGuard(winId, { isDirty: () => isWindowed && isDirty(), confirmClose: mayLeave });

  const saveAndExit = () => {
    save();
    onExit();
  };

  const requestExit = async () => {
    // Closing the window asks the close guard above.
    if (isWindowed || (await mayLeave())) onExit();
  };

  // ── Actions ─────────────────────────────────────────────────────────────
  const takeScreenshot = async () => {
    if (!rootRef.current || isCapturing.current) return;
    isCapturing.current = true;
    try {
      const picture = await captureElement(rootRef.current);
      const name = createUniqueFile(userPath("Pictures"), "MSI_SnapShot.jpg", picture);
      setScreenshotFlash(true);
      const body = `"${name}" Resimler klasörüne kaydedildi.`;
      if (isWindowed) notify({ appId: "bios", appName: APP_NAME, title: "Ekran görüntüsü alındı", body });
      else await osAlert("Ekran görüntüsü alındı", body);
    } catch (error) {
      console.error("BIOS ekran görüntüsü alınamadı", error);
      await osAlert("Ekran görüntüsü alınamadı", "Tarayıcınız bu ekranın resmini oluşturamadı.");
    } finally {
      isCapturing.current = false;
    }
  };

  const startMflash = () => {
    setMflashLoading(true);
    mflashTimerRef.current = window.setTimeout(() => {
      setMflashLoading(false);
      setActiveTab("home");
      void osAlert(
        "M-FLASH",
        "USB bellekte BIOS dosyası bulunamadı. BIOS sürümünde değişiklik yapılmadı.",
      );
    }, MFLASH_MS);
  };

  useEffect(() => () => window.clearTimeout(mflashTimerRef.current), []);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const moveBootDevice = (step: 1 | -1) => {
    const order = [...draft.bootOrder];
    const from = order.indexOf(selectedDevice);
    const to = from + step;
    if (to < 0 || to >= order.length) return;
    [order[from], order[to]] = [order[to], order[from]];
    update({ bootOrder: order });
  };

  const openPage = (tab: Tab, row: string | null = null) => {
    setActiveTab(tab);
    setEditingPassword(null);
    setFocusRow(row);
  };

  // A search result lands on the control it names.
  useEffect(() => {
    if (focusRow === null) return;
    rootRef.current
      ?.querySelector<HTMLElement>(`[data-row="${focusRow}"] :is(button, input)`)
      ?.focus();
  }, [focusRow]);

  // ── Keyboard ────────────────────────────────────────────────────────────
  const moveFocus = (step: 1 | -1) => {
    const controls = [
      ...(rootRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input") ?? []),
    ].filter((element) => element.offsetParent !== null);
    if (controls.length === 0) return;
    const index = controls.indexOf(document.activeElement as HTMLElement);
    const next = index < 0 ? (step > 0 ? 0 : -1) : (index + step) % controls.length;
    controls.at(next)?.focus();
  };

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (isWindowed) {
      // Shares the desktop: only the active window's keys are for the BIOS.
      const focused = document.activeElement;
      const host = rootRef.current?.closest(".window-container");
      if (activeWindowId !== winId || !(focused === document.body || host?.contains(focused))) return;
    }
    if (event.key === "F12") {
      event.preventDefault();
      if (!event.repeat) void takeScreenshot();
      return;
    }
    if (isLocked) {
      if (event.key === "Escape") onExit();
      return;
    }
    if (mflashLoading) return;
    const target = event.target as HTMLElement;
    const inField = target instanceof HTMLInputElement;
    if (event.key === "F10") {
      event.preventDefault();
      saveAndExit();
    } else if (event.key === "Escape") {
      if (editingPassword) setEditingPassword(null);
      else if (activeTab !== "home") openPage("home");
      else void requestExit();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      moveFocus(event.key === "ArrowDown" ? 1 : -1);
    } else if ((event.key === "ArrowRight" || event.key === "ArrowLeft") && !inField) {
      event.preventDefault();
      moveFocus(event.key === "ArrowRight" ? 1 : -1);
    }
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (!event.ctrlKey && !event.altKey && !event.metaKey) onKeyDown(event);
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  // ── View ────────────────────────────────────────────────────────────────
  const help = (text: string) => ({
    onMouseEnter: () => setHelpText(text),
    onFocus: () => setHelpText(text),
  });

  const row = (
    id: string,
    label: string,
    description: string,
    helpFor: string,
    control: React.ReactNode,
  ) => (
    <div className="bios-settings-row" data-row={id} {...help(helpFor)}>
      <div>
        <div className="bios-settings-label">{label}</div>
        <div className="bios-settings-desc">{description}</div>
      </div>
      {control}
    </div>
  );

  const toggle = (key: "gameBoost" | "axmp" | "fastBoot" | "secureBoot", label: string) => (
    <button
      type="button"
      role="switch"
      aria-checked={draft[key]}
      aria-label={label}
      className={`bios-button bios-toggle${draft[key] ? "" : " secondary"}`}
      onClick={() => update({ [key]: !draft[key] })}
    >
      {draft[key] ? "AÇIK" : "KAPALI"}
    </button>
  );

  const passwordRow = (
    key: "adminPassword" | "userPassword",
    label: string,
    helpFor: string,
  ) =>
    row(
      key,
      label,
      draft[key] ? "Belirlendi" : "Belirlenmedi",
      helpFor,
      editingPassword === key ? (
        <form
          className="bios-password-form"
          onSubmit={(event) => {
            event.preventDefault();
            update({ [key]: newPassword });
            setEditingPassword(null);
          }}
        >
          <input
            type="password"
            className="bios-input"
            autoComplete="new-password"
            autoFocus
            required
            aria-label={`Yeni ${label.toLocaleLowerCase("tr-TR")}`}
            placeholder="Yeni şifre"
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
          />
          <button type="submit" className="bios-button">
            Tamam
          </button>
          <button
            type="button"
            className="bios-button secondary"
            onClick={() => setEditingPassword(null)}
          >
            İptal
          </button>
        </form>
      ) : (
        <div className="bios-row-actions">
          {draft[key] && (
            <button
              type="button"
              className="bios-button secondary"
              aria-label={`${label}: kaldır`}
              onClick={() => update({ [key]: "" })}
            >
              Kaldır
            </button>
          )}
          <button
            type="button"
            className="bios-button"
            aria-label={`${label}: ${draft[key] ? "değiştir" : "belirle"}`}
            onClick={() => {
              setNewPassword("");
              setEditingPassword(key);
            }}
          >
            {draft[key] ? "Değiştir" : "Belirle"}
          </button>
        </div>
      ),
    );

  const results = SEARCH_ITEMS.filter((item) => matchesSearch(query, item.label, item.keywords));

  const systemInfo: [string, string][] = [
    ["Anakart", SYSTEM_INFO.board],
    ["BIOS", SYSTEM_INFO.bios],
    ["İşlemci", SYSTEM_INFO.cpu],
    ["Çekirdek", `${SYSTEM_INFO.cpuCores} çekirdek, ${SYSTEM_INFO.cpuThreads} iş parçacığı`],
    ["Bellek", `${SYSTEM_INFO.ramGB} GB ${SYSTEM_INFO.ramType}`],
    ["Bellek hızı", `${ramSpeedMHz(draft)} MHz`],
    ["Ekran kartı", SYSTEM_INFO.gpu],
    ["Disk", `${SYSTEM_INFO.disk} (${SYSTEM_INFO.diskTotalGB} GB)`],
  ];

  let content: React.ReactNode;
  if (isLocked) {
    content = (
      <BiosPasswordPrompt
        title="Yönetici şifresini girin"
        password={draft.adminPassword}
        onUnlock={() => {
          setDraft(readBiosSettings());
          setIsLocked(false);
        }}
        onCancel={onExit}
      />
    );
  } else if (mflashLoading) {
    content = (
      <div className="bios-mflash-screen" role="status">
        <strong>M-FLASH</strong>
        <span>
          <RefreshCw size={24} className="bios-spinner" />
          Sistem M-FLASH modunda yeniden başlatılıyor. Lütfen bekleyin…
        </span>
      </div>
    );
  } else {
    content = (
      <>
        <div className="bios-header">
          <div className="bios-header-left">
            <span className="bios-msi-text">msi</span>
            <span className="bios-clickbios-text">CLICK BIOS 5</span>
          </div>

          <div className="bios-header-right">
            <button
              type="button"
              className="bios-header-tool-btn"
              onClick={() => void takeScreenshot()}
              aria-label="Ekran görüntüsü al (F12)"
              {...help("BIOS ekranının görüntüsünü Resimler klasörüne kaydeder (F12).")}
            >
              <Camera size={14} style={{ color: "#ff5c5c" }} />
              <span>F12</span>
            </button>
            <button
              type="button"
              className="bios-header-tool-btn"
              onClick={() => openPage("search")}
              aria-label="BIOS ayarlarında ara"
              {...help("BIOS ayarları içinde arama yapar.")}
            >
              <Search size={14} />
            </button>
            <button
              type="button"
              className="bios-header-tool-btn active"
              onClick={() => void requestExit()}
              {...help("BIOS'tan çıkar. Kaydedilmemiş değişiklik varsa önce sorar.")}
            >
              <X size={14} />
              <span>ÇIKIŞ</span>
            </button>
          </div>
        </div>

        <div className="bios-dashboard">
          <div className="bios-dashboard-panel bios-panel-left">
            <div className="bios-digital-clock-container">
              <div className="bios-digital-clock">{now.toLocaleTimeString("tr-TR")}</div>
              <div className="bios-digital-date">
                {now.toLocaleDateString("tr-TR", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                  weekday: "short",
                })}
              </div>
            </div>
            <div className="bios-digital-temps">
              <div className="bios-temp-row" {...help("İşlemcinin şu anki sıcaklığı.")}>
                <span className="bios-temp-label">CPU</span>
                <span className="bios-temp-value">{cpuTemp} °C</span>
              </div>
              <div className="bios-temp-row" {...help("Anakartın şu anki sıcaklığı.")}>
                <span className="bios-temp-label">SİSTEM</span>
                <span className="bios-temp-value">{draft.gameBoost ? 31 : 29} °C</span>
              </div>
            </div>
          </div>

          <div className="bios-dashboard-panel bios-panel-middle">
            <div className="bios-speed-info">
              <div className="bios-speed-item" {...help("İşlemcinin saat hızı.")}>
                <span className="bios-speed-label">CPU Hızı</span>
                <span className="bios-speed-value">
                  {formatGHz(draft.gameBoost ? CPU_BOOST_GHZ : SYSTEM_INFO.cpuBaseGHz)}
                </span>
              </div>
              <div className="bios-speed-item" {...help("Belleğin çalışma hızı.")}>
                <span className="bios-speed-label">DDR Hızı</span>
                <span className="bios-speed-value">{ramSpeedMHz(draft)} MHz</span>
              </div>
            </div>

            <div className="bios-boot-priority-container">
              <span className="bios-boot-label">Önyükleme Sırası</span>
              <div className="bios-boot-icons">
                {draft.bootOrder.map((id, index) => {
                  const DeviceIcon = DEVICE_ICONS[id];
                  return (
                    <button
                      type="button"
                      key={id}
                      className={`bios-boot-icon-wrapper ${selectedDevice === id ? "active" : ""}`}
                      aria-pressed={selectedDevice === id}
                      aria-label={`${index + 1}. ${BOOT_DEVICES[id]}`}
                      onClick={() => setSelectedDevice(id)}
                      {...help(
                        `${index + 1}. aygıt: ${BOOT_DEVICES[id]}. Sırasını değiştirmek için aygıtı seçip sağdaki okları kullanın.`,
                      )}
                    >
                      <DeviceIcon size={18} />
                      <span className="bios-boot-badge">{index + 1}</span>
                    </button>
                  );
                })}
              </div>
              <div className="bios-boot-arrows">
                <button
                  type="button"
                  onClick={() => moveBootDevice(-1)}
                  disabled={draft.bootOrder[0] === selectedDevice}
                  aria-label="Seçili aygıtı öne al"
                  title="Öne al"
                >
                  <ArrowUp size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => moveBootDevice(1)}
                  disabled={draft.bootOrder.at(-1) === selectedDevice}
                  aria-label="Seçili aygıtı geriye al"
                  title="Geriye al"
                >
                  <ArrowDown size={12} />
                </button>
              </div>
            </div>
          </div>

          <div className="bios-dashboard-panel bios-panel-right">
            <strong>Sistem Bilgileri</strong>
            <dl className="bios-specs">
              <dt>Anakart:</dt>
              <dd>{SYSTEM_INFO.board}</dd>
              <dt>İşlemci:</dt>
              <dd>{SYSTEM_INFO.cpu}</dd>
              <dt>Bellek:</dt>
              <dd>
                {SYSTEM_INFO.ramGB * 1024} MB ({SYSTEM_INFO.ramType})
              </dd>
              <dt>BIOS:</dt>
              <dd>{SYSTEM_INFO.bios}</dd>
            </dl>
          </div>
        </div>

        <div className="bios-workspace">
          <div className="bios-sidebar-left">
            {MENU.map((item) => (
              <button
                type="button"
                key={item.tab}
                className={`bios-menu-btn ${activeTab === item.tab ? "active" : ""}`}
                aria-current={activeTab === item.tab ? "page" : undefined}
                onClick={() => openPage(item.tab)}
                {...help(item.help)}
              >
                <span className="bios-menu-btn-subtitle">{item.subtitle}</span>
                <span className="bios-menu-btn-title">{item.title}</span>
              </button>
            ))}
          </div>

          <div className="bios-center-panel">
            {activeTab === "home" && (
              <div className="bios-neon-logo-container">
                <MsiDragonLogo />
              </div>
            )}

            {activeTab === "search" && (
              <>
                <div className="bios-page-title">Ayarlarda Ara</div>
                <input
                  type="search"
                  className="bios-input"
                  autoFocus
                  aria-label="BIOS ayarlarında ara"
                  placeholder="Ayar adı yazın, örneğin: fan"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                <div className="bios-search-results">
                  {results.map((item) => (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => openPage(item.tab, item.id)}
                    >
                      <span>{item.label}</span>
                      <span>{MENU.find((entry) => entry.tab === item.tab)?.title}</span>
                    </button>
                  ))}
                  {results.length === 0 && <p role="status">"{query}" için sonuç bulunamadı.</p>}
                </div>
              </>
            )}

            {activeTab === "settings" && (
              <>
                <div className="bios-page-title">Anakart Ayarları</div>
                <div className="bios-settings-grid">
                  {row(
                    "bootMode",
                    "Önyükleme Modu",
                    "İşletim sisteminin yüklenme biçimi",
                    "Önyükleme modunu değiştirir. Windows 11 için UEFI gerekir; CSM, eski işletim sistemleri içindir.",
                    <button
                      type="button"
                      className="bios-button bios-toggle secondary"
                      aria-label={`Önyükleme Modu: ${draft.bootMode === "UEFI" ? "UEFI" : "Legacy (CSM)"}`}
                      onClick={() => update({ bootMode: draft.bootMode === "UEFI" ? "CSM" : "UEFI" })}
                    >
                      {draft.bootMode === "UEFI" ? "UEFI" : "Legacy (CSM)"}
                    </button>,
                  )}
                  {row(
                    "fastBoot",
                    "Hızlı Önyükleme (Fast Boot)",
                    "Açılıştaki donanım denetimini kısaltır",
                    "Açık olduğunda POST ekranı çok kısa gösterilir. BIOS'a girmek için DEL tuşuna hemen basmanız gerekir.",
                    toggle("fastBoot", "Hızlı Önyükleme"),
                  )}
                  {row(
                    "gameBoost",
                    "MSI Game Boost",
                    "Otomatik işlemci hız aşırtma",
                    `İşlemciyi ${formatGHz(SYSTEM_INFO.cpuBaseGHz)} yerine ${formatGHz(CPU_BOOST_GHZ)} hızında çalıştırır. Sıcaklık ve fan hızı artar.`,
                    toggle("gameBoost", "MSI Game Boost"),
                  )}
                  {row(
                    "axmp",
                    "A-XMP Profil 1",
                    `Belleği ${SYSTEM_INFO.ramSpeed} MHz hızında çalıştırır`,
                    `Açıkken bellek ${SYSTEM_INFO.ramSpeed} MHz, kapalıyken standart JEDEC hızı olan ${SYSTEM_INFO.ramJedecSpeed} MHz ile çalışır.`,
                    toggle("axmp", "A-XMP Profil 1"),
                  )}
                  {row(
                    "saveExit",
                    "Kaydet ve Çık",
                    "F10 tuşu da aynı işi yapar",
                    "Değişiklikleri kaydeder ve BIOS'tan çıkar.",
                    <button type="button" className="bios-button" onClick={saveAndExit}>
                      Kaydet ve Çık
                    </button>,
                  )}
                </div>
              </>
            )}

            {activeTab === "mflash" && (
              <>
                <div className="bios-page-title">M-FLASH ile BIOS Güncelleme</div>
                <div className="bios-mflash-warning" data-row="mflash">
                  <strong>DİKKAT</strong>
                  <p>
                    BIOS güncelleme aracı için sistem M-FLASH modunda yeniden başlatılır. Bu sırada
                    gücü kesmeyin. Devam etmek istiyor musunuz?
                  </p>
                  <div className="bios-row-actions">
                    <button type="button" className="bios-button" onClick={startMflash}>
                      EVET
                    </button>
                    <button
                      type="button"
                      className="bios-button secondary"
                      onClick={() => openPage("home")}
                    >
                      HAYIR
                    </button>
                  </div>
                </div>
              </>
            )}

            {activeTab === "monitor" && (
              <>
                <div className="bios-page-title">Donanım İzleme ve Fan Hızı</div>
                <div className="bios-fan-layout">
                  <div
                    className="bios-fan-graph-container"
                    role="img"
                    aria-label="Sıcaklığa göre fan hızı eğrisi"
                  >
                    <svg
                      className="bios-fan-curve-svg"
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                    >
                      <path
                        className="bios-fan-grid"
                        d="M25 0V100M50 0V100M75 0V100M0 25H100M0 50H100M0 75H100"
                      />
                      <polyline
                        className="bios-fan-curve"
                        points={FAN_TEMPS.map(
                          (temp, index) => `${temp},${100 - draft.fanSpeeds[index]}`,
                        ).join(" ")}
                      />
                    </svg>
                    {FAN_TEMPS.map((temp, index) => (
                      <div
                        key={temp}
                        className="bios-fan-node"
                        style={{ left: `${temp}%`, top: `${100 - draft.fanSpeeds[index]}%` }}
                        title={`${temp} °C: %${draft.fanSpeeds[index]}`}
                      />
                    ))}
                  </div>
                  <div className="bios-fan-stats">
                    <span>CPU Fanı</span>
                    <strong>{Math.round((fanSpeed / 100) * FAN_MAX_RPM)} RPM</strong>
                    <span>%{fanSpeed} hız</span>
                    <span>CPU Sıcaklığı</span>
                    <strong>{cpuTemp} °C</strong>
                  </div>
                </div>
                <div className="bios-fan-sliders" data-row="fan">
                  {FAN_TEMPS.map((temp, index) => (
                    <label key={temp} {...help(`İşlemci ${temp} °C olduğunda fanın döneceği hız.`)}>
                      <span>{temp} °C</span>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        aria-label={`${temp} °C için fan hızı`}
                        aria-valuetext={`%${draft.fanSpeeds[index]}`}
                        value={draft.fanSpeeds[index]}
                        onChange={(event) =>
                          update({ fanSpeeds: draft.fanSpeeds.with(index, Number(event.target.value)) })
                        }
                      />
                      <span className="bios-fan-value">%{draft.fanSpeeds[index]}</span>
                    </label>
                  ))}
                </div>
              </>
            )}

            {activeTab === "security" && (
              <>
                <div className="bios-page-title">Güvenlik Ayarları</div>
                <div className="bios-settings-grid">
                  {passwordRow(
                    "adminPassword",
                    "Yönetici Şifresi",
                    "BIOS kurulumuna girerken sorulur. Şifre bu tarayıcıda düz metin olarak saklanır; gerçek bir şifrenizi kullanmayın.",
                  )}
                  {passwordRow(
                    "userPassword",
                    "Kullanıcı Şifresi",
                    "Bilgisayar her açıldığında sorulur. Şifre bu tarayıcıda düz metin olarak saklanır; gerçek bir şifrenizi kullanmayın.",
                  )}
                  {row(
                    "secureBoot",
                    "Güvenli Önyükleme (Secure Boot)",
                    "Yalnızca imzalı önyükleme yazılımına izin verir",
                    "Açılışta yalnızca güvenilir imzalı yazılımın yüklenmesine izin vererek sistemi kötü amaçlı yazılımlardan korur.",
                    toggle("secureBoot", "Güvenli Önyükleme"),
                  )}
                </div>
              </>
            )}
          </div>

          <div className="bios-sidebar-right">
            <div className="bios-right-tabs" role="tablist" aria-label="Yan panel">
              {(["help", "info"] as const).map((tab) => (
                <button
                  type="button"
                  key={tab}
                  role="tab"
                  id={`bios-side-${tab}`}
                  aria-selected={sideTab === tab}
                  aria-controls="bios-side-panel"
                  className={`bios-right-tab ${sideTab === tab ? "active" : ""}`}
                  onClick={() => setSideTab(tab)}
                >
                  {tab === "help" ? "YARDIM" : "BİLGİ"}
                </button>
              ))}
            </div>
            <div
              className="bios-right-content"
              id="bios-side-panel"
              role="tabpanel"
              aria-labelledby={`bios-side-${sideTab}`}
            >
              {sideTab === "help" ? (
                helpText
              ) : (
                <dl className="bios-info">
                  {systemInfo.map(([name, value]) => (
                    <React.Fragment key={name}>
                      <dt>{name}</dt>
                      <dd>{value}</dd>
                    </React.Fragment>
                  ))}
                </dl>
              )}
            </div>
            <div className="bios-right-keys">
              {[
                ["Gezin", "↑ ↓ ← →"],
                ["Seç", "ENTER"],
                ["Görüntü al", "F12"],
                ["Kaydet ve çık", "F10"],
                ["Geri dön", "ESC"],
              ].map(([action, key]) => (
                <div key={key} className="bios-key-row">
                  <span>{action}</span>
                  <span className="bios-key-name">{key}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </>
    );
  }

  return (
    <div
      ref={rootRef}
      className="bios-setup-container"
      style={{ width: "100%", height: isWindowed ? "100%" : "100dvh", position: "relative" }}
    >
      {screenshotFlash && (
        <div className="bios-flash" onAnimationEnd={() => setScreenshotFlash(false)} />
      )}
      {content}
    </div>
  );
};
