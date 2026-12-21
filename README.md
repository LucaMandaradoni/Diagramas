# Diagramador

Editor web de diagramas de desarrollo de software. Las relaciones quedan **ancladas a los elementos**: al mover un elemento, las flechas se recalculan y siempre tocan el borde real de la figura (rectángulo, elipse o rombo).

## Diagramas y notaciones

| Diagrama | Notación | Elementos | Relaciones |
|---|---|---|---|
| Clases | UML 2.5 | clase, clase abstracta, interfaz, enumeración, nota | asociación, asociación dirigida, agregación, composición, herencia, realización, dependencia, anclaje de nota |
| Casos de uso | UML 2.5 | actor, caso de uso, límite del sistema, nota | asociación, «include», «extend», generalización |
| Contexto | Gane & Sarson (por defecto) o Yourdon/DeMarco | sistema (proceso 0), entidad externa | flujo de datos, flujo estímulo (línea doble) |
| DFD | Gane & Sarson (por defecto) o Yourdon/DeMarco | proceso (P1, P2…), entidad externa (a, b, c…), almacén de datos (D1, D2…), todos con numeración automática; origen desconocido «?» (solo envía flujos) | flujo de datos, flujo estímulo (línea doble) |
| DER | Chen | entidad, entidad débil, relación, relación identificadora, atributo (simple, clave, clave parcial, multivaluado, derivado) | conexión con cardinalidad y participación total (línea doble) |
| DER | Pata de gallo (Martin / IE), por defecto | entidad con columnas PK / FK | relación con cardinalidad en cada extremo; por defecto identificadora (línea continua), o no identificadora (punteada) |

La app valida las reglas de cada notación al conectar. Por ejemplo, en un DFD no deja unir dos almacenes ni dos entidades externas (sí permite entidad externa ↔ almacén, para los datos demorados), y en casos de uso no deja usar «include» entre un actor y un caso de uso.

## Guardar en la PC

En Chrome o Edge de escritorio:
- **💾 en una carpeta**: elegís una carpeta de tu PC y cada diagrama y diccionario se guarda ahí como un archivo `.json`. Desde ese momento, cada cambio se guarda solo (también al renombrar, mover o borrar).
- **📂 Abrir carpeta de la PC**: abre todos los diagramas de una carpeta de tu PC y los sigue guardando ahí.
- **Guardar archivo** en un diagrama suelto: lo guarda en un archivo de tu PC y después se guarda solo.
- Al volver a abrir la app, el navegador puede pedir permiso otra vez: aparece el botón **Reconectar**.

En otros navegadores, el botón ⭳ de la carpeta descarga la carpeta entera en un solo archivo, que se vuelve a abrir con «Abrir archivo…».

## Reconectar flechas

Al seleccionar una relación aparecen dos puntas cuadradas en sus extremos: arrastrá una hasta otro elemento para cambiar el origen o el destino. La conexión nueva se valida con las mismas reglas que al crearla.

## Revisión del DFD

En los DFD y diagramas de contexto se marca con «!» rojo (y se lista en el panel *Revisión*):
- todo proceso sin una salida que llegue a una entidad externa (directo o pasando por otros procesos y almacenes);
- todo almacén que nadie lee (no sale ningún flujo de él).

Los flujos que entran a un proceso sin pasar por una demora se ven en rojo. Las únicas entradas directas permitidas son el **flujo estímulo** y la **consulta-respuesta**: el proceso le pide algo a una entidad externa que tiene que generarlo, así que hay un flujo de consulta del proceso hacia la entidad y uno de respuesta de vuelta. Si el dato ya existía antes de la consulta, alcanza con el flujo de consulta.

**Duplicados.** Para que los flujos no se crucen se pueden repetir entidades externas y almacenes (copiar y pegar conserva el código). La app los detecta sola (mismo código o mismo nombre) y los marca como manda la notación: la entidad duplicada lleva la esquina superior derecha tachada y el almacén duplicado, doble la línea entre el ID y el nombre.

Además, en una misma carpeta:
- todo flujo del diagrama de contexto tiene que estar en el DFD (mismo nombre, misma entidad y mismo sentido). Si falta, el nombre del flujo se ve en rojo en el contexto, y el DFD lo lista en *Revisión*;
- al crear un **diagrama de contexto** se puede armar solo a partir del DFD (es su nivel 0: el sistema, las mismas entidades externas y sus flujos);
- al crear un **DFD** se pueden traer las entidades externas del diagrama de contexto.

El signo «?» representa una entidad externa que el relevamiento no identificó: puede enviar flujos a procesos o almacenes, pero no puede recibir ninguno.

## Carpetas y diccionario de datos

