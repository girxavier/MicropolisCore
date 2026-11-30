<script lang="ts">
	import { micropolisReactive } from '$lib/MicropolisReactive.svelte';
	import { toolState } from '$lib/ToolState.svelte';
	import { editorModeState } from '$lib/EditorMode.svelte';

	const funds = $derived(micropolisReactive.totalFunds);
	const monthNames = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
	const monthLabel = $derived(monthNames[micropolisReactive.cityMonth] ?? 'Mois');
	const cityLabelValue = $derived(cityLabel(micropolisReactive.cityFileName) || micropolisReactive.cityName || 'Micropolis');
	const population = $derived(micropolisReactive.populationEstimate);
	const cityHistory = $derived(micropolisReactive.monthlyCityHistory);
	const monthlyPopulationChange = $derived(cityHistory.length > 1 ? cityHistory[cityHistory.length - 1].population - cityHistory[cityHistory.length - 2].population : null);
	const populationChangeLabel = $derived(monthlyPopulationChange === null ? 'En attente du premier relevé' : `${monthlyPopulationChange > 0 ? '+' : ''}${Math.round(monthlyPopulationChange).toLocaleString('fr-FR')} hab.`);
	const dateLabel = $derived(`${monthLabel} ${micropolisReactive.cityYear}`);
	const simLabel = $derived(
		editorModeState.active
			? 'Temps figé'
			: micropolisReactive.simPaused
				? 'En pause'
				: `Vitesse ${micropolisReactive.gameSpeedIndex + 1}`
	);
	const weatherLabel = $derived(micropolisReactive.climateWeather?.label ?? 'Météo indisponible');

	function cityLabel(path: string): string {
		const slug = path.split('/').pop()?.replace(/\.cty$/, '') ?? path;
		const labels: Record<string, string> = {
			marseille: 'Marseille', gap: 'Gap', orleans: 'Orléans',
			brest: 'Brest', toulouse: 'Toulouse'
		};
		return labels[slug] ?? slug;
	}

	function selectCity(event: Event) {
		const select = event.currentTarget as HTMLSelectElement;
		micropolisReactive.loadCity(select.value);
	}
</script>

