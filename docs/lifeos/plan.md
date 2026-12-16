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
| 5+ | API, IA, eventos y módulos | En curso. Terminado en local el 2026-12-10: ajuste manual de calorías ([ajuste-calorias.md](ajuste-calorias.md)), Body Architect nivel 1 ([body-architect.md](body-architect.md)) y SmartWardrobe nivel 1 ([smartwardrobe.md](smartwardrobe.md)), por decisión D8. Migraciones 20261217000000, 20261218000000 y 20261218000100 pendientes en el remoto |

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
- **Decisión del 2026-12-10 (D8):** el responsable delegó en Claude las decisiones de diseño de
  los módulos Body Architect y SmartWardrobe. Se aceptan **todas las opciones recomendadas** de
  [propuesta-body-architect.md §4](propuesta-body-architect.md) y
  [propuesta-smartwardrobe.md §5](propuesta-smartwardrobe.md), con un cambio: SmartWardrobe se
  construye ya en local, sin esperar a T168. Se construye solo el **Nivel 1 (MVP)** de cada
  módulo, en paralelo, en local y sin publicar. Migraciones: Body Architect
  `20261218000000_*`, SmartWardrobe `20261218000100_*`.
  - Body Architect MVP: `/cuerpo` con selector de integrante, historial de peso (el último
    registro es el peso vigente y actualiza `body_profiles.weight_kg`), una meta de peso vigente
    en `body_profiles`, progreso y gráfica; menores sin metas de pérdida; sin IA ni fotos; kg/cm;
    desmarcar «Soy yo» no borra el historial, quitar a un dependiente sí (con aviso).
  - SmartWardrobe MVP: `/ropa` con entrada desde Perfil, prendas por sujeto con foto opcional en
    bucket privado `wardrobe` (URL firmadas de 1 h), catálogos cerrados, RLS directa con
    `can_access_subject`, solo propio y tutelados, sin IA (D4 sin cambios), borrado de fotos al
    borrar prenda/dependiente/cuenta, límite de 300 prendas activas por sujeto.
- **Decisión del 2026-12-10 (D9): registro público.** A pedido del responsable se agrega
  `/registro` (enlace «Regístrate» en `/login`). **Reemplaza** la regla de la spec 001
  («No existe el registro público», FR-001 y fuera de alcance); el superadministrador sigue
  pudiendo crear cuentas. Detalles:
  - `signUp` de Supabase Auth; el trigger `on_auth_user_created` da la misma identidad (cuenta,
    sujeto, hogar propio). Sin contraseña temporal: `must_change_password = false`.
  - El interruptor es `enable_signup` de Supabase: activado en local (`supabase/config.jsonc`);
    en el remoto sigue apagado hasta activarlo en el panel (parte de T168).
  - Si Supabase exige confirmar el correo, la app muestra «Revisa tu correo» y el enlace vuelve
    por `/auth/confirmar`. Recomendado al publicar: confirmación activada + SMTP propio
    (el SMTP por defecto de Supabase permite muy pocos correos por hora) y CAPTCHA.
  - Riesgo aceptado: cada cuenta nueva consume la cuota gratuita de Gemini (los límites diarios
    son por usuario, no globales).
  - Pruebas: `tests/unit/auth-schemas.test.ts` (SignUpSchema) y `tests/rls/signup.test.ts`.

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

- **T168** (despliegue en Vercel y migraciones en el Supabase remoto): **migraciones aplicadas en
  el remoto el 2026-12-10** (las diez; verificación completa en `ok`, sin pérdida de datos). Falta
  desplegar la app en Vercel. Procedimiento: [t168-despliegue.md](t168-despliegue.md).
- **T169** (validación en iPhone real): la hace el responsable del proyecto.
