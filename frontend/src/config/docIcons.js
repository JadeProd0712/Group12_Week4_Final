import {
  Award,
  BadgeCheck,
  BarChart3,
  BookOpen,
  CalendarDays,
  ClipboardList,
  DoorOpen,
  FileBadge,
  FileCheck,
  FilePlus2,
  FileText,
  GraduationCap,
  IdCard,
  Languages,
  ListChecks,
  ScrollText,
  Stamp,
} from 'lucide-react'

/**
 * Icons a registrar can pick for a document type. The database stores the NAME
 * (e.g. "ScrollText"); this map turns it into the icon component.
 */
export const DOC_ICONS = {
  FileText, ScrollText, GraduationCap, Award, BadgeCheck, BookOpen, ClipboardList, ListChecks,
  BarChart3, Languages, DoorOpen, Stamp, CalendarDays, FilePlus2, FileBadge, FileCheck, IdCard,
}

export const docIcon = (name) => DOC_ICONS[name] ?? FileText
