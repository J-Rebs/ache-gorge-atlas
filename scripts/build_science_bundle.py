#!/usr/bin/env python3
"""
Compile verified RCSB PDB 4EY7, PubChem, ChEMBL, Ensembl, GTEx v10, and PubMed
raw outputs (fetched via Antigravity Science Skills) into compact static JSON
bundles under public/data/ for the AChE Gorge Atlas web app.
"""
from __future__ import annotations

import json
import math
import statistics
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "scripts" / "raw"
OUT = ROOT / "public" / "data"
OUT.mkdir(parents=True, exist_ok=True)

# Key functional residues lining the 20 Å human AChE aromatic gorge (4EY7 numbering)
KEY_RESIDUES: dict[int, dict[str, Any]] = {
    72:  {"role": "pas",      "label": "Tyr72",  "note": "Aromatic rim of the peripheral anionic site (PAS) guarding the gorge entrance."},
    74:  {"role": "pas",      "label": "Asp74",  "note": "Acidic gatekeeper at the PAS/mid-gorge transition; helps electrostatically steer ACh and anchor the water network."},
    86:  {"role": "cas",      "label": "Trp86",  "note": "Floor of the catalytic anionic site (CAS); forms tight π–π stacking with donepezil's benzyl ring."},
    121: {"role": "oxyanion", "label": "Gly121", "note": "Backbone NH donates an H-bond to stabilize the tetrahedral oxyanion intermediate."},
    122: {"role": "oxyanion", "label": "Gly122", "note": "Partner backbone NH in the 3-point oxyanion hole alongside Gly121 and Ala204."},
    124: {"role": "gorge",    "label": "Tyr124", "note": "Mid-gorge aromatic lining residue that shapes the narrow bottleneck above the active site."},
    133: {"role": "cas",      "label": "Tyr133", "note": "Contributes polar and aromatic wall geometry around the choline-binding CAS floor."},
    202: {"role": "cas",      "label": "Glu202", "note": "Key acidic residue flanking Ser203; tunes catalytic triad electrostatics and water ordering."},
    203: {"role": "triad",    "label": "Ser203", "note": "Catalytic nucleophile whose OG hydroxyl attacks the carbonyl carbon of acetylcholine."},
    204: {"role": "oxyanion", "label": "Ala204", "note": "Third backbone amide NH contributing to the oxyanion hole stabilization pocket."},
    236: {"role": "acyl",     "label": "Trp236", "note": "Supports the hydrophobic wall behind the acyl pocket and Ser203."},
    286: {"role": "pas",      "label": "Trp286", "note": "Signature PAS aromatic anchor; forms face-to-face π–π stacking with donepezil's dimethoxyindanone ring."},
    295: {"role": "acyl",     "label": "Phe295", "note": "Acyl-pocket gatekeeper; its backbone amide NH forms the direct 2.94 Å H-bond with donepezil's carbonyl O24."},
    297: {"role": "acyl",     "label": "Phe297", "note": "Restricts acyl-pocket volume, conferring selectivity for acetylcholine over larger butyrylcholine."},
    334: {"role": "triad",    "label": "Glu334", "note": "Buried acidic member of the catalytic triad; polarizes His447 through a strong H-bond."},
    337: {"role": "gorge",    "label": "Tyr337", "note": "Mobile mid-gorge swinging gate; engages donepezil's piperidine N14 via cation–π and HOH931 water bridge."},
    338: {"role": "gorge",    "label": "Phe338", "note": "Lines the tight aromatic bottleneck facing Tyr124 and Tyr341."},
    341: {"role": "pas",      "label": "Tyr341", "note": "Spans the upper gorge wall; forms aromatic packing with the indanone and H-bonds to HOH931."},
    439: {"role": "cas",      "label": "Trp439", "note": "Secondary aromatic wall residue framing the deep active-site floor."},
    447: {"role": "triad",    "label": "His447", "note": "General acid–base catalyst; abstracts the proton from Ser203.OG and relays charge toward Glu334."},
    449: {"role": "cas",      "label": "Tyr449", "note": "Helps orient Trp86 at the bottom of the CAS gorge floor."},
}

INDANONE_ATOMS = {"C1", "C2", "C3", "C4", "C5", "C6", "C7", "C8", "C9", "O24", "O25", "C26", "O27", "C28"}
PIPERIDINE_ATOMS = {"C10", "C11", "C12", "C13", "N14", "C15", "C16"}
BENZYL_ATOMS = {"C17", "C18", "C19", "C20", "C21", "C22", "C23"}

COVALENT_CUTOFF = 1.92
COVALENT_SPECIAL = 2.05


def round3(v: float) -> float:
    return round(v, 3)


def dist3(a: list[float], b: list[float]) -> float:
    return math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)


def centroid(pts: list[list[float]]) -> list[float]:
    n = len(pts)
    return [sum(p[i] for p in pts) / n for i in range(3)]


