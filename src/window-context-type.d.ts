export type WindowContext = {
    document: Document;
    HTMLElement: typeof HTMLElement;
    SVGElement: typeof SVGElement;
    MathMLElement: typeof MathMLElement;
    Node: typeof Node;
    customElements: CustomElementRegistry;
};
