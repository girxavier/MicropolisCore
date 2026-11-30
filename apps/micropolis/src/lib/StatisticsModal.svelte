<script lang="ts">
  import { onMount } from 'svelte';
  import { micropolisReactive } from '$lib/MicropolisReactive.svelte';
  let tab = $state<'statistics' | 'cartography'>('statistics');
  $effect(() => { if (open) tab = micropolisReactive.statisticsInitialTab; });
  let selected = $state<Record<string, boolean>>({ r: true, c: true, i: true, a: true, population: false, pollution: false, treasury: false, temperature: false, climate: false, sunshine: false, productionMAR: false, productionELE: false, productionCER: false, productionVIT: false });
  let canvas: HTMLCanvasElement;
  const months = ['Jan','Fév','Mar','Avr','Mai','Juin','Juil','Août','Sep','Oct','Nov','Déc'];
  const series = [
    { id:'r', label:'Pression R', color:'#62c76b', field:'rPressure' },
    { id:'c', label:'Pression C', color:'#62a9ed', field:'cPressure' },
    { id:'i', label:'Pression I', color:'#e8a34e', field:'iPressure' },
    { id:'a', label:'Pression A', color:'#b6d66b', field:'aPressure' },
    { id:'rActivity', label:'Activité R réelle', color:'#45a65b', field:'rActivity' },
    { id:'cActivity', label:'Activité C réelle', color:'#428fd1', field:'cActivity' },
    { id:'iActivity', label:'Activité I réelle', color:'#d58a39', field:'iActivity' },
    { id:'population', label:'Population', color:'#f0f0f0', field:'population' },
    { id:'productionMAR', label:'Production maraîchage (t)', color:'#8bcf80', field:'productionMAR' },
    { id:'productionELE', label:'Production élevage (t)', color:'#d9b36b', field:'productionELE' },
    { id:'productionCER', label:'Production céréales (t)', color:'#e4d06d', field:'productionCER' },
    { id:'productionVIT', label:'Production vigne (t)', color:'#b78bd9', field:'productionVIT' },
    { id:'pollution', label:'Pollution moyenne', color:'#c58a63', field:'pollution' },
    { id:'treasury', label:'Trésorerie', color:'#e9d45d', field:'treasury' },
    { id:'temperature', label:'Température moyenne (°C)', color:'#ef7777', field:'temperature' },
    { id:'climate', label:'Indice climat', color:'#c58ee8', field:'climateIndex' },
    { id:'sunshine', label:'Ensoleillement (h)', color:'#f5c85a', field:'sunshine' }
  ] as const;
  const open = $derived(micropolisReactive.statisticsModalRequested);
  const rows = $derived(micropolisReactive.monthlyCityHistory);
  const mapField = $derived.by(() => { void micropolisReactive.mapRevision; return micropolisReactive.localClimateTemperatures; });
  const pollutionField = $derived.by(() => { void micropolisReactive.mapRevision; return micropolisReactive.attachedSimulator?.micropolis?.getPollutionMap?.() ?? null; });
  function close() { micropolisReactive.closeStatistics(); }
  let mapMode = $state<'temperature'|'pollution'>('pollution');
  function drawMap() {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const values = mapMode === 'pollution' ? pollutionField : mapField;
    ctx.clearRect(0,0,120,100);
    if (!values || values.length !== (mapMode === 'pollution' ? 3000 : 12000)) {
      ctx.fillStyle = '#303943'; ctx.fillRect(0,0,120,100); return;
    }
    let min = Infinity, max = -Infinity;
    for (const value of values) { min = Math.min(min,value); max = Math.max(max,value); }
    const span = Math.max(0.01,max-min);
    for (let i=0;i<values.length;i++) {
      const t = (values[i]-min)/span;
      if (mapMode === 'pollution') {
        const intensity = Math.round(30 + 220*t);
        ctx.fillStyle = `rgb(${intensity},${Math.round(45+35*(1-t))},${Math.round(35+20*(1-t))})`;
        const x = Math.floor(i/50)*2, y = (i%50)*2;
        ctx.fillRect(x,y,2,2);
      } else {
        const red = Math.round(35 + 210*t);
        const blue = Math.round(220 - 175*t);
        ctx.fillStyle = `rgb(${red},75,${blue})`;
        const x = Math.floor(i/100), y = i%100;
        ctx.fillRect(x,y,1,1);
      }
    }
  }
  onMount(() => { drawMap(); });
  $effect(() => { micropolisReactive.mapRevision; mapField; pollutionField; mapMode; if (open) drawMap(); });
  function points(field: string) {
    const vals = rows.map(row => Number((row as Record<string, unknown>)[field] ?? 0));
    if (!vals.length) return '';
    const max = Math.max(1,...vals.map(Math.abs));
    return vals.map((value,index) => `${rows.length <= 1 ? 50 : 8 + index*84/(rows.length-1)},${46 - value/max*38}`).join(' ');
  }
