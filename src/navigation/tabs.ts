import { CalendarDays, FileText, House, Menu, Search } from '@/ui/icons';

/**
 * Die fünf Bereiche der App; Reihenfolge = Reihenfolge in der Leiste. `drawable` = Tab-Symbol unter Android, erzeugt
 * aus demselben Lucide-Icon von app.config.ts (TAB_SYMBOLE).
 */
export const TABS = [
  { name: '(start)', href: '/(tabs)/(start)', titel: 'Start', sf: 'house', drawable: 'tab_start', icon: House },
  { name: '(sitzungen)', href: '/(tabs)/(sitzungen)/sitzungen', titel: 'Sitzungen', sf: 'calendar', drawable: 'tab_sitzungen', icon: CalendarDays },
  { name: '(vorgaenge)', href: '/(tabs)/(vorgaenge)/vorgaenge', titel: 'Vorgänge', sf: 'doc.text', drawable: 'tab_vorgaenge', icon: FileText },
  { name: '(suche)', href: '/(tabs)/(suche)/suche', titel: 'Suche', sf: 'magnifyingglass', drawable: 'tab_suche', icon: Search },
  { name: '(mehr)', href: '/(tabs)/(mehr)/mehr', titel: 'Mehr', sf: 'ellipsis.circle', drawable: 'tab_mehr', icon: Menu },
] as const;
