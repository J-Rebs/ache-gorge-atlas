#!/usr/bin/env python3
"""
Compile verified RCSB PDB 4EY7, PubChem (racemic CID 3152 + (R)-eutomer CID 1150567),
full paginated strictly human ChEMBL (CHEMBL220 / CHEMBL1914), Ensembl GRCh38,
GTEx v10, and PubMed metadata into compact static JSON bundles under public/data/.

Run `python3 scripts/fetch_raw_data.py` first on a fresh clone to populate scripts/raw/.
"""
from __future__ import annotations

import hashlib
import json
import math
import statistics
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "scripts" / "raw"
OUT = ROOT / "public" / "data"
OUT.mkdir(parents=True, exist_ok=True)

# Verified against 4EY7.pdb DBREF: Chain A residues 2–543 map to UniProt P22303 residues 33–574 (33 - 2 = 31).
UNIPROT_OFFSET = 31

KEY_RESIDUES: dict[int, dict[str, Any]] = {
    72:  {"role": "pas",      "label": "Tyr72",  "note": "Aromatic rim of the peripheral anionic site (PAS) guarding the gorge entrance (replaced by Asn68 in human BChE)."},
    74:  {"role": "pas",      "label": "Asp74",  "note": "Acidic gatekeeper at the PAS/mid-gorge transition; anchors HOH856 (2.71 Å) and helps electrostatically steer substrate."},
    86:  {"role": "cas",      "label": "Trp86",  "note": "Floor of the catalytic anionic site (CAS); forms face-to-face π–π stacking with (R)-donepezil's benzyl ring (Torpedo Trp84)."},
    121: {"role": "oxyanion", "label": "Gly121", "note": "Backbone NH donates an H-bond to stabilize the tetrahedral oxyanion intermediate."},
    122: {"role": "oxyanion", "label": "Gly122", "note": "Partner backbone NH in the 3-point oxyanion hole alongside Gly121 and Ala204."},
    124: {"role": "gorge",    "label": "Tyr124", "note": "Mid-gorge aromatic lining residue (Gln119 in human BChE) shaping the narrow bottleneck above the active site."},
    133: {"role": "cas",      "label": "Tyr133", "note": "Polar/aromatic wall near the CAS floor adjacent to the transient back-door region."},
    202: {"role": "cas",      "label": "Glu202", "note": "Conserved ionizable residue flanking Ser203; protonation state strongly affects the His447 H-bond network (Wang et al., 2022)."},
    203: {"role": "triad",    "label": "Ser203", "note": "Catalytic nucleophile (P22303 Ser234). In the donepezil-inhibited 4EY7 crystal its OG is rotated away from His447 toward Ala204.N and Glu202.OE1; this is a non-productive inhibited-state rotamer, not the canonical productive-complex H-bond."},
    204: {"role": "oxyanion", "label": "Ala204", "note": "Third backbone amide NH in the oxyanion hole; donates a strained intramolecular (i, i+1) H-bond (N–H···OG) to flipped Ser203.OG in 4EY7."},
    236: {"role": "acyl",     "label": "Trp236", "note": "Hydrophobic wall supporting the acyl pocket behind Ser203."},
    286: {"role": "pas",      "label": "Trp286", "note": "Signature PAS anchor (replaced by Ala277 in human BChE); π–π stacks with donepezil's dimethoxyindanone ring."},
    295: {"role": "acyl",     "label": "Phe295", "note": "Acyl-pocket gatekeeper (Leu286 in BChE); backbone NH donates donepezil's sole direct protein H-bond to carbonyl O24."},
    297: {"role": "acyl",     "label": "Phe297", "note": "Acyl-pocket steric wall (Val288 in BChE) governing substrate selectivity for acetylcholine over bulkier butyrylcholine."},
    334: {"role": "triad",    "label": "Glu334", "note": "Buried acidic member of the catalytic triad (P22303 Glu365); polarizes His447 through a strong H-bond."},
    337: {"role": "gorge",    "label": "Tyr337", "note": "Mobile mid-gorge swinging gate (Ala328 in BChE); engages protonated piperidine N14+ via face-on cation–π and the HOH931 water bridge."},
    338: {"role": "gorge",    "label": "Phe338", "note": "Hydrophobic aromatic wall lining the mid-gorge bottleneck (beyond direct cation–π range from N14+)."},
    341: {"role": "pas",      "label": "Tyr341", "note": "Spans the upper gorge wall; packs against the indanone and H-bonds to conserved water HOH931."},
    439: {"role": "cas",      "label": "Trp439", "note": "Secondary aromatic wall residue framing the deep active-site floor."},
    447: {"role": "triad",    "label": "His447", "note": "General acid–base catalyst (P22303 His478); relays charge between Ser203 and Glu334 during turnover."},
    449: {"role": "cas",      "label": "Tyr449", "note": "Stabilizes Trp86 and frames the putative 'back-door' exit channel (Torpedo Tyr442)."},
}

INDANONE_ATOMS = {"C1", "C2", "C3", "C4", "C5", "C6", "C7", "C8", "C9", "O24", "O25", "C26", "O27", "C28"}
PIPERIDINE_ATOMS = {"C10", "C11", "C12", "C13", "N14", "C15", "C16"}
BENZYL_ATOMS = {"C17", "C18", "C19", "C20", "C21", "C22", "C23"}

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


def cross3(a: list[float], b: list[float]) -> list[float]:
    return [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ]


def vec_sub(a: list[float], b: list[float]) -> list[float]:
    return [a[i] - b[i] for i in range(3)]


def angle_deg(a: list[float], b: list[float], c: list[float]) -> float:
    """Angle ABC in degrees."""
    u = vec_sub(a, b)
    v = vec_sub(c, b)
    mu = math.sqrt(dot3(u, u))
    mv = math.sqrt(dot3(v, v))
    if mu == 0 or mv == 0:
        return 0.0
    cos_val = max(-1.0, min(1.0, dot3(u, v) / (mu * mv)))
    return math.degrees(math.acos(cos_val))


def centroid(pts: list[list[float]]) -> list[float]:
    n = len(pts)
    return [sum(p[i] for p in pts) / n for i in range(3)]


def normal_of_points_pca(pts: list[list[float]]) -> list[float]:
    """
    True 3x3 covariance matrix PCA best-fit plane normal via symmetric Jacobi eigensolver.
    Returns an unrounded unit vector corresponding to the smallest eigenvalue.
    """
    if len(pts) < 3:
        return [0.0, 1.0, 0.0]
    c = centroid(pts)
    # Build symmetric 3x3 covariance matrix
    cov = [[0.0, 0.0, 0.0] for _ in range(3)]
    for p in pts:
        d = [p[i] - c[i] for i in range(3)]
        for i in range(3):
            for j in range(3):
                cov[i][j] += d[i] * d[j]

    # Jacobi eigendecomposition
    v = [[1.0 if i == j else 0.0 for j in range(3)] for i in range(3)]
    for _ in range(50):
        # Find largest off-diagonal element
        p_idx, q_idx, max_val = 0, 1, abs(cov[0][1])
        for i in range(3):
            for j in range(i + 1, 3):
                if abs(cov[i][j]) > max_val:
                    max_val = abs(cov[i][j])
                    p_idx, q_idx = i, j
        if max_val < 1e-12:
            break
        diff = cov[q_idx][q_idx] - cov[p_idx][p_idx]
        if abs(cov[p_idx][q_idx]) < 1e-15:
            continue
        if abs(diff) < 1e-15:
            t = 1.0 if cov[p_idx][q_idx] >= 0 else -1.0
        else:
            phi = diff / (2.0 * cov[p_idx][q_idx])
            t = 1.0 / (abs(phi) + math.sqrt(phi * phi + 1.0))
            if phi < 0:
                t = -t
        cs = 1.0 / math.sqrt(1.0 + t * t)
        sn = t * cs

        app, aqq, apq = cov[p_idx][p_idx], cov[q_idx][q_idx], cov[p_idx][q_idx]
        cov[p_idx][p_idx] = cs * cs * app - 2.0 * sn * cs * apq + sn * sn * aqq
        cov[q_idx][q_idx] = sn * sn * app + 2.0 * sn * cs * apq + cs * cs * aqq
        cov[p_idx][q_idx] = 0.0
        cov[q_idx][p_idx] = 0.0
        for r in range(3):
            if r != p_idx and r != q_idx:
                arp, arq = cov[r][p_idx], cov[r][q_idx]
                cov[r][p_idx] = cov[p_idx][r] = cs * arp - sn * arq
                cov[r][q_idx] = cov[q_idx][r] = sn * arp + cs * arq
        for r in range(3):
            vrp, vrq = v[r][p_idx], v[r][q_idx]
            v[r][p_idx] = cs * vrp - sn * vrq
            v[r][q_idx] = sn * vrp + cs * vrq

    min_idx = min(range(3), key=lambda i: cov[i][i])
    n = [v[0][min_idx], v[1][min_idx], v[2][min_idx]]
    mag = math.sqrt(dot3(n, n)) or 1.0
    return [n[0] / mag, n[1] / mag, n[2] / mag]


def plane_metrics(c1: list[float], n1: list[float], c2: list[float], n2: list[float]) -> tuple[float, float, float]:
    """Return full-precision (interplanar_dist_A, tilt_deg, lateral_offset_A)."""
    diff = vec_sub(c2, c1)
    d_cent = math.sqrt(dot3(diff, diff))
    d_perp = (abs(dot3(diff, n1)) + abs(dot3(diff, n2))) / 2.0
    lat = math.sqrt(max(0.0, d_cent * d_cent - d_perp * d_perp))
    cos_theta = min(1.0, abs(dot3(n1, n2)))
    tilt = math.degrees(math.acos(cos_theta))
    return d_perp, tilt, lat


def point_to_plane_metrics(pt: list[float], ring_center: list[float], ring_normal: list[float]) -> tuple[float, float, float]:
    """Return (perp_height_A, lateral_offset_A, angle_from_normal_deg) for cation-pi verification."""
    diff = vec_sub(pt, ring_center)
    d_cent = math.sqrt(dot3(diff, diff)) or 1e-9
    h_perp = abs(dot3(diff, ring_normal))
    lat = math.sqrt(max(0.0, d_cent * d_cent - h_perp * h_perp))
    ang = math.degrees(math.acos(min(1.0, h_perp / d_cent)))
    return h_perp, lat, ang


def verify_e20_r_chirality(atoms_by_name: dict[str, dict[str, Any]]) -> tuple[bool, float]:
    """
    Verify (R) configuration at E20 stereocenter C8 from 3D crystal coordinates.
    CIP priorities around C8: 1 = C7(=O), 2 = C9(ring CH2-aryl), 3 = C10(exocyclic CH2-pip), 4 = H (implicit).
    Place implicit H along h_dir = -(u1 + u2 + u3). Looking down C8 -> H, clockwise 1 -> 2 -> 3
    gives dot((v2 - v1) x (v3 - v1), h_dir) > 0 (verified against ideal (R)/(S)-CHBrClF).
    """
    c8 = atoms_by_name["C8"]["pos"]
    v1 = vec_sub(atoms_by_name["C7"]["pos"], c8)
    v2 = vec_sub(atoms_by_name["C9"]["pos"], c8)
    v3 = vec_sub(atoms_by_name["C10"]["pos"], c8)
    def unit(v: list[float]) -> list[float]:
        m = math.sqrt(dot3(v, v)) or 1.0
        return [x / m for x in v]
    u1, u2, u3 = unit(v1), unit(v2), unit(v3)
    h_dir = unit([-(u1[i] + u2[i] + u3[i]) for i in range(3)])
    cip_sign = dot3(cross3(vec_sub(v2, v1), vec_sub(v3, v1)), h_dir)
    return cip_sign > 0.0, round(cip_sign, 3)


