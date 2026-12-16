# Feature Specification: CasaWeb v1.0 — Alacena inteligente y menú quincenal

**Feature Branch**: `001-casaweb-meal-planner`

**Created**: 2026-12-04

**Status**: Draft

**Input**: User description: "CasaWeb v1.0 — evitar desperdicio de comida, gasto excesivo y el
bloqueo de pensar qué cocinar: fotos de alacena/tickets → menú quincenal en MXN adaptado a gustos y
presupuesto, priorizando lo que ya hay en casa." (especificación completa del usuario, ampliada con
4 rondas de preguntas y respuestas, 2026-12-04)

## Objetivo y contexto

Evitar el desperdicio de comida, el gasto excesivo en el supermercado y el bloqueo mental de
pensar qué cocinar cada día. El usuario toma fotos rápidas de su refrigerador, su alacena o sus
tickets de compra, y obtiene un menú de 15 días adaptado a sus gustos y a su presupuesto en pesos
mexicanos (MXN), que aprovecha primero lo que ya tiene en casa y lo que está por caducar.

**Actores**

- **Usuario**: la persona del hogar que cocina o planifica las comidas. Sabe usar el celular y
  tomar fotos, pero no tiene conocimientos técnicos ni quiere capturar inventarios largos a mano.
- **Superadministrador**: crea y gestiona las cuentas de los usuarios. También puede consultar,
  en solo lectura, los datos de cualquier usuario.
- **Miembros del hogar** (indirectos): comen los platillos del menú sin entrar a la app.

## Clarifications

### Session 2026-12-04

- Q: ¿RN2 impide guardar un precio real corregido que haga superar el presupuesto? → A: No. La
  app nunca genera ni sugiere opciones que superen el presupuesto. Si el usuario corrige a mano un
  precio real hacia arriba, el precio se guarda y se muestra una alerta con el excedente y la
  opción de reemplazar platillos.
- Q: ¿El recorte manual del ticket antes de enviarlo a la IA es un requisito formal? → A: Sí. Es
  obligatorio para proteger datos personales.
- Q: ¿Qué puede leer el superadministrador y puede generar pasos de recetas ajenas? → A: Lee
  perfil, alacena, precios recordados, menús, listas de compras, recetas y cuentas. Nunca genera
  pasos de preparación de otro usuario; ve el aviso «Pasos aún no generados por el usuario».
- Q: ¿Qué contiene la barra inferior y qué la cabecera? → A: La barra tiene 4 pestañas fijas
  (Alacena, Menú, Recetas, Perfil). La cabecera solo tiene el acceso al panel de superadministrador
  (si aplica) y Cerrar sesión.
- Q: ¿Desde cuántos días antes se considera que un producto está «por caducar»? → A: 3 días o
  menos, en toda la especificación.
- Q: ¿Cuál es el tiempo máximo aceptable para generar el menú? → A: Menos de 90 segundos en el
  peor caso (con reintentos de ajuste presupuestal), mostrando progreso claro en pantalla.
- Q: ¿Qué anchos de pantalla móvil se soportan? → A: De 375 px a 430 px (incluye iPhone SE y
  mini), sin desbordes horizontales.

### Session 2026-12-04 (tras `/speckit-analyze`)

- Q: ¿Dónde quedan Compras y Capturar? → A: Compras es un selector superior «Platillos |
  Compras» dentro de la pestaña Menú. Capturar es el botón principal de la pestaña Alacena.
- Q: ¿Exige RN1 que los 45 platillos usen la alacena? → A: No. La precedencia es estricta: RN3 >
  RN2 > RN1. El menú aprovecha primero cada producto utilizable de la alacena (al menos una vez)
  antes de recurrir a compras nuevas, sin exigir que todos los platillos usen la alacena.
- Q: ¿Cuándo se avisa que el presupuesto es ajustado (CL3)? → A: Cuando el total de la lista es
  igual o mayor que el 90 % del presupuesto (sin superarlo).
