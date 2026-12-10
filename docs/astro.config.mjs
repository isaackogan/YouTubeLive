import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightTypeDoc, { typeDocSidebarGroup } from 'starlight-typedoc';
import starlightLinksValidator from 'starlight-links-validator';
import lucode from 'lucode-starlight';
import { visit } from 'unist-util-visit';
import { readFileSync } from 'node:fs';
import { unified } from '@astrojs/markdown-remark';

const base = `/${(process.env.DOCS_BASE || '').replace(/^\/+|\/+$/g, '')}/`.replace('//', '/');
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

// TypeDoc already includes the base in its links; authored Markdown does not.
function prefixLinks() {
  return (tree) => visit(tree, 'link', (node) => {
    if (node.url.startsWith('/') && !node.url.startsWith('//') && !node.url.startsWith(base)) {
      node.url = `${base}${node.url.slice(1)}`;
    }
  });
}

export default defineConfig({
  site: process.env.DOCS_SITE || 'https://ytlc.docs.isaackogan.com',
  base,
  trailingSlash: 'always',
  markdown: { processor: unified({ remarkPlugins: [prefixLinks] }) },
  integrations: [
    starlight({
      title: 'YouTubeLive',
      description: 'Check whether a YouTube channel is live and read its live chat with Node.js. Guides, events, and TypeScript API reference.',
      favicon: '/favicon.svg',
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/isaackogan/YouTubeLive' },
        { icon: 'npm', label: 'npm', href: 'https://www.npmjs.com/package/youtube-live' },
        { icon: 'discord', label: 'Discord', href: 'https://discord.gg/e2XwPNTBBr' },
      ],
      editLink: { baseUrl: 'https://github.com/isaackogan/YouTubeLive/edit/master/docs/' },
      sidebar: [
        { label: 'Start here', items: [
          { label: 'Getting Started', slug: '' },
          { label: 'Live checks', slug: 'getting-started/live-check' },
          { label: 'Connection lifecycle', slug: 'getting-started/connection' },
          { label: 'Migration', slug: 'getting-started/migration' },
        ] },
        { label: 'Configuration', items: [{ autogenerate: { directory: 'configuration' } }] },
        { label: 'Guides', items: [{ autogenerate: { directory: 'guides' } }] },
        { label: 'Events', items: [{ autogenerate: { directory: 'events' } }], collapsed: true },
        { label: 'Advanced', items: [{ autogenerate: { directory: 'advanced' } }], collapsed: true },
        { label: 'Troubleshooting', slug: 'troubleshooting' },
        { label: 'Contributing to the docs', slug: 'contributing' },
        { label: 'Hosting', slug: 'hosting' },
        typeDocSidebarGroup,
      ],
      plugins: [lucode({
        navLinks: [
          { label: 'Docs', link: base },
          { label: 'Events', link: `${base}events/` },
          { label: 'API', link: `${base}api/` },
        ],
        footerText: 'Unofficial project, not affiliated with YouTube or Google LLC. Source on [GitHub](https://github.com/isaackogan/YouTubeLive).',
      }), starlightTypeDoc({
        entryPoints: ['../src/index.ts'],
        tsconfig: '../tsconfig.json',
        output: 'api',
        sidebar: { label: 'API reference', collapsed: true },
        typeDoc: {
          name: `YouTubeLive ${version}`,
          readme: 'none',
          entryFileName: 'index',
          excludePrivate: true,
          excludeProtected: true,
          excludeExternals: true,
          excludeInternal: true,
          validation: { notExported: false },
          sourceLinkTemplate: 'https://github.com/isaackogan/YouTubeLive/blob/master/{path}#L{line}',
        },
      }), starlightLinksValidator()],
    }),
  ],
});
