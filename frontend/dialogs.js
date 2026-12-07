import { h, Teleport } from 'vue';
import { NCard } from 'naive-ui';

// Django and the billing/profile scripts keep references to these elements.
// Moving them into the card slots preserves those references and form ownership.
function contentSlot(nodes) {
    if (!nodes.length) return undefined;
    return () => h('div', {
        class: 'soy-card-slot',
        onVnodeMounted: ({ el }) => el.append(...nodes),
    });
}

export function dialogCards(body) {
    const cards = [...body.querySelectorAll('dialog.soy-dialog, dialog#soy-menu-search')].map((dialog, index) => {
        const children = [...dialog.children];
        const header = children.find(node => node.matches('header'));
        const footer = children.find(node => node.matches('footer, .soy-search-help'));
        const slots = {
            header: contentSlot(header ? [header] : []),
            default: contentSlot(children.filter(node => node !== header && node !== footer)),
            footer: contentSlot(footer ? [footer] : []),
        };
        return () => h(Teleport, { to: dialog, key: 'dialog-' + index }, [
            h(NCard, {
                class: 'soy-dialog-card',
                headerClass: 'soy-card-header',
                contentClass: 'soy-card-content',
                footerClass: 'soy-card-footer',
                segmented: { content: Boolean(header), footer: Boolean(footer) },
                onVnodeMounted: () => dialog.classList.add('soy-card-dialog'),
            }, slots),
        ]);
    });
    return () => cards.map(render => render());
}
