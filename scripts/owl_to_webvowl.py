#!/usr/bin/env python3
"""
Convierte una ontología OWL (RDF/XML) + core_base.owl al formato JSON
compatible con WebVOWL (v1.1.7 / VOWL 2.0).

Uso:
    python scripts/owl_to_webvowl.py public/ontologies/oso_hormiguero.owl public/ontologies/oso_hormiguero.json
"""

import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

RDF = "http://www.w3.org/1999/02/22-rdf-syntax-ns#"
RDFS = "http://www.w3.org/2000/01/rdf-schema#"
OWL = "http://www.w3.org/2002/07/owl#"
XSD = "http://www.w3.org/2001/XMLSchema#"
DC = "http://purl.org/dc/elements/1.1/"
XML_LANG = "{http://www.w3.org/XML/1998/namespace}lang"


def local_name(uri: str) -> str:
    if "#" in uri:
        return uri.rsplit("#", 1)[1]
    if "/" in uri:
        return uri.rsplit("/", 1)[1]
    return uri


def base_iri(uri: str) -> str:
    if "#" in uri:
        return uri.rsplit("#", 1)[0]
    if "/" in uri:
        return uri.rsplit("/", 1)[0]
    return uri


def parse_owl_file(path: Path):
    tree = ET.parse(path)
    root = tree.getroot()

    meta = {
        "iri": "",
        "title": "",
        "comment": "",
        "creator": "",
        "version": "1.0.0",
    }
    classes = {}       # uri -> {label, comment, super: set, disjoint: set, equiv_desc: list}
    obj_props = {}     # uri -> {label, comment, domain, range, inverse}
    data_props = {}    # uri -> {label, comment, domain, range}
    individuals = {}   # uri -> {label, comment, types: set}
    disjoint_pairs = []

    def ensure_class(uri: str):
        if uri not in classes:
            classes[uri] = {
                "label": {},
                "comment": {},
                "super": set(),
                "disjoint": set(),
                "is_defined": False,
                "source": path.stem,
            }
        return classes[uri]

    for el in root:
        tag = el.tag
        about = el.attrib.get(f"{{{RDF}}}about", "")

        # Ontology header
        if tag == f"{{{OWL}}}Ontology":
            meta["iri"] = about
            for ch in el:
                txt = (ch.text or "").strip()
                if ch.tag == f"{{{RDFS}}}label" and txt:
                    meta["title"] = txt
                elif ch.tag == f"{{{RDFS}}}comment" and txt:
                    meta["comment"] = txt
                elif ch.tag == f"{{{DC}}}creator" and txt:
                    meta["creator"] = txt
                elif ch.tag == f"{{{OWL}}}versionInfo" and txt:
                    meta["version"] = txt

        # Classes
        elif tag == f"{{{OWL}}}Class" and about:
            c = ensure_class(about)
            c["source"] = path.stem
            for ch in el:
                lang = ch.attrib.get(XML_LANG, "es")
                txt = (ch.text or "").strip()
                res = ch.attrib.get(f"{{{RDF}}}resource", "")
                if ch.tag == f"{{{RDFS}}}label" and txt:
                    c["label"][lang] = txt
                elif ch.tag == f"{{{RDFS}}}comment" and txt:
                    c["comment"][lang] = txt
                elif ch.tag == f"{{{RDFS}}}subClassOf" and res:
                    c["super"].add(res)
                elif ch.tag == f"{{{OWL}}}disjointWith" and res:
                    c["disjoint"].add(res)
                    disjoint_pairs.append((about, res))
                elif ch.tag == f"{{{OWL}}}equivalentClass":
                    c["is_defined"] = True

        # Object Properties
        elif tag == f"{{{OWL}}}ObjectProperty" and about:
            p = obj_props.setdefault(
                about,
                {"label": {}, "comment": {}, "domain": "", "range": "", "inverse": "", "source": path.stem},
            )
            for ch in el:
                lang = ch.attrib.get(XML_LANG, "es")
                txt = (ch.text or "").strip()
                res = ch.attrib.get(f"{{{RDF}}}resource", "")
                if ch.tag == f"{{{RDFS}}}label" and txt:
                    p["label"][lang] = txt
                elif ch.tag == f"{{{RDFS}}}comment" and txt:
                    p["comment"][lang] = txt
                elif ch.tag == f"{{{RDFS}}}domain" and res:
                    p["domain"] = res
                elif ch.tag == f"{{{RDFS}}}range" and res:
                    p["range"] = res
                elif ch.tag == f"{{{OWL}}}inverseOf" and res:
                    p["inverse"] = res

        # Datatype Properties
        elif tag == f"{{{OWL}}}DatatypeProperty" and about:
            p = data_props.setdefault(
                about,
                {"label": {}, "comment": {}, "domain": "", "range": f"{XSD}string", "source": path.stem},
            )
            for ch in el:
                lang = ch.attrib.get(XML_LANG, "es")
                txt = (ch.text or "").strip()
                res = ch.attrib.get(f"{{{RDF}}}resource", "")
                if ch.tag == f"{{{RDFS}}}label" and txt:
                    p["label"][lang] = txt
                elif ch.tag == f"{{{RDFS}}}comment" and txt:
                    p["comment"][lang] = txt
                elif ch.tag == f"{{{RDFS}}}domain" and res:
                    p["domain"] = res
                elif ch.tag == f"{{{RDFS}}}range" and res:
                    p["range"] = res

        # Named Individuals
        elif tag == f"{{{OWL}}}NamedIndividual" and about:
            ind = individuals.setdefault(about, {"label": {}, "comment": {}, "types": set()})
            for ch in el:
                lang = ch.attrib.get(XML_LANG, "es")
                txt = (ch.text or "").strip()
                res = ch.attrib.get(f"{{{RDF}}}resource", "")
                if ch.tag == f"{{{RDFS}}}label" and txt:
                    ind["label"][lang] = txt
                elif ch.tag == f"{{{RDFS}}}comment" and txt:
                    ind["comment"][lang] = txt
                elif ch.tag == f"{{{RDF}}}type" and res:
                    ind["types"].add(res)

        # owl:AllDisjointClasses
        elif tag == f"{{{RDF}}}Description":
            is_all_disj = False
            members = []
            for ch in el:
                res = ch.attrib.get(f"{{{RDF}}}resource", "")
                if ch.tag == f"{{{RDF}}}type" and res == f"{OWL}AllDisjointClasses":
                    is_all_disj = True
                elif ch.tag == f"{{{OWL}}}members":
                    for item in ch:
                        m_uri = item.attrib.get(f"{{{RDF}}}about") or item.attrib.get(f"{{{RDF}}}resource")
                        if m_uri:
                            members.append(m_uri)
            if is_all_disj and len(members) > 1:
                for i in range(len(members)):
                    for j in range(i + 1, len(members)):
                        disjoint_pairs.append((members[i], members[j]))

    return meta, classes, obj_props, data_props, individuals, disjoint_pairs


