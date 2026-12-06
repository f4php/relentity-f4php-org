// Markdown versions of built recipe pages, for coding agents. See the recipe-markdown plugin in vite.config.js.
import TurndownService from 'turndown';
import { tables } from 'turndown-plugin-gfm';

// The fence language of a code block, from its caption, or from the code when the caption names no file type.
const languages = [
  [/\.php\b|\bPHP\b|F4\\Config|Config class/, 'php'],
  [/\.pug\b/, 'pug'],
  [/\.sql\b|\bSQL\b/, 'sql'],
  [/\.json\b|\bJSON\b/, 'json'],
  [/\.vue\b/, 'vue'],
  [/\.(m?js|ts)\b|JavaScript/, 'js'],
  [/\.ftl\b/, 'ftl'],
  [/\.ini\b|\.env\b/, 'ini'],
  [/\.ya?ml\b/, 'yaml'],
  [/\b(shell|terminal|bash)\b/i, 'sh'],
];
function fenceLanguage(label, code) {
  const match = languages.find(([pattern]) => pattern.test(label));
  if (match) return match[1];
  if (/^<\?php|\$\w+|->\w|::\w/m.test(code)) return 'php';
  if (/^\s*(composer|npm|php|git|psql|curl) /m.test(code)) return 'sh';
  return '';
}

function converter(pageUrl) {
  const turndown = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-', emDelimiter: '*' });
  turndown.use(tables);
  // Page chrome and visual duplicates: the level badge repeats the heading's hidden "Basic: " prefix.
  turndown.remove(node => node.nodeName === 'BUTTON'
    || node.nodeName === 'NAV'
    || node.classList?.contains('recipe-meta')
    || node.classList?.contains('level-label'));
  turndown.addRule('codeBlock', {
    filter: node => node.classList?.contains('code-block'),
    replacement: (content, node) => {
      const label = node.querySelector('.code-bar span')?.textContent.trim() ?? '';
      const code = node.querySelector('pre code')?.textContent.replace(/\n+$/, '') ?? '';
      const longestFence = Math.max(2, ...(code.match(/`{3,}/g) ?? []).map(fence => fence.length));
      const fence = '`'.repeat(longestFence + 1);
      return `\n\n${label ? `${label}\n\n` : ''}${fence}${fenceLanguage(label, code)}\n${code}\n${fence}\n\n`;
    },
  });
  turndown.addRule('figure', {
    filter: 'figure',
    replacement: (content, node) => {
      const image = node.querySelector('img');
      const caption = turndown.turndown(node.querySelector('figcaption')?.innerHTML ?? '');
      return `\n\n![${image.getAttribute('alt')}](${new URL(image.getAttribute('src'), pageUrl)})\n\n${caption}\n\n`;
    },
  });
  // Links resolve against the HTML page, so the Markdown works wherever it is read.
  turndown.addRule('absoluteLink', {
    filter: node => node.nodeName === 'A' && node.getAttribute('href'),
    replacement: (content, node) => `[${content}](${new URL(node.getAttribute('href'), pageUrl)})`,
  });
  return turndown;
}

// The Markdown of a recipe: its article, introduced by its topic and the HTML page it comes from.
export function recipeMarkdown(html, { pageUrl, title, topic }) {
  const article = html.match(/<article>([\s\S]*)<\/article>/)?.[1];
  if (!article) throw new Error(`${pageUrl} has no article to convert`);
  const body = converter(pageUrl).turndown(article).replace(/\n{3,}/g, '\n\n');
  const [heading, ...rest] = body.split('\n');
  if (heading !== `# ${title}`) throw new Error(`${pageUrl} article starts with "${heading}"`);
  return `${heading}\n\nTopic: ${topic} · HTML: ${pageUrl}\n${rest.join('\n').trimEnd()}\n`;
}

// The Markdown of the homepage's API reference: the #api section, under its own title.
export function apiMarkdown(html, { pageUrl, title }) {
  const section = html.match(/<section class="wrap api" id="api"[^>]*>([\s\S]*?)<section class="wrap lower-section" id="get-started"/)?.[1];
  if (!section) throw new Error(`${pageUrl} has no API reference to convert`);
  const turndown = converter(pageUrl);
  turndown.remove(node => node.classList?.contains('eyebrow'));
  const body = turndown.turndown(section.replace(/<\/section>\s*$/, '')).replace(/\n{3,}/g, '\n\n');
  return `# ${title}\n\nHTML: ${pageUrl}#api\n\n${body.trim()}\n`;
}
