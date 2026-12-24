/**
 * Shell icons: Fluent UI System Icons (MIT, the set Windows 11 uses for
 * Segoe Fluent Icons), exposed with lucide-react-compatible names and props
 * (`size`, `className`, `style`, `strokeWidth` ignored) so shell components
 * can switch with an import-path change only.
 * Every app now imports from here; lucide-react is no longer used.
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
  ArrowDownloadRegular,
  ArrowRedoRegular,
  BranchRegular,
  BugRegular,
  CameraRegular,
  CircleRegular,
  DatabaseRegular,
  DeveloperBoardRegular,
  DocumentJavascriptRegular,
  DocumentMultipleRegular,
  DocumentTextRegular,
  DropRegular,
  EraserRegular,
  ErrorCircleRegular,
  EyeRegular,
  FolderOpenRegular,
  GlobeRegular,
  HardDriveRegular,
  HistoryRegular,
  ImageMultipleRegular,
  ImageRegular,
  MoreVerticalRegular,
  LocationRegular,
  LaptopRegular,
  BriefcaseRegular,
  WrenchRegular,
  BackspaceRegular,
  DesktopTowerRegular,
  PlugConnectedRegular,
  RamRegular,
  OptionsRegular,
  PaintBrushRegular,
  PaintBucketRegular,
  PauseRegular,
  PeopleRegular,
  PersonRegular,
  PhoneLaptopRegular,
  PuzzlePieceRegular,
  RecordRegular,
  SendRegular,
  ServerRegular,
  SparkleRegular,
  SquareRegular,
  StarRegular,
  SubtractRegular,
  TextCollapseRegular,
  UsbStickRegular,
  WeatherPartlyCloudyDayRegular,
  WeatherSquallsRegular,
  XboxControllerRegular,
  PlayFilled,
  StarFilled,
  type FluentIcon,
} from "@fluentui/react-icons";

export interface ShellIconProps {
  size?: number;
  className?: string;
  style?: React.CSSProperties;
  color?: string;
  /** Accepted for lucide compatibility; Fluent glyphs have fixed weight. */
  strokeWidth?: number;
  /** lucide-style fill: any value but "none" switches to the Filled glyph. */
  fill?: string;
  "aria-hidden"?: boolean | "true" | "false";
}

const wrap = (Icon: FluentIcon, FilledIcon?: FluentIcon) => {
  const ShellIcon = ({ size = 16, className, style, color, fill, ...rest }: ShellIconProps) => {
    delete (rest as { strokeWidth?: number }).strokeWidth;
    const Glyph = FilledIcon && fill && fill !== "none" ? FilledIcon : Icon;
    return (
      <Glyph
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
export const Play = wrap(PlayRegular, PlayFilled);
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

// lucide-compatible names for in-app icons.
export const AlertCircle = wrap(ErrorCircleRegular);
export const Bug = wrap(BugRegular);
export const Camera = wrap(CameraRegular);
export const Circle = wrap(CircleRegular);
export const CloudSun = wrap(WeatherPartlyCloudyDayRegular);
export const Cpu = wrap(DeveloperBoardRegular);
export const Database = wrap(DatabaseRegular);
export const Disc = wrap(RecordRegular);
export const Download = wrap(ArrowDownloadRegular);
export const Droplets = wrap(DropRegular);
export const Eraser = wrap(EraserRegular);
export const ExternalLink = wrap(OpenRegular);
export const Eye = wrap(EyeRegular);
export const FileCode = wrap(DocumentJavascriptRegular);
export const FileText = wrap(DocumentTextRegular);
export const Files = wrap(DocumentMultipleRegular);
export const Folder = wrap(FolderRegular);
export const FolderOpen = wrap(FolderOpenRegular);
export const Gamepad2 = wrap(XboxControllerRegular);
export const GitBranch = wrap(BranchRegular);
export const Globe = wrap(GlobeRegular);
export const Grid = wrap(GridRegular);
export const HardDrive = wrap(HardDriveRegular);
export const History = wrap(HistoryRegular);
export const Image = wrap(ImageRegular);
export const List = wrap(ListRegular);
export const ListCollapse = wrap(TextCollapseRegular);
export const Lock = wrap(LockClosedRegular);
export const Minus = wrap(SubtractRegular);
export const MoreVertical = wrap(MoreVerticalRegular);
export const Location = wrap(LocationRegular);
export const Laptop = wrap(LaptopRegular);
export const Briefcase = wrap(BriefcaseRegular);
export const Wrench = wrap(WrenchRegular);
export const Backspace = wrap(BackspaceRegular);
export const DesktopTower = wrap(DesktopTowerRegular);
export const Ethernet = wrap(PlugConnectedRegular);
export const Memory = wrap(RamRegular);
export const PaintBucket = wrap(PaintBucketRegular);
export const Paintbrush = wrap(PaintBrushRegular);
export const Pause = wrap(PauseRegular);
export const Plus = wrap(AddRegular);
export const Puzzle = wrap(PuzzlePieceRegular);
export const Redo2 = wrap(ArrowRedoRegular);
export const Send = wrap(SendRegular);
export const Server = wrap(ServerRegular);
export const Settings2 = wrap(OptionsRegular);
export const Smartphone = wrap(PhoneLaptopRegular);
export const Sparkles = wrap(SparkleRegular);
export const Square = wrap(SquareRegular);
export const Star = wrap(StarRegular, StarFilled);
export const Undo2 = wrap(ArrowUndoRegular);
export const Usb = wrap(UsbStickRegular);
export const User = wrap(PersonRegular);
export const Users = wrap(PeopleRegular);
export const Wallpaper = wrap(ImageMultipleRegular);
export const Wind = wrap(WeatherSquallsRegular);
