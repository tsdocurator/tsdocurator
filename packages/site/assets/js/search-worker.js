/**
 * @fileoverview
 * @summary The search worker of the enhanced layer: it runs the search engine off the main thread.
 * @description
 * The enhanced layer starts this classic worker over HTTP (section 11 of
 * `docs/ARCHITECTURE.md`). Messages:
 *
 * | From the page                                | To the page                    |
 * | -------------------------------------------- | ------------------------------ |
 * | `{ type: 'load', core, index, cards }` (URLs) | none (errors reach `onerror`) |
 * | `{ type: 'query', id, text, limit }`         | `{ id, results }`, with the summary of each result |
 *
 * The worker loads the engine, the index and the hover-card data with `importScripts`, so
 * they are the same files that the page loads from disk. The summaries come from the card
 * data here, so the page does not parse that large file while the reader types.
 * @author MathAid
 */

self.onmessage = function (event) {
  var data = event.data;
  if (data.type === 'load') {
    importScripts(data.core, data.index);
    if (data.cards) {
      importScripts(data.cards);
    }
  } else if (data.type === 'query') {
    var results = self.TDCSearch.query(self.__TDC__.search, data.text, data.limit || 20);
    var cards = self.__TDC__.cards || {};
    results.forEach(function (result) {
      var card = cards[result.path];
      result.summary = card ? card[3] : '';
    });
    self.postMessage({ id: data.id, results: results });
  }
};
