-- Maestro de Personal — Personal extra columns + SEXO catalog
-- Adds PerEmail, PerTel, PerFecIng, PerSexCod to personal;
-- new reference table sexo (same shape as pais/dependencia/cargo).
-- Applies on top of integer-identity codes (20261119000001).
-- ============================================================

-- ---- 1. Reference table: SEXO (identical shape to pais/dependencia/cargo) ----
CREATE TABLE sexo (
  "SexCod"    INTEGER NOT NULL GENERATED ALWAYS AS IDENTITY PRIMARY KEY CHECK ("SexCod" > 0),
  "SexNom"    VARCHAR(100) NOT NULL CHECK (char_length(btrim("SexNom")) >= 2),
  "SexEstReg" SMALLINT NOT NULL DEFAULT 1
    REFERENCES estreg("EstRegCod") ON UPDATE RESTRICT ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX sexo_nom_ci ON sexo (lower(btrim("SexNom")));

CREATE TRIGGER sexo_audit BEFORE UPDATE ON sexo
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

ALTER TABLE sexo ENABLE ROW LEVEL SECURITY;
CREATE POLICY open_all ON sexo FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);

-- ---- 2. New personal columns (nullable first for backfill) ----
ALTER TABLE personal
  ADD COLUMN "PerEmail" VARCHAR(120),
  ADD COLUMN "PerTel" CHAR(9),
  ADD COLUMN "PerFecIng" DATE,
  ADD COLUMN "PerSexCod" INTEGER
    REFERENCES sexo("SexCod") ON UPDATE RESTRICT ON DELETE RESTRICT;

-- Bootstrap catalog rows BEFORE the backfill: the FK requires live targets.
-- (seed.sql re-asserts the same rows idempotently via ON CONFLICT DO NOTHING.)
INSERT INTO sexo ("SexCod","SexNom","SexEstReg") OVERRIDING SYSTEM VALUE VALUES
  (1,'Masculino',1),
  (2,'Femenino',1)
ON CONFLICT ("SexCod") DO NOTHING;

-- Deterministic backfill for pre-existing rows (demo DBs re-seed or amend after).
UPDATE personal SET
  "PerEmail" = 'colaborador.' || "PerCod" || '@solucionesmoviles.pe',
  "PerTel" = '900000000',
  "PerFecIng" = LEAST(("PerFecNac" + INTERVAL '18 years')::date, CURRENT_DATE),
  "PerSexCod" = 1
WHERE "PerSexCod" IS NULL;

