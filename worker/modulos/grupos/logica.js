import { CAMPOS } from "../../../compartido/campos.js";
import { crearCrud } from "../../nucleo/crud.js";

export const grupos = crearCrud({ tabla: "grupos", prefijo: "gr", campos: CAMPOS.grupos, nombre: "Ese grupo" });
