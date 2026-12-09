# Despliegue en Render + Base de Datos Compartida (Supabase) — ZooTec

Con esta configuración, **cualquier integrante que entre a tu enlace de Render desde su celular o PC** podrá subir su archivo `.owl` y las fotos de cada especie, y **todos los demás lo verán automáticamente**.

---

## Paso 1 — Crear la Base de Datos gratis en Supabase (2 minutos)

1. Entra a **https://supabase.com/** → inicia sesión (puedes usar GitHub) → clic en **New Project**.
2. Ponle nombre `zootec-db`, elige una contraseña y crea el proyecto.
3. En el menú izquierdo de Supabase ve a **SQL Editor** → **New query**.
4. Copia y pega todo el contenido del archivo **`supabase/schema.sql`** de este proyecto y presiona **Run** (debe decir `Success`).
5. Ahora ve en el menú izquierdo a **Project Settings** (ícono de engrane ⚙️) → **Data API** (o **API**) y copia estos 2 datos:
   * **Project URL** (ej. `https://abcdefghijk.supabase.co`)
   * **anon / public key** (o *Publishable key*)

---

## Paso 2 — Subir los nuevos cambios a GitHub

Abre PowerShell en la carpeta del proyecto (`c:\Users\AVRB9\Downloads\AliciaGod\aplicación`) y ejecuta:

```powershell
git add .
git commit -m "ZooTec: fotos por especie, organismos, crias y BDD compartida Supabase"
git push origin main
```

---

## Paso 3 — Conectar la BDD en Render y actualizar la app

1. Entra a tu servicio **`zootec`** en **https://dashboard.render.com/**.
2. En el menú izquierdo del servicio haz clic en **Environment**.
3. Agrega estas **2 variables de entorno** (Environment Variables):
   * `VITE_SUPABASE_URL` → pega tu **Project URL** de Supabase
   * `VITE_SUPABASE_ANON_KEY` → pega tu **anon public key** de Supabase
4. Haz clic en **Save Changes**.
5. Arriba a la derecha haz clic en **Manual Deploy** → **Clear build cache & deploy** (para que Vite compile con las 2 variables nuevas).

> **Importante:** En Vite las variables `VITE_...` se inyectan durante el `build`. Por eso es obligatorio hacer un **Deploy** después de guardar las variables en Render.

---

## Paso 4 — Verificar que todos ven los animales

1. Abre tu enlace público de Render (en **Services → zootec**, debajo del título arriba a la izquierda).
2. Entra a la pestaña **`.OWL`**: arriba debe aparecer el banner verde:  
   **`Base de Datos Compartida (Supabase) Conectada`**.
3. Sube ahí el archivo corregido `public/ontologies/aura_tinosa_romero.owl` junto con las fotos de sus especies y presiona **`Guardar y Compartir con Todo el Equipo`**.
4. Abre el mismo link desde otro celular o en ventana de incógnito: **verás el Oso Hormiguero + el Aura Tiñosa y todas sus especies en Inicio, Mapa WebVOWL, Consultas y el juego ¿Quién Soy?**

---

## Enlaces directos públicos activos en Render
* **Ontología Base:** `https://TU-LINK.onrender.com/ontologies/core_base.owl`
* **Ontología Oso Hormiguero:** `https://TU-LINK.onrender.com/ontologies/oso_hormiguero.owl`
* **JSON para WebVOWL:** `https://TU-LINK.onrender.com/ontologies/oso_hormiguero.json`
