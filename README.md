# AChE Gorge Atlas

**Live Demo:** https://j-rebs.github.io/ache-gorge-atlas/
**Sources & Methods:** https://j-rebs.github.io/ache-gorge-atlas/sources.html

> **Experimental Prototype:** This repository is an **experimental testbed** exploring what you can build by combining:
> 1. **Google Antigravity's Science, Chemistry, Genomics, and Scientific Literature plugins** (curating real crystallographic, pharmacological, genomic, expression, and PubMed literature data at build time into compact static JSON bundles), and
> 2. **In-browser WebGPU & ONNX models running on a 100% static GitHub Page** — **Liquid AI `LFM3-1.7B-ONNX`** (`q4f16`, native tool-calling 3D docent) and **Supertone `Supertonic-TTS-2-ONNX`** (44.1 kHz neural voice on WebGPU/WASM) via `@huggingface/transformers@^4.3.2`.
>
> *For educational and experimental exploration only — not medical advice or a clinical tool. Small in-browser models can make mistakes, so factual claims are paired with retrieved source citations in the UI.*

## What It Does
- **Interactive 3D Gorge Scene (Three.js / WebGL2):** Explores human acetylcholinesterase (AChE) complexed with donepezil (`PDB 4EY7`, 2.35 Å) — 530-residue Chain A backbone ribbon, translucent 20 Å aromatic gorge tunnel, 21 key active-site/gorge residues (`Tyr72`, `Asp74`, `Trp86`, `Gly121`, `Gly122`, `Tyr124`, `Tyr133`, `Glu202`, `Ser203`, `Ala204`, `Trp236`, `Trp286`, `Phe295`, `Phe297`, `Glu334`, `Tyr337`, `Phe338`, `Tyr341`, `Trp439`, `His447`, and `Tyr449`), donepezil (`E20`) moiety highlighting (`indanone`, `piperidine`, `benzyl`), ordered water bridges (`HOH931`, `HOH953`, `HOH856`, `HOH793`), dashed H-bonds, and translucent π–π / cation–π stacking discs.
- **In-Browser Liquid AI `LFM3-1.7B` (WebGPU):** Runs inside a dedicated ES module Web Worker (`src/ai/lfmWorker.ts`) with native XML `<tool_call>` parsing wired to 5 live tools:
  - `focus_region(region_id)`
  - `highlight_residues(residues)`
  - `set_visual_layers(...)`
  - `search_literature(query, region_id?)`
  - `get_science_data(topic)`
  - Also includes an optional lighter fallback model: `onnx-community/LFM2.5-350M-ONNX` (`q4f16`).
  - Live WebGPU status card and per-message provenance badge (`LFM3-1.7B · WebGPU · tok/s` vs. `Instant Guide`).
- **Explore vs. Lab Controls Modes:**
  - **Explore** (default): approachable plain-English explanations and freeform Q&A for non-scientists, keeping inline `[PMID:...]` brackets out of the prose and tucked inside a collapsible **Sources & Citations** drawer under each reply.
  - **Lab Controls**: exact residue IDs, Ångström distances, inline clickable PMID badges, and targeted 3D layer/camera commands.
- **Local Neural Voice Mode (44.1 kHz) & Press-to-Talk:**
  - Streams replies sentence-by-sentence through **Supertone `Supertonic-TTS-2-ONNX`** (`src/voice/ttsWorker.ts`), **defaulting to WASM** (with opt-in WebGPU toggle) to avoid dual-WebGPU VRAM OOM when running alongside `LFM3-1.7B` — 6 warm female and bright non-deep male voice presets (~260 MB model cached locally after first load, 51 KB per voice style).
  - Improved natural `speechSynthesis` fallback (`pitch: 1.0`, prefers Enhanced/Natural OS voices) before the neural model is loaded.
  - Includes a **Mic (`Talk`)** button that interrupts playback so you can ask follow-up questions hands-free.
