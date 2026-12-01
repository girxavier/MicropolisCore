<script lang="ts">
  import { onMount } from 'svelte';
  import { micropolisReactive } from '$lib/MicropolisReactive.svelte';
  import BudgetPanel from '$lib/BudgetPanel.svelte';

  let tab = $state<'statistics'|'cartography'|'budget'>('statistics');
  let selected = $state<Record<string, boolean>>({
    r: true, c: true, i: true, a: true, population: false,
    pollution: false, treasury: false, temperature: false,
    climate: false, production: false, imports: false, sunshine: false
  });
  let canvas = $state<HTMLCanvasElement | null>(null);
  let hoveredPoint = $state<{ x: number; y: number; text: string } | null>(null);
  const months = ['Jan','Fév','Mar','Avr','Mai','Juin','Juil','Août','Sep','Oct','Nov','Déc'];
  const series = [
    { id:'r', label:'Pression R', unit:'points', color:'#62c76b', field:'rPressure' },
    { id:'c', label:'Pression C', unit:'points', color:'#62a9ed', field:'cPressure' },
    { id:'i', label:'Pression I', unit:'points', color:'#e8a34e', field:'iPressure' },
    { id:'a', label:'Pression A', unit:'points', color:'#b6d66b', field:'aPressure' },
    { id:'population', label:'Population', unit:'habitants', color:'#f0f0f0', field:'population' },
    { id:'pollution', label:'Pollution moyenne', unit:'indice', color:'#c58a63', field:'pollution' },
    { id:'treasury', label:'Trésorerie', unit:'$', color:'#e9d45d', field:'treasury' },
    { id:'temperature', label:'Température moyenne', unit:'°C', color:'#ef7777', field:'temperature' },
    { id:'climate', label:'Indice climatique', unit:'points', color:'#c58ee8', field:'climateIndex' },
    { id:'production', label:'Production agricole locale', unit:'tonnes', color:'#8bcf80', field:'localProductionTonnes' },
    { id:'imports', label:'Importations alimentaires', unit:'tonnes', color:'#d9b36b', field:'importsTonnes' },
    { id:'sunshine', label:'Ensoleillement', unit:'heures', color:'#f5c85a', field:'sunshine' }
  ] as const;

  const open = $derived(micropolisReactive.statisticsModalRequested);
  const initialTab = $derived(micropolisReactive.statisticsInitialTab);
  $effect(() => { if (open) tab = initialTab; });
  const rows = $derived(micropolisReactive.monthlyCityHistory);
  const mapField = $derived.by(() => { void micropolisReactive.mapRevision; return micropolisReactive.localClimateTemperatures; });
  const pollutionField = $derived.by(() => { void micropolisReactive.mapRevision; return micropolisReactive.attachedSimulator?.micropolis?.getPollutionMap?.() ?? null; });
  let mapMode = $state<'temperature'|'pollution'>('pollution');
  let populationRange = $state<'year'|'fiveYears'|'all'>('year');
  const populationRows = $derived.by(() => {
    if (populationRange === 'year') return rows.slice(-12);
    if (populationRange === 'fiveYears') return rows.slice(-60);
    return rows;
  });

  function populationChartPoints() {
    if (!populationRows.length) return '';
    return populationRows.map((row, index) => populationX(index) + ',' + populationY(row.population)).join(' ');
  }

  function populationX(index: number) {
    return populationRows.length <= 1 ? 50 : 6 + index * 88 / (populationRows.length - 1);
  }

  function populationY(value: number) {
    const values = populationRows.map(row => row.population);
    const min = Math.min(...values), max = Math.max(...values);
    return 38 - ((value - min) / Math.max(1, max - min)) * 30;
  }

  function populationDate(row: typeof rows[number] | undefined) {
    return row ? months[row.month] + ' ' + row.year : '—';
  }

  function close() { micropolisReactive.closeStatistics(); }

  function numericValue(row: Record<string, unknown>, field: string): number | null {
    const value = row[field];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }

  function chartPoints(item: typeof series[number]) {
    const values = rows.map(row => numericValue(row as unknown as Record<string, unknown>, item.field));
    const max = Math.max(1, ...values.filter((value): value is number => value !== null).map(Math.abs));
    return values.map((value, index) => value === null ? null : ({
      x: rows.length <= 1 ? 50 : 8 + index * 84 / (rows.length - 1),
      y: 27 - value / max * 19,
      value
    }));
  }

  function linePoints(item: typeof series[number]) {
    return chartPoints(item).filter((point): point is NonNullable<typeof point> => point !== null)
      .map(point => `${point.x},${point.y}`).join(' ');
  }

  function formatValue(value: number, unit: string): string {
    if (unit === 'habitants') return `${Math.round(value).toLocaleString('fr-FR')} habitants`;
    if (unit === '$') return `${Math.round(value).toLocaleString('fr-FR')} $`;
    if (unit === '°C') return `${value.toFixed(1)} °C`;
    if (unit === 'tonnes') return `${value.toFixed(1)} t`;
    if (unit === 'heures') return `${value.toFixed(0)} h`;
    return `${value.toFixed(1)} ${unit}`;
  }

  const temperaturePalette = ['#173b8a','#176db5','#2aadd2','#4bc08a','#b5d64a','#f0dc42','#f69b32','#e94c2f','#9f1239'];
  const pollutionPalette = ['#173d31','#246b3d','#398b3e','#70aa36','#b6c33b','#e2c43b','#e69a32','#d85b2e','#a5222b'];

  function drawMap() {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const values = mapMode === 'pollution' ? pollutionField : mapField;
    ctx.clearRect(0, 0, 120, 100);
    if (!values || values.length !== (mapMode === 'pollution' ? 3000 : 12000)) {
      ctx.fillStyle = '#303943';
      ctx.fillRect(0, 0, 120, 100);
      return;
    }
    let min = Infinity, max = -Infinity;
    for (const value of values) { min = Math.min(min, value); max = Math.max(max, value); }
    const span = Math.max(0.01, max - min);
    const palette = mapMode === 'pollution' ? pollutionPalette : temperaturePalette;
    for (let i = 0; i < values.length; i++) {
      const t = Math.max(0, Math.min(0.9999, (values[i] - min) / span));
      // Nine discrete classes create clearer contrasts than a continuous gradient.
      const bin = Math.min(8, Math.floor(t * 9));
      ctx.fillStyle = palette[bin];
      if (mapMode === 'pollution') {
        const x = Math.floor(i / 50) * 2, y = (i % 50) * 2;
        ctx.fillRect(x, y, 2, 2);
      } else {
        const x = Math.floor(i / 100), y = i % 100;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.strokeStyle = '#ffffff88';
    ctx.lineWidth = .35;
    ctx.strokeRect(.2, .2, 119.6, 99.6);
  }

  onMount(() => drawMap());
  $effect(() => {
    micropolisReactive.mapRevision;
    mapField;
    pollutionField;
    mapMode;
    if (open) drawMap();
  });
</script>

{#if open}
  <div class="stats-backdrop" role="presentation" onclick={close}></div>
  <div class="stats-window" role="dialog" aria-modal="true" aria-labelledby="stats-title">
    <header>
      <div><h2 id="stats-title">Conseil municipal · Données de la ville</h2><p>{micropolisReactive.cityName} · {micropolisReactive.cityYear}</p></div>
      <button class="close" aria-label="Fermer" onclick={close}>×</button>
    </header>
    <nav class="tabs">
      <button class:active={tab==='statistics'} onclick={() => tab='statistics'}>Statistiques · historique</button>
      <button class:active={tab==='cartography'} onclick={() => tab='cartography'}>Cartographie</button>
      <button class:active={tab==='budget'} onclick={() => tab='budget'}>Budget</button>
    </nav>
    {#if tab === 'statistics'}
      <section class="population-chart" aria-label="Historique de la population">
        <div class="chart-heading">
          <strong>Population · évolution mensuelle</strong>
          <span>{populationRows.length} relevés affichés · {rows.length} conservés</span>
        </div>
        <div class="population-controls" aria-label="Période du graphique de population">
          <button class:active={populationRange==='year'} onclick={() => populationRange='year'}>1 an</button>
          <button class:active={populationRange==='fiveYears'} onclick={() => populationRange='fiveYears'}>5 ans</button>
          <button class:active={populationRange==='all'} onclick={() => populationRange='all'}>Tout l’historique</button>
        </div>
        {#if populationRows.length}
          <svg viewBox="0 0 100 44" preserveAspectRatio="none" role="img" aria-label="Évolution de la population au fil des mois">
            <line x1="6" y1="8" x2="94" y2="8"/><line x1="6" y1="23" x2="94" y2="23"/><line x1="6" y1="38" x2="94" y2="38"/>
            <polyline points={populationChartPoints()} fill="none" stroke="#f0f0f0" stroke-width="1.25" vector-effect="non-scaling-stroke"/>
            {#each populationRows as row, index}
              <circle cx={populationX(index)} cy={populationY(row.population)} r=".85" fill="#f0f0f0">
                <title>{populationDate(row)} · {Math.round(row.population).toLocaleString('fr-FR')} habitants</title>
              </circle>
            {/each}
          </svg>
          <div class="population-axis">
            <span>{populationDate(populationRows[0])}</span>
            <strong>{Math.round(populationRows[populationRows.length - 1].population).toLocaleString('fr-FR')} habitants</strong>
            <span>{populationDate(populationRows[populationRows.length - 1])}</span>
          </div>
        {:else}
          <p class="empty">Le graphique se remplira à chaque mise à jour mensuelle. Les nouveaux relevés seront conservés sans limite de 12 mois.</p>
        {/if}
      </section>
      <div class="stats-body">
        <aside class="series-list">
          <strong>Indicateurs</strong>
          {#each series as item}
            <label><input type="checkbox" bind:checked={selected[item.id]} /><i style:background={item.color}></i>{item.label} <small>({item.unit})</small></label>
          {/each}
        </aside>
        <div class="chart-area">
          <div class="chart-heading">
            <strong>Évolution mensuelle</strong>
            <span>Survole un point pour afficher sa valeur exacte</span>
          </div>
          <div class="chart-unit-note">Chaque indicateur est normalisé séparément pour rendre les évolutions lisibles ; les infobulles affichent les valeurs réelles et leurs unités.</div>
          <div class="chart-plot">
          <svg viewBox="0 0 100 52" preserveAspectRatio="none" role="img" aria-label="Courbes des indicateurs mensuels">
            <line x1="8" y1="8" x2="92" y2="8"/><line x1="8" y1="27" x2="92" y2="27"/><line x1="8" y1="46" x2="92" y2="46"/>
            {#each series as item}
              {#if selected[item.id] && rows.length}
                <polyline points={linePoints(item)} fill="none" stroke={item.color} stroke-width="1.1" vector-effect="non-scaling-stroke"/>
                {#each chartPoints(item) as point, index}
                  {#if point}
                    <circle role="img" cx={point.x} cy={point.y} r="0.95" fill={item.color} stroke="#101923" stroke-width=".25"
                      aria-label={`${months[rows[index].month]} ${rows[index].year} · ${formatValue(point.value, item.unit)}`}
                      onmouseenter={(event) => {
                        const svgRect = (event.currentTarget as SVGCircleElement).ownerSVGElement?.getBoundingClientRect();
                        const plotRect = (event.currentTarget as SVGCircleElement).ownerSVGElement?.parentElement?.getBoundingClientRect();
                        if (svgRect && plotRect) hoveredPoint = {
                          x: svgRect.left - plotRect.left + point.x / 100 * svgRect.width,
                          y: svgRect.top - plotRect.top + point.y / 52 * svgRect.height,
                          text: `${months[rows[index].month]} ${rows[index].year} · ${formatValue(point.value, item.unit)}`
                        };
                      }}
                      onmouseleave={() => hoveredPoint = null} />
                  {/if}
                {/each}
              {/if}
            {/each}
          </svg>
          {#if hoveredPoint}<div class="chart-tooltip" style:left={`${Math.min(hoveredPoint.x, 560)}px`} style:top={`${Math.max(0, hoveredPoint.y - 42)}px`}>{hoveredPoint.text}</div>{/if}
          </div>
          <div class="month-axis">{#each rows as row}<span>{months[row.month]}</span>{/each}</div>
          {#if rows.length === 0}
            <p class="empty">Les données apparaîtront au fil des prochains changements de mois. L'historique commence avec cette version.</p>
          {/if}
        </div>
      </div>
    {:else if tab === 'cartography'}
      <div class="map-body">
        <h3>Cartes thématiques de la ville</h3>
        <div class="map-switch">
          <button class:active={mapMode==='pollution'} onclick={() => mapMode='pollution'}>Pollution</button>
          <button class:active={mapMode==='temperature'} onclick={() => mapMode='temperature'}>Température locale</button>
        </div>
        <p>{mapMode === 'pollution' ? 'Pollution spatiale : état courant de la carte du moteur (résolution 60 × 50, affichée à 120 × 100), et non moyenne annuelle.' : 'Température urbaine locale estimée à partir des contributions thermiques des constructions et du lissage spatial. Il s’agit de l’état courant de la carte thermique, actualisé avec la simulation : ni du dernier relevé météo mensuel, ni d’une moyenne annuelle.'}</p>
        <canvas bind:this={canvas} width="120" height="100"></canvas>
        <div class="map-legend">
          <span>{mapMode === 'pollution' ? 'Faible pollution' : 'Plus frais'}</span>
          <span>{mapMode === 'pollution' ? 'Forte pollution' : 'Plus chaud'}</span>
        </div>
        <div class="map-class-note">Échelle discrète en 9 classes pour renforcer les contrastes.</div>
      </div>
    {:else}
      <BudgetPanel />
    {/if}
    <footer><span>Historique mensuel · 12 derniers mois · données détaillées réservées à cette fenêtre</span><button onclick={close}>Fermer</button></footer>
  </div>
{/if}

<style>
.stats-backdrop{position:fixed;inset:0;z-index:45;background:#0009}
.stats-window{position:fixed;z-index:46;left:50%;top:50%;transform:translate(-50%,-50%);width:min(980px,94vw);max-height:88vh;overflow:auto;background:#111b27;color:#edf2f7;border:1px solid #536274;border-radius:8px;box-shadow:0 18px 60px #000b;font:13px ui-monospace,monospace}
header{display:flex;justify-content:space-between;align-items:center;padding:14px 18px;border-bottom:1px solid #394858}h2{font-size:17px;margin:0}header p{margin:4px 0 0;color:#aab8c7}.close{font-size:24px;background:none;border:0;color:inherit;cursor:pointer}
.tabs{display:flex;gap:6px;padding:10px 16px;border-bottom:1px solid #394858}.tabs button,footer button{background:#26374a;color:inherit;border:1px solid #536274;padding:7px 12px;border-radius:4px;cursor:pointer}.tabs button.active{background:#46617d}
.population-chart{margin:16px 16px 0;padding:14px;background:#111c29;border:1px solid #394858;border-radius:5px}.population-controls{display:flex;gap:6px;margin-top:9px}.population-controls button{background:#26374a;color:inherit;border:1px solid #536274;padding:5px 10px;border-radius:4px;cursor:pointer;font-size:11px}.population-controls button.active{background:#46617d}.population-chart svg{height:150px}.population-axis{display:flex;justify-content:space-between;gap:8px;color:#91a5b8;font-size:10px}.population-axis strong{color:#f0f0f0}.stats-body{display:grid;grid-template-columns:230px 1fr;gap:16px;padding:16px}.chart-plot{position:relative}.chart-tooltip{position:absolute;z-index:2;transform:translateX(-50%);max-width:min(300px,90%);padding:7px 10px;border:1px solid #9db4ca;border-radius:4px;background:#07111eeF;color:#fff;font-size:14px;font-weight:700;line-height:1.35;white-space:nowrap;pointer-events:none;box-shadow:0 3px 12px #0009}.series-list{display:flex;flex-direction:column;gap:9px}.series-list label{display:flex;gap:6px;align-items:center;font-size:11px}.series-list small{color:#8fa4b8}.series-list i{width:9px;height:9px;flex:none;border-radius:50%}.chart-heading{display:flex;justify-content:space-between;gap:12px;color:#c5d2df}.chart-heading span,.chart-unit-note{color:#91a5b8;font-size:10px}.chart-unit-note{margin-top:5px;line-height:1.45}svg{width:100%;height:260px;margin-top:12px;background:#0b131d;border:1px solid #334354}svg line{stroke:#334354;stroke-width:.35}svg circle{cursor:crosshair}.month-axis{display:flex;justify-content:space-between;color:#9eb0c2;font-size:10px}.empty{color:#c6a96a;line-height:1.5}.map-body{padding:18px}.map-body h3{margin:0 0 8px}.map-body p{max-width:760px;line-height:1.5;color:#bac7d3}.map-switch{display:flex;gap:8px;margin:10px 0}.map-switch button{background:#26374a;color:inherit;border:1px solid #536274;padding:6px 10px;border-radius:4px;cursor:pointer}.map-switch button.active{background:#46617d}.map-body canvas{display:block;width:min(720px,100%);height:auto;image-rendering:pixelated;border:1px solid #8595a5;background:#28323d}.map-legend{display:flex;justify-content:space-between;width:min(720px,100%);font-size:11px;color:#b9c9d8;margin-top:6px}.map-class-note{margin-top:5px;color:#91a5b8;font-size:10px}footer{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 16px;border-top:1px solid #394858;color:#9fb0c0;font-size:10px}
@media(max-width:700px){.stats-body{grid-template-columns:1fr}.series-list{display:grid;grid-template-columns:1fr 1fr}.stats-window{max-height:94vh}.chart-heading{flex-direction:column}}
</style>
