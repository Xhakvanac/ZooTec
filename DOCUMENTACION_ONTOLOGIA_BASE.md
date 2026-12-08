# Documentación Oficial de la Ontología Base (`core_base.owl` — v1.2.0)

Este documento es el **contrato semántico obligatorio** que todos los integrantes del grupo deben seguir al modelar su animal en **Protégé**, para asegurar compatibilidad total con la aplicación **ZooTec**, las consultas **SPARQL**, el **Razonador OWL** (HermiT/Pellet) y la visualización en **WebVOWL**.

---

## 1. Identificación y Convenciones Obligatorias

| Campo | Valor Obligatorio |
| :--- | :--- |
| **Archivo Base** | `public/ontologies/core_base.owl` |
| **IRI de la Ontología** | `http://bioontoapp.edu/ontologies/core` |
| **Namespace / Prefijo** | `xmlns:core="http://bioontoapp.edu/ontologies/core#"` |
| **Versión** | `1.2.0` |
| **Nombres de Clases** | `UpperCamelCase`, sin tildes ni caracteres especiales en la URI (ej. `OsoHormigueroGigante`) |
| **Nombres de Propiedades** | `lowerCamelCase`, sin tildes ni caracteres especiales en la URI (ej. `alturaPromedioCm`) |
| **Anotaciones Obligatorias** | `rdfs:label xml:lang="es"` y `rdfs:comment xml:lang="es"` en lenguaje claro y educativo para niños |

---

## 2. Clasificación Principal como Organismos y Superclases Obligatorias

La raíz superior de los seres vivos es **`core:Organismo`**, de la cual hereda `core:Animal` y sus grandes grupos biológicos. Toda clase creada por cada integrante debe conectarse a estas superclases:

| Superclase (URI) | `rdfs:label` (`@es`) | Propósito / Uso Obligatorio |
| :--- | :--- | :--- |
| `core:Organismo` | Organismo | Raíz principal de todo ser vivo representado en la ontología. |
| `core:Animal` *(⊑ `core:Organismo`)* | Animal | Raíz biológica de todos los animales, especies y subespecies del proyecto. |
| `core:Habitat` | Hábitat | Ecosistemas u hogares naturales donde viven los ejemplares. |
| `core:Alimentacion` | Alimentación | Alimentos, plantas o presas que consumen los animales. |
| `core:Taxonomia` | Taxonomía | Categorías científicas formales (clase, orden, familia) conectadas vía `core:perteneceAClase`. |
| `core:EstadoConservacion` | Estado de Conservación | Nivel de amenaza según la lista roja de la UICN. |
| `core:CaracteristicaFisica` | Característica Física | Rasgos corporales, adaptaciones y tipo de reproducción del animal. |

> **¿Por qué `core:Taxonomia` está separada de `core:Animal`?**  
> En OWL, `rdfs:subClassOf` significa *"es un"*: un jaguar **es un** `Animal`, pero **no es** una taxonomía; más bien **pertenece a** una categoría de `core:Taxonomia` mediante la Object Property `core:perteneceAClase`.

### Subclases Estándar Predefinidas en `core_base.owl`

Para garantizar consultas cruzadas y la organización por organismos en el Inicio de **ZooTec**, el archivo base incluye estas subclases listas para usar:

* **Bajo `core:Organismo` → `core:Animal` (Clasificación Principal de Organismo):**
  * `core:Vertebrado` (*Vertebrado*)
    * `core:Mamifero` (*Mamífero*)
    * `core:Ave` (*Ave*)
    * `core:Anfibio` (*Anfibio*)
    * `core:Reptil` (*Reptil*)
    * `core:Pez` (*Pez*)
  * `core:Invertebrado` (*Invertebrado*)
* **Bajo `core:Animal` (Dieta):**
  * `core:Herbivoro` (*Herbívoro*)
  * `core:Carnivoro` (*Carnívoro*)
    * `core:Insectivoro` (*Insectívoro*, subclase de `core:Carnivoro`)
      * `core:Mirmecofago` (*Mirmecófago*, subclase de `core:Insectivoro`)
  * `core:Omnivoro` (*Omnívoro*)
