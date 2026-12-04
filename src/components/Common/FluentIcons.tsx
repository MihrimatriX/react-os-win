/**
 * Shell icons: Fluent UI System Icons (MIT, the set Windows 11 uses for
 * Segoe Fluent Icons), exposed with lucide-react-compatible names and props
 * (`size`, `className`, `style`, `strokeWidth` ignored) so shell components
 * can switch with an import-path change only.
 */
import type React from "react";
import {
  AccessibilityRegular,
  AddRegular,
  CopyRegular,
  OpenRegular,
  WindowConsoleRegular,
  AirplaneRegular,
  AlertRegular,
  ArrowClockwiseRegular,
  ArrowMinimizeRegular,
  ArrowSyncRegular,
  ArrowTrendingDownRegular,
  ArrowTrendingRegular,
  Battery10Regular,
  BluetoothRegular,
  BrightnessHighRegular,
  CalendarRegular,
  CheckmarkRegular,
  ChevronDownRegular,
  ChevronLeftRegular,
  ChevronRightRegular,
  ChevronUpRegular,
  ClockRegular,
  DeleteRegular,
  DesktopRegular,
  DismissRegular,
  DocumentAddRegular,
  EditRegular,
  EyeOffRegular,
  FolderAddRegular,
  GridRegular,
  LeafOneRegular,
  LockClosedRegular,
  PinRegular,
  PlayRegular,
  PowerRegular,
  PulseRegular,
  RenameRegular,
  SearchRegular,
  SettingsRegular,
  ShieldCheckmarkRegular,
  ShieldRegular,
  SignOutRegular,
  Speaker2Regular,
  SpeakerMuteRegular,
  TaskListLtrRegular,
  WarningRegular,
  WeatherMoonRegular,
  WeatherRainRegular,
  WeatherSunnyRegular,
  Wifi1Regular,
  WifiOffRegular,
  ArrowLeftRegular,
  ArrowRightRegular,
  ArrowUpRegular,
  CutRegular,
  ClipboardPasteRegular,
  ShareRegular,
  ArrowSortRegular,
  MoreHorizontalRegular,
  InfoRegular,
  HomeRegular,
  ListRegular,
  AppsListDetailRegular,
  SaveRegular,
  ArrowUndoRegular,
  TextWrapRegular,
  ZoomInRegular,
  DocumentRegular,
  ArrowDownRegular,
  PanelRightRegular,
  FolderRegular,
  CalendarClockRegular,
  SelectAllOnRegular,
  ArrowSwapRegular,
  type FluentIcon,
} from "@fluentui/react-icons";

export interface ShellIconProps {
  size?: number;
  className?: string;
  style?: React.CSSProperties;
  color?: string;
  /** Accepted for lucide compatibility; Fluent glyphs have fixed weight. */
  strokeWidth?: number;
  "aria-hidden"?: boolean | "true" | "false";
}

const wrap = (Icon: FluentIcon) => {
  const ShellIcon = ({ size = 16, className, style, color, ...rest }: ShellIconProps) => {
    delete (rest as { strokeWidth?: number }).strokeWidth;
    return (
      <Icon
        fontSize={size}
        className={className}
        style={{ flexShrink: 0, ...(color ? { color } : null), ...style }}
        aria-hidden={rest["aria-hidden"] ?? true}
      />
    );
  };
  ShellIcon.displayName = Icon.displayName ?? "ShellIcon";
  return ShellIcon;
};

