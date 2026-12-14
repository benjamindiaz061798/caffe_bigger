# WhatsApp de compras con n8n

## Estado y límites

Se verificó el envío n8n → Twilio → WhatsApp a **+56 9 3860 4638** el 14/12/2026, con estado Read en Twilio. La cuenta de Twilio usa confia.contacto@gmail.com. El remitente trial asignado es +1 737 250 8034. La credencial restringida de envío se guarda en n8n, nunca en Git.

La prueba gratuita actual de Twilio solo admite plantillas proporcionadas por Twilio. No permite mensajes de pedido personalizados ni crear plantillas propias. El modo **twilio-trial** prueba la conexión: no transmite productos, precios ni cantidades y nunca cambia el estado del pedido. Los mensajes personalizados requieren habilitar el servicio completo o usar Meta Cloud. No se contrató ningún plan de pago.

## Flujos importables

- integrations/n8n/bigger-whatsapp-twilio-trial.json: prueba con plantilla fija y solo al destinatario de prueba.
- integrations/n8n/bigger-whatsapp-twilio.json: pedidos personalizados mediante Twilio, para una cuenta y remitente habilitados. No sirve para superar las restricciones del trial.
- integrations/n8n/bigger-whatsapp.json: alternativa Meta Cloud.

Se entregan inactivos. Completar Account SID y remitente aprobado en el flujo de Twilio y seleccionar Basic Auth con la API key restringida a crear mensajes. Para Meta seleccionar credencial WhatsApp Business Cloud y Phone Number ID del remitente.

Todos los webhooks usan Header Auth con nombre X-Bigger-Secret y un secreto aleatorio exclusivo, compartido únicamente entre las credenciales de n8n y el servidor de la app. Publicar solo después de seleccionar esa credencial. No usar el Auth Token principal de Twilio como secreto del webhook. No exponer claves en variables NEXT_PUBLIC ni dentro del JSON importable.

## Variables de servidor

N8N_WHATSAPP_MODE=twilio-trial
N8N_WHATSAPP_WEBHOOK_URL=https://tu-instancia/webhook/bigger-purchase-twilio-trial
N8N_WHATSAPP_WEBHOOK_SECRET=secreto-exclusivo-del-webhook
SUPABASE_SERVICE_ROLE_KEY=clave-servidor-del-proyecto
N8N_WHATSAPP_LIVE_ENABLED=false

Modos permitidos: meta, twilio y twilio-trial. El modo debe coincidir entre servidor y flujo. Las URL de prueba /webhook-test/, credenciales en la URL y HTTP sin cifrado se rechazan. Cambiar variables exige redeploy. Incluso con LIVE_ENABLED=true el modo trial bloquea pedidos reales.

## Confirmación y duplicados

El navegador solo envía orderId y test. El servidor obtiene el pedido y destino con RLS; el destino de prueba siempre es 56938604638. El webhook valida el modo y el identificador del intento. La respuesta debe identificar proveedor, modo, pedido, destinatario, test y messageId. Meta usa wamid.; Twilio usa SM seguido de 32 caracteres hexadecimales y un estado no fallido.

HTTP 200 por sí solo no confirma envío. accepted o queued significa aceptación, no entrega ni lectura. El estado recepcionado corresponde a la llegada física de la compra, no al mensaje de WhatsApp.

Solo se permite un intento por pedido y modo de destino para impedir doble clic y reintentos ambiguos. Timeout, error o respuesta inválida dejan el intento sin confirmar. Revisar n8n y Twilio antes de cualquier corrección; no borrar registros para reenviar a ciegas. Los nodos de envío no reintentan automáticamente.

## Pruebas de error

Ejecutar npm test y npm run build antes de desplegar. La suite verifica separación de cuentas, pedidos duplicados, precios y cantidades, estados y aislamiento PostgreSQL, además de validación de modos y respuestas de WhatsApp.

Pruebas de integración a realizar con pedidos ficticios:

1. Sin sesión: 401; origen ajeno: 403.
2. Pedido ajeno o sin preparar: 403, sin envío.
3. Modo real durante trial: 409, sin consumir intento.
4. Dos clics sobre el mismo pedido: un solo intento persistente.
5. Cabecera del webhook ausente o incorrecta: rechazo, sin ejecutar Twilio.
6. Respuesta 200 sin ID válido, destinatario distinto, pedido distinto, proveedor distinto o estado failed: no confirmar compra.
7. Timeout posterior a la aceptación: resultado desconocido, nunca reintento automático.
8. Plantilla trial aceptada: mantener pedido preparado. Confirmar recepción en teléfono y logs, diferenciando queued de delivered/read.
9. Envío manual: abrir WhatsApp no cambia el pedido hasta confirmación expresa del encargado.

## Disponibilidad

Supabase Free puede pausarse por poca actividad durante siete días; no es un temporizador semanal fijo. La alternativa gestionada para evitar pausa por inactividad es un plan de pago. No se configuraron pings artificiales ni se contrató Pro. n8n Cloud también tiene duración y límites de prueba; revisar el plan antes de operar permanentemente.

Referencias:
- https://www.twilio.com/docs/usage/trials/try-out-whatsapp
- https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/
- https://supabase.com/docs/guides/platform/free-project-pausing