* **Bajo `core:Taxonomia` (Niveles de Linneo):**
  * `core:ClaseBiologica` (*Clase Biológica*, ej. `Mammalia`, `Aves`, `Amphibia`, `Reptilia`)
  * `core:OrdenBiologico` (*Orden Biológico*, ej. `Pilosa`, `Carnivora`, `Accipitriformes`)
  * `core:FamiliaBiologica` (*Familia Biológica*, ej. `Myrmecophagidae`, `Felidae`)
* **Bajo `core:CaracteristicaFisica` → `core:TipoReproduccion` (Reproducción):**
  * `core:Viviparo` (*Vivíparo* — nace del vientre materno)
  * `core:Oviparo` (*Ovíparo* — nace de un huevo)
  * `core:Ovoviviparo` (*Ovovivíparo* — huevo incubado dentro de la madre)
* **Bajo `core:Alimentacion`:**
  * `core:InsectoSocial` (*Insecto Social*)
  * `core:AlimentoVegetal` (*Alimento Vegetal*)
  * `core:PresaVertebrada` (*Presa Vertebrada*)
* **Bajo `core:EstadoConservacion`:**
  * `core:EnPeligroCritico` (*En Peligro Crítico*)
  * `core:EnPeligro` (*En Peligro*)
  * `core:Vulnerable` (*Vulnerable*)
  * `core:PreocupacionMenor` (*Preocupación Menor*)
* **Bajo `core:Habitat`:**
  * `core:SabanaTropical`, `core:BosqueTropical`, `core:BosqueSeco`, `core:SelvaBaja`, `core:SelvaAlta`, `core:Humedal` *(cada integrante puede agregar nuevos hábitats como subclases de `core:Habitat`, ej. `Oceano`, `Desierto`, `Montania`, `Lago`)*.

---

## 3. Clases Disjuntas Obligatorias (`owl:disjointWith` / `owl:AllDisjointClasses`)

Estas **5 particiones disjuntas** están definidas sí o sí en `core_base.owl` para asegurar consistencia lógica bajo **HermiT / Pellet** y evitar clasificaciones contradictorias:

### Bloque 0 — Disjunción de Clasificación Principal de Organismos (Obligatorio)
* `core:Vertebrado` $\perp$ `core:Invertebrado`
* `core:Mamifero` $\perp$ `core:Ave` $\perp$ `core:Anfibio` $\perp$ `core:Reptil` $\perp$ `core:Pez`

### Bloque 1 — Disjunción de Dietas (Obligatorio)
* `core:Herbivoro` $\perp$ `core:Carnivoro` $\perp$ `core:Omnivoro`
* *Nota:* Como `core:Insectivoro` y `core:Mirmecofago` heredan de `core:Carnivoro`, también quedan automáticamente disjuntas de `Herbivoro` y `Omnivoro`.

### Bloque 2 — Disjunción de Estados de Conservación UICN (Obligatorio)
* `core:EnPeligroCritico` $\perp$ `core:EnPeligro` $\perp$ `core:Vulnerable` $\perp$ `core:PreocupacionMenor`

### Bloque 3 — Disjunción de Niveles Taxonómicos (Obligatorio)
* `core:ClaseBiologica` $\perp$ `core:OrdenBiologico` $\perp$ `core:FamiliaBiologica`
* Impide que un mismo taxón sea simultáneamente una Clase y una Familia.

### Bloque 4 — Disjunción de Tipos de Reproducción (Obligatorio)
* `core:Viviparo` $\perp$ `core:Oviparo` $\perp$ `core:Ovoviviparo`
* Garantiza que un tipo de reproducción no pueda ser vivíparo y ovíparo al mismo tiempo.

### Bloque 5 — Disjunción Propia por Integrante (Requerida en cada `.owl`)
Cada integrante debe declarar al menos un bloque `owl:AllDisjointClasses` o `owl:disjointWith` entre las especies o subgrupos de su propio animal.
* *Ejemplo en `oso_hormiguero.owl`:* `OsoHormigueroGigante` $\perp$ `Tamandua` $\perp$ `OsoHormigueroEnano`.

---

## 4. Object Properties (Propiedades de Objeto Compartidas)

Todas las relaciones entre individuos deben utilizar exactamente estas **8 Object Properties** respetando su Dominio y Rango:

