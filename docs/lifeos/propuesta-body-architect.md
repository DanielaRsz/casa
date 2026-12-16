# LIFE OS — Propuesta: módulo Body Architect

- **Fecha:** 2026-12-10 · **Estado:** propuesta para decidir; nada implementado ni migrado.
- **Fase:** «Fase 5+ — API, IA, eventos y módulos» ([plan.md](plan.md)), hoy sin alcance definido.
- **Reglas que respeta:** D2 (datos personales por integrante), D3 (ningún rol del hogar ni el
  superadministrador ve datos personales), D4 (nada corporal ni médico a la capa gratuita de
  Gemini), D5 (nada remoto sin autorización) y el modelo de la Fase 3 (todo cuelga de `subject_id`).

## 1. Qué existe hoy

**Datos** ([`20261213000000_datos_personales.sql`](../../supabase/migrations/20261213000000_datos_personales.sql)):

- `body_profiles` (PK `subject_id` → `personal_subjects`, *cascade*): `sex`, `age`, `height_cm`,
  `weight_kg`, `build`, `activity`, `goal`. Una fila por sujeto; **el peso se sobrescribe**.
- `person_dietary_shares`: padecimientos, gustos, rechazos y restricciones por sujeto.
- Acceso: RLS de solo lectura con `can_access_subject(subject_id)` (su cuenta o un tutelado vía
  `is_guardian_of`). Escritura solo por la RPC `save_household_members` (*security definer*), que
  reemplaza la lista completa; lectura con `list_household_members`. Cotutela en
  [`20261215000100_tutela_compartida.sql`](../../supabase/migrations/20261215000100_tutela_compartida.sql);
  dependiente sin tutor se elimina (D7, [`20261216000000_dependiente_sin_tutor.sql`](../../supabase/migrations/20261216000000_dependiente_sin_tutor.sql)).

**Cálculos** ([src/modules/household/members.ts](../../src/modules/household/members.ts)):

- `computeTargets`: Mifflin-St Jeor → TMB, factor de actividad → TDEE; objetivo −20 % (bajar
  grasa) / +10 % (subir músculo) solo en adultos; pisos de kcal (1200/1500/1000); proteína por kg
  (peso de referencia IMC 25 si IMC > 30); reparto de grasa por complexión; tope de carbohidratos
  por padecimiento; fibra, agua, IMC y consejos.
- `memberPortions` / `portionFactor`: porción de cada integrante por platillo (`MEAL_SHARE`), usada
  en el menú, la portada, recetas (`recipes/lib/recommend.ts`) y `DayNutrition`.
- `averageTargets`, `REFERENCE_TARGETS`: meta promedio del hogar para el menú.

**Pantallas:** solo `/perfil` ([`src/app/(app)/perfil/page.tsx`](../../src/app/(app)/perfil/page.tsx)):
`ProfileForm` → `MembersEditor` → `MemberCard` + `MemberFields` + `TargetsPanel` (kcal, macros,
IMC, fibra, basal, agua, consejos). Salud: `src/modules/health/` (`HealthConditionsPicker`,
`HealthWarnings`, `HealthRecommendations`). No hay ruta propia de Body Architect.

**En curso (otro trabajo, no se rediseña aquí):** ajuste de calorías regulable en `TargetsPanel`
(superávit/déficit manual en kcal con advertencias si contradice el objetivo). Esta propuesta lo
toma como parte del módulo: la meta efectiva = `computeTargets` + ese ajuste.

**IA** ([src/core/ai/](../../src/core/ai/)): Gemini gratuito; `privacy.ts` bloquea nombres, salud,
restricciones y patrones corporales (edad, cm, IMC, «kcal/día», sexo) antes de enviar;
`modules/profile/ai-context.ts` es la única frontera; cuotas diarias en `quota.ts`
(detección 30, menú 5, receta 60, ajuste 40).

## 2. Alcance propuesto

Convenciones para todo dato nuevo (solo propuesta): tabla `body_*` con `subject_id` →
`personal_subjects` *on delete cascade*, sin `household_id` ni `people.id`; RLS solo `select` con
`can_access_subject`; escritura solo por RPC *security definer* que valida `can_access_subject`;
`anon` sin privilegios; el superadministrador no lee (pruebas en `tests/rls/`, como
`personal-data.test.ts`). Los cotutores ven y editan igual que hoy en `body_profiles`.

### Nivel 1 — MVP: historial y progreso