- Q: ¿Cuáles son los límites diarios de IA por usuario y cuándo se descuentan? → A: Detección 30,
  menú 5, receta 60 y ajuste 40 por día (reinicio a medianoche de la Ciudad de México). Un menú
  solo descuenta cuota cuando se genera con éxito; no la descuenta si falla, incluido
  `PRESUPUESTO_INSUFICIENTE`.
- Q: ¿Cómo se marcan los renglones de ticket que no se reconocieron (CL5)? → A: Cada producto
  detectado trae una marca de «dudoso» y se muestra con la insignia «Revisar».
- Q: ¿Qué pasa si RN1 no se puede cumplir por completo? → A: El menú se guarda y se avisa «No
  pudimos aprovechar: X, Y». (Aprobado por el usuario.)
- Q: ¿Detección, recetas y ajustes también descuentan solo si tienen éxito? → A: No; descuentan
  al llamar a la IA. Solo el menú descuenta únicamente cuando se crea. (Aprobado.)
- Q: ¿Qué ve el usuario si se agota el plazo de 80 s sin respuesta de la IA? → A: El error
  `IA_NO_DISPONIBLE`, sin un código nuevo. (Aprobado.)
- Q: ¿Cómo se verifica en WebKit? → A: Abriendo la app con Playwright WebKit con emulación de
  iPhone, sin escribir pruebas E2E. (Aprobado.)
- Los puntos abiertos de los checklists se aceptan para v1 o quedan fuera de alcance por
  decisión del usuario.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Acceso administrado a la app (Priority: P1)

No existe el registro público. **(Reemplazado el 2026-12-10 por la decisión D9 de docs/lifeos/plan.md: hay registro en /registro.)** El superadministrador crea la cuenta de cada usuario desde el
apartado "Usuarios", con un correo y una contraseña temporal, y le entrega esas credenciales por
fuera de la app. En su primer inicio de sesión, el usuario debe crear su propia contraseña. Desde
ese mismo apartado, el superadministrador puede desactivar, reactivar, restablecer la contraseña
o eliminar una cuenta.

**Why this priority**: sin acceso controlado no se puede usar ninguna otra función, y protege
los datos privados del hogar.

**Independent Test**: el superadministrador crea una cuenta, el usuario inicia sesión con la
contraseña temporal, la cambia y llega a la pantalla principal.

**Acceptance Scenarios**:

1. **Given** un superadministrador con sesión iniciada, **When** crea un usuario con correo y
   contraseña temporal, **Then** el usuario aparece en la lista con estado "Activo".
2. **Given** un usuario con contraseña temporal, **When** inicia sesión por primera vez,
   **Then** debe crear una contraseña nueva antes de acceder a cualquier otra pantalla.
3. **Given** un usuario desactivado, **When** intenta iniciar sesión, **Then** se le niega el
   acceso con un mensaje en español, y sus datos se conservan.
4. **Given** un superadministrador, **When** elimina un usuario y confirma la acción, **Then** la
   cuenta y todos sus datos se borran de forma permanente.
5. **Given** un usuario sin rol de superadministrador, **When** intenta abrir el apartado
   "Usuarios", **Then** no puede ver ni usar ese apartado.

---

### User Story 2 - Registrar la alacena con fotos de productos y tickets (Priority: P1)

El usuario toma una o varias fotos de su refrigerador, su alacena o un ticket de compra. Si es un
ticket, antes de enviarlo debe recortar la foto para dejar solo los productos y precios. El
sistema detecta los productos y sus cantidades aproximadas y, si es un ticket, también sus
precios. El usuario revisa una sola lista combinada y editable, sin productos repetidos, en la que
puede agregar, corregir o eliminar productos y ajustar su fecha de caducidad antes de confirmar.
Al confirmar, los productos se guardan en su alacena virtual.

**Why this priority**: el inventario es la base de las reglas "usar primero lo que hay" y
"reducir el desperdicio".

