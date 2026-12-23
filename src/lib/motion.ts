/** « Réduire les animations » du système : tout est fixe. */
export const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