| Object Property (URI) | `rdfs:label` (`@es`) | Dominio (`rdfs:domain`) | Rango (`rdfs:range`) | Axioma OWL | Ejemplo de Uso |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `core:tieneHabitat` | vive en | `core:Animal` | `core:Habitat` | — | `:YurumiDelPantanal core:tieneHabitat :SabanaDelPantanal` |
| `core:seAlimentaDe` | se alimenta de | `core:Animal` | `core:Alimentacion` | — | `:YurumiDelPantanal core:seAlimentaDe :TermitaDelCerrado` |
| `core:perteneceAClase` | pertenece a la taxonomía | `core:Animal` | `core:Taxonomia` | — | `:YurumiDelPantanal core:perteneceAClase :FamiliaMyrmecophagidae` |
| `core:esDepredadorDe` | es depredador de | `core:Animal` | `owl:Thing` | `owl:inverseOf core:esPresaDe` | `:YurumiDelPantanal core:esDepredadorDe :HormigaCortadora` |
| `core:esPresaDe` | es presa de | `owl:Thing` *(inferido)* | `core:Animal` *(inferido)* | `owl:inverseOf core:esDepredadorDe` | Se infiere automáticamente al declarar `esDepredadorDe` |
| `core:tieneEstadoConservacion` | estado de conservación | `core:Animal` | `core:EstadoConservacion` | — | `:YurumiDelPantanal core:tieneEstadoConservacion :EstadoVulnerableUICN` |
| `core:poseeCaracteristica` | tiene el rasgo | `core:Animal` | `core:CaracteristicaFisica` | — | `:YurumiDelPantanal core:poseeCaracteristica :RasgoLengua60cm` |
| `core:tieneTipoReproduccion` | tipo de reproducción | `core:Animal` | `core:TipoReproduccion` | — | `:YurumiDelPantanal core:tieneTipoReproduccion :ReproduccionViviparaPlacentaria` |

---

## 5. Data Properties (Especificaciones Físicas, Biológicas y Tipos XSD)

Todos los atributos literales del animal (incluyendo **peso, altura, longitud, sexo y reproducción**) deben respetar exactamente estos nombres y tipos **XSD**:

| Categoría | Data Property (URI) | `rdfs:label` (`@es`) | Tipo XSD (`rdfs:range`) | Obligatoria | Ejemplo de Valor |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **Identificación** | `core:nombreCientifico` | Nombre científico | `xsd:string` | Sí | `"Myrmecophaga tridactyla"` |
| **Física — Peso** | `core:pesoPromedioKg` | Peso promedio (kg) | `xsd:float` | Sí | `"39.5"^^xsd:float` |
| **Física — Altura** | `core:alturaPromedioCm` | Altura promedio (cm) | `xsd:float` | Sí | `"65.0"^^xsd:float` |
| **Física — Longitud** | `core:longitudCm` | Longitud (cm) | `xsd:float` | Recomendada | `"210.0"^^xsd:float` |
| **Biológica — Vida** | `core:esperanzaVidaAnios` | Esperanza de vida (años) | `xsd:integer` | Sí | `"16"^^xsd:integer` |
| **Biológica — Sexo** | `core:sexo` | Sexo | `xsd:string` | Sí | `"Macho"`, `"Hembra"` o `"Macho y Hembra (especie)"` |
| **Reproducción** | `core:periodoGestacionDias` | Gestación / incubación (días) | `xsd:integer` | Recomendada | `"190"^^xsd:integer` |
| **Reproducción — Crías** | `core:criasPorCamada` | Crías por camada / puesta | `xsd:integer` | Sí | `"1"^^xsd:integer` |
| **Reproducción — Crías** | `core:cuidadosCrias` | Cuidado de las crías | `xsd:string` | Recomendada | `"Nace 1 cría que viaja sobre el lomo de su mamá..."` |
| **Ubicación** | `core:regionGeografica` | Región geográfica | `xsd:string` | Recomendada | `"Pantanal (Brasil, Bolivia y Paraguay)"` |
| **Didáctica (UI)** | `core:datoCurioso` | Dato curioso | `xsd:string` | Recomendada | `"¡Come hasta 30,000 insectos al día!"` |
| **Fotografía por Especie** | `core:imagenUrl` | Imagen de la especie | `xsd:string` | Recomendada | `"/images/oso_hormiguero.jpg"` *(o se sube directo en ZooTec)* |
| **Didáctica (UI)** | `core:emojiIcono` | Ícono visual (respaldo) | `xsd:string` | Opcional | `"🐜"` |