**Independent Test**: con una foto clara de 3 productos, el usuario ve los 3 detectados, corrige
uno y los guarda. Después aparecen en la alacena.

**Acceptance Scenarios**:

1. **Given** una foto clara con leche, huevos y tomates, **When** el usuario la sube, **Then**
   se muestran los 3 productos detectados en una lista editable antes de guardarlos (CA1).
2. **Given** 3 fotos tomadas en la misma captura, **When** termina la detección, **Then** se
   muestra una sola lista combinada en la que cada producto aparece una vez, con su cantidad
   sumada.
3. **Given** la foto de un ticket legible, **When** se procesa, **Then** se listan los productos
   comprados con sus precios, y al confirmar se agregan a la alacena y su precio pasa a ser el
   precio recordado de ese producto.
4. **Given** la lista de revisión, **When** el usuario agrega un producto a mano, cambia una
   cantidad o elimina un renglón, **Then** solo se guarda lo que quedó en la lista al confirmar.
5. **Given** un producto detectado, **When** se muestra en la lista, **Then** trae una fecha de
   caducidad sugerida que el usuario puede cambiar o dejar en blanco.
6. **Given** la alacena, **When** el usuario entra a verla, **Then** puede editar o eliminar
   productos y agregar productos a mano sin tomar fotos.
7. **Given** la foto de un ticket, **When** el usuario intenta enviarla sin recortarla, **Then**
   la app no la envía y le pide encuadrar solo la zona de productos y precios, dejando fuera los
   datos de tarjeta, RFC o nombres.

---

### User Story 3 - Configurar el perfil de preferencias (Priority: P1)

El usuario configura sus platillos favoritos de referencia, los ingredientes que no le gustan,
sus alergias y restricciones, su presupuesto quincenal en MXN y el número de personas del hogar.

**Why this priority**: sin presupuesto, restricciones y número de personas no se puede generar un
menú válido.

**Independent Test**: el usuario guarda un perfil, recarga la página y sus datos siguen ahí.

**Acceptance Scenarios**:

1. **Given** un usuario nuevo, **When** intenta generar un menú sin presupuesto ni número de
   personas, **Then** la app le pide completar esos datos primero.
2. **Given** un perfil guardado, **When** el usuario lo edita, **Then** los cambios se aplican
   a los menús que se generen después.
3. **Given** el campo de presupuesto, **When** el usuario escribe un valor no positivo o que no es
   un número, **Then** la app muestra un error en español y no lo guarda.

---

### User Story 4 - Generar el menú de 15 días y la lista de compras (Priority: P1)

El usuario elige la fecha de inicio (por ejemplo, su día de pago) y genera un menú de 15 días con
desayuno, comida y cena (45 platillos). El menú usa primero lo que hay en la alacena, sobre todo
lo que está por caducar, y puede planear porciones dobles para que una comida se aproveche como
sobrante en otra. Junto con el menú se genera la lista de compras con los ingredientes que faltan
y su costo total estimado, que nunca supera el presupuesto.

**Why this priority**: es el valor central de la app, porque resuelve qué cocinar y qué comprar.

**Independent Test**: con un presupuesto de $1,500 MXN se generan los 15 días completos y una
lista de compras cuyo total no rebasa los $1,500 MXN (CA3).

**Acceptance Scenarios**:

1. **Given** una alacena con pechuga de pollo y arroz, **When** se genera el menú, **Then** el
   pollo y el arroz se usan al menos una vez cada uno en el menú, sin que todos los platillos
   tengan que usarlos (RN1).
2. **Given** un presupuesto de $2,000 MXN, **When** se genera el menú, **Then** el total estimado
   de la lista de compras es menor o igual a $2,000 MXN (RN2).
3. **Given** un perfil marcado "sin mariscos", **When** se genera el menú, **Then** ningún
   platillo contiene camarón, pescado ni otros mariscos (RN3).