- Las **carpetas de proyecto** agrupan los diagramas de un mismo sistema. Se crean con *Nuevo → Carpeta de proyecto*, se renombran con doble clic y los diagramas se mueven arrastrándolos a la carpeta.
- El **diccionario de datos** (*Nuevo → Diccionario de datos*) sigue el formato de la cátedra de Análisis de Sistemas: flujos de datos (FD) con su origen - destino (`P1 - a`, `D1 - P2`), demoras (DEM) con su código (`D1`), estructuras de datos (ED) y atributos o datos elementales (DE). Los FD y las DEM salen solos de los DFD y diagramas de contexto de la carpeta. En el contenido va un componente por renglón, con sus modalidades: `(Opcional)`, `Repetitivo *(1,n)`, `[ Excluyente_A / Excluyente_B ]`. Cada estructura o atributo que se nombra se agrega solo al diccionario para definirlo; a los atributos se les indica tipo y valores (`carácter 1 (A/B/C)`). Al renombrar una ED o un DE se actualiza donde se lo nombra. «Actualizar desde los DFD» agrega lo nuevo sin borrar lo escrito, y se exporta a TXT (formato cátedra: entradas en orden alfabético separadas por una barra) o CSV. Un flujo que entra o sale de una demora lleva la misma estructura que la demora: se autocompleta de un lado al otro. Una estructura que queda con un único valor pasa a ser un dato elemental (DE). Arriba se avisa qué entradas tienen datos obligatorios sin completar (todo menos las descripciones), para saber cuándo está listo para entregar.
- En un DFD, los flujos que salen de un almacén toman el nombre del flujo que entra. Si les escribís otro nombre, conservan el tuyo.

## Funciones

- Paleta: clic para agregar, o arrastrar al lienzo.
- Para sacar una flecha, arrastrá desde el borde de un elemento (se resalta al pasar el mouse) y soltá sobre cualquier parte del otro. Arrastrando desde el centro, el elemento se mueve junto con sus flechas.
- Doble clic sobre cualquier texto para editarlo en el lugar. También se edita desde el panel de propiedades.
- Las relaciones paralelas entre los mismos elementos se separan solas. También hay relaciones reflexivas.
- Las puntas de las flechas que llegan a un mismo elemento por el mismo lado se reparten a lo largo del borde, para que no se encimen.
- **Reordenar** (barra de arriba; contexto, DFD, clases y DER): prueba varias disposiciones automáticas (ELK) y las mejora moviendo elementos de a uno, buscando que ninguna flecha cruce, toque o atraviese a otra o a un elemento. Evalúa las flechas tal como se dibujan. Si quedan cruces en un DFD, avisa para que dupliques la entidad o el almacén involucrado. Se deshace con Ctrl+Z.
- Trazado recto, ortogonal o curvo para cada relación. Al seleccionar una relación aparece un punto que se arrastra para curvarla o quebrarla (doble clic lo resetea).
- Las etiquetas de las relaciones se acomodan solas para no superponerse y se editan con doble clic.
- Tema claro y oscuro.
- Al mover el límite del sistema se mueven los casos de uso que tiene adentro.
- Deshacer y rehacer (Ctrl+Z / Ctrl+Y), copiar, pegar y duplicar (Ctrl+C / Ctrl+V / Ctrl+D). Shift + arrastrar selecciona todo lo que toca el rectángulo, flechas incluidas; Ctrl + clic suma elementos a la selección.
- Guardado automático en el navegador, con varios diagramas.
- Guardar y abrir archivos `.diagrama.json`, que se pueden versionar con Git.
- Exportar a PNG y SVG.

## Desarrollo

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # genera dist/
```

Stack: TypeScript, React, Vite y [React Flow](https://reactflow.dev) (`@xyflow/react`).

Estructura:

- `src/model.ts`: tipos de diagrama, elementos, relaciones y reglas de validación.
- `src/geometry.ts`: cálculo de las flechas flotantes (intersección con el contorno, trazados, relaciones paralelas).
- `src/nodes/`: dibujo de cada elemento.
- `src/edges/RelationEdge.tsx`: dibujo de las relaciones y sus terminaciones (flechas, triángulos, rombos, pata de gallo).
- `src/components/`: editor, paleta y panel de propiedades.

## Publicación

Con cada push a `main`, el workflow `.github/workflows/pages.yml` publica la app en GitHub Pages. Para que funcione, activá Pages en *Settings → Pages → Source: GitHub Actions*. En repositorios privados, Pages requiere un plan pago de GitHub.

## Ejemplo: la propia app diagramada

`ejemplos/Diagramador.carpeta.json` es una carpeta con todos los diagramas del Diagramador (contexto, DFD, casos de uso, clases UML, DER en Chen y pata de gallo, y el diccionario de datos completo). Se abre con «Abrir archivo…». La genera `scripts/proyecto-diagramador.ts`.
