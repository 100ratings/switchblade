/**
 * @file runtime-helpers.js * @purpose Lazy-init helpers (\`v\`) and factory wrapper (\`Vt\`) preserved from legacy app.js.
   * @sync deploy-marker 2026-06-24-backup-import-boot-fix-v1
 * @depends None.
 * @sideEffects None.
 */

export const v = (t, o) => () => (t && (o = t((t = 0))), o);

export const Vt = (t, o) => () => (
  o || t((o = { exports: {} }).exports, o),
  o.exports
);