4. **Given** un tomate «por caducar» (caduca en 3 días o menos), **When** se genera el menú,
   **Then** el tomate se usa en algún platillo anterior a su fecha de caducidad.
5. **Given** un menú generado, **When** el usuario abre un platillo, **Then** se muestra su
   receta completa (ingredientes y pasos), que queda guardada para las siguientes consultas.
6. **Given** un presupuesto de $1,500 y una lista de $1,400 (93 %), **When** se genera el menú,
   **Then** se muestra el aviso de presupuesto ajustado (CL3).

---

### User Story 5 - Ajustar y usar el menú durante la quincena (Priority: P2)

Durante la quincena, el usuario puede:
- reemplazar un platillo o sustituir un ingrediente de un platillo;
- regenerar el menú completo;
- marcar como compradas las cosas de la lista de compras en el supermercado, que así pasan a la
  alacena;
- marcar un platillo como "Ya lo cociné", lo que descuenta sus ingredientes de la alacena;
- consultar los menús de quincenas anteriores.

**Why this priority**: mantiene el menú y la alacena al día sin capturar nada a mano, pero el
menú ya es útil sin esto.

**Independent Test**: el usuario reemplaza un platillo y ve que la lista de compras y el costo se
recalculan. Después marca otro platillo como cocinado y comprueba que la alacena bajó.

**Acceptance Scenarios**:

1. **Given** un menú activo, **When** el usuario reemplaza un platillo, **Then** solo cambia ese
   platillo, se recalculan la lista de compras y el total, y se siguen cumpliendo RN1, RN2 y RN3.
2. **Given** un platillo, **When** el usuario sustituye uno de sus ingredientes, **Then** se
   recalculan el costo y la lista de compras. Si la sustitución dejaría el total por encima del
   presupuesto, la app lo avisa y no la aplica.
3. **Given** un menú activo, **When** el usuario lo regenera y confirma, **Then** el menú
   anterior se reemplaza por uno nuevo.
4. **Given** la lista de compras, **When** el usuario marca un producto como comprado, **Then**
   el producto se agrega a la alacena con su cantidad.
5. **Given** un platillo del menú, **When** el usuario pulsa "Ya lo cociné", **Then** sus
   ingredientes se descuentan de la alacena, sin bajar ninguna cantidad de cero.
6. **Given** que se generó un menú nuevo, **When** el usuario abre el historial, **Then** puede
   consultar en solo lectura los menús de quincenas anteriores.
7. **Given** una lista de compras de $1,450 con un presupuesto de $1,500, **When** el usuario
   corrige a mano un precio y el total sube a $1,580, **Then** el precio real se guarda y se
   muestra la alerta «Tu lista supera el presupuesto por $80.00», con la opción de reemplazar
   platillos.
8. **Given** un menú activo, **When** el usuario ve la lista de compras, **Then** cada
   ingrediente muestra su cantidad para el número de personas del perfil y su precio estimado,
   que puede corregir, y la app recuerda la corrección para futuras listas. *(Movido desde US4
   tras `/speckit-analyze`.)*

---

### User Story 6 - Recetario personal (Priority: P2)

El usuario guarda en "Recetas Guardadas" los platillos generados que más le gustaron, para
volver a prepararlos, y puede eliminarlos cuando quiera.

**Why this priority**: aporta valor a largo plazo, pero no es necesario para el primer uso.

**Independent Test**: el usuario guarda una receta, recarga la página y la receta sigue en
"Recetas Guardadas" (CA4).

**Acceptance Scenarios**:

1. **Given** un platillo del menú, **When** el usuario pulsa "Guardar receta", **Then** aparece
   de inmediato en "Recetas Guardadas" y sigue ahí al recargar la página.
2. **Given** una receta guardada, **When** el usuario la elimina, **Then** desaparece del
   recetario, pero no del menú en el que aparece.
3. **Given** que el menú de origen se regeneró o pasó al historial, **When** el usuario abre una
   receta guardada, **Then** sigue viendo la receta completa.

---

### Edge Cases

