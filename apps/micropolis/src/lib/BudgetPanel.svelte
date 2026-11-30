<script lang="ts">
  import { micropolisReactive } from '$lib/MicropolisReactive.svelte';
  import { getCivicFacilitySpec } from '$lib/smcity/civicFacilities';
  import { isBudgetPreparationMonth, loadScenarioData, normalizeScenarioId, saveScenarioData, scheduleAnnualBudget } from '$lib/smcity/scenarioData';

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

  const engine = $derived(micropolisReactive.attachedSimulator?.micropolis);
  const editable = $derived(isBudgetPreparationMonth(micropolisReactive.cityMonth));
  const scenarioId = $derived(micropolisReactive.cityFileName || micropolisReactive.cityName || 'default');
  const storageKey = $derived('smcity:annual-budget:v2:' + normalizeScenarioId(scenarioId));
  const targetYear = $derived(micropolisReactive.cityYear + 1);
  const activePolicy = $derived.by(() => {
    void micropolisReactive.budgetRevision;
    void micropolisReactive.cityYear;
    return loadScenarioData(scenarioId);
  });
  const activeBudget = $derived.by(() => {
    void micropolisReactive.budgetRevision;
    void micropolisReactive.cityYear;
    void micropolisReactive.cityMonth;
    return {
      tax: engine?.cityTax ?? tax,
      roads: Math.round((engine?.roadPercent ?? 1) * 100),
      police: Math.round((engine?.policePercent ?? 1) * 100),
      fire: Math.round((engine?.firePercent ?? 1) * 100),
      education: activePolicy.municipalBudgetPolicy?.education ?? 15,
      culture: activePolicy.municipalBudgetPolicy?.culture ?? 15,
      leisure: activePolicy.municipalBudgetPolicy?.leisure ?? 15
    };
  });
  const annualFinance = $derived.by(() => {
    // Mirrors Micropolis::collectTax(): annual taxFund = totalPop * landValueAverage / 120 * cityTax * FLevels.
    const level = Math.max(0, Math.min(2, (engine?.gameLevel as unknown as { value: number })?.value ?? 0));
    const revenueFactor = [1.4, 1.2, 0.8][level];
    const roadFactor = [0.7, 0.9, 1.2][level];
    const taxRevenue = Math.floor(((engine?.totalPop ?? 0) * (engine?.landValueAverage ?? 0) / 120) * Number(tax) * revenueFactor);
    const roadBase = Math.floor(((engine?.roadTotal ?? 0) + (engine?.railTotal ?? 0) * 2) * roadFactor);
    const policeBase = Math.floor((engine?.policeStationPop ?? 0) * 100);
    const fireBase = Math.floor((engine?.fireStationPop ?? 0) * 100);
    const civicMaintenance = Object.values(loadScenarioData(scenarioId).civicFacilities ?? {}).reduce(
      (sum, facility) => sum + (getCivicFacilitySpec(facility.typeId)?.annualMaintenanceCost ?? 0), 0
    );
    const serviceExpenses = Math.floor(roadBase * Number(roads) / 100) + Math.floor(policeBase * Number(police) / 100) + Math.floor(fireBase * Number(fire) / 100);
    return { taxRevenue, serviceExpenses, civicMaintenance, balance: taxRevenue - serviceExpenses - civicMaintenance };
  });
  const monthLabel = $derived(micropolisReactive.cityMonth === 10 ? 'novembre' : 'décembre');

  function loadValues() {
    const scenario = loadScenarioData(scenarioId);
    const pending = editable && scenario.pendingAnnualBudget?.effectiveYear === targetYear
      ? scenario.pendingAnnualBudget : null;
    let saved: Record<string, number | string> = {};
    if (editable) {
      try { saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}') as Record<string, number | string>; }
      catch { saved = {}; }
    }
    tax = typeof saved.tax === 'number' ? saved.tax : pending?.tax ?? engine?.cityTax ?? 7;
    roads = typeof saved.roads === 'number' ? saved.roads : pending?.roads ?? Math.round((engine?.roadPercent ?? 1) * 100);
    fire = typeof saved.fire === 'number' ? saved.fire : pending?.fire ?? Math.round((engine?.firePercent ?? 1) * 100);
    police = typeof saved.police === 'number' ? saved.police : pending?.police ?? Math.round((engine?.policePercent ?? 1) * 100);
    education = typeof saved.education === 'number' ? saved.education : pending?.education ?? scenario.municipalBudgetPolicy?.education ?? 15;
    culture = typeof saved.culture === 'number' ? saved.culture : pending?.culture ?? scenario.municipalBudgetPolicy?.culture ?? 15;
    leisure = typeof saved.leisure === 'number' ? saved.leisure : pending?.leisure ?? scenario.municipalBudgetPolicy?.leisure ?? 15;
    housingPolicy = (saved.housingPolicy as typeof housingPolicy) ?? pending?.municipalPolicy.housing ?? scenario.municipalPolicy?.housing ?? 'balanced';
    economyPolicy = (saved.economyPolicy as typeof economyPolicy) ?? pending?.municipalPolicy.economy ?? scenario.municipalPolicy?.economy ?? 'balanced';
    climatePolicy = (saved.climatePolicy as typeof climatePolicy) ?? pending?.municipalPolicy.climate ?? scenario.municipalPolicy?.climate ?? 'balanced';
    agriculturePolicy = (saved.agriculturePolicy as typeof agriculturePolicy) ?? pending?.municipalPolicy.agriculture ?? scenario.municipalPolicy?.agriculture ?? 'balanced';
    mobilityPolicy = (saved.mobilityPolicy as typeof mobilityPolicy) ?? pending?.municipalPolicy.mobility ?? scenario.municipalPolicy?.mobility ?? 'balanced';
  }

  $effect(() => {
    void micropolisReactive.budgetRevision;
    void micropolisReactive.cityYear;
    void micropolisReactive.cityMonth;
    void scenarioId;
    if (engine) loadValues();
  });

  function persist() {
    if (!editable || typeof localStorage === 'undefined') return;
    localStorage.setItem(storageKey, JSON.stringify({
      tax, roads, fire, police, education, culture, leisure,
      housingPolicy, economyPolicy, climatePolicy, agriculturePolicy, mobilityPolicy
    }));
  }

  function validateProposal() {
    if (!engine || !editable) return;
    const scenario = loadScenarioData(scenarioId);
    saveScenarioData(scheduleAnnualBudget(scenario, {
      effectiveYear: targetYear,
      tax: Number(tax), roads: Number(roads), fire: Number(fire), police: Number(police),
      education: Number(education), culture: Number(culture), leisure: Number(leisure),
      municipalPolicy: {
        housing: housingPolicy, economy: economyPolicy, climate: climatePolicy,
        agriculture: agriculturePolicy, mobility: mobilityPolicy
      }
    }));
    if (typeof localStorage !== 'undefined') localStorage.removeItem(storageKey);
    micropolisReactive.refreshBudgetPanel();
    micropolisReactive.announceBudgetVote(targetYear);
    micropolisReactive.closeStatistics();
  }
