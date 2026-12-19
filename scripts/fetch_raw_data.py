#!/usr/bin/env python3
"""
Standalone reproducible raw-data fetcher for AChE Gorge Atlas.

Downloads primary records directly from public, zero-API-key REST APIs into
scripts/raw/ and writes scripts/raw/fetch_manifest.json with UTC timestamps,
exact URLs, database release versions, and SHA-256 checksums.

Usage:
    python3 scripts/fetch_raw_data.py
"""
from __future__ import annotations

import hashlib
import json
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "scripts" / "raw"
RAW.mkdir(parents=True, exist_ok=True)

USER_AGENT = "ache-gorge-atlas/1.0 (https://github.com/J-Rebs/ache-gorge-atlas)"

CURATED_PMIDS = [
    "23035744",  # Cheung et al., J Med Chem 2012 (PDB 4EY7)
    "31176713",  # Gerlits et al., Chem Biol Interact 2019 (room-temp X-ray PDB 6O4W)
    "1678899",   # Sussman et al., Science 1991 (Torpedo californica 1st structure)
    "8506359",   # Ripoll et al., PNAS 1993 (Torpedo electrostatics)
    "32096991",  # Silva, Kiametis & Treptow, JCIM 2020 (MD/docking)
    "28503857",  # Silman & Sussman, J Neurochem 2017 (PROSS & back-door snake AChE)
    "12197759",  # Zhang, Kua & McCammon, JACS 2002 (mouse AChE QM/MM)
    "1517212",   # Shafferman et al., JBC 1992 (human AChE mutagenesis)
    "34546589",  # Wang et al., Proteins 2022 (Glu202 protonation)
    "8122110",   # Gilson et al., Science 1994 (Torpedo MD back door)
    "8608006",   # Inestrosa et al., Neuron 1996 (original PAS-Aβ nucleation hypothesis)
    "17914039",  # Howard et al., NEJM 2007 (CALM-AD RCT)
    "29669164",  # Kowal et al., Br J Pharmacol 2018 (galantamine nAChR PAM re-evaluation)
    "11888271",  # Bar-On et al., Biochemistry 2002 (rivastigmine kinetics/structure)
]

CHEMBL_PAIRS = [
    ("CHEMBL502", "donepezil"),
    ("CHEMBL659", "galantamine"),
    ("CHEMBL636", "rivastigmine"),
]
CHEMBL_TARGETS = [
    ("CHEMBL220", "ache"),
    ("CHEMBL1914", "bche"),
]


def _make_ctx() -> ssl.SSLContext:
    return ssl.create_default_context()


def http_get_bytes(url: str, timeout: int = 30, retries: int = 3) -> bytes:
    last_err: Exception | None = None
    for attempt in range(retries):
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "*/*"})
        try:
            with urllib.request.urlopen(req, timeout=timeout, context=_make_ctx()) as resp:
                return resp.read()
        except (urllib.error.URLError, TimeoutError) as err:
            last_err = err
            if attempt + 1 < retries:
                time.sleep(1.5 * (attempt + 1))
    assert last_err is not None
    raise last_err


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def save_artifact(
    filename: str,
    data: bytes,
    url: str,
    manifest_files: list[dict[str, Any]],
    note: str | None = None,
) -> Path:
    out_path = RAW / filename
    out_path.write_bytes(data)
    entry: dict[str, Any] = {
        "file": filename,
        "url": url,
        "bytes": len(data),
        "sha256": sha256_bytes(data),
    }
    if note:
        entry["note"] = note
    manifest_files.append(entry)
    return out_path


