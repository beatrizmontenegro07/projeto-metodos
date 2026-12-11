import { describe, expect, it } from "vitest";

import { AllPatientsSearch, CpfPatientSearch, NamePatientSearch, selectPatientSearch } from "./patient-search-strategy";

describe("choosing how to search patients (RF14, Strategy)", () => {
  it.each([
    ["an empty text", "", AllPatientsSearch],
    ["digits", "456", CpfPatientSearch],
    ["digits with CPF punctuation", "456.789-0", CpfPatientSearch],
    ["letters", "joao", NamePatientSearch],
    ["letters and digits", "joao 2", NamePatientSearch],
    ["punctuation without digits", ".-", NamePatientSearch],
  ])("handles %s", (_scenario, text, strategy) => {
    expect(selectPatientSearch(text)).toBeInstanceOf(strategy);
  });
});

describe("the criteria of each search (RF14, Strategy)", () => {
  it("does not filter when listing every patient", () => {
    expect(new AllPatientsSearch().toFilter()).toEqual({});
  });

  it("searches a CPF by its digits only", () => {
    expect(new CpfPatientSearch().toFilter("456.789-0")).toEqual({ cpfContains: "4567890" });
  });

  it("searches a name without accents or capitals", () => {
    expect(new NamePatientSearch().toFilter("JOÃO")).toEqual({ nameContains: "joao" });
  });
});
