interface MermaidApi {
  initialize(options: {
    startOnLoad: boolean;
    theme: 'default' | 'dark';
  }): void;
  render(
    id: string,
    source: string
  ): Promise<{ svg: string; bindFunctions?: (element: HTMLElement) => void }>;
}

let mermaidLoader: Promise<MermaidApi> | undefined;
let mermaidRenderCount = 0;

function decodeHtmlEntities(value: string) {
  return value
    .replaceAll('&amp;gt;', '>')
    .replaceAll('&amp;lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&lt;', '<')
    .replaceAll('&amp;', '&');
}

function loadMermaid() {
  mermaidLoader ??= import('mermaid').then(({ default: mermaid }) => mermaid);
  return mermaidLoader;
}

function currentMermaidTheme(): 'default' | 'dark' {
  const prefersDark =
    typeof matchMedia !== 'undefined' &&
    matchMedia('(prefers-color-scheme: dark)').matches;
  return prefersDark ? 'dark' : 'default';
}

/**
 * Registers the `<mermaid-diagram>` custom element once in the browser so
 * Markdown Mermaid fences render lazily on demand.
 */
export function registerMermaidElement(): void {
  if (
    typeof HTMLElement === 'undefined' ||
    typeof customElements === 'undefined' ||
    customElements.get('mermaid-diagram')
  ) {
    return;
  }

  // Defer Mermaid rendering to a custom element because articles may be
  // prerendered statically or loaded asynchronously on the client.
  customElements.define('mermaid-diagram', MermaidDiagramElement);
}

class MermaidDiagramElement extends HTMLElement {
  #renderToken = 0;
  #source = '';
  #themeMedia?: MediaQueryList;
  #onThemeChange = () => {
    void this.#render();
  };

  connectedCallback() {
    if (!this.#source) {
      this.#source = decodeHtmlEntities(this.textContent ?? '').trim();
    }
    if (typeof matchMedia !== 'undefined') {
      this.#themeMedia = matchMedia('(prefers-color-scheme: dark)');
      this.#themeMedia.addEventListener('change', this.#onThemeChange);
    }
    void this.#render();
  }

  disconnectedCallback() {
    this.#renderToken++;
    this.#themeMedia?.removeEventListener('change', this.#onThemeChange);
  }

  async #render() {
    if (!this.#source) {
      return;
    }

    const token = ++this.#renderToken;
    try {
      const mermaid = await loadMermaid();
      if (token !== this.#renderToken) {
        return;
      }

      mermaid.initialize({
        startOnLoad: false,
        theme: currentMermaidTheme()
      });

      const { svg, bindFunctions } = await mermaid.render(
        `mermaid-${++mermaidRenderCount}`,
        this.#source
      );

      if (token !== this.#renderToken) {
        return;
      }

      this.innerHTML = svg;
      bindFunctions?.(this);
    } catch (error) {
      console.error('Failed to render Mermaid diagram:', error);
    }
  }
}
