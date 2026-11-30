import * as z from "zod";
import {
  DNI_LEN,
  ERROR_CODES,
  MAX_EMAIL,
  MIN_AGE,
  MIN_CODE,
  PER_TEL_REGEX,
  validateDNI,
  validateEmail,
  validateFecIng,
  validateFecNac,
  validateTel,
} from "@/core";
import {
  createCodeSchema,
  createNameSchema,
} from "@/features/reference/reference-schema";
import { formatFieldFailure, getFieldLabel } from "@/lib/error-catalog";

export interface PersonalSchemaOptions {
  readonly isUpdate: boolean;
  readonly todayLocal: string;
}

function createForeignKeySchema(fieldName: string) {
  const label = getFieldLabel(fieldName);
  return z
    .number({
      error: (issue) =>
        issue.input === undefined || issue.input === null
          ? `[${ERROR_CODES.REQUIRED}] Debe seleccionar un valor para ${label}.`
          : `[${ERROR_CODES.FORMAT}] ${label} seleccionado no es válido.`,
    })
    .int({
      error: `[${ERROR_CODES.FORMAT}] ${label} seleccionado no es válido.`,
    })
    .min(MIN_CODE, {
      error: `[${ERROR_CODES.REQUIRED}] Debe seleccionar un valor para ${label}.`,
    });
}

/**
 * Zod v4 schema for PERSONAL maintenance (SPEC §5.3, §5.4, §12).
 * Uses injected `todayLocal` (YYYY-MM-DD) for pure MIN_AGE evaluation.
 */
export function createPersonalSchema({
  isUpdate,
  todayLocal,
}: PersonalSchemaOptions) {
  const dniLabel = getFieldLabel("PerDNI");
  const fecNacLabel = getFieldLabel("PerFecNac");

  return z.object({
    PerCod: createCodeSchema("PerCod", isUpdate),
    PerNom: createNameSchema("PerNom"),
    PerDNI: z
      .string({
        error: (issue) =>
          issue.input === undefined || issue.input === null
            ? `[${ERROR_CODES.REQUIRED}] ${dniLabel} es obligatorio.`
            : `[${ERROR_CODES.FORMAT}] ${dniLabel} debe tener ${DNI_LEN} dígitos numéricos.`,
      })
      .trim()
      .check((ctx) => {
        const failures = validateDNI(ctx.value, "PerDNI");
        for (const failure of failures) {
          const formatted = formatFieldFailure(failure);
          ctx.issues.push({
            code: "custom",
            input: ctx.value,
            message: `[${failure.code}] ${formatted.message} (${DNI_LEN} dígitos)`,
          });
        }
      }),
    PerFecNac: z
      .string({
        error: (issue) =>
          issue.input === undefined || issue.input === null
            ? `[${ERROR_CODES.REQUIRED}] ${fecNacLabel} es obligatorio.`
            : `[${ERROR_CODES.FORMAT}] ${fecNacLabel} debe tener formato YYYY-MM-DD.`,
      })
      .trim()
      .check((ctx) => {
        const failures = validateFecNac(ctx.value, todayLocal, "PerFecNac");
        for (const failure of failures) {
          const formatted = formatFieldFailure(failure);
          ctx.issues.push({
            code: "custom",
            input: ctx.value,
            message: `[${failure.code}] ${formatted.message} (mínimo ${MIN_AGE} años)`,
          });
        }
      }),
    PerPaiCod: createForeignKeySchema("PerPaiCod"),
    PerDepCod: createForeignKeySchema("PerDepCod"),
    PerCarCod: createForeignKeySchema("PerCarCod"),
    PerSexCod: createForeignKeySchema("PerSexCod"),
    PerEmail: z
      .string({
        error: (issue) =>
          issue.input === undefined || issue.input === null
            ? `[${ERROR_CODES.REQUIRED}] ${getFieldLabel("PerEmail")} es obligatorio.`
            : `[${ERROR_CODES.FORMAT}] ${getFieldLabel("PerEmail")} debe ser un correo válido.`,
      })
      .trim()
      .max(MAX_EMAIL, {
        error: `[${ERROR_CODES.RANGE}] ${getFieldLabel("PerEmail")} debe tener máximo ${MAX_EMAIL} caracteres.`,
      })
      .check((ctx) => {
        const failures = validateEmail(ctx.value, "PerEmail");
        for (const failure of failures) {
          const formatted = formatFieldFailure(failure);
          ctx.issues.push({
            code: "custom",
            input: ctx.value,
            message: `[${failure.code}] ${formatted.message}`,
          });
        }
      }),
    PerTel: z
      .string({
        error: (issue) =>
          issue.input === undefined || issue.input === null
            ? `[${ERROR_CODES.REQUIRED}] ${getFieldLabel("PerTel")} es obligatorio.`
            : `[${ERROR_CODES.FORMAT}] ${getFieldLabel("PerTel")} debe tener 9 dígitos e iniciar con 9.`,
      })
      .trim()
      .regex(PER_TEL_REGEX, {
        error: `[${ERROR_CODES.FORMAT}] ${getFieldLabel("PerTel")} debe tener 9 dígitos e iniciar con 9.`,
      })
      .check((ctx) => {
        const failures = validateTel(ctx.value, "PerTel");
        for (const failure of failures) {
          const formatted = formatFieldFailure(failure);
          ctx.issues.push({
            code: "custom",
            input: ctx.value,
            message: `[${failure.code}] ${formatted.message}`,
          });
        }
      }),
    PerFecIng: z
      .string({
        error: (issue) =>
          issue.input === undefined || issue.input === null
            ? `[${ERROR_CODES.REQUIRED}] ${getFieldLabel("PerFecIng")} es obligatoria.`
            : `[${ERROR_CODES.FORMAT}] ${getFieldLabel("PerFecIng")} debe tener formato YYYY-MM-DD.`,
      })
      .trim()
      .check((ctx) => {
        // Field-level shape only (formato y no futura); el cruce con
        // PerFecNac (≥ 18 años al ingreso) lo valida validatePersonalRow al
        // enviar, con reporte por lote R22.
        const failures = validateFecIng(
          ctx.value,
          undefined,
          todayLocal,
          "PerFecIng",
        );
        for (const failure of failures) {
          const formatted = formatFieldFailure(failure);
          ctx.issues.push({
            code: "custom",
            input: ctx.value,
            message: `[${failure.code}] ${formatted.message} (≥ 18 años al ingreso)`,
          });
        }
      }),
  });
}

export type PersonalFormValues = z.infer<
  ReturnType<typeof createPersonalSchema>
>;
