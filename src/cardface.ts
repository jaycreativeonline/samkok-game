import { CARD_DEFS, SUIT_SYMBOL, isRed, type Card } from '../shared/engine';

const RANK = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

/** A card drawn exactly like the cards in your hand (picture, suit, name, rules), for popups. */
export function cardFace(c: Card, extra = ''): string {
  const def = CARD_DEFS[c.def];
  return `<div class="card face-card ${isRed(c) ? 'red' : ''} kind-${def.kind} ${extra}">
    <span class="c-art" style="background-image:url('${import.meta.env.BASE_URL}art/cards-shadow/${c.def}.jpg')"></span>
    <span class="c-corner">${SUIT_SYMBOL[c.suit]}${RANK[c.rank]}</span>
    <span class="c-name">${esc(def.name)}</span>
    <span class="c-text">${esc(def.text)}</span>
  </div>`;
}