def fetch_chembl_paginated(
    mol_id: str,
    mol_name: str,
    target_id: str,
    target_key: str,
    manifest_files: list[dict[str, Any]],
) -> dict[str, Any]:
    base_url = (
        f"https://www.ebi.ac.uk/chembl/api/data/activity.json"
        f"?molecule_chembl_id={mol_id}&target_chembl_id={target_id}"
        f"&standard_type__in=IC50,Ki&limit=1000"
    )
    next_url: str | None = base_url
    all_activities: list[dict[str, Any]] = []
    pages = 0
    total_reported = None

    while next_url:
        raw = http_get_bytes(next_url, timeout=45)
        payload = json.loads(raw.decode("utf-8"))
        acts = payload.get("activities") or []
        all_activities.extend(acts)
        meta = payload.get("page_meta") or {}
        if total_reported is None:
            total_reported = meta.get("total_count")
        nxt = meta.get("next")
        pages += 1
        if nxt:
            next_url = nxt if nxt.startswith("http") else f"https://www.ebi.ac.uk{nxt}"
        else:
            next_url = None

    out_obj = {
        "query_url": base_url,
        "molecule_chembl_id": mol_id,
        "target_chembl_id": target_id,
        "pages_fetched": pages,
        "total_reported": total_reported,
        "activities_fetched": len(all_activities),
        "activities": all_activities,
    }
    out_bytes = json.dumps(out_obj, indent=2).encode("utf-8")
    fname = f"chembl_{mol_name}_{target_key}_full.json"
    save_artifact(
        fname,
        out_bytes,
        base_url,
        manifest_files,
        note=f"{pages} page(s), {len(all_activities)}/{total_reported} activities",
    )
    print(f"  ChEMBL {mol_name} × {target_id}: {len(all_activities)}/{total_reported} rows ({pages} page(s))")
    return out_obj


def fetch_pubmed_xml(pmids: list[str], manifest_files: list[dict[str, Any]]) -> None:
    joined = ",".join(pmids)
    url = f"https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id={joined}&retmode=xml"
    raw = http_get_bytes(url, timeout=45)
    root = ET.fromstring(raw)

    records: list[dict[str, Any]] = []
    for art in root.findall(".//PubmedArticle"):
        pmid_el = art.find(".//MedlineCitation/PMID")
        if pmid_el is None or not pmid_el.text:
            continue
        pmid = pmid_el.text.strip()
        title_el = art.find(".//Article/ArticleTitle")
        title = "".join(title_el.itertext()).strip() if title_el is not None else ""
        journal_el = art.find(".//Article/Journal/ISOAbbreviation")
        if journal_el is None or not journal_el.text:
            journal_el = art.find(".//Article/Journal/Title")
        journal = journal_el.text.strip() if journal_el is not None and journal_el.text else ""

        year = ""
        for yp in (".//Article/Journal/JournalIssue/PubDate/Year", ".//Article/ArticleDate/Year"):
            el = art.find(yp)
            if el is not None and el.text:
                year = el.text.strip()
                break
        if not year:
            med_date = art.find(".//Article/Journal/JournalIssue/PubDate/MedlineDate")
            if med_date is not None and med_date.text:
                year = med_date.text.strip()[:4]

        authors: list[str] = []
        for au in art.findall(".//Article/AuthorList/Author"):
            last = au.findtext("LastName")
            init = au.findtext("Initials")
            if last:
                authors.append(f"{last} {init}".strip() if init else last)

        doi = None
        for aid in art.findall(".//PubmedData/ArticleIdList/ArticleId"):
            if aid.attrib.get("IdType") == "doi" and aid.text:
                doi = aid.text.strip()
                break

        mesh_terms: list[str] = []
        for mh in art.findall(".//MedlineCitation/MeshHeadingList/MeshHeading/DescriptorName"):
            if mh.text:
                mesh_terms.append(mh.text.strip())

        records.append({
            "pmid": pmid,
            "doi": doi,
            "title": title,
            "authors": authors,
            "journal": journal,
            "year": year,
            "meshTerms": mesh_terms[:24],
        })

    out_bytes = json.dumps(records, indent=2).encode("utf-8")
    save_artifact("pubmed_metadata.json", out_bytes, url, manifest_files, note=f"{len(records)} metadata records (no copyrighted full abstracts stored)")
    print(f"  PubMed metadata: {len(records)}/{len(pmids)} records")


