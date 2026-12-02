import { describe, it, expect } from 'vitest';
import { isAllowedGroupSignal } from './groupCall';
import { isSignalFromPeer, incomingPeerFromServer } from './webrtcCall';
import { contentToParagraphs } from './chapterParagraphs';

describe('isAllowedGroupSignal', () => {
  const allowed = new Set(['a', 'b']);
  it('accepte un participant connu de l appel en cours', () => {
    expect(isAllowedGroupSignal('g1', allowed, 'g1', 'a')).toBe(true);
  });
  it('ignore un emetteur inconnu', () => {
    expect(isAllowedGroupSignal('g1', allowed, 'g1', 'intrus')).toBe(false);
  });
  it('ignore un autre groupe ou aucun appel', () => {
    expect(isAllowedGroupSignal('g1', allowed, 'g2', 'a')).toBe(false);
    expect(isAllowedGroupSignal(null, allowed, 'g1', 'a')).toBe(false);
  });
});

describe('appel 1-1', () => {
  it('filtre les evenements par interlocuteur', () => {
    expect(isSignalFromPeer('p1', 'p1')).toBe(true);
    expect(isSignalFromPeer('p1', 'p2')).toBe(false);
    expect(isSignalFromPeer(null, 'p1')).toBe(false);
  });
  it("utilise l'id serveur et ignore un profil d'un autre id", () => {
    expect(incomingPeerFromServer('u1', { id: 'admin', name: 'Admin' })).toEqual({ id: 'u1' });
    expect(incomingPeerFromServer('u1', { id: 'u1', name: 'Ana' })).toEqual({ id: 'u1', name: 'Ana', avatar: undefined });
    expect(incomingPeerFromServer('u1', undefined)).toEqual({ id: 'u1' });
  });
});

describe('contentToParagraphs (XSS)', () => {
  it('neutralise les balises et attributs dangereux', () => {
    const out = contentToParagraphs('<p>Salut <img src=x onerror=alert(1)><b onclick="x()">gras</b></p><script>alert(1)</script>');
    const html = out.map((p) => p.html).join('');
    expect(html).not.toMatch(/onerror|onclick|<img|<script/i);
    expect(html).toContain('<b>gras</b>');
  });
});
