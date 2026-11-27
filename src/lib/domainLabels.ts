import type { DomainFact } from '../types/analysis';

export function displayDomainName(label: string, domains: DomainFact[], locale: 'en' | 'ja') {
  const domain = domains.find(d=>d.label===label);
  return locale === 'ja' && domain?.source === 'pae' ? label.replace(/^Predicted region (.+)$/, 'PAE領域$1') : label;
}
