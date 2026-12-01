<template>
  <RouterView />
</template>

<style>
body {
  margin: 0;
  background: var(--p-surface-900);
  color: var(--p-text-color);
  font-family: 'Inter Variable', system-ui, sans-serif;
  font-size: 1rem;
}
h1,
h2 {
  font-family: 'Lora Variable', serif;
}
a {
  color: var(--p-primary-color);
  text-underline-offset: 3px;
}
a:hover {
  color: var(--p-primary-hover-color);
}
input:-webkit-autofill {
  -webkit-text-fill-color: var(--p-form-field-color);
  box-shadow: 0 0 0 1000px var(--p-form-field-background) inset;
  caret-color: var(--p-form-field-color);
}
</style>
