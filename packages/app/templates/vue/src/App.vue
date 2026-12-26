<script setup lang="ts">
import { useDocs } from './use-docs.ts';

const page = useDocs();
</script>

<!-- Replace a part with your own component to change it. The key gives each page new elements. -->
<template>
  <div v-if="page" :key="page.key" class="tdc-part">
    <a class="tdc-skip" href="#main">{{ page.skip }}</a>
    <div class="tdc-part" v-html="page.notice"></div>
    <header class="tdc-header" v-html="page.header"></header>
    <nav v-if="page.bar" class="tdc-bar" :aria-label="page.bar.label" v-html="page.bar.html"></nav>
    <div :class="page.layoutClass">
      <nav
        v-if="page.sidebar"
        id="tdc-nav"
        class="tdc-sidebar"
        :aria-label="page.sidebar.label"
        v-html="page.sidebar.html"
      ></nav>
      <main id="main" class="tdc-main" tabindex="-1" v-html="page.main"></main>
      <aside
        v-if="page.rail"
        id="tdc-rail"
        class="tdc-rail"
        :aria-label="page.rail.label"
        v-html="page.rail.html"
      ></aside>
    </div>
    <nav
      v-if="page.social"
      class="tdc-social"
      :aria-label="page.social.label"
      v-html="page.social.html"
    ></nav>
  </div>
</template>
