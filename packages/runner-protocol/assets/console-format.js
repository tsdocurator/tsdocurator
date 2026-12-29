/**
 * @fileoverview
 * @summary Writes the values of a `console.log` as text, in the style of Node.js.
 * @description
 * A program of the playground can run on the server with Node.js, or in a frame of the page.
 * The expected output of an example is the same for both, so the frame must write
 * `{ a: 1 }` and `[ 1, 2 ]` as Node.js does.
 *
 * ```text
 *   __TDC__.formatLog(['%s has', 'the map', new Map([['a', 1]])])
 *     --> "the map has Map(1) { 'a' => 1 }"
 * ```
 *
 * Three things are different from Node.js. An error has no stack, because its lines are the lines
 * of the compiled module. A long array has one value on each line, and Node.js puts short values in
 * columns. A promise does not show its state, because a page cannot read it.
 *
 * The file is a classic script, because the frame loads it from another origin with no CORS.
 * @author MathAid
 */

(function () {
  'use strict';

  /** The depth after which an object is only its name. The same as in Node.js. */
  var DEPTH = 2;

  /** The longest object on one line. */
  var LINE = 72;

  /** The most values of a list that the text shows. The same as in Node.js. */
  var ITEMS = 100;

  /**
   * @summary Writes a string with quotes, with the quote character that needs no escape.
   * @param {string} text The string.
   * @returns {string} The text.
   */
  function quote(text) {
    var mark = ["'", '"', '`'].find(function (each) {
      return text.indexOf(each) < 0;
    });
    var body = JSON.stringify(text).slice(1, -1).replace(/\\"/g, '"');
    return mark === undefined ? "'" + body.replace(/'/g, "\\'") + "'" : mark + body + mark;
  }

  /**
   * @summary Returns the name of the class of an object, or `null` for an object with no prototype.
   * @param {object} value The object.
   * @returns {string | null} The name.
   */
  function className(value) {
    for (var proto = Object.getPrototypeOf(value); proto; proto = Object.getPrototypeOf(proto)) {
      var own = Object.getOwnPropertyDescriptor(proto, 'constructor');
      if (own && typeof own.value === 'function' && own.value.name) {
        return own.value.name;
      }
    }
    return null;
  }

  /**
   * @summary Writes a function or a class.
   * @param {Function} value The function.
   * @returns {string} The text.
   */
  function formatFunction(value) {
    if (/^class\b/.test(Function.prototype.toString.call(value))) {
      var parent = Object.getPrototypeOf(value);
      return (
        '[class ' +
        (value.name || '(anonymous)') +
        (parent && parent.name ? ' extends ' + parent.name : '') +
        ']'
      );
    }
    return (
      '[' +
      (className(value) || 'Function') +
      (value.name ? ': ' + value.name : ' (anonymous)') +
      ']'
    );
  }

  /**
   * @summary Writes an error: its name, its message and its cause.
   * @param {Error} value The error.
   * @returns {string} The text.
   */
  function formatError(value) {
    var text = value.name + (value.message ? ': ' + value.message : '');
    return value.cause === undefined ? text : text + ' [cause: ' + format(value.cause, 1, []) + ']';
  }

  /**
   * @summary Writes one value.
   * @param {unknown} value The value.
   * @param {number} depth The number of objects around it.
   * @param {object[]} parents The objects around it, to find a circle.
   * @returns {string} The text.
   */
  function format(value, depth, parents) {
    if (typeof value === 'string') {
      return quote(value);
    }
    if (typeof value === 'bigint') {
      return value + 'n';
    }
    if (typeof value === 'function') {
      return formatFunction(value);
    }
    if (value === null || typeof value !== 'object') {
      return Object.is(value, -0) ? '-0' : String(value);
    }
    if (value instanceof Error) {
      return depth === 0 ? formatError(value) : '[' + formatError(value) + ']';
    }
    if (value instanceof RegExp) {
      return String(value);
    }
    if (value instanceof Date) {
      return isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString();
    }
    if (typeof Element === 'function' && value instanceof Element) {
      return value.cloneNode(false).outerHTML;
    }
    if (parents.indexOf(value) >= 0) {
      return '[Circular]';
    }
    var name = className(value);
    var isList = Array.isArray(value) || (ArrayBuffer.isView(value) && 'length' in value);
    if (depth > DEPTH) {
      return '[' + (Array.isArray(value) ? 'Array' : name || 'Object') + ']';
    }
    return formatObject(value, name, isList, depth, parents.concat([value]));
  }

  /**
   * @summary Writes the entries of an object, on one line when they are short.
   * @param {object} value The object.
   * @param {string | null} name The name of its class.
   * @param {boolean} isList Whether it is an array or a typed array.
   * @param {number} depth The number of objects around it.
   * @param {object[]} parents The objects around its entries.
   * @returns {string} The text.
   */
  function formatObject(value, name, isList, depth, parents) {
    var next = function (each) {
      return format(each, depth + 1, parents);
    };
    var items = [];
    var count = 0;
    var prefix = name === null ? '[Object: null prototype] ' : name === 'Object' ? '' : name + ' ';
    if (isList) {
      count = value.length;
      prefix = name === 'Array' ? '' : name + '(' + count + ') ';
      for (var index = 0; index < Math.min(count, ITEMS); index += 1) {
        items.push(index in value ? next(value[index]) : '<empty>');
      }
    } else if (value instanceof Map) {
      count = value.size;
      prefix = name + '(' + count + ') ';
      Array.from(value)
        .slice(0, ITEMS)
        .forEach(function (entry) {
          items.push(next(entry[0]) + ' => ' + next(entry[1]));
        });
    } else if (value instanceof Set) {
      count = value.size;
      prefix = name + '(' + count + ') ';
      items = Array.from(value).slice(0, ITEMS).map(next);
    }
    if (count > ITEMS) {
      items.push('... ' + (count - ITEMS) + ' more item' + (count - ITEMS > 1 ? 's' : ''));
    }
    Reflect.ownKeys(value).forEach(function (key) {
      var property = Object.getOwnPropertyDescriptor(value, key);
      if (!property || !property.enumerable || (isList && /^\d+$/.test(String(key)))) {
        return;
      }
      var label =
        typeof key === 'symbol' ? String(key) : /^[A-Za-z_$][\w$]*$/.test(key) ? key : quote(key);
      var text = property.get
        ? property.set
          ? '[Getter/Setter]'
          : '[Getter]'
        : property.set
          ? '[Setter]'
          : next(property.value);
      items.push(label + ': ' + text);
    });
    var open = isList ? '[' : '{';
    var close = isList ? ']' : '}';
    if (items.length === 0) {
      return prefix + open + close;
    }
    var line = items.join(', ');
    if (line.length + prefix.length <= LINE && line.indexOf('\n') < 0) {
      return prefix + open + ' ' + line + ' ' + close;
    }
    return prefix + open + '\n  ' + items.join(',\n').replace(/\n/g, '\n  ') + '\n' + close;
  }

  /**
   * @summary Writes the arguments of a `console` method as one text, as Node.js does.
   * @param {unknown[]} args The arguments. A first string can have `%s`, `%d`, `%i`, `%f`, `%j`, `%o`, `%O`, `%c` and `%%`.
   * @returns {string} The text, with no line end.
   */
  function formatLog(args) {
    var rest = Array.prototype.slice.call(args);
    var parts = [];
    if (typeof rest[0] === 'string') {
      var first = rest.shift();
      parts.push(
        rest.length === 0
          ? first
          : first.replace(/%([sdifjoOc%])/g, function (mark, kind) {
              if (kind === '%') {
                return '%';
              }
              if (rest.length === 0) {
                return mark;
              }
              var value = rest.shift();
              switch (kind) {
                case 's':
                  return typeof value === 'string' ? value : format(value, 1, []);
                case 'd':
                  return typeof value === 'bigint' ? value + 'n' : String(Number(value));
                case 'i':
                  return typeof value === 'bigint' ? value + 'n' : String(parseInt(value, 10));
                case 'f':
                  return String(parseFloat(value));
                case 'j':
                  return String(JSON.stringify(value));
                case 'c':
                  return '';
                default:
                  return format(value, 0, []);
              }
            }),
      );
    }
    rest.forEach(function (value) {
      parts.push(typeof value === 'string' ? value : format(value, 0, []));
    });
    return parts.join(' ');
  }

  (globalThis.__TDC__ = globalThis.__TDC__ || {}).formatLog = formatLog;
})();
