export function formatISTDate(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const parts = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(d);
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  return `${day}-${month}-${year}`;
}

export function formatISTDateTime(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const time = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
  return `${formatISTDate(iso)} ${time} IST`;
}

export function severityBadgeClass(sev: string): string {
  switch (sev) {
    case 'CRITICAL':
      return 'bg-critical/15 text-critical dark:text-critical-text border-critical/30';
    case 'HIGH':
      return 'bg-high/15 text-high dark:text-high-text border-high/30';
    case 'MEDIUM':
    case 'MODERATE':
      return 'bg-moderate/15 text-moderate border-moderate/30';
    default:
      return 'bg-low/15 text-low border-low/30';
  }
}

export function statusBadgeClass(status: string): string {
  switch (status) {
    case 'VERIFIED':
    case 'RESOLVED':
      return 'bg-verified/15 text-verified dark:text-verified-text border-verified/30';
    case 'UNDER_REVIEW':
    case 'ACKNOWLEDGED':
      return 'bg-light-primary/15 dark:bg-dark-primary/15 text-light-primary dark:text-info-text border-light-primary/30';
    case 'FLAGGED':
    case 'ACTIVE':
      return 'bg-high/15 text-high dark:text-high-text border-high/30';
    case 'REJECTED':
    case 'DISMISSED':
      return 'bg-critical/15 text-critical dark:text-critical-text border-critical/30';
    default:
      return 'bg-moderate/15 text-moderate border-moderate/30';
  }
}
