"use client";

import type { IconType } from "react-icons";
import {
  LuActivity as Activity,
  LuArrowDown as ArrowDown,
  LuArrowLeft as ArrowLeft,
  LuArrowRight as ArrowRight,
  LuBell as Bell,
  LuBookOpen as BookOpen,
  LuCalendar as Calendar,
  LuCheck as Check,
  LuChevronDown as ChevronDown,
  LuChevronLeft as ChevronLeft,
  LuChevronRight as ChevronRight,
  LuCircleAlert as CircleAlert,
  LuCircleCheck as CircleCheck,
  LuCircleHelp as CircleHelp,
  LuClipboard as Clipboard,
  LuClock as Clock,
  LuCopy as Copy,
  LuExternalLink as ExternalLink,
  LuEye as Eye,
  LuEyeOff as EyeOff,
  LuInfo as Info,
  LuLayers as Layers,
  LuLayoutGrid as LayoutGrid,
  LuLoaderCircle as LoaderCircle,
  LuLock as Lock,
  LuMapPin as MapPin,
  LuMenu as Menu,
  LuMic as Mic,
  LuMoon as Moon,
  LuPhone as Phone,
  LuPlus as Plus,
  LuRefreshCw as RefreshCw,
  LuSearch as Search,
  LuPause as Pause,
  LuPlay as Play,
  LuShield as Shield,
  LuSlash as Slash,
  LuSun as Sun,
  LuUsers as Users,
  LuX as X,
  LuZap as Zap,
} from "react-icons/lu";

function line(Icon: IconType): IconType {
  return (props) => <Icon {...props} strokeWidth={1.5} />;
}

export const LuActivity = line(Activity);
export const LuArrowDown = line(ArrowDown);
export const LuArrowLeft = line(ArrowLeft);
export const LuArrowRight = line(ArrowRight);
export const LuBell = line(Bell);
export const LuBookOpen = line(BookOpen);
export const LuCalendar = line(Calendar);
export const LuCheck = line(Check);
export const LuChevronDown = line(ChevronDown);
export const LuChevronLeft = line(ChevronLeft);
export const LuChevronRight = line(ChevronRight);
export const LuCircleAlert = line(CircleAlert);
export const LuCircleCheck = line(CircleCheck);
export const LuCircleHelp = line(CircleHelp);
export const LuClipboard = line(Clipboard);
export const LuClock = line(Clock);
export const LuCopy = line(Copy);
export const LuExternalLink = line(ExternalLink);
export const LuEye = line(Eye);
export const LuEyeOff = line(EyeOff);
export const LuInfo = line(Info);
export const LuLayers = line(Layers);
export const LuLayoutGrid = line(LayoutGrid);
export const LuLoaderCircle = line(LoaderCircle);
export const LuLock = line(Lock);
export const LuMapPin = line(MapPin);
export const LuMenu = line(Menu);
export const LuMic = line(Mic);
export const LuMoon = line(Moon);
export const LuPhone = line(Phone);
export const LuPlus = line(Plus);
export const LuRefreshCw = line(RefreshCw);
export const LuSearch = line(Search);
export const LuShield = line(Shield);
export const LuSlash = line(Slash);
export const LuSun = line(Sun);
export const LuUsers = line(Users);
export const LuX = line(X);
export const LuZap = line(Zap);

export const LuPause = line(Pause);
export const LuPlay = line(Play);
