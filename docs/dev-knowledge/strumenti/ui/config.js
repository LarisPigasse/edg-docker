// Configurazione di tailwind-merge per il tema EDG (la stessa che andrà in @edg/ui)
module.exports = {
  override: { conflictingClassGroups: { 'font-size': [] } },
  extend: {
    theme: {
      shadow: ['themed-default', 'themed-inner', 'themed-sm', 'themed-md', 'themed-lg', 'themed-xl', 'themed-none'],
      animate: ['accordion-down', 'accordion-up', 'comparsa', 'shimmer', 'spinner-pulse'],
    },
    classGroups: {
      // classi tipografiche composte (typography.css): dimensione, peso e colore insieme;
      // gruppo a sé, così non tolgono né vengono tolte da text-*
      'tipografia-edg': [
        'text-page-title', 'text-page-subtitle', 'text-section-title', 'text-section-subtitle',
        'text-element-title', 'text-element-description', 'text-body', 'text-body-sm', 'text-label',
        'text-helper', 'text-caption', 'text-success', 'text-warning', 'text-danger', 'text-info',
        'text-brand', 'text-muted', 'text-emphasis',
      ],
    },
  },
};
