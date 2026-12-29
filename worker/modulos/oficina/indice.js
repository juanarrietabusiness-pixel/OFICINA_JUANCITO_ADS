// La foto de toda la oficina en una sola llamada: es lo que dibuja la escena y el panel.
import { ultimas } from "../../nucleo/bitacora.js";
import { foto } from "./logica.js";

export default {
  nombre: "oficina",
  rutas: [
    { metodo: "GET", ruta: "/api/oficina", hacer: (ctx) => foto(ctx) },
    { metodo: "GET", ruta: "/api/bitacora", hacer: (ctx, req) => ultimas(ctx, { ref: new URL(req.url).searchParams.get("ref") || "", tope: 80 }) },
  ],
};
