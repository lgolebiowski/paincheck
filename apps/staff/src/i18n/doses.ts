import type { Dose } from '@paincheck/shared/domain/types';
import type { Strings } from './strings';

/** The drug's name: the listed name, or the name staff typed for "Other". */
export function doseName(d: Dose, t: Strings): string {
  return d.drug === 'O' ? d.name ?? t.drugs.O.name : t.drugs[d.drug].name;
}

/** "2.5 mg" (or "2,5 mg"); doses logged before amounts existed show the drug's usual dose. */
export function doseAmount(d: Dose, t: Strings): string {
  if (d.amount === undefined || !d.unit) return t.drugs[d.drug].dose;
  return `${new Intl.NumberFormat(t.locale, { maximumFractionDigits: 3 }).format(d.amount)} ${d.unit}`;
}

/** "Morphine 2.5 mg · IV". */
export function doseTitle(d: Dose, t: Strings): string {
  const route = d.route ? t.visit.routes[d.route] : t.drugs[d.drug].route;
  const head = [doseName(d, t), doseAmount(d, t)].filter(Boolean).join(' ');
  return route ? `${head} · ${route}` : head;
}

/** "Morphine 2.5 mg" (ward list). */
export function doseShort(d: Dose, t: Strings): string {
  return [doseName(d, t), doseAmount(d, t)].filter(Boolean).join(' ');
}
