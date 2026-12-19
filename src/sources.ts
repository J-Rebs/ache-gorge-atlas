import './styles/theme.css';
import './styles/sources.css';
import type {
  AcheStructureData,
  ColorMode,
  InteractionType,
  LiteraturePaper,
  ScienceTelemetryData,
  ThemeFamily,
  ThemeKey,
} from './types.ts';

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatInteractionType(type: InteractionType): { label: string; cls: string } {
  switch (type) {
    case 'pi_stack':
      return { label: 'π–π Stack', cls: 'primary' };
    case 'cation_pi':
      return { label: 'Cation–π', cls: 'primary' };
    case 'hbond':
      return { label: 'H-Bond', cls: '' };
    case 'water_bridge':
      return { label: 'Water Bridge', cls: 'water' };
    case 'triad_relay':
      return { label: 'Triad Relay', cls: 'warm' };
    case 'triad_perturbed':
      return { label: 'Triad (Perturbed)', cls: 'warm' };
    case 'steric_wall':
      return { label: 'Steric Wall', cls: '' };
    default:
      return { label: type, cls: '' };
  }
}

function readStoredTheme(): { family: ThemeFamily; mode: ColorMode } {
  try {
    const saved = localStorage.getItem('ache-theme') || 'verde-light';
    const [family, mode] = saved.split('-');
    return {
      family: family === 'azulejo' ? 'azulejo' : 'verde',
      mode: mode === 'dark' ? 'dark' : 'light',
    };
  } catch {
    return { family: 'verde', mode: 'light' };
  }
}

