export default {
  async fetch(request, env) {
    // Headers CORS para permitir que GitHub Pages lea este endpoint
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };

    // Manejar preflight request (OPTIONS)
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    // Solo aceptar peticiones GET
    if (request.method !== "GET") {
      return new Response("Method not allowed", {
        status: 405,
        headers: corsHeaders
      });
    }

    try {
      // Obtener credenciales desde las variables de entorno
      const NOTION_API_KEY = env.NOTION_API_KEY;
      const DATABASE_ID = env.DATABASE_ID;

      if (!NOTION_API_KEY || !DATABASE_ID) {
        return new Response("Configuración incompleta", {
          status: 500,
          headers: corsHeaders
        });
      }

      // Consultar la base de datos de Notion
      const notionResponse = await fetch(
        `https://api.notion.com/v1/databases/${DATABASE_ID}/query`,
        {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${NOTION_API_KEY}`,
            "Notion-Version": "2022-06-28",
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            // FILTRO: Solo traer eventos marcados para publicar
            filter: {
              property: "Publicar en Web", // ⚠️ CAMBIA ESTO al nombre exacto de tu checkbox en Notion
              checkbox: { equals: true }
            },
            // Ordenar por fecha descendente (más recientes primero)
            sorts: [
              {
                property: "Fecha", // ⚠️ CAMBIA ESTO al nombre de tu columna de fecha
                direction: "descending"
              }
            ]
          })
        }
      );

      if (!notionResponse.ok) {
        const errorText = await notionResponse.text();
        console.error("Error de Notion:", errorText);
        return new Response("Error al consultar Notion", {
          status: 500,
          headers: corsHeaders
        });
      }

      const data = await notionResponse.json();

      // FILTRADO SEGURO: Extraer SOLO los campos públicos
      const eventosPublicos = data.results.map(item => {
        const props = item.properties;

        return {
          // ⚠️ AJUSTA los nombres (props.Fecha, props.Grupo, etc.) a los nombres EXACTOS 
          // de las columnas en tu base de datos de Notion

          id: item.id, // Útil si quieres enlazar a una página de detalle
          tipo: props.Tipo?.title?.[0]?.plain_text || "",
          fecha: props.Fecha?.date?.start || "Por definir",
          hora: props.Hora?.rich_text?.[0]?.plain_text || "",
          responsable: props.Responsable?.rich_text?.[0]?.plain_text || "",
          lugar: props.Lugar?.rich_text?.[0]?.plain_text || "",

          // Si tienes una columna de tipo "Select" o "Status":
          //   estado: props.Estado?.status?.name || props.Estado?.select?.name || "",

          // Si tienes una URL de imagen o flyer:
          //   imagen: props.Flyer?.files?.[0]?.file?.url || props.Flyer?.files?.[0]?.external?.url || ""

          // ⚠️ NO incluimos: Valor, Utilidades, Pago por músico, etc.
        };
      });

      // Devolver como JSON
      return new Response(JSON.stringify(eventosPublicos), {
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
          // Caché por 5 minutos para no saturar la API de Notion
          "Cache-Control": "public, max-age=300"
        }
      });

    } catch (error) {
      console.error("Error del Worker:", error);
      return new Response("Error interno del servidor", {
        status: 500,
        headers: corsHeaders
      });
    }
  }
};