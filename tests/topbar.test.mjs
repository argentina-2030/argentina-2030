import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('top bar keeps Novedades and Modo avión without the generic Compartir button',()=>{
 const html=fs.readFileSync('public/index.html','utf8');
 const top=html.slice(html.indexOf('<div class="topline">'),html.indexOf('<div id="club-live-banner"'));
 assert(top.startsWith('<div class="topline">'));
 assert.match(top,/data-action="nav:news"/);
 assert.match(top,/data-action="offlinemodal">Modo avión/);
 assert.doesNotMatch(top,/data-action="nav:share"|>Compartir</);
});