- **Desktop & Mobile Friendly Navigation:**
  - Collapsible bottom telemetry dock (`Interactions`, `Chemistry`, `Genomics`, `Sources`), floating **Story Stepper** with auto-narrated **`Play Story`**, zoom/auto-rotate/reset controls, and Click-to-Ask residue popovers.
  - Responsive mobile layout (`100dvh`, safe-area aware, `touch-action: none` pinch/orbit) with a 4-tab bottom sheet bar (`3D View`, `Docent`, `Stops`, `Data`).
- **Zero-Wait Exploration & Dual Themes:** Guided chapters, telemetry, verified PubMed citations, and starter prompts work immediately before downloading any model weights. Toggle live between **Verde Liquid Glass** and **Azulejo Ceramic** in Light or Dark mode (`Fraunces` + `Inter` + `IBM Plex Mono`).

## Browser Requirements
- **3D Explorer & Instant Guide:** Works in any modern desktop or mobile browser with WebGL2.
- **Local `LFM3-1.7B` & WebGPU Voice:** Chrome 113+ or Edge 113+ with WebGPU enabled (first load downloads and caches quantized weights locally in the browser; `Supertonic-TTS-2` defaults to single-threaded WASM on non-COOP/COEP static hosts like GitHub Pages, with an opt-in WebGPU toggle).
- **Zero Backend:** Everything runs client-side; no API keys or servers are used.

## Local Development

```bash
npm install
npm test        # unit tests for LFM3 XML tool-call parser, literature search, and speech formatter
npm run build   # strict TypeScript check + Vite static bundle in dist/
npm run dev     # dev server at http://localhost:5173
npm run preview # serve production dist/ at http://localhost:4173
```

## Regenerating the Static Science Bundle
Fetch primary public records directly (full paginated ChEMBL, PubChem racemic + `(R)`-eutomer, RCSB PDB `4EY7`, Ensembl GRCh38, GTEx v10, and PubMed XML metadata with SHA-256 manifest) and compile `public/data/{ache_4ey7,science_telemetry,literature,provenance}.json`:

```bash
python3 scripts/fetch_raw_data.py
python3 scripts/build_science_bundle.py
python3 -m unittest scripts/test_science_bundle.py
```

## License
Source code is licensed under the [MIT License](LICENSE). Scientific data and in-browser model weights remain subject to their respective licenses (see [Sources & Methods](https://j-rebs.github.io/ache-gorge-atlas/sources.html#reproduce)).

## GitHub Pages Deployment
Deployed automatically via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) on every push to `main` (`vite.config.ts` uses `base: './'` so subpath hosting works cleanly).

## Data Sources, Models & Attributions
- **RCSB PDB `4EY7` (CC0 1.0):** https://www.rcsb.org/structure/4EY7 (Cheung et al., *J. Med. Chem.* 2012, [PMID:23035744](https://pubmed.ncbi.nlm.nih.gov/23035744/))
- **PubChem (`CID 3152` / `CID 1150567`):** https://pubchem.ncbi.nlm.nih.gov/docs/citation-guidelines
- **ChEMBL (CC BY-SA 3.0):** https://chembl.gitbook.io/chembl-interface-documentation/about
- **UniProt (`P22303`, CC BY 4.0):** https://www.uniprot.org/help/license
- **Ensembl (`ENSG00000087085`, GRCh38):** https://www.ensembl.org/info/about/legal/index.html
- **GTEx Portal (`v10`):** https://gtexportal.org/home/license
- **PubMed / NCBI E-utilities (metadata only):** https://pubmed.ncbi.nlm.nih.gov/disclaimer/
- **Liquid AI `LFM3-1.7B-ONNX` (LFM Open License v1.0):** https://huggingface.co/onnx-community/LFM3-1.7B-ONNX
- **Liquid AI `LFM2.5-350M-ONNX` (LFM Open License v1.0):** https://huggingface.co/onnx-community/LFM2.5-350M-ONNX
- **Supertone `Supertonic-TTS-2-ONNX` (Open RAIL-M):** https://huggingface.co/onnx-community/Supertonic-TTS-2-ONNX
