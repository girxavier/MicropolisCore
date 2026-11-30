<script lang="ts">
  import { onMount } from 'svelte';
  import { micropolisReactive } from '$lib/MicropolisReactive.svelte';
  let tab = $state<'budget'|'statistics'|'cartography'>('budget');
  let tax = $state(7);
  let roads = $state(100);
  let fire = $state(100);
  let police = $state(100);
  let autoBudget = $state(true);
  let loaded = $state(false);
  const STORAGE_KEY = 'smcity:annual-budget-pilot:v1';
  const open = $derived(micropolisReactive.budgetModalRequested);
  const engine = $derived(micropolisReactive.attachedSimulator?.micropolis);
  onMount(() => {
    roads = Math.round((engine?.roadPercent ?? 1) * 100);
    fire = Math.round((engine?.firePercent ?? 1) * 100);
    police = Math.round((engine?.policePercent ?? 1) * 100);
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
      if (saved) { tax = saved.tax ?? tax; roads = saved.roads ?? Math.round((engine?.roadPercent ?? 1) * 100); fire = saved.fire ?? Math.round((engine?.firePercent ?? 1) * 100); police = saved.police ?? Math.round((engine?.policePercent ?? 1) * 100); }
      else tax = engine?.cityTax ?? tax;
      autoBudget = engine?.autoBudget ?? true;
    } catch { /* use initial values */ }
    loaded = true;
  });
  $effect(() => {
    if (open && engine) {
      tax = engine.cityTax;
      roads = Math.round(engine.roadPercent * 100);
      fire = Math.round(engine.firePercent * 100);
      police = Math.round(engine.policePercent * 100);
      autoBudget = engine.autoBudget;
    }
  });
  function persist() {
    if (loaded) localStorage.setItem(STORAGE_KEY, JSON.stringify({tax,roads,fire,police}));
  }
  function applyTax() { micropolisReactive.poke.setCityTax(tax); persist(); }
  function applyFunding() {
    if (!engine) return;
    engine.roadPercent = Math.max(0, Math.min(1, roads / 100));
    engine.firePercent = Math.max(0, Math.min(1, fire / 100));
    engine.policePercent = Math.max(0, Math.min(1, police / 100));
    persist();
  }
  function apply() {
    applyTax();
    applyFunding();
    micropolisReactive.poke.setAutoBudget(autoBudget);
    micropolisReactive.poke.doBudget();
  }
  function dismiss() { micropolisReactive.clearBudgetModalRequest(); }
</script>

{#if open}
  <div class="budget-backdrop" role="presentation"></div>
  <section class="budget-modal" role="dialog" aria-labelledby="budget-title" aria-modal="true">
    <header><div><h2 id="budget-title">Conseil municipal · Décembre {micropolisReactive.cityYear}</h2><p>Préparer le budget de l'année suivante</p></div><button class="close" aria-label="Fermer" onclick={dismiss}>×</button></header>
    <nav class="tabs">
      <button class:active={tab==='budget'} onclick={() => tab='budget'}>Budget</button>
      <button class:active={tab==='statistics'} onclick={() => { tab='statistics'; micropolisReactive.openStatistics('statistics'); }}>Statistiques</button>
      <button class:active={tab==='cartography'} onclick={() => { tab='cartography'; micropolisReactive.openStatistics('cartography'); }}>Cartographie</button>
    </nav>
    {#if tab === 'budget'}
      <div class="budget-content">
        <p>Trésorerie actuelle : <strong>{Math.round(micropolisReactive.totalFunds).toLocaleString('fr-FR')} $</strong>. Le taux d'impôt est transmis immédiatement au moteur. Les trois curseurs règlent directement les taux de financement Micropolis (0 à 100 %). Le moteur peut réduire ces taux si les recettes disponibles ne suffisent pas.</p>
        <label class="setting"><span>Impôts locaux <strong>{tax}%</strong></span><input type="range" min="0" max="20" step="1" bind:value={tax} oninput={applyTax}/></label>
        <label class="setting"><span>Routes <strong>{roads}%</strong></span><input type="range" min="0" max="100" step="5" bind:value={roads} oninput={applyFunding}/></label>
        <label class="setting"><span>Pompiers <strong>{fire}%</strong></span><input type="range" min="0" max="100" step="5" bind:value={fire} oninput={applyFunding}/></label>
        <label class="setting"><span>Police <strong>{police}%</strong></span><input type="range" min="0" max="100" step="5" bind:value={police} oninput={applyFunding}/></label>
        <label class="auto"><input type="checkbox" bind:checked={autoBudget} /> Laisser le moteur gérer automatiquement les budgets</label>
        <div class="budget-facts"><span>Effet routes actuel : {engine?.roadEffect ?? '—'}</span><span>Pompiers : {engine?.fireEffect ?? '—'}</span><span>Police : {engine?.policeEffect ?? '—'}</span></div>
      </div>
      <footer><button onclick={dismiss}>Reporter</button><button class="primary" onclick={apply}>Valider le budget et reprendre</button></footer>
    {:else}
      <div class="budget-content"><p>Les fenêtres statistiques et cartographiques s'ouvrent au-dessus du conseil. Fermez-les pour revenir ici et valider le budget.</p></div>
      <footer><button onclick={() => tab='budget'}>Retour au budget</button><button class="primary" onclick={apply}>Valider et reprendre</button></footer>
    {/if}
  </section>
{/if}

<style>
.budget-backdrop{position:fixed;inset:0;z-index:40;background:#0009}.budget-modal{position:fixed;z-index:41;left:50%;top:50%;transform:translate(-50%,-50%);width:min(640px,94vw);max-height:88vh;overflow:auto;background:#111b27;color:#edf2f7;border:1px solid #536274;border-radius:8px;box-shadow:0 18px 60px #000b;font:13px ui-monospace,monospace}
header{display:flex;justify-content:space-between;align-items:center;padding:14px 18px;border-bottom:1px solid #394858}h2{font-size:17px;margin:0}header p{margin:4px 0 0;color:#aab8c7}.close{font-size:24px;background:none;border:0;color:inherit;cursor:pointer}
.tabs{display:flex;gap:6px;padding:10px 16px;border-bottom:1px solid #394858}.tabs button,footer button{background:#26374a;color:inherit;border:1px solid #536274;padding:7px 12px;border-radius:4px;cursor:pointer}.tabs button.active{background:#46617d}.budget-content{padding:16px;line-height:1.5}.budget-content p{margin:0 0 16px;color:#c1ceda}.setting{display:block;margin:14px 0}.setting span{display:flex;justify-content:space-between}.setting input{width:100%;margin-top:7px;accent-color:#7ca8d8}.auto{display:flex;gap:8px;align-items:center;margin-top:18px}.budget-facts{display:flex;flex-wrap:wrap;gap:14px;margin-top:14px;padding-top:10px;border-top:1px solid #394858;color:#a9bac9;font-size:11px}footer{display:flex;justify-content:flex-end;gap:8px;padding:12px 16px;border-top:1px solid #394858}.primary{background:#3d6489}
</style>