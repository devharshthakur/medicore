import { defineConfig } from 'vitepress';

export default defineConfig({
  title: 'MedCore HMS',
  description: 'Documentation for the MedCore hospital management platform.',
  base: '/medicore/',
  themeConfig: {
    nav: [
      { text: 'Guide', link: '/guide/setup' },
      { text: 'Architecture', link: '/architecture/overview' },
      { text: 'Workspace', link: '/workspace/web' },
      { text: 'Reference', link: '/reference/environment' },
      { text: 'PRD', link: '/prd' },
    ],
    sidebar: [
      {
        text: 'Start here',
        items: [
          { text: 'About MedCore', link: '/guide/about' },
          { text: 'Local development setup', link: '/guide/setup' },
          { text: 'Run with Docker', link: '/guide/docker' },
        ],
      },
      {
        text: 'Architecture',
        items: [{ text: 'System overview', link: '/architecture/overview' }],
      },
      {
        text: 'Workspace',
        items: [
          { text: 'Web app', link: '/workspace/web' },
          { text: 'API', link: '/workspace/api' },
          { text: 'Organization package', link: '/workspace/organization' },
          { text: 'Shared package', link: '/workspace/shared' },
          { text: 'Database package', link: '/workspace/database' },
          { text: 'Root scripts', link: '/workspace/scripts' },
        ],
      },
      {
        text: 'Reference',
        items: [
          { text: 'Environment variables', link: '/reference/environment' },
          {
            text: 'Authentication and onboarding',
            link: '/reference/auth-onboarding',
          },
          {
            text: 'Permissions and authorization',
            link: '/reference/permissions',
          },
        ],
      },
      {
        text: 'Product requirements',
        items: [{ text: 'Product requirements document', link: '/prd' }],
      },
    ],
    socialLinks: [
      { icon: 'github', link: 'https://github.com/devharshthakur/medicore' },
    ],
    editLink: {
      pattern:
        'https://github.com/devharshthakur/medicore/edit/main/apps/docs/:path',
      text: 'Edit this page on GitHub',
    },
    footer: {
      message: 'Released under the MIT License.',
      copyright: 'MedCore HMS',
    },
  },
});