| Funcionalidad | Valor | Pantalla | Datos nuevos (propuesta) |
|---|---|---|---|
| **Registro de peso** con fecha | Dejar de perder el historial; ver si el plan funciona | Ruta nueva `/cuerpo` (o `/perfil/[sujeto]/cuerpo`), selector de integrante accesible; botón «Registrar peso» | `body_measurements(id, subject_id, measured_on date, weight_kg numeric, note text ≤140, created_by uuid, created_at)`; único `(subject_id, measured_on)` |
| **Peso actual = último registro** | Una sola fuente de verdad | `MemberFields` muestra el peso y enlaza al historial | Al registrar, la RPC actualiza `body_profiles.weight_kg` (opción A de P2) |
| **Meta de peso** | Saber a dónde va | Campo en la ficha de Body Architect | `body_goals(subject_id PK, target_weight_kg, start_weight_kg, start_on, target_on null)` o columnas en `body_profiles` (P3) |
| **Progreso vs objetivo** | Motivación y alerta temprana | Tarjeta: inicial → actual → meta, % avanzado, cambio en 7/30 días (media móvil 7 días) | Ninguno (cálculo puro en `src/modules/body/`) |
| **Gráfica de peso** | Ver tendencia, no el ruido diario | Línea simple (SVG propio, sin librería nueva) con la meta como referencia | Ninguno |
| **Ajuste regulable** (en curso) | Control manual de kcal | `TargetsPanel` | Lo define ese trabajo |

Privacidad MVP: todo es dato personal del sujeto; ni el owner sin tutela ni el superadministrador
lo ven; nada va a la IA. Menores de 18: se registra peso pero **sin meta de bajar peso ni fecha
estimada** (coherente con `computeTargets`, que no aplica déficit), con aviso de consultar al pediatra.

### Nivel 2 — Siguiente: medidas y estimación

| Funcionalidad | Valor | Pantalla | Datos nuevos (propuesta) |
|---|---|---|---|
| **Medidas corporales** (cintura, cadera, pecho, brazo, muslo; % grasa opcional) | Progreso cuando el peso no se mueve (recomposición) | Pestaña «Medidas» en `/cuerpo`, gráfica por medida | Columnas opcionales en `body_measurements` (`waist_cm`, `hip_cm`, …, `body_fat_pct`) o tabla `body_measurement_values(kind, value)` (P5) |
| **Estimación de fecha de meta** | Expectativa realista | «A este ritmo llegas ~marzo»; con ≥3 registros en ≥14 días, por regresión sobre la tendencia; si no, teórica: (TDEE − meta kcal)/7700 kcal/kg | Ninguno |
| **Recalcular metas al cambiar el peso** | Metas al día sin editar a mano | Aviso «Tus metas cambiaron» tras registrar | Ninguno (`computeTargets` ya usa `weight_kg`) |
| **Cintura/altura** como indicador | Mejor que el IMC solo | Tarjeta en `TargetsPanel` | Ninguno |
| **Exportar CSV** del historial propio | Portabilidad, llevarlo al médico | Botón en `/cuerpo` | Ninguno |

### Nivel 3 — Después: entrenamiento, menú e IA

| Funcionalidad | Valor | Pantalla | Datos nuevos (propuesta) |
|---|---|---|---|
| **Entrenamiento** (sesiones: fecha, tipo, minutos, intensidad) | Ajustar el factor de actividad con datos reales | `/cuerpo/entrenamiento` | `body_workouts(id, subject_id, done_on, kind, minutes, intensity, note)`; rutinas/ejercicios detallados quedan fuera |
| **Actividad sugerida** desde el registro | `activity` deja de ser una suposición | Sugerencia «Tu actividad real parece Moderada» (no cambia sola) | Ninguno |
| **Menú y recetas según progreso** | El menú acompaña la meta | Porciones ya usan `memberPortions`; se agrega «proteína faltante» por integrante en `DayNutrition` | Ninguno (la meta efectiva incluye el ajuste regulable) |
| **IA: resumen semanal** | Lectura humana del progreso | Texto en `/cuerpo` | **No** con la capa gratuita (D4). Sin IA: resumen generado por reglas. Con IA solo si se contrata una capa que no entrene con los datos (P9) |
| **Fotos de progreso** | Comparativa visual | — | **Fuera de alcance**: D4 prohíbe fotos corporales a la IA y requieren Storage privado; se descarta salvo decisión explícita |

## 3. Riesgos y contradicciones

1. **`save_household_members` reemplaza todo y escribe `weight_kg`.** Si el historial actualiza
   `body_profiles.weight_kg`, guardar `/perfil` con un peso viejo en el borrador lo pisaría. Hay que
   decidir una fuente de verdad (P2) y, si es el historial, quitar el peso del formulario o
   convertir su edición en «registrar medición».
