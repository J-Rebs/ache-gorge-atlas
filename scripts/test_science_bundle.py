#!/usr/bin/env python3
"""Unit and data-integrity tests for build_science_bundle.py and public/data/*.json."""
from __future__ import annotations

import json
import math
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import build_science_bundle as bsb  # noqa: E402

DATA = ROOT / "public" / "data"


class GeometryAndChemistryTests(unittest.TestCase):
    def test_pca_plane_normal_unit_and_exact_tilted(self) -> None:
        # Synthetic plane with normal (0, 0, 1)
        pts_xy = [[0.0, 0.0, 2.0], [1.0, 0.0, 2.0], [1.0, 1.0, 2.0], [0.0, 1.0, 2.0], [0.5, 0.5, 2.0]]
        n = bsb.normal_of_points_pca(pts_xy)
        self.assertAlmostEqual(math.sqrt(bsb.dot3(n, n)), 1.0, places=9)
        self.assertAlmostEqual(abs(n[2]), 1.0, places=9)

        # Synthetic 45-degree tilted plane: x = z -> normal (1, 0, -1)/sqrt(2)
        pts_tilt = [[0.0, 0.0, 0.0], [1.0, 0.0, 1.0], [0.0, 2.0, 0.0], [1.0, 2.0, 1.0]]
        nt = bsb.normal_of_points_pca(pts_tilt)
        self.assertAlmostEqual(math.sqrt(bsb.dot3(nt, nt)), 1.0, places=9)
        expected = [1.0 / math.sqrt(2.0), 0.0, -1.0 / math.sqrt(2.0)]
        self.assertAlmostEqual(abs(bsb.dot3(nt, expected)), 1.0, places=9)

    def test_henderson_hasselbalch(self) -> None:
        pct = bsb.henderson_hasselbalch_protonated_pct(8.9, 7.4)
        self.assertAlmostEqual(pct, 96.93, places=1)
        self.assertLess(pct, 97.0)

    def test_chirality_mirror_fails(self) -> None:
        # Ideal (R)-configuration (C7=1, C9=2, C10=3 clockwise looking down C->H)
        atoms_r = {
            "C8": {"pos": [0.0, 0.0, 0.0]},
            "C7": {"pos": [1.0, 0.0, 0.0]},
            "C9": {"pos": [0.0, 0.0, 1.0]},
            "C10": {"pos": [0.0, 1.0, 0.0]},
        }
        ok_r, vol_r = bsb.verify_e20_r_chirality(atoms_r)
        self.assertTrue(ok_r)
        self.assertGreater(vol_r, 0.0)

        # Mirror C9 <-> C10 -> (S) must fail
        atoms_s = {
            "C8": {"pos": [0.0, 0.0, 0.0]},
            "C7": {"pos": [1.0, 0.0, 0.0]},
            "C9": {"pos": [0.0, 1.0, 0.0]},
            "C10": {"pos": [0.0, 0.0, 1.0]},
        }
        ok_s, vol_s = bsb.verify_e20_r_chirality(atoms_s)
        self.assertFalse(ok_s)
        self.assertLess(vol_s, 0.0)


class OutputBundleIntegrityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.structure = json.loads((DATA / "ache_4ey7.json").read_text(encoding="utf-8"))
        cls.telemetry = json.loads((DATA / "science_telemetry.json").read_text(encoding="utf-8"))
        cls.literature = json.loads((DATA / "literature.json").read_text(encoding="utf-8"))
        cls.provenance = json.loads((DATA / "provenance.json").read_text(encoding="utf-8"))

    def test_chirality_and_pubchem_r_smiles(self) -> None:
        self.assertTrue(self.structure["metadata"]["chiralityVerified"])
        d = self.telemetry["drug"]
        self.assertEqual(d["inChiKeyR"], "ADEBPBSSDYVVLD-HXUWFJFHSA-N")
        self.assertIn("[C@H]", d["isomericSmilesR"])
        self.assertIsInstance(d["exactMass"], (int, float))

    def test_interactions_match_euclidean_distance(self) -> None:
        for ix in self.structure["interactions"]:
            calc = bsb.dist3(ix["p1"], ix["p2"])
            self.assertAlmostEqual(calc, ix["distance"], delta=0.02, msg=f"Mismatch on {ix['id']}")
        ids = {ix["id"] for ix in self.structure["interactions"]}
        self.assertIn("wb_asp74_hoh856", ids)

    def test_glycan_parent_chains_and_missing_loops(self) -> None:
        glycans = self.structure["glycans"]
        self.assertEqual(len(glycans), 7)
        for g in glycans:
            if g["chain"] == "C":
                self.assertEqual(g["parentChain"], "A")
            elif g["chain"] in ("B", "D"):
                self.assertEqual(g["parentChain"], "B")
        self.assertGreaterEqual(len(self.structure["metadata"]["missingLoops"]), 4)
        self.assertEqual(len(self.structure["disulfides"]), 6)

    def test_metadata_scope_and_caveats(self) -> None:
        metadata = self.structure["metadata"]
        self.assertIn("modeled residues 4–542", metadata["constructNote"])
        self.assertEqual(metadata["altLocSelectedCountChainA"], 4)
        self.assertNotIn("altLocSelectedCount", metadata)
        loops = {(loop["chain"], loop["startResi"], loop["endResi"]) for loop in metadata["missingLoops"]}
        for chain in ("A", "B"):
            self.assertIn((chain, 2, 3), loops)
            self.assertIn((chain, 543, 543), loops)
        self.assertTrue(all(water["chain"] == "A" for water in self.structure["waters"]))
        self.assertIn("Chain A only", metadata["watersNote"])

        genomics = self.telemetry["genomics"]
        self.assertEqual(genomics["canonicalTranscript"], "ENST00000241069.11")
        self.assertIn("MANE Select status was not independently verified", genomics["transcriptNote"])
        self.assertIn("Assumed", self.telemetry["drug"]["pKaSourceNote"])
        self.assertNotIn("~200", self.telemetry["bioactivity"]["bcheSelectivityBasis"])
        self.assertIn("independent studies", self.telemetry["bioactivity"]["dedupNote"])
        self.assertNotIn("granule-neuron", genomics["gtexCaveat"])

    def test_glycan_atoms_and_pdb_links(self) -> None:
        glycans = self.structure["glycans"]
        self.assertEqual(len(glycans), 7)
        for glycan in glycans:
            self.assertEqual(glycan["atomCount"], len(glycan["atoms"]))
            self.assertTrue(glycan["bonds"])
            for i, j, order in glycan["bonds"]:
                self.assertIn(order, (1, 2))
                self.assertLess(i, len(glycan["atoms"]))
                self.assertLess(j, len(glycan["atoms"]))
            if glycan["name"].startswith("NAG"):
                carbonyl = next(
                    (i, j, order)
                    for i, j, order in glycan["bonds"]
                    if {glycan["atoms"][i]["name"], glycan["atoms"][j]["name"]} == {"C7", "O7"}
                )
                self.assertEqual(carbonyl[2], 2)

        links = self.structure["glycanLinks"]
        self.assertEqual(len(links), 7)
        asn_links = [link for link in links if link["kind"] == "asn"]
        self.assertEqual(len(asn_links), 3)
        for link in links:
            self.assertAlmostEqual(bsb.dist3(link["p1"], link["p2"]), link["distance"], delta=0.02)
            self.assertGreaterEqual(link["distance"], 1.4)
            self.assertLessEqual(link["distance"], 1.5)
        for link in asn_links:
            self.assertIn(".ND2", link["from"])
            self.assertIn(".C1", link["to"])
        self.assertEqual(len([link for link in links if link["kind"] == "glycosidic"]), 4)

    def test_chembl_full_paginated_counts(self) -> None:
        b = self.telemetry["bioactivity"]
        self.assertGreater(b["sampleCountAche"], 30)
        self.assertGreater(b["sampleCountBche"], 20)
        for c in self.telemetry["drug"]["comparators"]:
            self.assertGreater(c["humanAcheSampleCount"], 15, f"Low AChE n for {c['name']}")
            self.assertGreater(c["humanBcheSampleCount"], 15, f"Low BChE n for {c['name']}")
        riv = next(c for c in self.telemetry["drug"]["comparators"] if c["name"] == "Rivastigmine")
        self.assertTrue(riv["isCovalentTimeDependent"])

    def test_literature_metadata_and_no_stale_pmids(self) -> None:
        res_ids = {r["id"] for r in self.structure["residues"]}
        pmids = {p["pmid"] for p in self.literature}
        cited_pmids = set(re.findall(r"PMID:(\d{6,9})", json.dumps(self.telemetry)))
        self.assertTrue(cited_pmids <= pmids, f"Unresolved telemetry PMIDs: {sorted(cited_pmids - pmids)}")
        self.assertEqual(len(self.literature), 14)
        self.assertNotIn("31882733", pmids)
        self.assertNotIn("17914038", pmids)
        self.assertNotIn("31110042", pmids)
        self.assertIn("31176713", pmids)
        self.assertIn("17914039", pmids)
        self.assertIn("8608006", pmids)
        self.assertIn("29669164", pmids)
        self.assertIn("11888271", pmids)
        for p in self.literature:
            self.assertTrue(p.get("species"))
            self.assertTrue(p.get("studyType"))
            self.assertTrue(p.get("summary"))
            self.assertNotIn("abstract", p)
            for rid in p["linkedResidues"]:
                self.assertIn(rid, res_ids, f"Invalid residue {rid} in PMID:{p['pmid']}")

    def test_provenance_manifest_present(self) -> None:
        self.assertTrue(self.provenance.get("builtUtc"))
        self.assertTrue(self.provenance.get("versions", {}).get("chembl"))
        self.assertGreaterEqual(len(self.provenance.get("rawArtifacts", [])), 15)


if __name__ == "__main__":
    unittest.main()
