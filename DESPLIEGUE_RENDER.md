# Despliegue en Render — ZooTec

El proyecto ya está configurado para desplegarse gratis y sin fallas en **Render** como **Static Site** (recomendado: carga instantánea, HTTPS automático, sin *cold starts* y sirviendo las ontologías `.owl` / `.json` con cabeceras CORS y MIME correctas).

---

## Paso 1 — Subir el proyecto a GitHub

Abre PowerShell dentro de la carpeta del proyecto (`c:\Users\AVRB9\Downloads\AliciaGod\aplicación`) y ejecuta:

```powershell
git init
git add .
git commit -m "ZooTec: plantilla base con Oso Hormiguero lista para Render"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/TU_REPOSITORIO.git
git push -u origin main
```

*(Nota: `.gitignore` ya excluye `node_modules/` y `dist/` automáticamente.)*

---

## Paso 2 — Desplegar en Render (2 formas)

### Opción A — Automática con Blueprint (`render.yaml`) — Recomendada
1. Entra a **https://dashboard.render.com/** e inicia sesión con GitHub.
2. Haz clic en **New +** → **Blueprint**.
3. Selecciona tu repositorio de GitHub.
4. Render leerá automáticamente `render.yaml`, configurará todo y te dará tu URL pública:  
   `https://zootec.onrender.com` *(o el nombre que elijas)*.

### Opción B — Manual como Static Site
Si prefieres crearlo manualmente (**New +** → **Static Site**):
* **Build Command:** `npm install && npm run build`
* **Publish Directory:** `dist`
* *(En Redirects/Rewrites)*: Source `/*` → Destination `/index.html` → Action **Rewrite**.

---

## Paso 3 — Cómo agregan sus animales tus compañeros en Render

1. **Prueba inmediata en el celular (sin tocar GitHub):**  
   Cualquiera entra a la URL de Render → pestaña **`.OWL`** → sube su archivo `animal_apellido.owl` y la **foto de su animal** → se valida y aparece en toda la app.
2. **Integración permanente para todo el grupo (Pull Request):**  
   Cada integrante agrega en GitHub:
   * Su ontología en `public/ontologies/animal_apellido.owl`
   * Su foto en `public/images/animal_apellido.jpg`
   * Su registro en `public/ontologies/manifest.json`  
   Al hacer merge a `main`, **Render recompila y publica automáticamente** la app con el nuevo animal visible para todos.

---

## Enlaces directos públicos que quedarán activos en Render
Una vez desplegada tu app en `https://TU-APP.onrender.com`, también podrás compartir directo:
* **Ontología Base:** `https://TU-APP.onrender.com/ontologies/core_base.owl`
* **Ontología Oso Hormiguero:** `https://TU-APP.onrender.com/ontologies/oso_hormiguero.owl`
* **JSON para WebVOWL:** `https://TU-APP.onrender.com/ontologies/oso_hormiguero.json`