*(Todas estas Data Properties tienen como dominio `core:Animal`.)*

---

## 6. Clases Definidas para Inferencia Automática (`owl:equivalentClass`)

Cuando cada integrante pobla sus ejemplares con las propiedades anteriores, el razonador OWL clasifica automáticamente a los animales en estas **7 clases definidas** de `core_base.owl`:

| Clase Inferida | Regla Lógica (`owl:equivalentClass`) |
| :--- | :--- |
| `core:EspeciePrioritariaConservacion` | `Animal` $\sqcap$ ($\exists$ `tieneEstadoConservacion` (`Vulnerable` $\sqcup$ `EnPeligro` $\sqcup$ `EnPeligroCritico`)) |
| `core:EspecialistaInsectivoro` | `Animal` $\sqcap$ ($\exists$ `seAlimentaDe` `InsectoSocial`) |
| `core:DepredadorTope` | `Carnivoro` $\sqcap$ ($\exists$ `esDepredadorDe` `owl:Thing`) |
| `core:AnimalDeGranTamanio` | `Animal` $\sqcap$ ($\exists$ `pesoPromedioKg` `xsd:float[>= 25.0]`) |
| `core:AnimalLongevo` | `Animal` $\sqcap$ ($\exists$ `esperanzaVidaAnios` `xsd:integer[>= 12]`) |
| `core:AnimalViviparo` | `Animal` $\sqcap$ ($\exists$ `tieneTipoReproduccion` `Viviparo`) |
| `core:AnimalOviparo` | `Animal` $\sqcap$ ($\exists$ `tieneTipoReproduccion` `Oviparo`) |

---

## 7. Esquema Visual del Contrato

```mermaid
flowchart LR
    A[core:Animal] -->|core:tieneHabitat| H[core:Habitat]
    A -->|core:seAlimentaDe| AL[core:Alimentacion]
    A -->|core:perteneceAClase| T["core:Taxonomia (Clase / Orden / Familia)"]
    A -->|core:tieneEstadoConservacion| EC[core:EstadoConservacion]
    A -->|core:poseeCaracteristica| CF[core:CaracteristicaFisica]
    A -->|core:tieneTipoReproduccion| TR["core:TipoReproduccion (Vivíparo / Ovíparo / Ovovivíparo)"]
    A -->|core:esDepredadorDe ↔ core:esPresaDe| TH[owl:Thing / Presa]
```

---

## 8. Checklist de Entrega para Cada Integrante

1. Descarga `core_base.owl` (v1.1.0) y úsalo como base o impórtalo en **Protégé** (`http://bioontoapp.edu/ontologies/core#`).
2. Nombrado de archivo: `animal_apellido.owl` (en formato RDF/XML o Turtle `.ttl`).
3. Hereda de las **6 superclases** y respeta las **4 particiones disjuntas** (sin mezclar dieta, conservación, niveles taxonómicos ni tipo de reproducción).
4. Agrega al menos **1 disjunción propia**, **1 restricción** (`owl:someValuesFrom` / `owl:allValuesFrom`) y **1 clase equivalente** (`owl:equivalentClass`) de tu animal.
5. Pobla mínimo **3 ejemplares concretos (ABox)** llenando sus especificaciones físicas y biológicas (`nombreCientifico`, `pesoPromedioKg`, `alturaPromedioCm`, `esperanzaVidaAnios`, `sexo`, `tieneTipoReproduccion`, `periodoGestacionDias`, `criasPorCamada`).
6. Añade `rdfs:label` y `rdfs:comment` en español (`xml:lang="es"`) en todas tus clases, propiedades e individuos.
7. Ejecuta el razonador **HermiT** o **Pellet** en Protégé verificando **0 clases insatisfacibles** y súbelo mediante Pull Request a `public/ontologies/` (o pruébalo directo en la pestaña **`.OWL`** de **ZooTec**).
