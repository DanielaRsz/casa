# Body Architect — Ajuste manual de calorías

- **Fecha:** 2026-12-10. Pedido por el responsable del proyecto: superávit o déficit regulable y
  opcional, que muestre los problemas cuando contradiga el objetivo, más mejoras del panel.
- **Estado:** terminado en local. Migración `20261217000000_ajuste_calorias.sql`, pendiente en el
  remoto (se suma a T168).

## 1. Decisiones

| # | Decisión |
|---|---|
| A1 | El ajuste es en **kcal/día sobre el gasto diario** (TDEE), de −1500 a +1500 en pasos de 50. Vacío (`null`) = automático según el objetivo, como antes. |
| A2 | Se guarda **por persona** en `body_profiles.kcal_adjust` (dato personal: mismas reglas de acceso). Se escribe y se lee con `save_household_members` / `list_household_members`; un valor fuera de rango se guarda como `null`. |
| A3 | La meta manual **sustituye** a la automática en todo: panel, porciones del menú y nutrición del día. |
| A4 | Mínimo absoluto de **1000 kcal/día**; con ajuste manual ya no se aplican los pisos automáticos (1200/1500 y basal), pero se avisa. |
| A5 | **Menores de 18:** el ajuste manual no se aplica (se conserva la regla de no aplicar déficits). |
| A6 | El ajuste **no bloquea** metas contradictorias: las permite y muestra advertencias (`alto`, `medio`, `info`). |

## 2. Advertencias (`calorieWarnings` en `src/modules/household/members.ts`)

- Contradicción con el objetivo: superávit con «bajar grasa», déficit con «subir músculo», cambio
  de ±200 kcal o más con «mantener», déficit insignificante con «bajar grasa».
- Super-déficit (≥ 25 % del gasto), ritmo de más del 1 % del peso por semana, meta por debajo del
  gasto basal, por debajo de 1200 (mujer) / 1500 (hombre), mínimo absoluto aplicado.
- Superávit alto (≥ 20 % o ≥ 600 kcal); superávit para músculo con actividad sedentaria.
- IMC: déficit con bajo peso; superávit con IMC ≥ 30.
- Padecimientos con déficit ≥ 20–25 %: diabetes / resistencia a la insulina (hipoglucemias),
  ácido úrico (gota), anemia (hierro), hipotiroidismo.

## 3. Mejoras del panel

- Control «Según objetivo / Manual» con deslizador, botones ±50 y atajos (déficit suave, moderado,
  agresivo; superávit suave, moderado).
- Gasto, meta y cambio de peso por semana, al mes y a 3 meses (7700 kcal ≈ 1 kg).
- El panel de metas muestra el déficit o superávit en kcal y en % del gasto, y si la meta es manual
  (con la automática de referencia). La tarjeta del integrante marca «manual» y «⚠ Revisa su meta»
  cuando hay una advertencia alta.

## 4. Pruebas

- `tests/unit/calorie-adjust.test.ts` (cálculo, advertencias, menores, esquema).
- `tests/rls/personal-data.test.ts`: guardado y lectura de `kcalAdjust`, y fuera de rango → `null`.
