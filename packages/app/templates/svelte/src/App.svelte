<script lang="ts">
  import { docsPage } from './docs-page.ts';
  import { docs } from './tsdocurator/generated/client.js';

  const page = $derived(docsPage());

  // The search, the hover cards and the menus start when the page is in the document.
  $effect(() => {
    if (page) {
      docs.mounted();
    }
  });
</script>

<!-- Replace a part with your own component to change it. The key gives each page new elements. -->
{#if page}
  {#key page.key}
    <a class="tdc-skip" href="#main">{page.skip}</a>
    <div class="tdc-part">{@html page.notice}</div>
    <header class="tdc-header">{@html page.header}</header>
    {#if page.bar}
      <nav class="tdc-bar" aria-label={page.bar.label}>{@html page.bar.html}</nav>
    {/if}
    <div class={page.layoutClass}>
      {#if page.sidebar}
        <nav id="tdc-nav" class="tdc-sidebar" aria-label={page.sidebar.label}>
          {@html page.sidebar.html}
        </nav>
      {/if}
      <main id="main" class="tdc-main" tabindex="-1">{@html page.main}</main>
      {#if page.rail}
        <aside id="tdc-rail" class="tdc-rail" aria-label={page.rail.label}>
          {@html page.rail.html}
        </aside>
      {/if}
    </div>
    {#if page.social}
      <nav class="tdc-social" aria-label={page.social.label}>{@html page.social.html}</nav>
    {/if}
  {/key}
{/if}
