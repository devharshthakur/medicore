import { defineConfig } from 'vitepress';

export default defineConfig({
  title: 'MedCore HMS',
  description: 'Documentation for the MedCore hospital management platform.',
  base: '/medicore/',
  themeConfig: {
    nav: [
      { text: 'About', link: '/about' },
      { text: 'Local setup', link: '/setup' },
      { text: 'Docker', link: '/docker' },
    ],
    sidebar: [
      {
        text: 'Guides',
        items: [
          { text: 'About', link: '/about' },
          { text: 'Local setup', link: '/setup' },
          { text: 'Environment variables', link: '/environment' },
          { text: 'Run with Docker', link: '/docker' },
        ],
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
