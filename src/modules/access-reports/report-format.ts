/** Formats of the access report; each one has its class in `REPORT_BY_FORMAT` (access-report.ts). */
export const REPORT_FORMATS = ["html", "csv"] as const;

export type ReportFormat = (typeof REPORT_FORMATS)[number];

export function isReportFormat(value: unknown): value is ReportFormat {
  return REPORT_FORMATS.includes(value as ReportFormat);
}