<div class="game-hud" aria-live="polite">
	<section class="hud-panel city-panel">
		<details open>
			<summary>
				<span>VILLE · {cityLabelValue}</span>
				<strong>{Math.round(population).toLocaleString('fr-FR')} hab.</strong>
			</summary>
			<div class="panel-content">
				<label class="city-select-label">Scénario
					<select class="hud-city-select" value={micropolisReactive.cityFileName} onchange={selectCity} aria-label="Scénario de ville">
						<option value="" disabled>Scénario en cours</option>
						{#each micropolisReactive.cityFileNames as city}
							<option value={city}>{cityLabel(city)}</option>
						{/each}
					</select>
				</label>
				<div class="pressure-row" aria-label="Indices de pression">
					<span><b class="r">R</b> {micropolisReactive.demandR}</span>
					<span><b class="c">C</b> {micropolisReactive.demandC}</span>
					<span><b class="i">I</b> {micropolisReactive.demandI}</span>
					<span><b class="a">A</b> {micropolisReactive.demandA}</span>
				</div>
				<div class="population-monthly" aria-live="polite">
					<span>ÉVOLUTION DEPUIS LE MOIS PRÉCÉDENT</span>
					<strong class:positive={monthlyPopulationChange !== null && monthlyPopulationChange > 0} class:negative={monthlyPopulationChange !== null && monthlyPopulationChange < 0}>{populationChangeLabel}</strong>
				</div>
				<div class="city-finance">
					<span>TRÉSORERIE <strong>{editorModeState.active ? 'ÉDITION LIBRE' : `${funds.toLocaleString('fr-FR')} €`}</strong></span>
					<span>TAXES <strong>{micropolisReactive.cityTax}%</strong></span>
					<span>SIMULATION <strong>{simLabel}</strong></span>
				</div>
			</div>
		</details>
	</section>

	<section class="hud-panel climate-panel">
		<details open>
			<summary>
				<span>CLIMAT · {dateLabel}</span>
				<strong>{weatherLabel} · {micropolisReactive.climateReady ? `${micropolisReactive.temperatureMin.toFixed(1)} / ${micropolisReactive.temperatureMax.toFixed(1)} °C` : '— °C'}</strong>
			</summary>
			<div class="panel-content">
				<div class="climate-readings">
					<span>DATE <strong>{dateLabel}</strong></span>
					<span>T° MIN <strong>{micropolisReactive.climateReady ? `${micropolisReactive.temperatureMin.toFixed(1)} °C` : '—'}</strong></span>
					<span>T° MAX <strong>{micropolisReactive.climateReady ? `${micropolisReactive.temperatureMax.toFixed(1)} °C` : '—'}</strong></span>
					<span>INDICE CLIMATIQUE <strong>{micropolisReactive.cityClimateIndex === null ? '—' : `${micropolisReactive.cityClimateIndex >= 0 ? '+' : ''}${micropolisReactive.cityClimateIndex.toFixed(1)}`}</strong></span>
					<span>MÉTÉO <strong>{weatherLabel}</strong></span>
				</div>
			</div>
		</details>
	</section>

	{#if toolState.lastToolFeedback}
		<div class="hud-feedback">{toolState.lastToolFeedback}</div>
	{/if}
</div>

<style>
	.game-hud {
		position: absolute;
		top: .5rem;
		left: .5rem;
		z-index: 20;
		display: grid;
		gap: .45rem;
		width: min(44rem, calc(100vw - 1rem));
		grid-template-columns: repeat(2, minmax(0, 1fr));
		align-items: start;
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: .78rem;
		line-height: 1.4;
		color: #f4f4f0;
		pointer-events: none;
	}
	.hud-panel {
		background: rgba(8, 12, 20, .88);
		border: 1px solid rgba(255,255,255,.18);
		border-radius: 6px;
		backdrop-filter: blur(4px);
		pointer-events: auto;
		box-shadow: 0 3px 14px #0005;
	}
	details > summary {
		cursor: pointer;
		list-style: none;
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: .6rem;
		padding: .42rem .6rem;
		font-size: .72rem;
		font-weight: 700;
		letter-spacing: .025em;
	}
	details > summary::-webkit-details-marker { display: none; }
	details > summary::after { content: '▾'; color: #a9bfd5; margin-left: auto; }
	details:not([open]) > summary::after { content: '▸'; }
	details > summary strong { color: #e7f1ff; text-align: right; font-variant-numeric: tabular-nums; }
	.panel-content { border-top: 1px solid rgba(255,255,255,.12); padding: .5rem .6rem .58rem; }
	.city-select-label { display: grid; grid-template-columns: 4.5rem 1fr; align-items: center; gap: .5rem; color: #aebed0; font-size: .7rem; }
	.hud-city-select {
		width: 100%; min-width: 0; border: 1px solid #53677e; border-radius: 3px;
		padding: .22rem .35rem; background: #1f3046; color: #f4f4f0; font: inherit; pointer-events: auto;
	}
	.pressure-row { display:flex; justify-content:space-between; gap:.45rem; margin-top:.45rem; padding:.25rem .4rem; background:#ffffff09; font-variant-numeric:tabular-nums; }
	.pressure-row b { margin-right:.15rem; }
	.r { color:#7ecb87; } .c { color:#78b8f1; } .i { color:#efb16c; } .a { color:#b6d982; }
	.population-monthly { display:flex; justify-content:space-between; gap:.4rem; margin-top:.4rem; padding:.3rem .4rem; background:#ffffff0b; color:#aebed0; font-size:.66rem; }
	.population-monthly strong { color:#f1f5fa; font-variant-numeric:tabular-nums; }
	.population-monthly strong.positive { color:#8ed69a; }
	.population-monthly strong.negative { color:#f18a82; }
	.city-finance { display:grid; grid-template-columns:1fr 1fr; gap:.25rem .65rem; margin-top:.45rem; color:#aebed0; font-size:.67rem; }
	.city-finance span { display:flex; justify-content:space-between; gap:.3rem; }
	.city-finance strong { color:#f1f5fa; text-align:right; font-variant-numeric:tabular-nums; }
	.climate-readings { display:grid; grid-template-columns:1fr 1fr; gap:.3rem .6rem; }
	.climate-readings span { display:flex; justify-content:space-between; gap:.35rem; color:#aebed0; font-size:.68rem; }
	.climate-readings strong { color:#f1f5fa; text-align:right; font-variant-numeric:tabular-nums; }
	.climate-readings span:last-child { grid-column:1 / -1; }
	.hud-feedback { grid-column:1 / -1; pointer-events:none; padding:.35rem .5rem; border:1px solid #9c7d39; border-radius:4px; background:#332a17e8; color:#ffd36d; font-size:.75rem; font-weight:600; }
	@media (max-width: 760px) {
		.game-hud { width: min(22rem, calc(100vw - 1rem)); grid-template-columns: minmax(0, 1fr); }
	}
</style>
