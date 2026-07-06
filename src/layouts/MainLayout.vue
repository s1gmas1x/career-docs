<template>
  <q-layout view="hHh lpR fFf">
    <q-header class="app-header">
      <q-toolbar class="toolbar">
        <q-toolbar-title class="brand">
          <span class="brand-mark">CD</span>
          <span>CareerDocs</span>
        </q-toolbar-title>
        <q-badge outline color="primary" class="desktop-only">auto template</q-badge>
      </q-toolbar>
    </q-header>

    <q-page-container>
      <router-view />
    </q-page-container>
  </q-layout>
</template>
