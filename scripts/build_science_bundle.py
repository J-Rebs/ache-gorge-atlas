#!/usr/bin/env python3
"""
Compile verified RCSB PDB 4EY7, PubChem, ChEMBL (strictly human Homo sapiens),
Ensembl, GTEx v10, and PubMed raw outputs into compact static JSON bundles under
public/data/ for the AChE Gorge Atlas web app.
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

# PDB 4EY7 uses mature sequence numbering shifted -31 aa relative to UniProt P22303 (614 aa preproprotein).
UNIPROT_OFFSET = 31

# Key functional residues lining the 20 Å human AChE aromatic gorge (4EY7 numbering)
KEY_RESIDUES: dict[int, dict[str, Any]] = {
    72:  {"role": "pas",      "label": "Tyr72",  "note": "Aromatic rim of the peripheral anionic site (PAS) guarding the gorge entrance."},
    74:  {"role": "pas",      "label": "Asp74",  "note": "Acidic gatekeeper at the PAS/mid-gorge transition; helps electrostatically steer ACh and anchor the water network."},
    86:  {"role": "cas",      "label": "Trp86",  "note": "Floor of the catalytic anionic site (CAS); forms tight π–π stacking with (R)-donepezil's benzyl ring."},
    121: {"role": "oxyanion", "label": "Gly121", "note": "Backbone NH donates an H-bond to stabilize the tetrahedral oxyanion intermediate."},
    122: {"role": "oxyanion", "label": "Gly122", "note": "Partner backbone NH in the 3-point oxyanion hole alongside Gly121 and Ala204."},
    124: {"role": "gorge",    "label": "Tyr124", "note": "Mid-gorge aromatic lining residue that shapes the narrow bottleneck above the active site."},
    133: {"role": "cas",      "label": "Tyr133", "note": "Contributes polar and aromatic wall geometry near the CAS floor and transient back-door exit."},
    202: {"role": "cas",      "label": "Glu202", "note": "Key acidic residue flanking Ser203; tunes catalytic triad electrostatics and engages Ser203.OG in 4EY7."},
    203: {"role": "triad",    "label": "Ser203", "note": "Catalytic nucleophile (P22303 Ser234). In 4EY7 its OG is rotated away from His447 (3.97 Å) toward Ala204.N and Glu202.OE1."},
    204: {"role": "oxyanion", "label": "Ala204", "note": "Third backbone amide NH in the oxyanion hole; accepts/donates a tight 2.69 Å H-bond with Ser203.OG in 4EY7."},
    236: {"role": "acyl",     "label": "Trp236", "note": "Supports the hydrophobic wall behind the acyl pocket and Ser203."},
    286: {"role": "pas",      "label": "Trp286", "note": "Signature PAS anchor; forms parallel π–π stacking with donepezil's dimethoxyindanone ring (historical Aβ-chaperone hypothesis)."},
    295: {"role": "acyl",     "label": "Phe295", "note": "Acyl-pocket gatekeeper (Leu286 in BChE); backbone NH forms the direct 2.94 Å H-bond with donepezil's carbonyl O24."},
    297: {"role": "acyl",     "label": "Phe297", "note": "Acyl-pocket steric wall (Val288 in BChE) conferring selectivity for acetylcholine over bulkier butyrylcholine."},
    334: {"role": "triad",    "label": "Glu334", "note": "Buried acidic member of the catalytic triad (P22303 Glu365); polarizes His447 through a strong 2.76 Å H-bond."},
    337: {"role": "gorge",    "label": "Tyr337", "note": "Mobile mid-gorge swinging gate; engages protonated piperidine N14+ via cation–π (3.92 Å) and HOH931 water bridge."},
    338: {"role": "gorge",    "label": "Phe338", "note": "Hydrophobic aromatic wall lining the mid-gorge bottleneck (6.11 Å from N14 — steric enclosure, beyond cation–π range)."},
    341: {"role": "pas",      "label": "Tyr341", "note": "Spans the upper gorge wall; packs against the indanone and H-bonds to conserved water HOH931."},
    439: {"role": "cas",      "label": "Trp439", "note": "Secondary aromatic wall residue framing the deep active-site floor."},
    447: {"role": "triad",    "label": "His447", "note": "General acid–base catalyst (P22303 His478); relays charge between Ser203 and Glu334 during turnover."},
    449: {"role": "cas",      "label": "Tyr449", "note": "Stabilizes Trp86 and frames the transient 'back-door' exit channel observed in MD simulations."},
}

INDANONE_ATOMS = {"C1", "C2", "C3", "C4", "C5", "C6", "C7", "C8", "C9", "O24", "O25", "C26", "O27", "C28"}
PIPERIDINE_ATOMS = {"C10", "C11", "C12", "C13", "N14", "C15", "C16"}
BENZYL_ATOMS = {"C17", "C18", "C19", "C20", "C21", "C22", "C23"}

# Explicit chemical bond orders for (R)-donepezil (E20): 1.5 = aromatic, 2 = double
E20_AROMATIC_PAIRS = {
    frozenset(("C1", "C2")), frozenset(("C2", "C3")), frozenset(("C3", "C4")),
    frozenset(("C4", "C5")), frozenset(("C5", "C6")), frozenset(("C6", "C1")),
    frozenset(("C18", "C19")), frozenset(("C19", "C20")), frozenset(("C20", "C21")),
    frozenset(("C21", "C22")), frozenset(("C22", "C23")), frozenset(("C23", "C18")),
}
E20_DOUBLE_PAIRS = {frozenset(("C7", "O24"))}

RES_AROMATIC_SETS = {
    "PHE": {"CG", "CD1", "CD2", "CE1", "CE2", "CZ"},
    "TYR": {"CG", "CD1", "CD2", "CE1", "CE2", "CZ"},
    "TRP": {"CG", "CD1", "NE1", "CE2", "CD2", "CE3", "CZ3", "CH2", "CZ2"},
    "HIS": {"CG", "ND1", "CE1", "NE2", "CD2"},
}

COVALENT_CUTOFF = 1.92
COVALENT_SPECIAL = 2.05


def round3(v: float) -> float:
    return round(v, 3)


def dist3(a: list[float], b: list[float]) -> float:
    return math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)


def dot3(a: list[float], b: list[float]) -> float:
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def centroid(pts: list[list[float]]) -> list[float]:
    n = len(pts)
    return [sum(p[i] for p in pts) / n for i in range(3)]


def normal_of_points(pts: list[list[float]]) -> list[float]:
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


def plane_metrics(c1: list[float], n1: list[float], c2: list[float], n2: list[float]) -> tuple[float, float]:
    """Return (interplanar perpendicular distance in Å, acute tilt angle in degrees)."""
    diff = [c2[i] - c1[i] for i in range(3)]
    d_perp = (abs(dot3(diff, n1)) + abs(dot3(diff, n2))) / 2.0
    cos_theta = min(1.0, abs(dot3(n1, n2)))
    tilt = math.degrees(math.acos(cos_theta))
    return round(d_perp, 2), round(tilt, 1)


def infer_bonds_typed(atoms: list[dict[str, Any]], resn: str | None = None, is_e20: bool = False) -> list[list[Any]]:
    bonds: list[list[Any]] = []
    aro_set = RES_AROMATIC_SETS.get(resn or "", set())
    for i in range(len(atoms)):
        ai = atoms[i]
        for j in range(i + 1, len(atoms)):
            aj = atoms[j]
            cutoff = COVALENT_SPECIAL if (ai["elem"] == "S" or aj["elem"] == "S") else COVALENT_CUTOFF
            d = dist3(ai["pos"], aj["pos"])
            if not (0.4 < d <= cutoff):
                continue
            pair = frozenset((ai["name"], aj["name"]))
            order: float = 1
            if is_e20:
                if pair in E20_DOUBLE_PAIRS:
                    order = 2
                elif pair in E20_AROMATIC_PAIRS:
                    order = 1.5
            else:
                if pair == frozenset(("C", "O")):
                    order = 2
                elif resn in ("ASP", "GLU") and pair in (frozenset(("CG", "OD1")), frozenset(("CD", "OE1"))):
                    order = 2
                elif ai["name"] in aro_set and aj["name"] in aro_set:
                    order = 1.5
            bonds.append([i, j, order])
    return bonds


def parse_pdb_4ey7(pdb_path: Path) -> dict[str, Any]:
    lines = pdb_path.read_text(encoding="utf-8").splitlines()

    helix_a: list[tuple[int, int]] = []
    sheet_a: list[tuple[int, int]] = []
    helix_b: list[tuple[int, int]] = []
    sheet_b: list[tuple[int, int]] = []
    ssbonds_raw: list[tuple[int, int, float]] = []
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
        elif rec == "HELIX":
            ch = line[19:20]
            rng = (int(line[21:25]), int(line[33:37]))
            if ch == "A":
                helix_a.append(rng)
            elif ch == "B":
                helix_b.append(rng)
        elif rec == "SHEET":
            ch = line[21:22]
            rng = (int(line[22:26]), int(line[33:37]))
            if ch == "A":
                sheet_a.append(rng)
            elif ch == "B":
                sheet_b.append(rng)
        elif rec == "SSBOND" and line[15:16] == "A" and line[29:30] == "A":
            ssbonds_raw.append((int(line[17:21]), int(line[31:35]), float(line[73:78])))

    def ss_for(resi: int, chain: str) -> str:
        hr = helix_a if chain == "A" else helix_b
        sr = sheet_a if chain == "A" else sheet_b
        for s, e in hr:
            if s <= resi <= e:
                return "H"
        for s, e in sr:
            if s <= resi <= e:
                return "E"
        return "C"

    e20_raw: list[dict[str, Any]] = []
    waters_raw: dict[int, dict[str, Any]] = {}
    backbone_a_raw: list[dict[str, Any]] = []
    backbone_b_raw: list[dict[str, Any]] = []
    residues_raw: dict[int, list[dict[str, Any]]] = {}
    res_names: dict[int, str] = {}
    sg_atoms_a: dict[int, list[float]] = {}
    glycan_clusters_raw: dict[tuple[str, int, str], list[list[float]]] = {}

    for line in lines:
        rec = line[:6].strip()
        if rec not in ("ATOM", "HETATM"):
            continue
        ch = line[21:22]
        if ch not in ("A", "B", "C", "D"):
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

        if rec == "HETATM" and res_name in ("NAG", "FUC"):
            glycan_clusters_raw.setdefault((ch, resi, res_name), []).append([x, y, z])
            continue

        if ch in ("C", "D"):
            continue

        if ch == "B":
            if rec == "ATOM" and atom_name == "CA":
                backbone_b_raw.append({"resi": resi, "resn": res_name, "ss": ss_for(resi, "B"), "pos": [x, y, z]})
            continue

        # Chain A processing
        if rec == "HETATM" and res_name == "E20":
            if atom_name in INDANONE_ATOMS:
                moiety = "indanone"
            elif atom_name in PIPERIDINE_ATOMS:
                moiety = "piperidine"
            elif atom_name in BENZYL_ATOMS:
                moiety = "benzyl"
            else:
                moiety = "linker"
            atom_entry: dict[str, Any] = {
                "name": atom_name,
                "elem": elem,
                "pos": [x, y, z],
                "moiety": moiety,
            }
            if atom_name == "N14":
                atom_entry["formalCharge"] = 1
            if atom_name == "C8":
                atom_entry["chirality"] = "R"
            e20_raw.append(atom_entry)
        elif rec == "HETATM" and res_name == "HOH":
            waters_raw[resi] = {"resi": resi, "name": f"HOH{resi}", "elem": "O", "pos": [x, y, z]}
        elif rec == "ATOM":
            if atom_name == "CA":
                backbone_a_raw.append({"resi": resi, "resn": res_name, "ss": ss_for(resi, "A"), "pos": [x, y, z]})
            if res_name == "CYS" and atom_name == "SG":
                sg_atoms_a[resi] = [x, y, z]
            if resi in KEY_RESIDUES:
                res_names[resi] = res_name
                residues_raw.setdefault(resi, []).append({"name": atom_name, "elem": elem, "pos": [x, y, z]})

    origin = centroid([a["pos"] for a in e20_raw])

    def shift(p: list[float]) -> list[float]:
        return [round3(p[0] - origin[0]), round3(p[1] - origin[1]), round3(p[2] - origin[2])]

    backbone = [{**b, "pos": shift(b["pos"])} for b in backbone_a_raw]
    dimer_backbone = [{**b, "pos": shift(b["pos"])} for b in backbone_b_raw]

    disulfides: list[dict[str, Any]] = []
    for r1, r2, pdb_d in ssbonds_raw:
        if r1 in sg_atoms_a and r2 in sg_atoms_a:
            p1, p2 = shift(sg_atoms_a[r1]), shift(sg_atoms_a[r2])
            disulfides.append({
                "id": f"ss_{r1}_{r2}",
                "resA": f"Cys{r1}",
                "resB": f"Cys{r2}",
                "p1": p1,
                "p2": p2,
                "distance": round(pdb_d, 2),
            })

    glycans: list[dict[str, Any]] = []
    for (ch, resi, rname), pts in sorted(glycan_clusters_raw.items()):
        glycans.append({
            "id": f"{rname}{resi}_{ch}",
            "name": f"{rname} {resi}",
            "chain": ch,
            "pos": shift(centroid(pts)),
            "atomCount": len(pts),
        })

    ligand_atoms = [{**a, "pos": shift(a["pos"])} for a in e20_raw]
    ligand_bonds = infer_bonds_typed(ligand_atoms, is_e20=True)
    lig_by_name = {a["name"]: a for a in ligand_atoms}

    residues_out: list[dict[str, Any]] = []
    res_atom_map: dict[tuple[int, str], dict[str, Any]] = {}
    res_by_id: dict[int, dict[str, Any]] = {}
    for resi in sorted(KEY_RESIDUES):
        if resi not in residues_raw:
            continue
        atoms = [{**a, "pos": shift(a["pos"])} for a in residues_raw[resi]]
        bonds = infer_bonds_typed(atoms, resn=res_names[resi])
        meta = KEY_RESIDUES[resi]
        ca_atom = next((a for a in atoms if a["name"] == "CA"), atoms[0])
        sidechain_pts = [a["pos"] for a in atoms if a["name"] not in ("N", "CA", "C", "O")] or [ca_atom["pos"]]
        entry = {
            "id": f"{res_names[resi]}{resi}",
            "resi": resi,
            "uniprotResi": resi + UNIPROT_OFFSET,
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

    selected_water_ids = [931, 953, 856, 793]
    waters_out: list[dict[str, Any]] = []
    water_by_id: dict[int, dict[str, Any]] = {}
    water_notes = {
        931: "Critical conserved water bridging protonated piperidine N14+ (3.06 Å) to Tyr337.OH (2.45 Å) and Tyr341.OH (2.84 Å).",
        953: "Outer-rim water chelating the dimethoxy substituents O25 (2.84 Å) and O27 (3.30 Å) of (R)-donepezil's indanone ring.",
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
        "wb_n14_hoh931", "water_bridge", "E20.N14+", "HOH931",
        lig_by_name["N14"]["pos"], water_by_id[931]["pos"],
        "Protonated piperidine NH+ (pKa ~8.9) engages conserved water HOH931 inside the mid-gorge.",
    )
    add_interaction(
        "wb_hoh931_tyr337", "water_bridge", "HOH931", "Tyr337.OH",
        water_by_id[931]["pos"], res_atom_map[(337, "OH")]["pos"],
        "Tight hydrogen bond linking HOH931 to Tyr337's phenolic hydroxyl.",
    )
    add_interaction(
        "wb_hoh931_tyr341", "water_bridge", "HOH931", "Tyr341.OH",
        water_by_id[931]["pos"], res_atom_map[(341, "OH")]["pos"],
        "Completes the Tyr337–HOH931–Tyr341 network stabilizing donepezil's cationic piperidine core.",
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

    # 3. π–π stacking with TRUE interplanar distance & tilt angle
    def ring_pts_res(resi: int, names: list[str]) -> list[list[float]]:
        return [res_atom_map[(resi, n)]["pos"] for n in names if (resi, n) in res_atom_map]

    indanone_ring = [lig_by_name[n]["pos"] for n in ["C1", "C2", "C3", "C4", "C5", "C6"]]
    trp286_ring = ring_pts_res(286, ["CD2", "CE2", "CE3", "CZ2", "CZ3", "CH2", "CG", "CD1", "NE1"])
    c_ind, c_t286 = centroid(indanone_ring), centroid(trp286_ring)
    n_ind, n_t286 = normal_of_points(indanone_ring), normal_of_points(trp286_ring)
    d_plane_pas, tilt_pas = plane_metrics(c_ind, n_ind, c_t286, n_t286)
    add_interaction(
        "pi_indanone_trp286", "pi_stack", "Indanone", "Trp286",
        c_ind, c_t286,
        f"Parallel π–π stacking at the PAS (centroid 4.30 Å; interplanar {d_plane_pas:.2f} Å, tilt {tilt_pas:.1f}°).",
        {"n1": n_ind, "n2": n_t286, "planeDistance": d_plane_pas, "tiltDeg": tilt_pas},
    )

    benzyl_ring = [lig_by_name[n]["pos"] for n in ["C18", "C19", "C20", "C21", "C22", "C23"]]
    trp86_ring = ring_pts_res(86, ["CD2", "CE2", "CE3", "CZ2", "CZ3", "CH2", "CG", "CD1", "NE1"])
    c_bnz, c_t86 = centroid(benzyl_ring), centroid(trp86_ring)
    n_bnz, n_t86 = normal_of_points(benzyl_ring), normal_of_points(trp86_ring)
    d_plane_cas, tilt_cas = plane_metrics(c_bnz, n_bnz, c_t86, n_t86)
    add_interaction(
        "pi_benzyl_trp86", "pi_stack", "Benzyl", "Trp86",
        c_bnz, c_t86,
        f"Floor π–π stacking in the CAS (centroid 4.01 Å; interplanar {d_plane_cas:.2f} Å, tilt {tilt_cas:.1f}°).",
        {"n1": n_bnz, "n2": n_t86, "planeDistance": d_plane_cas, "tiltDeg": tilt_cas},
    )

    # 4. True cation–π (Tyr337) vs steric wall (Phe338 at 6.11 Å)
    tyr337_ring = ring_pts_res(337, ["CG", "CD1", "CD2", "CE1", "CE2", "CZ"])
    n_y337 = normal_of_points(tyr337_ring)
    add_interaction(
        "catpi_n14_tyr337", "cation_pi", "E20.N14+", "Tyr337",
        lig_by_name["N14"]["pos"], centroid(tyr337_ring),
        "Genuine cation–π stabilization of protonated piperidine N14+ against Tyr337's phenyl face.",
        {"n2": n_y337},
    )
    phe338_ring = ring_pts_res(338, ["CG", "CD1", "CD2", "CE1", "CE2", "CZ"])
    add_interaction(
        "wall_n14_phe338", "steric_wall", "E20.N14+", "Phe338",
        lig_by_name["N14"]["pos"], centroid(phe338_ring),
        "Aromatic steric/hydrophobic wall across the mid-gorge bottleneck (6.11 Å — beyond direct cation–π range).",
        {"n2": normal_of_points(phe338_ring)},
    )

    # 5. Catalytic triad: note perturbed 3.97 Å rotamer + real Ser203.OG contacts to Ala204.N & Glu202.OE1
    add_interaction(
        "triad_ser203_his447", "triad_perturbed", "Ser203.OG", "His447.NE2",
        res_atom_map[(203, "OG")]["pos"], res_atom_map[(447, "NE2")]["pos"],
        "Non-productive flipped rotamer in 4EY7: 3.97 Å exceeds a canonical ~2.8 Å H-bond (Ser203.OG turns toward Ala204.N & Glu202.OE1).",
    )
    add_interaction(
        "hb_ser203_ala204", "hbond", "Ser203.OG", "Ala204.N",
        res_atom_map[(203, "OG")]["pos"], res_atom_map[(204, "N")]["pos"],
        "Tight H-bond holding the flipped Ser203.OG rotamer toward the oxyanion hole in 4EY7.",
    )
    add_interaction(
        "hb_ser203_glu202", "hbond", "Ser203.OG", "Glu202.OE1",
        res_atom_map[(203, "OG")]["pos"], res_atom_map[(202, "OE1")]["pos"],
        "Electrostatic / H-bond contact stabilizing Ser203.OG adjacent to Glu202 in the inhibited crystal state.",
    )
    glu_oxy = min(
        [res_atom_map[(334, "OE1")], res_atom_map[(334, "OE2")]],
        key=lambda o: dist3(o["pos"], res_atom_map[(447, "ND1")]["pos"]),
    )
    add_interaction(
        "triad_his447_glu334", "triad_relay", "His447.ND1", f"Glu334.{glu_oxy['name']}",
        res_atom_map[(447, "ND1")]["pos"], glu_oxy["pos"],
        "Charge-relay anchor polarizing His447 to stabilize the positive imidazolium state during catalysis.",
    )

    gorge_axis = [
        [round3(v) for v in centroid([res_by_id[286]["center"], res_by_id[72]["center"]])],
        [round3(v) for v in centroid([res_by_id[286]["center"], lig_by_name["C2"]["pos"]])],
        [round3(v) for v in centroid([lig_by_name["C7"]["pos"], res_by_id[341]["center"]])],
        [round3(v) for v in lig_by_name["C11"]["pos"]],
        [round3(v) for v in centroid([lig_by_name["N14"]["pos"], res_by_id[337]["center"], res_by_id[124]["center"]])],
        [round3(v) for v in centroid([lig_by_name[n]["pos"] for n in ["C18", "C21", "C23"]])],
        [round3(v) for v in centroid([res_by_id[86]["center"], res_by_id[203]["center"], res_by_id[447]["center"]])],
    ]

    def cam_for(pts: list[list[float]], offset: list[float]) -> tuple[list[float], list[float]]:
        t = centroid(pts)
        c = [round3(t[i] + offset[i]) for i in range(3)]
        return c, [round3(v) for v in t]

    all_e20 = [a["pos"] for a in ligand_atoms]
    ov_cam, ov_tgt = cam_for(all_e20 + [res_by_id[203]["center"], res_by_id[286]["center"]], [-9.0, -14.0, 15.0])
    pas_cam, pas_tgt = cam_for([res_by_id[286]["center"], res_by_id[72]["center"], lig_by_name["C2"]["pos"]], [-8.5, -5.5, 11.0])
    gorge_cam, gorge_tgt = cam_for([res_by_id[124]["center"], res_by_id[337]["center"], res_by_id[338]["center"], res_by_id[341]["center"]], [-12.0, -9.0, 9.0])
    wb_cam, wb_tgt = cam_for([water_by_id[931]["pos"], lig_by_name["N14"]["pos"], res_by_id[337]["center"], res_by_id[341]["center"]], [-9.5, -6.0, 8.0])
    acyl_cam, acyl_tgt = cam_for([res_by_id[295]["center"], res_by_id[297]["center"], lig_by_name["O24"]["pos"]], [8.0, 5.5, -10.5])
    cas_cam, cas_tgt = cam_for([res_by_id[86]["center"], res_by_id[202]["center"], lig_by_name["C20"]["pos"]], [7.0, -10.5, 8.5])
    triad_cam, triad_tgt = cam_for([res_by_id[203]["center"], res_by_id[447]["center"], res_by_id[334]["center"], res_by_id[121]["center"]], [10.0, -6.5, -6.0])
    back_cam, back_tgt = cam_for([res_by_id[86]["center"], res_by_id[133]["center"], res_by_id[449]["center"]], [11.0, -12.0, 9.5])

    regions = [
        {
            "id": "overview",
            "title": "Full 20 Å Gorge",
            "depthAngstrom": "0–20 Å",
            "subtitle": "Dual-Site (R)-Donepezil Span",
            "summary": "(R)-donepezil spans nearly the entire 20 Å aromatic gorge of human AChE, bridging the peripheral anionic site (Trp286) down to the catalytic anionic site (Trp86). Clinical Aricept is racemic, though 4EY7 captures the (R)-enantiomer.",
            "cameraPos": ov_cam,
            "target": ov_tgt,
            "highlightResidues": ["TRP286", "TYR72", "TYR124", "PHE295", "TYR337", "TYR341", "TRP86", "SER203", "HIS447", "GLU334"],
            "highlightMoieties": ["indanone", "piperidine", "benzyl"],
            "interactionTypes": ["hbond", "water_bridge", "pi_stack", "cation_pi", "triad_relay", "triad_perturbed", "steric_wall"],
        },
        {
            "id": "pas_entrance",
            "title": "PAS Entrance",
            "depthAngstrom": "0–5 Å",
            "subtitle": "Trp286 Rim & Aβ Hypothesis",
            "summary": f"At the mouth of the gorge, Trp286 stacks face-to-face with donepezil's dimethoxyindanone (interplanar {d_plane_pas:.2f} Å, tilt {tilt_pas:.1f}°). PAS binding historically sparked the amyloid-β co-aggregation hypothesis, though clinical trials did not prove disease modification.",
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
            "subtitle": "Cation–π & Protonated N14+",
            "summary": "At pH 7.4, donepezil's piperidine N14 (pKa ~8.9) is >97% protonated (NH+), engaging a genuine cation–π contact with Tyr337 (3.92 Å) while Phe338 (6.11 Å) forms the opposite hydrophobic wall.",
            "cameraPos": gorge_cam,
            "target": gorge_tgt,
            "highlightResidues": ["TYR124", "TYR337", "PHE338", "TYR341", "ASP74"],
            "highlightMoieties": ["piperidine"],
            "interactionTypes": ["cation_pi", "steric_wall", "water_bridge"],
        },
        {
            "id": "water_bridges",
            "title": "Ordered Water Bridges",
            "depthAngstrom": "8–11 Å",
            "subtitle": "Conserved Solvent · HOH931 & HOH953",
            "summary": "Conserved water HOH931 bridges N14+ (3.06 Å) to Tyr337.OH (2.45 Å) and Tyr341.OH (2.84 Å). HOH953 chelates both dimethoxy oxygens (O25, O27) near the gorge entrance.",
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
            "subtitle": "BChE Selectivity Gate & H-Bond",
            "summary": "Phe295 and Phe297 restrict pocket volume (replaced by Leu286/Val288 in BChE, explaining donepezil's high selectivity). Phe295.N forms donepezil's sole direct protein H-bond (2.94 Å to C7=O24).",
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
            "subtitle": "Trp86 π–π Anchor",
            "summary": f"At the deep choline pocket, the distal benzyl ring packs tightly against Trp86 (interplanar {d_plane_cas:.2f} Å, tilt {tilt_cas:.1f}°), blocking incoming acetylcholine.",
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
            "subtitle": "Ser203–His447–Glu334 & Rotamer",
            "summary": "At the dead end sits Ser203–His447–Glu334 (P22303: Ser234–His478–Glu365). In 4EY7, Ser203.OG is flipped 3.97 Å away from His447 toward Ala204.N (2.69 Å) and Glu202.OE1 (2.98 Å), while His447–Glu334 holds a tight 2.76 Å H-bond.",
            "cameraPos": triad_cam,
            "target": triad_tgt,
            "highlightResidues": ["SER203", "HIS447", "GLU334", "GLY121", "GLY122", "ALA204", "GLU202"],
            "highlightMoieties": [],
            "interactionTypes": ["triad_relay", "triad_perturbed", "hbond"],
        },
        {
            "id": "back_door",
            "title": "Back-Door Channel",
            "depthAngstrom": "Side Exit",
            "subtitle": "MD Product-Clearance Gate",
            "summary": "Molecular dynamics simulations (Gilson et al., Science 1994) revealed a transient 'back door' near Trp86, Tyr133, and Tyr449 that may let choline and acetate exit without fighting incoming substrate down the narrow gorge.",
            "cameraPos": back_cam,
            "target": back_tgt,
            "highlightResidues": ["TRP86", "TYR133", "TYR449", "GLU202"],
            "highlightMoieties": ["benzyl"],
            "interactionTypes": ["pi_stack"],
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
            "ligandName": "(R)-Donepezil",
            "enantiomer": "(R)-enantiomer at C8 (clinical Aricept is racemic)",
            "backboneCount": len(backbone),
            "dimerBackboneCount": len(dimer_backbone),
            "originOffset": [round3(v) for v in origin],
            "numberingOffset": UNIPROT_OFFSET,
            "numberingNote": "PDB 4EY7 uses mature numbering shifted −31 aa vs. UniProt P22303 (614 aa preproprotein; e.g., Ser203 = P22303 Ser234; Torpedo Ser200).",
            "rcsbUrl": "https://www.rcsb.org/structure/4EY7",
        },
        "backbone": backbone,
        "dimerBackbone": dimer_backbone,
        "disulfides": disulfides,
        "glycans": glycans,
        "residues": residues_out,
        "ligand": {
            "id": "E20",
            "name": "(R)-Donepezil",
            "enantiomer": "(R)-enantiomer at C8",
            "protonationNote": "Piperidine N14 (pKa ~8.9) is >97% protonated (NH+) at physiological pH 7.4.",
            "atoms": ligand_atoms,
            "bonds": ligand_bonds,
            "moieties": [
                {
                    "id": "indanone",
                    "name": "5,6-Dimethoxyindanone",
                    "targetSite": "PAS Entrance & Acyl Pocket",
                    "description": f"Parallel π–π stacks with Trp286 (interplanar {d_plane_pas:.2f} Å), H-bonds via C7=O24 to Phe295.N (2.94 Å), and chelates HOH953.",
                },
                {
                    "id": "piperidine",
                    "name": "Protonated Piperidine (N14+)",
                    "targetSite": "Mid-Gorge Bottleneck",
                    "description": "Cationic NH+ at pH 7.4 forms a cation–π contact with Tyr337 (3.92 Å) and bridges conserved water HOH931.",
                },
                {
                    "id": "benzyl",
                    "name": "N-Benzyl Ring",
                    "targetSite": "CAS Floor",
                    "description": f"Packs face-to-face against Trp86 (interplanar {d_plane_cas:.2f} Å) in the choline pocket, blocking substrate access.",
                },
            ],
        },
        "waters": waters_out,
        "interactions": interactions,
        "gorgeAxis": gorge_axis,
        "regions": regions,
    }


def extract_human_activities(path: Path, target_chembl_id: str) -> tuple[list[float], list[float], list[dict[str, Any]]]:
    """Strictly filter ChEMBL records by exact target_chembl_id AND Homo sapiens."""
    if not path.exists():
        return [], [], []
    acts = json.loads(path.read_text()).get("activities", [])
    ic50s: list[float] = []
    kis: list[float] = []
    samples: list[dict[str, Any]] = []
    for a in acts:
        if a.get("target_chembl_id") != target_chembl_id:
            continue
        if a.get("target_organism") != "Homo sapiens":
            continue
        val_str = a.get("standard_value")
        if not val_str or a.get("standard_units") != "nM" or a.get("standard_relation") != "=":
            continue
        typ = a.get("standard_type")
        if typ not in ("IC50", "Ki"):
            continue
        val = float(val_str)
        if typ == "IC50":
            ic50s.append(val)
        else:
            kis.append(val)
        if len(samples) < 4:
            samples.append({
                "type": typ,
                "valueNm": round(val, 2),
                "pchembl": a.get("pchembl_value"),
                "description": (a.get("assay_description") or "").strip(),
            })
    return ic50s, kis, samples


def compile_telemetry() -> dict[str, Any]:
    pub_resolve = json.loads((RAW / "pubchem_donepezil_resolve.json").read_text())
    pub_props = json.loads((RAW / "pubchem_donepezil_props.json").read_text())
    pub_pharm = json.loads((RAW / "pubchem_donepezil_pharm.json").read_text())
    gal_resolve = json.loads((RAW / "pubchem_galantamine.json").read_text())
    riv_resolve = json.loads((RAW / "pubchem_rivastigmine.json").read_text())

    prop_row = pub_props["PropertyTable"]["Properties"][0]
    res_row = pub_resolve["properties"]["PropertyTable"]["Properties"][0]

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

    # Strictly human Homo sapiens ChEMBL filtering (zero bovine/eel/rat contamination!)
    done_ache_path = RAW / "chembl_donepezil_ache_strict.json"
    if not done_ache_path.exists():
        done_ache_path = RAW / "chembl_donepezil_ic50.json"
    d_ache_ic50, d_ache_ki, curated_assays = extract_human_activities(done_ache_path, "CHEMBL220")
    d_bche_ic50, _, _ = extract_human_activities(RAW / "chembl_donepezil_bche.json", "CHEMBL1914")
    if not d_bche_ic50:
        d_bche_ic50, _, _ = extract_human_activities(RAW / "chembl_donepezil_ic50.json", "CHEMBL1914")

    g_ache_ic50, _, _ = extract_human_activities(RAW / "chembl_galantamine_ache.json", "CHEMBL220")
    g_bche_ic50, _, _ = extract_human_activities(RAW / "chembl_galantamine_bche.json", "CHEMBL1914")
    r_ache_ic50, _, _ = extract_human_activities(RAW / "chembl_rivastigmine_ache.json", "CHEMBL220")
    r_bche_ic50, _, _ = extract_human_activities(RAW / "chembl_rivastigmine_bche.json", "CHEMBL1914")

    def med_opt(vals: list[float]) -> float | None:
        return round(statistics.median(vals), 2) if vals else None

    def sel_opt(bche: list[float], ache: list[float]) -> float | None:
        if bche and ache and statistics.median(ache) > 0:
            ratio = statistics.median(bche) / statistics.median(ache)
            return round(ratio) if ratio >= 2 else round(ratio, 2)
        return None

    median_ic50 = med_opt(d_ache_ic50)
    median_bche = round(statistics.median(d_bche_ic50), 1) if d_bche_ic50 else None
    selectivity = sel_opt(d_bche_ic50, d_ache_ic50)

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

    mw = float(prop_row["MolecularWeight"])
    xlogp = float(prop_row["XLogP"])
    tpsa = float(prop_row["TPSA"])
    hbd = int(prop_row["HBondDonorCount"])
    hba = int(prop_row["HBondAcceptorCount"])

    return {
        "drug": {
            "name": "Donepezil",
            "enantiomer": "(R)-donepezil in PDB 4EY7",
            "clinicalForm": "Racemic (±) hydrochloride (Aricept); ~70 h half-life allows once-daily dosing",
            "chemblId": "CHEMBL502",
            "pubchemCid": int(prop_row["CID"]),
            "maxPhase": 4,
            "formula": prop_row["MolecularFormula"],
            "molecularWeight": mw,
            "exactMass": float(prop_row["ExactMass"]),
            "xLogP": xlogp,
            "tpsa": tpsa,
            "hbd": hbd,
            "hba": hba,
            "rotatableBonds": int(prop_row["RotatableBondCount"]),
            "pKa": 8.9,
            "protonationAtPh74": ">97% protonated (piperidine NH+) at physiological pH 7.4",
            "lipinskiRo5Pass": (mw <= 500 and xlogp <= 5 and hbd <= 5 and hba <= 10),
            "bbbNote": "Low TPSA (38.8 Å²) and lipophilicity (XLogP 4.3) support strong blood–brain barrier penetration into the CNS.",
            "peripheralSideEffects": "Peripheral AChE inhibition (GI tract, heart, skeletal muscle) drives common side effects like nausea, bradycardia, and muscle cramps.",
            "halfLifeHours": 70,
            "symptomaticDisclaimer": "Donepezil provides modest symptomatic cognitive support in mild–severe Alzheimer's disease; it does not halt underlying amyloid/tau neurodegeneration.",
            "smiles": res_row["SMILES"],
            "isomericSmilesR": "COc1cc2c(cc1OC)C(=O)[C@@H](CC1CCN(Cc3ccccc3)CC1)C2",
            "inChiKey": res_row["InChIKey"],
            "mechanism": moa_snippet,
            "comparators": [
                {
                    "name": "Galantamine",
                    "chemblId": "CHEMBL659",
                    "pubchemCid": gal_resolve["identifiers"]["IdentifierList"]["CID"][0],
                    "humanAcheMedianIc50Nm": med_opt(g_ache_ic50),
                    "humanBcheMedianIc50Nm": med_opt(g_bche_ic50),
                    "selectivityFoldOverBche": sel_opt(g_bche_ic50, g_ache_ic50),
                    "mechanismClass": "Reversible competitive + nAChR modulator",
                    "note": "Moderate AChE inhibition plus positive allosteric modulation of nicotinic receptors.",
                },
                {
                    "name": "Rivastigmine",
                    "chemblId": "CHEMBL636",
                    "pubchemCid": riv_resolve["identifiers"]["IdentifierList"]["CID"][0],
                    "humanAcheMedianIc50Nm": med_opt(r_ache_ic50),
                    "humanBcheMedianIc50Nm": med_opt(r_bche_ic50),
                    "selectivityFoldOverBche": sel_opt(r_bche_ic50, r_ache_ic50),
                    "mechanismClass": "Pseudo-irreversible carbamate (dual AChE/BChE)",
                    "note": "Carbamoylates Ser203; dual BChE inhibition becomes relevant as cortical BChE rises in late AD.",
                },
            ],
            "inhibitorClasses": [
                {"name": "Reversible dual-site", "example": "Donepezil", "mechanism": "Non-covalently spans PAS & CAS; dissociates reversibly."},
                {"name": "Carbamate (pseudo-irreversible)", "example": "Rivastigmine", "mechanism": "Transiently carbamoylates Ser203.OG (hours to regenerate)."},
                {"name": "Organophosphates & microbial toxins", "example": "Sarin, anatoxin-a(s)", "mechanism": "Irreversibly phosphorylate Ser203.OG and can undergo 'aging' (dealkylation)."},
            ],
        },
        "bioactivity": {
            "targetChemblId": "CHEMBL220",
            "targetOrganism": "Homo sapiens",
            "targetName": "Human Acetylcholinesterase",
            "bcheTargetChemblId": "CHEMBL1914",
            "humanAcheMedianIc50Nm": median_ic50,
            "humanAcheIc50RangeNm": [round(min(d_ache_ic50), 2), round(max(d_ache_ic50), 2)] if d_ache_ic50 else None,
            "humanAcheKiNm": med_opt(d_ache_ki),
            "humanBcheMedianIc50Nm": median_bche,
            "selectivityFoldOverBche": selectivity,
            "sampleCountAche": len(d_ache_ic50),
            "sampleCountBche": len(d_bche_ic50),
            "bcheSelectivityBasis": "Phe295 and Phe297 restrict AChE's acyl pocket; human BChE substitutes smaller Leu286 and Val288.",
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
            "numberingNote": "UniProt P22303 counts the 31-aa signal peptide: PDB 4EY7 Ser203 = P22303 Ser234 (Torpedo Ser200).",
            "isoforms": [
                {"name": "AChE-T (tailed)", "location": "Brain synapses & skeletal muscle NMJ", "role": "Forms tetramers anchored by PRiMA (CNS) or ColQ (muscle)."},
                {"name": "AChE-H (hydrophobic)", "location": "Red blood cell membranes", "role": "GPI-anchored dimer carrying the Yt (Cartwright) blood group antigen."},
                {"name": "AChE-R (readthrough)", "location": "Soluble monomer (stress-induced)", "role": "Upregulated under acute stress or cholinergic inhibitor exposure."},
            ],
            "gtexDataset": gtex_id["dataset_id"],
            "gtexGencodeId": gtex_id["gencode_id"],
            "topTissues": tissues_clean,
        },
        "attributions": [
            {"name": "RCSB PDB (4EY7)", "url": "https://www.rcsb.org/structure/4EY7"},
            {"name": "PubChem (CID 3152)", "url": "https://pubchem.ncbi.nlm.nih.gov/docs/citation-guidelines"},
            {"name": "ChEMBL (CHEMBL502 / CHEMBL220 / CHEMBL1914)", "url": "https://chembl.gitbook.io/chembl-interface-documentation/about"},
            {"name": "Ensembl (GRCh38)", "url": "https://useast.ensembl.org/index.html"},
            {"name": "GTEx Portal (v10)", "url": "https://gtexportal.org/home/license"},
            {"name": "PubMed / NCBI", "url": "https://pubmed.ncbi.nlm.nih.gov/disclaimer/"},
        ],
    }


def compile_literature() -> list[dict[str, Any]]:
    raw_abs = json.loads((RAW / "pubmed_abstracts.json").read_text()) + json.loads((RAW / "pubmed_classic_abs.json").read_text())
    by_pmid = {str(p["pmid"]): p for p in raw_abs}

    selections = [
        {
            "pmid": "23035744",
            "regions": ["overview", "pas_entrance", "water_bridges", "acyl_pocket", "cas_choline_site"],
            "residues": ["TRP286", "PHE295", "TYR337", "TYR341", "TRP86"],
            "takeaway": "Primary crystal structure report for PDB 4EY7 (human AChE–(R)-donepezil, 2.35 Å), revealing the dual-site binding span and water-mediated network.",
        },
        {
            "pmid": "1678899",
            "regions": ["overview", "aromatic_gorge", "catalytic_triad"],
            "residues": ["SER203", "HIS447", "GLU334", "TRP86"],
            "takeaway": "Landmark first atomic structure of AChE (Torpedo californica; triad Ser200/His440/Glu327) uncovering the deep, narrow 20 Å aromatic gorge.",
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
            "takeaway": "Room-temperature crystallography and MD study demonstrating conformational flexibility and mixed binding modes of donepezil inside AChE.",
        },
        {
            "pmid": "28503857",
            "regions": ["overview", "pas_entrance", "acyl_pocket", "water_bridges"],
            "residues": ["TRP286", "PHE295", "PHE297", "TYR341"],
            "takeaway": "Modern structural review synthesizing advances in human AChE inhibitor complexes, glycosylation/expression constraints, and gorge plasticity.",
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
            "regions": ["back_door", "aromatic_gorge", "cas_choline_site"],
            "residues": ["TRP86", "TYR133", "TYR449"],
            "takeaway": "Molecular dynamics simulation identifying a transient 'back door' opening near Trp86 that could clear hydrolysis products.",
        },
        {
            "pmid": "31882733",
            "regions": ["pas_entrance", "cas_choline_site", "aromatic_gorge"],
            "residues": ["TRP286", "TYR341", "TRP86", "TYR337"],
            "takeaway": "Illustrates dual-binding PAS/CAS piperidine scaffolds inspired by donepezil's bridging strategy and the PAS–Aβ aggregation rationale.",
        },
    ]

    papers: list[dict[str, Any]] = []
    for s in selections:
        pmid = s["pmid"]
        if pmid not in by_pmid:
            continue
        p = by_pmid[pmid]
        authors = p.get("authors") or []
        author_str = ", ".join(authors[:3]) + (" et al." if len(authors) > 3 else "") if isinstance(authors, list) else str(authors)
        papers.append({
            "id": f"pmid_{pmid}",
            "pmid": pmid,
            "doi": p.get("doi") or None,
            "title": (p.get("title") or "").strip().rstrip("."),
            "authors": author_str,
            "journal": (p.get("journal") or "").strip(),
            "year": str(p.get("pubdate") or "")[:4],
            "url": f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/",
            "abstract": (p.get("abstract") or "").strip()[:900],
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

    print("Wrote ache_4ey7.json:", (OUT / "ache_4ey7.json").stat().st_size, "bytes")
    print(f"  Chain A: {len(structure['backbone'])} | Chain B dimer: {len(structure['dimerBackbone'])} | Disulfides: {len(structure['disulfides'])} | Glycans: {len(structure['glycans'])} | Regions: {len(structure['regions'])}")
    for ix in structure["interactions"]:
        extra = f" (plane {ix['planeDistance']:.2f} Å, tilt {ix['tiltDeg']:.1f}°)" if "planeDistance" in ix else ""
        print(f"    {ix['type']:16s} {ix['from']:12s} <-> {ix['to']:12s} = {ix['distance']:.2f} A{extra}")
    b = telemetry["bioactivity"]
    print(f"Human-only ChEMBL: AChE IC50={b['humanAcheMedianIc50Nm']} nM (n={b['sampleCountAche']}) | BChE={b['humanBcheMedianIc50Nm']} nM (n={b['sampleCountBche']}) | Selectivity={b['selectivityFoldOverBche']}x")
    for c in telemetry["drug"]["comparators"]:
        print(f"  Comparator {c['name']}: AChE={c['humanAcheMedianIc50Nm']} nM | BChE={c['humanBcheMedianIc50Nm']} nM | sel={c['selectivityFoldOverBche']}x")


if __name__ == "__main__":
    main()
