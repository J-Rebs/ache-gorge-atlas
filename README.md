# AChE Gorge Atlas

**Live Demo:** https://j-rebs.github.io/ache-gorge-atlas/
**Sources & Methods:** https://j-rebs.github.io/ache-gorge-atlas/sources.html

> **Experimental Prototype:** This repository is an **experimental testbed** exploring what you can build by combining:
> 1. **Google Antigravity's Science, Chemistry, Genomics, and Scientific Literature plugins** (curating real crystallographic, pharmacological, genomic, expression, and PubMed literature data at build time into compact static JSON bundles), and
> 2. **In-browser WebGPU & ONNX models running on a 100% static GitHub Page** — **Liquid AI `LFM3-1.7B-ONNX`** (`q4f16`, native tool-calling 3D docent) and **Supertone `Supertonic-TTS-2-ONNX`** (44.1 kHz neural voice on WebGPU/WASM) via `@huggingface/transformers@^4.3.2`.
>
> *For educational and experimental exploration only — not medical advice or a clinical tool. Small in-browser models can make mistakes, so factual claims are paired with retrieved source citations in the UI.*

## What It Does
- **Interactive 3D Gorge Scene (Three.js / WebGL2):** Explores human acetylcholinesterase (AChE) complexed with donepezil (`PDB 4EY7`, 2.35 Å) — 530-residue Chain A backbone ribbon, translucent 20 Å aromatic gorge tunnel, 21 key active-site/gorge residues (`Trp286`, `Tyr72`, `Asp74`, `Tyr124`, `Phe295`, `Phe297`, `Tyr337`, `Phe338`, `Tyr341`, `Trp86`, `Glu202`, `Ser203`, `His447`, `Glu334`, and oxyanion hole `Gly121`/`Gly122`/`Ala204`), donepezil (`E20`) moiety highlighting (`indanone`, `piperidine`, `benzyl`), ordered water bridges (`HOH931`, `HOH953`, `HOH856`, `HOH793`), dashed H-bonds, and translucent π–π / cation–π stacking discs.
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
  - Streams replies sentence-by-sentence through **Supertone `Supertonic-TTS-2-ONNX`** (`src/voice/ttsWorker.ts`) on **WebGPU** (with automatic **WASM** fallback) — 6 warm female and bright non-deep male voice presets (~260 MB model cached locally after first load, 51 KB per voice style).
  - Improved natural `speechSynthesis` fallback (`pitch: 1.0`, prefers Enhanced/Natural OS voices) before the neural model is loaded.
  - Includes a **Mic (`Talk`)** button that interrupts playback so you can ask follow-up questions hands-free.
- **Desktop & Mobile Friendly Navigation:**
  - Collapsible bottom telemetry dock (`Interactions`, `Chemistry`, `Genomics`, `Sources`), floating **Story Stepper** with auto-narrated **`Play Story`**, zoom/auto-rotate/reset controls, and Click-to-Ask residue popovers.
  - Responsive mobile layout (`100dvh`, safe-area aware, `touch-action: none` pinch/orbit) with a 4-tab bottom sheet bar (`3D View`, `Docent`, `Stops`, `Data`).
- **Zero-Wait Exploration & Dual Themes:** Guided chapters, telemetry, verified PubMed citations, and starter prompts work immediately before downloading any model weights. Toggle live between **Verde Liquid Glass** and **Azulejo Ceramic** in Light or Dark mode (`Fraunces` + `Inter` + `IBM Plex Mono`).

## Browser Requirements
- **3D Explorer & Instant Guide:** Works in any modern desktop or mobile browser with WebGL2.
- **Local `LFM3-1.7B` & WebGPU Voice:** Chrome 113+ or Edge 113+ with WebGPU enabled (first load downloads and caches quantized weights locally in the browser; `Supertonic-TTS-2` automatically falls back to WASM when WebGPU isn't available).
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
Raw database exports (fetched locally via the Antigravity Science Skill wrappers into gitignored `scripts/raw/`) are compiled into `public/data/{ache_4ey7,science_telemetry,literature}.json` with:

```bash
python3 scripts/build_science_bundle.py
```

## GitHub Pages Deployment
Deployed automatically via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) on every push to `main` (`vite.config.ts` uses `base: './'` so subpath hosting works cleanly).

## Data Sources, Models & Attributions
- **RCSB PDB `4EY7`:** https://www.rcsb.org/structure/4EY7 (Cheung et al., *J. Med. Chem.* 2012, [PMID:23035744](https://pubmed.ncbi.nlm.nih.gov/23035744/))
- **PubChem (`CID 3152`):** https://pubchem.ncbi.nlm.nih.gov/docs/citation-guidelines
- **ChEMBL (`CHEMBL502` / `CHEMBL220`):** https://chembl.gitbook.io/chembl-interface-documentation/about
- **Ensembl (`ENSG00000087085`, GRCh38):** https://useast.ensembl.org/index.html
- **GTEx Portal (`v10`):** https://gtexportal.org/home/license
- **PubMed / NCBI E-utilities:** https://pubmed.ncbi.nlm.nih.gov/disclaimer/
- **Liquid AI `LFM3-1.7B-ONNX` & `LFM2.5-350M-ONNX`:** https://huggingface.co/onnx-community/LFM3-1.7B-ONNX
- **Supertone `Supertonic-TTS-2-ONNX`:** https://huggingface.co/onnx-community/Supertonic-TTS-2-ONNX
