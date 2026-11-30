import type { SupabaseClient } from "@supabase/supabase-js";
import { type QueryClient, useQuery } from "@tanstack/react-query";
import { format, isValid, parseISO } from "date-fns";
import * as React from "react";
import {
  type CargoRow,
  type DependenciaRow,
  DNI_LEN,
  EST_A,
  EST_I,
  type EstReg,
  MAX_EMAIL,
  MAX_NAME,
  MIN_NAME,
  type PaisRow,
  type PersonalRow,
  type SexoRow,
  TABLE_CARGO,
  TABLE_DEPENDENCIA,
  TABLE_PAIS,
  TABLE_SEXO,
} from "@/core";
import { CargoRepo, DependenciaRepo, PaisRepo, SexoRepo } from "@/data";
import type { RecordDetailField } from "@/features/maintenance/components/RecordDetailCard";
import { maintenanceKeys } from "@/features/maintenance/query-keys";
import {
  createGselBinding,
  type GselBinding,
  type GselRepoContract,
} from "@/features/personal/gsel-source";
import type { PersonalFormValues } from "@/features/personal/personal-schema";
import type { AppStructure } from "@/lib/microform";

export type PersonalFieldName = keyof PersonalFormValues;

export interface PersonalGselBindings {
  readonly pai: GselBinding<PaisRow>;
  readonly dep: GselBinding<DependenciaRow>;
  readonly car: GselBinding<CargoRow>;
  readonly sex: GselBinding<SexoRow>;
}

export interface PersonalCatalogRepo<TRow> extends GselRepoContract<TRow> {
  list(
    ordering?: "default" | "alternate",
    page?: { readonly offset: number; readonly limit: number },
  ): Promise<{ readonly data: TRow[]; readonly count: number | null }>;
}

export interface PersonalCatalogRepos {
  readonly pai?: PersonalCatalogRepo<PaisRow>;
  readonly dep?: PersonalCatalogRepo<DependenciaRow>;
  readonly car?: PersonalCatalogRepo<CargoRow>;
  readonly sex?: PersonalCatalogRepo<SexoRow>;
}

export interface CatalogLabelEntry {
  readonly nom: string;
  readonly est: EstReg;
}

export interface PersonalCatalogLabelMaps {
  readonly pai: ReadonlyMap<number, CatalogLabelEntry>;
  readonly dep: ReadonlyMap<number, CatalogLabelEntry>;
  readonly car: ReadonlyMap<number, CatalogLabelEntry>;
  readonly sex: ReadonlyMap<number, CatalogLabelEntry>;
}

export const PERSONAL_FORM_FIELDS: ReadonlySet<string> =
  new Set<PersonalFieldName>([
    "PerCod",
    "PerNom",
    "PerDNI",
    "PerFecNac",
    "PerPaiCod",
    "PerDepCod",
    "PerCarCod",
    "PerEmail",
    "PerTel",
    "PerFecIng",
    "PerSexCod",
  ]);

export function createPersonalGselBindings(
  queryClient: QueryClient,
  repos?: PersonalCatalogRepos,
  client?: SupabaseClient,
  options?: { readonly includeAllStates?: boolean },
): PersonalGselBindings {
  const paiRepo = repos?.pai ?? new PaisRepo(client);
  const depRepo = repos?.dep ?? new DependenciaRepo(client);
  const carRepo = repos?.car ?? new CargoRepo(client);
  const sexRepo = repos?.sex ?? new SexoRepo(client);
  const includeAllStates = Boolean(options?.includeAllStates);
  return {
    pai: createGselBinding({
      table: TABLE_PAIS,
      repo: paiRepo,
      codeCol: "PaiCod",
      nomCol: "PaiNom",
      estCol: "PaiEstReg",
      queryClient,
      includeAllStates,
    }),
    dep: createGselBinding({
      table: TABLE_DEPENDENCIA,
      repo: depRepo,
      codeCol: "DepCod",
      nomCol: "DepNom",
      estCol: "DepEstReg",
      queryClient,
      includeAllStates,
    }),
    car: createGselBinding({
      table: TABLE_CARGO,
      repo: carRepo,
      codeCol: "CarCod",
      nomCol: "CarNom",
      estCol: "CarEstReg",
      queryClient,
      includeAllStates,
    }),
    sex: createGselBinding({
      table: TABLE_SEXO,
      repo: sexRepo,
      codeCol: "SexCod",
      nomCol: "SexNom",
      estCol: "SexEstReg",
      queryClient,
      includeAllStates,
    }),
  };
}

function buildLabelMap<TRow>(
  rows: readonly TRow[],
  getCod: (row: TRow) => number,
  getNom: (row: TRow) => string,
  getEst: (row: TRow) => EstReg,
): ReadonlyMap<number, CatalogLabelEntry> {
  const map = new Map<number, CatalogLabelEntry>();
  for (const row of rows) {
    map.set(getCod(row), { nom: getNom(row), est: getEst(row) });
  }
  return map;
}

