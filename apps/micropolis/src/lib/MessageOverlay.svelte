<script lang="ts">
	import { micropolisReactive } from '$lib/MicropolisReactive.svelte';
	import { toolState } from '$lib/ToolState.svelte';
	import { civicFacilityToolForType } from '$lib/gameTools';

	let expanded = $state(false);
	const publication = $derived(micropolisReactive.climatePublication);
	const budgetNoticeYear = $derived(micropolisReactive.annualBudgetNoticeYear);
	const civicNeed = $derived(micropolisReactive.civicFacilityNeeds[0] ?? null);
</script>

{#if civicNeed}
	<div class="publication-stack civic-need-stack">
		<div class="message-bar civic-need" role="status" aria-live="polite">
			<span class="publication-tag">DEMANDE DES HABITANTS</span>
			<span class="civic-need-copy">{civicNeed.message}</span>
			<span class="civic-need-cost">Construction : {civicNeed.constructionCost.toLocaleString('fr-FR')} $ · Entretien annuel : {civicNeed.annualMaintenanceCost.toLocaleString('fr-FR')} $</span>
			<button class="civic-need-action" type="button" onclick={() => {
				const tool = civicFacilityToolForType(civicNeed.typeId);
				if (tool) toolState.setActiveTool(tool);
			}}>Construire</button>
		</div>
	</div>
{/if}
{#if micropolisReactive.budgetVoteNoticeYear !== null}
	<div class="publication-stack budget-vote-stack">
		<div class="message-bar budget-vote" role="status" aria-live="polite">
			<span class="publication-tag">CONSEIL MUNICIPAL</span>
			<span class="budget-vote-copy">Le budget de {micropolisReactive.budgetVoteNoticeYear} a été voté. Il entrera en vigueur le 1er janvier.</span>
			<button class="budget-vote-close" type="button" onclick={() => micropolisReactive.dismissBudgetVoteNotice()} aria-label="Fermer le message">×</button>
		</div>
	</div>
{/if}
{#if budgetNoticeYear !== null}
	<div class="publication-stack budget-notice-stack">
		<div class="message-bar important budget-notice" role="status" aria-live="polite">
			<span class="publication-tag">CONSEIL MUNICIPAL</span>
			<span class="budget-notice-copy">Le budget de {budgetNoticeYear + 1} se prépare. Les dépenses actuelles restent inchangées jusqu'au 31 décembre.</span>
			<button class="budget-notice-action" type="button" onclick={() => micropolisReactive.openAnnualBudget()}>Préparer le budget {budgetNoticeYear + 1} →</button>
		</div>
	</div>
{/if}
{#if publication}
	<div class="publication-stack">
		<div
			class="message-bar"
			class:important={publication.important}
			aria-live="polite"
			role="status"
		>
			<span class="publication-tag">MÉTÉO · {publication.title}</span>
			<button class="message-text publication-preview" type="button" onclick={() => expanded = !expanded} aria-expanded={expanded}>
				{publication.text}
			</button>
			<button class="message-close" type="button" onclick={() => { micropolisReactive.dismissClimatePublication(publication.id); expanded = false; }} aria-label="Fermer le message" title="Fermer le message">×</button>
		</div>
		{#if expanded}
			<section class="publication-detail" aria-label="Détail du bulletin météo">
				<p>{publication.detail}</p>
			</section>
		{/if}
	</div>
{/if}

<style>
	.publication-stack {
		position: relative;
		z-index: 25;
		flex-shrink: 0;
		width: 100%;
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
	}
	.message-bar {
		flex-shrink: 0;
		z-index: 25;
		min-height: var(--message-bar-height, 2.5rem);
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.65rem;
		width: 100%;
		padding: 0.35rem 0.75rem;
		box-sizing: border-box;
		background: rgba(20, 24, 36, 0.94);
		border-top: 1px solid rgba(255, 255, 255, 0.18);
		color: #f5f5f5;
		font-size: 0.78rem;
		line-height: 1.25;
		text-align: center;
		pointer-events: auto;
	}
	.message-bar.important {
		border-top-color: rgba(255, 120, 80, 0.75);
		background: rgba(48, 16, 12, 0.96);
	}
	.civic-need-stack { border-top: 1px solid rgba(130, 190, 160, .45); }
	.civic-need { flex-wrap: wrap; justify-content: space-between; background: rgba(12, 42, 34, .97); border-top-color: #6bbd9a; }
	.civic-need-copy { flex: 1 1 20rem; text-align: left; }
	.civic-need-cost { flex: 0 0 auto; color: #b6d9c6; font-size: .68rem; }
	.civic-need-action { flex: 0 0 auto; border: 1px solid #78b99a; border-radius: 4px; padding: .3rem .6rem; background: #245c47; color: #fff; font: inherit; font-weight: 800; cursor: pointer; }
	.civic-need-action:hover { background: #31785d; }
	.budget-vote-stack { border-top: 1px solid rgba(130, 190, 160, .45); }
	.budget-vote { justify-content: space-between; background: rgba(12, 42, 34, .97); border-top-color: #6bbd9a; }
	.budget-vote-copy { flex: 1 1 20rem; text-align: left; }
	.budget-vote-close { border: 1px solid #78b99a; border-radius: 4px; background: #245c47; color: white; font: inherit; cursor: pointer; }
	.budget-notice-stack { border-top: 1px solid rgba(255, 180, 90, .45); }
	.budget-notice { flex-wrap: wrap; justify-content: space-between; background: rgba(62, 35, 10, .97); border-top-color: #e4a64d; }
	.budget-notice-copy { flex: 1 1 20rem; text-align: left; }
	.budget-notice-action { flex: 0 0 auto; border: 1px solid #e4b66e; border-radius: 4px; padding: .35rem .65rem; background: #9a5b1d; color: #fff; font: inherit; font-weight: 800; cursor: pointer; }
	.budget-notice-action:hover { background: #b8742c; }
	.publication-tag {
		flex: 0 0 auto;
		max-width: 13rem;
		font-size: 0.68rem;
		font-weight: 800;
		letter-spacing: 0.04em;
		color: #9ed8ff;
	}
	.message-text {
		flex: 0 1 auto;
		min-width: 0;
	}
	.publication-preview {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		border: 0;
		padding: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.message-close {
		flex: 0 0 auto;
		width: 1.8rem;
		height: 1.8rem;
		border: 1px solid rgba(255,255,255,.35);
		border-radius: 4px;
		background: rgba(255,255,255,.12);
		color: #fff;
		font: inherit;
		font-size: 1.2rem;
		line-height: 1;
		cursor: pointer;
	}
	.message-close:hover { background: rgba(255,255,255,.28); }
	.publication-detail {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 100%;
		padding: .55rem .9rem;
		background: rgba(8, 12, 20, .96);
		border: 1px solid rgba(255,255,255,.16);
		color: #d3deef;
		font-size: .75rem;
		text-align: left;
	}
	.publication-detail p { margin: 0; }
	@media (max-width: 700px) {
		.message-bar { justify-content: flex-start; gap: .4rem; font-size: .7rem; }
		.publication-tag { max-width: 8rem; }
	}
</style>