def build_webvowl_json(core_path: Path, target_path: Path) -> dict:
    core_meta, core_cls, core_obj, core_data, core_inds, core_disj = parse_owl_file(core_path)
    tgt_meta, tgt_cls, tgt_obj, tgt_data, tgt_inds, tgt_disj = parse_owl_file(target_path)

    # Merge dictionaries (target overrides metadata & adds its entities)
    classes = {}
    for uri, data in core_cls.items():
        classes[uri] = {**data, "super": set(data["super"]), "is_external": True}
    for uri, data in tgt_cls.items():
        if uri in classes:
            classes[uri]["super"].update(data["super"])
            classes[uri]["label"].update(data["label"])
            classes[uri]["comment"].update(data["comment"])
            classes[uri]["is_external"] = False
        else:
            classes[uri] = {**data, "super": set(data["super"]), "is_external": False}

    obj_props = {**core_obj, **tgt_obj}
    data_props = {**core_data, **tgt_data}
    individuals = {**core_inds, **tgt_inds}

    # Deduplicate unordered disjoint pairs
    disjoint_set = set()
    for a, b in core_disj + tgt_disj:
        if a != b and a in classes and b in classes:
            pair = tuple(sorted([a, b]))
            disjoint_set.add(pair)

    # Map individuals to their direct classes
    class_individuals = {uri: [] for uri in classes}
    for ind_uri, ind_data in individuals.items():
        lbl = dict(ind_data["label"])
        lbl["IRI-based"] = local_name(ind_uri)
        ind_obj = {
            "iri": ind_uri,
            "baseIri": base_iri(ind_uri),
            "labels": lbl,
        }
        for t_uri in ind_data["types"]:
            if t_uri in class_individuals:
                class_individuals[t_uri].append(ind_obj)

    # Build WebVOWL node IDs
    class_id_map = {}
    vowl_classes = []
    vowl_class_attrs = []
    node_counter = 0

    def next_id(prefix: str = "node") -> str:
        nonlocal node_counter
        node_counter += 1
        return f"{prefix}{node_counter}"

    # Pre-assign IDs to all classes
    for uri in classes:
        class_id_map[uri] = next_id("class")

    # Ensure owl:Thing node if any property lacks domain/range
    thing_uri = f"{OWL}Thing"
    needs_thing = any(
        (not p["domain"] or p["domain"] == thing_uri or not p["range"] or p["range"] == thing_uri)
        for p in obj_props.values()
    )
    if needs_thing and thing_uri not in class_id_map:
        thing_id = next_id("thing")
        class_id_map[thing_uri] = thing_id
        vowl_classes.append({"id": thing_id, "type": "owl:Thing"})
        vowl_class_attrs.append({
            "id": thing_id,
            "iri": thing_uri,
            "baseIri": "http://www.w3.org/2002/07/owl",
            "label": {"IRI-based": "Thing", "es": "Entidad (owl:Thing)"},
        })

    # Compute super/sub class ID maps
    sub_map = {uri: [] for uri in classes}
    for uri, data in classes.items():
        for sup in data["super"]:
            if sup in sub_map:
                sub_map[sup].append(class_id_map[uri])

    for uri, data in classes.items():
        cid = class_id_map[uri]
        vowl_classes.append({"id": cid, "type": "owl:Class"})

        lbl = dict(data["label"])
        lbl["IRI-based"] = local_name(uri)
        attr = {
            "id": cid,
            "iri": uri,
            "baseIri": base_iri(uri),
            "label": lbl,
            "instances": len(class_individuals.get(uri, [])),
        }
        if data["comment"]:
            attr["comment"] = dict(data["comment"])
        if class_individuals.get(uri):
            attr["individuals"] = class_individuals[uri]
        if data["is_external"]:
            attr["attributes"] = ["external"]
        if sub_map.get(uri):
            attr["subClasses"] = sub_map[uri]
        super_ids = [class_id_map[s] for s in data["super"] if s in class_id_map]
        if super_ids:
            attr["superClasses"] = super_ids

        vowl_class_attrs.append(attr)

    # Build WebVOWL Properties
    vowl_props = []
    vowl_prop_attrs = []
    prop_counter = 0

    def next_prop_id() -> str:
        nonlocal prop_counter
        prop_counter += 1
        return f"prop{prop_counter}"

    # 1. SubClassOf edges
    for uri, data in classes.items():
        for sup in sorted(data["super"]):
            if sup in class_id_map:
                pid = next_prop_id()
                vowl_props.append({"id": pid, "type": "rdfs:SubClassOf"})
                vowl_prop_attrs.append({
                    "id": pid,
                    "domain": class_id_map[uri],
                    "range": class_id_map[sup],
                })

    # 2. Object Properties (infer missing domain/range from owl:inverseOf)
    for uri, data in obj_props.items():
        inv_uri = data.get("inverse", "")
        if inv_uri and inv_uri in obj_props:
            inv = obj_props[inv_uri]
            if not data["domain"] and inv.get("range"):
                data["domain"] = inv["range"]
            if not data["range"] and inv.get("domain"):
                data["range"] = inv["domain"]

    obj_prop_ids = {uri: next_prop_id() for uri in obj_props}
    for uri, data in obj_props.items():
        pid = obj_prop_ids[uri]
        dom_uri = data["domain"] if data["domain"] in class_id_map else thing_uri
        rng_uri = data["range"] if data["range"] in class_id_map else thing_uri
        lbl = dict(data["label"])
        lbl["IRI-based"] = local_name(uri)

        vowl_props.append({"id": pid, "type": "owl:objectProperty"})
        pattr = {
            "id": pid,
            "iri": uri,
            "baseIri": base_iri(uri),
            "label": lbl,
            "domain": class_id_map[dom_uri],
            "range": class_id_map[rng_uri],
            "attributes": ["object"] + (["external"] if data["source"] == core_path.stem else []),
        }
        if data["comment"]:
            pattr["comment"] = dict(data["comment"])
        if data["inverse"] and data["inverse"] in obj_prop_ids:
            pattr["inverse"] = obj_prop_ids[data["inverse"]]
        vowl_prop_attrs.append(pattr)

    # 3. Datatype Properties (each gets its own rdfs:Datatype node per WebVOWL spec)
    for uri, data in data_props.items():
        pid = next_prop_id()
        dt_id = next_id("datatype")
        dt_uri = data["range"] or f"{XSD}string"
        dt_name = local_name(dt_uri)

        vowl_classes.append({"id": dt_id, "type": "rdfs:Datatype"})
        vowl_class_attrs.append({
            "id": dt_id,
            "iri": dt_uri,
            "baseIri": base_iri(dt_uri),
            "label": {"IRI-based": dt_name},
        })

        dom_uri = data["domain"] if data["domain"] in class_id_map else thing_uri
        lbl = dict(data["label"])
        lbl["IRI-based"] = local_name(uri)

        vowl_props.append({"id": pid, "type": "owl:datatypeProperty"})
        pattr = {
            "id": pid,
            "iri": uri,
            "baseIri": base_iri(uri),
            "label": lbl,
            "domain": class_id_map[dom_uri],
            "range": dt_id,
            "attributes": ["datatype"] + (["external"] if data["source"] == core_path.stem else []),
        }
        if data["comment"]:
            pattr["comment"] = dict(data["comment"])
        vowl_prop_attrs.append(pattr)

    # 4. DisjointWith edges
    for a, b in sorted(disjoint_set):
        pid = next_prop_id()
        vowl_props.append({"id": pid, "type": "owl:disjointWith"})
        vowl_prop_attrs.append({
            "id": pid,
            "domain": class_id_map[a],
            "range": class_id_map[b],
        })

    result = {
        "_comment": "Generado para WebVOWL (VOWL 2.0 / compatible con WebVOWL 1.1.7) desde core_base.owl + " + target_path.name,
        "header": {
            "languages": ["es", "undefined"],
            "baseIris": [
                "http://www.w3.org/2000/01/rdf-schema",
                "http://www.w3.org/2001/XMLSchema",
                "http://bioontoapp.edu/ontologies/core",
                tgt_meta["iri"] or f"http://bioontoapp.edu/ontologies/{target_path.stem}",
            ],
            "title": {
                "es": tgt_meta["title"] or target_path.stem
            },
            "iri": tgt_meta["iri"] or f"http://bioontoapp.edu/ontologies/{target_path.stem}",
            "version": tgt_meta["version"] or "1.0.0",
            "author": [tgt_meta["creator"] or "Integrante"],
            "description": {
                "es": tgt_meta["comment"] or "Ontología generada para ZooTec."
            },
        },
        "namespace": [
            {"name": "core", "iri": "http://bioontoapp.edu/ontologies/core#"},
            {"name": target_path.stem, "iri": (tgt_meta["iri"] or f"http://bioontoapp.edu/ontologies/{target_path.stem}") + "#"},
            {"name": "xsd", "iri": XSD},
            {"name": "owl", "iri": OWL},
            {"name": "rdfs", "iri": RDFS},
        ],
        "class": vowl_classes,
        "classAttribute": vowl_class_attrs,
        "property": vowl_props,
        "propertyAttribute": vowl_prop_attrs,
    }
    return result


def main():
    core_path = Path("public/ontologies/core_base.owl")
    target_path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("public/ontologies/oso_hormiguero.owl")
    output_path = Path(sys.argv[2]) if len(sys.argv) > 2 else target_path.with_suffix(".json")

    vowl_json = build_webvowl_json(core_path, target_path)
    output_path.write_text(json.dumps(vowl_json, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"OK -> {output_path}")
    print(f"   Nodos (clases + datatypes): {len(vowl_json['class'])}")
    print(f"   Propiedades / aristas     : {len(vowl_json['property'])}")


if __name__ == "__main__":
    main()
