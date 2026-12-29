/**
 * @fileoverview
 * @summary The search engine of the site: it finds entries of the search index by name or by part of a name, and ranks them.
 * @description
 * The script is a classic script. The page loads it from `file://` and over HTTP, and the
 * search worker of the enhanced layer loads it with `importScripts`. It adds
 * `globalThis.TDCSearch` with two functions: `prepare` and `query`.
 *
 * The index (`<version>/data/search/<locale>.js`) has one entry for each package, module,
 * symbol, member and site page:
 *
 * ```text
 *   index.prefix  "1.0.0/en"                  the folder of the pages; result paths start with it
 *   index.kinds   [kind, ...]                 icon names, for example "class"
 *   index.folders [folder, ...]               folders of the pages, relative to the prefix
 *   index.pages   [folder, [folder, file], ...]  the pages, with no ".html" (TPackedPage in packages/site/src/search)
 *   index.places  [place, ...]                module ids and package names
 *   index.owners  [owner, ...]                owners of members and headings; the first is ""
 *   index.entries [[name, kind, ...], ...]    packed rows (TPackedEntry in packages/site/src/search)
 * ```
 *
 * `prepare` unpacks it: `pages` are paths, and each entry has all its fields:
 *
 * ```text
 *   [name, owner, kind, page, anchor, place]
 *                  name   the name to show, for example "peek"
 *                  owner  the owner of a member, for example "PriorityQueue", or ""
 *                  kind, page, place  positions in the tables above
 *                  anchor the fragment of a member, or ""
 * ```
 *
 * A term matches a name in one of these ways, from the best to the weakest:
 *
 * | Match                        | Example (term → name)                 | Score |
 * | ---------------------------- | ------------------------------------- | ----- |
 * | the whole name               | `peek` → `peek`                       | 1000  |
 * | the start of the name        | `prio` → `PriorityQueue`              | 800   |
 * | the start of a word in it    | `queue` → `PriorityQueue`, `buf` → `ring_buffer` | 600 |
 * | its initials                 | `pq` → `PriorityQueue`                | 500   |
 * | a part of the name           | `ueu` → `PriorityQueue`               | 400   |
 * | the owner of a member        | `queue` or `queue.pe` → `PriorityQueue.peek` | 300 |
 * | the module or package        | `collections` → a symbol of it        | 100   |
 *
 * Every term of the query must match. Top-level symbols rank before members, and shorter
 * names before longer ones.
 * @author MathAid
 */