/**
 * Loads all-state catalog label maps keyed under maintenanceKeys.lists(table)
 * so changes to PAIS, DEPENDENCIA, CARGO, or SEXO automatically update Personal subtitles (R7, R14).
 */
export function usePersonalCatalogLabels(
  repos?: PersonalCatalogRepos,
  client?: SupabaseClient,
): PersonalCatalogLabelMaps {
  const paiRepo = React.useMemo(
    () => repos?.pai ?? new PaisRepo(client),
    [client, repos?.pai],
  );
  const depRepo = React.useMemo(
    () => repos?.dep ?? new DependenciaRepo(client),
    [client, repos?.dep],
  );
  const carRepo = React.useMemo(
    () => repos?.car ?? new CargoRepo(client),
    [client, repos?.car],
  );
  const sexRepo = React.useMemo(
    () => repos?.sex ?? new SexoRepo(client),
    [client, repos?.sex],
  );

  const paiQuery = useQuery({
    queryKey: [...maintenanceKeys.lists(TABLE_PAIS), "labels"],
    queryFn: async () => {
      const result = await paiRepo.list("alternate", { offset: 0, limit: 500 });
      return result.data;
    },
  });

  const depQuery = useQuery({
    queryKey: [...maintenanceKeys.lists(TABLE_DEPENDENCIA), "labels"],
    queryFn: async () => {
      const result = await depRepo.list("alternate", { offset: 0, limit: 500 });
      return result.data;
    },
  });

  const carQuery = useQuery({
    queryKey: [...maintenanceKeys.lists(TABLE_CARGO), "labels"],
    queryFn: async () => {
      const result = await carRepo.list("alternate", { offset: 0, limit: 500 });
      return result.data;
    },
  });

  const sexQuery = useQuery({
    queryKey: [...maintenanceKeys.lists(TABLE_SEXO), "labels"],
    queryFn: async () => {
      const result = await sexRepo.list("alternate", { offset: 0, limit: 500 });
      return result.data;
    },
  });

  const pai = buildLabelMap(
    paiQuery.data ?? [],
    (r) => r.PaiCod,
    (r) => r.PaiNom,
    (r) => r.PaiEstReg,
  );
  const dep = buildLabelMap(
    depQuery.data ?? [],
    (r) => r.DepCod,
    (r) => r.DepNom,
    (r) => r.DepEstReg,
  );
  const car = buildLabelMap(
    carQuery.data ?? [],
    (r) => r.CarCod,
    (r) => r.CarNom,
    (r) => r.CarEstReg,
  );
  const sex = buildLabelMap(
    sexQuery.data ?? [],
    (r) => r.SexCod,
    (r) => r.SexNom,
    (r) => r.SexEstReg,
  );

  return { pai, dep, car, sex };
}

export function formatCatalogRef(
  code: number,
  map: ReadonlyMap<number, CatalogLabelEntry>,
  fallbackPrefix: string,
): string {
  const entry = map.get(code);
  if (!entry) {
    return `${fallbackPrefix} #${code}`;
  }
  if (entry.est === EST_A) {
    return entry.nom;
  }
  if (entry.est === EST_I) {
    return `${entry.nom} (Inactivo)`;
  }
  return `${entry.nom} (Eliminado)`;
}

export function formatDisplayDate(isoDate: string): string {
  const parsed = parseISO(isoDate);
  return isValid(parsed) ? format(parsed, "dd/MM/yyyy") : isoDate;
}

export function formatPersonalDetailFields(
  row: PersonalRow | null,
  labels: PersonalCatalogLabelMaps,
): readonly RecordDetailField[] {
  return [
    {
      id: "readonly-detail-code",
      label: "Código de Personal",
      value: row ? String(row.PerCod) : "",
      placeholder: "—",
      testId: "detail-code-value",
    },
    {
      id: "readonly-detail-name",
      label: "Nombre de Personal",
      value: row ? row.PerNom : "",
      placeholder: "Seleccione un registro de la lista",
      testId: "detail-name-value",
    },
    {
      id: "readonly-detail-dni",
      label: "DNI",
      value: row ? row.PerDNI : "",
      placeholder: "—",
      testId: "detail-dni-value",
    },
    {
      id: "readonly-detail-fecnac",
      label: "Fecha de Nacimiento",
      value: row ? formatDisplayDate(row.PerFecNac) : "",
      placeholder: "—",
      testId: "detail-fecnac-value",
    },
    {
      id: "readonly-detail-email",
      label: "Correo electrónico",
      value: row ? row.PerEmail : "",
      placeholder: "—",
      testId: "detail-email-value",
    },
    {
      id: "readonly-detail-tel",
      label: "Teléfono",
      value: row ? row.PerTel : "",
      placeholder: "—",
      testId: "detail-tel-value",
    },
    {
      id: "readonly-detail-fecing",
      label: "Fecha de Ingreso",
      value: row ? formatDisplayDate(row.PerFecIng) : "",
      placeholder: "—",
      testId: "detail-fecing-value",
    },
    {
      id: "readonly-detail-pais",
      label: "País",
      value: row ? formatCatalogRef(row.PerPaiCod, labels.pai, "País") : "",
      placeholder: "—",
      testId: "detail-pais-value",
    },
    {
      id: "readonly-detail-dep",
      label: "Dependencia",
      value: row ? formatCatalogRef(row.PerDepCod, labels.dep, "Dep") : "",
      placeholder: "—",
      testId: "detail-dep-value",
    },
    {
      id: "readonly-detail-cargo",
      label: "Cargo",
      value: row ? formatCatalogRef(row.PerCarCod, labels.car, "Cargo") : "",
      placeholder: "—",
      testId: "detail-car-value",
    },
    {
      id: "readonly-detail-sexo",
      label: "Sexo",
      value: row ? formatCatalogRef(row.PerSexCod, labels.sex, "Sexo") : "",
      placeholder: "—",
      testId: "detail-sexo-value",
    },
  ];
}