function applyTheme(family: ThemeFamily, mode: ColorMode): void {
  const key: ThemeKey = `${family}-${mode}`;
  document.documentElement.setAttribute('data-theme', key);
  try {
    localStorage.setItem('ache-theme', key);
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

function fmtIc50(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  if (val >= 1000) return `${val.toLocaleString(undefined, { maximumFractionDigits: 0 })} nM`;
  return `${val.toLocaleString(undefined, { maximumFractionDigits: 1 })} nM`;
}

async function fetchJson<T>(url: string): Promise<{ data: T; bytes: number }> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} while loading ${url}`);
  }
  const text = await res.text();
  return {
    data: JSON.parse(text) as T,
    bytes: new Blob([text]).size,
  };
}

function init(): void {
  const root = document.getElementById('sources-app');
  if (!root) return;

  const theme = readStoredTheme();
  applyTheme(theme.family, theme.mode);

  const renderTopBar = (): string => `
    <header class="sources-topbar glass-panel">
      <div class="sources-topbar-inner">
        <a class="sources-brand-link" href="./index.html" aria-label="Return to 3D AChE Gorge Atlas">
          <div class="wordmark-tiles" aria-hidden="true">
            <span class="wordmark-tile">A</span><span class="wordmark-tile">C</span><span class="wordmark-tile">H</span><span class="wordmark-tile">E</span>
          </div>
          <div style="min-width:0;">
            <div class="brand-title">Sources &amp; Methods</div>
            <div class="brand-sub">AChE Gorge Atlas · Technical Appendix</div>
          </div>
        </a>
        <div class="sources-topbar-actions">
          <a class="icon-btn primary" href="./index.html">
            <span class="material-symbols-outlined">arrow_back</span>
            <span class="hide-mobile">Back to 3D Atlas</span>
          </a>
          <button type="button" class="icon-btn" id="btn-theme-family" aria-label="Switch theme style">
            <span class="material-symbols-outlined">palette</span>
            <span class="hide-mobile">${theme.family === 'verde' ? 'Verde Glass' : 'Azulejo'}</span>
          </button>
          <button type="button" class="icon-btn" id="btn-color-mode" aria-label="Toggle light or dark mode">
            <span class="material-symbols-outlined">${theme.mode === 'dark' ? 'light_mode' : 'dark_mode'}</span>
          </button>
        </div>
      </div>
      <div class="tile-strip"></div>
    </header>
  `;

  const bindThemeButtons = (): void => {
    document.getElementById('btn-theme-family')?.addEventListener('click', () => {
      theme.family = theme.family === 'verde' ? 'azulejo' : 'verde';
      applyTheme(theme.family, theme.mode);
      const label = document.querySelector('#btn-theme-family .hide-mobile');
      if (label) label.textContent = theme.family === 'verde' ? 'Verde Glass' : 'Azulejo';
    });
    document.getElementById('btn-color-mode')?.addEventListener('click', () => {
      theme.mode = theme.mode === 'light' ? 'dark' : 'light';
      applyTheme(theme.family, theme.mode);
      const icon = document.querySelector('#btn-color-mode .material-symbols-outlined');
      if (icon) icon.textContent = theme.mode === 'dark' ? 'light_mode' : 'dark_mode';
    });
  };

  root.innerHTML = `
    <div class="sources-shell">
      ${renderTopBar()}
      <div class="glass-panel sources-status-box">
        <span class="material-symbols-outlined" style="font-size:28px;color:var(--primary);">science</span>
        <div style="font-family:var(--font-display);font-size:18px;font-weight:600;">Loading live data bundles…</div>
        <div style="font-size:13px;color:var(--text-muted);">Reading <code class="inline-code">./data/ache_4ey7.json</code>, <code class="inline-code">science_telemetry.json</code>, and <code class="inline-code">literature.json</code>.</div>
      </div>
    </div>
  `;
  bindThemeButtons();

  Promise.all([
    fetchJson<AcheStructureData>('./data/ache_4ey7.json'),
    fetchJson<ScienceTelemetryData>('./data/science_telemetry.json'),
    fetchJson<LiteraturePaper[]>('./data/literature.json'),
  ])
    .then(([structRes, telRes, litRes]) => {
      const structure = structRes.data;
      const telemetry = telRes.data;
      const literature = litRes.data;
      const totalKb = Math.round((structRes.bytes + telRes.bytes + litRes.bytes) / 1024);

      const { metadata, residues, disulfides, glycans, waters, interactions, regions, ligand } = structure;
      const { drug, bioactivity, genomics, attributions } = telemetry;

      const maxTpm = Math.max(...genomics.topTissues.map((t) => t.medianTpm), 1);
      const triadExamples = residues
        .filter((r) => ['SER203', 'HIS447', 'GLU334', 'TRP86', 'TRP286'].includes(r.id))
        .map((r) => `${r.label} (UniProt ${r.uniprotResi})`)
        .join(', ');

      root.innerHTML = `
        <div class="sources-shell">
          ${renderTopBar()}

          <nav class="sources-jump-nav glass-panel" aria-label="Jump to section">
            <a class="jump-pill" href="#overview">01 Overview</a>
            <a class="jump-pill" href="#pipeline">02 Pipeline</a>
            <a class="jump-pill" href="#geometry">03 3D Geometry</a>
            <a class="jump-pill" href="#databases">04 Databases</a>
            <a class="jump-pill" href="#ai-voice">05 WebGPU AI &amp; Voice</a>
            <a class="jump-pill" href="#literature">06 Literature (${literature.length})</a>
            <a class="jump-pill" href="#reproduce">07 Reproduce &amp; Licenses</a>
          </nav>

          <!-- HERO -->
          <section class="sources-hero glass-panel" id="overview">
            <span class="sources-eyebrow">
              <span class="material-symbols-outlined" style="font-size:15px;">biotech</span>
              Experimental Prototype · Data-Driven Documentation
            </span>
            <h1>How the AChE Gorge Atlas is built</h1>
            <p class="sources-lead">
              This page documents every scientific database, curation rule, crystallographic calculation, 3D rendering method, and in-browser WebGPU model powering the <strong>AChE Gorge Atlas</strong>. All numbers, distances, IC50 values, and citations below are loaded live from the exact static JSON files that drive the 3D application—so nothing drifts out of sync.
            </p>
            <div class="callout warm">
              <strong>Experimental &amp; Educational Scope:</strong> This project tests combining <strong>Google Antigravity's Science, Chemistry, Genomics, and Scientific Literature plugins</strong> (for verified build-time curation) with <strong>zero-backend WebGPU AI and neural voice models</strong> on a static GitHub Page. It is not medical advice or a clinical tool. ${escapeHtml(drug.symptomaticDisclaimer)}
            </div>
            <div class="sources-stats-grid">
              <div class="sources-stat">
                <span class="sources-stat-value">PDB ${escapeHtml(metadata.pdbId)}</span>
                <span class="sources-stat-label">${metadata.resolutionAngstrom.toFixed(2)} Å · ${escapeHtml(metadata.method)}</span>
              </div>
              <div class="sources-stat">
                <span class="sources-stat-value">${metadata.backboneCount} + ${metadata.dimerBackboneCount} Cα</span>
                <span class="sources-stat-label">Chain A monomer + Chain B dimer</span>
              </div>
              <div class="sources-stat">
                <span class="sources-stat-value">${interactions.length} Contacts</span>
                <span class="sources-stat-label">Computed directly from 4EY7 coords</span>
              </div>
              <div class="sources-stat">
                <span class="sources-stat-value">${literature.length} PMIDs</span>
                <span class="sources-stat-label">Verified PubMed bibliography</span>
              </div>
              <div class="sources-stat">
                <span class="sources-stat-value">~${totalKb} KB</span>
                <span class="sources-stat-label">Total static JSON payload</span>
              </div>
            </div>
          </section>

          <!-- PIPELINE -->
          <section class="sources-section glass-panel" id="pipeline">
            <div class="sources-section-head">
              <h2 class="sources-section-title">
                <span class="material-symbols-outlined">account_tree</span>
                System Architecture &amp; Data Pipeline
              </h2>
              <span class="sources-section-num">Section 02</span>
            </div>
            <p>
              Instead of querying live scientific APIs from a visitor's browser—which triggers CORS errors, rate limits, slow loading, and potential API-key exposure—all scientific data is curated offline and compiled into three small, inspectable JSON bundles served directly from GitHub Pages.
            </p>
            <div class="pipeline-flow" role="region" aria-label="4-stage build and runtime pipeline">
              <div class="pipeline-stage">
                <span class="pipeline-step-badge">Stage 1 · Build Time</span>
                <div class="pipeline-stage-title">Antigravity Science Skills</div>
                <div class="pipeline-stage-body">Fetch raw records from RCSB PDB, PubChem, ChEMBL, Ensembl, GTEx v10, and PubMed E-utilities into gitignored <code class="inline-code">scripts/raw/</code>.</div>
              </div>
              <div class="pipeline-arrow" aria-hidden="true"><span class="material-symbols-outlined">arrow_forward</span></div>
              <div class="pipeline-stage">
                <span class="pipeline-step-badge">Stage 2 · Compile</span>
                <div class="pipeline-stage-title">Python Bundle Builder</div>
                <div class="pipeline-stage-body"><code class="inline-code">scripts/build_science_bundle.py</code> recenters coordinates, checks π–π planes, and strictly filters human-only ChEMBL IC50 assays.</div>
              </div>
              <div class="pipeline-arrow" aria-hidden="true"><span class="material-symbols-outlined">arrow_forward</span></div>
              <div class="pipeline-stage">
                <span class="pipeline-step-badge">Stage 3 · Host</span>
                <div class="pipeline-stage-title">Static JSON Bundles</div>
                <div class="pipeline-stage-body">Emits <code class="inline-code">ache_4ey7.json</code>, <code class="inline-code">science_telemetry.json</code>, and <code class="inline-code">literature.json</code> (~${totalKb} KB total) for instant zero-wait load.</div>
              </div>
              <div class="pipeline-arrow" aria-hidden="true"><span class="material-symbols-outlined">arrow_forward</span></div>
              <div class="pipeline-stage">
                <span class="pipeline-step-badge">Stage 4 · Browser</span>
                <div class="pipeline-stage-title">3D + WebGPU Workers</div>
                <div class="pipeline-stage-body">Three.js WebGL2 renders the gorge; isolated ES Workers run <code class="inline-code">LFM3-1.7B</code> (WebGPU) and <code class="inline-code">Supertonic-TTS-2</code> (WASM/WebGPU) locally.</div>
              </div>
            </div>
            <div class="methods-grid">
              <div class="methods-card">
                <div class="methods-card-title">Static JSON Payloads</div>
                <ul class="methods-list">
                  <li><code class="inline-code">public/data/ache_4ey7.json</code> (${Math.round(structRes.bytes / 1024)} KB) — protein Cα traces, disulfides, glycans, ${residues.length} active-site residues, ${escapeHtml(ligand.enantiomer)} (${ligand.atoms.length} heavy atoms), ${waters.length} waters, ${interactions.length} contacts, and ${regions.length} camera stops.</li>
                  <li><code class="inline-code">public/data/science_telemetry.json</code> (${(telRes.bytes / 1024).toFixed(1)} KB) — PubChem descriptors, strictly human ChEMBL IC50s &amp; comparators, Ensembl GRCh38 gene/isoform data, and GTEx v10 TPMs.</li>
                  <li><code class="inline-code">public/data/literature.json</code> (${Math.round(litRes.bytes / 1024)} KB) — ${literature.length} PubMed papers with abstracts, plain-language takeaways, and linked residue/region IDs.</li>
                </ul>
              </div>
              <div class="methods-card">
                <div class="methods-card-title">Why Build-Time Curation?</div>
                <ul class="methods-list">
                  <li><strong>Zero runtime dependencies:</strong> No backend server, no API keys, and no external database latency during exploration.</li>
                  <li><strong>Strict verification:</strong> Every PMID, IC50 value, and crystallographic contact is checked once at compile time before hitting <code class="inline-code">main</code>.</li>
                  <li><strong>Grounded AI:</strong> The in-browser LLM cannot invent citations or numbers—its tools query only these verified JSON bundles.</li>
                </ul>
              </div>
            </div>
          </section>

          <!-- 3D GEOMETRY -->
          <section class="sources-section glass-panel" id="geometry">
            <div class="sources-section-head">
              <h2 class="sources-section-title">
                <span class="material-symbols-outlined">view_in_ar</span>
                3D Molecular Geometry &amp; Rendering Methods
              </h2>
              <span class="sources-section-num">Section 03</span>
            </div>
            <p>
              The 3D scene is generated from the experimental X-ray crystal structure <strong><a class="ext-link" href="${escapeHtml(metadata.rcsbUrl)}" target="_blank" rel="noopener">RCSB PDB ${escapeHtml(metadata.pdbId)}</a></strong> (<em>${escapeHtml(metadata.title)}</em>, ${escapeHtml(metadata.method)}, <strong>${metadata.resolutionAngstrom.toFixed(2)} Å</strong>). Raw coordinates were downloaded from <code class="inline-code">files.rcsb.org/download/4EY7.pdb</code> and processed by <code class="inline-code">scripts/build_science_bundle.py</code>.
            </p>
            <div class="methods-grid">
              <div class="methods-card">
                <div class="methods-card-title">Origin Recentering &amp; Layers</div>
                <ul class="methods-list">
                  <li>All atomic coordinates are shifted by the centroid of bound <code class="inline-code">${escapeHtml(metadata.ligandId)}</code> (<code class="inline-code">[${metadata.originOffset.map((n) => n.toFixed(2)).join(', ')}] Å</code>) so orbital camera rotation centers naturally on the inhibitor.</li>
                  <li><strong>Chain ${escapeHtml(metadata.chain)} backbone:</strong> ${metadata.backboneCount} Cα coordinates colored by secondary structure (<code class="inline-code">H</code> helix, <code class="inline-code">E</code> sheet, <code class="inline-code">C</code> coil) parsed from PDB <code class="inline-code">HELIX</code> and <code class="inline-code">SHEET</code> records.</li>
                  <li><strong>Chain B homodimer:</strong> ${metadata.dimerBackboneCount} Cα points included as a toggleable translucent physiological dimer layer.</li>
                  <li><strong>PTMs &amp; Disulfides:</strong> ${disulfides.length} Chain A <code class="inline-code">SSBOND</code> bridges (${disulfides.map((d) => `${escapeHtml(d.resA)}–${escapeHtml(d.resB)} ${d.distance.toFixed(2)} Å`).join('; ')}) and ${glycans.length} N-glycan carbohydrate clusters (<code class="inline-code">NAG</code>/<code class="inline-code">FUC</code> across Chains B/C/D).</li>
                </ul>
              </div>
              <div class="methods-card">
                <div class="methods-card-title">Chemistry, Bonds &amp; Protonation</div>
                <ul class="methods-list">
                  <li><strong>Bond inference:</strong> Heavy-atom bonds are detected using Euclidean distance cutoffs of <code class="inline-code">1.92 Å</code> (C/N/O) and <code class="inline-code">2.05 Å</code> (sulfur).</li>
                  <li><strong>Typed bond orders:</strong> Unlike generic stick viewers, <code class="inline-code">AcheScene.ts</code> renders explicit bond orders: single (<code class="inline-code">1</code>), aromatic (<code class="inline-code">1.5</code> dashed/parallel rail), and double (<code class="inline-code">2</code> carbonyls/carboxylates/guanidiniums).</li>
                  <li><strong>Stereochemistry &amp; pH 7.4 charge:</strong> ${escapeHtml(ligand.enantiomer)} carries an explicit chiral marker on <code class="inline-code">C8</code> (<code class="inline-code">R</code>) and protonation badge <code class="inline-code">N14⁺</code> on the piperidine nitrogen (<code class="inline-code">pKa ≈ ${drug.pKa}</code>, &gt;95% protonated at physiological pH 7.4).</li>
                  <li><strong>Hydrogen atoms:</strong> Hydrogens are not resolved in ${metadata.resolutionAngstrom.toFixed(2)} Å X-ray data; polar contacts are reported as heavy-atom donor–acceptor distances.</li>
                </ul>
              </div>
              <div class="methods-card">
                <div class="methods-card-title">Three.js WebGL2 Rendering</div>
                <ul class="methods-list">
                  <li><strong>Gorge tunnel:</strong> A translucent tube mesh lofted along <code class="inline-code">gorgeAxis</code> visualizes the ~20 Å aromatic canyon from the PAS rim to the CAS floor.</li>
                  <li><strong>Ordered waters:</strong> ${waters.length} conserved structural waters (${waters.map((w) => escapeHtml(w.id)).join(', ')}) are rendered in distinct teal with water-bridge dashed lines.</li>
                  <li><strong>Accessibility &amp; motion:</strong> Floating 3D labels are projected HTML <code class="inline-code">&lt;button&gt;</code> elements (keyboard focusable), CPK element colors can be toggled live, and camera transitions honor <code class="inline-code">prefers-reduced-motion</code>.</li>
                </ul>
              </div>
            </div>

            <div class="callout">
              <strong>Important Sequence-Numbering Offset:</strong> ${escapeHtml(metadata.numberingNote)} Examples: ${escapeHtml(triadExamples)}. Both PDB and UniProt numbers are stored on every residue in <code class="inline-code">ache_4ey7.json</code>.
            </div>

            <h3>All ${interactions.length} Computed Crystallographic Interactions (PDB ${escapeHtml(metadata.pdbId)})</h3>
            <p>
              For π–π stacking interactions, we compute the best-fit ring plane normal using the Newell/covariance method and report <strong>both</strong> the centroid–centroid distance and the true perpendicular <strong>interplanar distance + tilt angle</strong>. Notice also the flipped <code class="inline-code">Ser203.OG</code> rotamer (<code class="inline-code">3.97 Å</code> from <code class="inline-code">His447.NE2</code>) captured in the inhibited crystal state, and <code class="inline-code">Phe338</code> correctly labeled as a <code class="inline-code">steric_wall</code> rather than a cation–π contact (<code class="inline-code">6.11 Å</code>).
            </p>
            <div class="methods-table-wrap">
              <table class="methods-table">
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>From</th>
                    <th>To</th>
                    <th>Dist (Å)</th>
                    <th>Plane / Tilt</th>
                    <th>Structural Note</th>
                  </tr>
                </thead>
                <tbody>
                  ${interactions
                    .map((ix) => {
                      const badge = formatInteractionType(ix.type);
                      const planeInfo =
                        ix.planeDistance !== undefined
                          ? `${ix.planeDistance.toFixed(2)} Å${ix.tiltDeg !== undefined ? ` / ${ix.tiltDeg.toFixed(1)}°` : ''}`
                          : '—';
                      return `
                        <tr>
                          <td><span class="tag-pill ${badge.cls}">${escapeHtml(badge.label)}</span></td>
                          <td class="mono">${escapeHtml(ix.from)}</td>
                          <td class="mono">${escapeHtml(ix.to)}</td>
                          <td class="mono">${ix.distance.toFixed(2)}</td>
                          <td class="mono">${escapeHtml(planeInfo)}</td>
                          <td class="note-col">${escapeHtml(ix.note)}</td>
                        </tr>
                      `;
                    })
                    .join('')}
                </tbody>
              </table>
            </div>
          </section>

          <!-- DATABASES -->
          <section class="sources-section glass-panel" id="databases">
            <div class="sources-section-head">
              <h2 class="sources-section-title">
                <span class="material-symbols-outlined">database</span>
                Scientific Databases &amp; Curation Criteria
              </h2>
              <span class="sources-section-num">Section 04</span>
            </div>

            <h3>PubChem Compound Record (<code class="inline-code">CID ${drug.pubchemCid}</code>)</h3>
            <p>
              Small-molecule identity, 2D physicochemical descriptors, and Lipinski Rule-of-5 properties come from <a class="ext-link" href="https://pubchem.ncbi.nlm.nih.gov/compound/${drug.pubchemCid}" target="_blank" rel="noopener">PubChem CID ${drug.pubchemCid}</a>. Clinical oral tablets are sold as the racemate (${escapeHtml(drug.clinicalForm)}), whereas <code class="inline-code">PDB 4EY7</code> co-crystallizes the more potent eutomer <strong>${escapeHtml(drug.enantiomer)}</strong>.
            </p>
            <div class="kv-grid">
              <div class="kv-item"><span class="kv-label">Formula</span><span class="kv-value">${escapeHtml(drug.formula)}</span></div>
              <div class="kv-item"><span class="kv-label">Molecular Weight</span><span class="kv-value">${drug.molecularWeight.toFixed(2)} g/mol</span></div>
              <div class="kv-item"><span class="kv-label">XLogP3 / TPSA</span><span class="kv-value">${drug.xLogP.toFixed(1)} / ${drug.tpsa.toFixed(1)} Å²</span></div>
              <div class="kv-item"><span class="kv-label">HBD / HBA / RotB</span><span class="kv-value">${drug.hbd} / ${drug.hba} / ${drug.rotatableBonds}</span></div>
              <div class="kv-item"><span class="kv-label">pKa (Piperidine N)</span><span class="kv-value">${drug.pKa.toFixed(1)} · ${drug.lipinskiRo5Pass ? 'Ro5 Pass' : 'Ro5 Fail'}</span></div>
              <div class="kv-item"><span class="kv-label">Elimination t½</span><span class="kv-value">~${drug.halfLifeHours} h</span></div>
              <div class="kv-item" style="grid-column: 1 / -1;"><span class="kv-label">Isomeric SMILES ((R)-enantiomer)</span><span class="kv-value">${escapeHtml(drug.isomericSmilesR)}</span></div>
              <div class="kv-item" style="grid-column: 1 / -1;"><span class="kv-label">InChIKey</span><span class="kv-value">${escapeHtml(drug.inChiKey)}</span></div>
            </div>

            <h3>ChEMBL Bioactivity — Strict <code class="inline-code">Homo sapiens</code> Filtering</h3>
            <p>
              To prevent cross-species contamination (e.g., bovine erythrocyte or electric-eel AChE assays that can leak through naive keyword searches), <code class="inline-code">build_science_bundle.py</code> requires an <strong>exact target ID match AND</strong> <code class="inline-code">target_organism == "Homo sapiens"</code>: <code class="inline-code">${escapeHtml(bioactivity.targetChemblId)}</code> for human AChE (<code class="inline-code">n = ${bioactivity.sampleCountAche}</code>) and <code class="inline-code">${escapeHtml(bioactivity.bcheTargetChemblId)}</code> for human BChE (<code class="inline-code">n = ${bioactivity.sampleCountBche}</code>).
            </p>
            <div class="methods-table-wrap">
              <table class="methods-table">
                <thead>
                  <tr>
                    <th>Drug</th>
                    <th>ChEMBL ID</th>
                    <th>Human AChE IC50</th>
                    <th>Human BChE IC50</th>
                    <th>AChE Selectivity</th>
                    <th>Mechanism Class</th>
                  </tr>
                </thead>
                <tbody>
                  ${drug.comparators
                    .map(
                      (c) => `
                        <tr>
                          <td><strong>${escapeHtml(c.name)}</strong></td>
                          <td class="mono">${escapeHtml(c.chemblId)}</td>
                          <td class="mono">${fmtIc50(c.humanAcheMedianIc50Nm)}</td>
                          <td class="mono">${fmtIc50(c.humanBcheMedianIc50Nm)}</td>
                          <td class="mono">${c.selectivityFoldOverBche !== null ? (c.selectivityFoldOverBche >= 1 ? `${Math.round(c.selectivityFoldOverBche)}× AChE` : `${Math.round(1 / c.selectivityFoldOverBche)}× BChE`) : '—'}</td>
                          <td class="note-col">${escapeHtml(c.mechanismClass)}</td>
                        </tr>
                      `,
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
            <div class="callout">
              <strong>Structural Basis for Selectivity:</strong> ${escapeHtml(bioactivity.bcheSelectivityBasis)}
              ${bioactivity.humanAcheIc50RangeNm ? ` For donepezil, strictly human ChEMBL IC50 values span ${fmtIc50(bioactivity.humanAcheIc50RangeNm[0])}–${fmtIc50(bioactivity.humanAcheIc50RangeNm[1])} (median ${fmtIc50(bioactivity.humanAcheMedianIc50Nm)}).` : ''}
            </div>

            <h3>Ensembl Genomics (<code class="inline-code">${escapeHtml(genomics.assembly)}</code>) &amp; Alternative Splicing</h3>
            <p>
              Gene locus, MANE Select canonical transcript, and exon structure are sourced from Ensembl (<code class="inline-code">${escapeHtml(genomics.ensemblGeneId)}</code>). Alternative 3′ splicing produces distinct C-terminal tails controlling where AChE anchors in tissues:
            </p>
            <div class="kv-grid">
              <div class="kv-item"><span class="kv-label">Gene / Locus</span><span class="kv-value">${escapeHtml(genomics.symbol)} · ${escapeHtml(genomics.locus)}</span></div>
              <div class="kv-item"><span class="kv-label">MANE Select</span><span class="kv-value">${escapeHtml(genomics.maneSelectTranscript)}</span></div>
              <div class="kv-item"><span class="kv-label">UniProt / Length</span><span class="kv-value">${escapeHtml(genomics.uniprotId)} · ${genomics.proteinLengthAa} aa</span></div>
              <div class="kv-item"><span class="kv-label">Exons / Strand</span><span class="kv-value">${genomics.exonCount} exons · strand ${genomics.strand > 0 ? '+' : '−'}</span></div>
            </div>
            <div class="methods-grid">
              ${genomics.isoforms
                .map(
                  (iso) => `
                    <div class="methods-card">
                      <div class="methods-card-title">${escapeHtml(iso.name)}</div>
                      <p><strong>${escapeHtml(iso.location)}</strong></p>
                      <p>${escapeHtml(iso.role)}</p>
                    </div>
                  `,
                )
                .join('')}
            </div>

            <h3>GTEx <code class="inline-code">${escapeHtml(genomics.gtexDataset)}</code> Baseline Tissue Expression</h3>
            <p>
              Median transcripts per million (TPM) across non-diseased human donor tissues (<code class="inline-code">${escapeHtml(genomics.gtexGencodeId)}</code>), mapped to UBERON anatomical ontology identifiers. Note that bulk RNA levels reflect transcript abundance and do not always equal active synaptic protein density.
            </p>
            <div class="tpm-list">
              ${genomics.topTissues
                .map((t) => {
                  const pct = Math.max(2, (t.medianTpm / maxTpm) * 100);
                  return `
                    <div class="tpm-row">
                      <div class="tpm-name">
                        <span>${escapeHtml(t.name)}</span>
                        <span class="tpm-uberon">${escapeHtml(t.uberon)}</span>
                      </div>
                      <div class="tpm-track" aria-hidden="true">
                        <div class="tpm-fill" style="width:${pct.toFixed(1)}%;"></div>
                      </div>
                      <div class="tpm-val">${t.medianTpm.toFixed(1)} TPM</div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </section>

          <!-- AI & VOICE -->
          <section class="sources-section glass-panel" id="ai-voice">
            <div class="sources-section-head">
              <h2 class="sources-section-title">
                <span class="material-symbols-outlined">memory</span>
                In-Browser WebGPU AI &amp; Neural Voice Methods
              </h2>
              <span class="sources-section-num">Section 05</span>
            </div>
            <p>
              No user question ever leaves the browser. Guided tours and quick Q&amp;A run instantly from curated data, and visitors on WebGPU-capable browsers can optionally download quantized local models cached in the browser via <code class="inline-code">@huggingface/transformers@^4.3.2</code>.
            </p>
            <div class="methods-table-wrap">
              <table class="methods-table">
                <thead>
                  <tr>
                    <th>Component</th>
                    <th>Model ID</th>
                    <th>Runtime / Precision</th>
                    <th>Size &amp; Details</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>Primary Docent LLM</strong></td>
                    <td class="mono">onnx-community/LFM3-1.7B-ONNX</td>
                    <td class="mono">WebGPU · q4f16</td>
                    <td class="note-col">~1.4 GB cached in browser. Tri-hybrid 24-layer architecture with native XML <code class="inline-code">&lt;tool_call&gt;</code> parsing. Runs inside <code class="inline-code">src/ai/lfmWorker.ts</code>.</td>
                  </tr>
                  <tr>
                    <td><strong>Compact LLM Fallback</strong></td>
                    <td class="mono">onnx-community/LFM2.5-350M-ONNX</td>
                    <td class="mono">WebGPU · q4f16</td>
                    <td class="note-col">~0.35 GB for constrained laptops. Dual parser handles LFM2.5 <code class="inline-code">&lt;|tool_call_start|&gt;</code> syntax cleanly.</td>
                  </tr>
                  <tr>
                    <td><strong>Neural Voice TTS</strong></td>
                    <td class="mono">onnx-community/Supertonic-TTS-2-ONNX</td>
                    <td class="mono">WASM default (opt-in WebGPU)</td>
                    <td class="note-col">~260 MB model + 51 KB speaker style vectors (<code class="inline-code">F1–F3</code>, <code class="inline-code">M1–M3</code>). 44.1 kHz, 5 flow-matching steps in <code class="inline-code">src/voice/ttsWorker.ts</code>.</td>
                  </tr>
                  <tr>
                    <td><strong>Instant Voice Fallback</strong></td>
                    <td class="mono">Web Speech API (speechSynthesis)</td>
                    <td class="mono">Built-in OS Engine</td>
                    <td class="note-col">Zero download. Normalizes Å, π–π, IC50, and chemical names via <code class="inline-code">formatForSpeech()</code>; prefers Enhanced/Natural OS voices at <code class="inline-code">pitch: 1.0</code>.</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="methods-grid">
              <div class="methods-card">
                <div class="methods-card-title">LFM3 Reliability Safeguards</div>
                <ul class="methods-list">
                  <li><strong>256-token chunked prefill:</strong> Prevents browser WebGPU command-buffer TDR timeouts during long prompts.</li>
                  <li><strong>VRAM adapter check:</strong> Inspects <code class="inline-code">adapter.limits.maxBufferSize</code> and surfaces a warning on low-VRAM GPUs, with cancelable downloads.</li>
                  <li><strong>5 grounded tools:</strong> <code class="inline-code">focus_region</code>, <code class="inline-code">highlight_residues</code>, <code class="inline-code">set_visual_layers</code>, <code class="inline-code">search_literature</code>, and <code class="inline-code">get_science_data</code>.</li>
                  <li><strong>Zero-match guard:</strong> Unmatched <code class="inline-code">search_literature</code> queries return an empty list instead of unrelated fallback papers to reduce hallucinated citations.</li>
                </ul>
              </div>
              <div class="methods-card">
                <div class="methods-card-title">Voice Pipeline &amp; Static Hosting</div>
                <ul class="methods-list">
                  <li><strong>Why WASM default for TTS?</strong> Running <code class="inline-code">LFM3-1.7B</code> and <code class="inline-code">Supertonic-TTS-2</code> simultaneously on WebGPU can exhaust laptop VRAM; defaulting TTS to WASM avoids OOM crashes while keeping WebGPU opt-in.</li>
                  <li><strong>Pipelined audio:</strong> Replies stream sentence-by-sentence into a lookahead <code class="inline-code">AudioContext</code> queue; intermediate tool-calling rounds are suppressed so raw tags are never spoken.</li>
                  <li><strong>CDN WASM runtime:</strong> ONNX Runtime WASM loads from jsDelivr CDN, avoiding multi-threading COOP/COEP issues on standard GitHub Pages static hosting.</li>
                </ul>
              </div>
            </div>
          </section>

          <!-- LITERATURE -->
          <section class="sources-section glass-panel" id="literature">
            <div class="sources-section-head">
              <h2 class="sources-section-title">
                <span class="material-symbols-outlined">menu_book</span>
                Verified Literature Bibliography (${literature.length} Papers)
              </h2>
              <span class="sources-section-num">Section 06</span>
            </div>
            <p>
              All papers below were retrieved via PubMed / NCBI E-utilities and stored in <code class="inline-code">public/data/literature.json</code>. Each record is linked to specific gorge regions and residues in the 3D scene and surfaced verbatim inside the Docent's citation drawers.
            </p>
            <div class="bib-grid">
              ${literature
                .map(
                  (p) => `
                    <article class="bib-card">
                      <div class="bib-title">${escapeHtml(p.title)}</div>
                      <div class="bib-meta">${escapeHtml(p.authors)} · ${escapeHtml(p.journal)} (${escapeHtml(p.year)}) · PMID:${escapeHtml(p.pmid)}</div>
                      <div class="bib-takeaway">${escapeHtml(p.keyTakeaway)}</div>
                      <div class="bib-footer">
                        <div class="bib-tags">
                          ${p.linkedRegions.map((r) => `<span class="tag-pill primary">${escapeHtml(r.replace(/_/g, ' '))}</span>`).join('')}
                          ${p.linkedResidues.slice(0, 4).map((res) => `<span class="tag-pill">${escapeHtml(res)}</span>`).join('')}
                        </div>
                        <div class="bib-links">
                          <a class="ext-link" href="${escapeHtml(p.url)}" target="_blank" rel="noopener">PubMed ↗</a>
                          ${p.doi ? `<a class="ext-link" href="https://doi.org/${encodeURIComponent(p.doi)}" target="_blank" rel="noopener">DOI ↗</a>` : ''}
                        </div>
                      </div>
                    </article>
                  `,
                )
                .join('')}
            </div>
          </section>

          <!-- REPRODUCE & LICENSES -->
          <section class="sources-section glass-panel" id="reproduce">
            <div class="sources-section-head">
              <h2 class="sources-section-title">
                <span class="material-symbols-outlined">terminal</span>
                Reproducibility, Licenses &amp; Attributions
              </h2>
              <span class="sources-section-num">Section 07</span>
            </div>
            <p>
              The full source code, automated test suite, and static-bundle compiler live on GitHub at <a class="ext-link" href="https://github.com/J-Rebs/ache-gorge-atlas" target="_blank" rel="noopener">J-Rebs/ache-gorge-atlas ↗</a>. To reproduce the build locally:
            </p>
            <pre class="code-block">git clone https://github.com/J-Rebs/ache-gorge-atlas.git
cd ache-gorge-atlas
npm install
npm test        # 13 unit tests (LFM3/LFM2.5 tool parser, lit search, speech formatter)
npm run build   # strict TypeScript check + multi-page Vite bundle (index.html + sources.html)
npm run preview # serves production dist/ at http://localhost:4173

# Optional: rebuild public/data/*.json from raw Antigravity exports in scripts/raw/
python3 scripts/build_science_bundle.py</pre>

            <h3>Data &amp; Model Terms</h3>
            <div class="license-grid">
              ${attributions
                .map(
                  (a) => `
                    <div class="license-card">
                      <a class="ext-link" style="width:fit-content;" href="${escapeHtml(a.url)}" target="_blank" rel="noopener">${escapeHtml(a.name)} ↗</a>
                      <span class="license-note">Scientific database attribution &amp; usage policy.</span>
                    </div>
                  `,
                )
                .join('')}
              <div class="license-card">
                <a class="ext-link" style="width:fit-content;" href="https://huggingface.co/onnx-community/LFM3-1.7B-ONNX" target="_blank" rel="noopener">Liquid AI LFM3-1.7B-ONNX ↗</a>
                <span class="license-note">Distributed under the LFM Open License v1.0.</span>
              </div>
              <div class="license-card">
                <a class="ext-link" style="width:fit-content;" href="https://huggingface.co/onnx-community/Supertonic-TTS-2-ONNX" target="_blank" rel="noopener">Supertone Supertonic-TTS-2-ONNX ↗</a>
                <span class="license-note">Distributed under the OpenRAIL-M style model license.</span>
              </div>
            </div>
          </section>

          <footer class="sources-footer glass-panel">
            <span>AChE Gorge Atlas · Static experimental prototype built with Three.js, Vite, Liquid AI LFM3 &amp; Antigravity Science Plugins.</span>
            <div style="display:flex;gap:14px;flex-wrap:wrap;">
              <a class="ext-link" href="./index.html">← 3D Atlas</a>
              <a class="ext-link" href="https://github.com/J-Rebs/ache-gorge-atlas" target="_blank" rel="noopener">GitHub Repo ↗</a>
            </div>
          </footer>
        </div>
      `;

      bindThemeButtons();
    })
    .catch((err) => {
      root.innerHTML = `
        <div class="sources-shell">
          ${renderTopBar()}
          <div class="glass-panel sources-status-box">
            <span class="material-symbols-outlined" style="font-size:28px;color:var(--accent-warm);">error</span>
            <div style="font-family:var(--font-display);font-size:18px;font-weight:600;">Could not load data bundles</div>
            <div style="font-size:13px;color:var(--text-secondary);max-width:48ch;">${escapeHtml(err instanceof Error ? err.message : String(err))}</div>
            <a class="icon-btn primary" href="./index.html" style="margin-top:6px;">Back to 3D Atlas</a>
          </div>
        </div>
      `;
      bindThemeButtons();
    });
}

init();
