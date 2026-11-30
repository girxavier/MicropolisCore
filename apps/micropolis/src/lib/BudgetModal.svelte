<script lang="ts">
  import { micropolisReactive } from '$lib/MicropolisReactive.svelte';
  import { loadScenarioData, saveScenarioData, scheduleAnnualBudget } from '$lib/smcity/scenarioData';

  let tab = $state<'budget'|'statistics'|'cartography'>('budget');
  let tax = $state(7);
  let roads = $state(100);
  let fire = $state(100);
  let police = $state(100);
  let education = $state(15);
  let culture = $state(15);
  let leisure = $state(15);
  let housingPolicy = $state<'affordable'|'balanced'|'market'>('balanced');
  let economyPolicy = $state<'local'|'balanced'|'export'>('balanced');
  let climatePolicy = $state<'adaptation'|'balanced'|'growth'>('balanced');
  let agriculturePolicy = $state<'agroecology'|'balanced'|'intensive'>('balanced');
  let mobilityPolicy = $state<'public'|'balanced'|'road'>('balanced');
  const STORAGE_PREFIX = 'smcity:annual-budget:v2:';
  const open = $derived(micropolisReactive.budgetModalRequested);
  const engine = $derived(micropolisReactive.attachedSimulator?.micropolis);

  function scenarioStorageKey() {
    const id = micropolisReactive.cityFileName || micropolisReactive.cityName || 'default';
    return STORAGE_PREFIX + id.trim().replace(/\\/g, '/').split('/').pop()?.replace(/\.cty$/i, '').toLowerCase();
  }

  function loadDraft() {
    let saved: Record<string, number | string> = {};
    try {
      saved = (JSON.parse(localStorage.getItem(scenarioStorageKey()) ?? '{}') ?? {}) as Record<string, number | string>;
    } catch { /* use the engine's current budget */ }
    tax = typeof saved.tax === 'number' ? saved.tax : engine?.cityTax ?? 7;
    roads = typeof saved.roads === 'number' ? saved.roads : Math.round((engine?.roadPercent ?? 1) * 100);
    fire = typeof saved.fire === 'number' ? saved.fire : Math.round((engine?.firePercent ?? 1) * 100);
    police = typeof saved.police === 'number' ? saved.police : Math.round((engine?.policePercent ?? 1) * 100);
    const scenario = loadScenarioData(micropolisReactive.cityFileName || micropolisReactive.cityName || 'default');
    education = typeof saved.education === 'number' ? saved.education : scenario.municipalBudgetPolicy?.education ?? 15;
    culture = typeof saved.culture === 'number' ? saved.culture : scenario.municipalBudgetPolicy?.culture ?? 15;
    leisure = typeof saved.leisure === 'number' ? saved.leisure : scenario.municipalBudgetPolicy?.leisure ?? 15;
    housingPolicy = (saved.housingPolicy as typeof housingPolicy) ?? scenario.municipalPolicy?.housing ?? 'balanced';
    economyPolicy = (saved.economyPolicy as typeof economyPolicy) ?? scenario.municipalPolicy?.economy ?? 'balanced';
    climatePolicy = (saved.climatePolicy as typeof climatePolicy) ?? scenario.municipalPolicy?.climate ?? 'balanced';
    agriculturePolicy = (saved.agriculturePolicy as typeof agriculturePolicy) ?? scenario.municipalPolicy?.agriculture ?? 'balanced';
    mobilityPolicy = (saved.mobilityPolicy as typeof mobilityPolicy) ?? scenario.municipalPolicy?.mobility ?? 'balanced';
  }

  $effect(() => {
    if (open && engine) { tab = 'budget'; loadDraft(); }
  });

  function persist() {
    // These are still draft choices. Nothing is written to the active city
    // policy or engine until the player presses the annual vote button.
    localStorage.setItem(scenarioStorageKey(), JSON.stringify({
      tax, roads, fire, police, education, culture, leisure,
      housingPolicy, economyPolicy, climatePolicy, agriculturePolicy, mobilityPolicy
    }));
  }

  function apply() {
    if (!engine) return;
    const scenarioId = micropolisReactive.cityFileName || micropolisReactive.cityName || 'default';
    const scenario = loadScenarioData(scenarioId);
    saveScenarioData(scheduleAnnualBudget(scenario, {
      effectiveYear: micropolisReactive.cityYear + 1,
      tax: Number(tax), roads: Number(roads), fire: Number(fire), police: Number(police),
      education: Number(education), culture: Number(culture), leisure: Number(leisure),
      municipalPolicy: {
        housing: housingPolicy, economy: economyPolicy, climate: climatePolicy,
        agriculture: agriculturePolicy, mobility: mobilityPolicy
      }
    }));
    localStorage.removeItem(scenarioStorageKey());
    micropolisReactive.voteAnnualBudget();
  }
