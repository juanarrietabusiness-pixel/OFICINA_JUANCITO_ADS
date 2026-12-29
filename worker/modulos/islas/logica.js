import { CAMPOS } from "../../../compartido/campos.js";
import { crearCrud } from "../../nucleo/crud.js";

export const islas = crearCrud({ tabla: "islas", prefijo: "is", campos: CAMPOS.islas, nombre: "Esa isla" });