def henderson_hasselbalch_protonated_pct(pka: float, ph: float = 7.4) -> float:
    """Fraction of basic amine protonated (BH+) at given pH as a percentage."""
    ratio = 10.0 ** (pka - ph)
    return 100.0 * (ratio / (1.0 + ratio))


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
                if resn in ("NAG", "FUC"):
                    # NAG's N-acetyl carbonyl is the only double bond in these resolved sugars.
                    if resn == "NAG" and pair == frozenset(("C7", "O7")):
                        order = 2
                elif pair == frozenset(("C", "O")):
                    order = 2
                # Resonance-delocalized carboxylates: bond order 1.5 for BOTH C–O bonds
                elif resn == "ASP" and pair in (frozenset(("CG", "OD1")), frozenset(("CG", "OD2"))):
                    order = 1.5
                elif resn == "GLU" and pair in (frozenset(("CD", "OE1")), frozenset(("CD", "OE2"))):
                    order = 1.5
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
    ssbonds_raw: list[tuple[str, int, int, float]] = []
    missing_res_raw: dict[str, list[tuple[int, str]]] = {"A": [], "B": []}
    glycan_links: dict[tuple[str, int], tuple[str, int, str]] = {}  # (gly_ch, gly_resi) -> (prot_ch, prot_resi, prot_resn)
    glycan_link_records_raw: list[dict[str, Any]] = []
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
        elif rec == "REMARK" and line.startswith("REMARK 465"):
            parts = line[10:].split()
            # REMARK 465   PRO A   259
            if len(parts) == 3 and parts[1] in ("A", "B"):
                try:
                    missing_res_raw[parts[1]].append((int(parts[2]), parts[0]))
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
        elif rec == "SSBOND":
            c1, c2 = line[15:16], line[29:30]
            if c1 == c2 and c1 in ("A", "B"):
                ssbonds_raw.append((c1, int(line[17:21]), int(line[31:35]), float(line[73:78])))
        elif rec == "LINK":
            r1, ch1, seq1 = line[17:20].strip(), line[21:22], line[22:26].strip()
            r2, ch2, seq2 = line[47:50].strip(), line[51:52], line[52:56].strip()
            if seq1.isdigit() and seq2.isdigit():
                s1, s2 = int(seq1), int(seq2)
                if r1 in ("NAG", "FUC") or r2 in ("NAG", "FUC"):
                    glycan_link_records_raw.append({
                        "atom1": line[12:16].strip(), "resn1": r1, "chain1": ch1, "resi1": s1,
                        "atom2": line[42:46].strip(), "resn2": r2, "chain2": ch2, "resi2": s2,
                    })
                if r1 == "ASN" and r2 in ("NAG", "FUC"):
                    glycan_links[(ch2, s2)] = (ch1, s1, r1)
                elif r2 == "ASN" and r1 in ("NAG", "FUC"):
                    glycan_links[(ch1, s1)] = (ch2, s2, r2)
                elif r1 in ("NAG", "FUC") and r2 in ("NAG", "FUC"):
                    # Propagate carbohydrate chain links (e.g., NAG1 -> NAG2 -> FUC3)
                    if (ch1, s1) in glycan_links:
                        glycan_links[(ch2, s2)] = glycan_links[(ch1, s1)]
                    elif (ch2, s2) in glycan_links:
                        glycan_links[(ch1, s1)] = glycan_links[(ch2, s2)]

    # Second pass propagation for LINK ordering
    for _ in range(3):
        for line in lines:
            if line[:6].strip() != "LINK":
                continue
            r1, ch1, seq1 = line[17:20].strip(), line[21:22], line[22:26].strip()
            r2, ch2, seq2 = line[47:50].strip(), line[51:52], line[52:56].strip()
            if seq1.isdigit() and seq2.isdigit() and r1 in ("NAG", "FUC") and r2 in ("NAG", "FUC"):
                k1, k2 = (ch1, int(seq1)), (ch2, int(seq2))
                if k1 in glycan_links and k2 not in glycan_links:
                    glycan_links[k2] = glycan_links[k1]
                elif k2 in glycan_links and k1 not in glycan_links:
                    glycan_links[k1] = glycan_links[k2]

    # Group all contiguous missing residues, including terminal gaps from REMARK 465.
    missing_loops: list[dict[str, Any]] = []
    for ch in ("A", "B"):
        items = sorted(missing_res_raw[ch], key=lambda x: x[0])
        if not items:
            continue
        cur = [items[0]]
        for it in items[1:]:
            if it[0] == cur[-1][0] + 1:
                cur.append(it)
            else:
                missing_loops.append({
                    "chain": ch,
                    "kind": "internal" if (10 < cur[0][0] and cur[-1][0] < 540) else "terminal",
                    "startResn": cur[0][1].title(),
                    "startResi": cur[0][0],
                    "endResn": cur[-1][1].title(),
                    "endResi": cur[-1][0],
                    "missingCount": len(cur),
                })
                cur = [it]
        missing_loops.append({
            "chain": ch,
            "kind": "internal" if (10 < cur[0][0] and cur[-1][0] < 540) else "terminal",
            "startResn": cur[0][1].title(),
            "startResi": cur[0][0],
            "endResn": cur[-1][1].title(),
            "endResi": cur[-1][0],
            "missingCount": len(cur),
        })

    # Pass 1: determine highest-occupancy altLoc per (chain, resi) (tie-break: lower mean B-factor, then 'A')
    alt_stats: dict[tuple[str, int], dict[str, list[tuple[float, float]]]] = {}
    for line in lines:
        rec = line[:6].strip()
        if rec not in ("ATOM", "HETATM"):
            continue
        ch = line[21:22]
        if ch not in ("A", "B", "C", "D"):
            continue
        alt = line[16:17]
        if alt == " ":
            continue
        resi = int(line[22:26])
        occ = float(line[54:60]) if line[54:60].strip() else 1.0
        bfac = float(line[60:66]) if line[60:66].strip() else 0.0
        alt_stats.setdefault((ch, resi), {}).setdefault(alt, []).append((occ, bfac))

    best_alt: dict[tuple[str, int], str] = {}
    alt_chosen_count = 0
    for key, alts in alt_stats.items():
        chosen = max(
            alts.keys(),
            key=lambda a: (
                sum(x[0] for x in alts[a]) / len(alts[a]),
                -(sum(x[1] for x in alts[a]) / len(alts[a])),
                -ord(a),
            ),
        )
        best_alt[key] = chosen
        if key[0] == "A":
            alt_chosen_count += 1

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
    sg_atoms: dict[tuple[str, int], list[float]] = {}
    glycan_clusters_raw: dict[tuple[str, int, str], list[dict[str, Any]]] = {}
    prot_a_bfactors: list[float] = []
    chain_b_check_atoms: dict[tuple[str, int, str], list[float]] = {}
    asn_nd2: dict[tuple[str, int], list[float]] = {}

    for line in lines:
        rec = line[:6].strip()
        if rec not in ("ATOM", "HETATM"):
            continue
        ch = line[21:22]
        if ch not in ("A", "B", "C", "D"):
            continue
        resi = int(line[22:26])
        alt = line[16:17]
        if alt != " " and best_alt.get((ch, resi)) != alt:
            continue

        atom_name = line[12:16].strip()
        res_name = line[17:20].strip()
        x = float(line[30:38])
        y = float(line[38:46])
        z = float(line[46:54])
        occ = float(line[54:60]) if line[54:60].strip() else 1.0
        bfac = float(line[60:66]) if line[60:66].strip() else 0.0
        elem = line[76:78].strip().upper() or atom_name[0]
        if elem == "H":
            continue

        if rec == "ATOM" and res_name == "ASN" and atom_name == "ND2" and ch in ("A", "B"):
            asn_nd2[(ch, resi)] = [x, y, z]

        if rec == "HETATM" and res_name in ("NAG", "FUC"):
            glycan_clusters_raw.setdefault((ch, resi, res_name), []).append({
                "name": atom_name, "elem": elem, "pos": [x, y, z],
            })
            continue

        if ch in ("C", "D"):
            continue

        if ch == "B":
            if rec == "ATOM" and atom_name == "CA":
                backbone_b_raw.append({"resi": resi, "resn": res_name, "ss": ss_for(resi, "B"), "pos": [x, y, z]})
            if rec == "ATOM" and res_name == "CYS" and atom_name == "SG":
                sg_atoms[("B", resi)] = [x, y, z]
            if (resi, atom_name) in ((203, "OG"), (447, "NE2"), (295, "N")):
                chain_b_check_atoms[(res_name, resi, atom_name)] = [x, y, z]
            if rec == "HETATM" and res_name == "E20" and atom_name == "O24":
                chain_b_check_atoms[(res_name, resi, atom_name)] = [x, y, z]
            continue

        # Chain A processing
        if rec == "HETATM" and res_name == "E20":
            if atom_name in INDANONE_ATOMS:
                moiety = "indanone"
            elif atom_name in PIPERIDINE_ATOMS:
                moiety = "piperidine"
            else:
                moiety = "benzyl"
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
            waters_raw[resi] = {
                "resi": resi,
                "name": f"HOH{resi}",
                "elem": "O",
                "pos": [x, y, z],
                "occupancy": round(occ, 2),
                "bFactor": round(bfac, 2),
            }
        elif rec == "ATOM":
            prot_a_bfactors.append(bfac)
            if atom_name == "CA":
                backbone_a_raw.append({"resi": resi, "resn": res_name, "ss": ss_for(resi, "A"), "pos": [x, y, z]})
            if res_name == "CYS" and atom_name == "SG":
                sg_atoms[("A", resi)] = [x, y, z]
            if resi in KEY_RESIDUES:
                res_names[resi] = res_name
                residues_raw.setdefault(resi, []).append({"name": atom_name, "elem": elem, "pos": [x, y, z]})

    # Full-precision unshifted origin and E20 dict for exact geometric verification
    origin = centroid([a["pos"] for a in e20_raw])
    e20_full = {a["name"]: a for a in e20_raw}
    chirality_ok, signed_vol = verify_e20_r_chirality(e20_full)
    if not chirality_ok:
        raise RuntimeError(f"4EY7 E20.C8 chirality check failed! Expected (R) vol > 0, got {signed_vol}")

    def shift_raw(p: list[float]) -> list[float]:
        return [p[0] - origin[0], p[1] - origin[1], p[2] - origin[2]]

    def shift(p: list[float]) -> list[float]:
        return [round3(p[0] - origin[0]), round3(p[1] - origin[1]), round3(p[2] - origin[2])]

    backbone = [{**b, "pos": shift(b["pos"])} for b in backbone_a_raw]
    dimer_backbone = [{**b, "pos": shift(b["pos"])} for b in backbone_b_raw]

    disulfides: list[dict[str, Any]] = []
    for ch, r1, r2, pdb_d in ssbonds_raw:
        if (ch, r1) in sg_atoms and (ch, r2) in sg_atoms:
            disulfides.append({
                "id": f"ss_{ch}_{r1}_{r2}",
                "parentChain": ch,
                "resA": f"Cys{r1}",
                "resB": f"Cys{r2}",
                "p1": shift(sg_atoms[(ch, r1)]),
                "p2": shift(sg_atoms[(ch, r2)]),
                "distance": round(pdb_d, 2),
            })

    glycans: list[dict[str, Any]] = []
    glycan_atom_lookup: dict[tuple[str, int, str, str], dict[str, Any]] = {}
    glycan_parent_by_key: dict[tuple[str, int], str] = {}
    for (ch, resi, rname), raw_atoms in sorted(glycan_clusters_raw.items()):
        parent_info = glycan_links.get((ch, resi))
        if parent_info:
            parent_ch, parent_resi, parent_resn = parent_info
            attached = f"{parent_resn.title()}{parent_resi} (Chain {parent_ch})"
        else:
            parent_ch = "A" if ch == "C" else "B"
            attached = f"Chain {parent_ch}"
        atoms = [{**a, "pos": shift(a["pos"])} for a in raw_atoms]
        glycan_id = f"{rname}{resi}_{ch}"
        glycans.append({
            "id": glycan_id,
            "name": f"{rname} {resi}",
            "chain": ch,
            "parentChain": parent_ch,
            "attachedResidue": attached,
            "pos": shift(centroid([a["pos"] for a in raw_atoms])),
            "atomCount": len(atoms),
            "atoms": atoms,
            "bonds": infer_bonds_typed(atoms, resn=rname),
        })
        glycan_parent_by_key[(ch, resi)] = parent_ch
        for atom in atoms:
            glycan_atom_lookup[(ch, resi, rname, atom["name"])] = atom

    glycan_links_out: list[dict[str, Any]] = []
    for link in glycan_link_records_raw:
        endpoints: list[list[float]] = []
        labels: list[str] = []
        for suffix in ("1", "2"):
            chain = link[f"chain{suffix}"]
            resi = link[f"resi{suffix}"]
            resn = link[f"resn{suffix}"]
            atom_name = link[f"atom{suffix}"]
            atom = glycan_atom_lookup.get((chain, resi, resn, atom_name))
            if atom:
                endpoints.append(atom["pos"])
            elif resn == "ASN" and atom_name == "ND2" and (chain, resi) in asn_nd2:
                endpoints.append(shift(asn_nd2[(chain, resi)]))
            else:
                break
            label_resn = resn.title() if resn == "ASN" else resn
            labels.append(f"{label_resn}{resi}.{atom_name} (Chain {chain})")
        if len(endpoints) != 2:
            continue
        if link["resn1"] == "ASN":
            parent_ch = link["chain1"]
        elif link["resn2"] == "ASN":
            parent_ch = link["chain2"]
        else:
            parent_ch = glycan_parent_by_key[(link["chain1"], link["resi1"])]
        glycan_links_out.append({
            "id": f"glycan_link_{len(glycan_links_out) + 1}",
            "parentChain": parent_ch,
            "kind": "asn" if "ASN" in (link["resn1"], link["resn2"]) else "glycosidic",
            "from": labels[0],
            "to": labels[1],
            "p1": endpoints[0],
            "p2": endpoints[1],
            "distance": round(dist3(endpoints[0], endpoints[1]), 2),
        })

    ligand_atoms = [{**a, "pos": shift(a["pos"])} for a in e20_raw]
    ligand_bonds = infer_bonds_typed(ligand_atoms, is_e20=True)
    lig_full_shifted = {a["name"]: {"name": a["name"], "pos": shift_raw(a["pos"])} for a in e20_raw}

    residues_out: list[dict[str, Any]] = []
    res_raw_map: dict[tuple[int, str], list[float]] = {}
    res_by_id: dict[int, dict[str, Any]] = {}
    for resi in sorted(KEY_RESIDUES):
        if resi not in residues_raw:
            continue
        raw_atoms = residues_raw[resi]
        atoms = [{**a, "pos": shift(a["pos"])} for a in raw_atoms]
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
        for a in raw_atoms:
            res_raw_map[(resi, a["name"])] = shift_raw(a["pos"])

    # Inter-residue covalent peptide bonds between contiguous key residues (e.g., Glu202–Ser203–Ala204, Gly121–Gly122)
    inter_residue_bonds: list[dict[str, Any]] = []
    sorted_resis = sorted(res_by_id.keys())
    for i in range(len(sorted_resis) - 1):
        r1, r2 = sorted_resis[i], sorted_resis[i + 1]
        if r2 == r1 + 1 and (r1, "C") in res_raw_map and (r2, "N") in res_raw_map:
            p1_r, p2_r = res_raw_map[(r1, "C")], res_raw_map[(r2, "N")]
            if dist3(p1_r, p2_r) <= 1.65:
                inter_residue_bonds.append({
                    "fromResi": r1,
                    "toResi": r2,
                    "fromAtom": "C",
                    "toAtom": "N",
                    "p1": [round3(v) for v in p1_r],
                    "p2": [round3(v) for v in p2_r],
                    "order": 1,
                })

    # Waters (full float positions for geometry calculations)
    selected_water_ids = [931, 953, 856, 793]
    water_raw_pos = {wid: shift_raw(waters_raw[wid]["pos"]) for wid in selected_water_ids if wid in waters_raw}

    # Exact distances for dynamic prose interpolation
    d_phe295_o24 = dist3(lig_full_shifted["O24"]["pos"], res_raw_map[(295, "N")])
    d_n14_931 = dist3(lig_full_shifted["N14"]["pos"], water_raw_pos[931])
    d_931_y337 = dist3(water_raw_pos[931], res_raw_map[(337, "OH")])
    d_931_y341 = dist3(water_raw_pos[931], res_raw_map[(341, "OH")])
    d_o25_953 = dist3(lig_full_shifted["O25"]["pos"], water_raw_pos[953])
    d_o27_953 = dist3(lig_full_shifted["O27"]["pos"], water_raw_pos[953])
    ang_o25_953_o27 = angle_deg(lig_full_shifted["O25"]["pos"], water_raw_pos[953], lig_full_shifted["O27"]["pos"])
    d_931_856 = dist3(water_raw_pos[931], water_raw_pos[856])
    d_asp74_856 = dist3(res_raw_map[(74, "OD2")], water_raw_pos[856])
    d_953_793 = dist3(water_raw_pos[953], water_raw_pos[793])

    water_notes = {
        931: (
            f"Conserved mid-gorge water (B = {waters_raw[931]['bFactor']:.1f} Å²) bridging N14+ ({d_n14_931:.2f} Å) "
            f"to Tyr337.OH ({d_931_y337:.2f} Å — short heavy-atom contact at 2.35 Å resolution) and Tyr341.OH ({d_931_y341:.2f} Å)."
        ),
        953: (
            f"Outer-rim water (B = {waters_raw[953]['bFactor']:.1f} Å², occ = {waters_raw[953]['occupancy']:.2f}) forming an acute bifurcated "
            f"polar contact ({ang_o25_953_o27:.1f}° O25–O–O27 angle) with methoxy oxygens O25 ({d_o25_953:.2f} Å) and O27 ({d_o27_953:.2f} Å)."
        ),
        856: (
            f"Ordered second-shell water (B = {waters_raw[856]['bFactor']:.1f} Å²) anchored directly by Asp74.OD2 ({d_asp74_856:.2f} Å) "
            f"and H-bonded to HOH931 ({d_931_856:.2f} Å)."
        ),
        793: (
            f"Second-shell water (B = {waters_raw[793]['bFactor']:.1f} Å², occ = {waters_raw[793]['occupancy']:.2f}) extending "
            f"the HOH953 hydrogen-bond relay ({d_953_793:.2f} Å) toward bulk solvent."
        ),
    }

    waters_out: list[dict[str, Any]] = []
    for wid in selected_water_ids:
        if wid in waters_raw:
            w = waters_raw[wid]
            waters_out.append({
                "id": f"HOH{wid}",
                "resi": wid,
                "chain": "A",
                "pos": shift(w["pos"]),
                "shell": 1 if wid in (931, 953) else 2,
                "occupancy": w["occupancy"],
                "bFactor": w["bFactor"],
                "note": water_notes[wid],
            })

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

    # 1. Direct H-bond
    add_interaction(
        "hb_phe295_o24", "hbond", "E20.O24", "Phe295.N",
        lig_full_shifted["O24"]["pos"], res_raw_map[(295, "N")],
        f"Direct backbone amide N–H···O=C hydrogen bond ({d_phe295_o24:.2f} Å heavy-atom distance) anchoring donepezil's indanone carbonyl inside the acyl pocket.",
    )

    # 2. Water bridges (including Asp74.OD2 <-> HOH856!)
    add_interaction(
        "wb_n14_hoh931", "water_bridge", "E20.N14+", "HOH931",
        lig_full_shifted["N14"]["pos"], water_raw_pos[931],
        f"Protonated piperidine NH+ engages conserved water HOH931 ({d_n14_931:.2f} Å) inside the mid-gorge.",
    )
    add_interaction(
        "wb_hoh931_tyr337", "water_bridge", "HOH931", "Tyr337.OH",
        water_raw_pos[931], res_raw_map[(337, "OH")],
        f"Short heavy-atom O···O contact ({d_931_y337:.2f} Å at 2.35 Å resolution; note coordinate uncertainty) linking HOH931 to Tyr337.OH.",
    )
    add_interaction(
        "wb_hoh931_tyr341", "water_bridge", "HOH931", "Tyr341.OH",
        water_raw_pos[931], res_raw_map[(341, "OH")],
        f"Completes the Tyr337–HOH931–Tyr341 solvent bridge ({d_931_y341:.2f} Å) stabilizing donepezil's piperidine core.",
    )
    add_interaction(
        "wb_o25_hoh953", "water_bridge", "E20.O25", "HOH953",
        lig_full_shifted["O25"]["pos"], water_raw_pos[953],
        f"Methoxy ether oxygen O25 forms a polar contact ({d_o25_953:.2f} Å) with outer-rim solvent HOH953 (B = {waters_raw[953]['bFactor']:.1f} Å²).",
    )
    add_interaction(
        "wb_o27_hoh953", "water_bridge", "E20.O27", "HOH953",
        lig_full_shifted["O27"]["pos"], water_raw_pos[953],
        f"Weak bifurcated contact to methoxy O27 ({d_o27_953:.2f} Å; acute O25–O–O27 angle {ang_o25_953_o27:.1f}°).",
    )
    add_interaction(
        "wb_asp74_hoh856", "water_bridge", "Asp74.OD2", "HOH856",
        res_raw_map[(74, "OD2")], water_raw_pos[856],
        f"Direct H-bond ({d_asp74_856:.2f} Å) anchoring the mid-gorge solvent network to PAS gatekeeper Asp74.",
    )
    add_interaction(
        "wb_hoh931_hoh856", "water_bridge", "HOH931", "HOH856",
        water_raw_pos[931], water_raw_pos[856],
        f"Second-shell solvent relay ({d_931_856:.2f} Å) connecting HOH931 to Asp74-anchored HOH856.",
    )
    add_interaction(
        "wb_hoh953_hoh793", "water_bridge", "HOH953", "HOH793",
        water_raw_pos[953], water_raw_pos[793],
        f"Second-shell solvent contact ({d_953_793:.2f} Å) linking the dimethoxy edge to bulk water.",
    )

    # 3. π–π stacking via TRUE 3x3 covariance PCA plane normal (6-membered benzene sub-ring of Trp for CSD/PLIP fidelity!)
    def ring_pts_raw(resi: int, names: list[str]) -> list[list[float]]:
        return [res_raw_map[(resi, n)] for n in names if (resi, n) in res_raw_map]

    indanone_ring = [lig_full_shifted[n]["pos"] for n in ["C1", "C2", "C3", "C4", "C5", "C6"]]
    trp286_bz = ring_pts_raw(286, ["CD2", "CE2", "CE3", "CZ2", "CZ3", "CH2"])
    c_ind, c_t286 = centroid(indanone_ring), centroid(trp286_bz)
    n_ind, n_t286 = normal_of_points_pca(indanone_ring), normal_of_points_pca(trp286_bz)
    d_plane_pas, tilt_pas, lat_pas = plane_metrics(c_ind, n_ind, c_t286, n_t286)
    d_cent_pas = dist3(c_ind, c_t286)
    add_interaction(
        "pi_indanone_trp286", "pi_stack", "Indanone", "Trp286",
        c_ind, c_t286,
        f"Parallel π–π stacking against Trp286's 6-membered benzene sub-ring (PCA plane dist {d_plane_pas:.2f} Å, tilt {tilt_pas:.1f}°, lateral slip {lat_pas:.2f} Å; centroid {d_cent_pas:.2f} Å).",
        {
            "n1": [round3(v) for v in n_ind],
            "n2": [round3(v) for v in n_t286],
            "planeDistance": round(d_plane_pas, 2),
            "tiltDeg": round(tilt_pas, 1),
            "lateralOffset": round(lat_pas, 2),
        },
    )

    benzyl_ring = [lig_full_shifted[n]["pos"] for n in ["C18", "C19", "C20", "C21", "C22", "C23"]]
    trp86_bz = ring_pts_raw(86, ["CD2", "CE2", "CE3", "CZ2", "CZ3", "CH2"])
    c_bnz, c_t86 = centroid(benzyl_ring), centroid(trp86_bz)
    n_bnz, n_t86 = normal_of_points_pca(benzyl_ring), normal_of_points_pca(trp86_bz)
    d_plane_cas, tilt_cas, lat_cas = plane_metrics(c_bnz, n_bnz, c_t86, n_t86)
    d_cent_cas = dist3(c_bnz, c_t86)
    add_interaction(
        "pi_benzyl_trp86", "pi_stack", "Benzyl", "Trp86",
        c_bnz, c_t86,
        f"Slightly tilted π–π stacking against Trp86's 6-membered benzene sub-ring (PCA plane dist {d_plane_cas:.2f} Å, tilt {tilt_cas:.1f}°, lateral slip {lat_cas:.2f} Å; centroid {d_cent_cas:.2f} Å).",
        {
            "n1": [round3(v) for v in n_bnz],
            "n2": [round3(v) for v in n_t86],
            "planeDistance": round(d_plane_cas, 2),
            "tiltDeg": round(tilt_cas, 1),
            "lateralOffset": round(lat_cas, 2),
        },
    )

    # 4. Cation–π (Tyr337) with perpendicular height, lateral offset, and normal angle vs steric wall (Phe338)
    tyr337_ring = ring_pts_raw(337, ["CG", "CD1", "CD2", "CE1", "CE2", "CZ"])
    c_y337 = centroid(tyr337_ring)
    n_y337 = normal_of_points_pca(tyr337_ring)
    h_cat, lat_cat, ang_cat = point_to_plane_metrics(lig_full_shifted["N14"]["pos"], c_y337, n_y337)
    d_cat = dist3(lig_full_shifted["N14"]["pos"], c_y337)
    add_interaction(
        "catpi_n14_tyr337", "cation_pi", "E20.N14+", "Tyr337",
        lig_full_shifted["N14"]["pos"], c_y337,
        f"Face-on cation–π geometry for predominantly protonated piperidine N14 (charge inferred from an assumed pKa; centroid {d_cat:.2f} Å; height {h_cat:.2f} Å, lateral offset {lat_cat:.2f} Å, {ang_cat:.1f}° from normal).",
        {
            "n2": [round3(v) for v in n_y337],
            "planeDistance": round(h_cat, 2),
            "lateralOffset": round(lat_cat, 2),
            "angleDeg": round(ang_cat, 1),
        },
    )

    phe338_ring = ring_pts_raw(338, ["CG", "CD1", "CD2", "CE1", "CE2", "CZ"])
    c_f338 = centroid(phe338_ring)
    n_f338 = normal_of_points_pca(phe338_ring)
    d_f338 = dist3(lig_full_shifted["N14"]["pos"], c_f338)
    add_interaction(
        "wall_n14_phe338", "steric_wall", "E20.N14+", "Phe338",
        lig_full_shifted["N14"]["pos"], c_f338,
        f"Aromatic hydrophobic/steric wall across the mid-gorge bottleneck ({d_f338:.2f} Å — beyond direct cation–π range).",
        {"n2": [round3(v) for v in n_f338]},
    )

    # 5. Catalytic triad contacts (reproduced in Chain B!)
    d_s203_h447 = dist3(res_raw_map[(203, "OG")], res_raw_map[(447, "NE2")])
    d_s203_a204 = dist3(res_raw_map[(203, "OG")], res_raw_map[(204, "N")])
    d_s203_e202 = dist3(res_raw_map[(203, "OG")], res_raw_map[(202, "OE1")])
    cb_og_n_ang = angle_deg(res_raw_map[(203, "CB")], res_raw_map[(203, "OG")], res_raw_map[(204, "N")])

    glu_oxy_name = min(
        ["OE1", "OE2"],
        key=lambda oname: dist3(res_raw_map[(334, oname)], res_raw_map[(447, "ND1")]),
    )
    d_h447_e334 = dist3(res_raw_map[(447, "ND1")], res_raw_map[(334, glu_oxy_name)])
    b_s203_h447 = dist3(chain_b_check_atoms[("SER", 203, "OG")], chain_b_check_atoms[("HIS", 447, "NE2")])

    add_interaction(
        "tr_ser203_his447", "triad_perturbed", "Ser203.OG", "His447.NE2",
        res_raw_map[(203, "OG")], res_raw_map[(447, "NE2")],
        f"Non-productive flipped rotamer in the donepezil-inhibited 4EY7 crystal (2.35 Å): Chain A {d_s203_h447:.2f} Å and Chain B {b_s203_h447:.2f} Å from His447.NE2. This is longer than the ~2.6–2.8 Å H-bond typical of a productive Michaelis complex, not a catalytic H-bond in this inhibited state.",
    )
    add_interaction(
        "tr_ser203_ala204", "hbond", "Ser203.OG", "Ala204.N",
        res_raw_map[(203, "OG")], res_raw_map[(204, "N")],
        f"Strained intramolecular (i, i+1) contact ({d_s203_a204:.2f} Å; CB–OG···N angle {cb_og_n_ang:.1f}°): amide NH can only donate N–H···OG, not accept.",
    )
    add_interaction(
        "tr_ser203_glu202", "hbond", "Ser203.OG", "Glu202.OE1",
        res_raw_map[(203, "OG")], res_raw_map[(202, "OE1")],
        f"Polar contact ({d_s203_e202:.2f} Å) stabilizing flipped Ser203.OG next to Glu202 (protonation-sensitive electrostatic partner).",
    )
    add_interaction(
        "tr_his447_glu334", "triad_relay", "His447.ND1", f"Glu334.{glu_oxy_name}",
        res_raw_map[(447, "ND1")], res_raw_map[(334, glu_oxy_name)],
        f"Charge-relay anchor ({d_h447_e334:.2f} Å) polarizing His447 to stabilize the imidazolium state during catalysis.",
    )

    # Chain A vs Chain B NCS cross-check
    b_e20_o24 = next((v for k, v in chain_b_check_atoms.items() if k[0] == "E20" and k[2] == "O24"), None)
    b_phe295_o24 = dist3(chain_b_check_atoms[("PHE", 295, "N")], b_e20_o24) if b_e20_o24 is not None else 0.0

    gorge_axis = [
        [round3(v) for v in centroid([res_by_id[286]["center"], res_by_id[72]["center"]])],
        [round3(v) for v in centroid([res_by_id[286]["center"], lig_full_shifted["C2"]["pos"]])],
        [round3(v) for v in centroid([lig_full_shifted["C7"]["pos"], res_by_id[341]["center"]])],
        [round3(v) for v in lig_full_shifted["C11"]["pos"]],
        [round3(v) for v in centroid([lig_full_shifted["N14"]["pos"], res_by_id[337]["center"], res_by_id[124]["center"]])],
        [round3(v) for v in centroid([lig_full_shifted[n]["pos"] for n in ["C18", "C21", "C23"]])],
        [round3(v) for v in centroid([res_by_id[86]["center"], res_by_id[203]["center"], res_by_id[447]["center"]])],
    ]

    def cam_for(pts: list[list[float]], offset: list[float]) -> tuple[list[float], list[float]]:
        t = centroid(pts)
        c = [round3(t[i] + offset[i]) for i in range(3)]
        return c, [round3(v) for v in t]

    all_e20 = [a["pos"] for a in ligand_atoms]
    ov_cam, ov_tgt = cam_for(all_e20 + [res_by_id[203]["center"], res_by_id[286]["center"]], [-9.0, -14.0, 15.0])
    pas_cam, pas_tgt = cam_for([res_by_id[286]["center"], res_by_id[72]["center"], lig_full_shifted["C2"]["pos"]], [-8.5, -5.5, 11.0])
    gorge_cam, gorge_tgt = cam_for([res_by_id[124]["center"], res_by_id[337]["center"], res_by_id[338]["center"], res_by_id[341]["center"]], [-12.0, -9.0, 9.0])
    wb_cam, wb_tgt = cam_for([water_raw_pos[931], lig_full_shifted["N14"]["pos"], res_by_id[337]["center"], res_by_id[341]["center"]], [-9.5, -6.0, 8.0])
    acyl_cam, acyl_tgt = cam_for([res_by_id[295]["center"], res_by_id[297]["center"], lig_full_shifted["O24"]["pos"]], [8.0, 5.5, -10.5])
    cas_cam, cas_tgt = cam_for([res_by_id[86]["center"], res_by_id[202]["center"], lig_full_shifted["C20"]["pos"]], [7.0, -10.5, 8.5])
    triad_cam, triad_tgt = cam_for([res_by_id[203]["center"], res_by_id[447]["center"], res_by_id[334]["center"], res_by_id[121]["center"]], [10.0, -6.5, -6.0])
    back_cam, back_tgt = cam_for([res_by_id[86]["center"], res_by_id[133]["center"], res_by_id[449]["center"]], [11.0, -12.0, 9.5])

    pka = 8.9
    prot_pct = henderson_hasselbalch_protonated_pct(pka, 7.4)

    regions = [
        {
            "id": "overview",
            "title": "Full 20 Å Gorge",
            "depthAngstrom": "0–20 Å",
            "subtitle": "Dual-Site (R)-Donepezil Span",
            "summary": "(R)-donepezil spans nearly the entire 20 Å aromatic gorge of human AChE (PDB 4EY7 truncated catalytic domain), bridging Trp286 (PAS) down to Trp86 (CAS). Clinical Aricept is racemic.",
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
            "summary": f"At the mouth of the gorge, Trp286's benzene sub-ring stacks face-to-face with donepezil's dimethoxyindanone (PCA plane dist {d_plane_pas:.2f} Å, tilt {tilt_pas:.1f}°). In vitro PAS–Aβ nucleation (Inestrosa 1996) has not yielded clinical disease modification.",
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
            "summary": f"Using an assumed pKa ≈ {pka} (primary source not bundled), piperidine N14 is estimated ~{prot_pct:.1f}% protonated at pH 7.4 (25 °C). This inferred cationic state forms a face-on cation–π contact with Tyr337 ({d_cat:.2f} Å, {ang_cat:.1f}° from normal) while Phe338 ({d_f338:.2f} Å) forms the hydrophobic wall.",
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
            "subtitle": "HOH931, HOH953 & Asp74–HOH856",
            "summary": f"Conserved HOH931 bridges N14+ ({d_n14_931:.2f} Å) to Tyr337.OH ({d_931_y337:.2f} Å) and Tyr341.OH ({d_931_y341:.2f} Å). Asp74.OD2 anchors HOH856 ({d_asp74_856:.2f} Å), while HOH953 forms a bifurcated contact with O25 ({d_o25_953:.2f} Å) and O27 ({d_o27_953:.2f} Å).",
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
            "subtitle": "Direct H-Bond & Acyl Gate",
            "summary": f"Phe295.N donates donepezil's sole direct protein H-bond ({d_phe295_o24:.2f} Å to C7=O24). Phe295/Phe297 also restrict the acyl pocket relative to BChE (Leu286/Val288), governing substrate specificity for acetylcholine vs. butyrylcholine.",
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
            "summary": f"At the deep choline pocket, the benzyl ring packs against Trp86's benzene sub-ring (PCA plane dist {d_plane_cas:.2f} Å, tilt {tilt_cas:.1f}°), blocking incoming acetylcholine so signaling lasts longer.",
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
            "summary": f"Ser203–His447–Glu334 (P22303: Ser234–His478–Glu365). In the donepezil-inhibited 4EY7 crystal (2.35 Å), Ser203.OG is flipped {d_s203_h447:.2f} Å from His447 in Chain A ({b_s203_h447:.2f} Å in Chain B), toward Ala204.N ({d_s203_a204:.2f} Å, strained i,i+1) and Glu202.OE1 ({d_s203_e202:.2f} Å); this is not the productive-complex catalytic H-bond. His447–Glu334 holds {d_h447_e334:.2f} Å.",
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
            "subtitle": "Debated Side-Exit Hypothesis",
            "summary": "Torpedo MD (Gilson et al., Science 1994) proposed a transient back door near Trp84 (= human Trp86) electrostatically oriented to repel acetate; later mutagenesis questioned its necessity for fast turnover, though snake-venom AChE crystals captured open/closed states (Silman & Sussman, 2017).",
            "cameraPos": back_cam,
            "target": back_tgt,
            "highlightResidues": ["TRP86", "TYR133", "TYR449", "GLU202"],
            "highlightMoieties": ["benzyl"],
            "interactionTypes": ["pi_stack"],
        },
    ]

    modeled_resi = [b["resi"] for b in backbone_a_raw + backbone_b_raw]
    modeled_range = f"{min(modeled_resi)}–{max(modeled_resi)}" if modeled_resi else "not available"

    return {
        "metadata": {
            "pdbId": "4EY7",
            "title": " ".join(title_parts).title(),
            "method": method,
            "resolutionAngstrom": resolution,
            "chain": "A",
            "constructNote": f"Engineered C-terminally truncated recombinant catalytic domain (DBREF mature residues 2–543; modeled residues {modeled_range}; UniProt P22303 33–574), lacking the native 40-aa T-peptide/WAT domain needed for physiological PRiMA/ColQ tetramerization.",
            "watersNote": "Water records are Chain A only; Chain B waters are not included in this static bundle.",
            "dimerInterfaceNote": "Chain A + Chain B form the canonical four-helix-bundle AChE homodimer interface (PISA buried surface area ~6,810 Å²).",
            "meanProteinBFactor": round(statistics.mean(prot_a_bfactors), 2) if prot_a_bfactors else 0.0,
            "altLocSelectedCountChainA": alt_chosen_count,
            "ligandId": "E20",
            "ligandName": "(R)-Donepezil",
            "enantiomer": "(R)-enantiomer at C8 (clinical Aricept is racemic)",
            "chiralityVerified": chirality_ok,
            "backboneCount": len(backbone),
            "dimerBackboneCount": len(dimer_backbone),
            "originOffset": [round3(v) for v in origin],
            "numberingOffset": UNIPROT_OFFSET,
            "numberingNote": "PDB 4EY7 uses mature numbering shifted −31 aa vs. UniProt P22303 (DBREF: 4EY7 A 2–543 = P22303 33–574; e.g., Ser203 = P22303 Ser234; Torpedo Ser200).",
            "missingLoops": missing_loops,
            "ncsCheck": {
                "chainA_ser203_his447": round(d_s203_h447, 2),
                "chainB_ser203_his447": round(b_s203_h447, 2),
                "chainA_phe295_o24": round(d_phe295_o24, 2),
                "chainB_phe295_o24": round(b_phe295_o24, 2),
            },
            "rcsbUrl": "https://www.rcsb.org/structure/4EY7",
        },
        "backbone": backbone,
        "dimerBackbone": dimer_backbone,
        "disulfides": disulfides,
        "glycans": glycans,
        "glycanLinks": glycan_links_out,
        "residues": residues_out,
        "interResidueBonds": inter_residue_bonds,
        "ligand": {
            "id": "E20",
            "name": "(R)-Donepezil",
            "enantiomer": "(R)-enantiomer at C8",
            "protonationNote": f"Piperidine N14 is estimated ~{prot_pct:.1f}% protonated at pH 7.4 using an assumed pKa ≈ {pka} at 25 °C (primary source not bundled; Henderson–Hasselbalch estimate, ~93–94% at 37 °C).",
            "atoms": ligand_atoms,
            "bonds": ligand_bonds,
            "moieties": [
                {
                    "id": "indanone",
                    "name": "5,6-Dimethoxyindanone",
                    "targetSite": "PAS Entrance & Acyl Pocket",
                    "description": f"Stacks with Trp286's benzene sub-ring (PCA plane dist {d_plane_pas:.2f} Å), H-bonds via C7=O24 to Phe295.N ({d_phe295_o24:.2f} Å), and makes bifurcated contacts with HOH953.",
                },
                {
                    "id": "piperidine",
                    "name": "Piperidine (N14; protonation inferred)",
                    "targetSite": "Mid-Gorge Bottleneck",
                    "description": f"Estimated ~{prot_pct:.1f}% protonated at pH 7.4 using an assumed pKa; this inferred cationic state forms a face-on cation–π contact with Tyr337 ({d_cat:.2f} Å, {ang_cat:.1f}° from normal) and bridges HOH931 ({d_n14_931:.2f} Å).",
                },
                {
                    "id": "benzyl",
                    "name": "N-Benzyl Ring",
                    "targetSite": "CAS Floor",
                    "description": f"Packs against Trp86's benzene sub-ring (PCA plane dist {d_plane_cas:.2f} Å, tilt {tilt_cas:.1f}°), blocking incoming acetylcholine.",
                },
            ],
        },
        "waters": waters_out,
        "interactions": interactions,
        "gorgeAxis": gorge_axis,
        "regions": regions,
    }


