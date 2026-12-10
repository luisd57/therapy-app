export interface NavItem {
  label: string;
  route: string;
  icon: string;
}

export const THERAPIST_NAV_ITEMS: NavItem[] = [
  { label: 'Citas', route: '/appointments', icon: 'calendar_today' },
  { label: 'Horarios', route: '/schedule', icon: 'schedule' },
  { label: 'Pacientes', route: '/patients', icon: 'people' },
];

export const PATIENT_NAV_ITEMS: NavItem[] = [
  { label: 'Mis citas', route: '/appointments', icon: 'calendar_today' },
];
