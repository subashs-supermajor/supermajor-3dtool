import { ProjectItem } from '../types';

/**
 * Formats a Date into "DD MMM YYYY, hh:mm AM/PM" (e.g. "10 Sep 2026, 10:09 AM").
 */
function formatDateTimeString(d: Date): string {
  const datePart = d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timePart = d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  return `${datePart}, ${timePart}`;
}

/**
 * Formats a date/timestamp or string into a clean date and time string.
 * Gracefully handles ISO strings, numeric timestamps, and legacy 'Today' / 'just now' strings.
 */
export function formatLastWorked(dateInput?: string | number | Date | null): string {
  if (!dateInput) {
    return formatDateTimeString(new Date());
  }

  if (typeof dateInput === 'string') {
    const trimmed = dateInput.trim();
    if (!trimmed || trimmed.toLowerCase() === 'today' || trimmed.toLowerCase() === 'just now') {
      return formatDateTimeString(new Date());
    }

    // Check if numeric string
    if (/^\d+$/.test(trimmed)) {
      const numDate = new Date(Number(trimmed));
      if (!isNaN(numDate.getTime())) {
        return formatDateTimeString(numDate);
      }
    }
  }

  const d = new Date(dateInput);
  if (isNaN(d.getTime())) {
    return typeof dateInput === 'string' && dateInput.length > 0
      ? dateInput
      : formatDateTimeString(new Date());
  }

  return formatDateTimeString(d);
}

/**
 * Computes the last worked date/time for a project based on the project's
 * updatedAt, created, or the latest model updated timestamp.
 */
export function getProjectLastWorked(project: ProjectItem): string {
  let latestTime = 0;

  const checkTime = (val?: string | null) => {
    if (!val) return;
    const str = String(val).trim();
    if (!str || str.toLowerCase() === 'today' || str.toLowerCase() === 'just now') {
      return;
    }
    const t = new Date(str).getTime();
    if (!isNaN(t) && t > latestTime) {
      latestTime = t;
    }
  };

  checkTime(project.updatedAt);
  checkTime(project.created);

  if (project.models && project.models.length > 0) {
    for (const m of project.models) {
      checkTime(m.updated);
      checkTime((m as any).lastWorkedAt);
    }
  }

  if (latestTime > 0) {
    return formatLastWorked(new Date(latestTime));
  }

  if (project.updatedAt && project.updatedAt !== 'Today') {
    return formatLastWorked(project.updatedAt);
  }
  if (project.created && project.created !== 'Today') {
    return formatLastWorked(project.created);
  }

  return formatLastWorked(new Date());
}
