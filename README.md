# Radar SOCOMB · Tablero

Tablero web del Radar SOCOMB (Bluwall Sistemas Ligeros). Es una sola página (`index.html`) que lee y escribe en Supabase con inicio de sesión. Los datos los alimenta cada viernes la tarea programada del radar; el equipo comercial captura estados, utilidad, revisión de contactos y notas desde aquí.

- Los datos no viven en este repositorio: viven en Supabase, protegidos por reglas de acceso por usuario.
- La clave que aparece en `index.html` es la clave pública (publishable) de Supabase; no da acceso por sí sola.

La página se publica con GitHub Pages desde la rama main.

## Prospección de obras (`prospeccion/`)

Mapa, obras y empresas que cruzan BIMSA, el Radar y los reportes de freelancers. Usa la misma cuenta del Radar; solo entra el rol admin. La pestaña Datos tiene la carga, el manual del Excel y el respaldo.

- El administrador carga el Excel de BIMSA desde la página; cada carga queda guardada en Supabase (`prosp_bimsa_cargas`).
- El Radar se lee en vivo. Los freelancers se guardan en `prosp_freelancers`.
- En este repositorio no hay datos de obras ni de contactos.