- **CL1 – Foto borrosa o sin alimentos**: el sistema avisa amablemente que no detectó productos
  claros y ofrece volver a tomar la foto o agregar los productos a mano.
- **CL2 – Alacena vacía**: el sistema genera el menú con una lista de compras completa que se
  ajusta al presupuesto.
- **CL3 – Presupuesto ajustado**: el sistema prioriza recetas económicas de alto rendimiento
  (legumbres, huevo, pastas, verduras de temporada), sustituye por sí solo ingredientes caros por
  alternativas más baratas y avisa que el presupuesto es ajustado. El presupuesto se considera
  ajustado cuando el total de la lista es igual o mayor que el 90 % del presupuesto (FR-032).
- **CL4 – Presupuesto insuficiente**: si ni con sustituciones alcanza para los 15 días, el
  sistema no genera el menú y muestra cuánto falta aproximadamente, con sugerencias (subir el
  presupuesto o agregar productos a la alacena). Nunca presenta un menú que rompa RN2.
- **CL5 – Ticket ilegible o parcial**: el sistema muestra lo que sí pudo leer, marca como
  dudosos (insignia «Revisar») los renglones que no reconoció con claridad y permite
  completarlos a mano.
- **CL6 – Producto sin precio conocido**: se usa una estimación, marcada visualmente como
  "estimado".
- **CL7 – Producto caducado**: no se usa en el menú y se muestra destacado en la alacena para que
  el usuario decida qué hacer con él.
- **CL8 – "Ya lo cociné" con ingredientes faltantes**: las cantidades se descuentan solo hasta
  cero, sin valores negativos.
- **CL9 – Servicio de IA no disponible o cuota agotada**: el sistema muestra un mensaje claro en
  español, conserva lo que ya estaba capturado y permite reintentar más tarde.
- **CL10 – Usuario desactivado o eliminado con sesión abierta**: pierde el acceso en su
  siguiente acción.

## Requirements *(mandatory)*

### Functional Requirements

**Acceso y usuarios**

- **FR-001**: El sistema MUST requerir inicio de sesión con correo y contraseña para todas las
  pantallas. No existe registro público.
- **FR-002**: El superadministrador MUST poder crear usuarios (correo + contraseña temporal),
  desactivarlos, reactivarlos, restablecer su contraseña temporal y eliminarlos. Eliminar un
  usuario requiere confirmación y borra todos sus datos.
- **FR-003**: El sistema MUST obligar a cambiar la contraseña temporal en el primer inicio de
  sesión, y después de cada restablecimiento.
- **FR-004**: Los usuarios MUST poder cambiar su contraseña desde su perfil.
- **FR-005**: Solo el superadministrador MUST ver el apartado "Usuarios".

**Alacena**

- **FR-006**: Los usuarios MUST poder capturar una o varias fotos desde la cámara, o subir
  imágenes, de productos o de tickets de compra.
- **FR-007**: El sistema MUST detectar en las fotos los nombres de los productos, sus cantidades
  aproximadas con unidad y, en los tickets, sus precios. Cada producto detectado MUST indicar si
  es dudoso (lectura poco clara), para que el usuario lo revise (CL5).
- **FR-008**: El sistema MUST mostrar lo detectado en una lista editable y combinada, sin
  productos repetidos, antes de guardar nada. En esa lista se pueden agregar, modificar y
  eliminar productos y ajustar su fecha de caducidad.
- **FR-009**: El sistema MUST sugerir una fecha de caducidad estimada para cada producto
  detectado. El usuario puede cambiarla o dejarla vacía.
- **FR-010**: Los usuarios MUST poder ver, agregar a mano, editar y eliminar productos de su
  alacena en cualquier momento.
- **FR-011**: El sistema MUST NOT conservar datos personales que aparezcan en los tickets o en las
  fotos (por ejemplo, datos de tarjetas, nombres o direcciones).
