# WhatsApp de compras con n8n

El destinatario de prueba configurado es **+56 9 3860 4638**. Es distinto del teléfono público del café (**+56 9 6393 4735**) y del teléfono de cada proveedor. Un destinatario puede usar WhatsApp normal. El remitente automático requiere WhatsApp Business Cloud; no se automatiza WhatsApp Web ni se cambia la cuenta personal del usuario.

## Qué está implementado

- En el detalle de un pedido guardado: prueba manual, prueba por n8n y envío real por n8n.
- El servidor autentica el JWT de Supabase emitido tras verificar Firebase. RLS comprueba la membresía y el pedido.
- El texto y destinatario se obtienen en el servidor. El navegador solo envía ID y modo de prueba.
- Prueba siempre destinada a `56938604638`, con aviso de que no es una compra real. No marca el pedido como realizado.
- Un intento persistente por pedido y modo evita clics dobles. Si hay timeout o respuesta ambigua queda sin confirmar: no se reintenta automáticamente.
- Solo se registra la aceptación automática cuando Meta devuelve un ID `wamid.*`. Aceptado no significa entregado/leído ni recepcionado por la cafetería.
- El envío manual sigue disponible; abrir un chat no confirma el envío. El encargado lo confirma expresamente.

## Configuración pendiente de cuentas y credenciales

1. Disponer de una instancia de n8n con HTTPS (Cloud o servidor propio).
2. Configurar una aplicación Meta con WhatsApp Business Cloud. Para el piloto se puede usar el remitente de prueba de Meta, agregando y verificando `+56 9 3860 4638` como destinatario permitido.
3. Importar `integrations/n8n/bigger-whatsapp.json`. El flujo se entrega **inactivo**.
4. En el Webhook crear una credencial Header Auth: nombre `X-Bigger-Secret`, valor aleatorio. Conservar ese mismo valor únicamente en el servidor de la app.
5. En el nodo WhatsApp seleccionar la credencial oficial **WhatsApp Business Cloud** (access token y Business Account ID). Completar el **Phone Number ID del remitente de Meta**, que es un identificador de la API, no el teléfono del destinatario.
6. Publicar/activar el workflow y copiar su URL de producción (no `/webhook-test/`).
7. Configurar en el entorno del servidor/Vercel, nunca con prefijo `NEXT_PUBLIC_`:

```
N8N_WHATSAPP_WEBHOOK_URL=https://tu-instancia/webhook/bigger-purchase-whatsapp
N8N_WHATSAPP_WEBHOOK_SECRET=valor-de-la-credencial-header
SUPABASE_SERVICE_ROLE_KEY=clave-del-servidor-de-este-proyecto
N8N_WHATSAPP_LIVE_ENABLED=false
```

8. Redeploy, crear un pedido con datos ficticios y pulsar «Enviar prueba con n8n». Comprobar la ejecución en n8n, el ID devuelto y el mensaje en el teléfono. No basta un HTTP 200 genérico.
9. Solo después de validar remitente, permisos y reglas de Meta, habilitar `N8N_WHATSAPP_LIVE_ENABLED=true` para proveedores reales.

El flujo envía mensajes de texto. Fuera de la ventana de conversación permitida por Meta se necesita una plantilla aprobada y adaptar el nodo de envío; no se debe asumir que un texto libre puede enviarse siempre. Verificar también consentimiento y condiciones comerciales de Meta antes de operar con proveedores reales.

No se han creado cuentas de n8n/Meta ni enviado mensajes reales: faltan las cuentas y credenciales del remitente. No se ingresan secretos en Git. Un resultado `unknown` requiere revisión del operador en n8n/Meta antes de considerar un nuevo intento; no borrar registros para reintentar a ciegas.

Referencias oficiales:
- https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/
- https://docs.n8n.io/integrations/builtin/credentials/whatsapp/
- https://docs.n8n.io/integrations/builtin/app-nodes/n8n-nodes-base.whatsapp/

## Supabase y disponibilidad

El plan Free puede pausarse por inactividad. No hay una configuración de la app que garantice que ese plan nunca se pause. La opción gestionada para evitar la pausa por inactividad es una organización de pago, como Pro (precio base publicado: US$25/mes; revisar impuestos, uso y proyectos adicionales).

No se crea un cron artificial como garantía de disponibilidad. Incluso con Pro se deben contemplar mantenimientos e incidencias; no significa 100% de disponibilidad absoluta. No se cambió la suscripción ni se contrató un servicio de pago.

https://supabase.com/docs/guides/platform/billing-on-supabase
