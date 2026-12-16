import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vue from '@vitejs/plugin-vue';
import { apiMarkdown, recipeMarkdown } from './scripts/markdown.js';
import pug from 'pug';
import { defineConfig } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));
const siteUrl = 'https://relentity.f4php.org/';
const siteName = 'Relentity';
const recipesFile = resolve(root, 'templates/recipes.json');

// Each page is an index.pug; the build serves it as index.html at the same path.
const pugPages = [
  'index.pug',
  'compare/index.pug',
  '404.pug',
  ...readdirSync(resolve(root, 'recipes'), { recursive: true })
    .filter(path => path.endsWith('index.pug'))
    .map(path => `recipes/${path}`),
];
const pages = new Map(pugPages.map(page => [
  resolve(root, page.replace(/\.pug$/, '.html')),
  resolve(root, page),
]));

const staticFiles = [
  'assets/dm-sans-OFL.txt',
  'assets/instrument-serif-OFL.txt',
  'examples/projects.sql',
  'favicon.ico',
  'robots.txt',
  '_headers',
  'assets/og-image.png',
];

// The public URL of a page: its folder, with the trailing slash Cloudflare redirects to.
const pageUrl = page => siteUrl + dirname(page).replace(/^\.$/, '').replace(/(.)$/, '$1/');

// The date of the last commit that changed a page's source, for the sitemap and structured data.
// A shallow clone would give every page the date of its one commit, so dates are left out there.
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
let hasHistory = false;
try { hasHistory = git('rev-parse', '--is-shallow-repository') === 'false'; } catch {}
const lastModified = page => (hasHistory && git('log', '-1', '--format=%cI', '--', page)) || null;

