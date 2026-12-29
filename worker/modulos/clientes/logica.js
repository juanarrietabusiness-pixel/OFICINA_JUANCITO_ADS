import { CAMPOS } from "../../../compartido/campos.js";
import { crearCrud } from "../../nucleo/crud.js";

export const clientes = crearCrud({ tabla: "clientes", prefijo: "cl", campos: CAMPOS.clientes, nombre: "Ese cliente" });

export async function soltarDeIsla(ctx, islaId) {
  await ctx.db
    .prepare("UPDATE clientes SET isla_id = NULL, version = version + 1, actualizado = ? WHERE espacio_id = ? AND isla_id = ?")
    .bind(ctx.ahora, ctx.espacio, islaId).run();
}