def iqr(vals: list[float]) -> list[float] | None:
    if len(vals) < 2:
        return None
    s = sorted(vals)
    qs = statistics.quantiles(s, n=4)
    return [round(qs[0], 2), round(qs[2], 2)]


def extract_human_activities_dedup(path: Path, target_chembl_id: str) -> dict[str, Any]:
    """
    Strictly filter full paginated ChEMBL records by exact target_chembl_id AND Homo sapiens,
    collapsing identical (type, value) entries that recur across documents (re-quoted reference values).
    """
    acts = json.loads(path.read_text(encoding="utf-8")).get("activities", [])
    seen: set[tuple[Any, Any, str, float]] = set()
    raw_ic50 = 0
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
        # Quality filters: drop ChEMBL-flagged invalid values, ADME-type assays, and assays
        # misassigned to CHEMBL220 whose description is really BChE or amyloid aggregation.
        if a.get("data_validity_comment"):
            continue
        if a.get("assay_type") == "A":
            continue
        desc_l = (a.get("assay_description") or "").lower()
        if target_chembl_id == "CHEMBL220" and any(k in desc_l for k in ("butyrylcholinesterase", "bche", "amyloid", "aggregation")):
            continue
        try:
            val = float(val_str)
        except ValueError:
            continue
        if val <= 0:
            continue

        if typ == "IC50":
            raw_ic50 += 1

        # Re-quoted reference values recur across documents; collapse identical (type, value) pairs
        # to one representative so literature pseudoreplication does not bias medians.
        dedup_key = (typ, round(val, 4))
        if dedup_key in seen:
            continue
        seen.add(dedup_key)

        if typ == "IC50":
            ic50s.append(val)
        else:
            kis.append(val)

        if len(samples) < 5:
            samples.append({
                "type": typ,
                "valueNm": round(val, 2),
                "pchembl": a.get("pchembl_value"),
                "description": (a.get("assay_description") or "").strip(),
            })

    return {
        "ic50s": ic50s,
        "kis": kis,
        "rawIc50Count": raw_ic50,
        "samples": samples,
    }