- **FR-029**: Antes de enviar a la detección la foto de un ticket, el sistema MUST exigir un
  recorte manual que deje solo la zona de productos y precios. Sin recorte no se envía la foto.

**Perfil y precios**

- **FR-012**: Los usuarios MUST poder configurar y editar sus platillos favoritos de referencia,
  sus ingredientes rechazados, sus alergias o restricciones, su presupuesto quincenal en MXN
  (mayor que 0 y como máximo $100,000) y el número de personas del hogar (de 1 a 8).
- **FR-013**: El sistema MUST mantener un precio recordado por producto para cada usuario. El
  precio más reciente, sea de un ticket o de una corrección manual, reemplaza la estimación.
  Los precios estimados se muestran marcados como "estimado".

**Menú y lista de compras**

- **FR-014**: Los usuarios MUST poder generar un menú de 15 días consecutivos (desayuno, comida y
  cena) a partir de la fecha de inicio que elijan. Por defecto, empieza hoy.
- **FR-015**: El menú MUST cumplir RN1, RN2 y RN3, usar cada producto «por caducar» (fecha de
  caducidad dentro de los próximos 3 días o menos) en un platillo anterior a esa fecha, y
  calcular las porciones según el número de personas del hogar.
- **FR-016**: El menú MAY planear porciones dobles para aprovechar sobrantes en otra comida, y
  cuando lo haga MUST indicarlo en ambos platillos: «Porción doble» en el platillo de origen y
  «Sobrante de …» en el que lo aprovecha.
- **FR-017**: El sistema MUST mostrar cada platillo con su nombre, sus ingredientes y su costo
  estimado, y MUST generar los pasos de preparación solo la primera vez que el usuario abre la
  receta, y conservarlos.
- **FR-018**: El sistema MUST generar una lista de compras con los ingredientes faltantes, sus
  cantidades, su precio estimado y el total en MXN. Los precios se pueden corregir, y la
  corrección actualiza el total.
- **FR-031**: Si una corrección manual de precio hace que el total supere el presupuesto, el
  sistema MUST guardar el precio real y mostrar una alerta con el excedente exacto en MXN y la
  opción de reemplazar platillos (ver RN2).
- **FR-019**: Ante un presupuesto ajustado, el sistema MUST intentar primero sustituir
  ingredientes por alternativas más baratas. Si aun así no alcanza, MUST NOT generar el menú y
  MUST informar cuánto falta aproximadamente (CL4).
- **FR-032**: Cuando el total de la lista de compras sea igual o mayor que el 90 % del
  presupuesto sin superarlo, el sistema MUST mostrar el aviso «Tu presupuesto es ajustado» junto
  al total (CL3).
- **FR-020**: Los usuarios MUST poder reemplazar un platillo, sustituir un ingrediente de un
  platillo y regenerar el menú completo. Tras cada cambio se recalculan la lista y el total, y se
  siguen cumpliendo RN1, RN2 y RN3.
- **FR-021**: Los usuarios MUST poder marcar productos de la lista de compras como comprados, lo
  que los agrega a la alacena.
- **FR-022**: Los usuarios MUST poder marcar un platillo como "Ya lo cociné", lo que descuenta sus
  ingredientes de la alacena sin bajar de cero.
- **FR-023**: El sistema MUST mantener un solo menú activo por usuario y un historial de solo
  lectura con los menús anteriores.

**Recetario**

- **FR-024**: Los usuarios MUST poder guardar cualquier platillo del menú en "Recetas Guardadas",
  con su receta completa, y eliminarlo cuando quieran. Una receta guardada no depende del menú
  del que salió.

**Privacidad y experiencia**

- **FR-025**: Cada usuario MUST ver y editar únicamente su propia alacena, perfil, precios, menús
  y recetario (RN4).
- **FR-026**: El superadministrador MUST poder consultar en solo lectura el perfil, la alacena,
  los precios recordados, los menús (activo e historial), las listas de compras, las recetas
  guardadas y la cuenta (correo, rol y estado) de cualquier usuario. No puede modificar nada de
  eso ni provocar escrituras indirectas.