</script>

{#if open}
  <div class="budget-backdrop" role="presentation"></div>
  <div class="budget-modal" role="dialog" aria-labelledby="budget-title" aria-modal="true">
    <header>
      <div>
        <h2 id="budget-title">Conseil municipal · Vote du budget</h2>
        <p>Décembre {micropolisReactive.cityYear} · Vote pour application en janvier {micropolisReactive.cityYear + 1}</p>
      </div>
    </header>
    <nav class="tabs">
      <button class:active={tab==='budget'} onclick={() => tab='budget'}>Budget</button>
      <button class:active={tab==='statistics'} onclick={() => { tab='statistics'; micropolisReactive.openStatistics('statistics'); }}>Statistiques</button>
      <button class:active={tab==='cartography'} onclick={() => { tab='cartography'; micropolisReactive.openStatistics('cartography'); }}>Cartographie</button>
    </nav>
    {#if tab === 'budget'}
      <div class="budget-content">
        <p>Trésorerie disponible : <strong>{Math.round(micropolisReactive.totalFunds).toLocaleString('fr-FR')} $</strong>. Le conseil vote le taux de taxe global et les moyens accordés aux services. Le vote ferme cette fenêtre ; le budget actuel reste en vigueur jusqu'au 31 décembre et les nouvelles mesures prennent effet le 1er janvier suivant. Le moteur ajuste les dépenses existantes si les recettes ne suffisent pas.</p>
        <h3>Fiscalité générale</h3>
        <label class="setting"><span>Taxes locales <strong>{tax}%</strong></span><input type="range" min="0" max="20" step="1" bind:value={tax} oninput={persist}/></label>
        <h3>Services municipaux</h3>
        <label class="setting"><span>Routes <strong>{roads}%</strong></span><input type="range" min="0" max="100" step="5" bind:value={roads} oninput={persist}/></label>
        <label class="setting"><span>Police <strong>{police}%</strong></span><input type="range" min="0" max="100" step="5" bind:value={police} oninput={persist}/></label>
        <label class="setting"><span>Pompiers <strong>{fire}%</strong></span><input type="range" min="0" max="100" step="5" bind:value={fire} oninput={persist}/></label>
        <h3>Politiques à développer</h3>
        <label class="setting"><span>Éducation <strong>{education}%</strong></span><input type="range" min="0" max="100" step="5" bind:value={education} oninput={persist}/></label>
        <label class="setting"><span>Culture <strong>{culture}%</strong></span><input type="range" min="0" max="100" step="5" bind:value={culture} oninput={persist}/></label>
        <label class="setting"><span>Loisirs <strong>{leisure}%</strong></span><input type="range" min="0" max="100" step="5" bind:value={leisure} oninput={persist}/></label>
        <p class="future-note">Les crédits éducation, culture et loisirs sont conservés dans le scénario. Leurs effets de service seront activés avec les écoles et équipements correspondants.</p>
        <h3>Questionnaire politique annuel</h3>
        <p>Tu peux modifier ces orientations chaque année ou conserver les choix précédents. Elles influencent progressivement l'attractivité des secteurs.</p>
        <label class="policy-setting"><span>Logement</span><select bind:value={housingPolicy} onchange={persist}><option value="affordable">Logement abordable</option><option value="balanced">Équilibre</option><option value="market">Marché immobilier libre</option></select></label>
        <label class="policy-setting"><span>Économie</span><select bind:value={economyPolicy} onchange={persist}><option value="local">Priorité au marché local</option><option value="balanced">Équilibre</option><option value="export">Industrie et exportation</option></select></label>
        <label class="policy-setting"><span>Climat</span><select bind:value={climatePolicy} onchange={persist}><option value="adaptation">Adaptation climatique</option><option value="balanced">Équilibre</option><option value="growth">Croissance prioritaire</option></select></label>
        <label class="policy-setting"><span>Agriculture</span><select bind:value={agriculturePolicy} onchange={persist}><option value="agroecology">Agroécologie</option><option value="balanced">Équilibre</option><option value="intensive">Intensification</option></select></label>
        <label class="policy-setting"><span>Mobilité</span><select bind:value={mobilityPolicy} onchange={persist}><option value="public">Mobilités collectives</option><option value="balanced">Équilibre</option><option value="road">Réseau routier</option></select></label>
        <div class="budget-facts"><span>Effet routes : {engine?.roadEffect ?? '—'}</span><span>Police : {engine?.policeEffect ?? '—'}</span><span>Pompiers : {engine?.fireEffect ?? '—'}</span></div>
      </div>
      <footer><button class="primary" onclick={apply}>Vote budget</button></footer>
    {:else}
      <div class="budget-content"><p>Les fenêtres statistiques et cartographiques s'ouvrent au-dessus du conseil. Ferme-les pour revenir au vote du budget.</p></div>
      <footer><button onclick={() => tab='budget'}>Retour au budget</button><button class="primary" onclick={apply}>Vote budget</button></footer>
    {/if}
  </div>
{/if}

<style>
.budget-backdrop{position:fixed;inset:0;z-index:40;background:#0009}
.budget-modal{position:fixed;z-index:41;left:50%;top:50%;transform:translate(-50%,-50%);width:min(680px,94vw);max-height:88vh;overflow:auto;background:#111b27;color:#edf2f7;border:1px solid #536274;border-radius:8px;box-shadow:0 18px 60px #000b;font:13px ui-monospace,monospace}
header{display:flex;justify-content:space-between;align-items:center;padding:14px 18px;border-bottom:1px solid #394858}h2{font-size:17px;margin:0}header p{margin:4px 0 0;color:#aab8c7}
.tabs{display:flex;gap:6px;padding:10px 16px;border-bottom:1px solid #394858}.tabs button,footer button{background:#26374a;color:inherit;border:1px solid #536274;padding:7px 12px;border-radius:4px;cursor:pointer}.tabs button.active{background:#46617d}
.budget-content{padding:16px;line-height:1.45}.budget-content p{margin:0 0 13px;color:#c1ceda}.budget-content h3{margin:16px 0 6px;padding-bottom:4px;border-bottom:1px solid #394858;color:#dcecff;font-size:12px;text-transform:uppercase;letter-spacing:.04em}
.setting{display:block;margin:10px 0}.setting span{display:flex;justify-content:space-between}.setting input{width:100%;margin-top:6px;accent-color:#7ca8d8}.future-note{font-size:11px;color:#a9bac9!important;margin-top:12px!important}
.policy-setting{display:grid;grid-template-columns:7rem 1fr;align-items:center;gap:8px;margin:8px 0;color:#c1ceda;font-size:11px}
.policy-setting select{min-width:0;padding:5px 7px;border:1px solid #536274;border-radius:4px;background:#1f3046;color:#edf2f7;font:inherit}
.budget-facts{display:flex;flex-wrap:wrap;gap:14px;margin-top:14px;padding-top:10px;border-top:1px solid #394858;color:#a9bac9;font-size:11px}
footer{display:flex;justify-content:flex-end;gap:8px;padding:12px 16px;border-top:1px solid #394858}.primary{background:#3d6489}
</style>