def compile_telemetry(manifest: dict[str, Any]) -> dict[str, Any]:
    pub_props = json.loads((RAW / "pubchem_donepezil_props.json").read_text(encoding="utf-8"))
    pub_r = json.loads((RAW / "pubchem_donepezil_r.json").read_text(encoding="utf-8"))
    gal_resolve = json.loads((RAW / "pubchem_galantamine.json").read_text(encoding="utf-8"))
    riv_resolve = json.loads((RAW / "pubchem_rivastigmine.json").read_text(encoding="utf-8"))

    prop_row = pub_props["PropertyTable"]["Properties"][0]
    r_row = pub_r["PropertyTable"]["Properties"][0]
    gal_cid = gal_resolve["PropertyTable"]["Properties"][0]["CID"]
    riv_cid = riv_resolve["PropertyTable"]["Properties"][0]["CID"]

    # Verified (R)-donepezil SMILES & InChIKey directly from PubChem CID 1150567!
    isomeric_smiles_r = r_row.get("SMILES") or r_row.get("IsomericSMILES")
    inchikey_r = r_row.get("InChIKey")
    if inchikey_r != "ADEBPBSSDYVVLD-HXUWFJFHSA-N":
        raise RuntimeError(f"Unexpected CID 1150567 InChIKey: {inchikey_r}")

    chembl_version = manifest.get("versions", {}).get("chembl") or "ChEMBL"
    d_ache = extract_human_activities_dedup(RAW / "chembl_donepezil_ache_full.json", "CHEMBL220")
    d_bche = extract_human_activities_dedup(RAW / "chembl_donepezil_bche_full.json", "CHEMBL1914")
    g_ache = extract_human_activities_dedup(RAW / "chembl_galantamine_ache_full.json", "CHEMBL220")
    g_bche = extract_human_activities_dedup(RAW / "chembl_galantamine_bche_full.json", "CHEMBL1914")
    r_ache = extract_human_activities_dedup(RAW / "chembl_rivastigmine_ache_full.json", "CHEMBL220")
    r_bche = extract_human_activities_dedup(RAW / "chembl_rivastigmine_bche_full.json", "CHEMBL1914")

    def med_opt(vals: list[float]) -> float | None:
        return round(statistics.median(vals), 2) if vals else None

    def ratio_exact(bche: list[float], ache: list[float]) -> float | None:
        if bche and ache and statistics.median(ache) > 0:
            return round(statistics.median(bche) / statistics.median(ache), 6)
        return None

    median_ic50 = med_opt(d_ache["ic50s"])
    median_bche = med_opt(d_bche["ic50s"])
    selectivity = ratio_exact(d_bche["ic50s"], d_ache["ic50s"])

    ens_gene = json.loads((RAW / "ensembl_ache_gene_expanded.json").read_text(encoding="utf-8"))
    ens_uni = json.loads((RAW / "ensembl_ache_uniprot.json").read_text(encoding="utf-8"))
    gtex_id = json.loads((RAW / "gtex_ache_id.json").read_text(encoding="utf-8"))
    gtex_tissues = json.loads((RAW / "gtex_ache_tissues.json").read_text(encoding="utf-8"))

    # Find the Ensembl canonical transcript inside the expanded gene record
    canonical_id_base = str(ens_gene.get("canonical_transcript", "")).split(".")[0]
    transcripts = ens_gene.get("Transcript") or []
    mane_tx = next((t for t in transcripts if t.get("id") == canonical_id_base), transcripts[0] if transcripts else {})
    translation = mane_tx.get("Translation") or {}
    uniprot_id = ens_uni[0]["primary_id"] if ens_uni else "P22303"
    ensembl_ver = manifest.get("versions", {}).get("ensembl") or "GRCh38"

    # Annotate replicate cerebellum tissues cleanly
    tissues_clean: list[dict[str, Any]] = []
    for t in gtex_tissues[:6]:
        tid = t["tissueSiteDetailId"]
        note = None
        if tid == "Brain_Cerebellum":
            note = "PAXgene-preserved replicate of UBERON:0002037"
        elif tid == "Brain_Cerebellar_Hemisphere":
            note = "Fresh-frozen replicate of UBERON:0002037"
        entry: dict[str, Any] = {
            "id": tid,
            "name": tid.replace("_", " "),
            "medianTpm": round(float(t["median"]), 2),
            "uberon": t["ontologyId"],
        }
        if note:
            entry["note"] = note
        tissues_clean.append(entry)

    mw = float(prop_row["MolecularWeight"])
    xlogp = float(prop_row["XLogP"])
    tpsa = float(prop_row["TPSA"])
    hbd = int(prop_row["HBondDonorCount"])
    hba = int(prop_row["HBondAcceptorCount"])
    pka = 8.9
    prot_pct = round(henderson_hasselbalch_protonated_pct(pka, 7.4), 1)
    return {
        "drug": {
            "name": "Donepezil",
            "enantiomer": "(R)-donepezil in PDB 4EY7",
            "clinicalForm": "Racemic (±) hydrochloride (Aricept); ~70 h half-life allows once-daily dosing (FDA label)",
            "chemblId": "CHEMBL502",
            "pubchemCid": int(prop_row["CID"]),
            "pubchemCidR": int(r_row["CID"]),
            "maxPhase": 4,
            "formula": prop_row["MolecularFormula"],
            "molecularWeight": mw,
            "exactMass": float(prop_row["ExactMass"]),
            "xLogP": xlogp,
            "tpsa": tpsa,
            "hbd": hbd,
            "hba": hba,
            "rotatableBonds": int(prop_row["RotatableBondCount"]),
            "pKa": pka,
            "pKaSourceNote": "Assumed for this educational model: pKa ≈ 8.9 at 25 °C. A primary experimental source is not included in the local bundle; protonation percentages are Henderson–Hasselbalch estimates, not measurements.",
            "logD74Approx": "2.5–2.8",
            "hbdPh74": 1,
            "protonationAtPh74": f"Estimated ~{prot_pct:.1f}% protonated (piperidine NH+, HBD=1) at pH 7.4 using the assumed pKa (25 °C; Henderson–Hasselbalch; ~93–94% at 37 °C)",
            "protonationPercentPh7425C": prot_pct,
            "lipinskiRo5Pass": (mw <= 500 and xlogp <= 5 and hbd <= 5 and hba <= 10),
            "bbbNote": "PubChem descriptors are calculated where available. LogD₇.₄ (~2.5–2.8) and BBB/P-gp statements are unvalidated estimates in this educational bundle, not clinical predictions.",
            "cnsMpoNote": "Lipinski Ro5 predicts oral absorption, not CNS penetration. CNS MPO was not independently calculated or sourced for this bundle; the earlier ~4.4/6 estimate should not be treated as a measured value.",
            "pkNote": "Clinical PK note (FDA label): t½ ≈ 70 h, ~96% plasma protein bound, metabolized by CYP2D6/3A4 including active metabolite 6-O-desmethyl donepezil. The label was not independently re-fetched for this bundle; verify the current label before clinical use.",
            "peripheralSideEffects": "Central (CTZ nausea, insomnia, vivid dreams) and peripheral (GI, bradycardia, muscle cramps) cholinergic effects.",
            "halfLifeHours": 70,
            "symptomaticDisclaimer": "Donepezil provides modest symptomatic cognitive support in mild–severe Alzheimer's disease; it does not halt underlying amyloid/tau neurodegeneration or reliably treat agitation/aggression (CALM-AD, PMID:17914039).",
            "smiles": prop_row.get("ConnectivitySMILES") or prop_row.get("SMILES"),
            "isomericSmilesR": isomeric_smiles_r,
            "inChiKey": prop_row["InChIKey"],
            "inChiKeyR": inchikey_r,
            "mechanism": "Reversible mixed-type dual-site inhibitor of acetylcholinesterase (spanning PAS & CAS), modestly stabilizing cognition and global function in Alzheimer's disease without halting neurodegeneration or outperforming placebo for clinically significant agitation/aggression (CALM-AD, Howard et al., NEJM 2007).",
            "comparators": [
                {
                    "name": "Galantamine",
                    "chemblId": "CHEMBL659",
                    "pubchemCid": gal_cid,
                    "humanAcheMedianIc50Nm": med_opt(g_ache["ic50s"]),
                    "humanAcheIqrNm": iqr(g_ache["ic50s"]),
                    "humanAcheSampleCount": len(g_ache["ic50s"]),
                    "humanBcheMedianIc50Nm": med_opt(g_bche["ic50s"]),
                    "humanBcheIqrNm": iqr(g_bche["ic50s"]),
                    "humanBcheSampleCount": len(g_bche["ic50s"]),
                    "selectivityFoldOverBche": ratio_exact(g_bche["ic50s"], g_ache["ic50s"]),
                    "mechanismClass": "Reversible competitive inhibitor (debated nAChR PAM)",
                    "note": "Moderate AChE inhibition; proposed positive allosteric modulation of human α4β2/α7 nAChRs was not reproduced in Kowal et al. (2018, PMID:29669164).",
                },
                {
                    "name": "Rivastigmine",
                    "chemblId": "CHEMBL636",
                    "pubchemCid": riv_cid,
                    "humanAcheMedianIc50Nm": med_opt(r_ache["ic50s"]),
                    "humanAcheIqrNm": iqr(r_ache["ic50s"]),
                    "humanAcheSampleCount": len(r_ache["ic50s"]),
                    "humanBcheMedianIc50Nm": med_opt(r_bche["ic50s"]),
                    "humanBcheIqrNm": iqr(r_bche["ic50s"]),
                    "humanBcheSampleCount": len(r_bche["ic50s"]),
                    "selectivityFoldOverBche": ratio_exact(r_bche["ic50s"], r_ache["ic50s"]),
                    "isCovalentTimeDependent": True,
                    "covalentKineticsNote": "Apparent IC50 is pre-incubation-time dependent! Better compared via bimolecular carbamoylation constant ki = kinact/Ki (~3.3×10³ M⁻¹min⁻¹ hAChE; ~9×10⁴ M⁻¹min⁻¹ hBChE, Bar-On et al. 2002, PMID:11888271; clinical human decarbamoylation t½ ~8–10 h per Exelon label).",
                    "mechanismClass": "Pseudo-irreversible carbamate (time-dependent)",
                    "note": "Carbamoylates Ser203; dual BChE inhibition has not shown consistent clinical superiority over donepezil in head-to-head RCTs.",
                },
            ],
            "inhibitorClasses": [
                {"name": "Reversible dual-site", "example": "Donepezil", "mechanism": "Non-covalently spans PAS & CAS; dissociates reversibly."},
                {"name": "Carbamate (pseudo-irreversible)", "example": "Rivastigmine", "mechanism": "Transiently carbamoylates Ser203.OG (hours to decarbamoylate); IC50 depends on pre-incubation time."},
                {"name": "Organophosphates (nerve agents & cyanobacterial toxins)", "example": "Sarin, guanitoxin [anatoxin-a(s)]", "mechanism": "Irreversibly phosphylate Ser203.OG: sarin phosphonylates and can 'age' (dealkylate); guanitoxin forms an oxime-refractory cyclic phosphate adduct."},
            ],
        },
        "bioactivity": {
            "chemblVersion": chembl_version,
            "targetChemblId": "CHEMBL220",
            "targetOrganism": "Homo sapiens",
            "targetName": "Human Acetylcholinesterase",
            "bcheTargetChemblId": "CHEMBL1914",
            "humanAcheMedianIc50Nm": median_ic50,
            "humanAcheIqrNm": iqr(d_ache["ic50s"]),
            "humanAcheIc50RangeNm": [round(min(d_ache["ic50s"]), 2), round(max(d_ache["ic50s"]), 2)] if d_ache["ic50s"] else None,
            "humanAcheKiNm": med_opt(d_ache["kis"]),
            "humanAcheKiCount": len(d_ache["kis"]),
            "humanBcheMedianIc50Nm": median_bche,
            "humanBcheIqrNm": iqr(d_bche["ic50s"]),
            "humanBcheIc50RangeNm": [round(min(d_bche["ic50s"]), 2), round(max(d_bche["ic50s"]), 2)] if d_bche["ic50s"] else None,
            "selectivityFoldOverBche": selectivity,
            "sampleCountAche": len(d_ache["ic50s"]),
            "rawCountAche": d_ache["rawIc50Count"],
            "sampleCountBche": len(d_bche["ic50s"]),
            "rawCountBche": d_bche["rawIc50Count"],
            "dedupNote": f"Full paginated {chembl_version} query (exact target_chembl_id + Homo sapiens + '=' nM), deduplicated by identical (type, value) to avoid cross-document pseudoreplication. This can also collapse independent studies reporting the same value, under-weighting repeated values (biasing medians away from frequently reported values); these are not meta-analytic estimates. Pooled assays mix recombinant AChE-T, RBC AChE-H, and differing [S]/Km conditions, and racemic CHEMBL502 values differ from pure (R)-donepezil.",
            "bcheSelectivityBasis": "Donepezil's high AChE selectivity over BChE is primarily associated with loss of aromatic PAS & mid-gorge anchors in BChE: Trp286→Ala277 (eliminates indanone π–π stack), Tyr337→Ala328 (eliminates N14+ cation–π & HOH931 bridge), Tyr124→Gln119, and Tyr72→Asn68. BChE residue numbers use mature numbering (UniProt P06276 − 28). Acyl-pocket substitutions (Phe295/297→Leu286/Val288) primarily enlarge BChE's pocket for butyrylcholine rather than sterically rejecting donepezil.",
            "covalentCaveat": "Rivastigmine is a time-dependent covalent carbamate; apparent IC50 values vary dramatically with pre-incubation time and cannot be directly equated to reversible equilibrium binding constants (use kinact/Ki).",
            "assays": d_ache["samples"],
        },
        "genomics": {
            "symbol": ens_gene["display_name"],
            "ensemblGeneId": ens_gene["id"],
            "ensemblVersion": ensembl_ver,
            "description": ens_gene["description"],
            "assembly": ens_gene["assembly_name"],
            "locus": f"chr{ens_gene['seq_region_name']}:{ens_gene['start']}-{ens_gene['end']}",
            "strand": ens_gene["strand"],
            "canonicalTranscript": ens_gene["canonical_transcript"],
            "transcriptNote": "Ensembl canonical transcript; MANE Select status was not independently verified from the local record.",
            "proteinId": translation.get("id", "ENSP00000241069"),
            "proteinLengthAa": translation.get("length", 614),
            "exonCount": len(mane_tx.get("Exon", [])) or 5,
            "exonCountNote": "5 exons belongs specifically to Ensembl canonical transcript ENST00000241069.11 (614-aa AChE-T); the full ACHE gene spans 6 classical exons (including alternative exon 5 for 617-aa AChE-H).",
            "uniprotId": uniprot_id,
            "numberingNote": "UniProt P22303 counts the 31-aa signal peptide: PDB 4EY7 Ser203 = P22303 Ser234 (Torpedo Ser200).",
            "isoforms": [
                {"name": "AChE-T (tailed)", "location": "Brain synapses & skeletal muscle NMJ", "role": "Forms tetramers (G4) anchored by PRiMA in CNS, or asymmetric A4/A8/A12 complexes anchored by ColQ triple helices at muscle NMJs."},
                {"name": "AChE-H (hydrophobic)", "location": "Red blood cell membranes", "role": "GPI-anchored dimer carrying the Yt (Cartwright) blood group antigen (617 aa via alternative exon 5)."},
                {"name": "AChE-R (readthrough)", "location": "Minor soluble variant (rodent stress models)", "role": "Low-abundance intron-4 readthrough transcript; human canonical protein-coding status is unconfirmed (functional biology derives largely from rodent stress models)."},
            ],
            "gtexDataset": gtex_id["dataset_id"],
            "gtexGencodeId": gtex_id["gencode_id"],
            "gtexCaveat": "Bulk RNA caveat: GTEx does NOT sample basal forebrain cholinergic nuclei (e.g., nucleus basalis of Meynert lost in AD) or bone marrow erythroid precursors (explaining absent Whole Blood RBC AChE-H). Cerebellum TPM values are bulk-tissue measurements and should not be interpreted as cell-type-specific expression. Brain_Cerebellum and Brain_Cerebellar_Hemisphere share UBERON:0002037. GTEx aggregates all isoforms and misses PRiMA/ColQ synaptic protein anchoring. Note GENCODE release coordinates may differ slightly between GTEx v10 (v39) and current Ensembl.",
            "topTissues": tissues_clean,
        },
        "attributions": [
            {"name": "RCSB PDB (4EY7)", "license": "CC0 1.0 Public Domain Dedication", "url": "https://www.rcsb.org/pages/usage-policy"},
            {"name": "PubChem (CID 3152 / 1150567)", "license": "Public Domain / NCBI Guidelines", "url": "https://pubchem.ncbi.nlm.nih.gov/docs/citation-guidelines"},
            {"name": f"ChEMBL ({chembl_version})", "license": "CC BY-SA 3.0 ShareAlike", "url": "https://chembl.gitbook.io/chembl-interface-documentation/about"},
            {"name": "UniProt (P22303)", "license": "CC BY 4.0", "url": "https://www.uniprot.org/help/license"},
            {"name": f"Ensembl ({ensembl_ver})", "license": "Open Access / Legal Notice", "url": "https://www.ensembl.org/info/about/legal/index.html"},
            {"name": "GTEx Portal (v10)", "license": "GTEx Open Access License", "url": "https://gtexportal.org/home/license"},
            {"name": "PubMed / NCBI E-utilities", "license": "Metadata Only (No Copyrighted Abstracts)", "url": "https://pubmed.ncbi.nlm.nih.gov/disclaimer/"},
        ],
    }


