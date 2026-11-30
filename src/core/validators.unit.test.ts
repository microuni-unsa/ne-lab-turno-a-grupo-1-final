import { describe, expect, it } from "vitest";
import {
  EST_A,
  MAX_NAME,
  TABLE_CARGO,
  TABLE_DEPENDENCIA,
  TABLE_PAIS,
  TABLE_PERSONAL,
  TABLE_SEXO,
} from "@/core/constants";
import { ERROR_CODES } from "@/core/errors";
import {
  validateCargoRow,
  validateCode,
  validateDependenciaRow,
  validateDNI,
  validateEmail,
  validateFecIng,
  validateFecNac,
  validateNom,
  validatePaisRow,
  validatePersonalRow,
  validateRow,
  validateSexoRow,
  validateTel,
} from "@/core/validators";

describe("validators.unit", () => {
  describe("validateDNI", () => {
    it("accepts exactly 8 ASCII digits", () => {
      const res = validateDNI("70000001");
      expect(res).toEqual([]);
    });

    it("rejects non-digit characters with E-FORMAT", () => {
      const res = validateDNI("7000000A");
      expect(res).toEqual([{ code: ERROR_CODES.FORMAT, field: "PerDNI" }]);
    });

    it("rejects lengths other than 8 with E-RANGE", () => {
      const shortRes = validateDNI("1234567");
      expect(shortRes).toEqual([{ code: ERROR_CODES.RANGE, field: "PerDNI" }]);

      const longRes = validateDNI("123456789");
      expect(longRes).toEqual([{ code: ERROR_CODES.RANGE, field: "PerDNI" }]);
    });

    it("reports both E-FORMAT and E-RANGE when both are violated (R22 batch reporting)", () => {
      const res = validateDNI("123A");
      expect(res).toEqual([
        { code: ERROR_CODES.FORMAT, field: "PerDNI" },
        { code: ERROR_CODES.RANGE, field: "PerDNI" },
      ]);
    });

    it("rejects empty, null, or undefined with E-REQUIRED", () => {
      expect(validateDNI("")).toEqual([
        { code: ERROR_CODES.REQUIRED, field: "PerDNI" },
      ]);
      expect(validateDNI("   ")).toEqual([
        { code: ERROR_CODES.REQUIRED, field: "PerDNI" },
      ]);
      expect(validateDNI(null)).toEqual([
        { code: ERROR_CODES.REQUIRED, field: "PerDNI" },
      ]);
      expect(validateDNI(undefined)).toEqual([
        { code: ERROR_CODES.REQUIRED, field: "PerDNI" },
      ]);
    });

    it("uses custom fieldName when provided", () => {
      const res = validateDNI("bad", "customDNI");
      expect(res[0].field).toBe("customDNI");
    });
  });

  describe("validateNom", () => {
    it("accepts names within MIN_NAME (2) and MAX_NAME (100)", () => {
      expect(validateNom("Ab")).toEqual([]);
      expect(validateNom("Perú")).toEqual([]);
      expect(validateNom("A".repeat(MAX_NAME))).toEqual([]);
    });

    it("trims leading/trailing blanks before length checking", () => {
      expect(validateNom("  Ab  ")).toEqual([]);
      expect(validateNom("  A  ")).toEqual([
        { code: ERROR_CODES.RANGE, field: "Nom" },
      ]);
    });

    it("rejects length < 2 with E-RANGE", () => {
      expect(validateNom("A")).toEqual([
        { code: ERROR_CODES.RANGE, field: "Nom" },
      ]);
    });

    it("rejects length > 100 with E-RANGE", () => {
      expect(validateNom("A".repeat(101))).toEqual([
        { code: ERROR_CODES.RANGE, field: "Nom" },
      ]);
    });

    it("rejects empty, blank, null, or undefined with E-REQUIRED", () => {
      expect(validateNom("")).toEqual([
        { code: ERROR_CODES.REQUIRED, field: "Nom" },
      ]);
      expect(validateNom("   ")).toEqual([
        { code: ERROR_CODES.REQUIRED, field: "Nom" },
      ]);
      expect(validateNom(null)).toEqual([
        { code: ERROR_CODES.REQUIRED, field: "Nom" },
      ]);
      expect(validateNom(undefined)).toEqual([
        { code: ERROR_CODES.REQUIRED, field: "Nom" },
      ]);
    });

    it("rejects non-string types with E-FORMAT", () => {
      expect(validateNom(12345)).toEqual([
        { code: ERROR_CODES.FORMAT, field: "Nom" },
      ]);
      expect(validateNom({})).toEqual([
        { code: ERROR_CODES.FORMAT, field: "Nom" },
      ]);
    });
  });

  describe("validateCode", () => {
    it("accepts valid positive integer codes", () => {
      expect(validateCode(TABLE_PAIS, 1)).toEqual([]);
      expect(validateCode(TABLE_DEPENDENCIA, 10)).toEqual([]);
      expect(validateCode(TABLE_CARGO, 32767)).toEqual([]);
      expect(validateCode(TABLE_PERSONAL, 2147483647)).toEqual([]);
    });

    it("rejects codes exceeding the table limit with E-RANGE", () => {
      expect(validateCode(TABLE_PAIS, 32768)).toEqual([
        { code: ERROR_CODES.RANGE, field: "PaiCod" },
      ]);
      expect(validateCode(TABLE_DEPENDENCIA, 40000)).toEqual([
        { code: ERROR_CODES.RANGE, field: "DepCod" },
      ]);
      expect(validateCode(TABLE_CARGO, 32768)).toEqual([
        { code: ERROR_CODES.RANGE, field: "CarCod" },
      ]);
      expect(validateCode(TABLE_PERSONAL, 2147483648)).toEqual([
        { code: ERROR_CODES.RANGE, field: "PerCod" },
      ]);
    });

    it("rejects zero and negatives with E-RANGE", () => {
      expect(validateCode(TABLE_PAIS, 0)).toEqual([
        { code: ERROR_CODES.RANGE, field: "PaiCod" },
      ]);
      expect(validateCode(TABLE_PAIS, -5)).toEqual([
        { code: ERROR_CODES.RANGE, field: "PaiCod" },
      ]);
      expect(validateCode(TABLE_PERSONAL, 0)).toEqual([
        { code: ERROR_CODES.RANGE, field: "PerCod" },
      ]);
    });

    it("rejects non-integers and non-numbers with E-FORMAT", () => {
      expect(validateCode(TABLE_PAIS, 1.5)).toEqual([
        { code: ERROR_CODES.FORMAT, field: "PaiCod" },
      ]);
      expect(validateCode(TABLE_PAIS, "1")).toEqual([
        { code: ERROR_CODES.FORMAT, field: "PaiCod" },
      ]);
      expect(validateCode(TABLE_PAIS, "PER")).toEqual([
        { code: ERROR_CODES.FORMAT, field: "PaiCod" },
      ]);
      expect(validateCode(TABLE_PAIS, Number.NaN)).toEqual([
        { code: ERROR_CODES.FORMAT, field: "PaiCod" },
      ]);
    });

    it("rejects null and undefined with E-REQUIRED", () => {
      expect(validateCode(TABLE_PAIS, null)).toEqual([
        { code: ERROR_CODES.REQUIRED, field: "PaiCod" },
      ]);
      expect(validateCode(TABLE_PAIS, undefined)).toEqual([
        { code: ERROR_CODES.REQUIRED, field: "PaiCod" },
      ]);
    });

    it("allows absent codes when optional (adición PK, DB-generated)", () => {
      expect(
        validateCode(TABLE_PAIS, undefined, "PaiCod", { optional: true }),
      ).toEqual([]);
      expect(
        validateCode(TABLE_PAIS, null, "PaiCod", { optional: true }),
      ).toEqual([]);
      expect(
        validateCode(TABLE_PERSONAL, undefined, "PerCod", { optional: true }),
      ).toEqual([]);
    });
  });

  describe("validateFecNac (age boundary)", () => {
    const fixedToday = "2026-11-13";

    it("accepts person who is exactly 18 years old today", () => {
      // Born on 2008-11-13, today is 2026-11-13 -> exactly 18 today: OK
      const exactly18 = "2008-11-13";
      const res = validateFecNac(exactly18, fixedToday);
      expect(res).toEqual([]);
    });

    it("accepts person older than 18 years", () => {
      const older = "1990-05-20";
      expect(validateFecNac(older, fixedToday)).toEqual([]);
    });

    it("rejects person who turns 18 tomorrow (yesterday 18 / not yet 18) with E-RANGE", () => {
      // Born on 2008-11-14, today is 2026-11-13 -> 17 years 364 days old -> fails MIN_AGE
      const turns18Tomorrow = "2008-11-14";
      const res = validateFecNac(turns18Tomorrow, fixedToday);
      expect(res).toEqual([{ code: ERROR_CODES.RANGE, field: "PerFecNac" }]);
    });

    it("rejects birthdate today with E-RANGE (must be strictly past)", () => {
      const res = validateFecNac(fixedToday, fixedToday);
      expect(res).toEqual([{ code: ERROR_CODES.RANGE, field: "PerFecNac" }]);
    });

    it("rejects future birthdate with E-RANGE", () => {
      const futureDate = "2027-01-01";
      const res = validateFecNac(futureDate, fixedToday);
      expect(res).toEqual([{ code: ERROR_CODES.RANGE, field: "PerFecNac" }]);
    });

    it("handles leap year birthdays correctly", () => {
      // Leap birthday: 2008-02-29, today 2026-02-28 -> age 17 -> fail
      expect(validateFecNac("2008-02-29", "2026-02-28")).toEqual([
        { code: ERROR_CODES.RANGE, field: "PerFecNac" },
      ]);
      // Leap birthday: 2008-02-29, today 2026-03-01 -> age 18 -> ok
      expect(validateFecNac("2008-02-29", "2026-03-01")).toEqual([]);
    });

    it("rejects invalid date strings with E-FORMAT", () => {
      expect(validateFecNac("not-a-date", fixedToday)).toEqual([
        { code: ERROR_CODES.FORMAT, field: "PerFecNac" },
      ]);
      expect(validateFecNac("2000-13-45", fixedToday)).toEqual([
        { code: ERROR_CODES.FORMAT, field: "PerFecNac" },
      ]);
      expect(validateFecNac("2001-02-31", fixedToday)).toEqual([
        { code: ERROR_CODES.FORMAT, field: "PerFecNac" },
      ]);
    });

    it("rejects empty, null, or undefined with E-REQUIRED", () => {
      expect(validateFecNac("", fixedToday)).toEqual([
        { code: ERROR_CODES.REQUIRED, field: "PerFecNac" },
      ]);
      expect(validateFecNac(null, fixedToday)).toEqual([
        { code: ERROR_CODES.REQUIRED, field: "PerFecNac" },
      ]);
      expect(validateFecNac(undefined, fixedToday)).toEqual([
        { code: ERROR_CODES.REQUIRED, field: "PerFecNac" },
      ]);
    });
  });

  describe("Full row validation", () => {
    const fixedToday = "2026-11-13";

    it("validates a valid PersonalRow", () => {
      const validPersonal = {
        PerCod: 100,
        PerNom: "Carlos Mendoza",
        PerDNI: "71234567",
        PerFecNac: "1995-04-10",
        PerPaiCod: 1,
        PerDepCod: 2,
        PerCarCod: 3,
        PerEmail: "carlos.mendoza@example.pe",
        PerTel: "911222333",
        PerFecIng: "2015-06-01",
        PerSexCod: 1,
        PerEstReg: EST_A,
      };
      const res = validatePersonalRow(validPersonal, {
        todayLocal: fixedToday,
      });
      expect(res).toEqual([]);
    });

    it("reports all field failures in batch when multiple fields are invalid (R22)", () => {
      const badPersonal = {
        PerCod: 2147483648, // E-RANGE
        PerNom: " ", // E-REQUIRED
        PerDNI: "ABC", // E-FORMAT + E-RANGE
        PerFecNac: "2020-01-01", // E-RANGE (< 18)
        PerEmail: "sin-arroba", // E-FORMAT
        PerTel: "123", // E-FORMAT
        PerFecIng: "2030-01-01", // E-RANGE (futura)
        PerPaiCod: "PE R", // E-FORMAT
        PerDepCod: 0, // E-RANGE
        PerCarCod: null, // E-REQUIRED
        PerSexCod: 0, // E-RANGE
      };
      const failures = validatePersonalRow(badPersonal, {
        todayLocal: fixedToday,
      });
      expect(failures.length).toBeGreaterThanOrEqual(7);
      const codes = failures.map((f) => f.code);
      expect(codes).toContain(ERROR_CODES.RANGE);
      expect(codes).toContain(ERROR_CODES.REQUIRED);
      expect(codes).toContain(ERROR_CODES.FORMAT);
    });

    it("allows omitting code during update validation", () => {
      const updatePayload = {
        PaiNom: "Argentina",
      };
      expect(validatePaisRow(updatePayload, { isUpdate: true })).toEqual([]);
      expect(
        validateDependenciaRow({ DepNom: "Finanzas" }, { isUpdate: true }),
      ).toEqual([]);
      expect(
        validateCargoRow({ CarNom: "Director" }, { isUpdate: true }),
      ).toEqual([]);
      expect(
        validateSexoRow({ SexNom: "Masculino" }, { isUpdate: true }),
      ).toEqual([]);
    });

    it("routes correctly via validateRow generic dispatcher", () => {
      expect(validateRow(TABLE_PAIS, { PaiCod: 3, PaiNom: "Chile" })).toEqual(
        [],
      );
      expect(
        validateRow(
          TABLE_PERSONAL,
          {
            PerCod: 101,
            PerNom: "Ana Gomez",
            PerDNI: "78901234",
            PerFecNac: "2000-01-01",
            PerPaiCod: 1,
            PerDepCod: 2,
            PerCarCod: 3,
            PerEmail: "ana.gomez@example.pe",
            PerTel: "922333444",
            PerFecIng: "2021-03-15",
            PerSexCod: 2,
          },
          { todayLocal: fixedToday },
        ),
      ).toEqual([]);
    });
  });

  describe("validateEmail / validateTel / validateFecIng / validateSexoRow", () => {
    const contactToday = "2026-11-13";

    it("accepts well-formed contact fields", () => {
      expect(validateEmail("ana.torres@example.pe")).toEqual([]);
      expect(validateTel("911222333")).toEqual([]);
      expect(validateFecIng("2020-06-01", "1995-04-10", contactToday)).toEqual(
        [],
      );
    });

    it("rejects malformed email and phone", () => {
      expect(validateEmail("sin-arroba")).toEqual([
        { code: ERROR_CODES.FORMAT, field: "PerEmail" },
      ]);
      expect(validateEmail("  ")).toEqual([
        { code: ERROR_CODES.REQUIRED, field: "PerEmail" },
      ]);
      expect(validateTel("123")).toEqual([
        { code: ERROR_CODES.FORMAT, field: "PerTel" },
      ]);
      expect(validateTel("812345678")).toEqual([
        { code: ERROR_CODES.FORMAT, field: "PerTel" },
      ]);
    });

    it("rejects hire dates before birth + 18y or after today", () => {
      expect(validateFecIng("2010-01-01", "1995-04-10", contactToday)).toEqual([
        { code: ERROR_CODES.RANGE, field: "PerFecIng" },
      ]);
      expect(validateFecIng("2030-01-01", "1995-04-10", contactToday)).toEqual([
        { code: ERROR_CODES.RANGE, field: "PerFecIng" },
      ]);
      expect(validateFecIng("no-fecha", "1995-04-10", contactToday)).toEqual([
        { code: ERROR_CODES.FORMAT, field: "PerFecIng" },
      ]);
    });

    it("validates sexo rows like other reference tables", () => {
      expect(validateSexoRow({ SexCod: 1, SexNom: "Masculino" })).toEqual([]);
      expect(validateSexoRow({ SexCod: 0, SexNom: "X" })).not.toEqual([]);
      expect(
        validateRow(TABLE_SEXO, { SexCod: 2, SexNom: "Femenino" }),
      ).toEqual([]);
    });
  });
});