def main() -> None:
    refresh_only: set[str] | None = None
    if "--refresh" in sys.argv:
        idx = sys.argv.index("--refresh")
        if idx + 1 < len(sys.argv):
            refresh_only = {s.strip().lower() for s in sys.argv[idx + 1].split(",") if s.strip()}

    prev_manifest_path = RAW / "fetch_manifest.json"
    prev_manifest = json.loads(prev_manifest_path.read_text(encoding="utf-8")) if (refresh_only and prev_manifest_path.exists()) else {}
    prev_files_by_name = {f["file"]: f for f in prev_manifest.get("files", [])}
    manifest_files: list[dict[str, Any]] = []
    versions: dict[str, Any] = dict(prev_manifest.get("versions", {}))
    fallbacks: list[str] = []
    fetched_utc = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    def should_fetch(step: str) -> bool:
        return refresh_only is None or step in refresh_only

    def keep_existing(names: list[str]) -> None:
        for fn in names:
            if fn in prev_files_by_name:
                manifest_files.append(prev_files_by_name[fn])

    if should_fetch("pdb"):
        print("1. Fetching RCSB PDB 4EY7...")
        pdb_url = "https://files.rcsb.org/download/4EY7.pdb"
        pdb_bytes = http_get_bytes(pdb_url, timeout=45)
        save_artifact("4EY7.pdb", pdb_bytes, pdb_url, manifest_files)
        print(f"  4EY7.pdb: {len(pdb_bytes):,} bytes")
    else:
        keep_existing(["4EY7.pdb"])

    if should_fetch("pubchem"):
        print("2. Fetching PubChem descriptors (CID 3152 racemic, CID 1150567 (R)-donepezil, CID 9651, CID 77991)...")
        pc_props_url = (
            "https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/3152/property/"
            "MolecularFormula,MolecularWeight,ExactMass,XLogP,TPSA,HBondDonorCount,HBondAcceptorCount,RotatableBondCount,SMILES,ConnectivitySMILES,InChIKey/JSON"
        )
        save_artifact("pubchem_donepezil_props.json", http_get_bytes(pc_props_url), pc_props_url, manifest_files)

        pc_r_url = (
            "https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/1150567/property/"
            "SMILES,IsomericSMILES,InChIKey,IUPACName/JSON"
        )
        r_bytes = http_get_bytes(pc_r_url)
        save_artifact("pubchem_donepezil_r.json", r_bytes, pc_r_url, manifest_files)
        r_props = json.loads(r_bytes)["PropertyTable"]["Properties"][0]
        print(f"  CID 1150567 (R)-donepezil InChIKey: {r_props.get('InChIKey')} | SMILES: {r_props.get('SMILES') or r_props.get('IsomericSMILES')}")

        for cid, fname in [(9651, "pubchem_galantamine.json"), (77991, "pubchem_rivastigmine.json")]:
            u = f"https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/{cid}/property/InChIKey,SMILES/JSON"
            save_artifact(fname, http_get_bytes(u), u, manifest_files)
    else:
        keep_existing(["pubchem_donepezil_props.json", "pubchem_donepezil_r.json", "pubchem_galantamine.json", "pubchem_rivastigmine.json"])

    if should_fetch("chembl"):
        print("3. Fetching ChEMBL status & FULL paginated target-filtered IC50/Ki datasets...")
        chembl_status_url = "https://www.ebi.ac.uk/chembl/api/data/status.json"
        st_bytes = http_get_bytes(chembl_status_url)
        st_obj = json.loads(st_bytes)
        versions["chembl"] = st_obj.get("chembl_db_version") or "unknown"
        save_artifact("chembl_status.json", st_bytes, chembl_status_url, manifest_files)
        print(f"  ChEMBL DB version: {versions['chembl']}")

        for mol_id, mol_name in CHEMBL_PAIRS:
            for tgt_id, tgt_key in CHEMBL_TARGETS:
                fetch_chembl_paginated(mol_id, mol_name, tgt_id, tgt_key, manifest_files)
    else:
        keep_existing(["chembl_status.json"] + [f"chembl_{mn}_{tk}_full.json" for _, mn in CHEMBL_PAIRS for _, tk in CHEMBL_TARGETS])

    if should_fetch("ensembl"):
        print("4. Fetching Ensembl GRCh38 metadata & ACHE gene/transcript/UniProt records...")
        ens_info_url = "https://rest.ensembl.org/info/data/?content-type=application/json"
        ens_info_bytes = http_get_bytes(ens_info_url)
        ens_info = json.loads(ens_info_bytes)
        versions["ensembl"] = f"release {ens_info.get('releases', ['unknown'])[0]}"
        save_artifact("ensembl_info.json", ens_info_bytes, ens_info_url, manifest_files)

        ens_gene_url = "https://rest.ensembl.org/lookup/id/ENSG00000087085?expand=1;content-type=application/json"
        ens_gene_bytes = http_get_bytes(ens_gene_url)
        save_artifact("ensembl_ache_gene_expanded.json", ens_gene_bytes, ens_gene_url, manifest_files)

        ens_uni_url = "https://rest.ensembl.org/xrefs/id/ENSG00000087085?external_db=UniProt%;content-type=application/json"
        save_artifact("ensembl_ache_uniprot.json", http_get_bytes(ens_uni_url), ens_uni_url, manifest_files)
        print(f"  Ensembl: {versions['ensembl']}")
    else:
        keep_existing(["ensembl_info.json", "ensembl_ache_gene_expanded.json", "ensembl_ache_uniprot.json"])

    if should_fetch("gtex"):
        print("5. Fetching GTEx v10 ACHE median tissue expression...")
        versions["gtex"] = "gtex_v10"
        try:
            gencode_id = "ENSG00000087085.16"
            gtex_ref_url = "https://gtexportal.org/api/v2/reference/gene?geneId=ACHE&gencodeVersion=v39&genomeBuild=GRCh38%2Fhg38"
            save_artifact(
                "gtex_ache_id.json",
                json.dumps({"dataset_id": "gtex_v10", "gencode_id": gencode_id}, indent=2).encode("utf-8"),
                gtex_ref_url,
                manifest_files,
            )
            gtex_expr_url = (
                f"https://gtexportal.org/api/v2/expression/medianGeneExpression"
                f"?gencodeId={urllib.parse.quote(gencode_id)}&datasetId=gtex_v10"
            )
            expr_bytes = http_get_bytes(gtex_expr_url, timeout=25)
            expr_data = json.loads(expr_bytes).get("data") or []
            top5 = sorted(expr_data, key=lambda x: float(x.get("median", 0)), reverse=True)[:10]
            save_artifact("gtex_ache_tissues.json", json.dumps(top5, indent=2).encode("utf-8"), gtex_expr_url, manifest_files)
            print(f"  GTEx v10: {gencode_id} ({len(expr_data)} tissues fetched; top {len(top5)} saved)")
        except Exception as err:
            msg = f"GTEx live API failed ({err}); retaining existing scripts/raw/gtex_ache_*.json if present."
            print(f"  WARNING: {msg}")
            fallbacks.append(msg)
            for fname in ("gtex_ache_id.json", "gtex_ache_tissues.json"):
                fp = RAW / fname
                if fp.exists():
                    b = fp.read_bytes()
                    manifest_files.append({"file": fname, "url": "cached-local-fallback", "bytes": len(b), "sha256": sha256_bytes(b)})
    else:
        keep_existing(["gtex_ache_id.json", "gtex_ache_tissues.json"])

    if should_fetch("pubmed"):
        print("6. Fetching PubMed XML bibliographic metadata (12 papers)...")
        fetch_pubmed_xml(CURATED_PMIDS, manifest_files)
    else:
        keep_existing(["pubmed_metadata.json"])

    manifest = {
        "fetchedUtc": fetched_utc,
        "versions": {
            "pdbId": "4EY7",
            "chembl": versions.get("chembl"),
            "ensembl": versions.get("ensembl"),
            "gtex": versions.get("gtex"),
            "uniprot": "P22303",
        },
        "fallbacks": fallbacks,
        "files": manifest_files,
    }
    (RAW / "fetch_manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Wrote scripts/raw/fetch_manifest.json ({len(manifest_files)} artifacts, {fetched_utc})")


if __name__ == "__main__":
    main()