(function (root) {
  'use strict';

  /** The kinds that rank before others: what a reader looks for most. */
  var MAIN_KINDS = {
    package: 60,
    class: 50,
    interface: 50,
    function: 45,
    'type-alias': 45,
    enum: 45,
    namespace: 40,
    variable: 35,
    'module-ts': 30,
    'module-js': 30,
    page: 25,
  };

  /**
   * @summary Returns the positions where the words of a name start. A word starts at the first
   * letter, at an upper-case letter after a lower-case one, and after `_`, `.`, `-`, `$` or a
   * space.
   * @param {string} name The name.
   * @returns {number[]} The positions.
   */
  function wordStarts(name) {
    var starts = [0];
    for (var index = 1; index < name.length; index += 1) {
      var previous = name.charAt(index - 1);
      var current = name.charAt(index);
      var upper = current !== current.toLowerCase() && current === current.toUpperCase();
      var previousLower = previous !== previous.toUpperCase();
      if ((upper && previousLower) || /[_.\-$\s/@:]/.test(previous)) {
        starts.push(index);
      }
    }
    return starts;
  }

  /**
   * @summary Makes the id of a heading, as the build does (`slugify` of `@tsdocurator/resources`).
   * @param {string} text The heading.
   * @returns {string} The id.
   */
  function slug(text) {
    return text
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\p{M}\p{Pc}\- ]/gu, '')
      .replace(/ /g, '-');
  }

  /**
   * @summary Unpacks an index: the paths of the pages, and every field of each entry.
   * @param {object} index The packed index. The function changes it.
   * @returns {void}
   */
  function unpack(index) {
    var last = [0, 0, 0];
    index.entries = index.entries.map(function (row) {
      if (row.length >= 5) {
        last = [row[2], row[3], row[4]];
      }
      var name = row[0];
      var owner = index.owners[last[0]];
      var anchor = row.length === 3 ? row[2] : row[5];
      if (anchor === undefined) {
        anchor = owner ? name : '';
      } else if (anchor === 1) {
        anchor = slug(name);
      }
      return [name, owner, row[1], last[1], anchor, last[2]];
    });
    // A page with only a folder has the name of its first entry.
    var firstNames = [];
    index.entries.forEach(function (entry) {
      if (firstNames[entry[3]] === undefined) {
        firstNames[entry[3]] = entry[0];
      }
    });
    index.pages = index.pages.map(function (page, position) {
      return typeof page === 'number'
        ? index.folders[page] + firstNames[position] + '.html'
        : index.folders[page[0]] + (page[1] || 'index') + '.html';
    });
    delete index.folders;
  }

  /**
   * @summary Prepares an index for queries: it unpacks the index, and makes the lower-case names, the word starts and the initials. It runs once for each index.
   * @param {object} index The search index.
   * @returns {object} The same index.
   */
  function prepare(index) {
    if (index.prepared) {
      return index;
    }
    if (index.folders) {
      unpack(index);
    }
    index.lower = [];
    index.starts = [];
    index.initials = [];
    index.qualified = [];
    index.placeLower = index.places.map(function (place) {
      return place.toLowerCase();
    });
    index.entries.forEach(function (entry) {
      var name = entry[0];
      var starts = wordStarts(name);
      index.lower.push(name.toLowerCase());
      index.starts.push(starts);
      index.initials.push(
        starts
          .map(function (start) {
            return name.charAt(start);
          })
          .join('')
          .toLowerCase(),
      );
      index.qualified.push((entry[1] ? entry[1] + '.' + name : name).toLowerCase());
    });
    index.prepared = true;
    return index;
  }

  /**
   * @summary Scores one term against one entry, and returns the parts of the name to mark.
   * @param {object} index The prepared index.
   * @param {number} position The position of the entry.
   * @param {string} term The term, in lower case.
   * @returns {{ score: number, ranges: number[][] } | null} The score and the marked ranges, or `null` when the term does not match.
   */
  function scoreTerm(index, position, term) {
    var name = index.lower[position];
    if (name === term) {
      return { score: 1000, ranges: [[0, name.length]] };
    }
    if (name.indexOf(term) === 0) {
      return { score: 800, ranges: [[0, term.length]] };
    }
    var starts = index.starts[position];
    for (var i = 1; i < starts.length; i += 1) {
      if (name.indexOf(term, starts[i]) === starts[i]) {
        return { score: 600, ranges: [[starts[i], starts[i] + term.length]] };
      }
    }
    if (term.length >= 2 && index.initials[position].indexOf(term) === 0) {
      return {
        score: 500,
        ranges: starts.slice(0, term.length).map(function (start) {
          return [start, start + 1];
        }),
      };
    }
    var at = name.indexOf(term);
    if (at > 0) {
      return { score: 400, ranges: [[at, at + term.length]] };
    }
    // A member also matches by its owner: "queue pe" and "queue.pe" find PriorityQueue.peek.
    if (index.qualified[position].indexOf(term) >= 0) {
      return { score: 300, ranges: [] };
    }
    if (index.placeLower[index.entries[position][5]].indexOf(term) >= 0) {
      return { score: 100, ranges: [] };
    }
    return null;
  }

  /**
   * @summary Finds the entries that match a query, best first.
   *
   * @description
   * The function splits the query at spaces into terms, in lower case. Every term must match. The
   * score of an entry is the sum of its term scores, plus a bonus for the main kinds, minus the
   * length of the name. So `Queue` ranks before `QueueOptions`. Equal scores keep the order of the
   * index.
   *
   * @param {object} index The search index. The function prepares it on first use.
   * @param {string} text The query.
   * @param {number} [limit] The most results to return. Default: 20.
   * @returns {Array<{ name: string, owner: string, kind: string, path: string, place: string, ranges: number[][], score: number }>} The results.
   */
  function query(index, text, limit) {
    prepare(index);
    var terms = String(text).toLowerCase().split(/\s+/).filter(Boolean);
    if (terms.length === 0) {
      return [];
    }
    var max = limit || 20;
    var found = [];
    for (var position = 0; position < index.entries.length; position += 1) {
      var score = 0;
      var ranges = [];
      for (var t = 0; t < terms.length; t += 1) {
        var match = scoreTerm(index, position, terms[t]);
        if (match === null) {
          score = -1;
          break;
        }
        score += match.score;
        ranges = ranges.concat(match.ranges);
      }
      if (score < 0) {
        continue;
      }
      var entry = index.entries[position];
      var kind = index.kinds[entry[2]];
      score += (entry[1] ? 0 : MAIN_KINDS[kind] || 20) - entry[0].length;
      found.push({ position: position, score: score, ranges: ranges });
    }
    found.sort(function (a, b) {
      return b.score - a.score || a.position - b.position;
    });
    return found.slice(0, max).map(function (hit) {
      var entry = index.entries[hit.position];
      return {
        name: entry[0],
        owner: entry[1],
        kind: index.kinds[entry[2]],
        path:
          (index.prefix ? index.prefix + '/' : '') +
          index.pages[entry[3]] +
          (entry[4] ? '#' + entry[4] : ''),
        place: index.places[entry[5]],
        ranges: hit.ranges,
        score: hit.score,
      };
    });
  }

  root.TDCSearch = { prepare: prepare, query: query, wordStarts: wordStarts };
})(typeof globalThis !== 'undefined' ? globalThis : this);