</script>

{#if open}
  <div class="stats-backdrop" role="presentation" onclick={close}></div>
  <section class="stats-window" role="dialog" aria-modal="true" aria-labelledby="stats-title">
    <header><div><h2 id="stats-title">Conseil municipal · Données de la ville</h2><p>{micropolisReactive.cityName} · {micropolisReactive.cityYear}</p></div><button class="close" aria-label="Fermer" onclick={close}>×</button></header>
    <nav class="tabs"><button class:active={tab==='statistics'} onclick={() => tab='statistics'}>Statistiques · 12 mois</button><button class:active={tab==='cartography'} onclick={() => tab='cartography'}>Cartographie</button></nav>
    {#if tab === 'statistics'}
      <div class="stats-body">
        <aside class="series-list"><strong>Courbes à afficher</strong>{#each series as item}<label><input type="checkbox" bind:checked={selected[item.id]} /><i style:background={item.color}></i>{item.label}</label>{/each}</aside>
        <div class="chart-area">
          <div class="chart-heading"><strong>Historique mensuel</strong><span>{rows.length}/12 mois · courbes normalisées séparément</span></div>
          <svg viewBox="0 0 100 52" preserveAspectRatio="none" role="img" aria-label="Courbes des indicateurs mensuels">
            <line x1="8" y1="8" x2="92" y2="8"/><line x1="8" y1="27" x2="92" y2="27"/><line x1="8" y1="46" x2="92" y2="46"/>
            {#each series as item}{#if selected[item.id] && rows.length}<polyline points={points(item.field)} fill="none" stroke={item.color} stroke-width="1.1" vector-effect="non-scaling-stroke"/>{/if}{/each}
          </svg>
          <div class="month-axis">{#each rows as row}<span>{months[row.month]}</span>{/each}</div>
          {#if rows.length === 0}<p class="empty">Les données apparaîtront au fil des prochains changements de mois. L'historique ne reconstitue pas les mois antérieurs.</p>{:else}
            <div class="data-table"><div class="data-head"><span>Mois</span><span>R / C / I / A</span><span>Activités R/C/I</span><span>Population</span><span>Pollution</span><span>Trésorerie</span><span>Récolte locale</span><span>Importations</span><span>MAR</span><span>ELE</span><span>CER</span><span>VIT</span><span>Dernière récolte</span></div>
            {#each rows as row}<div><span>{months[row.month]} {row.year}</span><span>{Math.round(row.rPressure)} / {Math.round(row.cPressure)} / {Math.round(row.iPressure)} / {Math.round(row.aPressure)}</span><span>{Math.round(row.rActivity)}/{Math.round(row.cActivity)}/{Math.round(row.iActivity)}</span><span>{Math.round(row.population).toLocaleString('fr-FR')}</span><span>{row.pollution.toFixed(1)}</span><span>{Math.round(row.treasury).toLocaleString('fr-FR')} $</span><span>{row.localProductionTonnes.toFixed(1)} t</span><span>{row.importsTonnes.toFixed(1)} t</span><span>{(row.productionMAR ?? 0).toFixed(1)} t</span><span>{(row.productionELE ?? 0).toFixed(1)} t</span><span>{(row.productionCER ?? 0).toFixed(1)} t</span><span>{(row.productionVIT ?? 0).toFixed(1)} t</span><span>{row.harvestDate ?? '—'}</span></div>{/each}</div>
          {/if}
        </div>
      </div>
    {:else}
      <div class="map-body"><h3>Cartes thématiques de la ville</h3><div class="map-switch"><button class:active={mapMode==='pollution'} onclick={() => mapMode='pollution'}>Pollution</button><button class:active={mapMode==='temperature'} onclick={() => mapMode='temperature'}>Température locale</button></div><p>{mapMode === 'pollution' ? 'Pollution spatiale issue de pollutionDensityMap, déjà calculée et lissée par le moteur Micropolis (résolution 60 × 50, affichée à 120 × 100).' : 'Influence thermique locale calculée depuis les contributions des constructions et le lissage 3×3.'}</p><canvas bind:this={canvas} width="120" height="100"></canvas><div class="map-legend"><span>{mapMode === 'pollution' ? 'Pollution faible' : 'Influence plus fraîche'}</span><span>{mapMode === 'pollution' ? 'Pollution forte' : 'Influence plus chaude'}</span></div></div>
    {/if}
    <footer><span>Les séries commencent à être collectées à partir de cette version.</span><button onclick={close}>Fermer</button></footer>
  </section>
{/if}

<style>
.stats-backdrop{position:fixed;inset:0;z-index:45;background:#0009}
.stats-window{position:fixed;z-index:46;left:50%;top:50%;transform:translate(-50%,-50%);width:min(980px,94vw);max-height:88vh;overflow:auto;background:#111b27;color:#edf2f7;border:1px solid #536274;border-radius:8px;box-shadow:0 18px 60px #000b;font:13px ui-monospace,monospace}
header{display:flex;justify-content:space-between;align-items:center;padding:14px 18px;border-bottom:1px solid #394858}h2{font-size:17px;margin:0}header p{margin:4px 0 0;color:#aab8c7}.close{font-size:24px;background:none;border:0;color:inherit;cursor:pointer}
.tabs{display:flex;gap:6px;padding:10px 16px;border-bottom:1px solid #394858}.tabs button,footer button{background:#26374a;color:inherit;border:1px solid #536274;padding:7px 12px;border-radius:4px;cursor:pointer}.tabs button.active{background:#46617d}
.stats-body{display:grid;grid-template-columns:210px 1fr;gap:16px;padding:16px}.series-list{display:flex;flex-direction:column;gap:9px}.series-list label{display:flex;gap:7px;align-items:center}.series-list i{width:9px;height:9px;border-radius:50%}.chart-heading{display:flex;justify-content:space-between;color:#c5d2df}svg{width:100%;height:230px;margin-top:12px;background:#0b131d;border:1px solid #334354}svg line{stroke:#334354;stroke-width:.35}.month-axis{display:flex;justify-content:space-between;color:#9eb0c2}.empty{color:#c6a96a;line-height:1.5}.data-table{margin-top:14px;max-height:230px;overflow:auto}.data-table>div{display:grid;grid-template-columns:1fr 1.4fr 1.3fr 1fr 1.2fr 1fr 1fr 1fr 1fr 1fr 1fr 1fr 1.2fr;gap:8px;padding:6px;border-bottom:1px solid #293847;font-size:11px}.data-head{font-weight:bold;color:#a9c5df}.map-body{padding:18px}.map-body p{max-width:760px;line-height:1.5;color:#bac7d3}.map-switch{display:flex;gap:8px;margin:10px 0}.map-switch button{background:#26374a;color:inherit;border:1px solid #536274;padding:6px 10px;border-radius:4px;cursor:pointer}.map-switch button.active{background:#46617d}.map-body canvas{display:block;width:min(720px,100%);height:auto;image-rendering:pixelated;border:1px solid #596a7a;background:#28323d}.map-legend{display:flex;justify-content:space-between;width:min(720px,100%);font-size:11px;color:#b9c9d8;margin-top:6px}footer{display:flex;justify-content:space-between;align-items:center;padding:10px 16px;border-top:1px solid #394858;color:#9fb0c0;font-size:11px}
@media(max-width:650px){.stats-body{grid-template-columns:1fr}.series-list{display:grid;grid-template-columns:1fr 1fr}.stats-window{max-height:94vh}}
</style>