2. **`computeTargets` corre en el cliente con el borrador** (y el menú lo usa vía
   `memberPortions`). Cambiar la fuente del peso afecta porciones del menú, portada y recetas: hay
   que cubrirlo con pruebas unitarias existentes.
3. **Tutela y menores:** un cotutor ve todo el historial del dependiente, incluido lo que registró
   el otro tutor (`created_by` lo muestra). Registrar el peso de menores es sensible; la propuesta
   evita metas de pérdida en < 18 años.
4. **Dependiente sin tutor (D7):** su historial se borra en cascada. Es lo coherente, pero es
   pérdida de datos irreversible: el aviso de borrado debe mencionar el historial.
5. **«Soy yo» desmarcado:** la RPC actual borra `body_profiles` de la cuenta. ¿Borra también el
   historial? Propuesta: **no** (el historial es del sujeto, no del formulario) — contradice el
   comportamiento actual de «borrar los datos corporales» y debe decidirse (P6).
6. **IA (D4 y `privacy.ts`):** cualquier función de IA con peso, medidas o metas choca con la
   guardia (patrones «kcal/día», cm, edad). No se relaja la guardia; la IA queda fuera del MVP.
7. **Superadministrador:** su vista de solo lectura no debe ganar consultas a `body_*`; las
   pruebas RLS deben incluir el caso «superadmin no lee el historial».
8. **Remoto (T168):** la migración nueva se aplica en remoto solo con autorización (D5) y con datos
   reales: debe ser aditiva (tablas nuevas; ningún cambio destructivo en `body_profiles`).
9. **Edad estática:** `age` es un número, no fecha de nacimiento; en un historial largo la edad
   queda desfasada (P8).
10. **Estimaciones:** la regla de 7700 kcal/kg es aproximada; mostrar siempre como estimación,
    con rango, y nunca como consejo médico.

## 4. Preguntas para decidir

1. **¿Alcance del MVP?** a) solo historial de peso + gráfica; b) a) + meta de peso y progreso;
   c) b) + medidas. **Recomendado: b).**
2. **Fuente de verdad del peso actual:** a) el último registro del historial (la ficha lo muestra
   y lo edita registrando); b) `body_profiles.weight_kg` independiente del historial.
   **Recomendado: a)**, actualizando `weight_kg` desde la RPC del historial.
3. **¿Dónde vive la meta de peso?** a) columnas nuevas en `body_profiles`; b) tabla `body_goals`.
   **Recomendado: a)** (una meta vigente por sujeto; el historial de metas no aporta en el MVP).
4. **¿Ruta del módulo?** a) `/cuerpo` con selector de integrante; b) sección dentro de `/perfil`.
   **Recomendado: a)** y enlace desde cada `MemberCard`.
5. **Medidas (nivel 2):** a) columnas fijas en `body_measurements`; b) tabla clave-valor.
   **Recomendado: a)** (cintura, cadera, pecho, brazo, muslo, % grasa): más simple de validar.
6. **Al desmarcar «Soy yo» o quitar a un integrante:** ¿se borra su historial? **Recomendado:**
   desmarcar «Soy yo» **no** borra el historial de la cuenta; quitar a un dependiente sí (cascada,
   con aviso explícito).
7. **Menores de 18:** a) mismo módulo sin metas de pérdida ni fecha estimada; b) sin registro de
   peso. **Recomendado: a)**, con aviso pediátrico.
8. **¿Cambiar `age` por fecha de nacimiento?** **Recomendado: sí, pero fuera del MVP** (migración
   aditiva `birth_date` opcional; `age` se calcula si existe).
9. **IA en Body Architect:** a) nada; b) solo con proveedor/capa que no entrene con datos;
   c) prompts anonimizados en la capa gratuita. **Recomendado: a) por ahora**; c) contradice D4.
10. **Entrenamiento (nivel 3):** a) registro simple de sesiones; b) rutinas y ejercicios
    detallados; c) no incluir. **Recomendado: a)**, y decidir b) después del MVP.
11. **¿Fotos de progreso?** **Recomendado: no** (D4, Storage privado y riesgo alto).
12. **Unidades:** solo kg/cm o también lb/in. **Recomendado: solo kg/cm** (como hoy).
13. **¿Exportar el historial (CSV)?** **Recomendado: sí, en el nivel 2**, solo del propio sujeto o
    tutelado.
