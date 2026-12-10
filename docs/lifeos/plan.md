# LIFE OS — Plan por fases

- **Registrado:** 2026-12-09, a partir de la planificación acordada con el responsable del
  proyecto. El ADR-0001 que citan otros documentos no está en el repositorio; desde esta fecha,
  este archivo es la referencia de la secuencia y del alcance de cada fase.
- **Regla:** la secuencia no se cambia ni se adelanta trabajo de una fase posterior sin una
  decisión explícita registrada aquí.

## Secuencia

| Fase | Alcance | Estado |
|---|---|---|
| 0 | Línea base, seguridad y privacidad de la IA | ✅ Terminada ([fase-0-linea-base.md](fase-0-linea-base.md)) |
| 1 | Reestructuración del código en `src/core/` y `src/modules/`, sin cambios funcionales | ✅ Terminada |
| 2 | Identidad y estructura multiusuario | ✅ Revisada, con integridad corregida, y terminada en local (2026-12-09); falta aplicarla en el remoto (T168). Pendientes previos a la Fase 5 en [fase-2-identidad.md §6.7](fase-2-identidad.md) |
| 3 | Separación de datos personales | ✅ Terminada en local (2026-12-09): Body Architect y alimentación ([fase-3-datos-personales.md](fase-3-datos-personales.md)). SmartWardrobe sin datos que separar; falta aplicarla en el remoto (T168) |
| 4 | Seguridad multiusuario: RLS, FKs, RPC y `household_id` explícito | ✅ Terminada en local (2026-12-09) ([fase-4-hogar-compartido.md](fase-4-hogar-compartido.md)); falta aplicarla en el remoto (T168) |
| 5 | Compartición: invitaciones, membresías, propiedad, hogar activo y tutela compartida | ✅ Compartición terminada en local (2026-12-09) ([fase-5-comparticion.md](fase-5-comparticion.md)); falta aplicarla en el remoto (T168) |
| 5+ | API, IA, eventos y módulos | Pendiente |

### Fase 2 — Identidad y estructura multiusuario

Tablas y relaciones:
- `households`
- `household_users`
- `people`
- `personal_subjects`
- relaciones de tutores y representados (*guardians*), en la tabla `subject_guardians`

### Fase 3 — Separación de datos personales

- Datos personales de Body Architect (`body_*`).
- Datos personales de SmartWardrobe (`wardrobe_*`).
- Datos personales de alimentación (`person_dietary_shares`).
- Decisiones del 2026-12-09: acceso del tutor, «Soy yo», perfil alimentario y eliminación de
  dependientes huérfanos ([fase-3-datos-personales.md §1](fase-3-datos-personales.md)).

### Fase 4 — Seguridad multiusuario

- Políticas RLS, llaves foráneas y RPC para el modelo multiusuario.
- `household_id` explícito en las tablas domésticas.
- Decisión del 2026-12-09: los datos domésticos son del hogar (se borran con él); `user_id` queda
  como autor ([fase-4-hogar-compartido.md §1](fase-4-hogar-compartido.md)).

### Fase 5 — Compartición

- Invitaciones por correo, aceptación, membresías (salir, quitar), hogar activo y nombre del hogar.
- Decisiones del 2026-12-09 ([fase-5-comparticion.md §1](fase-5-comparticion.md)):
  - **Transferencia obligatoria de propiedad:** un owner no sale ni elimina su cuenta mientras sea
    el último owner; antes transfiere la propiedad a otra cuenta del hogar, de forma explícita,
    transaccional, conservando los datos domésticos y sin dar acceso a datos personales. Siempre hay
    al menos un owner en un hogar activo.
  - El tutor no sale del hogar mientras tutele a dependientes de él.
  - Varios tutores por invitación aceptada; quitar al dependiente de la lista propia solo deja la
    tutela propia.
  - Los hogares tienen nombre opcional, que edita el owner.

### Fase 5 en adelante

- API, IA, eventos y módulos.

## Decisiones aceptadas (aplican a todas las fases)

| ID | Decisión |
|---|---|
| D1 | Los **datos domésticos** (alacena, precios, menús, compras, recetario) son **compartidos** por el hogar. |
| D2 | Los **datos personales** son **independientes por integrante**. |
| D3 | **Ningún rol administrativo del hogar** obtiene acceso automático a datos personales. |
| D4 | **A10** (ADR-0001, revisión 2): no se envía a la capa gratuita de Gemini información médica, fotografías corporales ni de ropa. Se suma al principio III de la constitución (sin datos personales identificables). |
| D5 | Ninguna operación destructiva, irreversible o sobre servicios remotos (incluido el despliegue, T168) se ejecuta sin autorización explícita. |
| D6 | Un hogar con cuentas **siempre tiene al menos un owner**. La propiedad solo cambia por transferencia explícita del owner actual, y ser owner no da acceso a datos personales (D3). Fase 5, 2026-12-09 |
| D7 | Un dependiente al que no le queda **ningún tutor** se elimina con sus datos (también al eliminar la cuenta de su único tutor). En hogares compartidos, el menú solo considera los integrantes de quien lo genera y se **avisa** de ello. 2026-12-10 |

## Pendientes fuera de las fases

- **T168** (despliegue en Vercel y migraciones en el Supabase remoto): en espera de
  autorización expresa. El proyecto remoto no tiene aplicadas `20261208…_nutricion` ni
  `20261211…_recetario` (verificado el 2026-12-09, solo lectura), ni las tres de la Fase 2, ni
  `20261213…_datos_personales` (Fase 3), `20261214…_hogar_compartido` (Fase 4),
  `20261215000000_comparticion`, `20261215000100_tutela_compartida` ni
  `20261216000000_dependiente_sin_tutor` (Fase 5): diez en total.
  Procedimiento preparado y ensayado en una base desechable con las diez (2026-12-10), sin
  ejecutar; falta la autorización y la contraseña de la base:
  [t168-despliegue.md](t168-despliegue.md).
- **T169** (validación en iPhone real): la hace el responsable del proyecto.