- **FR-030**: El superadministrador MUST NOT provocar la generación de pasos de preparación en
  platillos de otro usuario, para no escribir datos ajenos ni gastar cuota ajena. Si el platillo
  no tiene pasos, se muestra «Pasos aún no generados por el usuario».
- **FR-027**: La navegación principal MUST ser una barra inferior pensada para el pulgar, con 4
  pestañas fijas en este orden: **Alacena, Menú, Recetas y Perfil**.
  - Compras es una sección dentro de Menú.
  - Capturar es la acción principal dentro de Alacena.
  - La cabecera solo contiene el acceso al panel de superadministrador (visible solo para ese
    rol) y «Cerrar sesión».
  - No debe haber desbordes horizontales de página en anchos de 375 px a 430 px ni en
    computadora (CA2).
- **FR-028**: Todo proceso que tarde MUST mostrar un estado de carga, y todo error MUST mostrar un
  mensaje claro en español con una acción posible (reintentar, corregir o volver).
- **FR-033**: El sistema MUST limitar el uso diario de IA por usuario (detección 30, menú 5,
  receta 60 y ajuste 40; reinicio a medianoche de la Ciudad de México) y, al alcanzarse un
  límite, MUST mostrar «Llegaste al límite diario de [tipo]. Vuelve mañana.». Una generación de
  menú solo descuenta cuota cuando crea el menú; si falla (incluido `PRESUPUESTO_INSUFICIENTE`,
  errores de IA o tiempo agotado), no descuenta.

### Business Rules

- **Precedencia estricta**: RN3 > RN2 > RN1. Si cumplir una regla obligaría a romper otra de
  mayor precedencia, gana la de mayor precedencia.
- **RN1 – Prioridad de inventario**: si la alacena tiene productos utilizables (no caducados y
  no bloqueados por RN3), el menú aprovecha cada uno al menos una vez antes de recurrir a
  compras nuevas, y los productos «por caducar» se usan antes de su fecha (FR-015). No se exige
  que los 45 platillos usen la alacena. Si tras los intentos de ajuste algún producto no puede
  usarse sin romper RN3 o RN2, el menú se guarda y se avisa al usuario qué productos no se
  usaron. Ejemplo: si hay pollo y arroz, el menú usa pollo y arroz antes de sugerir cortes de
  res que no se tienen.
- **RN2 – Tope de presupuesto**: la app **nunca genera ni sugiere** un menú, un reemplazo o una
  sustitución cuya lista de compras supere el presupuesto quincenal. Los productos de la alacena
  no cuentan en ese total. Ejemplo: con $2,000 MXN, la lista generada suma $2,000 MXN o menos.
  - **Excepción**: si el usuario corrige a mano un precio real hacia arriba, el precio se guarda
    aunque el total supere el presupuesto, y se muestra una alerta con el excedente y la opción
    de reemplazar platillos (FR-031).
- **RN3 – Restricciones estrictas**: ningún platillo contiene ingredientes marcados como alergia
  o rechazados, tampoco después de una sustitución. Ejemplo: "sin mariscos" excluye camarón y
  pescado.
- **RN4 – Aislamiento de datos**: un usuario solo ve y edita sus propios datos. La única
  excepción es la consulta en solo lectura del superadministrador (FR-026).

### Key Entities

- **Usuario**: una cuenta con correo, rol (usuario o superadministrador), estado (activo o
  inactivo) y la indicación de si debe cambiar su contraseña.
- **Perfil de preferencias**: los favoritos, los rechazos, las alergias o restricciones, el
  presupuesto quincenal en MXN y el número de personas. Hay uno por usuario.
- **Producto de alacena**: un producto con nombre, cantidad, unidad, fecha de caducidad opcional
  y origen (foto, ticket, manual o compra).
- **Captura**: un grupo de una o más fotos (de productos o de tickets) con su lista de revisión,
  que está pendiente hasta que el usuario la confirma.
