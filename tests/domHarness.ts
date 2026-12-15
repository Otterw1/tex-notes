/**
 * A deliberately small DOM used by theorem renderer tests. It implements only
 * the nodes and methods the production renderer touches: elements, text,
 * children, classList, style, tag and `.class` selectors, a documentElement
 * (CodeMirror reads its style while loading), TreeWalker text filtering,
 * replaceWith, after and the append/replaceChildren family. It is not a
 * general DOM replacement.
 */

export type TestNode = TestText | TestElement;

export class TestText {
  readonly nodeType = 3;
  parentNode: TestElement | null = null;

  constructor(public data: string) {}

  get textContent(): string {
    return this.data;
  }

  get nodeValue(): string {
    return this.data;
  }

  set nodeValue(value: string) {
    this.data = value;
  }

  get parentElement(): TestElement | null {
    return this.parentNode;
  }

  replaceWith(...nodes: Array<TestNode | string>): void {
    const parent = this.parentNode;
    if (!parent) return;

    const index = parent.childNodes.indexOf(this);
    if (index < 0) return;

    parent.childNodes.splice(index, 1);
    this.parentNode = null;
    insertAt(parent, index, nodes);
  }
}

class TestStyle {
  display = "";

  removeProperty(name: string): void {
    if (name === "display") this.display = "";
  }
}

class TestClassList {
  constructor(private readonly element: TestElement) {}

  private values(): string[] {
    return this.element.className.split(/\s+/).filter(Boolean);
  }

  private write(values: string[]): void {
    this.element.className = values.join(" ");
  }

  add(...names: string[]): void {
    this.write([...new Set([...this.values(), ...names])]);
  }

  remove(...names: string[]): void {
    const removed = new Set(names);
    this.write(this.values().filter((value) => !removed.has(value)));
  }

  contains(name: string): boolean {
    return this.values().includes(name);
  }
}

export class TestElement {
  readonly nodeType = 1;
  readonly tagName: string;
  readonly classList: TestClassList;
  readonly style = new TestStyle();
  className = "";
  parentNode: TestElement | null = null;
  childNodes: TestNode[] = [];

  constructor(tagName: string) {
    this.tagName = tagName.toUpperCase();
    this.classList = new TestClassList(this);
  }

  get children(): TestElement[] {
    return this.childNodes.filter((child): child is TestElement => child instanceof TestElement);
  }

  get childElementCount(): number {
    return this.children.length;
  }

  get parentElement(): TestElement | null {
    return this.parentNode;
  }

  get textContent(): string {
    return this.childNodes.map((child) => child.textContent).join("");
  }

  set textContent(value: string) {
    this.replaceChildren(new TestText(value));
  }

  appendChild<T extends TestNode>(node: T): T {
    if (node.parentNode) {
      node.parentNode.childNodes = node.parentNode.childNodes.filter((child) => child !== node);
    }
    node.parentNode = this;
    this.childNodes.push(node);
    return node;
  }

  append(...nodes: Array<TestNode | string>): void {
    for (const node of nodes) this.appendChild(typeof node === "string" ? new TestText(node) : node);
  }

  replaceChildren(...nodes: Array<TestNode | string>): void {
    for (const child of this.childNodes) child.parentNode = null;
    this.childNodes = [];
    this.append(...nodes);
  }

  replaceWith(...nodes: Array<TestNode | string>): void {
    const parent = this.parentNode;
    if (!parent) return;

    const index = parent.childNodes.indexOf(this);
    if (index < 0) return;

    parent.childNodes.splice(index, 1);
    this.parentNode = null;
    insertAt(parent, index, nodes);
  }

  cloneNode(deep = false): TestElement {
    const copy = new TestElement(this.tagName);
    copy.className = this.className;
    if (deep) {
      for (const child of this.childNodes) {
        copy.appendChild(child instanceof TestElement ? child.cloneNode(true) : new TestText(child.data));
      }
    }
    return copy;
  }

  after(...nodes: Array<TestNode | string>): void {
    const parent = this.parentNode;
    if (!parent) return;

    const index = parent.childNodes.indexOf(this);
    if (index < 0) return;
    insertAt(parent, index + 1, nodes);
  }

  /** Supports tag selectors and `.class` selectors used by the renderer. */
  querySelectorAll(selector: string): TestElement[] {
    const matches = (element: TestElement): boolean =>
      selector.startsWith(".")
        ? element.classList.contains(selector.slice(1))
        : element.tagName === selector.toUpperCase();
    const found: TestElement[] = [];

    const visit = (element: TestElement): void => {
      for (const child of element.children) {
        if (matches(child)) found.push(child);
        visit(child);
      }
    };
    visit(this);
    return found;
  }

  querySelector(selector: string): TestElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
}

function insertAt(parent: TestElement, index: number, nodes: Array<TestNode | string>): void {
  const inserted: TestNode[] = [];
  for (const node of nodes) {
    const candidate = typeof node === "string" ? new TestText(node) : node;
    if (candidate instanceof TestElement && candidate.tagName === "#FRAGMENT") {
      inserted.push(...candidate.childNodes);
      candidate.childNodes = [];
    } else {
      inserted.push(candidate);
    }
  }
  for (const node of inserted) node.parentNode = parent;
  parent.childNodes.splice(index, 0, ...inserted);
}

export interface TestTreeWalker {
  nextNode(): TestNode | null;
}

export interface TestDocument {
  /** CodeMirror reads `document.documentElement.style` while loading. */
  documentElement: TestElement;
  createElement(tag: string): TestElement;
  createTextNode(text: string): TestText;
  createDocumentFragment(): TestElement;
  createTreeWalker(
    root: TestElement,
    whatToShow: number,
    filter: { acceptNode(node: TestNode): number }
  ): TestTreeWalker;
}

/** Install the test DOM as the global `document` used by Obsidian renderers. */
export function installTestDom(): TestDocument {
  const document: TestDocument = {
    documentElement: new TestElement("html"),
    createElement: (tag) => new TestElement(tag),
    createTextNode: (text) => new TestText(text),
    createDocumentFragment: () => new TestElement("#fragment"),
    createTreeWalker(root, whatToShow, filter) {
      const nodes: TestNode[] = [];
      const visit = (element: TestElement): void => {
        for (const child of element.childNodes) {
          if (child instanceof TestText) {
            if ((whatToShow & 4) !== 0 && filter.acceptNode(child) === 1) nodes.push(child);
          } else {
            visit(child);
          }
        }
      };
      visit(root);

      let index = 0;
      return { nextNode: () => nodes[index++] ?? null };
    },
  };

  (globalThis as unknown as { document: TestDocument }).document = document;
  (globalThis as unknown as { Node: unknown }).Node = { TEXT_NODE: 3, ELEMENT_NODE: 1 };
  (globalThis as unknown as { NodeFilter: unknown }).NodeFilter = {
    SHOW_TEXT: 4,
    FILTER_ACCEPT: 1,
    FILTER_REJECT: 2,
    FILTER_SKIP: 3,
  };
  return document;
}

export function removeTestDom(): void {
  delete (globalThis as unknown as { document?: TestDocument }).document;
  delete (globalThis as unknown as { Node?: unknown }).Node;
  delete (globalThis as unknown as { NodeFilter?: unknown }).NodeFilter;
}
