const WORK_FORMAT_PRIORITY = ['REMOTE', 'HYBRID', 'ON_SITE', 'FIELD_WORK'] as const;

export function getVacancyWorkFormat(workFormats: string[] | null): string | null {
  if (workFormats === null) {
    return null;
  }
  return WORK_FORMAT_PRIORITY.find((format) => workFormats.includes(format)) ?? null;
}
