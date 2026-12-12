import {
  Add01Icon, ArrowUpRight01Icon, ArrowDown01Icon, ArrowLeft01Icon, ArrowRight01Icon, ArrowTurnBackwardIcon, ArrowTurnForwardIcon, ArrowUp02Icon, Attachment01Icon, Cancel01Icon, Copy01Icon, DashboardSquare01Icon, Delete02Icon, Download01Icon, Home01Icon, Image01Icon, Layers01Icon, Maximize01Icon, MoreHorizontalIcon, MusicNote01Icon, PauseIcon, PlayIcon, PreviousIcon, RepeatIcon, Route01Icon, SlidersHorizontalIcon, SquareIcon, TextIcon, Tick02Icon, ViewIcon, ViewOffIcon,
  File01Icon, Video01Icon,
  Settings01Icon, Mic01Icon, AudioWave01Icon, SpellCheckIcon, ClosedCaptionIcon, Scissor01Icon, HardDriveIcon, FolderOpenIcon, InformationCircleIcon, UserCircleIcon, PaintBoardIcon, BookOpen01Icon,
  TextAlignLeftIcon, TextAlignCenterIcon, TextAlignRightIcon, SwatchBookIcon,
  Coffee02Icon, Camera01Icon, SparklesIcon, NextIcon, MinusSignIcon, Clock01Icon, MagicWand01Icon, FullScreenIcon, MinimizeScreenIcon,
  Globe02Icon, CpuIcon, Link01Icon, UserGroupIcon, Alert02Icon,
  PanelRightOpenIcon, PanelLeftCloseIcon, Sun03Icon, Moon02Icon, ComputerIcon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';

/** Hugeicons (free set, MIT), named for what they do here. */
const ICONS = {
  system: ComputerIcon,
  sun: Sun03Icon,
  moon: Moon02Icon,
  panelOpen: PanelRightOpenIcon,
  panelClose: PanelLeftCloseIcon,
  globe: Globe02Icon,
  chip: CpuIcon,
  link: Link01Icon,
  people: UserGroupIcon,
  warn: Alert02Icon,
  undo: ArrowTurnBackwardIcon,
  redo: ArrowTurnForwardIcon,
  text: TextIcon,
  shape: SquareIcon,
  image: Image01Icon,
  motion: Route01Icon,
  layer: Layers01Icon,
  eye: ViewIcon,
  eyeOff: ViewOffIcon,
  focus: Maximize01Icon,
  send: ArrowUp02Icon,
  start: PreviousIcon,
  prev: ArrowLeft01Icon,
  next: ArrowRight01Icon,
  loop: RepeatIcon,
  down: ArrowDown01Icon,
  copy: Copy01Icon,
  check: Tick02Icon,
  music: MusicNote01Icon,
  view: SlidersHorizontalIcon,
  close: Cancel01Icon,
  attach: Attachment01Icon,
  trash: Delete02Icon,
  home: Home01Icon,
  grid: DashboardSquare01Icon,
  plus: Add01Icon,
  more: MoreHorizontalIcon,
  save: Download01Icon,
  play: PlayIcon,
  pause: PauseIcon,
  open: ArrowUpRight01Icon,
  file: File01Icon,
  video: Video01Icon,
  settings: Settings01Icon,
  mic: Mic01Icon,
  wave: AudioWave01Icon,
  spell: SpellCheckIcon,
  captions: ClosedCaptionIcon,
  cut: Scissor01Icon,
  drive: HardDriveIcon,
  folder: FolderOpenIcon,
  info: InformationCircleIcon,
  person: UserCircleIcon,
  brand: PaintBoardIcon,
  knowledge: BookOpen01Icon,
  alignLeft: TextAlignLeftIcon,
  alignCenter: TextAlignCenterIcon,
  alignRight: TextAlignRightIcon,
  styles: SwatchBookIcon,
  camera: Camera01Icon,
  sparkles: SparklesIcon,
  coffee: Coffee02Icon,
  end: NextIcon,
  minus: MinusSignIcon,
  full: FullScreenIcon,
  unfull: MinimizeScreenIcon,
  history: Clock01Icon,
  wand: MagicWand01Icon,
} as const;
export type IconName = keyof typeof ICONS;

export function Icon({ name }: { name: IconName }) {
  const solid = name === 'play' || name === 'pause';
  return <HugeiconsIcon className="icon" icon={ICONS[name]} strokeWidth={1.7} fill={solid ? 'currentColor' : 'none'} aria-hidden="true" />;
}

/** Product mark: a play button with a cut through it. */
export function Mark() {
  return <svg className="mark" viewBox="0 0 600 600" aria-hidden="true"><rect width="600" height="600" rx="150" fill="#d97757" /><path fill="#fff" d="M147 172Q147 132 188 132Q200 132 211 139L394 253Q405 260 405 270Q405 277 398 283L192 450Q184 458 173 458Q147 458 147 428Z" /><path fill="#fff" d="M268 431Q268 425 275 420L424 302Q430 297 439 297Q467 297 467 328L467 413Q467 443 436 443L281 443Q268 443 268 431Z" /></svg>;
}