- **Precio recordado**: el último precio conocido de un producto para un usuario, con su origen
  (estimado, ticket o manual) y su fecha.
- **Menú quincenal**: la fecha de inicio, el estado (activo o histórico) y 45 platillos (15 días
  × 3 comidas).
- **Platillo del menú**: el día, el tipo de comida, el nombre, los ingredientes con cantidades, el
  costo estimado, la receta (pasos, generados al abrirla), el estado "cocinado" y la marca de
  sobrante, si aplica.
- **Lista de compras**: los ingredientes faltantes del menú activo, con cantidad, precio, estado
  "comprado" y total.
- **Receta guardada**: una copia independiente de un platillo con su receta completa, que
  pertenece al recetario del usuario.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001 (CA1)**: en una foto clara con 3 productos comunes, se detectan los 3, que pueden
  corregirse antes de guardarlos.
- **SC-002 (CA2)**: en pantallas de iPhone de 375 a 430 px de ancho (incluidos iPhone SE y mini)
  y en computadora, el 100 % de la navegación principal se alcanza desde la barra inferior, sin
  desplazamiento horizontal de página.
- **SC-003 (CA3)**: con un presupuesto de $1,500 MXN se muestran los 15 días completos (45
  platillos) y una lista de compras de $1,500 MXN o menos.
- **SC-004 (CA4)**: una receta guardada aparece de inmediato en "Recetas Guardadas" y sigue ahí al
  recargar la página.
- **SC-005**: un usuario registra 10 productos con fotos en menos de 2 minutos, contando la
  revisión.
- **SC-006**: en el 100 % de los menús generados, ningún platillo contiene alergias ni
  ingredientes rechazados (RN3).
- **SC-007**: el usuario obtiene el menú y la lista de compras en menos de 90 segundos en el peor
  caso (con reintentos de ajuste presupuestal) desde que pulsa «Generar», y durante la espera
  ve un progreso claro en pantalla.
- **SC-008**: un usuario nuevo, con credenciales entregadas por el superadministrador, completa
  su primer acceso y su perfil en menos de 3 minutos.
- **SC-009**: ningún usuario normal puede ver datos de otro usuario. El 100 % de los intentos se
  rechazan.

## Out of Scope

- Lectura de códigos de barras comerciales mediante bases de datos externas de supermercados.
- Compra directa o envío a domicilio desde tiendas en línea (Walmart, Chedraui, Amazon, etc.).
- Cálculo nutricional avanzado (macronutrientes o calorías clínicas).
- Compartir una misma cuenta o alacena entre varios usuarios en tiempo real.
- Registro público de cuentas e inicio de sesión con redes sociales o enlace mágico.

## Assumptions

- **A1**: el superadministrador también es un usuario normal, con su propia alacena, perfil y
  recetario. *(Confirmado 2026-12-04.)*
- **A2**: la primera cuenta de superadministrador se crea durante la instalación. No hay
  pantalla para crearla.
- **A3**: los precios estimados son una referencia de precios típicos de supermercado en México.
  No reflejan una tienda ni una ciudad concretas.
- **A4**: el menú puede repetir platillos dentro de la quincena cuando eso ayude al presupuesto o
  al aprovechamiento de sobrantes.
- **A5**: cuando se genera un menú nuevo, el anterior pasa al historial. Los platillos marcados
  como cocinados no se revierten.
- **A6**: las fotos solo se usan para la detección y se descartan de memoria inmediatamente; no
  se guardan en ningún almacenamiento. *(Confirmado 2026-12-04.)*
- **A7**: el número de personas es el mismo para todas las comidas.
- **A8**: la app requiere conexión a internet. No hay modo sin conexión en la v1.
- **A9**: los servicios externos de detección y generación se usan dentro de sus límites
  gratuitos, lo que puede limitar el número de capturas o menús por día (CL9). Los límites
  internos por usuario están en FR-033.
