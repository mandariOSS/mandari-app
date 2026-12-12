import { CalendarDays, FileText, House, Menu, Search } from 'lucide-react-native';

/** Die fünf Bereiche der App; Reihenfolge = Reihenfolge in der Leiste. */
export const TABS = [
  { name: '(start)', href: '/(tabs)/(start)', titel: 'Start', sf: 'house', md: 'home', icon: House },
  { name: '(sitzungen)', href: '/(tabs)/(sitzungen)/sitzungen', titel: 'Sitzungen', sf: 'calendar', md: 'calendar_month', icon: CalendarDays },
  { name: '(vorgaenge)', href: '/(tabs)/(vorgaenge)/vorgaenge', titel: 'Vorgänge', sf: 'doc.text', md: 'description', icon: FileText },
  { name: '(suche)', href: '/(tabs)/(suche)/suche', titel: 'Suche', sf: 'magnifyingglass', md: 'search', icon: Search },
  { name: '(mehr)', href: '/(tabs)/(mehr)/mehr', titel: 'Mehr', sf: 'ellipsis.circle', md: 'menu', icon: Menu },
] as const;
