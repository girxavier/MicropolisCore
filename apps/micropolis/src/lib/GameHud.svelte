<script lang="ts">
	import { micropolisReactive } from '$lib/MicropolisReactive.svelte';
	import { toolState } from '$lib/ToolState.svelte';
	import { editorModeState } from '$lib/EditorMode.svelte';

	const funds = $derived(micropolisReactive.totalFunds);
	const monthNames = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
	const dateLabel = $derived(
		`${monthNames[micropolisReactive.cityMonth] ?? 'Mois'} ${micropolisReactive.cityYear} · ${cityLabel(micropolisReactive.cityFileName) || micropolisReactive.cityName || 'Micropolis'}`
	);

	const simLabel = $derived(
		editorModeState.active
			? 'Temps figé'
			: micropolisReactive.simPaused
				? 'En pause'
				: `Vitesse ${micropolisReactive.gameSpeedIndex + 1}`
	);
	const taxLabel = $derived(`Tax ${micropolisReactive.cityTax}%`);

    function cityLabel(path: string): string {
        const slug = path.split('/').pop()?.replace(/\.cty$/, '') ?? path;
        const labels: Record<string, string> = {
            marseille: 'Marseille',
            gap: 'Gap',
            orleans: 'Orléans',
            brest: 'Brest',
            toulouse: 'Toulouse'
        };
        return labels[slug] ?? slug;
    }

    function selectCity(event: Event) {
        const select = event.currentTarget as HTMLSelectElement;
        micropolisReactive.loadCity(select.value);
    }

</script>