// Names mirror lucide-react so callers only change the import path.
export const Add = wrap(AddRegular);
export const Copy = wrap(CopyRegular);
export const Open = wrap(OpenRegular);
export const Terminal = wrap(WindowConsoleRegular);
export const Accessibility = wrap(AccessibilityRegular);
export const Activity = wrap(PulseRegular);
export const AlertTriangle = wrap(WarningRegular);
export const Battery = wrap(Battery10Regular);
export const Bell = wrap(AlertRegular);
export const Bluetooth = wrap(BluetoothRegular);
export const Calendar = wrap(CalendarRegular);
export const Check = wrap(CheckmarkRegular);
export const ChevronDown = wrap(ChevronDownRegular);
export const ChevronLeft = wrap(ChevronLeftRegular);
export const ChevronRight = wrap(ChevronRightRegular);
export const ChevronUp = wrap(ChevronUpRegular);
export const Clock = wrap(ClockRegular);
export const CloudRain = wrap(WeatherRainRegular);
export const Edit3 = wrap(RenameRegular);
export const EyeOff = wrap(EyeOffRegular);
export const FilePlus = wrap(DocumentAddRegular);
export const FolderPlus = wrap(FolderAddRegular);
export const LayoutDashboard = wrap(GridRegular);
export const Leaf = wrap(LeafOneRegular);
export const LockKeyhole = wrap(LockClosedRegular);
export const LogOut = wrap(SignOutRegular);
export const Minimize2 = wrap(ArrowMinimizeRegular);
export const Monitor = wrap(DesktopRegular);
export const Moon = wrap(WeatherMoonRegular);
export const PanelsTopLeft = wrap(TaskListLtrRegular);
export const Pencil = wrap(EditRegular);
export const Pin = wrap(PinRegular);
export const Plane = wrap(AirplaneRegular);
export const Play = wrap(PlayRegular);
export const Power = wrap(PowerRegular);
export const RefreshCw = wrap(ArrowSyncRegular);
export const RotateCw = wrap(ArrowClockwiseRegular);
export const Search = wrap(SearchRegular);
export const Settings = wrap(SettingsRegular);
export const Shield = wrap(ShieldRegular);
export const ShieldCheck = wrap(ShieldCheckmarkRegular);
export const Sun = wrap(WeatherSunnyRegular);
export const SunDim = wrap(BrightnessHighRegular);
export const Trash2 = wrap(DeleteRegular);
export const TrendingDown = wrap(ArrowTrendingDownRegular);
export const TrendingUp = wrap(ArrowTrendingRegular);
export const Volume2 = wrap(Speaker2Regular);
export const VolumeX = wrap(SpeakerMuteRegular);
export const Wifi = wrap(Wifi1Regular);
export const WifiOff = wrap(WifiOffRegular);
export const X = wrap(DismissRegular);

// Fluent-named glyphs for app command bars (Explorer, Notepad).
export const ArrowLeft = wrap(ArrowLeftRegular);
export const ArrowRight = wrap(ArrowRightRegular);
export const ArrowUp = wrap(ArrowUpRegular);
export const ArrowDown = wrap(ArrowDownRegular);
export const Cut = wrap(CutRegular);
export const ClipboardPaste = wrap(ClipboardPasteRegular);
export const Share = wrap(ShareRegular);
export const Rename = wrap(RenameRegular);
export const Delete = wrap(DeleteRegular);
export const ArrowSort = wrap(ArrowSortRegular);
export const ViewGrid = wrap(GridRegular);
export const MoreHorizontal = wrap(MoreHorizontalRegular);
export const Info = wrap(InfoRegular);
export const Home = wrap(HomeRegular);
export const ViewList = wrap(ListRegular);
export const ViewDetails = wrap(AppsListDetailRegular);
export const Save = wrap(SaveRegular);
export const Undo = wrap(ArrowUndoRegular);
export const TextWrap = wrap(TextWrapRegular);
export const ZoomIn = wrap(ZoomInRegular);
export const DocumentGlyph = wrap(DocumentRegular);
export const PanelRight = wrap(PanelRightRegular);
export const FolderGlyph = wrap(FolderRegular);
export const CalendarClock = wrap(CalendarClockRegular);
export const SelectAll = wrap(SelectAllOnRegular);
export const Replace = wrap(ArrowSwapRegular);
export const Refresh = wrap(ArrowClockwiseRegular);
export const Dismiss = wrap(DismissRegular);
export const Checkmark = wrap(CheckmarkRegular);
