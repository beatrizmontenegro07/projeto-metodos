import type { PatientCriteria } from "./patient-repository";
import { onlyDigits, toSearchKey } from "./rules";

export type PatientFilter = Omit<PatientCriteria, "status">;

/**
 * Strategy (ADR-0016): one way of searching patients (RF14). `PatientController` (context)
 * hands it the trimmed search text and combines the resulting filter with the status.
 */
export interface PatientSearchStrategy {
  /** Whether this search understands the text. */
  accepts(text: string): boolean;
  toFilter(text: string): PatientFilter;
}

/** No text: every patient, without a filter. */
export class AllPatientsSearch implements PatientSearchStrategy {
  accepts(text: string): boolean {
    return text.length === 0;
  }

  toFilter(): PatientFilter {
    return {};
  }
}

/** Text made only of digits and CPF punctuation: part of a CPF. */
export class CpfPatientSearch implements PatientSearchStrategy {
  private static readonly CPF_SEARCH = /^[\d.\-\s]*\d[\d.\-\s]*$/;

  accepts(text: string): boolean {
    return CpfPatientSearch.CPF_SEARCH.test(text);
  }

  toFilter(text: string): PatientFilter {
    return { cpfContains: onlyDigits(text) };
  }
}

/** Any other text: part of a name, ignoring case and accents. */
export class NamePatientSearch implements PatientSearchStrategy {
  accepts(): boolean {
    return true;
  }

  toFilter(text: string): PatientFilter {
    return { nameContains: toSearchKey(text) };
  }
}

const SPECIFIC_SEARCHES: readonly PatientSearchStrategy[] = [new AllPatientsSearch(), new CpfPatientSearch()];
const DEFAULT_SEARCH: PatientSearchStrategy = new NamePatientSearch();

/** The first specific search that accepts the text; otherwise, the search by name. */
export function selectPatientSearch(text: string): PatientSearchStrategy {
  return SPECIFIC_SEARCHES.find((search) => search.accepts(text)) ?? DEFAULT_SEARCH;
}
