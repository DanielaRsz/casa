/**
 * Perfil del hogar en el panel (FR-026). Desde la Fase 4 de LIFE OS, el superadministrador no lee
 * `preference_profiles` (presupuesto, gustos y restricciones del hogar) ni, desde la Fase 3, los
 * datos personales de los integrantes: administrar la plataforma no da acceso a ellos (D3).
 */
export function ReadOnlyProfile() {
  return (
    <p className="text-sm text-neutral-600">
      Privado: el perfil del hogar y los datos de sus integrantes solo los ven las cuentas del hogar.
    </p>
  );
}
