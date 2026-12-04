import { AlertTriangle, CalendarDays, CheckCircle2, Clock3, CreditCard, FileText, Info, MapPin, ShieldCheck, Store, User, BarChart3 } from 'lucide-react';
const icons = {
  alert: AlertTriangle,
  calendar: CalendarDays,
  check: CheckCircle2,
  clock: Clock3,
  card: CreditCard,
  file: FileText,
  info: Info,
  pin: MapPin,
  shield: ShieldCheck,
  store: Store,
  user: User,
  chart: BarChart3
};
export function RecordIcon({ name, size = 18 }: { name?: string; size?: number }) {
  const Icon = icons[name as keyof typeof icons];
  return Icon ? <Icon size={size} strokeWidth={1.8} aria-hidden="true" /> : null;
}
