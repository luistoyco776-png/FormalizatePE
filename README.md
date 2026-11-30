# FormalízatePE · orientación y seguimiento de formalización

Prototipo web para orientar al emprendedor y organizar el seguimiento de etapas de formalización en Perú. La plataforma no realiza trámites ante SUNARP, SUNAT, notarías ni municipalidades, y no consulta automáticamente el estado real de esos procedimientos.

## Flujo de interacción

1. **Diagnóstico inicial:** el usuario responde las preguntas sobre socios, separación patrimonial y aportes de capital.
2. **Resultado:** se presenta una orientación preliminar sobre persona natural con negocio o persona jurídica (SAC), junto con sus alcances y advertencias.
3. **Mi emprendimiento:** el usuario asigna un nombre de referencia y registra actividad, distrito, situación actual y si tendrá un establecimiento físico. El nombre es interno a la plataforma; no reserva ni registra una denominación legal.
4. **Mi progreso:** se genera la ruta demostrativa según la figura orientativa y la condición de establecimiento. El usuario revisa requisitos y adjunta documentos; el sistema calcula el estado de seguimiento a partir de esas acciones.
5. **Edición posterior:** el menú del avatar permite volver a **Mi emprendimiento** o consultar **Mi cuenta**. Si cambia la condición de establecimiento, la ruta se recalcula sin borrar el historial de etapas y requisitos.

El perfil del emprendimiento es independiente de las respuestas del diagnóstico. `diagnostic_answers` conserva las respuestas que sustentan la orientación; `business_profile` conserva el contexto editable del negocio; `nombre_mype` conserva el nombre visible del espacio.

## Estructura

- `index.html`, `styles.css`: interfaz y estilos.
- `src/app.js`: flujo de pantallas, eventos y renderizado.
- `src/data/appData.js`: preguntas, figuras orientativas, etapas y guías.
- `src/state/appState.js`: estado de la sesión.
- `src/config/supabaseClient.js`: cliente Supabase.
- `src/services/`: autenticación, perfil, progreso y documentos.
- `supabase-setup.sql`: tablas, políticas RLS, trigger y bucket privado.

## Configuración

1. Ejecuta `supabase-setup.sql` en Supabase SQL Editor. El script incorpora `business_profile` como columna JSONB en `profiles`; es necesaria para guardar el contexto del emprendimiento.
2. Verifica en Authentication > URL Configuration que la URL local y la URL de despliegue estén autorizadas.
3. Abre la carpeta con VS Code y usa Live Server o un servidor estático local. No abras el HTML con `file://`.
4. Crea una cuenta desde `Crear una cuenta`. Si Supabase requiere confirmación por correo, confirma y luego inicia sesión.
5. También puedes ingresar como invitado. El perfil, el diagnóstico y el avance del invitado solo se conservan durante la sesión del navegador.

## Persistencia

- `profiles`: nombre visible, figura orientativa, respuestas del diagnóstico y contexto editable del emprendimiento.
- `etapas_usuario`: estado de cada etapa.
- `requisitos_usuario`: checklist de requisitos.
- `documentos_usuario` y bucket privado `documentos`: metadatos y archivos adjuntos.

La clave publishable se utiliza en el cliente web; RLS protege las filas y las políticas de Storage limitan el acceso a carpetas cuyo primer segmento es el UUID autenticado. Nunca publiques una clave `service_role`.

## Comportamiento y límites

- La figura legal sugerida es una orientación inicial basada en las preguntas actuales; no constituye asesoría legal ni tributaria.
- La etapa municipal de licencia se muestra cuando el usuario indica que tendrá un establecimiento físico. Al ocultarse, sus registros anteriores no se eliminan; vuelven a mostrarse si la condición cambia.
- Actividad y distrito aportan contexto para la consulta de fuentes oficiales, pero el prototipo no valida automáticamente zonificación, licencias ni obligaciones particulares.
- Los costos, plazos y requisitos son orientativos y deben verificarse con la entidad correspondiente.


## Seguimiento de etapas (build 3.4)

- El asistente conserva los tres pasos **Preparación**, **Expediente** y **Resumen**.
- El estado no se selecciona manualmente. Se calcula a partir del checklist y de los documentos clasificados: **Sin iniciar**, **En preparación**, **Lista para realizar el trámite**, **En trámite** o **Resultado registrado**.
- El contador de requisitos pendientes solo aparece cuando la etapa ya fue iniciada. Una etapa sin actividad muestra **Sin iniciar** y no genera una notificación numérica.
- El botón **Guardar y Finalizar** conserva su función de guardar los requisitos y el estado calculado.
- Los documentos se clasifican como **Preparación**, **Comprobante de presentación** o **Resultado del trámite**. La categoría seleccionada y el archivo adjuntado son evidencia aportada por el usuario; la plataforma no analiza el contenido del archivo ni consulta directamente los sistemas de las entidades.
- La bóveda contiene únicamente documentos incorporados por el usuario y permite visualizarlos, descargarlos y eliminarlos. Los documentos ficticios de demostración se retiraron; se conserva el checklist demostrativo inicial de v3.2 en el modo invitado.
- El porcentaje general representa los requisitos de preparación marcados sobre el total de requisitos de las etapas visibles. No mide la aprobación de trámites externos.
- Si se elimina un documento de presentación o resultado, el estado derivado se recalcula según los documentos que permanezcan y los requisitos marcados.

## Actualización v3.4
Ejecuta `supabase-migration-expediente-v3.4.sql` en Supabase SQL Editor para agregar la clasificación documental `document_type`. Esta migración es necesaria para el modo registrado; el modo invitado no requiere cambios en Supabase. Consulta `CAMBIOS_BUILD_v3.4.md` para el detalle de cambios y límites del seguimiento automático.
