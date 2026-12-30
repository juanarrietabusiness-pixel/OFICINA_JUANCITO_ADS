// Cómo se le habla a cada proveedor: la petición y cómo se lee su respuesta. Puro. Dos formas: la de Anthropic
// (que Meta también entiende) y la de «chat completions» (OpenAI y xAI).
// SIN PROBAR contra los servicios reales: sale de su documentación (diciembre de 2026).
const TOPE = 8000; // lo que razona también cuenta: con poco, la respuesta llega cortada

const mensajes = (extra) => ({
  cuerpo: ({ modelo, esfuerzo, sistema, mensaje }) => ({ model: modelo, max_tokens: TOPE, system: sistema, messages: [{ role: "user", content: mensaje }], ...(esfuerzo ? { ...extra, output_config: { effort: esfuerzo } } : {}) }),
  // Se recorren TODOS los bloques: un modelo que razona pone el texto después de su razonamiento.
  leer: (d) => ({ texto: (d.content || []).filter((b) => b.type === "text").map((b) => b.text).join("\n").trim(), negado: d.stop_reason === "refusal", cortado: d.stop_reason === "max_tokens", entrada: d.usage?.input_tokens || 0, salida: d.usage?.output_tokens || 0 }),
});
const completions = {
  cuerpo: ({ modelo, esfuerzo, sistema, mensaje }) => ({ model: modelo, max_completion_tokens: TOPE, messages: [{ role: "system", content: sistema }, { role: "user", content: mensaje }], ...(esfuerzo ? { reasoning_effort: esfuerzo } : {}) }),
  leer: (d) => { const c = d.choices?.[0] || {}; return { texto: String(c.message?.content || "").trim(), negado: !!c.message?.refusal || c.finish_reason === "content_filter", cortado: c.finish_reason === "length", entrada: d.usage?.prompt_tokens || 0, salida: d.usage?.completion_tokens || 0 }; },
};
const portador = (k) => ({ authorization: `Bearer ${k}` });
export const HABLA = {
  anthropic: { url: "https://api.anthropic.com/v1/messages", cabeceras: (k) => ({ "x-api-key": k, "anthropic-version": "2023-06-01" }), ...mensajes({}) },
  meta: { url: "https://api.meta.ai/v1/messages", cabeceras: portador, ...mensajes({ thinking: { type: "adaptive" } }) },
  openai: { url: "https://api.openai.com/v1/chat/completions", cabeceras: portador, ...completions },
  xai: { url: "https://api.x.ai/v1/chat/completions", cabeceras: portador, ...completions },
};
