import { defineConfig } from 'vitepress';

export default defineConfig({
  title: 'MedCore HMS',
  description: 'Documentation for the MedCore hospital management platform.',
  base: '/medicore/',
  themeConfig: {
    nav: [
      { text: 'Local setup', link: '/setup' },
      { text: 'Docker', link: '/docker' },
    ],
    sidebar: [
      {
        text: 'Guides',
        items: [
          { text: 'Overview', link: '/' },
          { text: 'Local setup', link: '/setup' },
          { text: 'Self-hosting with Docker', link: '/docker' },
        ],
      },
      {
        text: 'Design',
        items: [{ text: 'Authentication', link: '/dd/authentication' }],
      },
    ],
    socialLinks: [{ icon: 'github', link: 'https://github.com/devharshthakur/medicore' }],
    editLink: {
      pattern: 'https://github.com/devharshthakur/medicore/edit/main/docs/:path',
      text: 'Edit this page on GitHub',
    },
    footer: {
      message: 'Released under the MIT License.',
      copyright: 'MedCore HMS',
    },
  },
});