<div class="game-hud" aria-live="polite">
    <div class="hud-row hud-city">
        <select class="hud-city-select" value={micropolisReactive.cityFileName}
                onchange={selectCity} aria-label="Ville">
            <option value="" disabled>Scénario en cours</option>
            {#each micropolisReactive.cityFileNames as city}
                <option value={city}>{cityLabel(city)}</option>
            {/each}
        </select>
    </div>
	<div class="hud-row hud-row-primary">
{#if editorModeState.active}
		<span class="hud-funds">ÉDITION LIBRE</span>
{:else}
		<span class="hud-funds">${funds.toLocaleString()}</span>
{/if}
		<span class="hud-date" title={dateLabel}>{dateLabel}</span>
	</div>
    <div class="hud-row hud-climate" aria-label="Températures et météo de la ville">
        <span class="climate-reading">
            <span class="climate-label">MIN</span>
            <strong>{micropolisReactive.climateReady ? `${micropolisReactive.temperatureMin.toFixed(1)} °C` : '—'}</strong>
        </span>
        <span class="climate-reading climate-max">
            <span class="climate-label">MAX</span>
            <strong>{micropolisReactive.climateReady ? `${micropolisReactive.temperatureMax.toFixed(1)} °C` : '—'}</strong>
        </span>
    </div>
    {#if micropolisReactive.climateWeather}
        <div class="hud-weather" aria-label="Météo de la semaine"><strong>{micropolisReactive.climateWeather.label}</strong></div>
    {/if}
    {#if micropolisReactive.latestAgriculturalMonth}
        <div class="hud-agriculture" aria-label="Bilan agricole du mois">
            <span>RÉCOLTE LOCALE</span><strong>{micropolisReactive.latestAgriculturalMonth.foodBalance.localProductionTonnes.toFixed(1)} t</strong>
            <span>IMPORTATIONS</span><strong>{micropolisReactive.latestAgriculturalMonth.foodBalance.importsRequiredTonnes.toFixed(1)} t</strong>
            <span>STOCK FIN DE MOIS</span><strong>{micropolisReactive.latestAgriculturalMonth.closingFoodStockTonnes.toFixed(1)} t</strong>
            <span>MARAÎCHAGE / ÉLEVAGE</span><strong>{micropolisReactive.latestAgriculturalMonth.productionTonnesByType.MAR.toFixed(1)} / {micropolisReactive.latestAgriculturalMonth.productionTonnesByType.ELE.toFixed(1)} t</strong>
            <span>CÉRÉALES / VIGNE</span><strong>{micropolisReactive.latestAgriculturalMonth.productionTonnesByType.CER.toFixed(1)} / {micropolisReactive.latestAgriculturalMonth.productionTonnesByType.VIT.toFixed(1)} t</strong>
            <span>DERNIÈRE RÉCOLTE</span><strong>{micropolisReactive.latestAgriculturalMonth.harvestDate ?? '—'}</strong>
        </div>
    {/if}
    <div class="hud-row hud-city-climate-index" aria-label="Indice climat de la carte">
        <span>INDICE CLIMAT</span>
        <strong>{micropolisReactive.cityClimateIndex === null ? '—' : `${micropolisReactive.cityClimateIndex >= 0 ? '+' : ''}${micropolisReactive.cityClimateIndex.toFixed(1)}`}</strong>
    </div>
	<div class="hud-row hud-meta">
		<span class="hud-rci">
			<span class="rci-item"><span class="rci-letter">R</span> {micropolisReactive.demandR}</span>
			<span class="rci-item"><span class="rci-letter">C</span> {micropolisReactive.demandC}</span>
			<span class="rci-item"><span class="rci-letter">I</span> {micropolisReactive.demandI}</span>
			<span class="rci-item agricultural-demand" title="Pression agricole calculée à partir des besoins alimentaires, des récoltes locales et des stocks. Les importations ne réduisent pas le déficit local."><span class="rci-letter">A</span> {micropolisReactive.demandA}</span>
		</span>
		<span class="hud-tax">{taxLabel}</span>
		<span class="hud-speed" class:paused={micropolisReactive.simPaused}>{simLabel}</span>
	</div>
	{#if toolState.lastToolFeedback}
		<div class="hud-feedback">{toolState.lastToolFeedback}</div>
	{/if}
</div>

<style>
	.game-hud {
		position: absolute;
		top: 0.5rem;
		left: 0.5rem;
		z-index: 20;
		pointer-events: none;
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 0.85rem;
		line-height: 1.35;
		color: #f4f4f0;
		background: rgba(8, 12, 20, 0.82);
		border: 1px solid rgba(255, 255, 255, 0.15);
		border-radius: 6px;
		padding: 0.45rem 0.65rem;
		width: 20.5rem;
		box-sizing: border-box;
		backdrop-filter: blur(4px);
	}

	.hud-row {
		display: grid;
		gap: 0.5rem;
	}

.hud-city {
        margin-bottom: 0.3rem;
    }

    .hud-city-select {
        width: 100%;
        border: 1px solid rgba(255, 255, 255, 0.18);
        border-radius: 3px;
        padding: 0.18rem 0.3rem;
        background: rgba(31, 48, 70, 0.95);
        color: #f4f4f0;
        font: inherit;
        font-size: 0.75rem;
        pointer-events: auto;
    }

	.hud-row-primary {
		grid-template-columns: 7.25rem 1fr;
		align-items: baseline;
	}

.hud-climate {
        margin-top: 0.35rem;
        grid-template-columns: 1fr 1fr;
        gap: 0.4rem;
        font-size: 0.82rem;
    }

    .hud-weather {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        justify-content: space-between;
        gap: 0.2rem 0.5rem;
        margin-top: 0.22rem;
        padding: 0.2rem 0.35rem;
        border-radius: 3px;
        background: rgba(105, 165, 220, 0.14);
        color: #dcecff;
        font-size: 0.68rem;
        font-variant-numeric: tabular-nums;
    }

    .hud-weather strong {
        color: #b8dcff;
        font-size: 0.75rem;
    }

    .climate-reading {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        padding: 0.18rem 0.35rem;
        border-radius: 3px;
        background: rgba(255, 255, 255, 0.08);
        font-variant-numeric: tabular-nums;
    }

    .climate-label {
        color: #a9c8ef;
        font-size: 0.68rem;
        font-weight: 700;
    }

    .climate-max .climate-label {
        color: #f4b77b;
    }

    .hud-city-climate-index {
        margin-top: 0.2rem;
        grid-template-columns: 1fr auto;
        align-items: baseline;
        padding: 0.18rem 0.35rem;
        border-radius: 3px;
        background: rgba(120, 190, 145, 0.12);
        color: #c9f3d5;
        font-size: 0.76rem;
        font-variant-numeric: tabular-nums;
    }

	.hud-agriculture { display:grid; grid-template-columns:1fr auto; gap:0.12rem 0.6rem; margin-top:0.25rem; padding:0.25rem 0.35rem; background:rgba(130,180,105,.12); color:#d5e8c5; font-size:.68rem; font-variant-numeric:tabular-nums; }
	.hud-meta {
		margin-top: 0.25rem;
		grid-template-columns: 1fr 4.25rem 4.5rem;
		align-items: baseline;
		font-size: 0.75rem;
		color: #dce4f8;
	}

	.hud-rci {
		display: flex;
		flex-wrap: wrap;
		gap: 0.65rem;
		font-variant-numeric: tabular-nums;
	}

	.rci-item {
		display: inline-flex;
		align-items: baseline;
		gap: 0.35rem;
	}

	.agricultural-demand .rci-letter { color: #a6d88c; }

	.rci-letter {
		font-weight: 700;
		min-width: 0.65rem;
	}

	.hud-funds,
	.hud-date,
	.hud-tax,
	.hud-speed {
		font-variant-numeric: tabular-nums;
	}

	.hud-date {
		text-align: right;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.hud-tax,
	.hud-speed {
		text-align: right;
	}

	.hud-feedback {
		margin-top: 0.35rem;
		padding-top: 0.3rem;
		border-top: 1px solid rgba(255, 255, 255, 0.2);
		font-size: 0.78rem;
		font-weight: 600;
		color: #ffc840;
	}

	.hud-funds {
		font-weight: 700;
		color: #9cf59c;
	}

	.paused {
		color: #ffb347;
	}
</style>