def compile_literature() -> list[dict[str, Any]]:
    raw_meta = json.loads((RAW / "pubmed_metadata.json").read_text(encoding="utf-8"))
    by_pmid = {str(p["pmid"]): p for p in raw_meta}

    # Strictly verified against each paper's actual species, experimental method, and conclusions.
    # Summaries are original concise text (zero verbatim redistribution of copyrighted publisher abstracts).
    curated: list[dict[str, Any]] = [
        {
            "pmid": "23035744",
            "species": "Homo sapiens",
            "studyType": "X-ray Crystallography",
            "regions": ["overview", "pas_entrance", "water_bridges", "acyl_pocket", "cas_choline_site", "catalytic_triad"],
            "residues": ["TRP286", "PHE295", "TYR337", "TYR341", "TRP86", "SER203", "HIS447", "GLU334"],
            "takeaway": "Primary crystal structure report for PDB 4EY7 (human AChE–(R)-donepezil, 2.35 Å), documenting the dual-site binding span, and the HOH931 water network.",
            "summary": "Cheung et al. solved high-resolution crystal structures of recombinant human AChE (UniProt P22303 residues 33–574) in apo and inhibitor-bound states, including PDB 4EY7 with (R)-donepezil at 2.35 Å. Donepezil spans the entire 20 Å aromatic gorge via stacking at Trp286 and Trp86, a direct Phe295.N H-bond, and conserved water bridges centered on HOH931.",
            "keywords": ["4EY7", "donepezil", "crystal structure", "human AChE", "PAS", "CAS", "water bridge", "HOH931", "rotamer", "Ser203"],
        },
        {
            "pmid": "31176713",
            "species": "Homo sapiens",
            "studyType": "Room-Temp X-ray Crystallography",
            "regions": ["overview"],
            "residues": [],
            "takeaway": "New P31 crystal form of human AChE enabling room-temperature X-ray work; donepezil and 9-aminoacridine were co-crystallized at low temperature, and the room-temperature structure solved (3.2 Å) was with BW284c51.",
            "summary": "Gerlits et al. describe a new P31 crystal form of human AChE suited to room-temperature diffraction. Low-temperature P31 structures with 9-aminoacridine, donepezil and BW284c51 resemble earlier P3121 structures; the first room-temperature structure (3.2 Å) was the BW284c51 complex.",
            "keywords": ["room-temperature", "crystallography", "human AChE", "P31 crystal form", "donepezil", "BW284c51", "9-aminoacridine"],
        },
        {
            "pmid": "1678899",
            "species": "Torpedo californica",
            "studyType": "X-ray Crystallography",
            "regions": ["overview", "aromatic_gorge", "catalytic_triad"],
            "residues": ["SER203", "HIS447", "GLU334", "TRP86"],
            "takeaway": "Landmark first atomic structure of AChE (Torpedo californica; triad Ser200/His440/Glu327 = human Ser203/His447/Glu334), revealing the 20 Å aromatic gorge.",
            "summary": "Sussman et al. determined the first three-dimensional structure of acetylcholinesterase from the electric ray Torpedo californica, locating the catalytic triad (Ser200–His440–Glu327, equivalent to human Ser203–His447–Glu334) at the base of a deep, narrow gorge lined by 14 conserved aromatic residues.",
            "keywords": ["Torpedo", "first structure", "aromatic gorge", "catalytic triad", "Ser200", "Ser203", "His440", "Glu327"],
        },
        {
            "pmid": "8506359",
            "species": "Torpedo californica",
            "studyType": "Electrostatic Simulation",
            "regions": ["aromatic_gorge", "pas_entrance"],
            "residues": [],
            "takeaway": "Computational electrostatics on Torpedo AChE proposing how the gorge's dipole guides cationic acetylcholine toward the active site (later mutagenesis showed modest ionic-strength effects).",
            "summary": "Ripoll et al. analyzed the electrostatic potential of the 1991 Torpedo californica AChE structure and proposed an electrostatic 'aromatic guidance' dipole directing positively charged acetylcholine down the gorge. Subsequent mutagenesis studies noted that neutralizing rim acidic residues had smaller-than-expected effects on turnover at physiological ionic strength.",
            "keywords": ["electrostatic", "dipole", "Torpedo", "gorge", "guidance", "acetylcholine"],
        },
        {
            "pmid": "32096991",
            "species": "Homo sapiens",
            "studyType": "MD & Docking (Computational)",
            "regions": ["overview", "pas_entrance", "cas_choline_site", "water_bridges"],
            "residues": [],
            "takeaway": "Purely computational MD, docking, and free-energy study (no crystallography) modeling room-temperature gorge dynamics and mixed binding modes of donepezil.",
            "summary": "Silva, Kiametis & Treptow used room-temperature molecular dynamics simulations, molecular docking, and free-energy calculations—not X-ray crystallography—to explore conformational transitions between open and closed states of the human AChE gorge and multiple binding orientations underlying donepezil's mixed inhibition.",
            "keywords": ["molecular dynamics", "MD", "docking", "free energy", "donepezil", "mixed inhibition", "gorge dynamics"],
        },
        {
            "pmid": "28503857",
            "species": "Multi-species (Review)",
            "studyType": "Structural Review",
            "regions": ["overview", "pas_entrance", "back_door"],
            "residues": [],
            "takeaway": "Review highlighting PROSS prokaryotic expression design and snake-venom AChE crystal structures visualizing open and closed states of the 'back door'.",
            "summary": "Silman & Sussman review structural biology advances in AChE, including computational stabilization (PROSS) enabling bacterial expression of functional AChE and crystallographic structures of Bungarus fasciatus snake-venom AChE that captured open and closed conformations of the putative back-door exit channel.",
            "keywords": ["PROSS", "snake venom", "Bungarus", "back door", "open", "closed", "expression", "review"],
        },
        {
            "pmid": "12197759",
            "species": "Mus musculus",
            "studyType": "QM/MM Simulation",
            "regions": ["catalytic_triad"],
            "residues": ["SER203", "HIS447", "GLU334", "GLY121", "GLY122", "ALA204"],
            "takeaway": "Ab initio QM/MM study in mouse AChE dissecting how the Ser–His–Glu triad and three-point oxyanion hole (Gly121/Gly122/Ala204) lower the acylation barrier.",
            "summary": "Zhang, Kua & McCammon performed hybrid quantum-mechanical/molecular-mechanical (QM/MM) calculations on mouse AChE (not PDB 4EY7), detailing proton transfer along the catalytic triad and transition-state stabilization by the three-point oxyanion hole backbone amides.",
            "keywords": ["QM/MM", "mouse", "acylation", "catalytic triad", "oxyanion hole", "Gly121", "Gly122", "Ala204"],
        },
        {
            "pmid": "1517212",
            "species": "Homo sapiens",
            "studyType": "Site-Directed Mutagenesis",
            "regions": ["catalytic_triad", "pas_entrance"],
            "residues": ["ASP74", "SER203", "HIS447", "GLU334"],
            "takeaway": "Classic human AChE mutagenesis establishing essential triad residues and Asp74's role at the PAS rim (BChE D70G mimic), plus Asp175/Asp404 folding salt bridges.",
            "summary": "Shafferman et al. used site-directed mutagenesis of recombinant human AChE to confirm the catalytic roles of Ser203, His447, and Glu334, examine PAS residue Asp74 (corresponding to the atypical BChE D70G mutation), and identify structurally critical buried salt bridges.",
            "keywords": ["mutagenesis", "human AChE", "Asp74", "D70G", "Ser203", "His447", "Glu334", "salt bridge"],
        },
        {
            "pmid": "34546589",
            "species": "Homo sapiens",
            "studyType": "Computational / Electrostatics",
            "regions": ["catalytic_triad"],
            "residues": ["GLU202", "HIS447", "SER203"],
            "takeaway": "Molecular dynamics study of how Glu202 protonation state (the residue adjacent to catalytic His447) affects AChE active-site behavior.",
            "summary": "Wang et al. ran molecular dynamics simulations of AChE with Glu202 in different protonation states, motivated by evidence for a protonated Glu202 despite its solvent accessibility, to assess its role next to catalytic His447.",
            "keywords": ["Glu202", "protonation", "His447", "Ser203", "electrostatics", "pKa"],
        },
        {
            "pmid": "8122110",
            "species": "Torpedo californica",
            "studyType": "Molecular Dynamics",
            "regions": ["back_door", "cas_choline_site"],
            "residues": ["TRP86", "TYR449"],
            "takeaway": "Torpedo AChE MD simulation spotting a transient 'back door' near Trp84 (= human Trp86) oriented to repel acetate; later mutagenesis questioned its necessity in mammalian AChE.",
            "summary": "Gilson et al. observed a transient side opening in Torpedo californica AChE MD simulations near Trp84 (human Trp86) and Tyr442 (human Tyr449) with an electrostatic field oriented to repel anionic acetate. Follow-up mutagenesis studies (e.g., Kronman 1994; Faerman 1996) challenged whether this back door is required for rapid turnover.",
            "keywords": ["back door", "Torpedo", "Trp84", "Trp86", "Tyr449", "acetate", "molecular dynamics", "exit channel"],
        },
        {
            "pmid": "8608006",
            "species": "In vitro (Purified AChE & Aβ)",
            "studyType": "Biochemical Assay",
            "regions": ["pas_entrance"],
            "residues": ["TRP286"],
            "takeaway": "Original in vitro report of non-enzymatic AChE PAS–Aβ fibril nucleation (not catalysis); subsequent clinical trials of AChEIs did not demonstrate disease modification.",
            "summary": "Inestrosa et al. reported in vitro that AChE accelerates assembly of amyloid-β peptides into neurotoxic fibrils via a non-enzymatic chaperone-like interaction involving the peripheral anionic site. Although this inspired dual-site inhibitor design, clinical trials have not confirmed disease-modifying effects in Alzheimer's patients.",
            "keywords": ["amyloid", "Aβ", "PAS", "nucleation", "aggregation", "chaperone", "Inestrosa"],
        },
        {
            "pmid": "17914039",
            "species": "Homo sapiens",
            "studyType": "Randomized Controlled Trial",
            "regions": ["overview"],
            "residues": [],
            "takeaway": "CALM-AD RCT: donepezil was no more effective than placebo for clinically significant agitation or aggression in Alzheimer's disease.",
            "summary": "Howard et al. (CALM-AD, New England Journal of Medicine 2007) conducted a randomized, double-blind, placebo-controlled trial in patients with Alzheimer's disease and clinically significant agitation, finding no meaningful benefit of donepezil over placebo for agitation or aggression.",
            "keywords": ["CALM-AD", "clinical trial", "RCT", "donepezil", "agitation", "aggression", "psychosis", "placebo", "Alzheimer"],
        },
        {
            "pmid": "29669164",
            "species": "Homo sapiens",
            "studyType": "Electrophysiology Assay",
            "regions": ["overview"],
            "residues": [],
            "takeaway": "Re-evaluation showing galantamine is not a positive allosteric modulator (PAM) of human α4β2 or α7 nicotinic acetylcholine receptors.",
            "summary": "Kowal et al. (British Journal of Pharmacology 2018) tested galantamine across human α4β2 and α7 nicotinic acetylcholine receptors using electrophysiology and found no evidence that it acts as a positive allosteric modulator at clinically relevant concentrations, challenging a widely repeated secondary mechanism.",
            "keywords": ["galantamine", "nAChR", "nicotinic", "PAM", "allosteric", "electrophysiology", "comparator"],
        },
        {
            "pmid": "11888271",
            "species": "Multi-species (hAChE / hBChE / Torpedo)",
            "studyType": "Enzyme Kinetics & Crystallography",
            "regions": ["catalytic_triad"],
            "residues": ["SER203", "HIS447"],
            "takeaway": "Kinetic and structural characterization of rivastigmine carbamoylation of cholinesterases (time-dependent pseudo-irreversible inhibition).",
            "summary": "Bar-On et al. (Biochemistry 2002) measured the kinetics and crystal structure of rivastigmine reacting with cholinesterases, demonstrating time-dependent covalent carbamoylation of the catalytic serine (making apparent IC50 strongly dependent on pre-incubation time) and slow regeneration of the enzyme.",
            "keywords": ["rivastigmine", "carbamate", "carbamoylation", "kinetics", "kinact", "covalent", "pseudo-irreversible", "comparator"],
        },
    ]

    papers: list[dict[str, Any]] = []
    for c in curated:
        pmid = c["pmid"]
        if pmid not in by_pmid:
            raise RuntimeError(f"PMID {pmid} missing from scripts/raw/pubmed_metadata.json — re-run fetch_raw_data.py")
        p = by_pmid[pmid]
        authors = p.get("authors") or []
        author_str = ", ".join(authors[:3]) + (" et al." if len(authors) > 3 else "") if isinstance(authors, list) else str(authors)
        combined_kw = list(dict.fromkeys([*c["keywords"], *(p.get("meshTerms") or [])[:10]]))
        papers.append({
            "id": f"pmid_{pmid}",
            "pmid": pmid,
            "doi": p.get("doi") or None,
            "title": (p.get("title") or "").strip().rstrip("."),
            "authors": author_str,
            "journal": (p.get("journal") or "").strip(),
            "year": str(p.get("year") or ""),
            "url": f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/",
            "species": c["species"],
            "studyType": c["studyType"],
            "summary": c["summary"],
            "keywords": combined_kw,
            "keyTakeaway": c["takeaway"],
            "linkedRegions": c["regions"],
            "linkedResidues": c["residues"],
        })
    return papers