ALTER TABLE personal
  ALTER COLUMN "PerEmail" SET NOT NULL,
  ALTER COLUMN "PerTel" SET NOT NULL,
  ALTER COLUMN "PerFecIng" SET NOT NULL,
  ALTER COLUMN "PerSexCod" SET NOT NULL,
  ADD CONSTRAINT personal_peremail_format
    CHECK ("PerEmail" ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  ADD CONSTRAINT personal_pertel_format
    CHECK ("PerTel" ~ '^9[0-9]{8}$'),
  ADD CONSTRAINT personal_perfecing_range
    CHECK ("PerFecIng" >= "PerFecNac" AND "PerFecIng" <= CURRENT_DATE);

-- ---- 3. Reference RPC: SEXO (mirrors guardar_pais INT version) ----
CREATE OR REPLACE FUNCTION guardar_sexo(
  op TEXT,
  p_cod INT DEFAULT NULL,
  p_nom TEXT DEFAULT NULL,
  p_est SMALLINT DEFAULT NULL,
  p_supervisor_code TEXT DEFAULT NULL
) RETURNS sexo
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_op TEXT := lower(btrim(op));
  v_cod INT := p_cod;
  v_row sexo%ROWTYPE;
  v_curr SMALLINT;
BEGIN
  IF v_op = 'insert' THEN
    INSERT INTO sexo ("SexNom", "SexEstReg")
    VALUES (p_nom, 1)
    RETURNING * INTO v_row;
    RETURN v_row;

  ELSIF v_op = 'update' THEN
    SELECT * INTO v_row FROM sexo WHERE "SexCod" = v_cod FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'E-NOT-FOUND: SexCod % does not exist', v_cod USING ERRCODE = 'P0001';
    END IF;
    IF v_row."SexEstReg" = 3 THEN
      RAISE EXCEPTION 'E-TRANSITION: cannot modify eliminated row (*)' USING ERRCODE = 'P0001';
    END IF;
    UPDATE sexo SET "SexNom" = p_nom WHERE "SexCod" = v_cod RETURNING * INTO v_row;
    RETURN v_row;

  ELSIF v_op = 'set_state' THEN
    SELECT * INTO v_row FROM sexo WHERE "SexCod" = v_cod FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'E-NOT-FOUND: SexCod % does not exist', v_cod USING ERRCODE = 'P0001';
    END IF;
    IF p_est IS NULL OR p_est NOT IN (1, 2, 3) THEN
      RAISE EXCEPTION 'E-TRANSITION: invalid target state %', p_est USING ERRCODE = 'P0001';
    END IF;

    v_curr := v_row."SexEstReg";
    IF v_curr = 3 THEN
      IF p_est = 1 THEN
        PERFORM assert_supervisor_reactivar(p_supervisor_code);
      ELSE
        RAISE EXCEPTION 'E-TRANSITION: row is already Eliminado (*); state is terminal' USING ERRCODE = 'P0001';
      END IF;
    ELSIF v_curr = 1 AND p_est = 1 THEN
      RAISE EXCEPTION 'E-TRANSITION: row is already Activo (A)' USING ERRCODE = 'P0001';
    ELSIF v_curr = 2 AND p_est = 2 THEN
      RAISE EXCEPTION 'E-TRANSITION: row is already Inactivo (I)' USING ERRCODE = 'P0001';
    END IF;

    -- R11: Eliminar blocked iff >= 1 Personal with EstReg in {1, 2} references it
    IF p_est = 3 THEN
      IF EXISTS (
        SELECT 1 FROM personal
        WHERE "PerSexCod" = v_cod AND "PerEstReg" IN (1, 2)
      ) THEN
        RAISE EXCEPTION 'E-REF-BLOCKED: sexo % is referenced by active/inactive personal', v_cod USING ERRCODE = 'P0001';
      END IF;
    END IF;

    UPDATE sexo SET "SexEstReg" = p_est WHERE "SexCod" = v_cod RETURNING * INTO v_row;
    RETURN v_row;

  ELSE
    RAISE EXCEPTION 'E-INVALID-OP: unknown operation %', op USING ERRCODE = 'P0001';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION set_state_sexo(p_cod INT, p_est SMALLINT)
RETURNS sexo
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT guardar_sexo('set_state', p_cod, NULL, p_est);
$$;

GRANT EXECUTE ON FUNCTION guardar_sexo(TEXT, INT, TEXT, SMALLINT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION set_state_sexo(INT, SMALLINT) TO anon, authenticated;

-- ---- 4. Master RPC: PERSONAL with new columns ----
DROP FUNCTION IF EXISTS guardar_personal(TEXT, INT, TEXT, TEXT, DATE, INT, INT, INT, SMALLINT, TEXT);

CREATE OR REPLACE FUNCTION guardar_personal(
  op TEXT,
  p_cod INT DEFAULT NULL,
  p_nom TEXT DEFAULT NULL,
  p_dni TEXT DEFAULT NULL,
  p_fecnac DATE DEFAULT NULL,
  p_pai INT DEFAULT NULL,
  p_dep INT DEFAULT NULL,
  p_car INT DEFAULT NULL,
  p_email TEXT DEFAULT NULL,
  p_tel TEXT DEFAULT NULL,
  p_fecing DATE DEFAULT NULL,
  p_sex INT DEFAULT NULL,
  p_est SMALLINT DEFAULT NULL,
  p_supervisor_code TEXT DEFAULT NULL
) RETURNS personal
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_op TEXT := lower(btrim(op));
  v_cod INT := p_cod;
  v_pai INT := p_pai;
  v_dep INT := p_dep;
  v_car INT := p_car;
  v_sex INT := p_sex;
  v_row personal%ROWTYPE;
  v_curr SMALLINT;
  v_ref_est SMALLINT;
BEGIN
  IF v_op = 'insert' THEN
    SELECT "PaiEstReg" INTO v_ref_est FROM pais WHERE "PaiCod" = v_pai FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'E-REF: PaiCod % not found in pais', v_pai USING ERRCODE = 'P0001';
    ELSIF v_ref_est != 1 THEN
      RAISE EXCEPTION 'E-REF-STATE: PaiCod % is not Activo', v_pai USING ERRCODE = 'P0001';
    END IF;

    SELECT "DepEstReg" INTO v_ref_est FROM dependencia WHERE "DepCod" = v_dep FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'E-REF: DepCod % not found in dependencia', v_dep USING ERRCODE = 'P0001';
    ELSIF v_ref_est != 1 THEN
      RAISE EXCEPTION 'E-REF-STATE: DepCod % is not Activo', v_dep USING ERRCODE = 'P0001';
    END IF;

    SELECT "CarEstReg" INTO v_ref_est FROM cargo WHERE "CarCod" = v_car FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'E-REF: CarCod % not found in cargo', v_car USING ERRCODE = 'P0001';
    ELSIF v_ref_est != 1 THEN
      RAISE EXCEPTION 'E-REF-STATE: CarCod % is not Activo', v_car USING ERRCODE = 'P0001';
    END IF;

    SELECT "SexEstReg" INTO v_ref_est FROM sexo WHERE "SexCod" = v_sex FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'E-REF: SexCod % not found in sexo', v_sex USING ERRCODE = 'P0001';
    ELSIF v_ref_est != 1 THEN
      RAISE EXCEPTION 'E-REF-STATE: SexCod % is not Activo', v_sex USING ERRCODE = 'P0001';
    END IF;

    INSERT INTO personal (
      "PerNom", "PerDNI", "PerFecNac",
      "PerPaiCod", "PerDepCod", "PerCarCod",
      "PerEmail", "PerTel", "PerFecIng", "PerSexCod", "PerEstReg"
    ) VALUES (
      p_nom, p_dni, p_fecnac,
      v_pai, v_dep, v_car,
      p_email, p_tel, p_fecing, v_sex, 1
    ) RETURNING * INTO v_row;
    RETURN v_row;

  ELSIF v_op = 'update' THEN
    SELECT * INTO v_row FROM personal WHERE "PerCod" = v_cod FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'E-NOT-FOUND: PerCod % does not exist', v_cod USING ERRCODE = 'P0001';
    END IF;
    IF v_row."PerEstReg" = 3 THEN
      RAISE EXCEPTION 'E-TRANSITION: cannot modify eliminated personal (*)' USING ERRCODE = 'P0001';
    END IF;

    SELECT "PaiEstReg" INTO v_ref_est FROM pais WHERE "PaiCod" = v_pai FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'E-REF: PaiCod % not found in pais', v_pai USING ERRCODE = 'P0001';
    ELSIF v_ref_est != 1 THEN
      RAISE EXCEPTION 'E-REF-STATE: PaiCod % is not Activo', v_pai USING ERRCODE = 'P0001';
    END IF;

    SELECT "DepEstReg" INTO v_ref_est FROM dependencia WHERE "DepCod" = v_dep FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'E-REF: DepCod % not found in dependencia', v_dep USING ERRCODE = 'P0001';
    ELSIF v_ref_est != 1 THEN
      RAISE EXCEPTION 'E-REF-STATE: DepCod % is not Activo', v_dep USING ERRCODE = 'P0001';
    END IF;

    SELECT "CarEstReg" INTO v_ref_est FROM cargo WHERE "CarCod" = v_car FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'E-REF: CarCod % not found in cargo', v_car USING ERRCODE = 'P0001';
    ELSIF v_ref_est != 1 THEN
      RAISE EXCEPTION 'E-REF-STATE: CarCod % is not Activo', v_car USING ERRCODE = 'P0001';
    END IF;

    SELECT "SexEstReg" INTO v_ref_est FROM sexo WHERE "SexCod" = v_sex FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'E-REF: SexCod % not found in sexo', v_sex USING ERRCODE = 'P0001';
    ELSIF v_ref_est != 1 THEN
      RAISE EXCEPTION 'E-REF-STATE: SexCod % is not Activo', v_sex USING ERRCODE = 'P0001';
    END IF;

    UPDATE personal SET
      "PerNom" = p_nom,
      "PerDNI" = p_dni,
      "PerFecNac" = p_fecnac,
      "PerPaiCod" = v_pai,
      "PerDepCod" = v_dep,
      "PerCarCod" = v_car,
      "PerEmail" = p_email,
      "PerTel" = p_tel,
      "PerFecIng" = p_fecing,
      "PerSexCod" = v_sex
    WHERE "PerCod" = v_cod
    RETURNING * INTO v_row;
    RETURN v_row;

  ELSIF v_op = 'set_state' THEN
    SELECT * INTO v_row FROM personal WHERE "PerCod" = v_cod FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'E-NOT-FOUND: PerCod % does not exist', v_cod USING ERRCODE = 'P0001';
    END IF;
    IF p_est IS NULL OR p_est NOT IN (1, 2, 3) THEN
      RAISE EXCEPTION 'E-TRANSITION: invalid target state %', p_est USING ERRCODE = 'P0001';
    END IF;

    v_curr := v_row."PerEstReg";
    IF v_curr = 3 THEN
      IF p_est = 1 THEN
        PERFORM assert_supervisor_reactivar(p_supervisor_code);
      ELSE
        RAISE EXCEPTION 'E-TRANSITION: personal is already Eliminado (*); state is terminal' USING ERRCODE = 'P0001';
      END IF;
    ELSIF v_curr = 1 AND p_est = 1 THEN
      RAISE EXCEPTION 'E-TRANSITION: personal is already Activo (A)' USING ERRCODE = 'P0001';
    ELSIF v_curr = 2 AND p_est = 2 THEN
      RAISE EXCEPTION 'E-TRANSITION: personal is already Inactivo (I)' USING ERRCODE = 'P0001';
    END IF;

    UPDATE personal SET "PerEstReg" = p_est WHERE "PerCod" = v_cod RETURNING * INTO v_row;
    RETURN v_row;

  ELSE
    RAISE EXCEPTION 'E-INVALID-OP: unknown operation %', op USING ERRCODE = 'P0001';
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION guardar_personal(TEXT, INT, TEXT, TEXT, DATE, INT, INT, INT, TEXT, TEXT, DATE, INT, SMALLINT, TEXT) TO anon, authenticated;

-- set_state_personal must match the new arity (4 extra NULLs before p_est).
CREATE OR REPLACE FUNCTION set_state_personal(p_cod INT, p_est SMALLINT)
RETURNS personal
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT guardar_personal('set_state', p_cod, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, p_est);
$$;
