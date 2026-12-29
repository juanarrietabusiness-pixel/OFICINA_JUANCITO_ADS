// Todos los módulos de la oficina. Uno nuevo = su carpeta y una línea aquí.
// Regla de frontera (la vigila una prueba): un módulo solo importa de otro su «logica.js»; el núcleo no importa módulos.
import espacio from "./espacio/indice.js";
import oficina from "./oficina/indice.js";
import islas from "./islas/indice.js";
import clientes from "./clientes/indice.js";
import grupos from "./grupos/indice.js";
import agentes from "./agentes/indice.js";
import rutinas from "./rutinas/indice.js";
import tareas from "./tareas/indice.js";
import aprobaciones from "./aprobaciones/indice.js";
import despertar from "./despertar/indice.js";
import chat from "./chat/indice.js";
import mando from "./mando/indice.js";
import sala from "./sala/indice.js";
import llaves from "./llaves/indice.js";
import motores from "./motores/indice.js";
import senales from "./senales/indice.js";
import guia from "./guia/indice.js";

export const MODULOS = [espacio, oficina, islas, clientes, grupos, agentes, rutinas, tareas, aprobaciones, despertar, mando, chat, sala, llaves, motores, senales, guia];
