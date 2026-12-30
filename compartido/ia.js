// Las IA de pago con las que se CHATEA con un agente. Los modelos son sugerencias: se puede escribir otro sin tocar
// el código. Hacer una tarea nunca pasa por aquí: va por la suscripción de Claude.
export const PROVEEDORES_IA = {
  anthropic: { nombre: "Claude (Anthropic)", modelos: ["claude-opus-5-6", "claude-sonnet-5-6", "claude-haiku-5-5", "claude-fable-5-2"], esfuerzos: ["low", "medium", "high", "xhigh", "max"], secreto: "ANTHROPIC_API_KEY", donde: "platform.claude.com" },
  openai: { nombre: "ChatGPT (OpenAI)", modelos: ["gpt-6.3-astra", "gpt-6.1-terra", "gpt-6-luna"], esfuerzos: ["low", "medium", "high", "xhigh"], secreto: "OPENAI_API_KEY", donde: "platform.openai.com" },
  xai: { nombre: "Grok (xAI)", modelos: ["grok-4.7", "grok-4.6"], esfuerzos: ["low", "medium", "high", "xhigh"], secreto: "XAI_API_KEY", donde: "console.x.ai" },
  meta: { nombre: "Meta AI (Muse)", modelos: ["muse-ember-1.1", "muse-spark-1.3", "muse-wonder-1.0"], esfuerzos: ["low", "medium", "high", "xhigh"], secreto: "META_API_KEY", donde: "dev.meta.ai" },
};
export const ESFUERZOS = [
  { valor: "low", nombre: "Bajo" }, { valor: "medium", nombre: "Medio" }, { valor: "high", nombre: "Alto" },
  { valor: "xhigh", nombre: "Muy alto" }, { valor: "max", nombre: "Máximo" },
];
export const MODELO_OK = /^[A-Za-z0-9][\w.:-]{1,59}$/;
/** Con qué IA chatea un agente: lo suyo y, lo que deje vacío, lo general. */
export function iaDe(agente, general) {
  const suyo = agente?.chat_proveedor || "", proveedor = suyo || general.proveedor;
  const p = PROVEEDORES_IA[proveedor];
  const modelo = agente?.chat_modelo || (suyo && suyo !== general.proveedor ? p.modelos[0] : general.modelo);
  const pedido = agente?.chat_esfuerzo || general.esfuerzo || "";
  // «Máximo» solo lo entiende Claude: en los demás es su nivel más alto.
  return { proveedor, modelo, esfuerzo: !pedido || p.esfuerzos.includes(pedido) ? pedido : p.esfuerzos.at(-1) };
}