</script>

<section class="budget-panel" aria-label="Budget municipal">
  <header class="budget-heading">
    <div>
      <h3>Budget municipal · {micropolisReactive.cityYear}</h3>
      <p>Trésorerie disponible : <strong>{Math.round(micropolisReactive.totalFunds).toLocaleString('fr-FR')} €</strong></p>
    </div>
    <span class:editable>{editable ? 'PRÉPARATION' : 'CONSULTATION'}</span>
  </header>

  {#if editable}
    <section class="active-budget">
      <h4>Budget actuellement appliqué · {micropolisReactive.cityYear}</h4>
      <div>
        <span>Taxes : <strong>{activeBudget.tax}%</strong></span>
        <span>Routes : <strong>{activeBudget.roads}%</strong></span>
        <span>Police : <strong>{activeBudget.police}%</strong></span>
        <span>Pompiers : <strong>{activeBudget.fire}%</strong></span>
        <span>Éducation : <strong>{activeBudget.education}%</strong></span>
        <span>Culture : <strong>{activeBudget.culture}%</strong></span>
        <span>Loisirs : <strong>{activeBudget.leisure}%</strong></span>
      </div>
    </section>
  {/if}

  <p class="budget-rule">
    Le budget affiché reste celui de l'année en cours. En novembre et décembre, tu peux préparer celui de {targetYear} ;
    aucune de ces modifications ne change les dépenses de {micropolisReactive.cityYear}.
    Le nouveau budget entre en vigueur le 1er janvier {targetYear}.
  </p>

  {#if editable}
    <p class="budget-window">Période de préparation : {monthLabel} {micropolisReactive.cityYear} · Budget prévisionnel {targetYear}</p>
  {:else}
    <p class="budget-window">Budget en vigueur · Modifications ouvertes uniquement en novembre et décembre.</p>
  {/if}

  <section class="annual-finance" aria-label="Prévision financière annuelle">
    <h4>Prévision financière annuelle · {editable ? targetYear : micropolisReactive.cityYear}</h4>
    <div><span>Recettes fiscales estimées</span><strong>{annualFinance.taxRevenue.toLocaleString('fr-FR')} €</strong></div>
    <div><span>Routes, police et pompiers</span><strong>−{annualFinance.serviceExpenses.toLocaleString('fr-FR')} €</strong></div>
    <div><span>Entretien des bâtiments civiques</span><strong>−{annualFinance.civicMaintenance.toLocaleString('fr-FR')} €</strong></div>
    <div class="annual-balance"><span>Solde annuel estimé</span><strong>{annualFinance.balance.toLocaleString('fr-FR')} €</strong></div>
    <p>Recettes calculées avec la formule fiscale du moteur Micropolis et le taux sélectionné. Les dépenses de services suivent les financements choisis ; les politiques éducation, culture et loisirs sont des orientations, pas encore des prélèvements monétaires autonomes.</p>
  </section>
  <div class="budget-grid">
    <section>
      <h4>{editable ? `Prévisionnel ${targetYear} · Fiscalité` : 'Fiscalité générale'}</h4>
      <label class="setting"><span>Taxes locales <strong>{tax}%</strong></span><input type="range" min="0" max="20" step="1" bind:value={tax} disabled={!editable} oninput={persist}/></label>
    </section>
    <section>
      <h4>Services municipaux</h4>
      <label class="setting"><span>Routes <strong>{roads}%</strong></span><input type="range" min="0" max="100" step="5" bind:value={roads} disabled={!editable} oninput={persist}/></label>
      <label class="setting"><span>Police <strong>{police}%</strong></span><input type="range" min="0" max="100" step="5" bind:value={police} disabled={!editable} oninput={persist}/></label>
      <label class="setting"><span>Pompiers <strong>{fire}%</strong></span><input type="range" min="0" max="100" step="5" bind:value={fire} disabled={!editable} oninput={persist}/></label>
    </section>
    <section>
      <h4>Politiques à développer</h4>
      <label class="setting"><span>Éducation <strong>{education}%</strong></span><input type="range" min="0" max="100" step="5" bind:value={education} disabled={!editable} oninput={persist}/></label>
      <label class="setting"><span>Culture <strong>{culture}%</strong></span><input type="range" min="0" max="100" step="5" bind:value={culture} disabled={!editable} oninput={persist}/></label>
      <label class="setting"><span>Loisirs <strong>{leisure}%</strong></span><input type="range" min="0" max="100" step="5" bind:value={leisure} disabled={!editable} oninput={persist}/></label>
    </section>
  </div>

  <section class="policies">
    <h4>Orientations municipales</h4>
    <p>Les choix préparés ici s'appliqueront eux aussi à partir de janvier {targetYear}.</p>
    <label><span>Logement</span><select bind:value={housingPolicy} disabled={!editable} onchange={persist}><option value="affordable">Logement abordable</option><option value="balanced">Équilibre</option><option value="market">Marché immobilier libre</option></select></label>
    <label><span>Économie</span><select bind:value={economyPolicy} disabled={!editable} onchange={persist}><option value="local">Priorité au marché local</option><option value="balanced">Équilibre</option><option value="export">Industrie et exportation</option></select></label>
    <label><span>Climat</span><select bind:value={climatePolicy} disabled={!editable} onchange={persist}><option value="adaptation">Adaptation climatique</option><option value="balanced">Équilibre</option><option value="growth">Croissance prioritaire</option></select></label>
    <label><span>Agriculture</span><select bind:value={agriculturePolicy} disabled={!editable} onchange={persist}><option value="agroecology">Agroécologie</option><option value="balanced">Équilibre</option><option value="intensive">Intensification</option></select></label>
    <label><span>Mobilité</span><select bind:value={mobilityPolicy} disabled={!editable} onchange={persist}><option value="public">Mobilités collectives</option><option value="balanced">Équilibre</option><option value="road">Réseau routier</option></select></label>
  </section>

  <div class="budget-facts"><span>Routes : {engine?.roadEffect ?? '—'}</span><span>Police : {engine?.policeEffect ?? '—'}</span><span>Pompiers : {engine?.fireEffect ?? '—'}</span></div>
  {#if editable}
    <footer><button class="primary" onclick={validateProposal}>Voter le budget {targetYear}</button></footer>
  {:else}
    <p class="carry-note">Sans nouvelle proposition, le budget de {micropolisReactive.cityYear} sera reconduit pour l'année suivante.</p>
  {/if}
</section>

<style>
.budget-panel{padding:16px;color:#edf2f7;line-height:1.45;font:13px ui-monospace,monospace}
.budget-heading{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
h3{margin:0;font-size:16px}.budget-heading p{margin:4px 0;color:#aab8c7}
.budget-heading>span{padding:4px 7px;border:1px solid #536274;border-radius:4px;color:#aab8c7;font-size:10px;font-weight:800}
.budget-heading>span.editable{border-color:#b78a42;color:#ffd27a}
.active-budget{margin:12px 0;padding:10px 12px;border:1px solid #536274;border-radius:5px;background:#ffffff08}
.active-budget h4{margin:0 0 7px}.active-budget>div{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px 12px;color:#aab8c7;font-size:11px}
.active-budget strong{color:#f0f5dd}
.budget-rule{padding:10px 12px;border-left:3px solid #7899b8;background:#ffffff0b;color:#c5d2df}
.budget-window{color:#e5c27b;font-weight:700}
.annual-finance{margin:12px 0;padding:12px;border:1px solid #536274;border-radius:5px;background:#ffffff08}
.annual-finance h4{margin-bottom:8px}.annual-finance>div{display:flex;justify-content:space-between;gap:12px;padding:4px 0;color:#b9c8d6}
.annual-finance strong{color:#f0f5dd;font-variant-numeric:tabular-nums}.annual-finance .annual-balance{margin-top:5px;padding-top:8px;border-top:1px solid #536274;color:#fff;font-weight:800}
.annual-finance p{margin:8px 0 0;color:#91a5b8;font-size:10px;line-height:1.45}
.budget-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.budget-grid section,.policies{padding:10px 12px;border:1px solid #394858;border-radius:5px}
h4{margin:0 0 8px;color:#dcecff;font-size:12px;text-transform:uppercase;letter-spacing:.04em}
.setting{display:block;margin:10px 0}.setting span{display:flex;justify-content:space-between}.setting input{width:100%;margin-top:6px;accent-color:#7ca8d8}
input:disabled,select:disabled{opacity:.55;cursor:not-allowed}
.policies{margin-top:12px}.policies p{color:#aab8c7;font-size:11px}
.policies label{display:grid;grid-template-columns:8rem 1fr;gap:10px;align-items:center;margin:8px 0}
.policies select{padding:5px 7px;border:1px solid #536274;border-radius:4px;background:#1f3046;color:#edf2f7;font:inherit}
.budget-facts{display:flex;flex-wrap:wrap;gap:14px;margin-top:14px;padding-top:10px;border-top:1px solid #394858;color:#a9bac9;font-size:11px}
footer{display:flex;justify-content:flex-end;margin-top:14px}.primary{background:#3d6489;color:white;border:1px solid #7895b1;padding:8px 14px;border-radius:4px;cursor:pointer;font:inherit;font-weight:700}
.carry-note{color:#a9bac9;font-size:11px}
@media(max-width:650px){.budget-grid{grid-template-columns:1fr}.policies label{grid-template-columns:1fr}}
</style>
