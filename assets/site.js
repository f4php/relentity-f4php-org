const codeText = new WeakMap();
const codeToken = /(?<comment>\/\/[^\n]*|^#[^\[\n][^\n]*)|(?<string>'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")|(?<variable>\$[a-zA-Z_]\w*)|(?<keyword>\b(?:use|as|class|extends|public|private|const|static|function|return|if|else|throw|new|match|fn|int|string|array|void|bool|null|true|false|import|from|let|async|await)\b)|(?<call>\b[a-zA-Z_]\w*(?=\s*\())|(?<number>\b\d+\b)/gm;

function highlight(text) {
  const fragment = document.createDocumentFragment();
  let end = 0;

  for (const match of text.matchAll(codeToken)) {
    fragment.append(text.slice(end, match.index));
    const token = document.createElement('span');
    const type = Object.keys(match.groups).find(key => match.groups[key] !== undefined);
    token.className = 'token-' + type;
    token.textContent = match[0];
    fragment.append(token);
    end = match.index + match[0].length;
  }

  fragment.append(text.slice(end));
  return fragment;
}

for (const code of document.querySelectorAll('pre code')) {
  const text = code.textContent;
  codeText.set(code, text);
  if (!code.closest('.editor')) {
    code.replaceChildren(highlight(text));
    continue;
  }

  code.replaceChildren();
  text.split('\n').forEach((line, index) => {
    const number = document.createElement('span');
    number.className = 'line-number';
    number.setAttribute('aria-hidden', 'true');
    number.textContent = index + 1;
    if (index > 0) code.append('\n');
    code.append(number, highlight(line));
  });
}

const tabs = [...document.querySelectorAll('[data-editor-tab]')];

if (tabs.length) {
  const tabList = tabs[0].parentElement;
  tabList.setAttribute('role', 'tablist');
  tabList.hidden = false;

  function activate(selected) {
    for (const tab of tabs) {
      const current = tab === selected;
      const panel = document.getElementById(tab.getAttribute('aria-controls'));
      tab.setAttribute('aria-selected', String(current));
      tab.tabIndex = current ? 0 : -1;
      panel.hidden = !current;
    }
  }

  for (const tab of tabs) {
    tab.setAttribute('role', 'tab');
    const panel = document.getElementById(tab.getAttribute('aria-controls'));
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    tab.addEventListener('click', () => {
      activate(tab);
      tab.focus();
    });
  }

  tabList.addEventListener('keydown', event => {
    const current = tabs.indexOf(event.target);
    if (current === -1) return;
    let next;
    switch (event.key) {
      case 'ArrowLeft': next = (current + tabs.length - 1) % tabs.length; break;
      case 'ArrowRight': next = (current + 1) % tabs.length; break;
      case 'Home': next = 0; break;
      case 'End': next = tabs.length - 1; break;
      default: return;
    }
    event.preventDefault();
    activate(tabs[next]);
    tabs[next].focus();
  });

  activate(tabs[0]);
}

const copyStatus = document.querySelector('[data-copy-status]');

for (const button of document.querySelectorAll('[data-copy]')) {
  if (!navigator.clipboard || !copyStatus) break;
  const code = button.closest('.code-block').querySelector('pre code');
  let reset;
  button.hidden = false;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(codeText.get(code));
      copyStatus.textContent = 'Code copied to clipboard.';
      button.setAttribute('data-copied', '');
      button.title = 'Copied';
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(code);
      copyStatus.textContent = 'Code selected. Use your keyboard to copy it.';
      button.removeAttribute('data-copied');
      button.title = 'Code selected. Use your keyboard to copy it.';
    }
    clearTimeout(reset);
    reset = setTimeout(() => {
      button.removeAttribute('data-copied');
      button.title = 'Copy code';
      copyStatus.textContent = '';
    }, 2500);
  });
}

const filter = document.querySelector('[data-recipe-filter]');

if (filter) {
  const cards = [...document.querySelectorAll('[data-recipe]')];
  const status = document.querySelector('[data-filter-status]');
  const empty = document.querySelector('[data-filter-empty]');
  const searchText = cards.map(card => (card.textContent + ' ' + card.dataset.recipe).toLowerCase());

  function updateRecipes(announce = true) {
    const terms = filter.value.trim().toLowerCase().split(/\s+/);
    let count = 0;
    cards.forEach((card, index) => {
      const matches = terms.every(term => searchText[index].includes(term));
      card.hidden = !matches;
      if (matches) count++;
    });
    if (announce) status.textContent = count === 1 ? '1 recipe found' : count + ' recipes found';
    empty.hidden = count !== 0;
  }

  filter.closest('.recipe-filter').hidden = false;
  filter.addEventListener('input', updateRecipes);
  filter.addEventListener('search', updateRecipes);
  filter.addEventListener('keydown', event => {
    if (event.key === 'Escape' && filter.value) {
      event.preventDefault();
      filter.value = '';
      updateRecipes();
    }
  });
  updateRecipes(false);
}
