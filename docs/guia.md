# Guía para la empresa de transporte

Cómo usar BusTracker todos los días: preparar las rutas, vincular los teléfonos y atender lo que
pasa en cada recorrido. Para instalarlo en un servidor: [install.md](install.md) (en inglés).

- [La idea en un minuto](#la-idea-en-un-minuto)
- [Preparar la empresa](#preparar-la-empresa)
- [Los teléfonos](#los-teléfonos)
- [Un recorrido, de principio a fin](#un-recorrido-de-principio-a-fin)
- [Lo que mira la oficina: Hoy](#lo-que-mira-la-oficina-hoy)
- [Reportes y registro para el colegio](#reportes-y-registro-para-el-colegio)
- [Lo que ven las familias](#lo-que-ven-las-familias)
- [Preguntas](#preguntas)

---

## La idea en un minuto

**El GPS sabe dónde paró el bus. No sabe quién subió ni quién bajó.** Por eso BusTracker separa
las dos cosas:

| Qué se ve | Qué significa |
|---|---|
| **Confirmado** | Lo marcó una persona: el acompañante, el conductor o la familia |
| **Solo GPS** | El bus paró en la casa unos segundos; nadie confirmó al estudiante |
| **Sin confirmar** | El recorrido terminó y nadie dijo dónde quedó el estudiante. Hay que llamar |

La familia recibe "Ana subió al bus" solo cuando alguien lo confirma. Con el GPS solo recibe "El bus
paró en tu casa".

BusTracker ayuda a llevar la cuenta. No reemplaza al acompañante, ni la revisión del bus vacío, ni
una llamada.

---

## Preparar la empresa

Haz esto una vez, en este orden. En **Inicio**, la lista **Pon los buses en marcha** te lleva paso a paso.

1. **Ajustes.** Nombre, teléfono de la oficina (sale en el botón de llamar de las familias), zona horaria e idioma del panel, español o inglés. Cada familia ve todo en el idioma de su teléfono.
2. **Colegios.** Nombre, y toca el mapa donde está: ahí termina la ida y empieza el regreso.
3. **Buses y personal.** Buses, conductores y acompañantes. **Suspender** saca a alguien de servicio sin borrar su historia.
4. **Estudiantes.** Uno por uno, o toda la lista con **Importar de Excel** (abajo).
   - La **casa en el mapa** es la parada. Acércate y márcala bien: de ella dependen los avisos.
   - En **Cuidados** escribe solo lo que el conductor necesita saber, como una alergia.
   - Agrega a cada familiar con su correo: es su cuenta.
   - **Por completar** muestra a quién le falta la casa o un familiar.
5. **Rutas.** Colegio, viaje (ida, regreso o los dos), días, horas de salida, bus, conductor y
   acompañante. Luego agrega a los estudiantes y ordénalos con las flechas. Un estudiante puede ir solo algunos
   días, o estar en dos rutas (por ejemplo, un regreso de academia).
6. **Días sin bus.** Feriados, vacaciones o suspensión de clases, para todos o para un colegio. Ese
   día no sale ningún recorrido en los teléfonos y las familias ven el motivo.

![Una ruta: los estudiantes en orden y sus casas en el mapa](screenshots/route.webp)

### Importar de Excel

En **Estudiantes → Importar de Excel**, elige el colegio y pega las celdas con la fila de títulos. Entiende
estas columnas, en cualquier orden; solo la primera es obligatoria:

| Estudiante | Grado | Dirección | Coordenadas | Cuidados | Representante | Teléfono | Correo |
|---|---|---|---|---|---|---|---|
| Ana Pérez | 2.º | Kennedy Norte, Mz 4 | -2.1700, -79.9000 | Alergia al maní | María Pérez | 099 123 4567 | maria@correo.com |

- Las **coordenadas** son las que copia Google Maps al mantener presionado un punto. Sin ellas el
  estudiante entra igual y marcas su casa después.
- Dos hermanos con el mismo correo de representante quedan en una sola cuenta.
- Quien ya está en ese colegio no se repite. Nada se guarda hasta que presionas **Importar**.

---

![Un estudiante: su casa en el mapa, su familia y sus viajes](screenshots/student.webp)

## Los teléfonos

| Quién | Qué usa | Cómo entra |
|---|---|---|
| **Conductor** | La app BusTracker Conductor: comparte la posición y muestra la siguiente casa | **Buses y personal → Conductores → Vincular el teléfono de un conductor** |
| **Acompañante** | Una página en el navegador, sin instalar nada (`/acompanante`): la lista de estudiantes | **Buses y personal → Acompañantes → Mostrar código** |
| **Familia** | Una página en el navegador (`/familia`) o la app para familias | La página del estudiante → el familiar → invitación por correo o QR |

- Los códigos de conductor y acompañante valen **15 minutos** y sirven **una vez**. La invitación a
  una familia vale **14 días**.
- Un teléfono nuevo cierra la sesión del anterior. Si se pierde uno, usa **Cerrar sesión** en la
  fila de esa persona: deja de funcionar al momento.
- Los teléfonos necesitan llegar al servidor desde la calle, con datos móviles. Con un dominio y
  `./bustracker https` ([admin.md](admin.md#https-and-your-own-domain)) además funcionan los avisos
  con la página cerrada, y la lista del acompañante abre aunque no haya señal.

**¿Sin la app del conductor?** También se puede: el acompañante presiona **Empezar**, marca a cada estudiante y
termina el recorrido desde su página. Hay lista, avisos al subir y al bajar, y registro. Lo que falta es
el mapa y el aviso de "el bus está cerca", porque nadie comparte la posición.

El teléfono del acompañante **no comparte su ubicación**. El del conductor la comparte solo durante
el recorrido.

---

## Un recorrido, de principio a fin

### Ida al colegio

1. El conductor presiona **Empezar recorrido** (o el acompañante, **Empezar**). Las familias reciben "El bus salió".
2. Cerca de cada casa, la familia recibe "El bus está cerca".
3. En la puerta, el acompañante (o el conductor) toca **Subió**. La familia recibe "Ana subió al bus".
4. Si el estudiante no sale: **No salió**. La familia se entera al momento.
5. En el colegio, el conductor termina el recorrido. Las familias de los estudiantes confirmados reciben
   "Ana llegó al colegio". Si a un estudiante nadie lo marcó, su familia y la oficina reciben su nombre.

### Regreso a casa

1. En el colegio, el acompañante toca **Subió** por cada estudiante y luego **Salir con …**. A la familia
   de quien no subió se le avisa.
2. En cada casa, **Bajó**. Si no hay quién lo reciba, **No pude dejarlo**: el estudiante sigue contado
   dentro del bus y la familia recibe "Entrega pendiente".
3. Si solo el GPS vio la parada, la página de la familia pregunta **¿Ana ya está en casa?** Con
   **No ha llegado** aparece el teléfono de la oficina y a ti te llega la novedad.
4. Antes de terminar, el teléfono pide **revisar el bus hasta el último asiento** y nombra a los estudiantes que
   siguen a bordo. Si se termina así, sus familias reciben "Confirma que Ana llegó a casa" y la
   oficina ve los nombres.

**Sin señal** nada se pierde: cada marca guarda su hora y se envía sola al volver la señal.

**Avisar una novedad** (tráfico, avería, percance) llega a la oficina y a las familias de los estudiantes
a bordo. Si es **un estudiante que se siente mal**, la nota la lee solo la oficina; las familias saben
únicamente que hubo una situación médica. Ante una emergencia, primero el 911.

---

## Lo que mira la oficina: Hoy

![Hoy: cada recorrido y quién confirmó a cada estudiante](screenshots/today.webp)

**Hoy** se actualiza sola. Arriba, en rojo, lo que hay que atender:

- **Estudiantes sin confirmar** al terminar un recorrido. Llama a la familia o al conductor.
- **No ha salido**: pasaron más de 10 minutos de la hora y nadie lo empezó. Está el teléfono del conductor.
- **Novedades**. Cuando esté solucionada, **Resuelto**: queda en el registro con la hora.

Cada estudiante dice su estado y quién lo marcó. **Reabrir** devuelve al camino un recorrido que alguien
terminó por error. Si un conductor olvida terminar, el sistema cierra el recorrido más tarde
(después de 6 horas y 2 sin señal) y te deja los nombres que quedaron abiertos.

**Mapa en vivo** muestra cada bus: en ruta, parado o sin señal.

---

## Reportes y registro para el colegio

![Reportes: confirmados, solo GPS y sin confirmar](screenshots/reports.webp)

**Reportes**, por fechas y ruta: recorridos, salidas a tiempo (hasta 5 minutos tarde), cuántos estudiantes
vio una persona y cuántos quedaron sin confirmar. **Descargar para Excel** da una línea por estudiante y viaje.

**Registro** abre la hoja de un recorrido: cada estudiante, a qué hora subió y bajó, quién lo marcó, las
novedades, y espacio para dos firmas. **Imprimir o guardar en PDF** la deja lista para el colegio.

El trayecto en el mapa se borra a los días que digan los Ajustes (30 si no lo cambias). La lista de
estudiantes y horas se conserva.

---

## Lo que ven las familias

<img src="screenshots/family.webp" width="300" alt="La familia responde si Ana ya está en casa">

- El estado de **sus** hijos, el bus en el mapa y los minutos que faltan, solo mientras hace su recorrido.
- Los avisos del día y los viajes del último mes.
- **No viaja**: avisan una falta para la ida, el regreso o todo el día. Sale al momento de la lista del bus.
- **Activar avisos**: llegan con la página cerrada, si el servidor tiene https. En iPhone, primero hay
  que agregar la página al inicio. La app para familias avisa mientras está abierta.

Una familia nunca ve a otros estudiantes, otras casas ni otros buses. Puede apagar los avisos de un hijo,
pero si algo no cuadra siempre se le avisa a alguien de la familia.

En **Ajustes → Avisos a las familias** eliges qué se avisa y las horas de silencio. Los avisos de
seguridad salen siempre.

---

## Preguntas

**¿Pide esto la norma?** El acuerdo MINEDUC-MINEDUC-2022-00041-A pide, en los grados pequeños, un
acompañante del colegio que lleve la lista y compruebe las subidas y bajadas en las paradas
([texto](https://educacion.gob.ec/wp-content/uploads/downloads/2023/02/MINEDUC-MINEDUC-2022-00041-A.pdf),
art. 8). No encontramos en él la obligación de tener GPS. La lista del acompañante y el registro
sirven para ese trabajo; confirma con tu colegio qué más necesita.

**¿Y los datos de los estudiantes?** Están en tu servidor. Tu empresa responde por ellos ante la Ley de
Protección de Datos: pide la autorización de las familias, guarda solo lo necesario y cierra la
sesión de quien ya no trabaja contigo.

**Un código no sirve.** Ya se usó o venció. Saca otro.

**La familia no recibe el código por correo.** Que revise spam. Si nadie lo recibe, revisa el correo
con `./bustracker set-email`.

**El bus sale "Sin señal".** El teléfono del conductor no tiene datos o se cerró la app. Al volver la
señal llega todo lo pendiente.

**Marqué mal a un estudiante.** **Corregir** en la lista del acompañante, o **Deshacer** en la app del conductor.