def normal_of_points(pts: list[list[float]]) -> list[float]:
    """Approximate ring normal using three well-spaced ring atoms."""
    if len(pts) < 3:
        return [0.0, 1.0, 0.0]
    p0, p1, p2 = pts[0], pts[len(pts) // 3], pts[(2 * len(pts)) // 3]
    u = [p1[i] - p0[i] for i in range(3)]
    v = [p2[i] - p0[i] for i in range(3)]
    nx = u[1] * v[2] - u[2] * v[1]
    ny = u[2] * v[0] - u[0] * v[2]
    nz = u[0] * v[1] - u[1] * v[0]
    mag = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
    return [round3(nx / mag), round3(ny / mag), round3(nz / mag)]


def infer_bonds(atoms: list[dict[str, Any]]) -> list[list[int]]:
    bonds: list[list[int]] = []
    for i in range(len(atoms)):
        ai = atoms[i]
        for j in range(i + 1, len(atoms)):
            aj = atoms[j]
            cutoff = COVALENT_SPECIAL if (ai["elem"] == "S" or aj["elem"] == "S") else COVALENT_CUTOFF
            d = dist3(ai["pos"], aj["pos"])
            if 0.4 < d <= cutoff:
                bonds.append([i, j])
    return bonds


def parse_pdb_4ey7(pdb_path: Path) -> dict[str, Any]:
    lines = pdb_path.read_text(encoding="utf-8").splitlines()

    helix_ranges: list[tuple[int, int]] = []
    sheet_ranges: list[tuple[int, int]] = []
    title_parts: list[str] = []
    resolution = 2.35
    method = "X-RAY DIFFRACTION"

    for line in lines:
        rec = line[:6].strip()
        if rec == "TITLE":
            title_parts.append(line[10:].strip())
        elif rec == "EXPDTA":
            method = line[10:].strip()
        elif rec == "REMARK" and line.startswith("REMARK   2 RESOLUTION."):
            for tok in line[22:].split():
                try:
                    resolution = float(tok)
                    break
                except ValueError:
                    pass
        elif rec == "HELIX" and line[19:20] == "A":
            helix_ranges.append((int(line[21:25]), int(line[33:37])))
        elif rec == "SHEET" and line[21:22] == "A":
            sheet_ranges.append((int(line[22:26]), int(line[33:37])))

    def ss_for(resi: int) -> str:
        for s, e in helix_ranges:
            if s <= resi <= e:
                return "H"
        for s, e in sheet_ranges:
            if s <= resi <= e:
                return "E"
        return "C"

    # First pass: collect E20 (Chain A) to compute origin offset
    e20_raw: list[dict[str, Any]] = []
    waters_raw: dict[int, dict[str, Any]] = {}
    backbone_raw: list[dict[str, Any]] = []
    residues_raw: dict[int, list[dict[str, Any]]] = {}
    res_names: dict[int, str] = {}

    for line in lines:
        rec = line[:6].strip()
        if rec not in ("ATOM", "HETATM"):
            continue
        if line[21:22] != "A":
            continue
        alt = line[16:17]
        if alt not in (" ", "A"):
            continue

        atom_name = line[12:16].strip()
        res_name = line[17:20].strip()
        resi = int(line[22:26])
        x = float(line[30:38])
        y = float(line[38:46])
        z = float(line[46:54])
        elem = line[76:78].strip().upper() or atom_name[0]
        if elem == "H":
            continue

        if rec == "HETATM" and res_name == "E20":
            if atom_name in INDANONE_ATOMS:
                moiety = "indanone"
            elif atom_name in PIPERIDINE_ATOMS:
                moiety = "piperidine"
            elif atom_name in BENZYL_ATOMS:
                moiety = "benzyl"
            else:
                moiety = "linker"
            e20_raw.append({
                "name": atom_name,
                "elem": elem,
                "pos": [x, y, z],
                "moiety": moiety,
            })
        elif rec == "HETATM" and res_name == "HOH":
            waters_raw[resi] = {"resi": resi, "name": f"HOH{resi}", "elem": "O", "pos": [x, y, z]}
        elif rec == "ATOM":
            if atom_name == "CA":
                backbone_raw.append({
                    "resi": resi,
                    "resn": res_name,
                    "ss": ss_for(resi),
                    "pos": [x, y, z],
                })
            if resi in KEY_RESIDUES:
                res_names[resi] = res_name
                residues_raw.setdefault(resi, []).append({
                    "name": atom_name,
                    "elem": elem,
                    "pos": [x, y, z],
                })

    origin = centroid([a["pos"] for a in e20_raw])

    def shift(p: list[float]) -> list[float]:
        return [round3(p[0] - origin[0]), round3(p[1] - origin[1]), round3(p[2] - origin[2])]

    # Shift everything to be centered on E20 centroid
    backbone = [{**b, "pos": shift(b["pos"])} for b in backbone_raw]
    ligand_atoms = [{**a, "pos": shift(a["pos"])} for a in e20_raw]
    ligand_bonds = infer_bonds(ligand_atoms)
    lig_by_name = {a["name"]: a for a in ligand_atoms}

    residues_out: list[dict[str, Any]] = []
    res_atom_map: dict[tuple[int, str], dict[str, Any]] = {}
    res_by_id: dict[int, dict[str, Any]] = {}
    for resi in sorted(KEY_RESIDUES):
        if resi not in residues_raw:
            continue
        atoms = [{**a, "pos": shift(a["pos"])} for a in residues_raw[resi]]
        bonds = infer_bonds(atoms)
        meta = KEY_RESIDUES[resi]
        ca_atom = next((a for a in atoms if a["name"] == "CA"), atoms[0])
        sidechain_pts = [a["pos"] for a in atoms if a["name"] not in ("N", "CA", "C", "O")] or [ca_atom["pos"]]
        entry = {
            "id": f"{res_names[resi]}{resi}",
            "resi": resi,
            "resn": res_names[resi],
            "label": meta["label"],
            "role": meta["role"],
            "note": meta["note"],
            "center": [round3(v) for v in centroid(sidechain_pts)],
            "ca": ca_atom["pos"],
            "atoms": atoms,
            "bonds": bonds,
        }
        residues_out.append(entry)
        res_by_id[resi] = entry
        for a in atoms:
            res_atom_map[(resi, a["name"])] = a

    # Select key ordered bridging waters around E20 (plus HOH856 and HOH793 second shell)
    selected_water_ids = [931, 953, 856, 793]
    waters_out: list[dict[str, Any]] = []
    water_by_id: dict[int, dict[str, Any]] = {}
    water_notes = {
        931: "Critical conserved water bridging donepezil's piperidine N14 (3.06 Å) to Tyr337.OH (2.45 Å) and Tyr341.OH (2.84 Å).",
        953: "Outer-rim water chelating the dimethoxy substituents O25 (2.84 Å) and O27 (3.30 Å) of donepezil's indanone ring.",
        856: "Second-shell water H-bonded to HOH931 (3.00 Å) reinforcing the mid-gorge solvent network.",
        793: "Second-shell water extending the HOH953 hydrogen-bond relay (2.67 Å) toward bulk solvent.",
    }
    for wid in selected_water_ids:
        if wid in waters_raw:
            w = {
                "id": f"HOH{wid}",
                "resi": wid,
                "pos": shift(waters_raw[wid]["pos"]),
                "shell": 1 if wid in (931, 953) else 2,
                "note": water_notes[wid],
            }
            waters_out.append(w)
            water_by_id[wid] = w

    # Compute exact crystallographic interactions
    interactions: list[dict[str, Any]] = []

    def add_interaction(
        iid: str,
        itype: str,
        from_label: str,
        to_label: str,
        p1: list[float],
        p2: list[float],
        note: str,
        extra: dict[str, Any] | None = None,
    ) -> None:
        item: dict[str, Any] = {
            "id": iid,
            "type": itype,
            "from": from_label,
            "to": to_label,
            "p1": [round3(v) for v in p1],
            "p2": [round3(v) for v in p2],
            "distance": round(dist3(p1, p2), 2),
            "note": note,
        }
        if extra:
            item.update(extra)
        interactions.append(item)

    # 1. Direct H-bond: E20.O24 <-> PHE295.N
    add_interaction(
        "hb_phe295_o24", "hbond", "E20.O24", "Phe295.N",
        lig_by_name["O24"]["pos"], res_atom_map[(295, "N")]["pos"],
        "Direct backbone amide hydrogen bond anchoring donepezil's indanone carbonyl inside the acyl pocket.",
    )

    # 2. Water bridges
    add_interaction(
        "wb_n14_hoh931", "water_bridge", "E20.N14", "HOH931",
        lig_by_name["N14"]["pos"], water_by_id[931]["pos"],
        "Protonated piperidine nitrogen engages ordered water HOH931 inside the mid-gorge.",
    )
    add_interaction(
        "wb_hoh931_tyr337", "water_bridge", "HOH931", "Tyr337.OH",
        water_by_id[931]["pos"], res_atom_map[(337, "OH")]["pos"],
        "Tight hydrogen bond linking HOH931 to Tyr337's phenolic hydroxyl.",
    )
    add_interaction(
        "wb_hoh931_tyr341", "water_bridge", "HOH931", "Tyr341.OH",
        water_by_id[931]["pos"], res_atom_map[(341, "OH")]["pos"],
        "Completes the Tyr337–HOH931–Tyr341 triad stabilizing donepezil's charged piperidine core.",
    )
    add_interaction(
        "wb_o25_hoh953", "water_bridge", "E20.O25", "HOH953",
        lig_by_name["O25"]["pos"], water_by_id[953]["pos"],
        "Methoxy oxygen O25 hydrogen-bonds to ordered solvent HOH953 near the gorge mouth.",
    )
    add_interaction(
        "wb_o27_hoh953", "water_bridge", "E20.O27", "HOH953",
        lig_by_name["O27"]["pos"], water_by_id[953]["pos"],
        "Methoxy oxygen O27 shares a bidentate water interaction with HOH953.",
    )
    if 856 in water_by_id:
        add_interaction(
            "wb_hoh931_hoh856", "water_bridge", "HOH931", "HOH856",
            water_by_id[931]["pos"], water_by_id[856]["pos"],
            "Second-shell solvent relay extending from HOH931.",
        )
    if 793 in water_by_id:
        add_interaction(
            "wb_hoh953_hoh793", "water_bridge", "HOH953", "HOH793",
            water_by_id[953]["pos"], water_by_id[793]["pos"],
            "Second-shell water connecting the indanone dimethoxy edge to bulk solvent.",
        )

    # 3. π–π stacking vectors (ring centroids + normals)
    def ring_pts_res(resi: int, names: list[str]) -> list[list[float]]:
        return [res_atom_map[(resi, n)]["pos"] for n in names if (resi, n) in res_atom_map]

    indanone_ring = [lig_by_name[n]["pos"] for n in ["C1", "C2", "C3", "C4", "C5", "C6"]]
    trp286_ring = ring_pts_res(286, ["CD2", "CE2", "CE3", "CZ2", "CZ3", "CH2", "CG", "CD1", "NE1"])
    add_interaction(
        "pi_indanone_trp286", "pi_stack", "Indanone", "Trp286",
        centroid(indanone_ring), centroid(trp286_ring),
        "Parallel π–π stacking between donepezil's dimethoxyindanone core and Trp286 at the peripheral anionic site (PAS).",
        {"n1": normal_of_points(indanone_ring), "n2": normal_of_points(trp286_ring)},
    )

    benzyl_ring = [lig_by_name[n]["pos"] for n in ["C18", "C19", "C20", "C21", "C22", "C23"]]
    trp86_ring = ring_pts_res(86, ["CD2", "CE2", "CE3", "CZ2", "CZ3", "CH2", "CG", "CD1", "NE1"])
    add_interaction(
        "pi_benzyl_trp86", "pi_stack", "Benzyl", "Trp86",
        centroid(benzyl_ring), centroid(trp86_ring),
        "Deep floor π–π stacking anchoring donepezil's benzyl ring against Trp86 inside the catalytic anionic site (CAS).",
        {"n1": normal_of_points(benzyl_ring), "n2": normal_of_points(trp86_ring)},
    )

    # 4. Cation–π interactions (N14 <-> Tyr337 & Phe338 & Tyr341)
    tyr337_ring = ring_pts_res(337, ["CG", "CD1", "CD2", "CE1", "CE2", "CZ"])
    add_interaction(
        "catpi_n14_tyr337", "cation_pi", "E20.N14", "Tyr337",
        lig_by_name["N14"]["pos"], centroid(tyr337_ring),
        "Cation–π stabilization of the protonated piperidine nitrogen against Tyr337's electron-rich phenyl ring.",
        {"n2": normal_of_points(tyr337_ring)},
    )
    phe338_ring = ring_pts_res(338, ["CG", "CD1", "CD2", "CE1", "CE2", "CZ"])
    add_interaction(
        "catpi_n14_phe338", "cation_pi", "E20.N14", "Phe338",
        lig_by_name["N14"]["pos"], centroid(phe338_ring),
        "Aromatic bottleneck enclosure facing the piperidine cation along the mid-gorge wall.",
        {"n2": normal_of_points(phe338_ring)},
    )

    # 5. Catalytic triad charge-relay H-bonds
    add_interaction(
        "triad_ser203_his447", "triad_relay", "Ser203.OG", "His447.NE2",
        res_atom_map[(203, "OG")]["pos"], res_atom_map[(447, "NE2")]["pos"],
        "Proton-transfer H-bond enabling His447 to activate Ser203 as a potent nucleophile during ACh hydrolysis.",
    )
    # Closest carboxyl oxygen of Glu334 to His447.ND1
    glu_oxy = min(
        [res_atom_map[(334, "OE1")], res_atom_map[(334, "OE2")]],
        key=lambda o: dist3(o["pos"], res_atom_map[(447, "ND1")]["pos"]),
    )
    add_interaction(
        "triad_his447_glu334", "triad_relay", "His447.ND1", f"Glu334.{glu_oxy['name']}",
        res_atom_map[(447, "ND1")]["pos"], glu_oxy["pos"],
        "Charge-relay anchor stabilizing the positive imidazolium state of His447 during catalysis.",
    )

    # Gorge centerline descending ~20 Å from PAS rim (Trp286/Tyr72) past mid-gorge to catalytic triad floor
    gorge_axis = [
        [round3(v) for v in centroid([res_by_id[286]["center"], res_by_id[72]["center"]])],
        [round3(v) for v in centroid([res_by_id[286]["center"], lig_by_name["C2"]["pos"]])],
        [round3(v) for v in centroid([lig_by_name["C7"]["pos"], res_by_id[341]["center"]])],
        [round3(v) for v in lig_by_name["C11"]["pos"]],
        [round3(v) for v in centroid([lig_by_name["N14"]["pos"], res_by_id[337]["center"], res_by_id[124]["center"]])],
        [round3(v) for v in centroid([lig_by_name[n]["pos"] for n in ["C18", "C21", "C23"]])],
        [round3(v) for v in centroid([res_by_id[86]["center"], res_by_id[203]["center"], res_by_id[447]["center"]])],
    ]

    # Compute region camera poses dynamically from actual shifted coordinates so framing is always dead-on
    def cam_for(pts: list[list[float]], offset: list[float]) -> tuple[list[float], list[float]]:
        t = centroid(pts)
        c = [round3(t[i] + offset[i]) for i in range(3)]
        return c, [round3(v) for v in t]

    all_e20 = [a["pos"] for a in ligand_atoms]
    ov_cam, ov_tgt = cam_for(all_e20 + [res_by_id[203]["center"], res_by_id[286]["center"]], [-9.0, -14.0, 15.0])
    pas_cam, pas_tgt = cam_for([res_by_id[286]["center"], res_by_id[72]["center"], lig_by_name["C2"]["pos"]], [-8.5, -5.5, 11.0])
    gorge_cam, gorge_tgt = cam_for([res_by_id[124]["center"], res_by_id[337]["center"], res_by_id[338]["center"], res_by_id[341]["center"]], [-12.0, -9.0, 9.0])
    acyl_cam, acyl_tgt = cam_for([res_by_id[295]["center"], res_by_id[297]["center"], lig_by_name["O24"]["pos"]], [8.0, 5.5, -10.5])
    cas_cam, cas_tgt = cam_for([res_by_id[86]["center"], res_by_id[202]["center"], lig_by_name["C20"]["pos"]], [7.0, -10.5, 8.5])
    triad_cam, triad_tgt = cam_for([res_by_id[203]["center"], res_by_id[447]["center"], res_by_id[334]["center"], res_by_id[121]["center"]], [10.0, -6.5, -6.0])
    wb_cam, wb_tgt = cam_for([water_by_id[931]["pos"], lig_by_name["N14"]["pos"], res_by_id[337]["center"], res_by_id[341]["center"]], [-9.5, -6.0, 8.0])

    regions = [
        {
            "id": "overview",
            "title": "Full 20 Å Gorge",
            "depthAngstrom": "0–20 Å",
            "subtitle": "Dual-Site Inhibition Across the Enzyme",
            "summary": "Donepezil spans nearly the entire 20 Å aromatic gorge of human AChE, simultaneously gripping the outer peripheral anionic site (Trp286) and the deep catalytic anionic site (Trp86).",
            "cameraPos": ov_cam,
            "target": ov_tgt,
            "highlightResidues": ["TRP286", "TYR72", "TYR124", "PHE295", "TYR337", "TYR341", "TRP86", "SER203", "HIS447", "GLU334"],
            "highlightMoieties": ["indanone", "piperidine", "benzyl"],
            "interactionTypes": ["hbond", "water_bridge", "pi_stack", "cation_pi", "triad_relay"],
        },
        {
            "id": "pas_entrance",
            "title": "PAS Entrance",
            "depthAngstrom": "0–5 Å",
            "subtitle": "Peripheral Anionic Site · Trp286 Rim",
            "summary": "At the mouth of the gorge, Trp286 and Tyr72 form an aromatic landing pad. Donepezil's dimethoxyindanone ring stacks flush against Trp286, while HOH953 chelates both methoxy oxygens (O25, O27).",
            "cameraPos": pas_cam,
            "target": pas_tgt,
            "highlightResidues": ["TRP286", "TYR72", "TYR341", "ASP74"],
            "highlightMoieties": ["indanone"],
            "interactionTypes": ["pi_stack", "water_bridge"],
        },
        {
            "id": "aromatic_gorge",
            "title": "Aromatic Bottleneck",
            "depthAngstrom": "6–12 Å",
            "subtitle": "14-Ring Funnel & Piperidine Lock",
            "summary": "A tight ring of aromatics (Tyr124, Tyr337, Phe338, Tyr341) narrows the gorge mid-descent. The protonated piperidine N14 sits right inside this bottleneck, stabilized by cation–π contacts and HOH931.",
            "cameraPos": gorge_cam,
            "target": gorge_tgt,
            "highlightResidues": ["TYR124", "TYR337", "PHE338", "TYR341", "ASP74"],
            "highlightMoieties": ["piperidine"],
            "interactionTypes": ["cation_pi", "water_bridge"],
        },
        {
            "id": "water_bridges",
            "title": "Ordered Water Bridges",
            "depthAngstrom": "8–11 Å",
            "subtitle": "Conserved Solvent Relay · HOH931 & HOH953",
            "summary": "Donepezil does not contact Asp74 or Tyr337 directly; instead, conserved water HOH931 bridges N14 (3.06 Å) to Tyr337.OH (2.45 Å) and Tyr341.OH (2.84 Å). Removing these waters breaks the binding geometry.",
            "cameraPos": wb_cam,
            "target": wb_tgt,
            "highlightResidues": ["TYR337", "TYR341", "ASP74"],
            "highlightMoieties": ["piperidine", "indanone"],
            "interactionTypes": ["water_bridge", "cation_pi"],
        },
        {
            "id": "acyl_pocket",
            "title": "Acyl Pocket",
            "depthAngstrom": "12–15 Å",
            "subtitle": "Specificity Gate & Direct H-Bond",
            "summary": "Phe295 and Phe297 create a compact steric pocket that excludes larger butyrylcholine substrates. Phe295's backbone amide NH forms donepezil's only direct protein hydrogen bond (2.94 Å to carbonyl O24).",
            "cameraPos": acyl_cam,
            "target": acyl_tgt,
            "highlightResidues": ["PHE295", "PHE297", "TRP236"],
            "highlightMoieties": ["indanone"],
            "interactionTypes": ["hbond"],
        },
        {
            "id": "cas_choline_site",
            "title": "CAS Choline Floor",
            "depthAngstrom": "15–19 Å",
            "subtitle": "Catalytic Anionic Site · Trp86 Anchor",
            "summary": "Near the base of the gorge, donepezil's distal benzyl ring packs tightly against the indole face of Trp86 via π–π stacking, blocking incoming acetylcholine from reaching the catalytic floor.",
            "cameraPos": cas_cam,
            "target": cas_tgt,
            "highlightResidues": ["TRP86", "GLU202", "TYR133", "TRP439", "TYR449"],
            "highlightMoieties": ["benzyl"],
            "interactionTypes": ["pi_stack"],
        },
        {
            "id": "catalytic_triad",
            "title": "Catalytic Triad",
            "depthAngstrom": "19–20 Å",
            "subtitle": "Ser203–His447–Glu334 & Oxyanion Hole",
            "summary": "At the dead end of the gorge lies the catalytic triad (Ser203, His447, Glu334) paired with the three-amide oxyanion hole (Gly121, Gly122, Ala204). Together they turn over >10,000 ACh molecules per second when uninhibited.",
            "cameraPos": triad_cam,
            "target": triad_tgt,
            "highlightResidues": ["SER203", "HIS447", "GLU334", "GLY121", "GLY122", "ALA204"],
            "highlightMoieties": [],
            "interactionTypes": ["triad_relay"],
        },
    ]

    return {
        "metadata": {
            "pdbId": "4EY7",
            "title": " ".join(title_parts).title(),
            "method": method,
            "resolutionAngstrom": resolution,
            "chain": "A",
            "ligandId": "E20",
            "ligandName": "Donepezil",
            "backboneCount": len(backbone),
            "originOffset": [round3(v) for v in origin],
            "rcsbUrl": "https://www.rcsb.org/structure/4EY7",
        },
        "backbone": backbone,
        "residues": residues_out,
        "ligand": {
            "id": "E20",
            "name": "Donepezil",
            "atoms": ligand_atoms,
            "bonds": ligand_bonds,
            "moieties": [
                {
                    "id": "indanone",
                    "name": "5,6-Dimethoxyindanone",
                    "targetSite": "PAS Entrance & Acyl Pocket",
                    "description": "Stacks face-to-face with Trp286, forms the direct 2.94 Å H-bond (O24) to Phe295.N, and coordinates HOH953.",
                },
                {
                    "id": "piperidine",
                    "name": "Protonated Piperidine Ring",
                    "targetSite": "Mid-Gorge Bottleneck",
                    "description": "Positively charged N14 at physiological pH engages cation–π contacts with Tyr337/Phe338 and bridges HOH931.",
                },
                {
                    "id": "benzyl",
                    "name": "N-Benzyl Ring",
                    "targetSite": "CAS Floor",
                    "description": "Reaches deep into the choline pocket to π–π stack with Trp86, sterically sealing off the catalytic triad.",
                },
            ],
        },
        "waters": waters_out,
        "interactions": interactions,
        "gorgeAxis": gorge_axis,
        "regions": regions,
    }


def compile_telemetry() -> dict[str, Any]:
    pub_resolve = json.loads((RAW / "pubchem_donepezil_resolve.json").read_text())
    pub_props = json.loads((RAW / "pubchem_donepezil_props.json").read_text())
    pub_pharm = json.loads((RAW / "pubchem_donepezil_pharm.json").read_text())
    gal_resolve = json.loads((RAW / "pubchem_galantamine.json").read_text())
    riv_resolve = json.loads((RAW / "pubchem_rivastigmine.json").read_text())

    prop_row = pub_props["PropertyTable"]["Properties"][0]
    res_row = pub_resolve["properties"]["PropertyTable"]["Properties"][0]

    # Pull concise pharmacodynamics snippet from PubChem PUG-View
    moa_snippet = ""
    for sec in pub_pharm.get("Record", {}).get("Section", []):
        for sub in sec.get("Section", []):
            if sub.get("TOCHeading") in ("Pharmacodynamics", "Mechanism of Action"):
                info = sub.get("Information", [])
                if info:
                    markup = info[0].get("Value", {}).get("StringWithMarkup", [])
                    if markup:
                        txt = markup[0].get("String", "").strip()
                        if txt:
                            moa_snippet = txt[:420].rsplit(".", 1)[0] + "." if len(txt) > 420 else txt
                            break
        if moa_snippet:
            break

    # ChEMBL activities for donepezil (CHEMBL502) on human AChE (CHEMBL220)
    ch_acts_raw = json.loads((RAW / "chembl_donepezil_ic50.json").read_text()).get("activities", [])
    human_ache_ic50: list[float] = []
    human_ache_ki: list[float] = []
    human_bche_ic50: list[float] = []
    curated_assays: list[dict[str, Any]] = []

    for a in ch_acts_raw:
        val_str = a.get("standard_value")
        units = a.get("standard_units")
        typ = a.get("standard_type")
        desc = (a.get("assay_description") or "").lower()
        if not val_str or units != "nM" or a.get("standard_relation") != "=":
            continue
        val = float(val_str)
        if "butyryl" in desc or "bche" in desc:
            if "human" in desc or "plasma" in desc:
                human_bche_ic50.append(val)
        elif ("human" in desc or "erythrocyte" in desc or "red blood" in desc) and typ in ("IC50", "Ki"):
            if typ == "IC50":
                human_ache_ic50.append(val)
            else:
                human_ache_ki.append(val)
            if len(curated_assays) < 4:
                curated_assays.append({
                    "type": typ,
                    "valueNm": round(val, 2),
                    "pchembl": a.get("pchembl_value"),
                    "description": (a.get("assay_description") or "").strip(),
                })

    # Ensembl + GTEx
    ens_gene = json.loads((RAW / "ensembl_ache_gene.json").read_text())
    ens_prot = json.loads((RAW / "ensembl_ache_protein.json").read_text())
    ens_uni = json.loads((RAW / "ensembl_ache_uniprot.json").read_text())
    gtex_id = json.loads((RAW / "gtex_ache_id.json").read_text())
    gtex_tissues = json.loads((RAW / "gtex_ache_tissues.json").read_text())

    uniprot_id = ens_uni[0]["primary_id"] if ens_uni else "P22303"
    tissues_clean = [
        {
            "id": t["tissueSiteDetailId"],
            "name": t["tissueSiteDetailId"].replace("_", " "),
            "medianTpm": round(float(t["median"]), 2),
            "uberon": t["ontologyId"],
        }
        for t in gtex_tissues
    ]

    median_ic50 = round(statistics.median(human_ache_ic50), 2) if human_ache_ic50 else None
    median_bche = round(statistics.median(human_bche_ic50), 1) if human_bche_ic50 else None
    selectivity = round(median_bche / median_ic50) if (median_ic50 and median_bche) else None

    return {
        "drug": {
            "name": "Donepezil",
            "chemblId": "CHEMBL502",
            "pubchemCid": int(prop_row["CID"]),
            "maxPhase": 4,
            "formula": prop_row["MolecularFormula"],
            "molecularWeight": float(prop_row["MolecularWeight"]),
            "exactMass": float(prop_row["ExactMass"]),
            "xLogP": float(prop_row["XLogP"]),
            "tpsa": float(prop_row["TPSA"]),
            "hbd": int(prop_row["HBondDonorCount"]),
            "hba": int(prop_row["HBondAcceptorCount"]),
            "rotatableBonds": int(prop_row["RotatableBondCount"]),
            "smiles": res_row["SMILES"],
            "inChiKey": res_row["InChIKey"],
            "mechanism": moa_snippet,
            "comparators": [
                {
                    "name": "Galantamine",
                    "pubchemCid": gal_resolve["identifiers"]["IdentifierList"]["CID"][0],
                    "note": "Reversible competitive AChE inhibitor & nicotinic allosteric modulator.",
                },
                {
                    "name": "Rivastigmine",
                    "pubchemCid": riv_resolve["identifiers"]["IdentifierList"]["CID"][0],
                    "note": "Pseudo-irreversible carbamate inhibitor targeting both AChE and BChE.",
                },
            ],
        },
        "bioactivity": {
            "targetChemblId": "CHEMBL220",
            "targetName": "Human Acetylcholinesterase",
            "humanAcheMedianIc50Nm": median_ic50,
            "humanAcheIc50RangeNm": [round(min(human_ache_ic50), 2), round(max(human_ache_ic50), 2)] if human_ache_ic50 else None,
            "humanAcheKiNm": round(statistics.median(human_ache_ki), 2) if human_ache_ki else None,
            "humanBcheMedianIc50Nm": median_bche,
            "selectivityFoldOverBche": selectivity,
            "assays": curated_assays,
        },
        "genomics": {
            "symbol": ens_gene["display_name"],
            "ensemblGeneId": ens_gene["id"],
            "description": ens_gene["description"],
            "assembly": ens_gene["assembly_name"],
            "locus": f"chr{ens_gene['seq_region_name']}:{ens_gene['start']}-{ens_gene['end']}",
            "strand": ens_gene["strand"],
            "maneSelectTranscript": ens_gene["canonical_transcript"],
            "proteinId": ens_prot["Translation"]["id"],
            "proteinLengthAa": ens_prot["Translation"]["length"],
            "exonCount": len(ens_prot.get("Exon", [])),
            "uniprotId": uniprot_id,
            "gtexDataset": gtex_id["dataset_id"],
            "gtexGencodeId": gtex_id["gencode_id"],
            "topTissues": tissues_clean,
        },
        "attributions": [
            {"name": "RCSB PDB (4EY7)", "url": "https://www.rcsb.org/structure/4EY7"},
            {"name": "PubChem (CID 3152)", "url": "https://pubchem.ncbi.nlm.nih.gov/docs/citation-guidelines"},
            {"name": "ChEMBL (CHEMBL502 / CHEMBL220)", "url": "https://chembl.gitbook.io/chembl-interface-documentation/about"},
            {"name": "Ensembl (GRCh38)", "url": "https://useast.ensembl.org/index.html"},
            {"name": "GTEx Portal (v10)", "url": "https://gtexportal.org/home/license"},
            {"name": "PubMed / NCBI", "url": "https://pubmed.ncbi.nlm.nih.gov/disclaimer/"},
        ],
    }


def compile_literature() -> list[dict[str, Any]]:
    raw_abs = json.loads((RAW / "pubmed_abstracts.json").read_text()) + json.loads((RAW / "pubmed_classic_abs.json").read_text())
    by_pmid = {str(p["pmid"]): p for p in raw_abs}

    # Curated selection of high-signal verified PMIDs returned by PubMed wrapper above
    selections = [
        {
            "pmid": "23035744",
            "regions": ["overview", "pas_entrance", "water_bridges", "acyl_pocket", "cas_choline_site"],
            "residues": ["TRP286", "PHE295", "TYR337", "TYR341", "TRP86"],
            "takeaway": "Primary crystal structure report for PDB 4EY7 (human AChE–donepezil, 2.35 Å), revealing the dual-site binding span and water-mediated network.",
        },
        {
            "pmid": "1678899",
            "regions": ["overview", "aromatic_gorge", "catalytic_triad"],
            "residues": ["SER203", "HIS447", "GLU334", "TRP86"],
            "takeaway": "Landmark first atomic structure of AChE (Torpedo californica) uncovering the deep, narrow 20 Å aromatic gorge.",
        },
        {
            "pmid": "8506359",
            "regions": ["aromatic_gorge", "pas_entrance", "cas_choline_site"],
            "residues": ["TRP286", "TRP86", "ASP74", "TYR124", "PHE338"],
            "takeaway": "Proposes how the electrostatic field and aromatic lining of the gorge guide positively charged acetylcholine rapidly to the active site.",
        },
        {
            "pmid": "32096991",
            "regions": ["overview", "water_bridges", "pas_entrance", "cas_choline_site"],
            "residues": ["TRP286", "TRP86", "TYR337", "PHE295"],
            "takeaway": "Room-temperature crystallography and MD study demonstrating conformational flexibility and multiple binding modes of donepezil inside AChE.",
        },
        {
            "pmid": "28503857",
            "regions": ["overview", "pas_entrance", "acyl_pocket", "water_bridges"],
            "residues": ["TRP286", "PHE295", "PHE297", "TYR341"],
            "takeaway": "Modern structural review synthesizing advances in human AChE inhibitor complexes, gorge plasticity, and drug design.",
        },
        {
            "pmid": "12197759",
            "regions": ["catalytic_triad"],
            "residues": ["SER203", "HIS447", "GLU334", "GLY121", "GLY122", "ALA204"],
            "takeaway": "Ab initio QM/MM study dissecting how the Ser–His–Glu triad and three-point oxyanion hole lower the acylation barrier.",
        },
        {
            "pmid": "1517212",
            "regions": ["catalytic_triad", "cas_choline_site"],
            "residues": ["SER203", "HIS447", "GLU334", "GLU202"],
            "takeaway": "Classic site-directed mutagenesis identifying human AChE residues essential for catalytic turnover and substrate recognition.",
        },
        {
            "pmid": "34546589",
            "regions": ["catalytic_triad", "cas_choline_site"],
            "residues": ["GLU202", "SER203", "HIS447"],
            "takeaway": "Investigates the protonation state of Glu202 adjacent to Ser203 and its impact on active-site electrostatics.",
        },
        {
            "pmid": "8122110",
            "regions": ["aromatic_gorge", "cas_choline_site"],
            "residues": ["TRP86", "TYR133", "TYR449"],
            "takeaway": "Molecular dynamics simulation identifying a transient 'back door' opening near Trp86 that could clear hydrolysis products.",
        },
        {
            "pmid": "31882733",
            "regions": ["pas_entrance", "cas_choline_site", "aromatic_gorge"],
            "residues": ["TRP286", "TYR341", "TRP86", "TYR337"],
            "takeaway": "Illustrates dual-binding PAS/CAS piperidine scaffolds inspired by donepezil's aromatic gorge bridging strategy.",
        },
    ]

    papers: list[dict[str, Any]] = []
    for s in selections:
        pmid = s["pmid"]
        if pmid not in by_pmid:
            continue
        p = by_pmid[pmid]
        authors = p.get("authors") or []
        if isinstance(authors, list):
            author_str = ", ".join(authors[:3]) + (" et al." if len(authors) > 3 else "")
        else:
            author_str = str(authors)
        abstract = (p.get("abstract") or "").strip()
        year = str(p.get("pubdate") or "")[:4]
        papers.append({
            "id": f"pmid_{pmid}",
            "pmid": pmid,
            "doi": p.get("doi") or None,
            "title": (p.get("title") or "").strip().rstrip("."),
            "authors": author_str,
            "journal": (p.get("journal") or "").strip(),
            "year": year,
            "url": f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/",
            "abstract": abstract[:900],
            "keyTakeaway": s["takeaway"],
            "linkedRegions": s["regions"],
            "linkedResidues": s["residues"],
        })
    return papers


def main() -> None:
    structure = parse_pdb_4ey7(RAW / "4EY7.pdb")
    telemetry = compile_telemetry()
    literature = compile_literature()

    (OUT / "ache_4ey7.json").write_text(json.dumps(structure, separators=(",", ":")), encoding="utf-8")
    (OUT / "science_telemetry.json").write_text(json.dumps(telemetry, indent=2), encoding="utf-8")
    (OUT / "literature.json").write_text(json.dumps(literature, indent=2), encoding="utf-8")

    print("Wrote public/data/ache_4ey7.json:", (OUT / "ache_4ey7.json").stat().st_size, "bytes")
    print("  backbone:", len(structure["backbone"]), "residues:", len(structure["residues"]),
          "ligand atoms:", len(structure["ligand"]["atoms"]), "bonds:", len(structure["ligand"]["bonds"]),
          "waters:", len(structure["waters"]), "interactions:", len(structure["interactions"]))
    for ix in structure["interactions"]:
        print(f"    {ix['type']:12s} {ix['from']:12s} <-> {ix['to']:12s} = {ix['distance']:.2f} A")
    print("Wrote public/data/science_telemetry.json:", (OUT / "science_telemetry.json").stat().st_size, "bytes")
    print("  IC50 median:", telemetry["bioactivity"]["humanAcheMedianIc50Nm"], "nM | BChE:", telemetry["bioactivity"]["humanBcheMedianIc50Nm"], "nM | selectivity:", telemetry["bioactivity"]["selectivityFoldOverBche"], "x")
    print("Wrote public/data/literature.json:", (OUT / "literature.json").stat().st_size, "bytes", f"({len(literature)} verified papers)")


if __name__ == "__main__":
    main()
