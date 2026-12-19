import './styles/theme.css';
import { AcheScene } from './scene/AcheScene.ts';
import { LfmClient } from './ai/client.ts';
import {
  EXPLORE_STARTER_PROMPTS,
  LAB_STARTER_PROMPTS,
  MODEL_PRESETS,
  PLAIN_REGION_STORY,
  searchLiterature,
} from './ai/tools.ts';
import {
  NEURAL_VOICES,
  VoiceController,
  type NeuralVoiceId,
  type NeuralVoiceStatus,
} from './voice/speech.ts';
import type {
  AcheStructureData,
  ChatMessage,
  ColorMode,
  DocentMode,
  GenerationStats,
  LiteraturePaper,
  ModelStatus,
  SceneLayersState,
  SceneSelection,
  ScienceTelemetryData,
  ThemeFamily,
  ThemeKey,
  ToolCallEvent,
} from './types.ts';

type DockTab = 'interactions' | 'chemistry' | 'genomics' | 'literature';
type MobileSheet = 'none' | 'docent' | 'stops' | 'data';

interface AppState {
  themeFamily: ThemeFamily;
  colorMode: ColorMode;
  docentMode: DocentMode;
  activeRegionId: string;
  selection: SceneSelection | null;
  layers: SceneLayersState;
  autoRotate: boolean;
  dockTab: DockTab;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  dockCollapsed: boolean;
  mobileSheet: MobileSheet;
  storyPlaying: boolean;
  highlightedPmids: Set<string>;
  // Voice state
  voiceEnabled: boolean;
  neuralVoiceId: NeuralVoiceId;
  neuralStatus: NeuralVoiceStatus;
  neuralDevice: string;
  neuralProgress: number;
  neuralDetail: string;
  neuralError: string;
  isSpeaking: boolean;
  isListening: boolean;
  // LFM3 state
  modelId: string;
  modelStatus: ModelStatus;
  modelProgress: number;
  modelDetail: string;
  adapterName: string;
  modelError: string;
  lastStats: GenerationStats | null;
  enableThinking: boolean;
  messages: ChatMessage[];
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderMessageText(text: string, mode: DocentMode): string {
  let s = text;
  if (mode === 'explore') {
    // Keep Explore prose super clean — PMIDs live in the collapsible Sources drawer!
    s = s.replace(/\s*\[?\bPMID[:\s]*[0-9]{6,9}\b\]?/gi, '');
  }
  const safe = escapeHtml(s);
  const withBold = safe.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  if (mode === 'explore') return withBold;
  return withBold.replace(
    /\[?PMID[:\s]*([0-9]{6,9})\]?/gi,
    (_m, pmid: string) => `<button type="button" class="pmid-inline" data-pmid="${pmid}">PMID:${pmid}</button>`,
  );
}

async function boot(): Promise<void> {
  const app = document.getElementById('app')!;
  app.innerHTML = `
    <div class="loading-splash">
      <div class="wordmark-tiles">
        <span class="wordmark-tile">A</span>
        <span class="wordmark-tile">C</span>
        <span class="wordmark-tile">H</span>
        <span class="wordmark-tile">E</span>
      </div>
      <div class="brand-sub">Loading 4EY7 Structure &amp; Science Telemetry…</div>
    </div>
  `;

  const [structureRes, telemetryRes, literatureRes] = await Promise.all([
    fetch('./data/ache_4ey7.json'),
    fetch('./data/science_telemetry.json'),
    fetch('./data/literature.json'),
  ]);

  if (!structureRes.ok || !telemetryRes.ok || !literatureRes.ok) {
    app.innerHTML = `<div class="loading-splash"><h2>Failed to load static science bundles</h2><p>Ensure <code>public/data/*.json</code> are built and served.</p></div>`;
    return;
  }

  const structure: AcheStructureData = await structureRes.json();
  const telemetry: ScienceTelemetryData = await telemetryRes.json();
  const literature: LiteraturePaper[] = await literatureRes.json();

  const savedTheme = (localStorage.getItem('ache-theme') as ThemeKey | null) ?? 'verde-light';
  const [initFamily, initMode] = savedTheme.split('-') as [ThemeFamily, ColorMode];
  const savedVoiceId = (localStorage.getItem('ache-neural-voice-id') as NeuralVoiceId | null) ?? 'F2';
  const validVoiceId: NeuralVoiceId = NEURAL_VOICES.some((v) => v.id === savedVoiceId) ? savedVoiceId : 'F2';
  const savedVoiceEnabled = localStorage.getItem('ache-voice-enabled') !== 'false';

  const state: AppState = {
    themeFamily: initFamily === 'azulejo' ? 'azulejo' : 'verde',
    colorMode: initMode === 'dark' ? 'dark' : 'light',
    docentMode: 'explore',
    activeRegionId: structure.regions[0].id,
    selection: null,
    layers: {
      showLigand: true,
      showWaters: true,
      showInteractions: true,
      showGorgeSurface: true,
      showLabels: true,
      showBackbone: true,
    },
    autoRotate: false,
    dockTab: 'interactions',
    leftCollapsed: false,
    rightCollapsed: false,
    dockCollapsed: true, // Start collapsed so the 3D scene breathes!
    mobileSheet: 'none',
    storyPlaying: false,
    highlightedPmids: new Set(),
    voiceEnabled: savedVoiceEnabled,
    neuralVoiceId: validVoiceId,
    neuralStatus: 'idle',
    neuralDevice: '',
    neuralProgress: 0,
    neuralDetail: '',
    neuralError: '',
    isSpeaking: false,
    isListening: false,
    modelId: MODEL_PRESETS[0].id,
    modelStatus: 'idle',
    modelProgress: 0,
    modelDetail: '',
    adapterName: '',
    modelError: '',
    lastStats: null,
    enableThinking: false,
    messages: [
      {
        id: 'welcome',
        role: 'assistant',
        content:
          "Welcome to **AChE Gorge Atlas**. You're orbiting a real crystal structure of human **acetylcholinesterase** with the Alzheimer's drug **donepezil** bound inside its 20 Å canyon. Hit **Story** for a guided audio walk-through, click **Load Neural Voice** for natural 44 kHz studio speech, or click **Load AI** to run **LFM3-1.7B** locally on your GPU.",
        sources: literature.slice(0, 2),
        stats: { modelLabel: 'Instant Guide', source: 'instant' },
      },
    ],
  };

  const currentTheme = (): ThemeKey => `${state.themeFamily}-${state.colorMode}`;
  document.documentElement.setAttribute('data-theme', currentTheme());

  let storyTimer: number | null = null;
  let activeVoiceStreamText = '';

  const voice = new VoiceController({
    neuralVoiceId: state.neuralVoiceId,
    enabled: state.voiceEnabled,
    onSpeakingChange: (speaking) => {
      state.isSpeaking = speaking;
      renderDocentHeader();
      renderVoiceBar();
      renderTopBar();
    },
    onListeningChange: (listening) => {
      state.isListening = listening;
      renderDocentHeader();
      renderTalkButton();
    },
    onNeuralStatusChange: (info) => {
      state.neuralStatus = info.status;
      if (info.device) state.neuralDevice = info.device.toUpperCase();
      if (info.progress !== undefined) state.neuralProgress = info.progress;
      if (info.detail !== undefined) state.neuralDetail = info.detail;
      if (info.error) state.neuralError = info.error;
      renderVoiceBar();
    },
  });

  // Render persistent shell
  app.innerHTML = `
    <div class="atlas-shell" id="atlas-shell" data-mobile-sheet="none">
      <div class="scene-stage" id="scene-stage"></div>
      <div class="scene-labels" id="scene-labels"></div>
      <div class="hover-tooltip" id="hover-tooltip" hidden></div>
      <div class="selection-popover glass-panel" id="selection-popover" hidden></div>

      <header class="top-bar glass-panel" id="top-bar"></header>
      <aside class="left-rail" id="left-rail"></aside>
      <div class="story-stepper glass-panel" id="story-stepper"></div>
      <section class="bottom-dock glass-panel collapsed" id="bottom-dock"></section>
      <aside class="docent-drawer glass-panel" id="docent-drawer"></aside>
      <nav class="mobile-nav glass-panel" id="mobile-nav"></nav>
    </div>
  `;

  const shellEl = document.getElementById('atlas-shell')!;
  const stageEl = document.getElementById('scene-stage')!;
  const labelLayer = document.getElementById('scene-labels')!;
  const tooltipEl = document.getElementById('hover-tooltip')!;
  const popoverEl = document.getElementById('selection-popover')!;
  const topBarEl = document.getElementById('top-bar')!;
  const leftRailEl = document.getElementById('left-rail')!;
  const stepperEl = document.getElementById('story-stepper')!;
  const bottomDockEl = document.getElementById('bottom-dock')!;
  const docentDrawerEl = document.getElementById('docent-drawer')!;
  const mobileNavEl = document.getElementById('mobile-nav')!;

  const scene = new AcheScene(stageEl, labelLayer, structure, currentTheme(), {
    onSelect: (sel) => {
      state.selection = sel;
      renderSelectionPopover();
      if (!state.dockCollapsed && state.dockTab === 'interactions') {
        renderBottomDock();
      }
    },
    onHover: (sel, x, y) => {
      if (!sel || window.matchMedia('(max-width: 820px)').matches) {
        tooltipEl.hidden = true;
        return;
      }
      tooltipEl.hidden = false;
      tooltipEl.style.left = `${Math.min(x + 14, window.innerWidth - 260)}px`;
      tooltipEl.style.top = `${Math.max(12, y - 14)}px`;
      tooltipEl.innerHTML = `
        <div><span class="hover-tooltip-title">${escapeHtml(sel.title)}</span><span class="hover-tooltip-badge">${escapeHtml(sel.badge)}</span></div>
        <div style="font-size:11px;color:var(--text-secondary);margin-top:2px;">Click to inspect &amp; ask</div>
      `;
    },
  });

  function stopStory(): void {
    state.storyPlaying = false;
    if (storyTimer !== null) {
      window.clearTimeout(storyTimer);
      storyTimer = null;
    }
    voice.stopSpeaking();
    renderStepper();
  }

  function advanceStoryStop(idx: number): void {
    if (!state.storyPlaying) return;
    if (idx >= structure.regions.length) {
      state.storyPlaying = false;
      renderStepper();
      return;
    }
    const region = structure.regions[idx];
    goToRegion(region.id);
    const story = PLAIN_REGION_STORY[region.id];
    const line = state.docentMode === 'explore' && story ? story.narration : region.summary;
    const onFinished = () => {
      if (!state.storyPlaying) return;
      storyTimer = window.setTimeout(() => advanceStoryStop(idx + 1), 650);
    };
    if (state.voiceEnabled && voice.isTtsSupported()) {
      voice.speakImmediate(line, onFinished);
    } else {
      storyTimer = window.setTimeout(onFinished, 4200);
    }
  }

  function toggleStory(): void {
    if (state.storyPlaying) {
      stopStory();
      return;
    }
    state.storyPlaying = true;
    const curIdx = Math.max(0, structure.regions.findIndex((r) => r.id === state.activeRegionId));
    renderStepper();
    advanceStoryStop(curIdx);
  }

  function goToRegion(regionId: string): void {
    state.activeRegionId = regionId;
    state.selection = null;
    scene.focusRegion(regionId);
    renderSelectionPopover();
    renderLeftRail();
    renderStepper();
    if (!state.dockCollapsed) renderBottomDock();
  }

  // LFM3 WebGPU Client
  const lfm = new LfmClient(structure, telemetry, literature, {
    onStatus: (status, info) => {
      state.modelStatus = status;
      if (info?.progress !== undefined) state.modelProgress = info.progress;
      if (info?.detail !== undefined) state.modelDetail = info.detail;
      if (info?.adapterName) state.adapterName = info.adapterName;
      if (info?.error) state.modelError = info.error;
      if (status === 'ready') {
        state.modelError = '';
        state.modelProgress = 100;
      }
      renderTopBar();
      renderDocentHeader();
      renderModelStatusCard();
      renderTalkButton();
    },
    onStream: (text, { inToolCall, inThinking, tokPerSec }) => {
      const last = state.messages[state.messages.length - 1];
      if (!last || !last.streaming) return;
      last.content = text;
      const tps = tokPerSec ? ` · ${tokPerSec.toFixed(1)} tok/s` : '';
      if (inToolCall) {
        state.modelDetail = `Calling 3D / PubMed tool…${tps}`;
      } else if (inThinking) {
        state.modelDetail = `Thinking…${tps}`;
      } else {
        state.modelDetail = `Streaming${tps}`;
        // Stream complete sentences directly to TTS so voice responds super fast!
        if (state.voiceEnabled && text.length > activeVoiceStreamText.length) {
          activeVoiceStreamText = text;
          voice.feedStreamingText(text);
        }
      }
      updateStreamingBubble();
    },
    onToolEvent: (ev) => {
      const last = state.messages[state.messages.length - 1];
      if (last && last.streaming) {
        last.tools = [...(last.tools ?? []), ev];
      }
      updateStreamingBubble();
    },
    onDone: ({ content, thinking, pmids, sources, stats }) => {
      const last = state.messages[state.messages.length - 1];
      if (last && last.streaming) {
        last.streaming = false;
        last.content = content || 'Done! Take a look at the updated 3D view.';
        last.thinking = thinking || undefined;
        last.pmids = pmids;
        last.sources = sources;
        last.stats = stats;
      }
      state.lastStats = stats;
      state.modelDetail = '';
      if (state.voiceEnabled && content) {
        voice.flushStreamingText(content);
      }
      if (pmids.length > 0) {
        pmids.forEach((id) => state.highlightedPmids.add(id));
        if (!state.dockCollapsed) renderBottomDock();
      }
      renderModelStatusCard();
      renderChatMessages();
    },
    onError: (err) => {
      const last = state.messages[state.messages.length - 1];
      if (last && last.streaming) {
        last.streaming = false;
        last.content = `Inference error: ${err}`;
      } else {
        state.messages.push({ id: `err_${Date.now()}`, role: 'assistant', content: `Inference error: ${err}` });
      }
      state.modelDetail = '';
      renderChatMessages();
    },
    onFocusRegion: (regionId) => {
      const ok = scene.focusRegion(regionId);
      if (ok) {
        state.activeRegionId = regionId;
        state.selection = null;
        renderSelectionPopover();
        renderLeftRail();
        renderStepper();
        if (!state.dockCollapsed) renderBottomDock();
      }
      return ok;
    },
    onHighlightResidues: (residues) => {
      scene.highlightResidues(residues);
    },
    onSetLayers: (partial) => {
      state.layers = { ...state.layers, ...partial };
      scene.setLayers(partial);
      renderLeftRail();
    },
    onLiteratureHit: (papers) => {
      state.highlightedPmids = new Set(papers.map((p) => p.pmid));
      if (!state.dockCollapsed) {
        state.dockTab = 'literature';
        renderBottomDock();
      }
    },
  });

  function applyTheme(family: ThemeFamily, mode: ColorMode): void {
    state.themeFamily = family;
    state.colorMode = mode;
    const key = currentTheme();
    document.documentElement.setAttribute('data-theme', key);
    localStorage.setItem('ache-theme', key);
    scene.applyTheme(key);
    renderTopBar();
  }

  function setMobileSheet(sheet: MobileSheet): void {
    state.mobileSheet = state.mobileSheet === sheet ? 'none' : sheet;
    shellEl.setAttribute('data-mobile-sheet', state.mobileSheet);
    renderMobileNav();
  }

  function renderTopBar(): void {
    const preset = MODEL_PRESETS.find((p) => p.id === state.modelId) ?? MODEL_PRESETS[0];
    const dotClass =
      state.modelStatus === 'ready'
        ? 'ready'
        : state.modelStatus === 'downloading' || state.modelStatus === 'generating'
          ? 'busy'
          : state.modelStatus === 'error' || state.modelStatus === 'unsupported'
            ? 'error'
            : '';

    const statusText =
      state.modelStatus === 'ready'
        ? `${preset.shortLabel} · Live`
        : state.modelStatus === 'downloading'
          ? `Loading ${state.modelProgress}%`
          : state.modelStatus === 'generating'
            ? `${preset.shortLabel} · Thinking`
            : state.isSpeaking
              ? 'Speaking'
              : state.modelStatus === 'unsupported'
                ? 'No WebGPU'
                : state.modelStatus === 'error'
                  ? 'Model Error'
                  : 'Instant Guide';

    topBarEl.innerHTML = `
      <div class="top-bar-inner">
        <div class="brand-group">
          <div class="wordmark-tiles" aria-label="AChE">
            <span class="wordmark-tile">A</span>
            <span class="wordmark-tile">C</span>
            <span class="wordmark-tile">H</span>
            <span class="wordmark-tile">E</span>
          </div>
          <div style="min-width:0;">
            <h1 class="brand-title">Gorge Atlas</h1>
            <div class="brand-sub">PDB ${structure.metadata.pdbId} · ${structure.metadata.resolutionAngstrom.toFixed(2)} Å · Human AChE &amp; Donepezil</div>
          </div>
        </div>

        <div class="top-controls">
          <span class="pill-badge ${state.modelStatus === 'ready' ? 'live' : ''}">
            <span class="status-dot ${dotClass}"></span>
            <span>${escapeHtml(statusText)}</span>
          </span>

          <button type="button" class="icon-btn" id="btn-theme-family" title="Switch Verde Glass / Azulejo theme">
            <span class="material-symbols-outlined">palette</span>
            <span class="hide-mobile">${state.themeFamily === 'verde' ? 'Verde Glass' : 'Azulejo'}</span>
          </button>

          <button type="button" class="icon-btn" id="btn-color-mode" aria-label="Toggle light/dark mode">
            <span class="material-symbols-outlined">${state.colorMode === 'dark' ? 'light_mode' : 'dark_mode'}</span>
          </button>
        </div>
      </div>
      <div class="tile-strip"></div>
    `;

    document.getElementById('btn-theme-family')?.addEventListener('click', () => {
      applyTheme(state.themeFamily === 'verde' ? 'azulejo' : 'verde', state.colorMode);
    });
    document.getElementById('btn-color-mode')?.addEventListener('click', () => {
      applyTheme(state.themeFamily, state.colorMode === 'light' ? 'dark' : 'light');
    });
  }

  function renderSelectionPopover(): void {
    const sel = state.selection;
    if (!sel) {
      popoverEl.hidden = true;
      return;
    }
    popoverEl.hidden = false;
    popoverEl.innerHTML = `
      <div class="selection-popover-top">
        <div>
          <strong style="font-family:var(--font-display);font-size:14.5px;">${escapeHtml(sel.title)}</strong>
          <span class="depth-pill" style="margin-left:6px;">${escapeHtml(sel.badge)}</span>
        </div>
        <button type="button" class="panel-collapse-btn" id="btn-close-sel" aria-label="Close selection">
          <span class="material-symbols-outlined">close</span>
        </button>
      </div>
      <div style="font-size:11.5px;color:var(--text-secondary);line-height:1.4;">${escapeHtml(sel.note)}</div>
      <div style="display:flex;gap:6px;">
        <button type="button" class="icon-btn primary" id="btn-ask-sel" style="height:28px;font-size:11.5px;">
          <span class="material-symbols-outlined" style="font-size:15px;">forum</span>
          <span>Ask Docent</span>
        </button>
      </div>
    `;

    document.getElementById('btn-close-sel')?.addEventListener('click', () => {
      state.selection = null;
      renderSelectionPopover();
    });
    document.getElementById('btn-ask-sel')?.addEventListener('click', () => {
      const prompt =
        state.docentMode === 'explore'
          ? `Tell me about ${sel.title} in plain English!`
          : `Explain the structural role and interactions of ${sel.title}.`;
      state.selection = null;
      renderSelectionPopover();
      state.rightCollapsed = false;
      docentDrawerEl.classList.remove('collapsed');
      bottomDockEl.classList.remove('right-collapsed');
      if (window.matchMedia('(max-width: 820px)').matches) {
        state.mobileSheet = 'docent';
        shellEl.setAttribute('data-mobile-sheet', 'docent');
        renderMobileNav();
      }
      submitPrompt(prompt);
    });
  }

  function renderStepper(): void {
    const idx = Math.max(0, structure.regions.findIndex((r) => r.id === state.activeRegionId));
    const region = structure.regions[idx];
    const story = PLAIN_REGION_STORY[region.id];
    const title = state.docentMode === 'explore' && story ? story.friendlyTitle : region.title;

    stepperEl.innerHTML = `
      <button type="button" class="stepper-btn" id="btn-step-prev" aria-label="Previous stop">
        <span class="material-symbols-outlined">chevron_left</span>
      </button>
      <div class="stepper-info">
        <span class="stepper-step">Stop ${idx + 1} / ${structure.regions.length} · ${escapeHtml(region.depthAngstrom)}</span>
        <span class="stepper-title">${escapeHtml(title)}</span>
      </div>
      <button type="button" class="stepper-btn" id="btn-step-next" aria-label="Next stop">
        <span class="material-symbols-outlined">chevron_right</span>
      </button>
      <button type="button" class="stepper-btn play ${state.storyPlaying ? 'playing' : ''}" id="btn-play-story">
        <span class="material-symbols-outlined" style="font-size:16px;">${state.storyPlaying ? 'stop' : 'play_arrow'}</span>
        <span>${state.storyPlaying ? 'Stop' : 'Story'}</span>
      </button>
      <div class="stepper-divider stepper-camera-tools"></div>
      <button type="button" class="stepper-btn stepper-camera-tools" id="btn-zoom-out" title="Zoom out" aria-label="Zoom out">
        <span class="material-symbols-outlined" style="font-size:16px;">remove</span>
      </button>
      <button type="button" class="stepper-btn stepper-camera-tools" id="btn-zoom-in" title="Zoom in" aria-label="Zoom in">
        <span class="material-symbols-outlined" style="font-size:16px;">add</span>
      </button>
      <button type="button" class="stepper-btn stepper-camera-tools ${state.autoRotate ? 'on' : ''}" id="btn-autorotate" title="Toggle auto-rotate" aria-label="Toggle auto-rotate">
        <span class="material-symbols-outlined" style="font-size:16px;">360</span>
      </button>
      <button type="button" class="stepper-btn stepper-camera-tools" id="btn-cam-reset" title="Reset camera" aria-label="Reset camera">
        <span class="material-symbols-outlined" style="font-size:16px;">center_focus_strong</span>
      </button>
    `;

    document.getElementById('btn-step-prev')?.addEventListener('click', () => {
      stopStory();
      const prev = (idx - 1 + structure.regions.length) % structure.regions.length;
      goToRegion(structure.regions[prev].id);
    });
    document.getElementById('btn-step-next')?.addEventListener('click', () => {
      stopStory();
      const next = (idx + 1) % structure.regions.length;
      goToRegion(structure.regions[next].id);
    });
    document.getElementById('btn-play-story')?.addEventListener('click', toggleStory);
    document.getElementById('btn-zoom-in')?.addEventListener('click', () => scene.zoomBy(0.76));
    document.getElementById('btn-zoom-out')?.addEventListener('click', () => scene.zoomBy(1.3));
    document.getElementById('btn-autorotate')?.addEventListener('click', () => {
      state.autoRotate = !state.autoRotate;
      scene.setAutoRotate(state.autoRotate);
      renderStepper();
    });
    document.getElementById('btn-cam-reset')?.addEventListener('click', () => {
      stopStory();
      goToRegion('overview');
    });
  }

  function renderLeftRail(): void {
    leftRailEl.classList.toggle('collapsed', state.leftCollapsed);
    bottomDockEl.classList.toggle('left-collapsed', state.leftCollapsed);

    leftRailEl.innerHTML = `
      <div class="rail-card glass-panel">
        <div class="panel-header">
          <span class="panel-title">${state.docentMode === 'explore' ? 'Canyon Stops' : 'Gorge Descent · 20 Å'}</span>
          <button type="button" class="panel-collapse-btn" id="btn-toggle-left" aria-label="Toggle stops rail">
            <span class="material-symbols-outlined">${state.leftCollapsed ? 'chevron_right' : 'chevron_left'}</span>
          </button>
        </div>
        <div class="rail-body">
          <div class="chapter-list">
            ${structure.regions
              .map((r) => {
                const story = PLAIN_REGION_STORY[r.id];
                const title = state.docentMode === 'explore' && story ? story.friendlyTitle : r.title;
                const sub = state.docentMode === 'explore' && story ? story.friendlyTagline : r.subtitle;
                return `
                  <button type="button" class="chapter-btn ${state.activeRegionId === r.id ? 'active' : ''}" data-region="${r.id}">
                    <div>
                      <div class="chapter-name">${escapeHtml(title)}</div>
                      <div class="chapter-sub">${escapeHtml(sub)}</div>
                    </div>
                    <span class="depth-pill">${escapeHtml(r.depthAngstrom)}</span>
                  </button>
                `;
              })
              .join('')}
          </div>

          <div>
            <div class="panel-title" style="margin-bottom:6px;">Scene Layers</div>
            <div class="layer-grid">
              <button type="button" class="layer-toggle ${state.layers.showLigand ? 'on' : ''}" data-layer="showLigand">Donepezil</button>
              <button type="button" class="layer-toggle ${state.layers.showWaters ? 'on' : ''}" data-layer="showWaters">Waters</button>
              <button type="button" class="layer-toggle ${state.layers.showInteractions ? 'on' : ''}" data-layer="showInteractions">Contacts</button>
              <button type="button" class="layer-toggle ${state.layers.showGorgeSurface ? 'on' : ''}" data-layer="showGorgeSurface">Gorge Mesh</button>
              <button type="button" class="layer-toggle ${state.layers.showBackbone ? 'on' : ''}" data-layer="showBackbone">Ribbon</button>
              <button type="button" class="layer-toggle ${state.layers.showLabels ? 'on' : ''}" data-layer="showLabels">Labels</button>
            </div>
            <button type="button" class="icon-btn" id="btn-reset-view" style="width:100%;margin-top:8px;">
              <span class="material-symbols-outlined">restart_alt</span>
              <span>Reset Camera</span>
            </button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-toggle-left')?.addEventListener('click', () => {
      if (window.matchMedia('(max-width: 820px)').matches) {
        setMobileSheet('none');
        return;
      }
      state.leftCollapsed = !state.leftCollapsed;
      renderLeftRail();
    });

    leftRailEl.querySelectorAll<HTMLButtonElement>('[data-region]').forEach((btn) => {
      btn.addEventListener('click', () => {
        stopStory();
        goToRegion(btn.dataset.region!);
        if (window.matchMedia('(max-width: 820px)').matches) {
          setMobileSheet('none');
        }
      });
    });

    leftRailEl.querySelectorAll<HTMLButtonElement>('[data-layer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.layer as keyof SceneLayersState;
        state.layers = { ...state.layers, [key]: !state.layers[key] };
        scene.setLayers({ [key]: state.layers[key] });
        renderLeftRail();
      });
    });

    document.getElementById('btn-reset-view')?.addEventListener('click', () => {
      stopStory();
      goToRegion('overview');
    });
  }

  function renderDockBody(): string {
    const activeRegion = structure.regions.find((r) => r.id === state.activeRegionId) ?? structure.regions[0];

    if (state.dockTab === 'interactions') {
      const selBanner = state.selection
        ? `<div class="kpi-card" style="margin-bottom:8px;border-color:var(--border-strong);">
            <div class="kpi-label">${escapeHtml(state.selection.badge)}</div>
            <div style="font-family:var(--font-display);font-size:15px;font-weight:600;">${escapeHtml(state.selection.title)}</div>
            <div style="font-size:11.5px;color:var(--text-secondary);margin-top:2px;">${escapeHtml(state.selection.note)}</div>
          </div>`
        : `<div style="margin-bottom:6px;">
            <strong style="font-family:var(--font-display);font-size:14px;">${escapeHtml(activeRegion.title)}</strong>
            <span class="depth-pill" style="margin-left:6px;">${escapeHtml(activeRegion.depthAngstrom)}</span>
            <p style="margin:3px 0 0;color:var(--text-secondary);font-size:11.5px;">${escapeHtml(activeRegion.summary)}</p>
          </div>`;

      const filteredIx = structure.interactions.filter((ix) =>
        activeRegion.id === 'overview' ? true : activeRegion.interactionTypes.includes(ix.type),
      );
      const list = filteredIx.length > 0 ? filteredIx : structure.interactions;

      return `
        ${selBanner}
        <div class="interaction-list">
          ${list
            .map(
              (ix) => `
            <div class="ix-row">
              <div class="ix-top">
                <span>${escapeHtml(ix.from)} ↔ ${escapeHtml(ix.to)}</span>
                <span class="ix-dist">${ix.distance.toFixed(2)} Å</span>
              </div>
              <div class="ix-type">${escapeHtml(ix.type.replace('_', ' '))}</div>
              <div style="font-size:10.5px;color:var(--text-secondary);">${escapeHtml(ix.note)}</div>
            </div>
          `,
            )
            .join('')}
        </div>
      `;
    }

    if (state.dockTab === 'chemistry') {
      const d = telemetry.drug;
      const b = telemetry.bioactivity;
      return `
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Formula · MW</div>
            <div class="kpi-value">${d.molecularWeight.toFixed(1)}</div>
            <div class="kpi-sub">${escapeHtml(d.formula)} · Da</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Human AChE IC50</div>
            <div class="kpi-value">${b.humanAcheMedianIc50Nm ?? '—'} nM</div>
            <div class="kpi-sub">Ki ${b.humanAcheKiNm ?? '—'} nM · ${b.targetChemblId}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">BChE Selectivity</div>
            <div class="kpi-value">${b.selectivityFoldOverBche ? `${b.selectivityFoldOverBche}×` : '—'}</div>
            <div class="kpi-sub">BChE ${b.humanBcheMedianIc50Nm ?? '—'} nM</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">XLogP · TPSA</div>
            <div class="kpi-value">${d.xLogP}</div>
            <div class="kpi-sub">TPSA ${d.tpsa} Å² · HBD ${d.hbd} / HBA ${d.hba}</div>
          </div>
        </div>
        <div style="font-size:11.5px;color:var(--text-secondary);">Tap a piece of donepezil to fly straight to it:</div>
        <div class="moiety-row">
          ${structure.ligand.moieties
            .map(
              (m) => `
            <button type="button" class="moiety-btn" data-moiety="${m.id}">
              <strong>${escapeHtml(m.name)}</strong>
              <span>${escapeHtml(m.targetSite)}</span>
            </button>
          `,
            )
            .join('')}
        </div>
        <div class="attribution-bar">
          ${telemetry.attributions.map((a) => `<a href="${a.url}" target="_blank" rel="noopener">${escapeHtml(a.name)}</a>`).join(' · ')}
        </div>
      `;
    }

    if (state.dockTab === 'genomics') {
      const g = telemetry.genomics;
      const maxTpm = Math.max(...g.topTissues.map((t) => t.medianTpm), 1);
      return `
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Gene · Ensembl</div>
            <div class="kpi-value">${escapeHtml(g.symbol)}</div>
            <div class="kpi-sub">${escapeHtml(g.ensemblGeneId)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Locus (${escapeHtml(g.assembly)})</div>
            <div class="kpi-value" style="font-size:13px;">${escapeHtml(g.locus)}</div>
            <div class="kpi-sub">Strand ${g.strand > 0 ? '+' : '−'} · ${g.exonCount} exons</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">MANE Select</div>
            <div class="kpi-value" style="font-size:13px;">${escapeHtml(g.maneSelectTranscript)}</div>
            <div class="kpi-sub">UniProt ${escapeHtml(g.uniprotId)} · ${g.proteinLengthAa} aa</div>
          </div>
        </div>
        <div class="panel-title">GTEx ${escapeHtml(g.gtexDataset)} Top Baseline Tissue Expression (Median TPM)</div>
        <div class="tpm-bars">
          ${g.topTissues
            .map(
              (t) => `
            <div class="tpm-row">
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(t.name)}</span>
              <div class="tpm-track"><div class="tpm-fill" style="width:${((t.medianTpm / maxTpm) * 100).toFixed(1)}%"></div></div>
              <span class="tpm-val">${t.medianTpm.toFixed(1)} TPM</span>
            </div>
          `,
            )
            .join('')}
        </div>
      `;
    }

    return `
      <div class="lit-grid">
        ${literature
          .map(
            (p) => `
          <div class="lit-card ${state.highlightedPmids.has(p.pmid) ? 'highlighted' : ''}" id="lit-${p.pmid}">
            <div class="lit-title">${escapeHtml(p.title)}</div>
            <div class="lit-meta">${escapeHtml(p.authors)} · ${escapeHtml(p.journal)} (${escapeHtml(p.year)}) · PMID:${p.pmid}</div>
            <div class="lit-takeaway">${escapeHtml(p.keyTakeaway)}</div>
            <div class="lit-actions">
              <button type="button" class="icon-btn" style="height:24px;font-size:10.5px;padding:0 7px;" data-focus-paper="${p.pmid}">Highlight 3D</button>
              <a class="lit-link" href="${p.url}" target="_blank" rel="noopener">PubMed ↗</a>
              ${p.doi ? `<a class="lit-link" href="https://doi.org/${encodeURIComponent(p.doi)}" target="_blank" rel="noopener">DOI ↗</a>` : ''}
            </div>
          </div>
        `,
          )
          .join('')}
      </div>
      <div class="attribution-bar">
        Citations retrieved via PubMed / NCBI E-utilities — review paper licenses and NCBI policies before redistribution.
      </div>
    `;
  }

  function renderBottomDock(): void {
    bottomDockEl.classList.toggle('collapsed', state.dockCollapsed);
    bottomDockEl.classList.toggle('left-collapsed', state.leftCollapsed);
    bottomDockEl.classList.toggle('right-collapsed', state.rightCollapsed);

    bottomDockEl.innerHTML = `
      <div class="dock-tabs-bar">
        <div class="dock-tabs">
          <button type="button" class="tab-btn ${state.dockTab === 'interactions' && !state.dockCollapsed ? 'active' : ''}" data-tab="interactions">
            <span class="material-symbols-outlined">hub</span>Interactions
          </button>
          <button type="button" class="tab-btn ${state.dockTab === 'chemistry' && !state.dockCollapsed ? 'active' : ''}" data-tab="chemistry">
            <span class="material-symbols-outlined">science</span>Chemistry
          </button>
          <button type="button" class="tab-btn ${state.dockTab === 'genomics' && !state.dockCollapsed ? 'active' : ''}" data-tab="genomics">
            <span class="material-symbols-outlined">genetics</span>Genomics
          </button>
          <button type="button" class="tab-btn ${state.dockTab === 'literature' && !state.dockCollapsed ? 'active' : ''}" data-tab="literature">
            <span class="material-symbols-outlined">menu_book</span>Sources (${literature.length})
          </button>
        </div>
        <button type="button" class="panel-collapse-btn" id="btn-toggle-dock" aria-label="Toggle telemetry dock">
          <span class="material-symbols-outlined">${state.dockCollapsed ? 'expand_less' : 'expand_more'}</span>
        </button>
      </div>
      <div class="dock-content">${renderDockBody()}</div>
    `;

    document.getElementById('btn-toggle-dock')?.addEventListener('click', () => {
      if (window.matchMedia('(max-width: 820px)').matches) {
        setMobileSheet('none');
        return;
      }
      state.dockCollapsed = !state.dockCollapsed;
      renderBottomDock();
    });

    bottomDockEl.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.tab as DockTab;
        if (!state.dockCollapsed && state.dockTab === nextTab && !window.matchMedia('(max-width: 820px)').matches) {
          state.dockCollapsed = true;
        } else {
          state.dockTab = nextTab;
          state.dockCollapsed = false;
        }
        renderBottomDock();
      });
    });

    bottomDockEl.querySelectorAll<HTMLButtonElement>('[data-moiety]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = btn.dataset.moiety as 'indanone' | 'piperidine' | 'benzyl';
        scene.highlightMoiety(m);
        state.activeRegionId = m === 'indanone' ? 'pas_entrance' : m === 'piperidine' ? 'aromatic_gorge' : 'cas_choline_site';
        renderLeftRail();
        renderStepper();
      });
    });

    bottomDockEl.querySelectorAll<HTMLButtonElement>('[data-focus-paper]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const paper = literature.find((p) => p.pmid === btn.dataset.focusPaper);
        if (!paper) return;
        scene.highlightResidues(paper.linkedResidues);
        state.highlightedPmids = new Set([paper.pmid]);
        renderBottomDock();
      });
    });
  }

  function renderDocentShell(): void {
    docentDrawerEl.classList.toggle('collapsed', state.rightCollapsed);
    bottomDockEl.classList.toggle('right-collapsed', state.rightCollapsed);

    docentDrawerEl.innerHTML = `
      <div class="docent-header" id="docent-header"></div>
      <div class="docent-body">
        <div class="mode-switch" id="mode-switch"></div>
        <div id="model-status-slot"></div>
        <div class="voice-bar" id="voice-bar"></div>
        <div class="starter-chips" id="starter-chips"></div>
        <div class="chat-scroll" id="chat-scroll"></div>
        <form class="chat-form" id="chat-form">
          <div class="chat-input-row">
            <button type="button" class="icon-btn" id="btn-talk" title="Voice input (press to talk)" aria-label="Voice input">
              <span class="material-symbols-outlined">mic</span>
            </button>
            <input type="text" class="chat-input" id="chat-input" placeholder="Ask anything about this enzyme…" autocomplete="off" />
            <button type="submit" class="icon-btn primary" id="chat-send-btn" aria-label="Send message">
              <span class="material-symbols-outlined">arrow_upward</span>
            </button>
          </div>
          <div class="chat-meta-row">
            <label><input type="checkbox" id="chk-thinking" ${state.enableThinking ? 'checked' : ''} />Reasoning trace</label>
            <span id="chat-status-hint">100% local · Zero backend</span>
          </div>
        </form>
      </div>
    `;

    document.getElementById('chk-thinking')?.addEventListener('change', (e) => {
      state.enableThinking = (e.target as HTMLInputElement).checked;
    });

    document.getElementById('chat-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (state.modelStatus === 'generating') {
        lfm.stop();
        voice.stopSpeaking();
        return;
      }
      const input = document.getElementById('chat-input') as HTMLInputElement;
      const text = input.value.trim();
      if (!text) return;
      input.value = '';
      submitPrompt(text);
    });

    renderDocentHeader();
    renderModeSwitch();
    renderModelStatusCard();
    renderVoiceBar();
    renderStarterChips();
    renderTalkButton();
    renderChatMessages();
  }

  function renderModeSwitch(): void {
    const el = document.getElementById('mode-switch');
    if (!el) return;
    el.innerHTML = `
      <button type="button" class="mode-btn ${state.docentMode === 'explore' ? 'active' : ''}" data-mode="explore">
        <span class="material-symbols-outlined" style="font-size:15px;">auto_stories</span>Explore
      </button>
      <button type="button" class="mode-btn ${state.docentMode === 'lab' ? 'active' : ''}" data-mode="lab">
        <span class="material-symbols-outlined" style="font-size:15px;">biotech</span>Lab Controls
      </button>
    `;
    el.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.docentMode = btn.dataset.mode as DocentMode;
        renderModeSwitch();
        renderStarterChips();
        renderLeftRail();
        renderStepper();
        renderChatMessages();
      });
    });
  }

  function renderStarterChips(): void {
    const el = document.getElementById('starter-chips');
    if (!el) return;
    const prompts = state.docentMode === 'explore' ? EXPLORE_STARTER_PROMPTS : LAB_STARTER_PROMPTS;
    el.innerHTML = prompts.map((p) => `<button type="button" class="chip-btn" data-prompt="${escapeHtml(p)}">${escapeHtml(p)}</button>`).join('');
    el.querySelectorAll<HTMLButtonElement>('[data-prompt]').forEach((btn) => {
      btn.addEventListener('click', () => submitPrompt(btn.dataset.prompt!));
    });
  }

  function renderVoiceBar(): void {
    const el = document.getElementById('voice-bar');
    if (!el) return;

    const neuralChip =
      state.neuralStatus === 'ready'
        ? `<span class="provenance-badge lfm" style="font-size:9.5px;height:22px;display:inline-flex;align-items:center;">● Neural 44kHz${state.neuralDevice ? ` · ${escapeHtml(state.neuralDevice)}` : ''}</span>`
        : state.neuralStatus === 'downloading'
          ? `<span class="voice-chip on" style="cursor:default;">Loading ${state.neuralProgress}%</span>`
          : `<button type="button" class="voice-chip" id="btn-load-neural" title="Download Supertonic-2 natural 44.1 kHz voice (~260 MB, cached locally)">Load Neural Voice</button>`;

    el.innerHTML = `
      <div style="display:flex;align-items:center;gap:5px;width:100%;flex-wrap:wrap;">
        <button type="button" class="voice-chip ${state.voiceEnabled ? 'on' : ''}" id="btn-voice-toggle">
          <span class="material-symbols-outlined" style="font-size:14px;">${state.voiceEnabled ? 'volume_up' : 'volume_off'}</span>
          <span>${state.voiceEnabled ? 'On' : 'Muted'}</span>
        </button>
        <select class="model-select" id="voice-select" style="height:26px;padding:2px 6px;font-size:10px;min-width:130px;">
          ${NEURAL_VOICES.map(
            (v) => `<option value="${v.id}" ${v.id === state.neuralVoiceId ? 'selected' : ''}>${escapeHtml(v.label)}</option>`,
          ).join('')}
        </select>
        <button type="button" class="voice-chip" id="btn-voice-preview" title="Hear voice sample">Preview</button>
        ${state.isSpeaking ? `<button type="button" class="voice-chip stop" id="btn-voice-stop">Stop</button>` : ''}
      </div>
      <div style="display:flex;align-items:center;gap:6px;width:100%;justify-content:space-between;">
        ${neuralChip}
        ${
          state.neuralStatus === 'downloading'
            ? `<div class="progress-track" style="flex:1;"><div class="progress-fill" style="width:${state.neuralProgress}%"></div></div>`
            : state.neuralStatus === 'error'
              ? `<span style="font-family:var(--font-mono);font-size:9.5px;color:var(--accent-warm);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(state.neuralError || 'Fallback active')}</span>`
              : `<span style="font-family:var(--font-mono);font-size:9px;color:var(--text-muted);">${state.neuralStatus === 'ready' ? 'Supertonic-2 local' : 'Using browser fallback (~260 MB for studio)'}</span>`
        }
      </div>
    `;

    document.getElementById('btn-voice-toggle')?.addEventListener('click', () => {
      state.voiceEnabled = !state.voiceEnabled;
      localStorage.setItem('ache-voice-enabled', String(state.voiceEnabled));
      voice.setEnabled(state.voiceEnabled);
      renderVoiceBar();
    });
    document.getElementById('voice-select')?.addEventListener('change', (e) => {
      const next = (e.target as HTMLSelectElement).value as NeuralVoiceId;
      state.neuralVoiceId = next;
      localStorage.setItem('ache-neural-voice-id', next);
      voice.setNeuralVoiceId(next);
    });
    document.getElementById('btn-voice-preview')?.addEventListener('click', () => {
      voice.previewVoice();
    });
    document.getElementById('btn-load-neural')?.addEventListener('click', () => {
      voice.loadNeuralVoice();
    });
    document.getElementById('btn-voice-stop')?.addEventListener('click', () => {
      stopStory();
      voice.stopSpeaking();
    });
  }

  function renderTalkButton(): void {
    const btn = document.getElementById('btn-talk');
    if (!btn) return;
    btn.classList.toggle('danger', state.isListening);
    btn.innerHTML = `<span class="material-symbols-outlined">${state.isListening ? 'mic_off' : 'mic'}</span>`;
    btn.onclick = () => {
      if (state.isListening) {
        voice.stopListening();
        return;
      }
      const input = document.getElementById('chat-input') as HTMLInputElement;
      const started = voice.startListening({
        onInterim: (t) => {
          input.value = t;
        },
        onFinal: (finalText) => {
          input.value = '';
          submitPrompt(finalText);
        },
        onError: (err) => {
          const hint = document.getElementById('chat-status-hint');
          if (hint) hint.textContent = err;
        },
      });
      if (!started) {
        const hint = document.getElementById('chat-status-hint');
        if (hint) hint.textContent = 'Mic unavailable in this browser';
      }
    };
  }

  function renderDocentHeader(): void {
    const header = document.getElementById('docent-header');
    if (!header) return;
    const isBusy = state.modelStatus === 'downloading' || state.modelStatus === 'generating' || state.isListening;
    const preset = MODEL_PRESETS.find((p) => p.id === state.modelId) ?? MODEL_PRESETS[0];
    const orbClass = state.isSpeaking ? 'speaking' : isBusy ? 'active' : '';
    const subLabel = state.isSpeaking
      ? 'Speaking…'
      : state.isListening
        ? 'Listening…'
        : state.modelStatus === 'ready'
          ? `${preset.shortLabel} · Live WebGPU`
          : 'Instant Guide · Load AI below';

    header.innerHTML = `
      <div class="docent-title-group">
        <div class="orb-wrap ${orbClass}">
          <div class="lfm-orb" aria-hidden="true">
            <div class="lfm-orb-eyes"><span></span><span></span></div>
          </div>
        </div>
        <div>
          <div class="docent-title">Liquid Docent</div>
          <div class="docent-subtitle">${escapeHtml(subLabel)}</div>
        </div>
      </div>
      <button type="button" class="panel-collapse-btn" id="btn-toggle-right" aria-label="Toggle docent drawer">
        <span class="material-symbols-outlined">${state.rightCollapsed ? 'chevron_left' : 'chevron_right'}</span>
      </button>
    `;

    document.getElementById('btn-toggle-right')?.addEventListener('click', () => {
      if (window.matchMedia('(max-width: 820px)').matches) {
        setMobileSheet('none');
        return;
      }
      state.rightCollapsed = !state.rightCollapsed;
      docentDrawerEl.classList.toggle('collapsed', state.rightCollapsed);
      bottomDockEl.classList.toggle('right-collapsed', state.rightCollapsed);
      renderDocentHeader();
    });
  }

  function renderModelStatusCard(): void {
    const slot = document.getElementById('model-status-slot');
    if (!slot) return;
    const preset = MODEL_PRESETS.find((p) => p.id === state.modelId) ?? MODEL_PRESETS[0];
    const sendBtn = document.getElementById('chat-send-btn');
    if (sendBtn) {
      sendBtn.innerHTML = `<span class="material-symbols-outlined">${state.modelStatus === 'generating' ? 'stop' : 'arrow_upward'}</span>`;
    }
    const hint = document.getElementById('chat-status-hint');

    if (state.modelStatus === 'ready' || state.modelStatus === 'generating') {
      const speed = state.lastStats?.tokPerSec ? ` · ${state.lastStats.tokPerSec} tok/s` : '';
      slot.innerHTML = `
        <div class="model-card live">
          <div class="model-live-row">
            <div class="model-live-meta">
              <span class="status-dot ${state.modelStatus === 'generating' ? 'busy' : 'ready'}"></span>
              <span><strong>${escapeHtml(preset.shortLabel)}</strong> · WebGPU Live</span>
              <span class="sub">${escapeHtml(speed)}</span>
            </div>
            <button type="button" class="voice-chip" id="btn-unload-model">Switch</button>
          </div>
          <div class="model-note">${escapeHtml(state.adapterName || 'Browser WebGPU adapter')} — answers are generated locally on your GPU.</div>
        </div>
      `;
      document.getElementById('btn-unload-model')?.addEventListener('click', () => lfm.unloadModel());
      if (hint) hint.textContent = state.modelStatus === 'generating' ? (state.modelDetail || 'Generating…') : `${preset.shortLabel} active`;
      return;
    }

    slot.innerHTML = `
      <div class="model-card">
        <div class="model-row">
          <select class="model-select" id="model-select" ${state.modelStatus === 'downloading' ? 'disabled' : ''}>
            ${MODEL_PRESETS.map(
              (p) => `<option value="${p.id}" ${p.id === state.modelId ? 'selected' : ''}>${escapeHtml(p.shortLabel)} (${p.approxSize})</option>`,
            ).join('')}
          </select>
          <button type="button" class="icon-btn primary" id="btn-load-model" style="height:28px;" ${state.modelStatus === 'downloading' || state.modelStatus === 'unsupported' ? 'disabled' : ''}>
            <span>${state.modelStatus === 'downloading' ? 'Loading…' : 'Load AI'}</span>
          </button>
        </div>
        ${
          state.modelStatus === 'downloading'
            ? `<div class="progress-track"><div class="progress-fill" style="width:${state.modelProgress}%"></div></div>
               <div class="progress-label"><span>${escapeHtml(state.modelDetail || 'Downloading shards…')}</span><span>${state.modelProgress}%</span></div>`
            : state.modelStatus === 'unsupported' || state.modelStatus === 'error'
              ? `<p class="model-note" style="color:var(--accent-warm);">${escapeHtml(state.modelError || 'WebGPU unavailable.')}</p>`
              : `<p class="model-note">Currently using <strong>Instant Guide</strong>. Load <strong>${escapeHtml(preset.shortLabel)}</strong> for open-ended local WebGPU Q&amp;A!</p>`
        }
      </div>
    `;

    document.getElementById('model-select')?.addEventListener('change', (e) => {
      state.modelId = (e.target as HTMLSelectElement).value;
      renderModelStatusCard();
      renderDocentHeader();
      renderTopBar();
    });
    document.getElementById('btn-load-model')?.addEventListener('click', () => lfm.loadModel(state.modelId));
  }

  function renderSourcesDetails(sources: LiteraturePaper[] | undefined): string {
    if (!sources || sources.length === 0) return '';
    return `
      <details class="sources-details">
        <summary>Sources &amp; Citations (${sources.length})</summary>
        <div class="source-mini-list">
          ${sources
            .map(
              (p) => `
            <div class="source-mini-card">
              <strong style="font-size:11px;line-height:1.25;">${escapeHtml(p.title)}</strong>
              <span style="font-family:var(--font-mono);font-size:9.5px;color:var(--text-muted);">${escapeHtml(p.journal)} (${escapeHtml(p.year)}) · PMID:${p.pmid}</span>
              <div style="display:flex;gap:8px;align-items:center;margin-top:2px;">
                <button type="button" class="voice-chip" style="height:21px;font-size:9.5px;" data-src-hl="${p.pmid}">Highlight 3D</button>
                <a class="lit-link" href="${p.url}" target="_blank" rel="noopener">PubMed ↗</a>
              </div>
            </div>
          `,
            )
            .join('')}
        </div>
      </details>
    `;
  }

  function renderProvenanceFooter(stats: GenerationStats | undefined): string {
    if (!stats) return '';
    if (stats.source === 'lfm') {
      const speed = stats.tokPerSec ? ` · ${stats.tokPerSec} tok/s` : '';
      return `<div class="msg-footer"><span class="provenance-badge lfm">⚡ ${escapeHtml(stats.modelLabel)} · WebGPU${escapeHtml(speed)}</span></div>`;
    }
    return `<div class="msg-footer"><span class="provenance-badge">📖 Instant Guide · Load AI for freeform Q&amp;A</span></div>`;
  }

  function renderChatMessages(): void {
    const scroll = document.getElementById('chat-scroll');
    if (!scroll) return;
    scroll.innerHTML = state.messages
      .map((m) => {
        const toolsHtml =
          m.tools && m.tools.length > 0
            ? `<div class="tool-chips">${m.tools.map((t) => `<span class="tool-chip">⌖ ${escapeHtml(t.summary)}</span>`).join('')}</div>`
            : '';
        const thinkHtml = m.thinking
          ? `<details class="think-details"><summary>Reasoning trace</summary><div>${escapeHtml(m.thinking)}</div></details>`
          : '';
        const body = renderMessageText(m.content || (m.streaming ? '…' : ''), state.docentMode);
        const sourcesHtml = m.role === 'assistant' && !m.streaming ? renderSourcesDetails(m.sources) : '';
        const footerHtml = m.role === 'assistant' && !m.streaming ? renderProvenanceFooter(m.stats) : '';
        return `<div class="chat-msg ${m.role}" data-msg-id="${m.id}">${toolsHtml}<div>${body}</div>${thinkHtml}${sourcesHtml}${footerHtml}</div>`;
      })
      .join('');

    scroll.querySelectorAll<HTMLButtonElement>('[data-pmid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pmid = btn.dataset.pmid!;
        state.highlightedPmids = new Set([pmid]);
        state.dockTab = 'literature';
        state.dockCollapsed = false;
        renderBottomDock();
        document.getElementById(`lit-${pmid}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    });

    scroll.querySelectorAll<HTMLButtonElement>('[data-src-hl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const paper = literature.find((p) => p.pmid === btn.dataset.srcHl);
        if (!paper) return;
        scene.highlightResidues(paper.linkedResidues);
        state.highlightedPmids = new Set([paper.pmid]);
      });
    });

    scroll.scrollTop = scroll.scrollHeight;
  }

  function updateStreamingBubble(): void {
    const last = state.messages[state.messages.length - 1];
    if (!last) return;
    const el = document.querySelector(`[data-msg-id="${last.id}"]`);
    if (!el) {
      renderChatMessages();
      return;
    }
    const toolsHtml =
      last.tools && last.tools.length > 0
        ? `<div class="tool-chips">${last.tools.map((t) => `<span class="tool-chip">⌖ ${escapeHtml(t.summary)}</span>`).join('')}</div>`
        : '';
    el.innerHTML = `${toolsHtml}<div>${renderMessageText(last.content || '…', state.docentMode)}</div>`;
    const scroll = document.getElementById('chat-scroll');
    if (scroll) scroll.scrollTop = scroll.scrollHeight;
    const hint = document.getElementById('chat-status-hint');
    if (hint && state.modelDetail) hint.textContent = state.modelDetail;
  }

  function renderMobileNav(): void {
    mobileNavEl.innerHTML = `
      <button type="button" class="mobile-nav-btn ${state.mobileSheet === 'none' ? 'active' : ''}" data-sheet="none">
        <span class="material-symbols-outlined">view_in_ar</span><span>3D View</span>
      </button>
      <button type="button" class="mobile-nav-btn ${state.mobileSheet === 'docent' ? 'active' : ''}" data-sheet="docent">
        <span class="material-symbols-outlined">forum</span><span>Docent</span>
      </button>
      <button type="button" class="mobile-nav-btn ${state.mobileSheet === 'stops' ? 'active' : ''}" data-sheet="stops">
        <span class="material-symbols-outlined">route</span><span>Stops</span>
      </button>
      <button type="button" class="mobile-nav-btn ${state.mobileSheet === 'data' ? 'active' : ''}" data-sheet="data">
        <span class="material-symbols-outlined">science</span><span>Data</span>
      </button>
    `;
    mobileNavEl.querySelectorAll<HTMLButtonElement>('[data-sheet]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = btn.dataset.sheet as MobileSheet;
        state.mobileSheet = s;
        shellEl.setAttribute('data-mobile-sheet', s);
        if (s === 'data') {
          state.dockCollapsed = false;
          renderBottomDock();
        }
        renderMobileNav();
      });
    });
  }

  function submitPrompt(text: string): void {
    stopStory();
    if (state.modelStatus === 'ready') {
      activeVoiceStreamText = '';
      voice.resetStream();
      state.messages.push({ id: `u_${Date.now()}`, role: 'user', content: text });
      const history = state.messages
        .filter((m) => m.id !== 'welcome')
        .map((m) => ({ role: m.role, content: m.content }));
      state.messages.push({ id: `a_${Date.now() + 1}`, role: 'assistant', content: '', streaming: true, tools: [] });
      renderChatMessages();
      lfm.sendMessage(history, state.docentMode, state.enableThinking);
      return;
    }
    runInstantGuide(text);
  }

  function runInstantGuide(prompt: string): void {
    const q = prompt.toLowerCase();
    state.messages.push({ id: `u_${Date.now()}`, role: 'user', content: prompt });
    const tools: ToolCallEvent[] = [];
    let reply = '';
    let sources: LiteraturePaper[] = [];

    if (q.includes('looking at') || q.includes('what is this') || q.includes('what am i')) {
      goToRegion('overview');
      tools.push({ name: 'focus_region', args: { region_id: 'overview' }, summary: 'Zoomed to full 20 Å canyon' });
      sources = searchLiterature(literature, '4EY7 aromatic gorge', 'overview', 2);
      reply =
        "You're looking at **acetylcholinesterase**, one of the fastest enzymes in the human brain, sculpted around a deep 20 Å canyon. The green molecule parked inside is **donepezil**—an Alzheimer's therapy that fits the tunnel cleanly to keep memory-signaling acetylcholine active longer.";
    } else if (q.includes('memory') || q.includes('alzheimer') || q.includes('why does donepezil') || q.includes('how does donepezil')) {
      goToRegion('overview');
      tools.push({ name: 'focus_region', args: { region_id: 'overview' }, summary: 'Showing dual-site plug' });
      sources = searchLiterature(literature, 'donepezil 4EY7 binding', 'overview', 2);
      reply =
        "Normally this enzyme breaks down a key neurotransmitter called **acetylcholine** more than 10,000 times per second. In Alzheimer's disease those signals fade, so **donepezil** bridges from the entrance all the way to the canyon floor to gently slow the enzyme down and support memory signaling.";
    } else if (q.includes('scissor') || q.includes('triad') || q.includes('ser203') || q.includes('his447')) {
      goToRegion('catalytic_triad');
      tools.push({ name: 'focus_region', args: { region_id: 'catalytic_triad' }, summary: 'Flew to Catalytic Triad (19–20 Å)' });
      sources = searchLiterature(literature, 'catalytic triad Ser203', 'catalytic_triad', 2);
      reply =
        state.docentMode === 'explore'
          ? 'Here is the catalytic engine at the base of the canyon: **Serine 203**, **Histidine 447**, and **Glutamate 334** work as a tightly tuned three-part relay to cleave acetylcholine in microseconds.'
          : 'Focused **Ser203–His447–Glu334** and the **Gly121/Gly122/Ala204** oxyanion hole. His447.ND1 H-bonds to Glu334.OE1 (2.76 Å), polarizing His447 to activate Ser203.OG [PMID:12197759].';
    } else if (q.includes('water') || q.includes('droplet') || q.includes('hoh931') || q.includes('953')) {
      goToRegion('water_bridges');
      tools.push({ name: 'focus_region', args: { region_id: 'water_bridges' }, summary: 'Flew to Ordered Water Bridges' });
      sources = searchLiterature(literature, 'water bridge 4EY7 donepezil', 'water_bridges', 2);
      reply =
        state.docentMode === 'explore'
          ? "Those blue spheres are ordered water molecules—and they're a big reason donepezil binds so tightly. **Water 931** acts like molecular double-sided tape, bridging the drug's middle ring directly to tyrosine 337 and tyrosine 341."
          : 'Ordered **HOH931** bridges **E20.N14** (3.06 Å) to **Tyr337.OH** (2.45 Å) and **Tyr341.OH** (2.84 Å), while **HOH953** chelates O25 (2.84 Å) and O27 (3.30 Å) [PMID:23035744].';
    } else if (q.includes('open') || q.includes('without') || q.includes('hide') || q.includes('apo') || q.includes('toggle')) {
      const next = !state.layers.showLigand;
      state.layers = { ...state.layers, showLigand: next };
      scene.setLayers({ showLigand: next });
      renderLeftRail();
      tools.push({ name: 'set_visual_layers', args: { show_ligand: next }, summary: next ? 'Donepezil shown' : 'Apo canyon shown' });
      sources = searchLiterature(literature, 'atomic structure aromatic gorge', 'aromatic_gorge', 1);
      reply = next
        ? 'Restored **donepezil** inside the aromatic gorge.'
        : "I've hidden **donepezil** so you can see the open 20 Å aromatic funnel leading straight down to the catalytic trio at the base.";
    } else if (q.includes('ic50') || q.includes('potency') || q.includes('selectiv') || q.includes('chembl')) {
      state.dockTab = 'chemistry';
      state.dockCollapsed = false;
      renderBottomDock();
      const b = telemetry.bioactivity;
      sources = searchLiterature(literature, 'donepezil inhibitors PAS CAS', 'pas_entrance', 2);
      reply = `In curated **ChEMBL** assays, donepezil inhibits human AChE at a median **IC50 of ${b.humanAcheMedianIc50Nm} nM** (Ki ${b.humanAcheKiNm} nM) compared to **${b.humanBcheMedianIc50Nm} nM** for BChE—about **${b.selectivityFoldOverBche}× selectivity** for AChE.`;
    } else if (q.includes('trp286') || q.includes('trp86') || q.includes('stack') || q.includes('bridge')) {
      goToRegion('overview');
      scene.highlightResidues(['TRP286', 'TRP86', 'PHE295']);
      tools.push({ name: 'highlight_residues', args: { residues: ['TRP286', 'TRP86', 'PHE295'] }, summary: 'Highlighted Trp286, Trp86, Phe295' });
      sources = searchLiterature(literature, '4EY7 PAS CAS donepezil', 'overview', 2);
      reply =
        state.docentMode === 'explore'
          ? 'Donepezil acts as a true dual-site bridge: its front end stacks with **Tryptophan 286** at the entrance (4.30 Å) and its tail stacks with **Tryptophan 86** down on the canyon floor (4.01 Å), sealing the gorge smoothly.'
          : 'Indanone π–π stacks with **Trp286** at the PAS (4.30 Å) and H-bonds to **Phe295.N** (2.94 Å), while benzyl π–π stacks with **Trp86** at the CAS (4.01 Å) [PMID:23035744] [PMID:31882733].';
    } else {
      sources = searchLiterature(literature, prompt, state.activeRegionId, 2);
      reply =
        "Great question! Right now you're in **Instant Guide** mode—click **Load AI** above to run **LFM3-1.7B** locally on WebGPU for open-ended conversation, or explore the matched **Sources & Citations** drawer below.";
    }

    state.messages.push({
      id: `a_${Date.now() + 1}`,
      role: 'assistant',
      content: reply,
      tools,
      sources,
      stats: { modelLabel: 'Instant Guide', source: 'instant' },
    });
    renderChatMessages();
    if (state.voiceEnabled) {
      voice.speakImmediate(reply);
    }
  }

  renderTopBar();
  renderLeftRail();
  renderStepper();
  renderBottomDock();
  renderDocentShell();
  renderMobileNav();
}

boot().catch((err) => {
  console.error('AChE Gorge Atlas boot error:', err);
});