def main() -> None:
    manifest_path = RAW / "fetch_manifest.json"
    if not manifest_path.exists():
        raise FileNotFoundError(
            "Missing scripts/raw/fetch_manifest.json. Run `python3 scripts/fetch_raw_data.py` first!"
        )
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    structure = parse_pdb_4ey7(RAW / "4EY7.pdb")
    telemetry = compile_telemetry(manifest)
    literature = compile_literature()

    provenance = {
        "builtUtc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "fetchedUtc": manifest.get("fetchedUtc"),
        "versions": manifest.get("versions"),
        "fallbacks": manifest.get("fallbacks", []),
        "rawArtifacts": manifest.get("files", []),
    }

    (OUT / "ache_4ey7.json").write_text(json.dumps(structure, separators=(",", ":")), encoding="utf-8")
    (OUT / "science_telemetry.json").write_text(json.dumps(telemetry, indent=2), encoding="utf-8")
    (OUT / "literature.json").write_text(json.dumps(literature, indent=2), encoding="utf-8")
    (OUT / "provenance.json").write_text(json.dumps(provenance, indent=2), encoding="utf-8")

    # Output verification summary
    print("Wrote ache_4ey7.json:", (OUT / "ache_4ey7.json").stat().st_size, "bytes")
    print("Wrote science_telemetry.json:", (OUT / "science_telemetry.json").stat().st_size, "bytes")
    print("Wrote literature.json:", (OUT / "literature.json").stat().st_size, "bytes")
    print("Wrote provenance.json:", (OUT / "provenance.json").stat().st_size, "bytes")
    m = structure["metadata"]
    print(f"  Chirality verified (R): {m['chiralityVerified']} | AltLocs chosen (max occ): {m['altLocSelectedCountChainA']} | Missing loops: {len(m['missingLoops'])}")
    print(f"  Chain A: {m['backboneCount']} Cα | Chain B: {m['dimerBackboneCount']} Cα | Disulfides: {len(structure['disulfides'])} (A+B) | Glycans: {len(structure['glycans'])} (LINK-mapped)")
    print(f"  Inter-residue peptide bonds: {len(structure['interResidueBonds'])} | Mean protein B-factor: {m['meanProteinBFactor']} Å²")
    print(f"  NCS check Ser203–His447: A={m['ncsCheck']['chainA_ser203_his447']} Å vs B={m['ncsCheck']['chainB_ser203_his447']} Å | Phe295–O24: A={m['ncsCheck']['chainA_phe295_o24']} Å vs B={m['ncsCheck']['chainB_phe295_o24']} Å")
    for ix in structure["interactions"]:
        extra = ""
        if "planeDistance" in ix:
            extra += f" (plane {ix['planeDistance']:.2f} Å"
            if "tiltDeg" in ix:
                extra += f", tilt {ix['tiltDeg']:.1f}°"
            if "lateralOffset" in ix:
                extra += f", slip {ix['lateralOffset']:.2f} Å"
            if "angleDeg" in ix:
                extra += f", norm-ang {ix['angleDeg']:.1f}°"
            extra += ")"
        print(f"    {ix['type']:16s} {ix['from']:12s} <-> {ix['to']:12s} = {ix['distance']:.2f} Å{extra}")
    b = telemetry["bioactivity"]
    print(f"Full paginated human {b['chemblVersion']}:")
    print(f"  Donepezil    AChE IC50={b['humanAcheMedianIc50Nm']} nM (n={b['sampleCountAche']}, IQR={b['humanAcheIqrNm']}) | BChE={b['humanBcheMedianIc50Nm']} nM (n={b['sampleCountBche']}, IQR={b['humanBcheIqrNm']}) | Ratio={b['selectivityFoldOverBche']}x")
    for c in telemetry["drug"]["comparators"]:
        print(f"  {c['name']:12s} AChE IC50={c['humanAcheMedianIc50Nm']} nM (n={c['humanAcheSampleCount']}, IQR={c['humanAcheIqrNm']}) | BChE={c['humanBcheMedianIc50Nm']} nM (n={c['humanBcheSampleCount']}, IQR={c['humanBcheIqrNm']}) | Ratio={c['selectivityFoldOverBche']}x")


if __name__ == "__main__":
    main()
