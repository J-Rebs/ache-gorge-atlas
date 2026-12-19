import './styles/theme.css';
import './styles/sources.css';
import {
  applyThemeState,
  escapeHtml,
  readThemeState,
  safeHttpUrl,
  subscribeThemeChanges,
  toggleColorMode,
} from './theme.ts';
import type {
  AcheStructureData,
  InteractionType,
  LiteraturePaper,
  ProvenanceManifest,
  ScienceTelemetryData,
} from './types.ts';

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

function fmtIc50(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  if (val >= 1000) return `${val.toLocaleString(undefined, { maximumFractionDigits: 0 })} nM`;
  return `${val.toLocaleString(undefined, { maximumFractionDigits: 1 })} nM`;
}

function fmtIqr(iqr: [number, number] | null | undefined): string {
  if (!iqr) return '—';
  return `${fmtIc50(iqr[0])}–${fmtIc50(iqr[1])}`;
}

function fmtSelectivity(ache: number | null, bche: number | null): string {
  if (!ache || !bche || ache <= 0 || bche <= 0) return '—';
  if (bche >= ache) return `${Math.round(bche / ache)}× AChE`;
  return `${Math.round(ache / bche)}× BChE`;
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

  const theme = readThemeState();
  applyThemeState(theme.family, theme.override, false);

  const syncThemeControls = (): void => {
    const label = document.querySelector('#btn-theme-family .hide-mobile');
    if (label) label.textContent = theme.family === 'verde' ? 'Verde Glass' : 'Azulejo';
    const modeBtn = document.getElementById('btn-color-mode');
    if (modeBtn) {
      modeBtn.setAttribute(
        'aria-label',
        theme.mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
      );
    }
    const icon = document.querySelector('#btn-color-mode .material-symbols-outlined');
    if (icon) icon.textContent = theme.mode === 'dark' ? 'light_mode' : 'dark_mode';
  };

  subscribeThemeChanges((next) => {
    theme.family = next.family;
    theme.mode = next.mode;
    theme.override = next.override;
    syncThemeControls();
  });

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
            <span class="material-symbols-outlined" aria-hidden="true">arrow_back</span>
            <span class="hide-mobile">Back to 3D Atlas</span>
          </a>
          <button type="button" class="icon-btn" id="btn-theme-family" aria-label="Switch theme style">
            <span class="material-symbols-outlined" aria-hidden="true">palette</span>
            <span class="hide-mobile">${theme.family === 'verde' ? 'Verde Glass' : 'Azulejo'}</span>
          </button>
          <button type="button" class="icon-btn" id="btn-color-mode" aria-label="${theme.mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}">
            <span class="material-symbols-outlined" aria-hidden="true">${theme.mode === 'dark' ? 'light_mode' : 'dark_mode'}</span>
          </button>
        </div>
      </div>
      <div class="tile-strip"></div>
    </header>
  `;

  const bindThemeButtons = (): void => {
    document.getElementById('btn-theme-family')?.addEventListener('click', () => {
      theme.family = theme.family === 'verde' ? 'azulejo' : 'verde';
      applyThemeState(theme.family, readThemeState().override, true);
      syncThemeControls();
    });
    document.getElementById('btn-color-mode')?.addEventListener('click', () => {
      const next = toggleColorMode(theme.family, theme.mode);
      theme.mode = next.mode;
      theme.override = next.override;
      syncThemeControls();
    });
  };

  root.innerHTML = `
    <div class="sources-shell">
      ${renderTopBar()}
      <main id="sources-main">
        <div class="glass-panel sources-status-box">
          <span class="material-symbols-outlined" aria-hidden="true" style="font-size:28px;color:var(--primary);">science</span>
          <div style="font-family:var(--font-display);font-size:18px;font-weight:600;">Loading live data bundles…</div>
          <div style="font-size:13px;color:var(--text-muted);">Reading <code class="inline-code">./data/{ache_4ey7,science_telemetry,literature,provenance}.json</code>.</div>
        </div>
      </main>
    </div>
  `;
  bindThemeButtons();

  Promise.all([
    fetchJson<AcheStructureData>('./data/ache_4ey7.json'),
    fetchJson<ScienceTelemetryData>('./data/science_telemetry.json'),
    fetchJson<LiteraturePaper[]>('./data/literature.json'),
    fetchJson<ProvenanceManifest>('./data/provenance.json').catch(() => null),
  ])
    .then(([structRes, telRes, litRes, provRes]) => {
      const structure = structRes.data;
      const telemetry = telRes.data;
      const literature = litRes.data;
      const provenance = provRes?.data ?? null;
      const totalKb = Math.round((structRes.bytes + telRes.bytes + litRes.bytes + (provRes?.bytes ?? 0)) / 1024);

      const { metadata, residues, disulfides, glycans, interactions } = structure;
      const { drug, bioactivity, genomics, attributions } = telemetry;
      const disulfidesA = disulfides.filter((d) => (d.parentChain ?? 'A') === 'A');
      const disulfidesB = disulfides.filter((d) => d.parentChain === 'B');
      const glycansA = glycans.filter((g) => g.parentChain === 'A');
      const glycansB = glycans.filter((g) => g.parentChain === 'B');

      const maxTpm = Math.max(...genomics.topTissues.map((t) => t.medianTpm), 1);
      const triadExamples = residues
        .filter((r) => ['SER203', 'HIS447', 'GLU334', 'TRP86', 'TRP286'].includes(r.id))
        .map((r) => `${r.label} (UniProt ${r.uniprotResi})`)
        .join(', ');

      root.innerHTML = `
        <div class="sources-shell">
          <a href="#sources-main" class="skip-link visually-hidden">Skip to main content</a>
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

          <main id="sources-main" tabindex="-1">
          <!-- HERO -->
          <section class="sources-hero glass-panel" id="overview">
            <span class="sources-eyebrow">
              <span class="material-symbols-outlined" aria-hidden="true" style="font-size:15px;">biotech</span>
              Experimental Prototype · Peer-Review-Hardened Documentation
            </span>
            <h1>How the AChE Gorge Atlas is built</h1>
            <p class="sources-lead">
              Every crystallographic metric, database query, assumption, caveat, and AI limitation powering the <strong>AChE Gorge Atlas</strong> is documented transparently below and loaded live from the same static JSON bundles used by the 3D application.
            </p>
            <div class="callout warm">
              <strong>Experimental &amp; Educational Scope:</strong> Built to test combining <strong>public scientific APIs / Antigravity Science plugins</strong> (reproducible build-time curation) with <strong>zero-backend WebGPU AI and neural voice models</strong> on a static GitHub Page. Not medical advice or a clinical tool. ${escapeHtml(drug.symptomaticDisclaimer)}
            </div>
            <div class="sources-stats-grid">
              <div class="sources-stat">
                <span class="sources-stat-value">PDB ${escapeHtml(metadata.pdbId)}</span>
                <span class="sources-stat-label">${metadata.resolutionAngstrom.toFixed(2)} Å · ${escapeHtml(metadata.method)}</span>
              </div>
              <div class="sources-stat">
                <span class="sources-stat-value">${metadata.backboneCount} + ${metadata.dimerBackboneCount} Cα</span>
                <span class="sources-stat-label">Chain A + Chain B dimer</span>
              </div>
              <div class="sources-stat">
                <span class="sources-stat-value">${interactions.length} Contacts</span>
                <span class="sources-stat-label">PCA plane + heavy-atom math</span>
              </div>
              <div class="sources-stat">
                <span class="sources-stat-value">${literature.length} PMIDs</span>
                <span class="sources-stat-label">Species-tagged metadata &amp; summaries</span>
              </div>
              <div class="sources-stat">
                <span class="sources-stat-value">~${totalKb} KB</span>
                <span class="sources-stat-label">Total static JSON payload</span>
              </div>
            </div>
            ${provenance ? `<div style="font-family:var(--font-mono);font-size:11px;color:var(--text-muted);">Bundle built: <strong>${escapeHtml(provenance.builtUtc)}</strong> · Raw fetched: ${escapeHtml(provenance.fetchedUtc ?? '—')} · ${escapeHtml(provenance.versions.chembl ?? 'ChEMBL')} · Ensembl ${escapeHtml(provenance.versions.ensembl ?? 'GRCh38')} · GTEx ${escapeHtml(provenance.versions.gtex ?? 'v10')}</div>` : ''}
          </section>

          <!-- PIPELINE -->
          <section class="sources-section glass-panel" id="pipeline">
            <div class="sources-section-head">
              <h2 class="sources-section-title">
                <span class="material-symbols-outlined" aria-hidden="true">account_tree</span>
                System Architecture &amp; Reproducible Pipeline
              </h2>
              <span class="sources-section-num">Section 02</span>
            </div>
            <p>
              To eliminate runtime CORS failures, API-key exposure, and unverified numbers, a standalone zero-key fetcher downloads primary public records, a deterministic compiler computes geometry and statistics, and the browser loads compact static JSON bundles from GitHub Pages.
            </p>
            <div class="pipeline-flow" role="region" aria-label="4-stage build and runtime pipeline">
              <div class="pipeline-stage">
                <span class="pipeline-step-badge">Stage 1 · Fetch</span>
                <div class="pipeline-stage-title">fetch_raw_data.py</div>
                <div class="pipeline-stage-body">Pulls RCSB PDB, PubChem (CID 3152 &amp; 1150567), <strong>full paginated</strong> ChEMBL, Ensembl, GTEx v10, and PubMed XML into <code class="inline-code">scripts/raw/</code> with SHA-256 manifest.</div>
              </div>
              <div class="pipeline-arrow" aria-hidden="true"><span class="material-symbols-outlined" aria-hidden="true">arrow_forward</span></div>
              <div class="pipeline-stage">
                <span class="pipeline-step-badge">Stage 2 · Compile</span>
                <div class="pipeline-stage-title">build_science_bundle.py</div>
                <div class="pipeline-stage-body">Runs 3×3 covariance PCA plane fits, asserts C8 (R) chirality, parses <code class="inline-code">LINK</code>/<code class="inline-code">REMARK 465</code>, and deduplicates strictly human ChEMBL rows.</div>
              </div>
              <div class="pipeline-arrow" aria-hidden="true"><span class="material-symbols-outlined" aria-hidden="true">arrow_forward</span></div>
              <div class="pipeline-stage">
                <span class="pipeline-step-badge">Stage 3 · Host</span>
                <div class="pipeline-stage-title">Static JSON Bundles</div>
                <div class="pipeline-stage-body">Outputs <code class="inline-code">ache_4ey7.json</code>, <code class="inline-code">science_telemetry.json</code>, <code class="inline-code">literature.json</code>, and <code class="inline-code">provenance.json</code> (~${totalKb} KB total).</div>
              </div>
              <div class="pipeline-arrow" aria-hidden="true"><span class="material-symbols-outlined" aria-hidden="true">arrow_forward</span></div>
              <div class="pipeline-stage">
                <span class="pipeline-step-badge">Stage 4 · Browser</span>
                <div class="pipeline-stage-title">3D + WebGPU Workers</div>
                <div class="pipeline-stage-body">Three.js WebGL2 renders the gorge; isolated Workers run <code class="inline-code">LFM3-1.7B</code> (WebGPU) and <code class="inline-code">Supertonic-TTS-2</code> (WASM default).</div>
              </div>
            </div>
            <div class="callout">
              <strong>AI Grounding Boundary (Honest Note):</strong> Tool calls return verified entries from these JSON bundles, and the UI flags or strips any unverified <code class="inline-code">[PMID:...]</code> emitted in prose. However, quantized 1.7B / 350M in-browser language models use unconstrained sampling and <strong>can still make factual mistakes in generated prose</strong>—always cross-check against the linked primary sources.
            </div>
          </section>

          <!-- 3D GEOMETRY -->
          <section class="sources-section glass-panel" id="geometry">
            <div class="sources-section-head">
              <h2 class="sources-section-title">
                <span class="material-symbols-outlined" aria-hidden="true">view_in_ar</span>
                3D Molecular Geometry &amp; Rendering Methods
              </h2>
              <span class="sources-section-num">Section 03</span>
            </div>
            <p>
              Generated from <strong><a class="ext-link" href="${escapeHtml(safeHttpUrl(metadata.rcsbUrl))}" target="_blank" rel="noopener noreferrer">RCSB PDB ${escapeHtml(metadata.pdbId)}</a></strong> (<em>${escapeHtml(metadata.title)}</em>, ${escapeHtml(metadata.method)}, <strong>${metadata.resolutionAngstrom.toFixed(2)} Å</strong>). ${escapeHtml(metadata.constructNote ?? '')} ${escapeHtml(metadata.dimerInterfaceNote ?? '')}
            </p>
            <div class="methods-grid">
              <div class="methods-card">
                <div class="methods-card-title">Origin, Loops &amp; Disordered Atoms</div>
                <ul class="methods-list">
                  <li><strong>Origin recentering:</strong> All coordinates are shifted by the <code class="inline-code">E20</code> centroid (<code class="inline-code">[${metadata.originOffset.map((n) => n.toFixed(2)).join(', ')}] Å</code>). Geometry metrics are computed in full float precision prior to 3-decimal serialization.</li>
                  <li><strong>AltLoc selection &amp; B-factors:</strong> Residues with alternate conformations (${metadata.altLocSelectedCountChainA ?? 0} in Chain A) select the <strong>highest-occupancy</strong> conformer (tie-break: lowest B-factor). Chain A mean protein B-factor = <strong>${metadata.meanProteinBFactor?.toFixed(2) ?? '—'} Å²</strong>; individual water B-factors &amp; occupancies are preserved.</li>
                  <li><strong>Water scope:</strong> ${escapeHtml(metadata.watersNote ?? 'Not specified')}</li>
                  <li><strong>Unmodeled residues (<code class="inline-code">REMARK 465</code>):</strong> Internal disordered loops break spline tubes whenever <code class="inline-code">Δresi ≠ 1</code> or Cα–Cα &gt; 4.5 Å and draw thin dashed gap connectors: ${metadata.missingLoops ? metadata.missingLoops.filter((l) => l.kind !== 'terminal').map((l) => `Chain ${l.chain} ${l.startResn}${l.startResi}–${l.endResn}${l.endResi}`).join(', ') : '—'}. Unmodeled N/C-termini (no gap connectors): ${metadata.missingLoops ? metadata.missingLoops.filter((l) => l.kind === 'terminal').map((l) => `Chain ${l.chain} ${l.startResn}${l.startResi}${l.endResi !== l.startResi ? `–${l.endResn}${l.endResi}` : ''}`).join(', ') : '—'}.</li>
                </ul>
              </div>
              <div class="methods-card">
                <div class="methods-card-title">PTMs, Bonds &amp; Stereochemistry</div>
                <ul class="methods-list">
                  <li><strong>Chain-separated atomic PTMs:</strong> Disulfides (${disulfidesA.length} Chain A, ${disulfidesB.length} Chain B) and <strong>7 resolved monosaccharides across 3 N-glycosylation sites</strong> (${glycansA.length} on Chain A Asn350; ${glycansB.length} on Chain B Asn265 &amp; Asn350) are rendered with their resolved heavy atoms (including <code class="inline-code">NAG</code> <code class="inline-code">C7=O7</code> double bonds) and <strong>${structure.glycanLinks?.length ?? 0} covalent PDB <code class="inline-code">LINK</code> bonds</strong> (3 <code class="inline-code">Asn.ND2–C1</code> + 4 glycosidic), gated to their parent chain so Chain B sugars appear only with the dimer layer.</li>
                  <li><strong>Typed coplanar bonds:</strong> Covalent cutoffs <code class="inline-code">1.92 Å</code> (C/N/O) and <code class="inline-code">2.05 Å</code> (S). Explicit bond orders: <code class="inline-code">2</code> for carbonyls (<code class="inline-code">C=O</code>), <code class="inline-code">1.5</code> (3-segment dashed <strong>in-plane</strong> rail) for aromatic rings AND both resonance-delocalized carboxylate C–O bonds (<code class="inline-code">Asp</code>/<code class="inline-code">Glu</code>). Sequential peptide bonds (<code class="inline-code">${structure.interResidueBonds?.length ?? 0}</code>) link adjacent key residues.</li>
                  <li><strong>Stereochemistry &amp; badges:</strong> Signed tetrahedral scalar triple product verifies <code class="inline-code">E20.C8</code> is genuinely <strong>(R)</strong> (${metadata.chiralityVerified ? 'verified' : 'unverified'}). Both <strong>C8 (R)</strong> and protonated <strong>N14⁺</strong> carry 3D badges.</li>
                </ul>
              </div>
              <div class="methods-card">
                <div class="methods-card-title">Schematic Guide &amp; NCS Cross-Check</div>
                <ul class="methods-list">
                  <li><strong>Schematic Gorge Guide:</strong> The translucent tunnel lofted along <code class="inline-code">gorgeAxis</code> is an <em>illustrative visual guide</em> along the active-site axis—not a CAVER/HOLE solvent-excluded molecular surface.</li>
                  <li><strong>Hydrogens unresolved:</strong> At ${metadata.resolutionAngstrom.toFixed(2)} Å X-ray resolution, hydrogens are absent; polar contacts report heavy-atom distances with explicit angle caveats where relevant.</li>
                  ${metadata.ncsCheck ? `<li><strong>Chain A vs. B NCS check:</strong> <code class="inline-code">Ser203.OG–His447.NE2</code> A=${metadata.ncsCheck.chainA_ser203_his447.toFixed(2)} Å vs B=${metadata.ncsCheck.chainB_ser203_his447.toFixed(2)} Å; <code class="inline-code">Phe295.N–O24</code> A=${metadata.ncsCheck.chainA_phe295_o24.toFixed(2)} Å vs B=${metadata.ncsCheck.chainB_phe295_o24.toFixed(2)} Å (confirming the flipped rotamer is not a single-chain artifact).</li>` : ''}
                </ul>
              </div>
            </div>

            <div class="callout">
              <strong>Sequence-Numbering Offset:</strong> ${escapeHtml(metadata.numberingNote)} Examples: ${escapeHtml(triadExamples)}.
            </div>

            <h3>All ${interactions.length} Computed Crystallographic Interactions (PDB ${escapeHtml(metadata.pdbId)})</h3>
            <p>
              Ring plane normals are computed via a true <strong>3×3 covariance matrix PCA eigensolver</strong> (symmetric Jacobi decomposition). In accordance with CSD/PLIP conventions, tryptophan π–π stacking evaluates the <strong>6-membered benzene sub-ring</strong> (reporting interplanar perpendicular distance, tilt angle, and lateral slip offset). Cation–π checks perpendicular height, lateral offset, and angle from the ring normal.
            </p>
            <div class="methods-table-wrap" tabindex="0" role="region" aria-labelledby="table-interactions-caption">
              <table class="methods-table">
                <caption id="table-interactions-caption" class="sr-only">Computed crystallographic interactions in PDB ${escapeHtml(metadata.pdbId)}</caption>
                <thead>
                  <tr>
                    <th scope="col">Type</th>
                    <th scope="col">From</th>
                    <th scope="col">To</th>
                    <th scope="col">Dist (Å)</th>
                    <th scope="col">Plane / Tilt / Slip</th>
                    <th scope="col">Structural Note</th>
                  </tr>
                </thead>
                <tbody>
                  ${interactions
                    .map((ix) => {
                      const badge = formatInteractionType(ix.type);
                      const parts: string[] = [];
                      if (ix.planeDistance !== undefined) parts.push(`${ix.planeDistance.toFixed(2)} Å`);
                      if (ix.tiltDeg !== undefined) parts.push(`${ix.tiltDeg.toFixed(1)}°`);
                      if (ix.angleDeg !== undefined) parts.push(`∠${ix.angleDeg.toFixed(1)}°`);
                      if (ix.lateralOffset !== undefined) parts.push(`slip ${ix.lateralOffset.toFixed(2)} Å`);
                      const planeInfo = parts.length > 0 ? parts.join(' / ') : '—';
                      return `
                        <tr>
                          <th scope="row"><span class="tag-pill ${badge.cls}">${escapeHtml(badge.label)}</span></th>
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
                <span class="material-symbols-outlined" aria-hidden="true">database</span>
                Scientific Databases &amp; Curation Criteria
              </h2>
              <span class="sources-section-num">Section 04</span>
            </div>

            <h3>PubChem Compound Records (Racemic <code class="inline-code">CID ${drug.pubchemCid}</code> &amp; (R)-Eutomer <code class="inline-code">CID ${drug.pubchemCidR ?? 1150567}</code>)</h3>
            <p>
              Physicochemical descriptors reflect the <strong>neutral free base</strong> from <a class="ext-link" href="https://pubchem.ncbi.nlm.nih.gov/compound/${drug.pubchemCid}" target="_blank" rel="noopener noreferrer">PubChem CID ${drug.pubchemCid}</a>; the verified <strong>(R)-donepezil</strong> isomeric SMILES and InChIKey are fetched directly from <a class="ext-link" href="https://pubchem.ncbi.nlm.nih.gov/compound/${drug.pubchemCidR ?? 1150567}" target="_blank" rel="noopener noreferrer">PubChem CID ${drug.pubchemCidR ?? 1150567}</a>.
            </p>
            <div class="kv-grid">
              <div class="kv-item"><span class="kv-label">Formula / Exact Mass</span><span class="kv-value">${escapeHtml(drug.formula)} · ${drug.exactMass.toFixed(4)} Da</span></div>
              <div class="kv-item"><span class="kv-label">Molecular Weight</span><span class="kv-value">${drug.molecularWeight.toFixed(2)} g/mol</span></div>
              <div class="kv-item"><span class="kv-label">Neutral XLogP3 / TPSA</span><span class="kv-value">${drug.xLogP.toFixed(1)} / ${drug.tpsa.toFixed(1)} Å²</span></div>
              <div class="kv-item"><span class="kv-label">Physiol. LogD₇.₄ / HBD</span><span class="kv-value">~${escapeHtml(drug.logD74Approx ?? '2.5–2.8')} · HBD ${drug.hbdPh74 ?? 1} (neutral ${drug.hbd})</span></div>
              <div class="kv-item"><span class="kv-label">pKa (Piperidine N14)</span><span class="kv-value">${drug.pKa.toFixed(1)} (~${drug.protonationPercentPh7425C ?? 96.9}% BH⁺ at pH 7.4, 25 °C)</span></div>
              <div class="kv-item"><span class="kv-label">Oral Ro5 / t½</span><span class="kv-value">${drug.lipinskiRo5Pass ? 'Pass (oral)' : 'Fail'} · ~${drug.halfLifeHours} h</span></div>
              <div class="kv-item" style="grid-column: 1 / -1;"><span class="kv-label">Verified (R)-Donepezil Isomeric SMILES (CID ${drug.pubchemCidR ?? 1150567})</span><span class="kv-value">${escapeHtml(drug.isomericSmilesR)}</span></div>
              <div class="kv-item"><span class="kv-label">(R)-Eutomer InChIKey (CID ${drug.pubchemCidR ?? 1150567})</span><span class="kv-value">${escapeHtml(drug.inChiKeyR ?? '—')}</span></div>
              <div class="kv-item"><span class="kv-label">Racemic InChIKey (CID ${drug.pubchemCid})</span><span class="kv-value">${escapeHtml(drug.inChiKey)}</span></div>
            </div>
            <p style="font-size:13px;"><strong>pKa, BBB &amp; Clinical PK:</strong> ${escapeHtml(drug.pKaSourceNote ?? '')} ${escapeHtml(drug.cnsMpoNote ?? '')} ${escapeHtml(drug.bbbNote)} ${escapeHtml(drug.pkNote ?? '')}</p>

            <h3>ChEMBL Bioactivity — Full Paginated, Strict <code class="inline-code">Homo sapiens</code> Filtering (${escapeHtml(bioactivity.chemblVersion ?? 'ChEMBL')})</h3>
            <p>
              Every molecule × target pair is fetched via <strong>explicit API target filtering</strong> (<code class="inline-code">target_chembl_id=CHEMBL220</code> / <code class="inline-code">CHEMBL1914</code>) with <strong>full pagination</strong> (<code class="inline-code">limit=1000</code> following <code class="inline-code">page_meta.next</code>), strict <code class="inline-code">target_organism == "Homo sapiens"</code> matching, <code class="inline-code">standard_relation == "="</code>, <code class="inline-code">nM</code> units, and deduplication of exact <code class="inline-code">(document, assay, type, value)</code> entries.
            </p>
            <div class="methods-table-wrap" tabindex="0" role="region" aria-labelledby="table-chembl-caption">
              <table class="methods-table">
                <caption id="table-chembl-caption" class="sr-only">Human ChEMBL bioactivity comparator summary</caption>
                <thead>
                  <tr>
                    <th scope="col">Drug</th>
                    <th scope="col">ChEMBL ID</th>
                    <th scope="col">Human AChE Median (n / IQR)</th>
                    <th scope="col">Human BChE Median (n / IQR)</th>
                    <th scope="col">Selectivity</th>
                    <th scope="col">Mechanism Class</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Donepezil</th>
                    <td class="mono">${escapeHtml(drug.chemblId)}</td>
                    <td class="mono">${fmtIc50(bioactivity.humanAcheMedianIc50Nm)} (n=${bioactivity.sampleCountAche})<br/><span style="color:var(--text-muted);font-size:10px;">IQR ${fmtIqr(bioactivity.humanAcheIqrNm)}</span></td>
                    <td class="mono">${fmtIc50(bioactivity.humanBcheMedianIc50Nm)} (n=${bioactivity.sampleCountBche})<br/><span style="color:var(--text-muted);font-size:10px;">IQR ${fmtIqr(bioactivity.humanBcheIqrNm)}</span></td>
                    <td class="mono">${fmtSelectivity(bioactivity.humanAcheMedianIc50Nm, bioactivity.humanBcheMedianIc50Nm)}</td>
                    <td class="note-col">Reversible mixed-type dual-site (racemic ± in ChEMBL)</td>
                  </tr>
                  ${drug.comparators
                    .map(
                      (c) => `
                        <tr>
                          <th scope="row">${escapeHtml(c.name)}${c.isCovalentTimeDependent ? ' *' : ''}</th>
                          <td class="mono">${escapeHtml(c.chemblId)}</td>
                          <td class="mono">${fmtIc50(c.humanAcheMedianIc50Nm)} (n=${c.humanAcheSampleCount})<br/><span style="color:var(--text-muted);font-size:10px;">IQR ${fmtIqr(c.humanAcheIqrNm)}</span></td>
                          <td class="mono">${fmtIc50(c.humanBcheMedianIc50Nm)} (n=${c.humanBcheSampleCount})<br/><span style="color:var(--text-muted);font-size:10px;">IQR ${fmtIqr(c.humanBcheIqrNm)}</span></td>
                          <td class="mono">${fmtSelectivity(c.humanAcheMedianIc50Nm, c.humanBcheMedianIc50Nm)}</td>
                          <td class="note-col">${escapeHtml(c.mechanismClass)}${c.covalentKineticsNote ? `<br/><span style="font-size:11px;color:var(--accent-warm);">${escapeHtml(c.covalentKineticsNote)}</span>` : ''}</td>
                        </tr>
                      `,
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
            <div class="callout warm">
              <strong>Statistical &amp; Mechanism Caveats:</strong> ${escapeHtml(bioactivity.covalentCaveat ?? '')} ${escapeHtml(bioactivity.dedupNote ?? '')}
            </div>
            <div class="callout">
              <strong>Structural Basis for Donepezil Selectivity:</strong> ${escapeHtml(bioactivity.bcheSelectivityBasis)}
            </div>

            <h3>Ensembl Genomics (<code class="inline-code">${escapeHtml(genomics.assembly)}</code>, ${escapeHtml(genomics.ensemblVersion ?? '')}) &amp; Alternative Splicing</h3>
            <div class="kv-grid">
              <div class="kv-item"><span class="kv-label">Gene / Locus</span><span class="kv-value">${escapeHtml(genomics.symbol)} · ${escapeHtml(genomics.locus)}</span></div>
              <div class="kv-item"><span class="kv-label">Ensembl canonical (AChE-T)</span><span class="kv-value">${escapeHtml(genomics.canonicalTranscript)}</span></div>
              <div class="kv-item"><span class="kv-label">UniProt / Length</span><span class="kv-value">${escapeHtml(genomics.uniprotId)} · ${genomics.proteinLengthAa} aa</span></div>
              <div class="kv-item"><span class="kv-label">Exons / Strand</span><span class="kv-value">${genomics.exonCount} (canonical) · strand ${genomics.strand > 0 ? '+' : '−'}</span></div>
            </div>
            <p style="font-size:13px;">${escapeHtml(genomics.exonCountNote ?? '')} ${escapeHtml(genomics.transcriptNote ?? '')}</p>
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
            <div class="callout warm">
              <strong>Bulk RNA Interpretation Caveat:</strong> ${escapeHtml(genomics.gtexCaveat ?? '')}
            </div>
            <div class="tpm-list">
              ${genomics.topTissues
                .map((t) => {
                  const pct = Math.max(2, (t.medianTpm / maxTpm) * 100);
                  return `
                    <div class="tpm-row">
                      <div class="tpm-name">
                        <span>${escapeHtml(t.name)}</span>
                        <span class="tpm-uberon">${escapeHtml(t.uberon)}${t.note ? ` · ${escapeHtml(t.note)}` : ''}</span>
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
                <span class="material-symbols-outlined" aria-hidden="true">memory</span>
                In-Browser WebGPU AI &amp; Neural Voice Methods
              </h2>
              <span class="sources-section-num">Section 05</span>
            </div>
            <p>
              All inference runs client-side with zero API keys. Guided tours and quick Q&amp;A work immediately from curated data via Instant Guide; WebGPU-capable browsers can optionally download quantized ONNX models cached locally via <code class="inline-code">@huggingface/transformers@^4.3.2</code>.
            </p>
            <div class="methods-table-wrap" tabindex="0" role="region" aria-labelledby="table-models-caption">
              <table class="methods-table">
                <caption id="table-models-caption" class="sr-only">In-browser WebGPU AI and neural voice models</caption>
                <thead>
                  <tr>
                    <th scope="col">Component</th>
                    <th scope="col">Model ID</th>
                    <th scope="col">Runtime / Precision</th>
                    <th scope="col">Details</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Primary Docent LLM</th>
                    <td class="mono">onnx-community/LFM3-1.7B-ONNX</td>
                    <td class="mono">WebGPU · q4f16</td>
                    <td class="note-col">~1.4 GB cached. Native XML <code class="inline-code">&lt;tool_call&gt;</code> parsing in <code class="inline-code">src/ai/lfmWorker.ts</code>. Up to 2 tool rounds + guaranteed final synthesis pass.</td>
                  </tr>
                  <tr>
                    <th scope="row">Compact LLM Fallback</th>
                    <td class="mono">onnx-community/LFM2.5-350M-ONNX</td>
                    <td class="mono">WebGPU · q4f16</td>
                    <td class="note-col">~0.35 GB for constrained laptops. Quote-aware balanced-paren parser handles <code class="inline-code">&lt;|tool_call_start|&gt;</code> arguments containing parentheses like <code class="inline-code">"(R)-donepezil"</code>.</td>
                  </tr>
                  <tr>
                    <th scope="row">Neural Voice TTS</th>
                    <td class="mono">onnx-community/Supertonic-TTS-2-ONNX</td>
                    <td class="mono">WASM default (opt-in WebGPU)</td>
                    <td class="note-col">~260 MB model + 51 KB speaker vectors (<code class="inline-code">F1–F3</code>, <code class="inline-code">M1–M3</code>). 44.1 kHz, 5 flow-matching steps in <code class="inline-code">src/voice/ttsWorker.ts</code>.</td>
                  </tr>
                  <tr>
                    <th scope="row">Instant Voice Fallback</th>
                    <td class="mono">Web Speech API (speechSynthesis)</td>
                    <td class="mono">Built-in OS Engine</td>
                    <td class="note-col">Zero download. Normalizes Å, π–π, IC50, and chemical terms via <code class="inline-code">formatForSpeech()</code>; prefers natural OS voices at <code class="inline-code">pitch: 1.0</code>.</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="methods-grid">
              <div class="methods-card">
                <div class="methods-card-title">Grounding &amp; Search Safeguards</div>
                <ul class="methods-list">
                  <li><strong>Verified PMID rendering:</strong> Both <code class="inline-code">client.ts</code> and <code class="inline-code">main.ts</code> check every emitted <code class="inline-code">PMID</code> against <code class="inline-code">literature.json</code>; unknown IDs display as non-clickable <code class="inline-code">[unverified ref]</code> tags instead of fake citation buttons.</li>
                  <li><strong>Strict literature search:</strong> Uses whole-word regex, exact residue matching (never substring <code class="inline-code">"his"</code> → <code class="inline-code">HIS447</code>), expanded stop words, minimum keyword score (<code class="inline-code">≥ 3</code>), and requires keyword matches before applying any <code class="inline-code">region_id</code> boost.</li>
                  <li><strong>Decode speed telemetry:</strong> Measures generated token count (<code class="inline-code">seqLen − promptLen</code>) divided by decode time after the first streamed token (excluding prompt prefill).</li>
                </ul>
              </div>
              <div class="methods-card">
                <div class="methods-card-title">WASM Threading &amp; Memory Notes</div>
                <ul class="methods-list">
                  <li><strong>Why WASM default for TTS?</strong> Running <code class="inline-code">LFM3-1.7B</code> and <code class="inline-code">Supertonic-TTS-2</code> simultaneously on WebGPU can exhaust laptop VRAM; defaulting TTS to WASM avoids OOM crashes while keeping WebGPU opt-in.</li>
                  <li><strong>COOP/COEP threading reality:</strong> Multi-threaded WASM requires <code class="inline-code">SharedArrayBuffer</code> via host-page COOP/COEP headers. Standard GitHub Pages does not send those headers, so both workers explicitly force single-threaded WASM (<code class="inline-code">numThreads = 1</code>) when <code class="inline-code">!self.crossOriginIsolated</code>.</li>
                  <li><strong>Version-matched CDN WASM:</strong> Workers rely on <code class="inline-code">@huggingface/transformers</code>' built-in object CDN configuration (keeping browser WASM caching intact). Note Vite still emits a fallback 26 MB <code class="inline-code">.wasm</code> asset in <code class="inline-code">dist/assets/</code> due to static URL tracing inside <code class="inline-code">onnxruntime-web</code>.</li>
                </ul>
              </div>
            </div>
          </section>

          <!-- LITERATURE -->
          <section class="sources-section glass-panel" id="literature">
            <div class="sources-section-head">
              <h2 class="sources-section-title">
                <span class="material-symbols-outlined" aria-hidden="true">menu_book</span>
                Verified Literature Bibliography (${literature.length} Papers)
              </h2>
              <span class="sources-section-num">Section 06</span>
            </div>
            <p>
              Bibliographic metadata and MeSH terms come from PubMed / NCBI E-utilities XML. Each paper is tagged with its exact <strong>species</strong> and <strong>study type</strong> to avoid silent cross-species (e.g., <em>Torpedo californica</em> or <em>Mus musculus</em>) or method conflations. Summaries are concise original text—no copyrighted publisher abstracts are redistributed.
            </p>
            <div class="bib-grid">
              ${literature
                .map(
                  (p) => `
                    <article class="bib-card">
                      <div class="bib-title">${escapeHtml(p.title)}</div>
                      <div class="bib-meta">${escapeHtml(p.authors)} · ${escapeHtml(p.journal)} (${escapeHtml(p.year)}) · PMID:${escapeHtml(p.pmid)}</div>
                      <div class="bib-takeaway">${escapeHtml(p.keyTakeaway)}</div>
                      <div style="font-size:12px;color:var(--text-muted);line-height:1.45;">${escapeHtml(p.summary)}</div>
                      <div class="bib-footer">
                        <div class="bib-tags">
                          ${p.species ? `<span class="tag-pill warm">${escapeHtml(p.species)}</span>` : ''}
                          ${p.studyType ? `<span class="tag-pill water">${escapeHtml(p.studyType)}</span>` : ''}
                          ${p.linkedRegions.map((r) => `<span class="tag-pill primary">${escapeHtml(r.replace(/_/g, ' '))}</span>`).join('')}
                          ${p.linkedResidues.slice(0, 4).map((res) => `<span class="tag-pill">${escapeHtml(res)}</span>`).join('')}
                        </div>
                        <div class="bib-links">
                          <a class="ext-link" href="${escapeHtml(safeHttpUrl(p.url))}" target="_blank" rel="noopener noreferrer">PubMed ↗</a>
                          ${p.doi ? `<a class="ext-link" href="https://doi.org/${encodeURIComponent(p.doi)}" target="_blank" rel="noopener noreferrer">DOI ↗</a>` : ''}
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
                <span class="material-symbols-outlined" aria-hidden="true">terminal</span>
                Reproducibility, Tests &amp; Licenses
              </h2>
              <span class="sources-section-num">Section 07</span>
            </div>
            <p>
              Repository source code is released under the <strong>MIT License</strong> at <a class="ext-link" href="https://github.com/J-Rebs/ache-gorge-atlas" target="_blank" rel="noopener noreferrer">J-Rebs/ache-gorge-atlas ↗</a>. Reproduce the entire pipeline from scratch on any fresh clone with Python 3 and Node 22:
            </p>
            <pre class="code-block" tabindex="0" role="region" aria-label="Reproducibility commands"><code>git clone https://github.com/J-Rebs/ache-gorge-atlas.git
cd ache-gorge-atlas
python3 scripts/fetch_raw_data.py       # downloads full paginated APIs + SHA-256 manifest
python3 scripts/build_science_bundle.py # compiles public/data/{ache_4ey7,science_telemetry,literature,provenance}.json
python3 -m unittest scripts/test_science_bundle.py

npm install
npm test        # parser, adversarial searchLiterature, speech formatter &amp; JSON integrity tests
npm run build   # strict TypeScript check + multi-page Vite build
npm run preview # serves dist/ at http://localhost:4173</code></pre>

            <h3>Database &amp; Model Licenses</h3>
            <div class="license-grid">
              ${attributions
                .map(
                  (a) => `
                    <div class="license-card">
                      <a class="ext-link" style="width:fit-content;" href="${escapeHtml(safeHttpUrl(a.url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(a.name)} ↗</a>
                      <span class="license-note">${escapeHtml(a.license ?? 'Database attribution & usage policy.')}</span>
                    </div>
                  `,
                )
                .join('')}
              <div class="license-card">
                <a class="ext-link" style="width:fit-content;" href="https://huggingface.co/onnx-community/LFM3-1.7B-ONNX" target="_blank" rel="noopener noreferrer">Liquid AI LFM3-1.7B-ONNX ↗</a>
                <span class="license-note">LFM Open License v1.0 (free for research/non-commercial &amp; companies under \$10M annual revenue; verify current terms on model card).</span>
              </div>
              <div class="license-card">
                <a class="ext-link" style="width:fit-content;" href="https://huggingface.co/onnx-community/LFM2.5-350M-ONNX" target="_blank" rel="noopener noreferrer">Liquid AI LFM2.5-350M-ONNX ↗</a>
                <span class="license-note">LFM Open License v1.0 (compact fallback model; verify current terms on model card).</span>
              </div>
              <div class="license-card">
                <a class="ext-link" style="width:fit-content;" href="https://huggingface.co/onnx-community/Supertonic-TTS-2-ONNX" target="_blank" rel="noopener noreferrer">Supertone Supertonic-TTS-2-ONNX ↗</a>
                <span class="license-note">BigScience Open RAIL-M license (includes use-based restrictions; verify current terms on model card).</span>
              </div>
            </div>
          </section>
          </main>

          <footer class="sources-footer glass-panel">
            <span>AChE Gorge Atlas · MIT-licensed experimental prototype built with Three.js, Vite &amp; Liquid AI LFM3.</span>
            <div style="display:flex;gap:14px;flex-wrap:wrap;">
              <a class="ext-link" href="./index.html">← 3D Atlas</a>
              <a class="ext-link" href="https://github.com/J-Rebs/ache-gorge-atlas" target="_blank" rel="noopener noreferrer">GitHub Repo ↗</a>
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
          <main id="sources-main">
            <div class="glass-panel sources-status-box">
              <span class="material-symbols-outlined" aria-hidden="true" style="font-size:28px;color:var(--accent-warm);">error</span>
              <div style="font-family:var(--font-display);font-size:18px;font-weight:600;">Could not load data bundles</div>
              <div style="font-size:13px;color:var(--text-secondary);max-width:48ch;">${escapeHtml(err instanceof Error ? err.message : String(err))}</div>
              <a class="icon-btn primary" href="./index.html" style="margin-top:6px;">Back to 3D Atlas</a>
            </div>
          </main>
        </div>
      `;
      bindThemeButtons();
    });
}

init();
