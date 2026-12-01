import 'vue-router';

declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent;
  export default component;
}
declare module 'vue-router' {
  interface RouteMeta {
    guestOnly?: boolean;
    public?: boolean;
  }
}