// The :esc filter: code samples are written unescaped in Pug. Pug keeps a block's trailing blank lines; drop them.
const escapeHtml = text => text.replace(/\n+$/, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const plainText = html => html.replace(/<[^>]+>/g, '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

// Locals for one page: the relative path to the site root, the recipe list, its canonical URL,
// and for a recipe page its own entry with the next recipe, title and description.
// The 404 page is served at any path, so its links start at the site root and it has no canonical URL.
function pageLocals(pugFile) {
  const recipes = JSON.parse(readFileSync(recipesFile, 'utf8'));
  const page = relative(root, pugFile);
  const site = { siteUrl, siteName };
  if (page === '404.pug') return { ...site, root: '/', recipes, recipe: null, canonical: null, modified: null };
  const pageDir = dirname(page);
  const locals = { ...site, root: pageDir === '.' ? '' : `${relative(pageDir, '.')}/`, recipes, recipe: null, canonical: pageUrl(page), modified: lastModified(page) };
  const match = pageDir.match(/^recipes\/([\w-]+)$/);
  if (match) {
    const index = recipes.findIndex(recipe => recipe.slug === match[1]);
    if (index < 0) throw new Error(`${match[1]} is missing from templates/recipes.json`);
    const recipe = { ...recipes[index], next: recipes[index + 1] ?? null };
    Object.assign(locals, {
      recipe,
      current: 'recipes',
      title: `${recipe.title} | Relentity recipes`,
      description: plainText(recipe.description),
    });
  }
  return locals;
}

function pugPagesPlugin() {
  return {
    name: 'pug-pages',
    enforce: 'pre',
    resolveId(id) {
      return pages.has(id) ? id : null;
    },
    load(id) {
      const pugFile = pages.get(id);
      if (!pugFile) return null;
      const template = pug.compileFile(pugFile, { basedir: root, doctype: 'html', filters: { esc: escapeHtml } });
      for (const file of [pugFile, recipesFile, ...template.dependencies]) this.addWatchFile(file);
      return template(pageLocals(pugFile));
    },
  };
}

export default defineConfig({
  root,
  base: './',
  appType: 'mpa',
  publicDir: false,
  plugins: [
    pugPagesPlugin(),
    vue(),
    {
      // Lists every page except the 404 page; robots.txt points crawlers here.
      name: 'sitemap',
      generateBundle() {
        const entries = pugPages.filter(page => page !== '404.pug')
          .map(page => ({ url: pageUrl(page), modified: lastModified(page) }))
          .sort((a, b) => a.url.localeCompare(b.url))
          .map(({ url, modified }) => `  <url><loc>${url}</loc>${modified ? `<lastmod>${modified}</lastmod>` : ''}</url>`)
          .join('\n');
        this.emitFile({
          type: 'asset',
          fileName: 'sitemap.xml',
          source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`,
        });
      },
    },
    {
      // Each recipe as Markdown next to its page, and llms.txt listing them, for coding agents.
      // Converted from the built HTML, so links and image URLs are final.
      name: 'recipe-markdown',
      enforce: 'post',
      generateBundle(options, bundle) {
        const recipes = JSON.parse(readFileSync(recipesFile, 'utf8'));
        for (const recipe of recipes) {
          const page = `recipes/${recipe.slug}/index.html`;
          if (!bundle[page]) throw new Error(`${page} was not built`);
          this.emitFile({
            type: 'asset',
            fileName: `recipes/${recipe.slug}/index.md`,
            source: recipeMarkdown(bundle[page].source, { pageUrl: pageUrl(page), title: recipe.title, topic: recipe.topic }),
          });
        }
        if (!bundle['index.html']) throw new Error('index.html was not built');
        this.emitFile({
          type: 'asset',
          fileName: 'api.md',
          source: apiMarkdown(bundle['index.html'].source, { pageUrl: siteUrl, title: 'Relentity API reference' }),
        });
        const topics = [...new Set(recipes.map(recipe => recipe.topic))];
        const sections = topics.map(name => `## ${name}\n\n` + recipes
          .filter(recipe => recipe.topic === name)
          .map(recipe => `- [${recipe.title}](${pageUrl(`recipes/${recipe.slug}/index.pug`)}index.md): ${plainText(recipe.description)}`)
          .join('\n'));
        this.emitFile({
          type: 'asset',
          fileName: 'llms.txt',
          source: [
            '# Relentity',
            '> Relentity is a PHP library for PostgreSQL, built on the f4php/db query builder. It is not an ORM: results are plain arrays. An entity class declares its table and how it links to other tables; each query names the relations it needs with with(), and the whole result, related rows included, is one SQL statement built from LATERAL joins and jsonb. Each recipe below is plain Markdown with examples from Basic to Sophisticated, some up to Extreme, built from the same source as its HTML page.',
            'Source code: https://github.com/f4php/relentity (reference README), https://github.com/f4php/db',
            `## API reference\n\n- [Relentity API reference](${siteUrl}api.md): every method and constant of Relentity, with what it does`,
            ...sections,
            `## Optional\n\n- [Relentity overview](${siteUrl}): the philosophy, what Relentity deliberately doesn’t do, the API reference and a FAQ, as HTML\n- [Relentity compared with Laravel and Symfony](${siteUrl}compare/): four tasks with related data in Relentity, Eloquent and Doctrine ORM side by side, as HTML\n- [DB recipes](https://db.f4php.org/llms.txt): the f4php/db query builder that Relentity is built on, with its placeholders and subqueries\n- [f4php recipes](https://f4php.org/llms.txt): recipes for the F4 framework, f4php/db and Relentity within an F4 app`,
          ].join('\n\n') + '\n',
        });
      },
    },
    {
      // Vite writes asset URLs relative to each page; the 404 page needs them from the site root.
      name: 'root-relative-404',
      enforce: 'post',
      generateBundle(options, bundle) {
        const page = bundle['404.html'];
        if (page) page.source = page.source.replace(/(href|src)="\.\/assets\//g, '$1="/assets/');
      },
    },
    {
      name: 'copy-site-downloads',
      buildStart() {
        for (const fileName of staticFiles) {
          const sourcePath = resolve(root, fileName);
          this.addWatchFile(sourcePath);
          this.emitFile({ type: 'asset', fileName, source: readFileSync(sourcePath) });
        }
      },
    },
  ],
  build: {
    outDir: 'public',
    assetsInlineLimit: 0,
    rollupOptions: {
      input: [...pages.keys()],
    },
  },
});