export function personalRowToPayload(
  row: PersonalRow,
): Record<string, unknown> {
  return {
    PerCod: row.PerCod,
    PerNom: row.PerNom,
    PerDNI: row.PerDNI,
    PerFecNac: row.PerFecNac,
    PerPaiCod: row.PerPaiCod,
    PerDepCod: row.PerDepCod,
    PerCarCod: row.PerCarCod,
    PerEmail: row.PerEmail,
    PerTel: row.PerTel,
    PerFecIng: row.PerFecIng,
    PerSexCod: row.PerSexCod,
  };
}

export function createPersonalStructure({
  isUpdate,
  todayLocal,
  bindings,
}: {
  readonly isUpdate: boolean;
  readonly todayLocal: string;
  readonly bindings: PersonalGselBindings;
}): AppStructure<PersonalFieldName, PersonalFormValues> {
  return [
    {
      fields: [
        ...(isUpdate
          ? [
              {
                type: "text" as const,
                name: "PerCod" as const,
                label: "Código de Personal",
                placeholder: "Código inmutable",
                readonly: true,
                colspan: 12 as const,
              },
            ]
          : []),
        {
          type: "text",
          name: "PerNom",
          label: "Nombre de Personal",
          placeholder: `${MIN_NAME} a ${MAX_NAME} caracteres`,
          maxLength: MAX_NAME,
          colspan: 12,
        },
        {
          type: "text",
          name: "PerDNI",
          label: "DNI",
          placeholder: `Exactamente ${DNI_LEN} dígitos`,
          maxLength: DNI_LEN,
          inputMode: "numeric",
          colspan: 12,
        },
        {
          type: "calendar",
          name: "PerFecNac",
          label: "Fecha de Nacimiento",
          placeholder: "Seleccionar fecha (≥ 18 años)",
          maxDate: todayLocal,
          colspan: 12,
        },
        {
          type: "text",
          name: "PerEmail",
          label: "Correo electrónico",
          placeholder: "nombre@dominio.pe",
          maxLength: MAX_EMAIL,
          inputMode: "email",
          colspan: 12,
        },
        {
          type: "text",
          name: "PerTel",
          label: "Teléfono",
          placeholder: "9 dígitos, inicia con 9",
          maxLength: 9,
          inputMode: "numeric",
          colspan: 12,
        },
        {
          type: "calendar",
          name: "PerFecIng",
          label: "Fecha de Ingreso",
          placeholder: "Seleccionar fecha de ingreso",
          maxDate: todayLocal,
          colspan: 12,
        },
        {
          type: "async_combobox",
          name: "PerPaiCod",
          label: "País",
          placeholder: "Seleccionar país",
          asyncSource: bindings.pai.asyncSource,
          resolveLabel: bindings.pai.resolveLabel,
          valueType: "number",
          emptyMessage: "Sin países activos",
          colspan: 12,
        },
        {
          type: "async_combobox",
          name: "PerDepCod",
          label: "Dependencia",
          placeholder: "Seleccionar dependencia",
          asyncSource: bindings.dep.asyncSource,
          resolveLabel: bindings.dep.resolveLabel,
          valueType: "number",
          emptyMessage: "Sin dependencias activas",
          colspan: 12,
        },
        {
          type: "async_combobox",
          name: "PerCarCod",
          label: "Cargo",
          placeholder: "Seleccionar cargo",
          asyncSource: bindings.car.asyncSource,
          resolveLabel: bindings.car.resolveLabel,
          valueType: "number",
          emptyMessage: "Sin cargos activos",
          colspan: 12,
        },
        {
          type: "async_combobox",
          name: "PerSexCod",
          label: "Sexo",
          placeholder: "Seleccionar sexo",
          asyncSource: bindings.sex.asyncSource,
          resolveLabel: bindings.sex.resolveLabel,
          valueType: "number",
          emptyMessage: "Sin sexos activos",
          colspan: 12,
        },
      ],
    },
  ];
}
