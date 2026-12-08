# Guía para Integrantes — Cómo agregar tu archivo `.owl` a ZooTec

Cada integrante del equipo solo necesita modelar la ontología de su animal en **Protégé** siguiendo el esquema común (`core_base.owl`) y guardarla como `animal_apellido.owl`.

## 1. Requisitos del archivo `.owl` (Protégé + HermiT/Pellet)

1. **Importar o usar el namespace base:**
   `xmlns:core="http://bioontoapp.edu/ontologies/core#"`
2. **Heredar de las superclases obligatorias:**
   - `core:Animal` (y una dieta disjunta: `core:Herbivoro`, `core:Carnivoro`, `core:Omnivoro` o `core:Insectivoro`)
   - `core:Habitat`
   - `core:Alimentacion`
   - `core:Taxonomia`
   - `core:EstadoConservacion` (`core:EnPeligroCritico`, `core:EnPeligro`, `core:Vulnerable`, `core:PreocupacionMenor`)
   - `core:CaracteristicaFisica`
3. **Usar las propiedades compartidas (en `lowerCamelCase`, sin tildes en URIs):**
   - *Object Properties:* `core:tieneHabitat`, `core:seAlimentaDe`, `core:perteneceAClase`, `core:esDepredadorDe`, `core:tieneEstadoConservacion`, `core:poseeCaracteristica`, `core:tieneTipoReproduccion`.
   - *Data Properties:* `core:nombreCientifico` (`xsd:string`), `core:pesoPromedioKg` (`xsd:float`), `core:alturaPromedioCm` (`xsd:float`), `core:longitudCm` (`xsd:float`), `core:esperanzaVidaAnios` (`xsd:integer`), `core:sexo` (`xsd:string`), `core:periodoGestacionDias` (`xsd:integer`), `core:criasPorCamada` (`xsd:integer`), `core:regionGeografica` (`xsd:string`), `core:datoCurioso` (`xsd:string`), `core:emojiIcono` (`xsd:string`).
   - *(Consulta el contrato completo en `DOCUMENTACION_ONTOLOGIA_BASE.md`.)*
4. **Incluir axiomas mínimos:**
   - Clases disjuntas (`owl:disjointWith` o `owl:AllDisjointClasses`).
   - Restricciones (`owl:someValuesFrom` y/o `owl:allValuesFrom`).
   - Al menos una clase definida con `owl:equivalentClass` para disparar inferencias automáticas.
5. **Poblar individuos reales (ABox):**
   - Mínimo 3 ejemplares/subespecies concretas con `rdfs:label` (`xml:lang="es"`) y `rdfs:comment` (`xml:lang="es"`) redactados de forma clara y didáctica para niños.
6. **Validar en Protégé:** Ejecutar el razonador **HermiT** o **Pellet** sin clases insatisfacibles.

## 2. Dos formas de integrar tu `.owl` en la app

### Opción A — Sin tocar código (desde la app móvil)
1. Abre la pestaña **Cargar .OWL** en la app.
2. Selecciona tu archivo `.owl` (RDF/XML o Turtle `.ttl`) o pega el enlace **GitHub Raw**.
3. La app ejecutará el **Validador de Esquema**, el **Razonador OWL** y añadirá tu animal automáticamente al Directorio, Mapa/Grafo, Consultas Avanzadas (SPARQL) y Trivia.

### Opción B — Integración permanente en el repositorio (Pull Request)
1. Copia tu archivo en `public/ontologies/animal_apellido.owl`.
2. Registra una entrada en `public/ontologies/manifest.json`:
   ```json
   {
     "id": "jaguar_garcia",
     "file": "/ontologies/jaguar_garcia.owl",
     "animalName": "Jaguar",
     "author": "Ana García",
     "role": "Integrante",
     "accentColor": "#d97706",
     "emoji": "🐆"
   }
   ```
3. ¡Listo! La app lo cargará automáticamente al iniciar.
