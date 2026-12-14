/* qrcode-generator 1.4.4, MIT, Kazuhiko Arase */
//---------------------------------------------------------------------
//
// QR Code Generator for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//  http://www.opensource.org/licenses/mit-license.php
//
// The word 'QR Code' is registered trademark of
// DENSO WAVE INCORPORATED
//  http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------

var qrcode = function() {

  //---------------------------------------------------------------------
  // qrcode
  //---------------------------------------------------------------------

  /**
   * qrcode
   * @param typeNumber 1 to 40
   * @param errorCorrectionLevel 'L','M','Q','H'
   */
  var qrcode = function(typeNumber, errorCorrectionLevel) {

    var PAD0 = 0xEC;
    var PAD1 = 0x11;

    var _typeNumber = typeNumber;
    var _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
    var _modules = null;
    var _moduleCount = 0;
    var _dataCache = null;
    var _dataList = [];

    var _this = {};

    var makeImpl = function(test, maskPattern) {

      _moduleCount = _typeNumber * 4 + 17;
      _modules = function(moduleCount) {
        var modules = new Array(moduleCount);
        for (var row = 0; row < moduleCount; row += 1) {
          modules[row] = new Array(moduleCount);
          for (var col = 0; col < moduleCount; col += 1) {
            modules[row][col] = null;
          }
        }
        return modules;
      }(_moduleCount);

      setupPositionProbePattern(0, 0);
      setupPositionProbePattern(_moduleCount - 7, 0);
      setupPositionProbePattern(0, _moduleCount - 7);
      setupPositionAdjustPattern();
      setupTimingPattern();
      setupTypeInfo(test, maskPattern);

      if (_typeNumber >= 7) {
        setupTypeNumber(test);
      }

      if (_dataCache == null) {
        _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
      }

      mapData(_dataCache, maskPattern);
    };

    var setupPositionProbePattern = function(row, col) {

      for (var r = -1; r <= 7; r += 1) {

        if (row + r <= -1 || _moduleCount <= row + r) continue;

        for (var c = -1; c <= 7; c += 1) {

          if (col + c <= -1 || _moduleCount <= col + c) continue;

          if ( (0 <= r && r <= 6 && (c == 0 || c == 6) )
              || (0 <= c && c <= 6 && (r == 0 || r == 6) )
              || (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
            _modules[row + r][col + c] = true;
          } else {
            _modules[row + r][col + c] = false;
          }
        }
      }
    };

    var getBestMaskPattern = function() {

      var minLostPoint = 0;
      var pattern = 0;

      for (var i = 0; i < 8; i += 1) {

        makeImpl(true, i);

        var lostPoint = QRUtil.getLostPoint(_this);

        if (i == 0 || minLostPoint > lostPoint) {
          minLostPoint = lostPoint;
          pattern = i;
        }
      }

      return pattern;
    };

    var setupTimingPattern = function() {

      for (var r = 8; r < _moduleCount - 8; r += 1) {
        if (_modules[r][6] != null) {
          continue;
        }
        _modules[r][6] = (r % 2 == 0);
      }

      for (var c = 8; c < _moduleCount - 8; c += 1) {
        if (_modules[6][c] != null) {
          continue;
        }
        _modules[6][c] = (c % 2 == 0);
      }
    };

    var setupPositionAdjustPattern = function() {

      var pos = QRUtil.getPatternPosition(_typeNumber);

      for (var i = 0; i < pos.length; i += 1) {

        for (var j = 0; j < pos.length; j += 1) {

          var row = pos[i];
          var col = pos[j];

          if (_modules[row][col] != null) {
            continue;
          }

          for (var r = -2; r <= 2; r += 1) {

            for (var c = -2; c <= 2; c += 1) {

              if (r == -2 || r == 2 || c == -2 || c == 2
                  || (r == 0 && c == 0) ) {
                _modules[row + r][col + c] = true;
              } else {
                _modules[row + r][col + c] = false;
              }
            }
          }
        }
      }
    };

    var setupTypeNumber = function(test) {

      var bits = QRUtil.getBCHTypeNumber(_typeNumber);

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
      }

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
      }
    };

    var setupTypeInfo = function(test, maskPattern) {

      var data = (_errorCorrectionLevel << 3) | maskPattern;
      var bits = QRUtil.getBCHTypeInfo(data);

      // vertical
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 6) {
          _modules[i][8] = mod;
        } else if (i < 8) {
          _modules[i + 1][8] = mod;
        } else {
          _modules[_moduleCount - 15 + i][8] = mod;
        }
      }

      // horizontal
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 8) {
          _modules[8][_moduleCount - i - 1] = mod;
        } else if (i < 9) {
          _modules[8][15 - i - 1 + 1] = mod;
        } else {
          _modules[8][15 - i - 1] = mod;
        }
      }

      // fixed module
      _modules[_moduleCount - 8][8] = (!test);
    };

    var mapData = function(data, maskPattern) {

      var inc = -1;
      var row = _moduleCount - 1;
      var bitIndex = 7;
      var byteIndex = 0;
      var maskFunc = QRUtil.getMaskFunction(maskPattern);

      for (var col = _moduleCount - 1; col > 0; col -= 2) {

        if (col == 6) col -= 1;

        while (true) {

          for (var c = 0; c < 2; c += 1) {

            if (_modules[row][col - c] == null) {

              var dark = false;

              if (byteIndex < data.length) {
                dark = ( ( (data[byteIndex] >>> bitIndex) & 1) == 1);
              }

              var mask = maskFunc(row, col - c);

              if (mask) {
                dark = !dark;
              }

              _modules[row][col - c] = dark;
              bitIndex -= 1;

              if (bitIndex == -1) {
                byteIndex += 1;
                bitIndex = 7;
              }
            }
          }

          row += inc;

          if (row < 0 || _moduleCount <= row) {
            row -= inc;
            inc = -inc;
            break;
          }
        }
      }
    };

    var createBytes = function(buffer, rsBlocks) {

      var offset = 0;

      var maxDcCount = 0;
      var maxEcCount = 0;

      var dcdata = new Array(rsBlocks.length);
      var ecdata = new Array(rsBlocks.length);

      for (var r = 0; r < rsBlocks.length; r += 1) {

        var dcCount = rsBlocks[r].dataCount;
        var ecCount = rsBlocks[r].totalCount - dcCount;

        maxDcCount = Math.max(maxDcCount, dcCount);
        maxEcCount = Math.max(maxEcCount, ecCount);

        dcdata[r] = new Array(dcCount);

        for (var i = 0; i < dcdata[r].length; i += 1) {
          dcdata[r][i] = 0xff & buffer.getBuffer()[i + offset];
        }
        offset += dcCount;

        var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
        var rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);

        var modPoly = rawPoly.mod(rsPoly);
        ecdata[r] = new Array(rsPoly.getLength() - 1);
        for (var i = 0; i < ecdata[r].length; i += 1) {
          var modIndex = i + modPoly.getLength() - ecdata[r].length;
          ecdata[r][i] = (modIndex >= 0)? modPoly.getAt(modIndex) : 0;
        }
      }

      var totalCodeCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalCodeCount += rsBlocks[i].totalCount;
      }

      var data = new Array(totalCodeCount);
      var index = 0;

      for (var i = 0; i < maxDcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < dcdata[r].length) {
            data[index] = dcdata[r][i];
            index += 1;
          }
        }
      }

      for (var i = 0; i < maxEcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < ecdata[r].length) {
            data[index] = ecdata[r][i];
            index += 1;
          }
        }
      }

      return data;
    };

    var createData = function(typeNumber, errorCorrectionLevel, dataList) {

      var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel);

      var buffer = qrBitBuffer();

      for (var i = 0; i < dataList.length; i += 1) {
        var data = dataList[i];
        buffer.put(data.getMode(), 4);
        buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
        data.write(buffer);
      }

      // calc num max data.
      var totalDataCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalDataCount += rsBlocks[i].dataCount;
      }

      if (buffer.getLengthInBits() > totalDataCount * 8) {
        throw 'code length overflow. ('
          + buffer.getLengthInBits()
          + '>'
          + totalDataCount * 8
          + ')';
      }

      // end code
      if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
        buffer.put(0, 4);
      }

      // padding
      while (buffer.getLengthInBits() % 8 != 0) {
        buffer.putBit(false);
      }

      // padding
      while (true) {

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD0, 8);

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD1, 8);
      }

      return createBytes(buffer, rsBlocks);
    };

    _this.addData = function(data, mode) {

      mode = mode || 'Byte';

      var newData = null;

      switch(mode) {
      case 'Numeric' :
        newData = qrNumber(data);
        break;
      case 'Alphanumeric' :
        newData = qrAlphaNum(data);
        break;
      case 'Byte' :
        newData = qr8BitByte(data);
        break;
      case 'Kanji' :
        newData = qrKanji(data);
        break;
      default :
        throw 'mode:' + mode;
      }

      _dataList.push(newData);
      _dataCache = null;
    };

    _this.isDark = function(row, col) {
      if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
        throw row + ',' + col;
      }
      return _modules[row][col];
    };

    _this.getModuleCount = function() {
      return _moduleCount;
    };

    _this.make = function() {
      if (_typeNumber < 1) {
        var typeNumber = 1;

        for (; typeNumber < 40; typeNumber++) {
          var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel);
          var buffer = qrBitBuffer();

          for (var i = 0; i < _dataList.length; i++) {
            var data = _dataList[i];
            buffer.put(data.getMode(), 4);
            buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
            data.write(buffer);
          }

          var totalDataCount = 0;
          for (var i = 0; i < rsBlocks.length; i++) {
            totalDataCount += rsBlocks[i].dataCount;
          }

          if (buffer.getLengthInBits() <= totalDataCount * 8) {
            break;
          }
        }

        _typeNumber = typeNumber;
      }

      makeImpl(false, getBestMaskPattern() );
    };

    _this.createTableTag = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var qrHtml = '';

      qrHtml += '<table style="';
      qrHtml += ' border-width: 0px; border-style: none;';
      qrHtml += ' border-collapse: collapse;';
      qrHtml += ' padding: 0px; margin: ' + margin + 'px;';
      qrHtml += '">';
      qrHtml += '<tbody>';

      for (var r = 0; r < _this.getModuleCount(); r += 1) {

        qrHtml += '<tr>';

        for (var c = 0; c < _this.getModuleCount(); c += 1) {
          qrHtml += '<td style="';
          qrHtml += ' border-width: 0px; border-style: none;';
          qrHtml += ' border-collapse: collapse;';
          qrHtml += ' padding: 0px; margin: 0px;';
          qrHtml += ' width: ' + cellSize + 'px;';
          qrHtml += ' height: ' + cellSize + 'px;';
          qrHtml += ' background-color: ';
          qrHtml += _this.isDark(r, c)? '#000000' : '#ffffff';
          qrHtml += ';';
          qrHtml += '"/>';
        }

        qrHtml += '</tr>';
      }

      qrHtml += '</tbody>';
      qrHtml += '</table>';

      return qrHtml;
    };

    _this.createSvgTag = function(cellSize, margin, alt, title) {

      var opts = {};
      if (typeof arguments[0] == 'object') {
        // Called by options.
        opts = arguments[0];
        // overwrite cellSize and margin.
        cellSize = opts.cellSize;
        margin = opts.margin;
        alt = opts.alt;
        title = opts.title;
      }

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      // Compose alt property surrogate
      alt = (typeof alt === 'string') ? {text: alt} : alt || {};
      alt.text = alt.text || null;
      alt.id = (alt.text) ? alt.id || 'qrcode-description' : null;

      // Compose title property surrogate
      title = (typeof title === 'string') ? {text: title} : title || {};
      title.text = title.text || null;
      title.id = (title.text) ? title.id || 'qrcode-title' : null;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var c, mc, r, mr, qrSvg='', rect;

      rect = 'l' + cellSize + ',0 0,' + cellSize +
        ' -' + cellSize + ',0 0,-' + cellSize + 'z ';

      qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
      qrSvg += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : '';
      qrSvg += ' viewBox="0 0 ' + size + ' ' + size + '" ';
      qrSvg += ' preserveAspectRatio="xMinYMin meet"';
      qrSvg += (title.text || alt.text) ? ' role="img" aria-labelledby="' +
          escapeXml([title.id, alt.id].join(' ').trim() ) + '"' : '';
      qrSvg += '>';
      qrSvg += (title.text) ? '<title id="' + escapeXml(title.id) + '">' +
          escapeXml(title.text) + '</title>' : '';
      qrSvg += (alt.text) ? '<description id="' + escapeXml(alt.id) + '">' +
          escapeXml(alt.text) + '</description>' : '';
      qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
      qrSvg += '<path d="';

      for (r = 0; r < _this.getModuleCount(); r += 1) {
        mr = r * cellSize + margin;
        for (c = 0; c < _this.getModuleCount(); c += 1) {
          if (_this.isDark(r, c) ) {
            mc = c*cellSize+margin;
            qrSvg += 'M' + mc + ',' + mr + rect;
          }
        }
      }

      qrSvg += '" stroke="transparent" fill="black"/>';
      qrSvg += '</svg>';

      return qrSvg;
    };

    _this.createDataURL = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      return createDataURL(size, size, function(x, y) {
        if (min <= x && x < max && min <= y && y < max) {
          var c = Math.floor( (x - min) / cellSize);
          var r = Math.floor( (y - min) / cellSize);
          return _this.isDark(r, c)? 0 : 1;
        } else {
          return 1;
        }
      } );
    };

    _this.createImgTag = function(cellSize, margin, alt) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;

      var img = '';
      img += '<img';
      img += '\u0020src="';
      img += _this.createDataURL(cellSize, margin);
      img += '"';
      img += '\u0020width="';
      img += size;
      img += '"';
      img += '\u0020height="';
      img += size;
      img += '"';
      if (alt) {
        img += '\u0020alt="';
        img += escapeXml(alt);
        img += '"';
      }
      img += '/>';

      return img;
    };

    var escapeXml = function(s) {
      var escaped = '';
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charAt(i);
        switch(c) {
        case '<': escaped += '&lt;'; break;
        case '>': escaped += '&gt;'; break;
        case '&': escaped += '&amp;'; break;
        case '"': escaped += '&quot;'; break;
        default : escaped += c; break;
        }
      }
      return escaped;
    };

    var _createHalfASCII = function(margin) {
      var cellSize = 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r1, r2, p;

      var blocks = {
        '██': '█',
        '█ ': '▀',
        ' █': '▄',
        '  ': ' '
      };

      var blocksLastLineNoMargin = {
        '██': '▀',
        '█ ': '▀',
        ' █': ' ',
        '  ': ' '
      };

      var ascii = '';
      for (y = 0; y < size; y += 2) {
        r1 = Math.floor((y - min) / cellSize);
        r2 = Math.floor((y + 1 - min) / cellSize);
        for (x = 0; x < size; x += 1) {
          p = '█';

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
            p = ' ';
          }

          if (min <= x && x < max && min <= y+1 && y+1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
            p += ' ';
          }
          else {
            p += '█';
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          ascii += (margin < 1 && y+1 >= max) ? blocksLastLineNoMargin[p] : blocks[p];
        }

        ascii += '\n';
      }

      if (size % 2 && margin > 0) {
        return ascii.substring(0, ascii.length - size - 1) + Array(size+1).join('▀');
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.createASCII = function(cellSize, margin) {
      cellSize = cellSize || 1;

      if (cellSize < 2) {
        return _createHalfASCII(margin);
      }

      cellSize -= 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r, p;

      var white = Array(cellSize+1).join('██');
      var black = Array(cellSize+1).join('  ');

      var ascii = '';
      var line = '';
      for (y = 0; y < size; y += 1) {
        r = Math.floor( (y - min) / cellSize);
        line = '';
        for (x = 0; x < size; x += 1) {
          p = 1;

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
            p = 0;
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          line += p ? white : black;
        }

        for (r = 0; r < cellSize; r += 1) {
          ascii += line + '\n';
        }
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.renderTo2dContext = function(context, cellSize) {
      cellSize = cellSize || 2;
      var length = _this.getModuleCount();
      for (var row = 0; row < length; row++) {
        for (var col = 0; col < length; col++) {
          context.fillStyle = _this.isDark(row, col) ? 'black' : 'white';
          context.fillRect(row * cellSize, col * cellSize, cellSize, cellSize);
        }
      }
    }

    return _this;
  };

  //---------------------------------------------------------------------
  // qrcode.stringToBytes
  //---------------------------------------------------------------------

  qrcode.stringToBytesFuncs = {
    'default' : function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        bytes.push(c & 0xff);
      }
      return bytes;
    }
  };

  qrcode.stringToBytes = qrcode.stringToBytesFuncs['default'];

  //---------------------------------------------------------------------
  // qrcode.createStringToBytes
  //---------------------------------------------------------------------

  /**
   * @param unicodeData base64 string of byte array.
   * [16bit Unicode],[16bit Bytes], ...
   * @param numChars
   */
  qrcode.createStringToBytes = function(unicodeData, numChars) {

    // create conversion map.

    var unicodeMap = function() {

      var bin = base64DecodeInputStream(unicodeData);
      var read = function() {
        var b = bin.read();
        if (b == -1) throw 'eof';
        return b;
      };

      var count = 0;
      var unicodeMap = {};
      while (true) {
        var b0 = bin.read();
        if (b0 == -1) break;
        var b1 = read();
        var b2 = read();
        var b3 = read();
        var k = String.fromCharCode( (b0 << 8) | b1);
        var v = (b2 << 8) | b3;
        unicodeMap[k] = v;
        count += 1;
      }
      if (count != numChars) {
        throw count + ' != ' + numChars;
      }

      return unicodeMap;
    }();

    var unknownChar = '?'.charCodeAt(0);

    return function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        if (c < 128) {
          bytes.push(c);
        } else {
          var b = unicodeMap[s.charAt(i)];
          if (typeof b == 'number') {
            if ( (b & 0xff) == b) {
              // 1byte
              bytes.push(b);
            } else {
              // 2bytes
              bytes.push(b >>> 8);
              bytes.push(b & 0xff);
            }
          } else {
            bytes.push(unknownChar);
          }
        }
      }
      return bytes;
    };
  };

  //---------------------------------------------------------------------
  // QRMode
  //---------------------------------------------------------------------

  var QRMode = {
    MODE_NUMBER :    1 << 0,
    MODE_ALPHA_NUM : 1 << 1,
    MODE_8BIT_BYTE : 1 << 2,
    MODE_KANJI :     1 << 3
  };

  //---------------------------------------------------------------------
  // QRErrorCorrectionLevel
  //---------------------------------------------------------------------

  var QRErrorCorrectionLevel = {
    L : 1,
    M : 0,
    Q : 3,
    H : 2
  };

  //---------------------------------------------------------------------
  // QRMaskPattern
  //---------------------------------------------------------------------

  var QRMaskPattern = {
    PATTERN000 : 0,
    PATTERN001 : 1,
    PATTERN010 : 2,
    PATTERN011 : 3,
    PATTERN100 : 4,
    PATTERN101 : 5,
    PATTERN110 : 6,
    PATTERN111 : 7
  };

  //---------------------------------------------------------------------
  // QRUtil
  //---------------------------------------------------------------------

  var QRUtil = function() {

    var PATTERN_POSITION_TABLE = [
      [],
      [6, 18],
      [6, 22],
      [6, 26],
      [6, 30],
      [6, 34],
      [6, 22, 38],
      [6, 24, 42],
      [6, 26, 46],
      [6, 28, 50],
      [6, 30, 54],
      [6, 32, 58],
      [6, 34, 62],
      [6, 26, 46, 66],
      [6, 26, 48, 70],
      [6, 26, 50, 74],
      [6, 30, 54, 78],
      [6, 30, 56, 82],
      [6, 30, 58, 86],
      [6, 34, 62, 90],
      [6, 28, 50, 72, 94],
      [6, 26, 50, 74, 98],
      [6, 30, 54, 78, 102],
      [6, 28, 54, 80, 106],
      [6, 32, 58, 84, 110],
      [6, 30, 58, 86, 114],
      [6, 34, 62, 90, 118],
      [6, 26, 50, 74, 98, 122],
      [6, 30, 54, 78, 102, 126],
      [6, 26, 52, 78, 104, 130],
      [6, 30, 56, 82, 108, 134],
      [6, 34, 60, 86, 112, 138],
      [6, 30, 58, 86, 114, 142],
      [6, 34, 62, 90, 118, 146],
      [6, 30, 54, 78, 102, 126, 150],
      [6, 24, 50, 76, 102, 128, 154],
      [6, 28, 54, 80, 106, 132, 158],
      [6, 32, 58, 84, 110, 136, 162],
      [6, 26, 54, 82, 110, 138, 166],
      [6, 30, 58, 86, 114, 142, 170]
    ];
    var G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
    var G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
    var G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

    var _this = {};

    var getBCHDigit = function(data) {
      var digit = 0;
      while (data != 0) {
        digit += 1;
        data >>>= 1;
      }
      return digit;
    };

    _this.getBCHTypeInfo = function(data) {
      var d = data << 10;
      while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
        d ^= (G15 << (getBCHDigit(d) - getBCHDigit(G15) ) );
      }
      return ( (data << 10) | d) ^ G15_MASK;
    };

    _this.getBCHTypeNumber = function(data) {
      var d = data << 12;
      while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
        d ^= (G18 << (getBCHDigit(d) - getBCHDigit(G18) ) );
      }
      return (data << 12) | d;
    };

    _this.getPatternPosition = function(typeNumber) {
      return PATTERN_POSITION_TABLE[typeNumber - 1];
    };

    _this.getMaskFunction = function(maskPattern) {

      switch (maskPattern) {

      case QRMaskPattern.PATTERN000 :
        return function(i, j) { return (i + j) % 2 == 0; };
      case QRMaskPattern.PATTERN001 :
        return function(i, j) { return i % 2 == 0; };
      case QRMaskPattern.PATTERN010 :
        return function(i, j) { return j % 3 == 0; };
      case QRMaskPattern.PATTERN011 :
        return function(i, j) { return (i + j) % 3 == 0; };
      case QRMaskPattern.PATTERN100 :
        return function(i, j) { return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 == 0; };
      case QRMaskPattern.PATTERN101 :
        return function(i, j) { return (i * j) % 2 + (i * j) % 3 == 0; };
      case QRMaskPattern.PATTERN110 :
        return function(i, j) { return ( (i * j) % 2 + (i * j) % 3) % 2 == 0; };
      case QRMaskPattern.PATTERN111 :
        return function(i, j) { return ( (i * j) % 3 + (i + j) % 2) % 2 == 0; };

      default :
        throw 'bad maskPattern:' + maskPattern;
      }
    };

    _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
      var a = qrPolynomial([1], 0);
      for (var i = 0; i < errorCorrectLength; i += 1) {
        a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0) );
      }
      return a;
    };

    _this.getLengthInBits = function(mode, type) {

      if (1 <= type && type < 10) {

        // 1 - 9

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 10;
        case QRMode.MODE_ALPHA_NUM : return 9;
        case QRMode.MODE_8BIT_BYTE : return 8;
        case QRMode.MODE_KANJI     : return 8;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 27) {

        // 10 - 26

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 12;
        case QRMode.MODE_ALPHA_NUM : return 11;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 10;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 41) {

        // 27 - 40

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 14;
        case QRMode.MODE_ALPHA_NUM : return 13;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 12;
        default :
          throw 'mode:' + mode;
        }

      } else {
        throw 'type:' + type;
      }
    };

    _this.getLostPoint = function(qrcode) {

      var moduleCount = qrcode.getModuleCount();

      var lostPoint = 0;

      // LEVEL1

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount; col += 1) {

          var sameCount = 0;
          var dark = qrcode.isDark(row, col);

          for (var r = -1; r <= 1; r += 1) {

            if (row + r < 0 || moduleCount <= row + r) {
              continue;
            }

            for (var c = -1; c <= 1; c += 1) {

              if (col + c < 0 || moduleCount <= col + c) {
                continue;
              }

              if (r == 0 && c == 0) {
                continue;
              }

              if (dark == qrcode.isDark(row + r, col + c) ) {
                sameCount += 1;
              }
            }
          }

          if (sameCount > 5) {
            lostPoint += (3 + sameCount - 5);
          }
        }
      };

      // LEVEL2

      for (var row = 0; row < moduleCount - 1; row += 1) {
        for (var col = 0; col < moduleCount - 1; col += 1) {
          var count = 0;
          if (qrcode.isDark(row, col) ) count += 1;
          if (qrcode.isDark(row + 1, col) ) count += 1;
          if (qrcode.isDark(row, col + 1) ) count += 1;
          if (qrcode.isDark(row + 1, col + 1) ) count += 1;
          if (count == 0 || count == 4) {
            lostPoint += 3;
          }
        }
      }

      // LEVEL3

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount - 6; col += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row, col + 1)
              &&  qrcode.isDark(row, col + 2)
              &&  qrcode.isDark(row, col + 3)
              &&  qrcode.isDark(row, col + 4)
              && !qrcode.isDark(row, col + 5)
              &&  qrcode.isDark(row, col + 6) ) {
            lostPoint += 40;
          }
        }
      }

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount - 6; row += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row + 1, col)
              &&  qrcode.isDark(row + 2, col)
              &&  qrcode.isDark(row + 3, col)
              &&  qrcode.isDark(row + 4, col)
              && !qrcode.isDark(row + 5, col)
              &&  qrcode.isDark(row + 6, col) ) {
            lostPoint += 40;
          }
        }
      }

      // LEVEL4

      var darkCount = 0;

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount; row += 1) {
          if (qrcode.isDark(row, col) ) {
            darkCount += 1;
          }
        }
      }

      var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
      lostPoint += ratio * 10;

      return lostPoint;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // QRMath
  //---------------------------------------------------------------------

  var QRMath = function() {

    var EXP_TABLE = new Array(256);
    var LOG_TABLE = new Array(256);

    // initialize tables
    for (var i = 0; i < 8; i += 1) {
      EXP_TABLE[i] = 1 << i;
    }
    for (var i = 8; i < 256; i += 1) {
      EXP_TABLE[i] = EXP_TABLE[i - 4]
        ^ EXP_TABLE[i - 5]
        ^ EXP_TABLE[i - 6]
        ^ EXP_TABLE[i - 8];
    }
    for (var i = 0; i < 255; i += 1) {
      LOG_TABLE[EXP_TABLE[i] ] = i;
    }

    var _this = {};

    _this.glog = function(n) {

      if (n < 1) {
        throw 'glog(' + n + ')';
      }

      return LOG_TABLE[n];
    };

    _this.gexp = function(n) {

      while (n < 0) {
        n += 255;
      }

      while (n >= 256) {
        n -= 255;
      }

      return EXP_TABLE[n];
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrPolynomial
  //---------------------------------------------------------------------

  function qrPolynomial(num, shift) {

    if (typeof num.length == 'undefined') {
      throw num.length + '/' + shift;
    }

    var _num = function() {
      var offset = 0;
      while (offset < num.length && num[offset] == 0) {
        offset += 1;
      }
      var _num = new Array(num.length - offset + shift);
      for (var i = 0; i < num.length - offset; i += 1) {
        _num[i] = num[i + offset];
      }
      return _num;
    }();

    var _this = {};

    _this.getAt = function(index) {
      return _num[index];
    };

    _this.getLength = function() {
      return _num.length;
    };

    _this.multiply = function(e) {

      var num = new Array(_this.getLength() + e.getLength() - 1);

      for (var i = 0; i < _this.getLength(); i += 1) {
        for (var j = 0; j < e.getLength(); j += 1) {
          num[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i) ) + QRMath.glog(e.getAt(j) ) );
        }
      }

      return qrPolynomial(num, 0);
    };

    _this.mod = function(e) {

      if (_this.getLength() - e.getLength() < 0) {
        return _this;
      }

      var ratio = QRMath.glog(_this.getAt(0) ) - QRMath.glog(e.getAt(0) );

      var num = new Array(_this.getLength() );
      for (var i = 0; i < _this.getLength(); i += 1) {
        num[i] = _this.getAt(i);
      }

      for (var i = 0; i < e.getLength(); i += 1) {
        num[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i) ) + ratio);
      }

      // recursive call
      return qrPolynomial(num, 0).mod(e);
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // QRRSBlock
  //---------------------------------------------------------------------

  var QRRSBlock = function() {

    var RS_BLOCK_TABLE = [

      // L
      // M
      // Q
      // H

      // 1
      [1, 26, 19],
      [1, 26, 16],
      [1, 26, 13],
      [1, 26, 9],

      // 2
      [1, 44, 34],
      [1, 44, 28],
      [1, 44, 22],
      [1, 44, 16],

      // 3
      [1, 70, 55],
      [1, 70, 44],
      [2, 35, 17],
      [2, 35, 13],

      // 4
      [1, 100, 80],
      [2, 50, 32],
      [2, 50, 24],
      [4, 25, 9],

      // 5
      [1, 134, 108],
      [2, 67, 43],
      [2, 33, 15, 2, 34, 16],
      [2, 33, 11, 2, 34, 12],

      // 6
      [2, 86, 68],
      [4, 43, 27],
      [4, 43, 19],
      [4, 43, 15],

      // 7
      [2, 98, 78],
      [4, 49, 31],
      [2, 32, 14, 4, 33, 15],
      [4, 39, 13, 1, 40, 14],

      // 8
      [2, 121, 97],
      [2, 60, 38, 2, 61, 39],
      [4, 40, 18, 2, 41, 19],
      [4, 40, 14, 2, 41, 15],

      // 9
      [2, 146, 116],
      [3, 58, 36, 2, 59, 37],
      [4, 36, 16, 4, 37, 17],
      [4, 36, 12, 4, 37, 13],

      // 10
      [2, 86, 68, 2, 87, 69],
      [4, 69, 43, 1, 70, 44],
      [6, 43, 19, 2, 44, 20],
      [6, 43, 15, 2, 44, 16],

      // 11
      [4, 101, 81],
      [1, 80, 50, 4, 81, 51],
      [4, 50, 22, 4, 51, 23],
      [3, 36, 12, 8, 37, 13],

      // 12
      [2, 116, 92, 2, 117, 93],
      [6, 58, 36, 2, 59, 37],
      [4, 46, 20, 6, 47, 21],
      [7, 42, 14, 4, 43, 15],

      // 13
      [4, 133, 107],
      [8, 59, 37, 1, 60, 38],
      [8, 44, 20, 4, 45, 21],
      [12, 33, 11, 4, 34, 12],

      // 14
      [3, 145, 115, 1, 146, 116],
      [4, 64, 40, 5, 65, 41],
      [11, 36, 16, 5, 37, 17],
      [11, 36, 12, 5, 37, 13],

      // 15
      [5, 109, 87, 1, 110, 88],
      [5, 65, 41, 5, 66, 42],
      [5, 54, 24, 7, 55, 25],
      [11, 36, 12, 7, 37, 13],

      // 16
      [5, 122, 98, 1, 123, 99],
      [7, 73, 45, 3, 74, 46],
      [15, 43, 19, 2, 44, 20],
      [3, 45, 15, 13, 46, 16],

      // 17
      [1, 135, 107, 5, 136, 108],
      [10, 74, 46, 1, 75, 47],
      [1, 50, 22, 15, 51, 23],
      [2, 42, 14, 17, 43, 15],

      // 18
      [5, 150, 120, 1, 151, 121],
      [9, 69, 43, 4, 70, 44],
      [17, 50, 22, 1, 51, 23],
      [2, 42, 14, 19, 43, 15],

      // 19
      [3, 141, 113, 4, 142, 114],
      [3, 70, 44, 11, 71, 45],
      [17, 47, 21, 4, 48, 22],
      [9, 39, 13, 16, 40, 14],

      // 20
      [3, 135, 107, 5, 136, 108],
      [3, 67, 41, 13, 68, 42],
      [15, 54, 24, 5, 55, 25],
      [15, 43, 15, 10, 44, 16],

      // 21
      [4, 144, 116, 4, 145, 117],
      [17, 68, 42],
      [17, 50, 22, 6, 51, 23],
      [19, 46, 16, 6, 47, 17],

      // 22
      [2, 139, 111, 7, 140, 112],
      [17, 74, 46],
      [7, 54, 24, 16, 55, 25],
      [34, 37, 13],

      // 23
      [4, 151, 121, 5, 152, 122],
      [4, 75, 47, 14, 76, 48],
      [11, 54, 24, 14, 55, 25],
      [16, 45, 15, 14, 46, 16],

      // 24
      [6, 147, 117, 4, 148, 118],
      [6, 73, 45, 14, 74, 46],
      [11, 54, 24, 16, 55, 25],
      [30, 46, 16, 2, 47, 17],

      // 25
      [8, 132, 106, 4, 133, 107],
      [8, 75, 47, 13, 76, 48],
      [7, 54, 24, 22, 55, 25],
      [22, 45, 15, 13, 46, 16],

      // 26
      [10, 142, 114, 2, 143, 115],
      [19, 74, 46, 4, 75, 47],
      [28, 50, 22, 6, 51, 23],
      [33, 46, 16, 4, 47, 17],

      // 27
      [8, 152, 122, 4, 153, 123],
      [22, 73, 45, 3, 74, 46],
      [8, 53, 23, 26, 54, 24],
      [12, 45, 15, 28, 46, 16],

      // 28
      [3, 147, 117, 10, 148, 118],
      [3, 73, 45, 23, 74, 46],
      [4, 54, 24, 31, 55, 25],
      [11, 45, 15, 31, 46, 16],

      // 29
      [7, 146, 116, 7, 147, 117],
      [21, 73, 45, 7, 74, 46],
      [1, 53, 23, 37, 54, 24],
      [19, 45, 15, 26, 46, 16],

      // 30
      [5, 145, 115, 10, 146, 116],
      [19, 75, 47, 10, 76, 48],
      [15, 54, 24, 25, 55, 25],
      [23, 45, 15, 25, 46, 16],

      // 31
      [13, 145, 115, 3, 146, 116],
      [2, 74, 46, 29, 75, 47],
      [42, 54, 24, 1, 55, 25],
      [23, 45, 15, 28, 46, 16],

      // 32
      [17, 145, 115],
      [10, 74, 46, 23, 75, 47],
      [10, 54, 24, 35, 55, 25],
      [19, 45, 15, 35, 46, 16],

      // 33
      [17, 145, 115, 1, 146, 116],
      [14, 74, 46, 21, 75, 47],
      [29, 54, 24, 19, 55, 25],
      [11, 45, 15, 46, 46, 16],

      // 34
      [13, 145, 115, 6, 146, 116],
      [14, 74, 46, 23, 75, 47],
      [44, 54, 24, 7, 55, 25],
      [59, 46, 16, 1, 47, 17],

      // 35
      [12, 151, 121, 7, 152, 122],
      [12, 75, 47, 26, 76, 48],
      [39, 54, 24, 14, 55, 25],
      [22, 45, 15, 41, 46, 16],

      // 36
      [6, 151, 121, 14, 152, 122],
      [6, 75, 47, 34, 76, 48],
      [46, 54, 24, 10, 55, 25],
      [2, 45, 15, 64, 46, 16],

      // 37
      [17, 152, 122, 4, 153, 123],
      [29, 74, 46, 14, 75, 47],
      [49, 54, 24, 10, 55, 25],
      [24, 45, 15, 46, 46, 16],

      // 38
      [4, 152, 122, 18, 153, 123],
      [13, 74, 46, 32, 75, 47],
      [48, 54, 24, 14, 55, 25],
      [42, 45, 15, 32, 46, 16],

      // 39
      [20, 147, 117, 4, 148, 118],
      [40, 75, 47, 7, 76, 48],
      [43, 54, 24, 22, 55, 25],
      [10, 45, 15, 67, 46, 16],

      // 40
      [19, 148, 118, 6, 149, 119],
      [18, 75, 47, 31, 76, 48],
      [34, 54, 24, 34, 55, 25],
      [20, 45, 15, 61, 46, 16]
    ];

    var qrRSBlock = function(totalCount, dataCount) {
      var _this = {};
      _this.totalCount = totalCount;
      _this.dataCount = dataCount;
      return _this;
    };

    var _this = {};

    var getRsBlockTable = function(typeNumber, errorCorrectionLevel) {

      switch(errorCorrectionLevel) {
      case QRErrorCorrectionLevel.L :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
      case QRErrorCorrectionLevel.M :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
      case QRErrorCorrectionLevel.Q :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
      case QRErrorCorrectionLevel.H :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
      default :
        return undefined;
      }
    };

    _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {

      var rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);

      if (typeof rsBlock == 'undefined') {
        throw 'bad rs block @ typeNumber:' + typeNumber +
            '/errorCorrectionLevel:' + errorCorrectionLevel;
      }

      var length = rsBlock.length / 3;

      var list = [];

      for (var i = 0; i < length; i += 1) {

        var count = rsBlock[i * 3 + 0];
        var totalCount = rsBlock[i * 3 + 1];
        var dataCount = rsBlock[i * 3 + 2];

        for (var j = 0; j < count; j += 1) {
          list.push(qrRSBlock(totalCount, dataCount) );
        }
      }

      return list;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrBitBuffer
  //---------------------------------------------------------------------

  var qrBitBuffer = function() {

    var _buffer = [];
    var _length = 0;

    var _this = {};

    _this.getBuffer = function() {
      return _buffer;
    };

    _this.getAt = function(index) {
      var bufIndex = Math.floor(index / 8);
      return ( (_buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
    };

    _this.put = function(num, length) {
      for (var i = 0; i < length; i += 1) {
        _this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
      }
    };

    _this.getLengthInBits = function() {
      return _length;
    };

    _this.putBit = function(bit) {

      var bufIndex = Math.floor(_length / 8);
      if (_buffer.length <= bufIndex) {
        _buffer.push(0);
      }

      if (bit) {
        _buffer[bufIndex] |= (0x80 >>> (_length % 8) );
      }

      _length += 1;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrNumber
  //---------------------------------------------------------------------

  var qrNumber = function(data) {

    var _mode = QRMode.MODE_NUMBER;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var data = _data;

      var i = 0;

      while (i + 2 < data.length) {
        buffer.put(strToNum(data.substring(i, i + 3) ), 10);
        i += 3;
      }

      if (i < data.length) {
        if (data.length - i == 1) {
          buffer.put(strToNum(data.substring(i, i + 1) ), 4);
        } else if (data.length - i == 2) {
          buffer.put(strToNum(data.substring(i, i + 2) ), 7);
        }
      }
    };

    var strToNum = function(s) {
      var num = 0;
      for (var i = 0; i < s.length; i += 1) {
        num = num * 10 + chatToNum(s.charAt(i) );
      }
      return num;
    };

    var chatToNum = function(c) {
      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      }
      throw 'illegal char :' + c;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrAlphaNum
  //---------------------------------------------------------------------

  var qrAlphaNum = function(data) {

    var _mode = QRMode.MODE_ALPHA_NUM;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var s = _data;

      var i = 0;

      while (i + 1 < s.length) {
        buffer.put(
          getCode(s.charAt(i) ) * 45 +
          getCode(s.charAt(i + 1) ), 11);
        i += 2;
      }

      if (i < s.length) {
        buffer.put(getCode(s.charAt(i) ), 6);
      }
    };

    var getCode = function(c) {

      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      } else if ('A' <= c && c <= 'Z') {
        return c.charCodeAt(0) - 'A'.charCodeAt(0) + 10;
      } else {
        switch (c) {
        case ' ' : return 36;
        case '$' : return 37;
        case '%' : return 38;
        case '*' : return 39;
        case '+' : return 40;
        case '-' : return 41;
        case '.' : return 42;
        case '/' : return 43;
        case ':' : return 44;
        default :
          throw 'illegal char :' + c;
        }
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qr8BitByte
  //---------------------------------------------------------------------

  var qr8BitByte = function(data) {

    var _mode = QRMode.MODE_8BIT_BYTE;
    var _data = data;
    var _bytes = qrcode.stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _bytes.length;
    };

    _this.write = function(buffer) {
      for (var i = 0; i < _bytes.length; i += 1) {
        buffer.put(_bytes[i], 8);
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrKanji
  //---------------------------------------------------------------------

  var qrKanji = function(data) {

    var _mode = QRMode.MODE_KANJI;
    var _data = data;

    var stringToBytes = qrcode.stringToBytesFuncs['SJIS'];
    if (!stringToBytes) {
      throw 'sjis not supported.';
    }
    !function(c, code) {
      // self test for sjis support.
      var test = stringToBytes(c);
      if (test.length != 2 || ( (test[0] << 8) | test[1]) != code) {
        throw 'sjis not supported.';
      }
    }('\u53cb', 0x9746);

    var _bytes = stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return ~~(_bytes.length / 2);
    };

    _this.write = function(buffer) {

      var data = _bytes;

      var i = 0;

      while (i + 1 < data.length) {

        var c = ( (0xff & data[i]) << 8) | (0xff & data[i + 1]);

        if (0x8140 <= c && c <= 0x9FFC) {
          c -= 0x8140;
        } else if (0xE040 <= c && c <= 0xEBBF) {
          c -= 0xC140;
        } else {
          throw 'illegal char at ' + (i + 1) + '/' + c;
        }

        c = ( (c >>> 8) & 0xff) * 0xC0 + (c & 0xff);

        buffer.put(c, 13);

        i += 2;
      }

      if (i < data.length) {
        throw 'illegal char at ' + (i + 1);
      }
    };

    return _this;
  };

  //=====================================================================
  // GIF Support etc.
  //

  //---------------------------------------------------------------------
  // byteArrayOutputStream
  //---------------------------------------------------------------------

  var byteArrayOutputStream = function() {

    var _bytes = [];

    var _this = {};

    _this.writeByte = function(b) {
      _bytes.push(b & 0xff);
    };

    _this.writeShort = function(i) {
      _this.writeByte(i);
      _this.writeByte(i >>> 8);
    };

    _this.writeBytes = function(b, off, len) {
      off = off || 0;
      len = len || b.length;
      for (var i = 0; i < len; i += 1) {
        _this.writeByte(b[i + off]);
      }
    };

    _this.writeString = function(s) {
      for (var i = 0; i < s.length; i += 1) {
        _this.writeByte(s.charCodeAt(i) );
      }
    };

    _this.toByteArray = function() {
      return _bytes;
    };

    _this.toString = function() {
      var s = '';
      s += '[';
      for (var i = 0; i < _bytes.length; i += 1) {
        if (i > 0) {
          s += ',';
        }
        s += _bytes[i];
      }
      s += ']';
      return s;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64EncodeOutputStream
  //---------------------------------------------------------------------

  var base64EncodeOutputStream = function() {

    var _buffer = 0;
    var _buflen = 0;
    var _length = 0;
    var _base64 = '';

    var _this = {};

    var writeEncoded = function(b) {
      _base64 += String.fromCharCode(encode(b & 0x3f) );
    };

    var encode = function(n) {
      if (n < 0) {
        // error.
      } else if (n < 26) {
        return 0x41 + n;
      } else if (n < 52) {
        return 0x61 + (n - 26);
      } else if (n < 62) {
        return 0x30 + (n - 52);
      } else if (n == 62) {
        return 0x2b;
      } else if (n == 63) {
        return 0x2f;
      }
      throw 'n:' + n;
    };

    _this.writeByte = function(n) {

      _buffer = (_buffer << 8) | (n & 0xff);
      _buflen += 8;
      _length += 1;

      while (_buflen >= 6) {
        writeEncoded(_buffer >>> (_buflen - 6) );
        _buflen -= 6;
      }
    };

    _this.flush = function() {

      if (_buflen > 0) {
        writeEncoded(_buffer << (6 - _buflen) );
        _buffer = 0;
        _buflen = 0;
      }

      if (_length % 3 != 0) {
        // padding
        var padlen = 3 - _length % 3;
        for (var i = 0; i < padlen; i += 1) {
          _base64 += '=';
        }
      }
    };

    _this.toString = function() {
      return _base64;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64DecodeInputStream
  //---------------------------------------------------------------------

  var base64DecodeInputStream = function(str) {

    var _str = str;
    var _pos = 0;
    var _buffer = 0;
    var _buflen = 0;

    var _this = {};

    _this.read = function() {

      while (_buflen < 8) {

        if (_pos >= _str.length) {
          if (_buflen == 0) {
            return -1;
          }
          throw 'unexpected end of file./' + _buflen;
        }

        var c = _str.charAt(_pos);
        _pos += 1;

        if (c == '=') {
          _buflen = 0;
          return -1;
        } else if (c.match(/^\s$/) ) {
          // ignore if whitespace.
          continue;
        }

        _buffer = (_buffer << 6) | decode(c.charCodeAt(0) );
        _buflen += 6;
      }

      var n = (_buffer >>> (_buflen - 8) ) & 0xff;
      _buflen -= 8;
      return n;
    };

    var decode = function(c) {
      if (0x41 <= c && c <= 0x5a) {
        return c - 0x41;
      } else if (0x61 <= c && c <= 0x7a) {
        return c - 0x61 + 26;
      } else if (0x30 <= c && c <= 0x39) {
        return c - 0x30 + 52;
      } else if (c == 0x2b) {
        return 62;
      } else if (c == 0x2f) {
        return 63;
      } else {
        throw 'c:' + c;
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // gifImage (B/W)
  //---------------------------------------------------------------------

  var gifImage = function(width, height) {

    var _width = width;
    var _height = height;
    var _data = new Array(width * height);

    var _this = {};

    _this.setPixel = function(x, y, pixel) {
      _data[y * _width + x] = pixel;
    };

    _this.write = function(out) {

      //---------------------------------
      // GIF Signature

      out.writeString('GIF87a');

      //---------------------------------
      // Screen Descriptor

      out.writeShort(_width);
      out.writeShort(_height);

      out.writeByte(0x80); // 2bit
      out.writeByte(0);
      out.writeByte(0);

      //---------------------------------
      // Global Color Map

      // black
      out.writeByte(0x00);
      out.writeByte(0x00);
      out.writeByte(0x00);

      // white
      out.writeByte(0xff);
      out.writeByte(0xff);
      out.writeByte(0xff);

      //---------------------------------
      // Image Descriptor

      out.writeString(',');
      out.writeShort(0);
      out.writeShort(0);
      out.writeShort(_width);
      out.writeShort(_height);
      out.writeByte(0);

      //---------------------------------
      // Local Color Map

      //---------------------------------
      // Raster Data

      var lzwMinCodeSize = 2;
      var raster = getLZWRaster(lzwMinCodeSize);

      out.writeByte(lzwMinCodeSize);

      var offset = 0;

      while (raster.length - offset > 255) {
        out.writeByte(255);
        out.writeBytes(raster, offset, 255);
        offset += 255;
      }

      out.writeByte(raster.length - offset);
      out.writeBytes(raster, offset, raster.length - offset);
      out.writeByte(0x00);

      //---------------------------------
      // GIF Terminator
      out.writeString(';');
    };

    var bitOutputStream = function(out) {

      var _out = out;
      var _bitLength = 0;
      var _bitBuffer = 0;

      var _this = {};

      _this.write = function(data, length) {

        if ( (data >>> length) != 0) {
          throw 'length over';
        }

        while (_bitLength + length >= 8) {
          _out.writeByte(0xff & ( (data << _bitLength) | _bitBuffer) );
          length -= (8 - _bitLength);
          data >>>= (8 - _bitLength);
          _bitBuffer = 0;
          _bitLength = 0;
        }

        _bitBuffer = (data << _bitLength) | _bitBuffer;
        _bitLength = _bitLength + length;
      };

      _this.flush = function() {
        if (_bitLength > 0) {
          _out.writeByte(_bitBuffer);
        }
      };

      return _this;
    };

    var getLZWRaster = function(lzwMinCodeSize) {

      var clearCode = 1 << lzwMinCodeSize;
      var endCode = (1 << lzwMinCodeSize) + 1;
      var bitLength = lzwMinCodeSize + 1;

      // Setup LZWTable
      var table = lzwTable();

      for (var i = 0; i < clearCode; i += 1) {
        table.add(String.fromCharCode(i) );
      }
      table.add(String.fromCharCode(clearCode) );
      table.add(String.fromCharCode(endCode) );

      var byteOut = byteArrayOutputStream();
      var bitOut = bitOutputStream(byteOut);

      // clear code
      bitOut.write(clearCode, bitLength);

      var dataIndex = 0;

      var s = String.fromCharCode(_data[dataIndex]);
      dataIndex += 1;

      while (dataIndex < _data.length) {

        var c = String.fromCharCode(_data[dataIndex]);
        dataIndex += 1;

        if (table.contains(s + c) ) {

          s = s + c;

        } else {

          bitOut.write(table.indexOf(s), bitLength);

          if (table.size() < 0xfff) {

            if (table.size() == (1 << bitLength) ) {
              bitLength += 1;
            }

            table.add(s + c);
          }

          s = c;
        }
      }

      bitOut.write(table.indexOf(s), bitLength);

      // end code
      bitOut.write(endCode, bitLength);

      bitOut.flush();

      return byteOut.toByteArray();
    };

    var lzwTable = function() {

      var _map = {};
      var _size = 0;

      var _this = {};

      _this.add = function(key) {
        if (_this.contains(key) ) {
          throw 'dup key:' + key;
        }
        _map[key] = _size;
        _size += 1;
      };

      _this.size = function() {
        return _size;
      };

      _this.indexOf = function(key) {
        return _map[key];
      };

      _this.contains = function(key) {
        return typeof _map[key] != 'undefined';
      };

      return _this;
    };

    return _this;
  };

  var createDataURL = function(width, height, getPixel) {
    var gif = gifImage(width, height);
    for (var y = 0; y < height; y += 1) {
      for (var x = 0; x < width; x += 1) {
        gif.setPixel(x, y, getPixel(x, y) );
      }
    }

    var b = byteArrayOutputStream();
    gif.write(b);

    var base64 = base64EncodeOutputStream();
    var bytes = b.toByteArray();
    for (var i = 0; i < bytes.length; i += 1) {
      base64.writeByte(bytes[i]);
    }
    base64.flush();

    return 'data:image/gif;base64,' + base64;
  };

  //---------------------------------------------------------------------
  // returns qrcode function.

  return qrcode;
}();

// multibyte support
!function() {

  qrcode.stringToBytesFuncs['UTF-8'] = function(s) {
    // http://stackoverflow.com/questions/18729405/how-to-convert-utf8-string-to-byte-array
    function toUTF8Array(str) {
      var utf8 = [];
      for (var i=0; i < str.length; i++) {
        var charcode = str.charCodeAt(i);
        if (charcode < 0x80) utf8.push(charcode);
        else if (charcode < 0x800) {
          utf8.push(0xc0 | (charcode >> 6),
              0x80 | (charcode & 0x3f));
        }
        else if (charcode < 0xd800 || charcode >= 0xe000) {
          utf8.push(0xe0 | (charcode >> 12),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
        // surrogate pair
        else {
          i++;
          // UTF-16 encodes 0x10000-0x10FFFF by
          // subtracting 0x10000 and splitting the
          // 20 bits of 0x0-0xFFFFF into two halves
          charcode = 0x10000 + (((charcode & 0x3ff)<<10)
            | (str.charCodeAt(i) & 0x3ff));
          utf8.push(0xf0 | (charcode >>18),
              0x80 | ((charcode>>12) & 0x3f),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
      }
      return utf8;
    }
    return toUTF8Array(s);
  };

}();

(function (factory) {
  if (typeof define === 'function' && define.amd) {
      define([], factory);
  } else if (typeof exports === 'object') {
      module.exports = factory();
  }
}(function () {
    return qrcode;
}));

document.querySelectorAll('template[data-sp]').forEach(function(t){t.replaceWith(t.content)});
{
const ICONS={"chat":"<path d=\"M7.9 20A9 9 0 1 0 4 16.1L2 22Z\"/>","star":"<path d=\"M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z\"/>","repeat":"<path d=\"m17 2 4 4-4 4\"/><path d=\"M3 11v-1a4 4 0 0 1 4-4h14\"/><path d=\"m7 22-4-4 4-4\"/><path d=\"M21 13v1a4 4 0 0 1-4 4H3\"/>","gift":"<rect x=\"3\" y=\"8\" width=\"18\" height=\"4\" rx=\"1\"/><path d=\"M12 8v13\"/><path d=\"M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7\"/><path d=\"M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5\"/>","volume":"<path d=\"M11 5 6 9H2v6h4l5 4V5z\"/><path d=\"M15.5 8.5a5 5 0 0 1 0 7\"/><path d=\"M19 5a10 10 0 0 1 0 14\"/>","send":"<path d=\"M22 2 11 13\"/><path d=\"M22 2 15 22l-4-9-9-4 20-7z\"/>","truck":"<path d=\"M1 4h14v12H1zM15 9h4l4 4v3h-8\"/><circle cx=\"5.5\" cy=\"18.5\" r=\"2\"/><circle cx=\"18.5\" cy=\"18.5\" r=\"2\"/>","clock":"<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7v5l3 2\"/>","chart":"<path d=\"M3 3v18h18\"/><path d=\"M7 15v2M11 11v6M15 7v10M19 12v5\"/>","user":"<circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 21a8 8 0 0 1 16 0\"/>","menu":"<path d=\"M3 6h18M3 12h18M3 18h18\"/>","mail":"<rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"m3 7 9 6 9-6\"/>","phone":"<rect x=\"7\" y=\"2\" width=\"10\" height=\"20\" rx=\"2\"/><path d=\"M11 18h2\"/>","printer":"<path d=\"M6 9V3h12v6\"/><rect x=\"3\" y=\"9\" width=\"18\" height=\"8\" rx=\"2\"/><path d=\"M7 14h10v7H7z\"/>","db":"<ellipse cx=\"12\" cy=\"5\" rx=\"8\" ry=\"3\"/><path d=\"M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5\"/><path d=\"M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3\"/>","cal":"<rect x=\"3\" y=\"4\" width=\"18\" height=\"17\" rx=\"2\"/><path d=\"M16 2v4M8 2v4M3 10h18\"/>","hq":"<path d=\"M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6\"/>","camera":"<path d=\"M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z\"/><circle cx=\"12\" cy=\"13\" r=\"4\"/>","spark":"<path d=\"M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9z\"/><path d=\"M19 3v4M17 5h4\"/>","cart":"<path d=\"M3 4h2l2.5 11h11L21 7H6\"/><circle cx=\"9\" cy=\"20\" r=\"1.5\"/><circle cx=\"18\" cy=\"20\" r=\"1.5\"/>","check":"<path d=\"M5 12l5 5L20 7\"/>","left":"<path d=\"M15 18l-6-6 6-6\"/>","right":"<path d=\"M9 18l6-6-6-6\"/>","plus":"<path d=\"M12 5v14M5 12h14\"/>","minus":"<path d=\"M5 12h14\"/>","rotate":"<path d=\"M21 12a9 9 0 1 1-2.6-6.4L21 8\"/><path d=\"M21 3v5h-5\"/>","trash":"<path d=\"M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14\"/>","download":"<path d=\"M12 3v12M7 10l5 5 5-5M5 21h14\"/>","qr":"<rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/><path d=\"M14 14h3v3h-3zM18 18h3v3h-3z\"/>","lock":"<rect x=\"4\" y=\"11\" width=\"16\" height=\"10\" rx=\"2\"/><path d=\"M8 11V7a4 4 0 0 1 8 0v4\"/>","palette":"<path d=\"M12 3a9 9 0 1 0 0 18c1.1 0 1.5-.8 1.5-1.6 0-1.4-1.2-1.6-1.2-2.9 0-.9.7-1.5 1.7-1.5H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8z\"/><circle cx=\"7.5\" cy=\"11\" r=\"1\"/><circle cx=\"10\" cy=\"7\" r=\"1\"/><circle cx=\"15\" cy=\"7.5\" r=\"1\"/>","type":"<path d=\"M4 7V4h16v3M9 20h6M12 4v16\"/>","smile":"<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01\"/>","pen":"<path d=\"M12 20h9\"/><path d=\"M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z\"/>","upload":"<path d=\"M12 21V9M7 14l5-5 5 5M5 3h14\"/>","layout":"<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><path d=\"M3 15h18\"/>","image":"<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><circle cx=\"9\" cy=\"9\" r=\"2\"/><path d=\"M21 15l-5-5L5 21\"/>","tag":"<path d=\"M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z\"/><circle cx=\"7.5\" cy=\"7.5\" r=\"1.5\"/>","money":"<rect x=\"2\" y=\"6\" width=\"20\" height=\"12\" rx=\"2\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M6 12h.01M18 12h.01\"/>","tv":"<rect x=\"2\" y=\"4\" width=\"20\" height=\"13\" rx=\"2\"/><path d=\"M8 21h8M12 17v4\"/>","zoom":"<circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"M21 21l-4.3-4.3M11 8v6M8 11h6\"/>","x":"<path d=\"M18 6L6 18M6 6l12 12\"/>","search":"<circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"M21 21l-4.3-4.3\"/>","store":"<path d=\"M3 9l1.5-5h15L21 9M4 9v11h16V9M3 9h18M9 20v-6h6v6\"/>","heart":"<path d=\"M12 20s-7-4.4-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.6-9 9-9 9z\"/>","layers":"<path d=\"M12 3l9 5-9 5-9-5z\"/><path d=\"M3 13l9 5 9-5\"/>","copy":"<rect x=\"9\" y=\"9\" width=\"12\" height=\"12\" rx=\"2\"/><path d=\"M5 15V5a2 2 0 0 1 2-2h8\"/>","grid":"<rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1.5\"/>"};
const I=n=>`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]||""}</svg>`;
const LOGO=document.querySelector('.side .logo img').src;
// PDF and ZIP libraries load the first time someone prints or downloads (served from snavvo.com, exact versions).
// Public pages have real addresses (snavvo.com/shop). Old #links and printed QR codes keep working:
// a page name in the hash (snavvo.com/#shop) is moved into the address. App states (#order, #kiosk-…, #tv-…) stay in the hash.
const SPM={"home":{"path":"/","title":"Snavvo · Photo keepsakes made in Singapore","desc":"Turn your photos into magnets, keychains, badges and more, made in Singapore. Order online, or book a live keepsake station for your event."},"activations":{"path":"/events","title":"Event packages · Snavvo","desc":"A live photo keepsake station for your event in Singapore. Essential from S$688, Signature from S$1,288, Premium from S$2,188, or a free pop-up where guests pay. Check your date."},"story":{"path":"/story","title":"Our story · Snavvo","desc":"Snavvo is the keepsake studio by Custominations, a Singapore gifts and apparel company. Snap it. Keep it."},"shop":{"path":"/shop","title":"Shop photo keepsakes · Snavvo","desc":"Photo keepsakes from S$4.50 each: magnets, badges, mirrors, bottle openers and keychains, made in Singapore. Free delivery from S$40."},"how":{"path":"/how-it-works","title":"How it works · Snavvo","desc":"Order photo keepsakes online and we deliver in Singapore, or make one on the spot at an event. Here is how both work."},"login":{"path":"/login","title":"Login · Snavvo","desc":"Sign in to see your Snavvo orders.","noindex":true},"account":{"path":"/account","title":"My account · Snavvo","desc":"Your Snavvo orders and receipts.","noindex":true},"delivery":{"path":"/delivery","title":"Delivery · Snavvo","desc":"How and when Snavvo keepsake orders are made, dispatched and delivered in Singapore."},"reprints":{"path":"/reprints","title":"Reprints · Snavvo","desc":"If a keepsake arrives damaged, misprinted or faulty, tell us within 7 days of delivery and we reprint it at no cost to you."},"terms":{"path":"/terms","title":"Terms of sale · Snavvo","desc":"The terms for orders placed on snavvo.com."},"contact":{"path":"/contact","title":"Contact · Snavvo","desc":"Get in touch with the Snavvo team at Custominations, Singapore."},"faq":{"path":"/faq","title":"Questions and answers · Snavvo","desc":"Quick answers about ordering photo keepsakes online from Snavvo."},"operators":{"path":"/operators","title":"For vendors: plans and pricing · Snavvo","desc":"Run Snavvo keepsake stations at your events. Free plan, Event Pass for 24 or 48 hours, or Pro monthly or yearly."},"track":{"path":"/track","title":"Your dispatch details · Snavvo","desc":"Your Snavvo order has been dispatched. See the dispatch photo and tracking details.","noindex":true},"rewards":{"path":"/rewards","title":"Snavvo Rewards · Loyalty and referrals","desc":"S$5 off your 3rd order, a free add-on on your 5th and S$10 off plus free delivery on your 9th. Give a friend S$3 off and get S$3 credit."},"quote":{"path":"/quote","title":"Your booking quote · Snavvo","desc":"Your Snavvo live keepsake station quote. Read the terms, accept online and pay to confirm your date.","noindex":true},"privacy":{"path":"/privacy","title":"Privacy policy · Snavvo","desc":"How Snavvo collects, uses, shares and deletes your personal data, and how to reach our Data Protection Officer."},"vendorterms":{"path":"/vendor-terms","title":"Vendor data terms · Snavvo","desc":"Who is responsible for guests' personal data when a business runs Snavvo at its own events."}},SITE_ORIGIN='https://www.snavvo.com';
// A friend's referral link (?ref=CODE) is remembered on this device and filled in at checkout.
try{const rp=new URLSearchParams(location.search).get('ref');if(rp&&/^[A-Za-z0-9]{4,24}$/.test(rp))localStorage.setItem('snv_ref',rp.toUpperCase())}catch(x){}
const SITE_PATH=Object.fromEntries(Object.entries(SPM).map(([k,v])=>[k,v.path]));
const PATH_SITE=Object.assign(Object.fromEntries(Object.entries(SITE_PATH).map(([k,v])=>[v,k])),{'/activations':'activations','/index':'home','/pricing':'shop'});
const pathPage=()=>PATH_SITE[location.pathname.replace(/\.html$/,'').replace(/(.)\/+$/,'$1')];
const curPage=()=>location.hash.slice(1)||pathPage()||'';
let _lastR='';
// Privacy-friendly measurement: first-party only (our own Supabase), no cookies, no names, emails or photos.
// A random id per browser tab (sessionStorage) links the steps of one visit. Browsers that send Do Not Track
// or Global Privacy Control are not counted; errors are still logged so we can fix them.
const TRK={q:[],t:0,n:0,seen:new Set(),sid:(()=>{try{let v=sessionStorage.getItem('snv_sid');if(!v){v=Math.random().toString(36).slice(2)+Date.now().toString(36);sessionStorage.setItem('snv_sid',v)}return v}catch(e){return 'nosess'+Math.random().toString(36).slice(2,10)}})(),
 off:navigator.globalPrivacyControl===true||navigator.doNotTrack==='1'||/[?&]notrack\b/.test(location.search),
 // If the database has no track() yet (update not applied), stop asking for 6 hours instead of failing on every page.
 dead:(()=>{try{return Date.now()-(+localStorage.getItem('snv_trk404')||0)<216e5}catch(e){return false}})()};
function trkSend(){const C=window.MZ_CONFIG||{};clearTimeout(TRK.t);TRK.t=0;if(TRK.dead){TRK.q.length=0;return}if(!TRK.q.length||!C.supabaseUrl||!C.supabaseAnonKey)return;const ev=TRK.q.splice(0,20);
 try{fetch(C.supabaseUrl+'/rest/v1/rpc/track',{method:'POST',keepalive:true,headers:{'content-type':'application/json',apikey:C.supabaseAnonKey,authorization:'Bearer '+C.supabaseAnonKey},body:JSON.stringify({p_sid:TRK.sid,p_events:ev})}).then(r=>{if(r.status===404){TRK.dead=true;TRK.q.length=0;try{localStorage.setItem('snv_trk404',String(Date.now()))}catch(e){}}}).catch(()=>{})}catch(e){}}
function trkPush(e){if(TRK.n>=200)return;TRK.n++;TRK.q.push(e);if(TRK.q.length>=20)trkSend();else if(!TRK.t)TRK.t=setTimeout(trkSend,3000)}
function track(n,d){if(TRK.off||/^\/admin/.test(location.pathname)&&!/^(kiosk_started|event_order_placed)$/.test(n))return;trkPush({k:'event',n,p:location.pathname,d:d||{}})}
// Errors raised by browser extensions or injected scripts are not ours; leave them out of the log.
const NOT_OURS=/message channel closed|Extension context|chrome-extension:|moz-extension:|safari-(web-)?extension:|ResizeObserver loop|^Script error\.?$/i;
function trackErr(kind,d){if(NOT_OURS.test(d.msg||'')||NOT_OURS.test(d.src||''))return;const key=kind+(d.msg||d.url||'');if(TRK.seen.has(key)||TRK.seen.size>=15)return;TRK.seen.add(key);trkPush({k:'error',n:kind,p:location.pathname+(location.hash.startsWith('#kiosk-')||location.hash.startsWith('#tv-')?'#'+location.hash.slice(1).split('-')[0]:''),d:Object.assign({ua:navigator.userAgent.slice(0,120)},d)})}
window.addEventListener('error',e=>{if(!e.message)return;const f=String(e.filename||'');if(f&&!f.startsWith(location.origin))return;trackErr('js',{msg:String(e.message).slice(0,300),src:f.split('/').pop().slice(0,80),line:e.lineno,col:e.colno})});
window.addEventListener('unhandledrejection',e=>{const r=e.reason;trackErr('promise',{msg:String(r&&r.message||r).slice(0,300)})});
{const _f=window.fetch.bind(window);window.fetch=async(...a)=>{const u=String(a[0]&&a[0].url||a[0]);let r;try{r=await _f(...a)}catch(x){if(/\/api\//.test(u))trackErr('api',{url:u.replace(/^https?:\/\/[^/]+/,'').split('?')[0].slice(0,80),status:0});throw x}
 if(r.status>=500&&r.status!==501&&!/rpc\/track/.test(u)&&(/\/api\//.test(u)||/supabase\.co/.test(u)))trackErr('api',{url:u.replace(/^https?:\/\/[^/]+/,'').split('?')[0].slice(0,80),status:r.status});return r}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')trkSend()});window.addEventListener('pagehide',trkSend);
function navTo(pg){const p=SITE_PATH[pg];if(!p){location.hash=pg;return}if(location.pathname!==p||location.hash)history.pushState(null,'',p+location.search);route()}
document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[href^="/"]');if(!a||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||a.target==='_blank'||a.hasAttribute('download'))return;
 const u=new URL(a.href,location.href),pg=PATH_SITE[u.pathname];if(!pg||u.hash||u.origin!==location.origin)return;e.preventDefault();navTo(pg)});
window.addEventListener('popstate',()=>setTimeout(()=>{if(location.href!==_lastR)route()},0));
const LIBS={jspdf:'/vendor/jspdf@2.5.1/jspdf.umd.min.js',JSZip:'/vendor/jszip@3.10.1/jszip.min.js'};
function needLib(name){if(window[name])return Promise.resolve(window[name]);const s0=document.createElement('script');return new Promise(ok=>{if(needLib[name])return needLib[name].then(ok);s0.src=LIBS[name];s0.onload=()=>ok(window[name]||null);s0.onerror=()=>{needLib[name]=null;s0.remove();ok(null)};document.head.appendChild(s0);needLib[name]=new Promise(r=>{s0.addEventListener('load',()=>r(window[name]||null));s0.addEventListener('error',()=>r(null))})})}
// The logo as a data URL, for PDFs (jsPDF needs the image data, not a link).
let _logoData=null;async function logoData(){if(_logoData)return _logoData;const b=await (await fetch(LOGO)).blob();_logoData=await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b)});return _logoData}
// Guest, kiosk and TV links use the site the app is running on (www.snavvo.com when live);
// inside the Claude preview they point to the live site.
const PUBLIC_URL=/^https?:$/.test(location.protocol)&&!/(^|\.)claude\.ai$|claudeusercontent|anthropic/.test(location.hostname)?location.origin+'/':'https://www.snavvo.com/';
// ===== master data (franchise level) =====
const SPECS={
 k37:{name:'Keychain 37',shape:'circle',print:39,cut:37,face:37,safe:33,wraps:false,per:24},
 sq61:{name:'Square 61',shape:'rsq',print:65.17,radius:4.5,cut:61,face:51,safe:48,wraps:true,per:8},
 r70:{name:'Round 70',shape:'circle',print:72,cut:70,face:58,safe:55,wraps:true,per:8}};
function slots(k){const out=[];
 if(k==='k37'){const D=37,G=8,x0=(210-(4*D+3*G))/2;for(let r=0;r<6;r++)for(let c=0;c<4;c++)out.push([x0+c*(D+G)+D/2,9+r*(D+G)+D/2]);}
 if(k==='sq61'){const P=65.17,G=5,x0=(210-(2*P+G))/2;for(let r=0;r<4;r++)for(let c=0;c<2;c++)out.push([x0+c*(P+G)+P/2,5+r*(P+G)+P/2]);}
 if(k==='r70'){const P=72,d=P+4,pt=Math.sqrt(d*d-(d/2)**2),x0=(210-(d*1.5+P))/2+P/2;for(let r=0;r<4;r++){(r%2?[d/2,d*1.5]:[0,d]).forEach(x=>out.push([x0+x,6+P/2+r*pt]));}}
 if(!out.length&&String(k).startsWith('c_')&&typeof machineFor==='function'){const mt=machineFor(k);if(mt)return gridFor({...mt,page:'a4'}).slots}
 return out}
// Feature flags. The franchise model (many outlets, royalties) stays in the code but is hidden while off.
const FEATURES={franchise:false};
// Shop bundles (online shop). Edited in Settings, stored in the public config, checked again by place_order.
const R6=['key','sqm','rdm','bad','mir','bot'];
const DEF_BUNDLES=[{id:'b1',name:'Just one',size:1,price:8,prods:R6,active:true,badge:''},{id:'b4',name:'Fab four',size:4,price:24,prods:R6,active:true,badge:'Most popular'},{id:'b9',name:'Party of nine',size:9,price:45,prods:R6,active:true,badge:'Save more'},{id:'b15',name:'Crew of fifteen',size:15,price:67.5,prods:R6,active:true,badge:'Best value'}];
const defBundles=()=>DEF_BUNDLES.map(b=>({...b,prods:[...b.prods]}));
// Plan tiers stored on each customer's profile (profiles.tier). Gate a feature with CLOUD.can('name').
const TIER_RANK={free:1,basic:2,pro:3};
const PLAN_FEATURES={saveDesigns:'basic',premiumDesigns:'basic',reorder:'basic',nfcGallery:'basic',eventPages:'pro',proofPack:'pro',customBranding:'pro',bulkOrders:'pro'};
const PRODUCTS=[
 {id:'key',name:'Keychain',spec:'k37',price:8,sub:'37 mm · flat'},{id:'sqm',name:'Square magnet',spec:'sq61',price:10,sub:'51 mm front'},{id:'rdm',name:'Round magnet',spec:'r70',price:10,sub:'58 mm front'},
 {id:'bad',name:'Button badge',spec:'r70',price:8,sub:'58 mm pin'},{id:'bot',name:'Bottle opener',spec:'r70',price:12,sub:'58 mm · opener back'},{id:'mir',name:'Pocket mirror',spec:'r70',price:12,sub:'58 mm · mirror back'}];
const PROD=id=>PRODUCTS.find(p=>p.id===id);
const BUN=id=>(S.bundles||[]).find(b=>b.id===id);
const liveBundles=()=>(S.bundles||[]).filter(b=>b.active&&b.size>0).sort((a,b)=>a.size-b.size||a.price-b.price);
const eachL=b=>money(Math.round(b.price/b.size*100)/100);
const biggerBundle=(b,prods)=>liveBundles().find(x=>x.size>b.size&&prods.every(p=>x.prods.includes(p)));
// Bundle pricing (Shop). The chosen bundle is the minimum. Extra pieces cost the per-piece price of the
// biggest bundle reached; reaching a bigger bundle's size switches to its price. With the cap on (default),
// the total never goes above the next bundle up (e.g. 8 pieces never cost more than the 9-pack).
// place_order on the server works this out the same way.
const shopCap=()=>!(S.shopRules&&S.shopRules.cap===false);
// Checkout rules (Settings → Shop checkout) and Pro plan prices (Settings → Pricing model). Prices include GST.
const RW_DEF={on:true,minSpend:24,ladder:[{n:3,kind:'off',amount:5},{n:5,kind:'addon'},{n:9,kind:'off',amount:10,freeShip:true}],refGive:3,refGet:3,refCap:10,creditMonths:6};
const rwR=()=>({...RW_DEF,...((S&&S.shopRules&&S.shopRules.rewards)||{})});
const shopR=()=>({cap:true,deliveryFee:8,freeOver:40,mailOn:true,mailFee:3,addonPiece:2.5,nfcFee:10,guests:true,gstRate:9,gstNo:'',seller:'Custominations Pte. Ltd.',dispatchDays:3,email:'',whatsapp:'+65 8881 6821',uen:'',address:'',...(S.shopRules||{})});
// Singapore public holidays that fall on a weekday (MOM list, checked 10 Dec 2026). Add next year's dates each June.
const SG_PH=new Set(['2026-12-25','2027-01-01','2027-02-08','2027-03-10','2027-03-26','2027-05-17','2027-05-20','2027-08-09','2027-10-28']);
// Date the order leaves us if paid today: N working days later (no weekends or public holidays), Singapore time.
function dispatchBy(now=Date.now()){const d=+shopR().dispatchDays||0;if(!d)return '';let t=new Date(now+288e5),n=0;
 while(n<d){t=new Date(t.getTime()+864e5);const wd=t.getUTCDay();if(wd&&wd!==6&&!SG_PH.has(t.toISOString().slice(0,10)))n++}
 return t.toLocaleDateString('en-SG',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'})}
// Postal code → address, from OneMap (Singapore Land Authority). Fills the address only if it's empty or was filled by us.
const UNIT_RE=/^#\d{1,3}-\d{1,5}[A-Z]?$/;
const unitFix=v=>{let x=String(v||'').trim().toUpperCase().replace(/\s*-\s*/g,'-').replace(/^#\s+/,'#');if(/^\d{1,3}-\d{1,5}[A-Z]?$/.test(x))x='#'+x;return x};
async function postalLookup(pc){if(!/^\d{6}$/.test(pc))return null;try{const r=await fetch(`https://www.onemap.gov.sg/api/common/elastic/search?searchVal=${pc}&returnGeom=N&getAddrDetails=Y&pageNum=1`);if(!r.ok)return null;const j=await r.json(),x=(j.results||[])[0];if(!x||x.POSTAL!==pc)return null;
 const tc=v=>String(v||'').toLowerCase().replace(/\b([a-z])/g,m=>m.toUpperCase()),b=x.BUILDING&&x.BUILDING!=='NIL'?tc(x.BUILDING):'';return `${x.BLK_NO&&x.BLK_NO!=='NIL'?x.BLK_NO+' ':''}${tc(x.ROAD_NAME)}${b?', '+b:''}`.trim()}catch(e){return null}}
const dispatchTxt=()=>{const d=+shopR().dispatchDays||0;return d?`We dispatch within ${d} working day${d>1?'s':''} of payment.`:''};
const planR=()=>({monthlyOn:true,passesOn:true,yearlyOn:true,monthly:99,yearly:990,pass24:29,pass48:49,freeEvents:1,freeFee:0.4,...(S.planRules||{})});
const delFee=sub=>{const r=shopR();return sub<+r.freeOver?Math.round(+r.deliveryFee*100)/100:0};
// Shop add-ons on top of the bundle price (bundle prices unchanged): keychain or bottle opener +S$2.50 a piece,
// NFC chip +S$10 (keychains only). place_order on the server works these out the same way from Settings.
const ADDON_PRODS=['key','bot'];
// Shop flow starts on a Square magnet (no add-on); customers switch per photo in the picker.
const DEF_PROD='sqm';
// Running subtotal (bundle + add-ons, before delivery) with the photo being edited counted in.
const runSub=()=>{const r=g.replace,cart=g.cart.map((c,i)=>i===r&&g.prod?{...c,prod:g.prod}:c);if(r==null&&g.prod)cart.push({prod:g.prod,qty:1});const add=addonsOf(cart);return {sub:Math.round((bundleQuote(g.bundle,cart.map(c=>c.prod)).total+add)*100)/100,add}};
const subTot=(sub,add)=>`<div class="tot"><span class="mut">Subtotal</span><b>${money(sub)}</b>${add?`<small class="mut">incl. ${money(add)} add-ons</small>`:''}</div>`;
const addonEach=c=>{const r=shopR();return (ADDON_PRODS.includes(c.prod)?+r.addonPiece||0:0)+(c.prod==='key'&&c.nfc?+r.nfcFee||0:0)};
const addonsOf=cart=>Math.round(cart.reduce((a,c)=>a+addonEach(c)*(c.qty||1),0)*100)/100;
// Delivery: standard (tracked) below the free-delivery threshold; a single piece may go by untracked mail instead.
const mailOK=pcs=>pcs===1&&shopR().mailOn!==false;
const shipOf=pcs=>g.ship==='mail'&&mailOK(pcs)?'mail':'standard';
const gstOf=(total,rate=shopR().gstRate)=>Math.round(total*rate/(100+ +rate)*100)/100;
function bundleQuote(bid,prods){const ch=BUN(bid);if(!ch)return null;const n=prods.length,fits=b=>prods.every(p=>(b.prods||[]).includes(p)),live=liveBundles();
 const tier=live.filter(b=>b.size>=ch.size&&b.size<=n&&(b.id===ch.id||fits(b))).sort((a,b)=>b.size-a.size)[0]||ch,each=tier.price/tier.size,extra=Math.max(0,n-tier.size);
 let total=tier.price+extra*each;const next=live.filter(b=>b.size>Math.max(n,ch.size)&&fits(b)).sort((a,b)=>a.size-b.size)[0]||null;let capped=false;
 if(shopCap()&&next&&n>=ch.size&&next.price<total-1e-9){total=next.price;capped=true}
 return {chosen:ch,tier,n,extra:n>=ch.size?n-tier.size:0,each:Math.round(each*100)/100,total:Math.round(total*100)/100,next,capped,full:n>=ch.size,toNext:next?next.size-n:0}}
const BACK={rdm:'Magnet',bad:'Button badge',mir:'Pocket mirror',bot:'Bottle opener'};
const addLabel=d=>d>0.004?`+${money(d)}`:d<-0.004?`saves ${money(-d)}`:'no extra cost';
// ===== Event activations: plan per business, machine templates, print PDF, 7-day photo clean-up =====
// The online Shop (event type 'online') keeps its own behaviour; none of these rules apply to it.
const EVENT_KEEP_DAYS=7;
const PLAN_NAMES={free:'Free',pro:'Pro'};
const bizPlan=oid=>{const i=S.planInfo&&S.planInfo[oid];if(i&&i.expires_at&&Date.parse(i.expires_at)<=Date.now())return 'free';return (S.plans&&S.plans[oid])||(oid==='hq'?'pro':'free')};
const evPro=ev=>!!ev&&!isOnline(ev)&&bizPlan(ev.outlet)==='pro';
const decorOK=ev=>isOnline(ev)||evPro(ev);
const PAGES={a4:[210,297,'A4'],a3:[297,420,'A3'],letter:[215.9,279.4,'US Letter']};
function machineFor(k){const m=S.machines||{},sp=SPECS[k];if(!sp)return null;const c=(m.custom||[]).find(x=>'c_'+x.id===k);
 if(c)return {img:sp.print,gap:+c.gap>=0?+c.gap:2.5,margin:c.margin??8,page:c.page||'a4',custom:true};const o=(m.std||{})[k]||{};return {img:+o.img||sp.print,gap:o.gap!=null?+o.gap:2.5,margin:o.margin??8,page:o.page||'a4'}}
function gridFor(mt){const [W,H]=PAGES[mt.page]||PAGES.a4,m=mt.margin,top=m+11,bot=m+7,cols=Math.max(1,Math.floor((W-2*m+mt.gap)/(mt.img+mt.gap))),rows=Math.max(1,Math.floor((H-top-bot+mt.gap)/(mt.img+mt.gap))),gw=cols*mt.img+(cols-1)*mt.gap,x0=(W-gw)/2,out=[];
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)out.push([x0+c*(mt.img+mt.gap)+mt.img/2,top+r*(mt.img+mt.gap)+mt.img/2]);return {W,H,cols,rows,slots:out}}
const ART_IMG={};
function syncMachines(){S.machines=S.machines||{};S.machines.std=S.machines.std||{};S.machines.custom=S.machines.custom||[];
 Object.keys(SPECS).filter(k=>k.startsWith('c_')).forEach(k=>delete SPECS[k]);for(let i=PRODUCTS.length-1;i>=0;i--)if(PRODUCTS[i].custom)PRODUCTS.splice(i,1);
 S.machines.custom.forEach(c=>{const k='c_'+c.id,img=Math.max(10,+c.img||58),face=Math.min(img,+c.face||img),cut=Math.min(img,+c.cut||face);
  SPECS[k]={name:c.name,shape:c.shape==='rsq'?'rsq':'circle',print:img,cut,face,safe:Math.min(face,+c.safe||Math.round(face*.9*10)/10),radius:+c.radius||4,wraps:face<img,per:gridFor({img,gap:+c.gap>=0?+c.gap:2.5,margin:8,page:'a4'}).slots.length,custom:true,artKey:safeArt(c.art)?k:null};
  const art=safeArt(c.art);if(art&&(!ART_IMG[k]||ART_IMG[k].src!==art)){const im=new Image();im.onload=()=>{try{if(typeof edc!=='undefined'&&edc&&g&&g.img)draw()}catch(e){}};im.src=art;ART_IMG[k]=im}
  PRODUCTS.push({id:k,name:c.name,spec:k,price:Math.max(0,+c.price||0),sub:`${face} mm · custom`,custom:true,outlet:c.outlet})})}
function drawArt(ctx,sp,cx,cy,s){const im=sp&&sp.artKey&&ART_IMG[sp.artKey];if(!im||!im.complete||!im.naturalWidth)return;const w=sp.print*s;ctx.save();ctx.beginPath();shapePath(ctx,sp,sp.print,cx,cy,s);ctx.clip();ctx.drawImage(im,cx-w/2,cy-w/2,w,w);ctx.restore()}
// 7-day photo clean-up: counted from the end of the event (Singapore time), or from the order for walk-ins.
function evEndsAt(ev){if(!ev||ev.walkin||!ev.date)return null;const d=ev.dateTo&&ev.dateTo>=ev.date?ev.dateTo:ev.date;const t=new Date(`${d}T${ev.end||'23:59'}:00+08:00`);return isNaN(t)?null:t.getTime()}
function photoExpiry(o){const ev=evOf(o.event);if(!o||isOnline(ev)||(!ev&&o.fulfil))return null;const end=evEndsAt(ev),base=Math.max(end||0,o.t||0);return base+EVENT_KEEP_DAYS*864e5}
const fmtDay=t=>new Date(t).toLocaleDateString('en-SG',{day:'numeric',month:'short',year:'numeric'});
const keepNote=ev=>ev&&!ev.walkin&&ev.date?`Your photo is kept for ${EVENT_KEEP_DAYS} days after this event ends, then deleted automatically.`:`Your photo is kept for ${EVENT_KEEP_DAYS} days after your order, then deleted automatically.`;
function purgeExpiredEvents(){if(CLOUD&&CLOUD.on)return 0;const now=Date.now();let n=0;S.orders.forEach(o=>{const x=photoExpiry(o);if(x&&x<now&&!o.purged){o.items.forEach(i=>{i.img=null});o.phone='';o.purged=true;o.purgedAt=now;n++}});if(n)save();return n}
let S={outlets:[{id:'hq',code:'HQ',name:'Custominations HQ',domain:'live.custominations.sg',royalty:0,staff:2,prices:{}},{id:'east',code:'EST',name:'Sample franchisee',domain:'east.yourbrand.sg',royalty:6,staff:1,prices:{key:9}}],
 events:[{id:'e2',outlet:'hq',code:'E02',type:'station',name:'Sample: ABC Bank Dinner & Dance',date:new Date().toLocaleDateString('en-CA'),start:'18:00',end:'20:00',venue:'Sample venue, Ballroom 2',details:'Sample event. Set up by 5 pm. Banner with client logo.',client:'ABC Bank HR (sample)',contact:'Sample contact',hours:2,comp:150,perGuest:0,capture:'both',mode:'comp',dmin:0,doff:0,guestDecor:true,banner:false,design:null},
 {id:'e1',outlet:'hq',code:'E01',type:'bazaar',venue:'Sample: Community Club atrium',start:'10:00',end:'16:00',details:'',name:'Sample: Community Family Day',date:new Date().toLocaleDateString('en-CA'),mode:'both',claim:'FAMILY26',quota:2,dmin:3,doff:10,guestDecor:true,banner:false,design:null}],
 orders:[],sheets:[],enquiries:[],bundles:defBundles(),shopRules:{cap:true,deliveryFee:8,freeOver:40,mailOn:true,mailFee:3,addonPiece:2.5,nfcFee:10,guests:true,gstRate:9,gstNo:'',seller:'Custominations Pte. Ltd.',whatsapp:'+65 8881 6821'},planRules:{monthlyOn:true,passesOn:true,yearlyOn:true,monthly:99,yearly:990,pass24:29,pass48:49,freeEvents:1,freeFee:0.4},plans:{hq:'pro',east:'free'},machines:{std:{},custom:[]},pin:'',retention:30,cur:'hq',ev:{hq:'auto'},v9:1};
ensureWalkins();syncMachines();
const DB={open(){return new Promise((res,rej)=>{try{const r=indexedDB.open('clk',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}catch(e){rej(e)}})},
 async get(){const d=await this.open();return new Promise(r=>{const q=d.transaction('kv').objectStore('kv').get('state');q.onsuccess=()=>r(q.result);q.onerror=()=>r(null)})},
 async put(v){const d=await this.open();d.transaction('kv','readwrite').objectStore('kv').put(v,'state')}};
let st;function save(){clearTimeout(st);st=setTimeout(()=>(CLOUD&&CLOUD.on&&CLOUD.me)?CLOUD.push():DB.put(S).then(()=>{try{bc&&bc.postMessage('sync')}catch(e){}}).catch(()=>{}),250)}
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'S$'+(+n).toFixed(2);const pad=(n,l=3)=>String(n).padStart(l,'0');
const outlet=()=>S.outlets.find(o=>o.id===S.cur)||S.outlets[0];
// The kiosk PIN belongs to the outlet (each vendor sets its own); S.pin is the fallback for a device that is not signed in.
// The outlet's own PIN. The old built-in '1234' (still saved on some devices) never counts.
const curPin=()=>{const o=outlet();const p=String((o&&o.pin)||S.pin||'');return p==='1234'&&!(o&&o.pin==='1234')?'':p};
// Template artwork must be an uploaded image (data: URL of a PNG, JPEG or WebP). Anything else is ignored, never put in the page.
const safeArt=a=>typeof a==='string'&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(a)?a:'';
const evOf=id=>S.events.find(e=>e.id===id);
const todayStr=()=>new Date().toLocaleDateString('en-CA');
function ensureWalkins(){S.outlets.forEach(o=>{if(!S.events.find(e=>e.outlet===o.id&&e.walkin))S.events.unshift({id:'w-'+o.id,outlet:o.id,code:'W',type:'bazaar',walkin:true,name:'Walk-in shop',date:'',start:'',end:'',venue:'',details:'Used automatically whenever no event is running.',mode:'booth',claim:'',quota:2,dmin:3,doff:10,guestDecor:true,banner:false,design:null,products:null})});
 const o0=S.outlets[0];if(o0&&!S.events.find(e=>e.type==='online'))S.events.push({id:'online',outlet:o0.id,code:'ON',type:'online',name:'Online shop',date:'',start:'',end:'',venue:'',details:'Orders from the Shop page on the website. Paid by PayNow, then collected or delivered.',mode:'paynow',guestDecor:true,banner:false,design:null,products:null})}
function liveEvent(oid){const now=new Date(),td=todayStr(),evs=S.events.filter(e=>e.outlet===oid&&!e.walkin&&e.date&&e.date<=td&&td<=(e.dateTo&&e.dateTo>e.date?e.dateTo:e.date));
 const at=(e,t,off)=>{if(!t)return null;const [h,m]=t.split(':').map(Number),d=new Date(td+'T00:00');d.setHours(h,m+off,0,0);return d};
 const live=evs.find(e=>{const a=at(e,e.start,-30),b=at(e,e.end,60);return a&&b?now>=a&&now<=b:!e.start});
 return live||S.events.find(e=>e.outlet===oid&&e.walkin)||null}
const curEv=()=>{const v=S.ev[S.cur];return (v&&v!=='auto'&&evOf(v))||liveEvent(S.cur)};
const prodOn=(ev,p)=>{if(p.custom&&!(ev&&ev.outlet===p.outlet&&evPro(ev)))return false;return !ev||!Array.isArray(ev.products)||ev.products.includes(p.id)};
const evProdList=oid=>PRODUCTS.filter(p=>!p.custom||p.outlet===oid);
const price=(p,o=outlet())=>o.prices[p.id]??p.price;
const fmtT=t=>new Date(t).toLocaleString('en-SG',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
function toast(m,ic='check'){const t=$('#toast');t.innerHTML=I(ic)+'<span></span>';t.lastChild.textContent=m;t.classList.add('on');clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('on'),2800)}
// Export log (PDPA accountability): every file that carries customer data is recorded in HQ → Data access log.
function logExport(name,data){try{if(!(CLOUD&&CLOUD.on&&CLOUD.me&&CLOUD.log))return;const n=String(name);let a=null;
 if(/^snavvo_customers_/.test(n))a='export_customers';else if(/^snavvo_marketing_list_/.test(n))a='export_marketing';else if(/_proof_pack\.zip$/i.test(n))a='export_proof_pack';
 else if(/\.csv$/i.test(n))a='export_orders';else if(/\.zip$/i.test(n))a='export_photos';else if(/\.pdf$/i.test(n)&&!/^QR_|poster/i.test(n))a='print_pdf';else if(/\.(jpe?g|png|webp)$/i.test(n)&&!/^QR_/i.test(n))a='download_photo';
 if(!a)return;const rows=typeof data==='string'?Math.max(0,data.split('\n').filter(Boolean).length-1):null;CLOUD.log(a,S.cur||null,rows,{file:n.slice(0,120)})}catch(e){}}
async function download(name,data){logExport(name,data);const d=window.claude&&window.claude.use&&await window.claude.use('downloads').catch(()=>null);if(!d){try{const b=data instanceof Blob?data:new Blob([data],{type:/\.csv$/i.test(name)?'text/csv':'application/octet-stream'}),u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);toast('Saved '+name,'download');return true}catch(e){toast('Could not save the file.','x');return false}}
 try{await d.save({filename:name,data});toast('Saved '+name,'download');return true}catch(e){toast(e&&e.code==='declined'?'Download cancelled.':'Could not save ('+(e&&e.code||'error')+').','x');return false}}
const pieceCodes=o=>{const out=[];let n=0;o.items.forEach((it,ii)=>{for(let q=0;q<it.qty;q++){n++;out.push({code:`${o.ref}-${n}`,ii,it})}});return out};
const pcsCount=o=>o.items.reduce((s,i)=>s+i.qty,0);
const STL={new:'Received',printing:'Printing',ready:'Ready',collected:'Picked up'};
// Shop orders are delivered, event orders are picked up. Same four steps, worded for each.
const isShopOrder=o=>!!o&&(isOnline(evOf(o.event))||!!(o.fulfil&&o.fulfil.method==='delivery'));
const STL_SHOP={new:'Received',printing:'Printing',ready:'Ready to ship',collected:'Shipped'},STL_EV={new:'Received',printing:'Printing',ready:'Ready for pickup',collected:'Picked up'};
const stLabel=(o,s)=>(isShopOrder(o)?STL_SHOP:STL_EV)[s||o.status]||s||o.status;
const PAYL={prepaid:'Prepaid',comp:'Complimentary',booth:'Pay at booth',paynow:'PayNow'};
const BLANK='data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#DEDCDE"/></svg>');
const isStation=ev=>!!(ev&&ev.type==='station');
// Event consent (PDPA). Names who runs the event, asks whether the person in the photo is under 13 (a parent or guardian
// then consents and gives their name), and links the Privacy policy. Staff-captured orders: staff confirm the guest agreed;
// the database records which staff login confirmed it and when.
const runBy=ev=>{const o=(S.outlets||[]).find(x=>ev&&x.id===ev.outlet);return ev&&ev.outlet&&ev.outlet!=='hq'&&o&&o.name?`${o.name} (using Snavvo)`:'Snavvo'};
function consentBlock(ev){const who=esc(runBy(ev)),until=`${EVENT_KEEP_DAYS} days after ${ev&&!ev.walkin&&ev.date?'the event ends':'the order'}`,pp='<a href="/privacy" target="_blank" rel="noopener">Privacy policy</a>';
 const kid=`<label class="chk"><input type="checkbox" id="u13" ${g.u13?'checked':''}><span>The person in this photo is under 13</span></label>${g.u13?`<label class="fld" style="margin-top:8px">Parent or guardian's full name<input id="gdn" value="${esc(g.guardian||'')}" maxlength="100" autocomplete="name" required></label>`:''}`;
 const use=`${who} uses ${g.staff?'their':g.u13?'the':'my'} photo, name and mobile number to make and hand over this keepsake${isStation(ev)?', and gives a copy of the keepsake photo to the event organiser as a record of the event':''}. Photos and mobile numbers are deleted automatically ${until}. See the ${pp}.`;
 if(g.staff)return `${kid}<label class="chk"><input type="checkbox" id="cs" ${g.consent?'checked':''}><span>${g.u13?'The parent or guardian':'The guest'} agreed that ${use}</span></label><p class="mut" style="margin:6px 0 0;font-size:13px">${I('check')} Staff capture: your login and the time are recorded with this consent. Name is optional.</p>`;
 return `${kid}<label class="chk"><input type="checkbox" id="cs" ${g.consent?'checked':''}><span>${g.u13?'As their parent or guardian, I agree that':'I agree that'} ${use}</span></label>`}const isOnline=ev=>!!(ev&&ev.type==='online');
const evPieces=ev=>(CLOUD&&CLOUD.on&&!CLOUD.me)?CLOUD.evPieces(ev):S.orders.filter(o=>o.event===ev.id).reduce((s,o)=>s+pcsCount(o),0);
const compLeft=ev=>Math.max(0,(ev.comp||0)-evPieces(ev));
const MINE={k:'clk_mine',mem:[],get(){try{return JSON.parse(localStorage.getItem(this.k)||'[]')}catch(e){return this.mem}},add(id){const a=this.get();if(!a.includes(id)){a.push(id);try{localStorage.setItem(this.k,JSON.stringify(a))}catch(e){this.mem=a}}}};
const evWhen=ev=>[ev.date&&ev.dateTo&&ev.dateTo>ev.date?`${ev.date} to ${ev.dateTo}`:ev.date,ev.start&&ev.end?`${ev.start}–${ev.end}`:''].filter(Boolean).join(' · ');
function shapePath(ctx,sp,size,cx,cy,s){const r=size/2*s;
 if(sp.shape==='circle'){ctx.moveTo(cx+r,cy);ctx.arc(cx,cy,r,0,Math.PI*2);return}
 const rad=sp.radius*size/sp.print*s,x=cx-r,y=cy-r,w=2*r;ctx.moveTo(x+rad,y);ctx.arcTo(x+w,y,x+w,y+w,rad);ctx.arcTo(x+w,y+w,x,y+w,rad);ctx.arcTo(x,y+w,x,y,rad);ctx.arcTo(x,y,x+w,y,rad);ctx.closePath()}
const shapeArt=(sp,sz=64)=>{const g=`<defs><linearGradient id="g${sz}${sp.cut}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFA124"/><stop offset="1" stop-color="#FFA124"/></linearGradient></defs>`;const f=`url(#g${sz}${sp.cut})`;
 if(sp.shape==='circle'){const r=sp.cut<40?17:28;return `<svg width="${sz}" height="${sz}" viewBox="0 0 64 64">${g}<circle cx="32" cy="32" r="${r}" fill="${f}"/><circle cx="32" cy="32" r="${r-5}" fill="none" stroke="#142D78" stroke-opacity=".45" stroke-dasharray="3 3"/>${sp.cut<40?'<circle cx="32" cy="11" r="4" fill="none" stroke="#142D78" stroke-width="2.5"/>':''}<circle cx="${32-r*.35}" cy="${32-r*.35}" r="${r*.18}" fill="#FFF8EF" opacity=".6"/></svg>`}
 return `<svg width="${sz}" height="${sz}" viewBox="0 0 64 64">${g}<rect x="6" y="6" width="52" height="52" rx="9" fill="${f}"/><rect x="11" y="11" width="42" height="42" rx="6" fill="none" stroke="#142D78" stroke-opacity=".45" stroke-dasharray="3 3"/><circle cx="20" cy="20" r="5" fill="#FFF8EF" opacity=".6"/></svg>`};
const clipStyle=sp=>sp.shape==='circle'?'border-radius:50%':'border-radius:12px';

// ===== frame designer =====
const hooks=new Set(),imgCache={};
// Heavy design assets load on demand: the emoji artwork and the 24 decorative fonts (only Figtree and the brand
// heading face load with the page). The emoji file name and the designer font link are filled in by scripts/build.mjs.
const _ld={};
function loadOnce(key,make){return _ld[key]||(_ld[key]=new Promise((ok,no)=>{const el=make();el.onload=()=>ok();el.onerror=()=>{delete _ld[key];no(new Error('Could not load '+key))};document.head.appendChild(el)}))}
const needEmoji=()=>window.EMOJI_SVG?Promise.resolve():loadOnce('emoji',()=>{const s=document.createElement('script');s.src='/emoji.7d33533da5.js';return s});
const needFonts=()=>loadOnce('fonts',()=>{const l=document.createElement('link');l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family=Montserrat:wght@800&family=Poppins:wght@700&family=Bebas+Neue&family=Righteous&family=Abril+Fatface&family=Playfair+Display:wght@700&family=Cinzel:wght@700&family=Pacifico&family=Lobster&family=Dancing+Script:wght@700&family=Great+Vibes&family=Satisfy&family=Caveat:wght@700&family=Indie+Flower&family=Shadows+Into+Light&family=Permanent+Marker&family=Amatic+SC:wght@700&family=Fredoka:wght@600&family=Baloo+2:wght@800&family=Comfortaa:wght@700&family=Luckiest+Guy&family=ZCOOL+KuaiLe&family=Noto+Sans+SC:wght@700&display=swap';return l});
function designAssets(d){const it=(d&&d.items)||[];return {em:it.some(i=>i.kind==='emoji'),fs:[...new Set(it.filter(i=>i.kind==='text'&&i.font&&i.font!=='Figtree').map(i=>i.font))]}}
function ensureDesignAssets(d){const {em,fs}=designAssets(d),ps=[];if(em&&!window.EMOJI_SVG)ps.push(needEmoji());
 if(fs.length)ps.push(needFonts().then(()=>document.fonts?Promise.all(fs.map(f=>{const x=FONTS.find(y=>y[0]===f);return document.fonts.load(`${x?x[1]:'400'} 40px "${f}"`)})):null));
 return Promise.all(ps).catch(()=>{})}
const designReady=d=>{const {em,fs}=designAssets(d);return (!em||!!window.EMOJI_SVG)&&(!fs.length||(!!_ld.fonts&&(!document.fonts||fs.every(f=>document.fonts.check(`40px "${f}"`)))))};
function getImg(src){if(!src)return null;let im=imgCache[src];if(!im){im=new Image();im.onload=()=>hooks.forEach(f=>{try{f()}catch(e){}});im.src=src;imgCache[src]=im}return im.complete&&im.naturalWidth?im:null}
const SW=['#c0392b','#e2432f','#f08a24','#d4a017','#f5c542','#f06292','#7e57c2','#1f3a68','#2f80ed','#3f8496','#7ccdc0','#2e7d32','#1b5e20','#8d5a3b','#111111','#8a8a8a','#ffffff','#f7efe1'];
const FONTS=[['Figtree', '800'], ['Montserrat', '800'], ['Poppins', '700'], ['Bebas Neue', '400'], ['Righteous', '400'], ['Abril Fatface', '400'], ['Playfair Display', '700'], ['Cinzel', '700'], ['Pacifico', '400'], ['Lobster', '400'], ['Dancing Script', '700'], ['Great Vibes', '400'], ['Satisfy', '400'], ['Caveat', '700'], ['Indie Flower', '400'], ['Shadows Into Light', '400'], ['Permanent Marker', '400'], ['Amatic SC', '700'], ['Fredoka', '600'], ['Baloo 2', '800'], ['Comfortaa', '700'], ['Luckiest Guy', '400'], ['ZCOOL KuaiLe', '400'], ['Noto Sans SC', '700']];
const EMO=[['Christmas','🎄🎅🤶🦌⛄❄️🎁🔔🕯️⭐🌟🍪🥛🧦🎀🛷🧣🧤✨🍬'],['Chinese New Year','🧧🏮🐉🐲🍊🎊🎆🎇🀄🥟🍜🐍🐴🐎🪭🏯💰🪙🍡'],['Party','🎉🎈🎂🍰🧁🥳🍾🥂🎵🎶🎤🪅🎯🏆🥇👑🎟️🪩'],['Love','❤️🧡💛💚💙💜🩷🤍💕💖💗💘💝💞💌😍'],['Wedding & baby','💍💐👰🤵👶🍼🧸🕊️💒🎀🌹🫶'],['Faces','😀😃😄😁😆😊😇🙂😉😋😎🤩🥰😘🤗🤭😜🤪😺👻'],['Animals','🐶🐱🐭🐹🐰🦊🐻🐼🐨🐯🦁🐮🐷🐸🐵🐔🐧🐦🐤🦄🐝🦋🐢🐙🐬🐳🦈🐠🦖🦕'],['Food','🍓🍒🍉🍑🍍🥭🍌🍎🍦🍩🍫🍭🧋☕🍕🍔🍟🍣🍤🥐'],['Nature','🌸🌺🌻🌷🌼🍀🌈☀️🌙☁️🌊🌴🍁🍂🌵🌿🍄⛅'],['Fun & sport','⚽🏀🏸🎾🏓🎮🎨🎭🎬📸🎧🎸🎹🚀🛹🎳'],['Travel & SG','🇸🇬✈️🚗🚌🚲🏖️🏝️🎡🏠🎓💼📚🗺️🧳'],['Hands','👍👏🙌✌️🤞👌🙏💪👋🤙']].map(([n,t])=>[n,[...new Intl.Segmenter().segment(t)].map(x=>x.segment)]);
// EMOJI_SVG lives in src/emoji.js (about 330 KB) and is loaded the first time stickers or an emoji design are needed.
const _emc={};const emoSrc=e=>{const E=window.EMOJI_SVG;if(!E){needEmoji();return null}return _emc[e]||(_emc[e]=E[e]?'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(E[e]):null)};
const EMOJI_FONT='"Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif';
const EL=[
 ['star','Star','<path d="M50 6l13 29 31 3-24 21 7 31-27-16-27 16 7-31L6 38l31-3z" fill="C"/>'],
 ['heart','Heart','<path d="M50 88S10 62 10 34a20 20 0 0 1 40-6 20 20 0 0 1 40 6c0 28-40 54-40 54z" fill="C"/>'],
 ['snow','Snowflake','<g stroke="C" stroke-width="7" stroke-linecap="round" fill="none"><path d="M50 8v84M14 29l72 42M14 71l72-42"/><path d="M40 14l10 10 10-10M40 86l10-10 10 10M17 42l14-3-4-13M83 58l-14 3 4 13M17 58l14 3-4 13M83 42l-14-3 4-13"/></g>'],
 ['tree','Christmas tree','<path d="M50 6L26 38h12L18 64h16L12 86h76L66 64h16L62 38h12z" fill="C"/><rect x="43" y="86" width="14" height="10" fill="#8d5a3b"/><circle cx="50" cy="8" r="5" fill="#f5c542"/>'],
 ['gift','Gift','<rect x="12" y="38" width="76" height="52" rx="4" fill="C"/><rect x="8" y="28" width="84" height="16" rx="3" fill="C"/><rect x="45" y="28" width="10" height="62" fill="#fff" opacity=".85"/><path d="M50 28c-8-14-26-16-24-4 2 8 24 4 24 4zm0 0c8-14 26-16 24-4-2 8-24 4-24 4z" fill="none" stroke="C" stroke-width="6"/>'],
 ['bauble','Bauble','<circle cx="50" cy="58" r="34" fill="C"/><rect x="42" y="14" width="16" height="12" rx="2" fill="#d4a017"/><path d="M26 52q24 14 48 0" stroke="#fff" stroke-width="5" fill="none" opacity=".7"/><circle cx="38" cy="44" r="6" fill="#fff" opacity=".45"/>'],
 ['cane','Candy cane','<path d="M60 92V34a16 16 0 0 0-32 0" fill="none" stroke="C" stroke-width="14" stroke-linecap="round"/><path d="M60 92V34a16 16 0 0 0-32 0" fill="none" stroke="#fff" stroke-width="14" stroke-dasharray="7 9" stroke-linecap="butt" opacity=".9"/>'],
 ['holly','Holly','<path d="M48 52C34 28 14 30 8 40c8 0 10 6 6 12 8-2 12 4 10 10 10-6 18-4 24-10zM52 52c14-24 34-22 40-12-8 0-10 6-6 12-8-2-12 4-10 10-10-6-18-4-24-10z" fill="C"/><circle cx="44" cy="58" r="8" fill="#e2432f"/><circle cx="56" cy="58" r="8" fill="#e2432f"/><circle cx="50" cy="68" r="8" fill="#c0392b"/>'],
 ['lantern','Lantern','<rect x="38" y="6" width="24" height="10" rx="2" fill="#d4a017"/><ellipse cx="50" cy="50" rx="36" ry="34" fill="C"/><path d="M50 16v68M30 22q-10 28 0 56M70 22q10 28 0 56" stroke="#d4a017" stroke-width="3" fill="none"/><rect x="38" y="82" width="24" height="8" rx="2" fill="#d4a017"/><path d="M50 90v8" stroke="#d4a017" stroke-width="4"/>'],
 ['orange','Mandarin','<circle cx="50" cy="56" r="36" fill="C"/><path d="M50 22c4-10 16-14 26-10-6 10-16 12-26 10z" fill="#2e7d32"/><circle cx="38" cy="46" r="6" fill="#fff" opacity=".35"/>'],
 ['cracker','Firecracker','<rect x="34" y="26" width="32" height="64" rx="5" fill="C"/><rect x="34" y="40" width="32" height="6" fill="#d4a017"/><rect x="34" y="70" width="32" height="6" fill="#d4a017"/><path d="M50 26q0-12 12-16" stroke="#555" stroke-width="3" fill="none"/><path d="M64 4l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#f5c542"/>'],
 ['fu','Fu (blessing)','<rect x="20" y="20" width="60" height="60" transform="rotate(45 50 50)" fill="C"/><text x="50" y="64" font-size="40" text-anchor="middle" fill="#d4a017" font-weight="700">福</text>'],
 ['cloud','Lucky cloud','<path d="M22 70a16 16 0 0 1 4-31 22 22 0 0 1 42-6 18 18 0 0 1 12 37z" fill="C"/><path d="M34 58q8-10 16 0t16 0" stroke="#fff" stroke-width="4" fill="none" opacity=".8"/>'],
 ['balloon','Balloon','<ellipse cx="50" cy="40" rx="28" ry="34" fill="C"/><path d="M46 74h8l-4 6z" fill="C"/><path d="M50 80q-8 8 0 16" stroke="#555" stroke-width="2" fill="none"/><ellipse cx="40" cy="28" rx="6" ry="9" fill="#fff" opacity=".4"/>'],
 ['sparkle','Sparkle','<path d="M50 4q6 40 46 46-40 6-46 46-6-40-46-46 40-6 46-46z" fill="C"/>'],
 ['flower','Flower','<g fill="C"><circle cx="50" cy="26" r="17"/><circle cx="73" cy="43" r="17"/><circle cx="64" cy="70" r="17"/><circle cx="36" cy="70" r="17"/><circle cx="27" cy="43" r="17"/></g><circle cx="50" cy="50" r="13" fill="#f5c542"/>'],
 ['crown','Crown','<path d="M10 74L16 26l20 22 14-32 14 32 20-22 6 48z" fill="C"/><rect x="10" y="76" width="80" height="12" rx="3" fill="C"/><circle cx="50" cy="56" r="6" fill="#fff" opacity=".7"/>'],
 ['note','Music note','<path d="M40 74V20l44-10v54" fill="none" stroke="C" stroke-width="8"/><ellipse cx="30" cy="76" rx="14" ry="11" fill="C"/><ellipse cx="74" cy="66" rx="14" ry="11" fill="C"/>'],
 ['paw','Paw','<g fill="C"><ellipse cx="50" cy="66" rx="22" ry="18"/><ellipse cx="24" cy="42" rx="9" ry="12"/><ellipse cx="40" cy="26" rx="9" ry="12"/><ellipse cx="60" cy="26" rx="9" ry="12"/><ellipse cx="76" cy="42" rx="9" ry="12"/></g>'],
 ['confetti','Confetti','<g fill="C"><rect x="12" y="14" width="10" height="5" transform="rotate(30 17 16)"/><circle cx="48" cy="12" r="4"/><rect x="74" y="20" width="12" height="5" transform="rotate(-25 80 22)"/><circle cx="28" cy="46" r="4"/><rect x="58" y="44" width="11" height="5" transform="rotate(50 63 46)"/><circle cx="84" cy="58" r="4"/><rect x="18" y="76" width="12" height="5" transform="rotate(-40 24 78)"/><circle cx="52" cy="80" r="4"/><rect x="72" y="84" width="10" height="5" transform="rotate(20 77 86)"/></g>'],
];
const elSrc=(id,c)=>{const e=EL.find(x=>x[0]===id);return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 100 100">${e[2].replace(/"C"/g,'"'+c+'"')}</svg>`)};
const blankDesign=()=>({layout:'none',pos:'bottom',thick:.08,bh:.24,color:'#c0392b',img:null,items:[],strokes:[]});
function designFor(ev){if(!ev||ev.banner===false)return null;if(!ev.design&&ev.frame){ev.design={...blankDesign(),layout:'banner',color:ev.color||'#3f8496',items:[{id:'t1',kind:'text',text:ev.frame,font:'Figtree',color:'#ffffff',x:.5,y:.9,size:.085,rot:0}]}}return ev.design||null}
function itemSrc(it){return it.kind==='el'?elSrc(it.ref,it.color):it.ref}
function renderDesign(ctx,sp,d,cx,cy,s){if(!d)return;if(!designReady(d)){const k='d'+JSON.stringify(designAssets(d));if(!_ld[k])_ld[k]=ensureDesignAssets(d).then(()=>hooks.forEach(f=>{try{f()}catch(e){}}))}const P=sp.print*s,F=sp.face*s,fx=cx-F/2,fy=cy-F/2;
 ctx.save();ctx.beginPath();shapePath(ctx,sp,sp.print,cx,cy,s);ctx.clip();
 if(d.img){const im=getImg(d.img);if(im){const k=F*1.06,r=Math.max(k/im.naturalWidth,k/im.naturalHeight),w=im.naturalWidth*r,h=im.naturalHeight*r;ctx.drawImage(im,cx-w/2,cy-h/2,w,h)}}
 if(d.layout==='border'){const inner=sp.face*(1-2*d.thick);ctx.beginPath();shapePath(ctx,sp,sp.print,cx,cy,s);shapePath(ctx,sp,inner,cx,cy,s);ctx.fillStyle=d.color;ctx.fill('evenodd');
  ctx.beginPath();shapePath(ctx,sp,inner,cx,cy,s);ctx.strokeStyle='rgba(255,255,255,.75)';ctx.lineWidth=F*.008;ctx.stroke()}
 if(d.layout==='banner'){const h=d.bh*F,bot=d.pos!=='top',y0=bot?cy+F/2-h:cy-P/2,y1=bot?cy+P/2:cy-F/2+h;ctx.fillStyle=d.color;ctx.fillRect(cx-P/2,y0,P,y1-y0);
  ctx.fillStyle='rgba(255,255,255,.75)';ctx.fillRect(cx-P/2,bot?y0:y1-F*.008,P,F*.008)}
 ctx.lineCap='round';ctx.lineJoin='round';(d.strokes||[]).forEach(k=>{if(k.pts.length<1)return;ctx.strokeStyle=k.color;ctx.lineWidth=k.size*F;ctx.beginPath();k.pts.forEach(([x,y],i)=>i?ctx.lineTo(fx+x*F,fy+y*F):ctx.moveTo(fx+x*F,fy+y*F));if(k.pts.length===1)ctx.lineTo(fx+k.pts[0][0]*F+.1,fy+k.pts[0][1]*F);ctx.stroke()});
 (d.items||[]).forEach(it=>{ctx.save();ctx.translate(fx+it.x*F,fy+it.y*F);ctx.rotate((it.rot||0)*Math.PI/180);
  if(it.kind==='text'){const f=FONTS.find(x=>x[0]===it.font)||FONTS[0];ctx.font=`${f[1]} ${it.size*F}px "${f[0]}",system-ui,sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';
   const lines=String(it.text||'').split('\n'),lh=it.size*F*1.15,w=Math.max(1,...lines.map(l=>ctx.measureText(l).width));it._w=w/F;it._h=lh*lines.length/F;
   ctx.shadowColor='rgba(0,0,0,.35)';ctx.shadowBlur=it.size*F*.12;ctx.fillStyle=it.color;lines.forEach((l,i)=>ctx.fillText(l,0,(i-(lines.length-1)/2)*lh))}
  else if(it.kind==='emoji'){const z=it.w*F,src=emoSrc(it.ref),im=src&&getImg(src);it._w=it.w;it._h=it.w;if(im)ctx.drawImage(im,-z/2,-z/2,z,z);else if(!src){ctx.font=`${z}px ${EMOJI_FONT}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(it.ref,0,z*.06)}}
  else{const im=getImg(itemSrc(it)),w=it.w*F,ar=im?im.naturalHeight/im.naturalWidth:1,h=w*ar;it._w=it.w;it._h=it.w*ar;if(im)ctx.drawImage(im,-w/2,-h/2,w,h)}
  ctx.restore()});ctx.restore()}
function sampleBg(ctx,W){const gr=ctx.createLinearGradient(0,0,0,W);gr.addColorStop(0,'#cfe6ee');gr.addColorStop(1,'#f4e9dc');ctx.fillStyle=gr;ctx.fillRect(0,0,W,W);
 ctx.fillStyle='#b9cdd3';ctx.beginPath();ctx.ellipse(W/2,W*.98,W*.34,W*.26,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#e8c4a6';ctx.beginPath();ctx.arc(W/2,W*.47,W*.15,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#4a3a30';ctx.beginPath();ctx.arc(W/2,W*.42,W*.155,Math.PI,0);ctx.fill()}
function removeBg(src,tol,mode,cb){const im=new Image();im.onload=()=>{const k=Math.min(1,1000/Math.max(im.width,im.height)),W=Math.round(im.width*k),H=Math.round(im.height*k),c=document.createElement('canvas');c.width=W;c.height=H;
 const x=c.getContext('2d');x.drawImage(im,0,0,W,H);const D=x.getImageData(0,0,W,H),a=D.data;
 const dist=(i,r,g,b)=>Math.sqrt((a[i]-r)**2+(a[i+1]-g)**2+(a[i+2]-b)**2);
 if(mode==='white'){for(let i=0;i<a.length;i+=4){const d=dist(i,255,255,255);if(d<tol)a[i+3]=Math.min(a[i+3],Math.round(255*Math.max(0,(d-tol*.6)/(tol*.4))))}}
 else{const cs=[0,W-1,(H-1)*W,(H-1)*W+W-1].map(p=>p*4);const ref=[0,1,2].map(j=>cs.reduce((s,p)=>s+a[p+j],0)/4);
  const seen=new Uint8Array(W*H),q=[];for(let i=0;i<W;i++){q.push(i,(H-1)*W+i)}for(let j=0;j<H;j++){q.push(j*W,j*W+W-1)}
  while(q.length){const p=q.pop();if(seen[p])continue;seen[p]=1;const d=dist(p*4,...ref);if(d>=tol)continue;a[p*4+3]=Math.round(255*Math.max(0,(d-tol*.6)/(tol*.4)));
   const xx=p%W,yy=(p/W)|0;if(xx>0)q.push(p-1);if(xx<W-1)q.push(p+1);if(yy>0)q.push(p-W);if(yy<H-1)q.push(p+W)}}
 x.putImageData(D,0,0);cb(c.toDataURL('image/png'))};im.src=src}
function readFile(f,cb){if(!f)return;const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const k=Math.min(1,1400/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);cb(c.toDataURL('image/png'))};im.src=r.result};r.readAsDataURL(f)}

function hsv2rgb(h,s,v){const f=n=>{const k=(n+h/60)%6;return Math.round(255*(v-v*s*Math.max(0,Math.min(k,4-k,1))))};return [f(5),f(3),f(1)]}
const rgb2hex=([r,g,b])=>'#'+[r,g,b].map(x=>x.toString(16).padStart(2,'0')).join('');
function hex2hsv(hex){const n=parseInt(hex.slice(1),16),r=(n>>16&255)/255,g=(n>>8&255)/255,b=(n&255)/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),dd=mx-mn;let h=0;if(dd){h=mx===r?((g-b)/dd)%6:mx===g?(b-r)/dd+2:(r-g)/dd+4;h=(h*60+360)%360}return [h,mx?dd/mx:0,mx]}
let DZ=null;
function openDesigner({design,specKey,lockSpec,bg,title,onSave,saveLabel}){if(!window.EMOJI_SVG||!_ld.fonts){toast('Opening the designer…','spark');Promise.all([needEmoji(),needFonts()]).then(()=>openDesigner({design,specKey,lockSpec,bg,title,onSave,saveLabel})).catch(()=>toast('The designer could not load. Check your connection.','x'));return}
 const d=JSON.parse(JSON.stringify(design||blankDesign()));let hsv=hex2hsv(design&&design.color||'#c0392b'),cmode='sw',curFont='Figtree',cat='Christmas',spk=specKey||'r70',sel=null,tab='layout',drawMode=false,brush=.02,col=d.color,drag=null;const hist=[];
 const root=$('#dz');root.classList.add('on');
 root.innerHTML=`<div class="dzin"><div class="dzhead"><div style="flex:1"><span class="kicker">Frame designer</span><h2>${esc(title)}</h2></div>${lockSpec?'':`<label class="fld" style="flex:none;min-width:170px">Preview on<select id="dzSpec">${Object.entries(SPECS).map(([k,v])=>`<option value="${k}"${k===spk?' selected':''}>${esc(v.name)}</option>`).join('')}</select></label>`}<button class="btn ghost" id="dzCancel">Cancel</button><button class="btn p" id="dzSave">${I('check')}${esc(saveLabel||'Save frame')}</button></div>
 <div class="dzbody"><nav class="dzrail" aria-label="Design tools">${[['layout','Layout','layout'],['colour','Colours','palette'],['text','Text','type'],['stickers','Stickers','smile'],['draw','Draw','pen'],['logo','Logo','tag'],['image','Border image','image']].map(([k,v,ic])=>`<button data-t="${k}">${I(ic)}<span>${v}</span></button>`).join('')}</nav>
 <div class="dzstage"><div class="dzc"><canvas id="dzc"></canvas></div><p class="tip" id="dzTip"></p><div id="dzSel"></div></div>
 <div id="dzPanel" class="dzpanel"></div></div></div>`;
 const cv=$('#dzc'),D=480;cv.width=cv.height=D*(window.devicePixelRatio>1?2:1);
 const sp=()=>SPECS[spk],S_=()=>D/sp().print,F=()=>sp().face*S_(),fx=()=>D/2-F()/2;
 function redraw(){if(!root.classList.contains('on'))return;const x=cv.getContext('2d'),k=cv.width/D;x.setTransform(k,0,0,k,0,0);x.clearRect(0,0,D,D);
  if(bg)bg(x,D,sp());else sampleBg(x,D);renderDesign(x,sp(),d,D/2,D/2,S_());
  x.beginPath();x.rect(0,0,D,D);shapePath(x,sp(),sp().print,D/2,D/2,S_());x.fillStyle='rgba(18,24,26,.84)';x.fill('evenodd');
  if(sp().face<sp().print){x.beginPath();shapePath(x,sp(),sp().print,D/2,D/2,S_());shapePath(x,sp(),sp().face,D/2,D/2,S_());x.fillStyle='rgba(255,255,255,.28)';x.fill('evenodd')}
  x.beginPath();shapePath(x,sp(),sp().safe,D/2,D/2,S_());x.setLineDash([6,5]);x.lineWidth=1.5;x.strokeStyle='#FFA124';x.stroke();x.setLineDash([]);
  if(sel){const f=F(),w=(sel._w||.2)*f,h=(sel._h||.2)*f;x.save();x.translate(fx()+sel.x*f,fx()+sel.y*f);x.rotate((sel.rot||0)*Math.PI/180);x.strokeStyle='#2f80ed';x.lineWidth=1.5;x.setLineDash([5,4]);x.strokeRect(-w/2-6,-h/2-6,w+12,h+12);x.setLineDash([]);
   x.beginPath();x.moveTo(0,-h/2-6);x.lineTo(0,-h/2-26);x.stroke();x.fillStyle='#fff';x.lineWidth=2.5;x.beginPath();x.arc(0,-h/2-34,10,0,Math.PI*2);x.fill();x.stroke();x.beginPath();x.arc(0,-h/2-34,4.5,-2.6,1.4);x.stroke();
   x.fillStyle='#2f80ed';x.beginPath();x.arc(w/2+6,h/2+6,10,0,Math.PI*2);x.fill();x.strokeStyle='#fff';x.lineWidth=2;x.beginPath();x.moveTo(w/2+2,h/2+2);x.lineTo(w/2+10,h/2+10);x.stroke();x.restore()}}
 hooks.add(redraw);
 const P=e=>{const r=cv.getBoundingClientRect(),px=(e.clientX-r.left)*D/r.width,py=(e.clientY-r.top)*D/r.height;return {px,py,nx:(px-fx())/F(),ny:(py-fx())/F()}};
 const loc=(it,px,py)=>{const f=F(),cx=fx()+it.x*f,cy=fx()+it.y*f,a=-(it.rot||0)*Math.PI/180,dx=px-cx,dy=py-cy;return [dx*Math.cos(a)-dy*Math.sin(a),dx*Math.sin(a)+dy*Math.cos(a),cx,cy]};
 const hit=(px,py)=>{for(let i=d.items.length-1;i>=0;i--){const it=d.items[i],f=F(),w=(it._w||.2)*f,h=(it._h||.2)*f,[lx,ly]=loc(it,px,py);if(Math.abs(lx)<=w/2+10&&Math.abs(ly)<=h/2+10)return it}return null};
 const pts=new Map(),ang=(a,b)=>Math.atan2(b.py-a.py,b.px-a.px)*180/Math.PI,snap=r=>{r=((r+540)%360)-180;for(const s of [-180,-90,-45,0,45,90,180])if(Math.abs(r-s)<4)return s;return r};
 const clampSize=(it,v)=>it.kind==='text'?Math.max(.02,Math.min(.5,v)):Math.max(.03,Math.min(1.4,v));
 const startGesture=()=>{const [a,b]=[...pts.values()],base={d0:Math.max(1,Math.hypot(a.px-b.px,a.py-b.py)),a0:ang(a,b),mx:(a.nx+b.nx)/2,my:(a.ny+b.ny)/2};
  if(sel)drag={mode:'gesture',t:'item',...base,w0:sel.w,s0:sel.size,r0:sel.rot||0,x0:sel.x,y0:sel.y};else if(d.layout==='banner'||d.layout==='border')drag={mode:'gesture',t:'frame',...base,bh0:d.bh,th0:d.thick};else drag={mode:'none'}};
 cv.onpointerdown=e=>{e.preventDefault();cv.setPointerCapture(e.pointerId);const p=P(e);pts.set(e.pointerId,p);
  if(pts.size===2){if(drawMode&&drag&&drag.mode==='draw'){const k=d.strokes[d.strokes.length-1];if(k&&k.pts.length<6)d.strokes.pop()}if(!sel&&drag&&drag.mode==='tap'&&drag.hit)sel=drag.hit;startGesture();renderSel();redraw();return}
  if(pts.size>2)return;
  if(drawMode){d.strokes.push({color:col,size:brush,pts:[[p.nx,p.ny]]});hist.push('stroke');drag={mode:'draw'};redraw();return}
  if(sel){const f=F(),w=(sel._w||.2)*f,h=(sel._h||.2)*f,[lx,ly,cx,cy]=loc(sel,p.px,p.py);
   if(Math.hypot(lx,ly+h/2+34)<18){drag={mode:'rotate',cx,cy,a0:Math.atan2(p.py-cy,p.px-cx)*180/Math.PI,r0:sel.rot||0};return}
   if(Math.hypot(lx-(w/2+6),ly-(h/2+6))<20){drag={mode:'scale',cx,cy,d0:Math.max(1,Math.hypot(p.px-cx,p.py-cy)),w0:sel.w,s0:sel.size};return}}
  const h=hit(p.px,p.py);if(h){sel=h;drag={mode:'move',ox:p.nx-sel.x,oy:p.ny-sel.y};buzz&&buzz(6)}else drag={mode:'tap',px:p.px,py:p.py};renderSel();redraw()};
 cv.onpointermove=e=>{if(!drag||!pts.has(e.pointerId))return;const p=P(e);pts.set(e.pointerId,p);
  if(drag.mode==='draw'){d.strokes[d.strokes.length-1].pts.push([p.nx,p.ny])}
  else if(drag.mode==='tap'){if(Math.hypot(p.px-drag.px,p.py-drag.py)>6)drag.mode='none'}
  else if(drag.mode==='move'&&sel){sel.x=p.nx-drag.ox;sel.y=p.ny-drag.oy}
  else if(drag.mode==='scale'&&sel){const r=Math.hypot(p.px-drag.cx,p.py-drag.cy)/drag.d0;if(sel.kind==='text')sel.size=clampSize(sel,drag.s0*r);else sel.w=clampSize(sel,drag.w0*r);syncSel()}
  else if(drag.mode==='rotate'&&sel){sel.rot=snap(drag.r0+Math.atan2(p.py-drag.cy,p.px-drag.cx)*180/Math.PI-drag.a0);syncSel()}
  else if(drag.mode==='gesture'&&pts.size===2){const [a,b]=[...pts.values()],r=Math.hypot(a.px-b.px,a.py-b.py)/drag.d0,da=ang(a,b)-drag.a0;
   if(drag.t==='item'&&sel){if(sel.kind==='text')sel.size=clampSize(sel,drag.s0*r);else sel.w=clampSize(sel,drag.w0*r);sel.rot=snap(drag.r0+da);sel.x=drag.x0+(a.nx+b.nx)/2-drag.mx;sel.y=drag.y0+(a.ny+b.ny)/2-drag.my;syncSel()}
   else if(drag.t==='frame'){if(d.layout==='banner')d.bh=Math.max(.12,Math.min(.5,drag.bh0*r));else d.thick=Math.max(.03,Math.min(.2,drag.th0*r));const sl=$('#dzBh')||$('#dzTh');if(sl)sl.value=d.layout==='banner'?d.bh:d.thick}}
  redraw()};
 cv.onpointerup=cv.onpointercancel=e=>{pts.delete(e.pointerId);
  if(drag&&drag.mode==='tap'&&!pts.size&&e.type==='pointerup'){sel=null;renderSel();redraw()}
  if(drag&&drag.mode==='gesture'&&pts.size===1&&sel){const q=[...pts.values()][0];drag={mode:'move',ox:q.nx-sel.x,oy:q.ny-sel.y}}else if(drag&&drag.mode==='gesture'&&pts.size===1)drag={mode:'none'};
  if(!pts.size)drag=null};
 cv.onwheel=e=>{if(!sel&&d.layout!=='banner')return;e.preventDefault();if(!sel){d.bh=Math.max(.12,Math.min(.5,d.bh*Math.exp(-e.deltaY*.004)));redraw();return}
  if(e.shiftKey||e.altKey)sel.rot=snap((sel.rot||0)+e.deltaY*.25);else{const k=Math.exp(-e.deltaY*(e.ctrlKey?.012:.003));if(sel.kind==='text')sel.size=clampSize(sel,sel.size*k);else sel.w=clampSize(sel,sel.w*k)}syncSel();redraw()};
 if(!root._nz){root._nz=1;['gesturestart','gesturechange'].forEach(t=>root.addEventListener(t,e=>e.preventDefault()))}
 function add(it){it.id=Math.random().toString(36).slice(2,8);if(it.kind==='emoji'||it.kind==='el'){it.x+=(Math.random()-.5)*.5;it.y+=Math.random()*.1}it.rot=0;d.items.push(it);hist.push('item');sel=it;drawMode=false;renderSel();renderPanel();redraw()}
 function syncSel(){const s=$('#dzSize'),r=$('#dzRot');if(s&&sel)s.value=sel.kind==='text'?sel.size:sel.w;if(r&&sel)r.value=Math.round(sel.rot||0)}
 function renderSel(){const box=$('#dzSel');if(!sel){box.innerHTML='';return}
  box.innerHTML=`<div class="selbar"><span class="chip">${sel.kind==='text'?'Text':sel.kind==='logo'?'Logo':sel.kind==='emoji'?'Emoji':'Sticker'}</span><label class="mini">${I('zoom')}<input type="range" id="dzSize" min="${sel.kind==='text'?.02:.04}" max="${sel.kind==='text'?.4:1.2}" step="0.005" value="${sel.kind==='text'?sel.size:sel.w}" aria-label="Size"></label><label class="mini">${I('rotate')}<input type="range" id="dzRot" min="-180" max="180" step="1" value="${sel.rot||0}" aria-label="Rotate"></label>
  <button class="ibtn" id="dzFront" title="Bring to front" aria-label="Bring to front">${I('layers')}</button><button class="ibtn" id="dzDup" title="Duplicate" aria-label="Duplicate">${I('copy')}</button><button class="ibtn danger" id="dzDel" title="Delete" aria-label="Delete">${I('trash')}</button></div>`;
  $('#dzSize').oninput=e=>{if(sel.kind==='text')sel.size=+e.target.value;else sel.w=+e.target.value;redraw()};$('#dzRot').oninput=e=>{sel.rot=+e.target.value;redraw()};
  $('#dzFront').onclick=()=>{d.items=d.items.filter(i=>i!==sel).concat(sel);redraw()};
  $('#dzDup').onclick=()=>{const c=JSON.parse(JSON.stringify(sel));c.x+=.06;c.y+=.06;add(c)};
  $('#dzDel').onclick=()=>{d.items=d.items.filter(i=>i!==sel);sel=null;renderSel();renderPanel();redraw()}}
 function renderPanel(){$$('.dzrail [data-t]').forEach(b=>b.classList.toggle('on',b.dataset.t===tab));const pn=$('#dzPanel');$('#dzTip').textContent=drawMode?'Draw mode: drag on the keepsake to draw. Switch it off to move items.':(matchMedia('(pointer:coarse)').matches?'Tap to select · drag to move · two fingers: pinch to resize, twist to rotate'+(d.layout==='banner'?' · pinch the banner to make it taller or shorter':''):'Click to select · drag to move · drag the corner handle to resize, the top handle to rotate · scroll to resize, Shift+scroll to rotate');
  if(tab==='layout'){pn.innerHTML=`<h3>Frame style</h3><div class="seg">${[['none','None'],['border','Full border'],['banner','Banner']].map(([k,v])=>`<button class="btn" data-l="${k}" aria-pressed="${d.layout===k}">${v}</button>`).join('')}</div>
   ${d.layout==='banner'?`<h3 style="margin-top:14px">Banner position</h3><div class="seg">${[['top','Top'],['bottom','Bottom']].map(([k,v])=>`<button class="btn" data-pos="${k}" aria-pressed="${d.pos===k}">${v}</button>`).join('')}</div><label style="margin-top:12px">Banner height<input type="range" id="dzBh" min=".12" max=".5" step=".01" value="${d.bh}"></label>`:''}
   ${d.layout==='border'?`<label style="margin-top:12px">Border thickness<input type="range" id="dzTh" min=".03" max=".2" step=".005" value="${d.thick}"></label>`:''}
   <p class="mut" style="margin-top:12px">Faces stay inside the orange line, so keep text and stickers near the edge.</p>`;
   $$('[data-l]').forEach(b=>b.onclick=()=>{d.layout=b.dataset.l;if(d.layout==='banner'&&!d.items.some(i=>i.kind==='text'))add({kind:'text',text:'Your text here',font:'Figtree',color:'#ffffff',x:.5,y:d.pos==='top'?.1:.9,size:.08});renderPanel();redraw()});
   $$('[data-pos]').forEach(b=>b.onclick=()=>{const old=d.pos;d.pos=b.dataset.pos;if(old!==d.pos)d.items.forEach(i=>{if(i.kind==='text'&&(old==='bottom'?i.y>.7:i.y<.3))i.y=1-i.y});renderPanel();redraw()});
   const bh=$('#dzBh');if(bh)bh.oninput=e=>{d.bh=+e.target.value;redraw()};const th=$('#dzTh');if(th)th.oninput=e=>{d.thick=+e.target.value;redraw()}}
  if(tab==='colour'){const target=sel?(sel.kind==='logo'||sel.kind==='emoji'?'drawing colour':'selected '+(sel.kind==='text'?'text':'sticker')):'border and banner';
   pn.innerHTML=`<h3>Colours</h3><p class="mut" style="margin:0 0 12px">Painting: <b>${target}</b>. Also sets your drawing colour.</p>
   <div class="seg"><button data-cm="sw" aria-pressed="${cmode==='sw'}">${I('grid')}Swatches</button><button data-cm="wh" aria-pressed="${cmode==='wh'}">${I('palette')}Colour wheel</button></div>
   ${cmode==='sw'?`<div class="sw" style="margin-top:14px">${SW.map(c=>`<button data-c="${c}" style="background:${c}" aria-label="${c}" aria-pressed="${c.toLowerCase()===col.toLowerCase()}"></button>`).join('')}</div>`
   :`<div class="wheel"><canvas id="whc" width="440" height="440" aria-label="Colour wheel"></canvas><span class="knob" id="knob"></span></div><label class="fld">Brightness<input type="range" id="whv" min="0" max="1" step="0.01" value="${hsv[2]}" class="bright"></label>`}
   <div class="hexrow"><span class="hexsw" id="hexsw" style="background:${col}"></span><label class="fld" style="flex:1;margin:0">Hex code<input id="hex" value="${col.toUpperCase()}" maxlength="7" spellcheck="false" autocomplete="off"></label><button class="btn" id="hexGo">Apply</button></div><p class="err" id="hexErr" style="min-height:0"></p>`;
   const paint=(c,full)=>{col=c;hsv=hex2hsv(c);if(sel){if(sel.kind!=='logo'&&sel.kind!=='emoji')sel.color=c}else d.color=c;if(full)renderPanel();else{$('#hexsw').style.background=c;const hx=$('#hex');if(document.activeElement!==hx)hx.value=c.toUpperCase();$('#hexErr').textContent=''}redraw()};
   $$('[data-cm]').forEach(b=>b.onclick=()=>{cmode=b.dataset.cm;renderPanel()});
   $$('[data-c]').forEach(b=>b.onclick=()=>paint(b.dataset.c,true));
   const tryHex=v=>{v=v.trim();if(!v.startsWith('#'))v='#'+v;if(/^#[0-9a-fA-F]{3}$/.test(v))v='#'+[...v.slice(1)].map(x=>x+x).join('');if(/^#[0-9a-fA-F]{6}$/.test(v)){paint(v.toLowerCase(),cmode==='sw');if(cmode==='wh')placeKnob();return true}return false};
   $('#hex').oninput=e=>{const v=e.target.value.trim();$('#hexsw').style.background=/^#?[0-9a-fA-F]{6}$/.test(v)?(v[0]==='#'?v:'#'+v):$('#hexsw').style.background;if(/^#?[0-9a-fA-F]{6}$/.test(v))tryHex(v)};
   $('#hex').onkeydown=e=>{if(e.key==='Enter'&&!tryHex(e.target.value))$('#hexErr').textContent='Use 6 characters, e.g. #3F8496'};
   $('#hexGo').onclick=()=>{if(!tryHex($('#hex').value))$('#hexErr').textContent='Use 6 characters, e.g. #3F8496'};
   if(cmode==='wh'){const wc=$('#whc'),W=wc.width,R=W/2;
    const paintWheel=()=>{const x=wc.getContext('2d'),img=x.createImageData(W,W),a=img.data;for(let yy=0;yy<W;yy++)for(let xx=0;xx<W;xx++){const dx=xx-R,dy=yy-R,r=Math.hypot(dx,dy);if(r>R)continue;const h=(Math.atan2(dy,dx)*180/Math.PI+360)%360,[rr,gg,bb]=hsv2rgb(h,r/R,hsv[2]),p=(yy*W+xx)*4;a[p]=rr;a[p+1]=gg;a[p+2]=bb;a[p+3]=r>R-1.5?Math.round(255*(R-r)/1.5):255}x.putImageData(img,0,0)};
    window.placeKnob=()=>{const k=$('#knob');if(!k)return;const ang=hsv[0]*Math.PI/180,r=hsv[1]*50;k.style.left=(50+Math.cos(ang)*r)+'%';k.style.top=(50+Math.sin(ang)*r)+'%';k.style.background=col};
    paintWheel();placeKnob();
    const pick=e=>{const b=wc.getBoundingClientRect(),dx=(e.clientX-b.left)/b.width*2-1,dy=(e.clientY-b.top)/b.height*2-1;hsv[0]=(Math.atan2(dy,dx)*180/Math.PI+360)%360;hsv[1]=Math.min(1,Math.hypot(dx,dy));if(hsv[2]<.15)hsv[2]=1,$('#whv').value=1,paintWheel();const c=rgb2hex(hsv2rgb(...hsv));const keep=[...hsv];paint(c,false);hsv=keep;placeKnob()};
    let dn=false;wc.onpointerdown=e=>{dn=true;wc.setPointerCapture(e.pointerId);pick(e)};wc.onpointermove=e=>{if(dn)pick(e)};wc.onpointerup=wc.onpointercancel=()=>dn=false;
    $('#whv').oninput=e=>{hsv[2]=+e.target.value;paintWheel();const keep=[...hsv];paint(rgb2hex(hsv2rgb(...hsv)),false);hsv=keep;placeKnob()}}
  }
  if(tab==='text'){const t=sel&&sel.kind==='text'?sel:null;pn.innerHTML=`<h3>${t?'Edit text':'Add text'}</h3><label>Text<textarea id="dzTx" rows="2" maxlength="60">${esc(t?t.text:'')}</textarea></label>
   <p class="mut" style="margin:10px 0 6px">Font (${FONTS.length} styles)</p><div class="fonts">${FONTS.map(f=>`<button data-f="${f[0]}" aria-pressed="${(t?t.font:curFont)===f[0]}" style="font-family:'${f[0]}',sans-serif;font-weight:${f[1]}">${f[0].includes('SC')||f[0].includes('ZCOOL')?'新年快乐':'Merry'}<small>${f[0]}</small></button>`).join('')}</div>
   ${t?'<p class="mut">Changes show live. Use Colours to recolour it.</p>':'<button class="btn p" id="dzAddT" style="margin-top:10px;width:100%">Add text</button>'}`;
   $$('[data-f]').forEach(b=>b.onclick=()=>{const f=b.dataset.f;curFont=f;if(t)t.font=f;document.fonts&&document.fonts.load(`20px "${f}"`,'Merry新年').then(redraw);renderPanel();redraw()});
   if(t){$('#dzTx').oninput=e=>{t.text=e.target.value;redraw()}}
   else $('#dzAddT').onclick=()=>{const tx=$('#dzTx').value.trim()||'Your text';const fo=curFont;add({kind:'text',text:tx,font:fo,color:d.layout==='banner'?'#ffffff':col,x:.5,y:d.layout==='banner'?(d.pos==='top'?d.bh/2:1-d.bh/2):.88,size:.08});document.fonts&&document.fonts.load(`20px "${fo}"`).then(redraw)}}
  if(tab==='stickers'){const total=EMO.reduce((n,c)=>n+c[1].length,0)+EL.length;pn.innerHTML=`<h3>Stickers & emoji <span class="mut">· ${total} to choose from</span></h3><div class="cats">${['Shapes',...EMO.map(c=>c[0])].map(c=>`<button class="btn sm" data-cat="${c}" aria-pressed="${c===cat}">${c}</button>`).join('')}</div>
   ${cat==='Shapes'?`<p class="mut">Shapes take the colour you pick in Colours.</p><div class="els">${EL.map(e=>`<button data-el="${e[0]}" title="${e[1]}" aria-label="${e[1]}"><img src="${elSrc(e[0],col==='#ffffff'?'#3f8496':col)}" alt=""></button>`).join('')}</div>`:`<div class="emos">${EMO.find(c=>c[0]===cat)[1].map(e=>`<button data-em="${e}" aria-label="${e}"><img src="${emoSrc(e)}" alt="" loading="lazy"></button>`).join('')}</div><p class="mut" style="font-size:12px;margin-top:10px">Emoji graphics: Twemoji, CC BY 4.0</p>`}`;
   $$('[data-cat]').forEach(b=>b.onclick=()=>{cat=b.dataset.cat;renderPanel()});
   $$('[data-el]').forEach(b=>b.onclick=()=>add({kind:'el',ref:b.dataset.el,color:col,x:.5,y:.2,w:.2}));
   $$('[data-em]').forEach(b=>b.onclick=()=>add({kind:'emoji',ref:b.dataset.em,x:.5,y:.2,w:.16}))}
  if(tab==='draw'){pn.innerHTML=`<h3>Draw</h3><button class="btn ${drawMode?'p':''}" id="dzDm" style="width:100%">${I('pen')}${drawMode?'Drawing is on (tap to stop)':'Start drawing'}</button>
   <label style="margin-top:10px">Brush size<input type="range" id="dzBr" min=".005" max=".06" step=".001" value="${brush}"></label><p class="mut">Brush colour: <span style="display:inline-block;width:16px;height:16px;border-radius:4px;vertical-align:-3px;background:${col};border:1px solid var(--line)"></span> (change in Colours)</p>
   <div class="row"><button class="btn" id="dzUndo">Undo last line</button><button class="btn" id="dzClr">Clear drawing</button></div>`;
   $('#dzDm').onclick=()=>{drawMode=!drawMode;sel=null;renderSel();renderPanel();redraw()};$('#dzBr').oninput=e=>brush=+e.target.value;
   $('#dzUndo').onclick=()=>{d.strokes.pop();redraw()};$('#dzClr').onclick=()=>{d.strokes=[];redraw()}}
  if(tab==='logo'){const l=sel&&sel.kind==='logo'?sel:null;pn.innerHTML=`<h3>Logo</h3><label class="drop sm">${I('upload')}<b>Upload a logo</b><span>PNG or JPG</span><input type="file" accept="image/*" id="dzLogo"></label>
   ${l?`<h3 style="margin-top:14px">Remove background</h3><p class="mut">Works best on logos with a plain background.</p><label>Strength<input type="range" id="dzTol" min="15" max="160" value="${l.tol||60}"></label><div class="row"><button class="btn p" id="dzRb">Remove background</button><button class="btn" id="dzRs">Restore original</button></div>`:'<p class="mut" style="margin-top:10px">After uploading, drag it into place and resize with the handle.</p>'}`;
   $('#dzLogo').onchange=e=>readFile(e.target.files[0],u=>add({kind:'logo',ref:u,orig:u,x:.5,y:.15,w:.3}));
   if(l){$('#dzTol').oninput=e=>l.tol=+e.target.value;$('#dzRb').onclick=()=>removeBg(l.orig,l.tol||60,'edges',u=>{l.ref=u;redraw();toast('Background removed.')});$('#dzRs').onclick=()=>{l.ref=l.orig;redraw()}}}
  if(tab==='image'){pn.innerHTML=`<h3>Border image</h3><p class="mut">Already have a Christmas or CNY frame? Upload it and it fills the front of the keepsake. A PNG with a see-through centre works best.</p>
   <label class="drop sm">${I('upload')}<b>Upload border image</b><span>PNG with a see-through centre works best</span><input type="file" accept="image/*" id="dzImg"></label>
   ${d.img?`<div class="row" style="margin-top:10px"><button class="btn" id="dzWh">Make white areas see-through</button><button class="btn" id="dzImgX">Remove image</button></div>`:''}`;
   $('#dzImg').onchange=e=>readFile(e.target.files[0],u=>{d.img=u;d.imgOrig=u;renderPanel();redraw()});
   if(d.img){$('#dzWh').onclick=()=>removeBg(d.imgOrig||d.img,70,'white',u=>{d.img=u;redraw();toast('White areas are now see-through.')});$('#dzImgX').onclick=()=>{d.img=null;d.imgOrig=null;renderPanel();redraw()}}}
 }
 $$('.dzrail [data-t]').forEach(b=>b.onclick=()=>{tab=b.dataset.t;if(tab!=='draw')drawMode=false;renderPanel();redraw()});
 const sel2=$('#dzSpec');if(sel2)sel2.onchange=e=>{spk=e.target.value;redraw()};
 const close=()=>{hooks.delete(redraw);root.classList.remove('on');root.innerHTML=''};
 $('#dzCancel').onclick=close;$('#dzSave').onclick=()=>{d.items.forEach(i=>{delete i._w;delete i._h});onSave(d.layout==='none'&&!d.items.length&&!d.strokes.length&&!d.img?null:d);close()};
 renderPanel();redraw();if(document.fonts)document.fonts.ready.then(redraw)}
function thumb(cv,sp,d){const x=cv.getContext('2d'),W=cv.width,s=W/sp.print;x.clearRect(0,0,W,W);x.save();x.beginPath();shapePath(x,sp,sp.print,W/2,W/2,s);x.clip();sampleBg(x,W);x.restore();renderDesign(x,sp,d,W/2,W/2,s)}



// ===== Snavvo public site =====
let _u=0;const uid=()=>'a'+(++_u);
// Illustrated "photos" inside the keepsakes, drawn in the brand's three colours only.
function scene(i,id){i=i%6;
 if(i===0)return `<rect width="100" height="100" fill="#FFA124"/><circle cx="66" cy="40" r="13" fill="#FFF8EF"/><rect y="56" width="100" height="20" fill="#142D78"/><path d="M0 62h100M0 69h100" stroke="#FFF8EF" stroke-opacity=".55" stroke-dasharray="6 5"/><rect y="76" width="100" height="24" fill="#FFEBD1"/><path d="M22 76c2-10 6-14 10-16-6 6-7 10-7 16z" fill="#142D78"/><rect x="25" y="62" width="2.5" height="15" fill="#142D78"/>`;
 if(i===1)return `<rect width="100" height="100" fill="#FFEBD1"/><circle cx="76" cy="24" r="9" fill="#FFA124"/><path d="M-5 80L32 32l22 28 14-16 37 36z" fill="#4F6096"/><path d="M32 32l9 12-6-2-5 6-4-8z" fill="#FFF8EF"/><path d="M40 100L72 52l33 48z" fill="#142D78"/><rect y="86" width="100" height="14" fill="#FFA124"/>`;
 if(i===2)return `<rect width="100" height="100" fill="#142D78"/><circle cx="76" cy="22" r="8" fill="#FFF8EF"/><g fill="#0B1942"><rect x="6" y="52" width="14" height="48"/><rect x="22" y="38" width="12" height="62"/><rect x="36" y="58" width="16" height="42"/><rect x="54" y="30" width="10" height="70"/><path d="M54 30l5-10 5 10z"/><rect x="66" y="48" width="14" height="52"/><rect x="82" y="60" width="16" height="40"/></g><g fill="#FFA124">${[[9,58],[13,66],[25,44],[28,54],[25,64],[40,64],[46,72],[57,40],[57,52],[60,64],[70,54],[74,64],[86,66],[92,74]].map(([x,y])=>`<rect x="${x}" y="${y}" width="3" height="3"/>`).join('')}</g>`;
 if(i===3)return `<rect width="100" height="100" fill="#FFEBD1"/><circle cx="82" cy="18" r="22" fill="#FFF8EF"/><g><path d="M8 100c0-20 10-30 22-30s22 10 22 30z" fill="#FFA124"/><circle cx="30" cy="52" r="13" fill="#FFF8EF" stroke="#142D78" stroke-width="1.5"/><path d="M17 50c2-12 24-14 26 0-6-6-18-6-26 0z" fill="#142D78"/></g><g><path d="M48 100c0-24 12-36 26-36s26 12 26 36z" fill="#142D78"/><circle cx="74" cy="44" r="15" fill="#FFF8EF" stroke="#142D78" stroke-width="1.5"/><path d="M59 42c2-16 28-16 30 0-4-8-24-8-30 0z" fill="#142D78"/></g><g><path d="M34 100c0-14 7-20 15-20s15 6 15 20z" fill="#4F6096"/><circle cx="49" cy="70" r="9" fill="#FFF8EF" stroke="#142D78" stroke-width="1.5"/></g>`;
 if(i===4)return `<rect width="100" height="100" fill="#FFEBD1"/><ellipse cx="26" cy="40" rx="11" ry="20" fill="#FFA124" transform="rotate(-18 26 40)"/><ellipse cx="74" cy="40" rx="11" ry="20" fill="#FFA124" transform="rotate(18 74 40)"/><circle cx="50" cy="56" r="28" fill="#FFA124"/><ellipse cx="50" cy="68" rx="15" ry="11" fill="#FFF8EF"/><circle cx="40" cy="52" r="4" fill="#142D78"/><circle cx="60" cy="52" r="4" fill="#142D78"/><ellipse cx="50" cy="63" rx="5" ry="3.5" fill="#142D78"/><path d="M47 72q3 8 6 0" fill="#142D78"/>`;
 return `<rect width="100" height="100" fill="#FFF8EF"/>${[[22,30,'#FFA124'],[62,22,'#142D78'],[78,56,'#FFA124'],[36,64,'#142D78'],[56,80,'#FFA124'],[16,82,'#142D78']].map(([x,y,c])=>`<g transform="translate(${x} ${y})"><circle r="4" cx="0" cy="-6" fill="${c}"/><circle r="4" cx="6" cy="0" fill="${c}"/><circle r="4" cx="0" cy="6" fill="${c}"/><circle r="4" cx="-6" cy="0" fill="${c}"/><circle r="3" fill="#FFEBD1"/></g>`).join('')}`}
const ph=(i,shape,x,y,s)=>{const id=uid();const clip=shape==='sq'?`<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${s*.12}"/>`:`<circle cx="${x+s/2}" cy="${y+s/2}" r="${s/2}"/>`;
 return `<defs><clipPath id="${id}c">${clip}</clipPath></defs><g clip-path="url(#${id}c)"><g transform="translate(${x} ${y}) scale(${s/100})">${scene(i,id)}</g></g>`};
const ART={
 sq:i=>`<svg viewBox="0 0 120 120">${ph(i,'sq',6,6,108)}<rect x="6" y="6" width="108" height="108" rx="13" fill="none" stroke="#0B1942" stroke-opacity=".12" stroke-width="2"/><rect x="10" y="10" width="100" height="40" rx="10" fill="#FFF8EF" opacity=".12"/></svg>`,
 rd:i=>`<svg viewBox="0 0 120 120">${ph(i,'rd',6,6,108)}<circle cx="60" cy="60" r="53" fill="none" stroke="#0B1942" stroke-opacity=".12" stroke-width="2"/><ellipse cx="44" cy="30" rx="26" ry="12" fill="#FFF8EF" opacity=".18" transform="rotate(-25 44 30)"/></svg>`,
 badge:i=>`<svg viewBox="0 0 120 120"><rect x="88" y="22" width="30" height="4" rx="2" fill="#4F6096"/>${ph(i,'rd',6,6,108)}<circle cx="60" cy="60" r="53" fill="none" stroke="#DEDCDE" stroke-width="3"/><ellipse cx="42" cy="28" rx="28" ry="13" fill="#FFF8EF" opacity=".35" transform="rotate(-28 42 28)"/></svg>`,
 mirror:i=>{const id=uid();return `<svg viewBox="0 0 220 120"><defs><linearGradient id="${id}m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F1ECE8"/><stop offset=".5" stop-color="#DEDCDE"/><stop offset="1" stop-color="#F1ECE8"/></linearGradient></defs>${ph(i,'rd',6,8,104)}<circle cx="58" cy="60" r="52" fill="none" stroke="#DEDCDE" stroke-width="3"/><rect x="106" y="52" width="10" height="16" rx="3" fill="#4F6096"/><circle cx="164" cy="60" r="52" fill="#DEDCDE"/><circle cx="164" cy="60" r="46" fill="url(#${id}m)"/><path d="M140 40l30 -12M134 58l46 -22M150 84l34 -18" stroke="#FFF8EF" stroke-width="4" stroke-linecap="round" opacity=".7"/></svg>`},
 opener:i=>`<svg viewBox="0 0 120 160"><path d="M30 92h60v46a14 14 0 0 1-14 14H44a14 14 0 0 1-14-14z" fill="#4F6096"/><path d="M44 118h32v14a8 8 0 0 1-8 8H52a8 8 0 0 1-8-8z" fill="#F1ECE8"/><path d="M30 100h60" stroke="#4F6096" stroke-width="2"/>${ph(i,'rd',8,4,104)}<circle cx="60" cy="56" r="51" fill="none" stroke="#0B1942" stroke-opacity=".12" stroke-width="2"/></svg>`,
 key:i=>`<svg viewBox="0 0 120 170"><circle cx="60" cy="24" r="17" fill="none" stroke="#4F6096" stroke-width="5"/><g fill="none" stroke="#4F6096" stroke-width="4"><ellipse cx="60" cy="48" rx="5" ry="8"/><ellipse cx="60" cy="61" rx="5" ry="8"/></g><circle cx="60" cy="72" r="6" fill="none" stroke="#4F6096" stroke-width="4"/>${ph(i,'rd',14,74,92)}<circle cx="60" cy="120" r="45" fill="none" stroke="#0B1942" stroke-opacity=".12" stroke-width="2"/></svg>`,
 gallery:()=>`<svg viewBox="0 0 320 190"><rect x="2" y="2" width="316" height="186" rx="18" fill="#DEDCDE"/><rect x="2" y="2" width="316" height="186" rx="18" fill="none" stroke="#DEDCDE"/>${[['sq',0,18,18,70,-5],['rd',1,96,12,66,4],['sq',3,170,20,64,6],['rd',4,240,16,62,-6],['rd',2,30,104,66,6],['sq',5,108,98,72,-3],['sq',1,192,102,62,4],['rd',3,252,100,58,-4]].map(([s,i,x,y,w,r])=>`<g transform="rotate(${r} ${x+w/2} ${y+w/2})" filter="drop-shadow(0 4px 4px rgba(11,25,66,.18))">${ph(i,s,x,y,w)}</g>`).join('')}</svg>`,
 nfc:()=>`<svg viewBox="0 0 460 330"><rect x="210" y="10" width="180" height="310" rx="30" fill="#0B1942"/><rect x="220" y="24" width="160" height="282" rx="22" fill="#F1ECE8"/><rect x="270" y="30" width="60" height="8" rx="4" fill="#0B1942"/><text x="236" y="64" font-family="Figtree,sans-serif" font-weight="800" font-size="13" fill="#0B1942">Bali trip 2026</text><text x="236" y="80" font-family="Figtree,sans-serif" font-size="10" fill="#4F6096">248 photos · shared album</text>${[0,1,2,3,4,5,0,3,1].map((i,k)=>ph(i,'sq',236+(k%3)*44,92+Math.floor(k/3)*44,40)).join('')}<g transform="translate(40 120) rotate(-14)"><circle cx="70" cy="20" r="14" fill="none" stroke="#4F6096" stroke-width="5"/><ellipse cx="70" cy="42" rx="4" ry="7" fill="none" stroke="#4F6096" stroke-width="4"/>${ph(0,'rd',22,50,96)}<circle cx="70" cy="98" r="47" fill="none" stroke="#0B1942" stroke-opacity=".12" stroke-width="2"/></g><g fill="none" stroke="#FFA124" stroke-width="5" stroke-linecap="round"><path d="M170 150a40 40 0 0 1 0 56"/><path d="M186 136a62 62 0 0 1 0 84" opacity=".6"/><path d="M202 122a84 84 0 0 1 0 112" opacity=".3"/></g></svg>`};
// Product photo slots: drawn artwork for now. To use real photos, put files in static/assets/products/
// (e.g. key.jpg) and list them here, e.g. key:'/assets/products/key.jpg'. Empty means the drawing is shown.
const PRODUCT_PHOTOS={};
function renderSiteArt(){$$('#site [data-art]').forEach(el=>{if(el.dataset.done)return;const ph=el.dataset.photo&&PRODUCT_PHOTOS[el.dataset.photo];
 if(ph){el.classList.add('photo-slot');el.innerHTML=`<img src="${esc(ph)}" alt="" loading="lazy">`}else{const [k,i]=el.dataset.art.split(':');el.innerHTML=ART[k](+i||0)}el.dataset.done=1})}
const SITE_PAGES=['home','act','story','shop','how','operators','login','account','info','track','rewards','quote'];
// Title, description and address for search engines and link previews come from src/pages.json (also used by the build).
function pageMeta(k,title){const m=SPM[k]||SPM.home,url=SITE_ORIGIN+m.path;document.title=title||m.title;
 const set=(sel,attr,v)=>{const e=document.head.querySelector(sel);if(e)e.setAttribute(attr,v)};
 set('meta[name="description"]','content',m.desc);set('link[rel="canonical"]','href',url);set('meta[property="og:title"]','content',title||m.title);set('meta[property="og:description"]','content',m.desc);set('meta[property="og:url"]','content',url)}
// Structured data for search engines, built from what is live (bundle prices, the FAQ text).
function setLD(obj){let e=document.getElementById('pageLD');if(!obj){if(e)e.remove();return}if(!e){e=document.createElement('script');e.type='application/ld+json';e.id='pageLD';document.head.appendChild(e)}e.textContent=JSON.stringify(obj)}
function shopLD(){const bs=liveBundles();if(!bs.length)return setLD(null);setLD({'@context':'https://schema.org','@graph':bs.map(b=>({'@type':'Product',name:`${b.name} · ${b.size} photo keepsake${b.size>1?'s':''}`,brand:{'@type':'Brand',name:'Snavvo'},description:`${b.size} photo keepsake${b.size>1?'s':''} made from your own photos, made in Singapore.`,image:SITE_ORIGIN+'/assets/og.png',offers:{'@type':'Offer',price:(+b.price).toFixed(2),priceCurrency:'SGD',availability:'https://schema.org/InStock',url:SITE_ORIGIN+'/shop'}}))})}
function faqLD(){const qs=$$('#sp-info details').map(d=>({q:(d.querySelector('summary')||{}).textContent||'',a:(d.querySelector('p')||{}).textContent||''})).filter(x=>x.q&&x.a);setLD(qs.length?{'@context':'https://schema.org','@type':'FAQPage',mainEntity:qs.map(x=>({'@type':'Question',name:x.q.trim(),acceptedAnswer:{'@type':'Answer',text:x.a.trim()}}))}:null)}
function showSite(pg,sub){if(pg==='info'&&!infoLive()){pg='home';sub=null}document.body.classList.add('sitemode');document.body.classList.remove('guestmode','preview','kiosk','fromsite','online','navopen','qtp');
 if(pg==='login'&&CLOUD.user){navTo('account');return}
 SITE_PAGES.forEach(k=>{const e=$('#sp-'+k);if(e)e.hidden=k!==pg});
 $$('[data-sl]').forEach(a=>a.classList.toggle('on',a.dataset.sl===pg));
 if(pg==='shop')renderShop();if(pg==='operators')renderOperators();if(pg==='act')renderPackages();if(pg==='how')renderHow();updCart();updSticky(pg);renderProof();$$('[data-nfcfee]').forEach(e=>e.textContent='+'+money(+shopR().nfcFee||10));if(pg==='login')renderLogin();if(pg==='account')renderAccount();if(pg==='track')renderTrack();if(pg==='quote')renderQuote();if(pg==='rewards')renderRewardsPage();if(pg==='info')renderInfo(sub);renderFootContact();
 track('page_view',{page:pg==='info'?sub:pg});renderSiteArt();pageMeta(pg==='info'?sub:pg==='act'?'activations':pg,pg==='info'?((INFO[sub]||{}).title||'Help')+' · Snavvo':null);if(pg==='shop')shopLD();else if(pg==='info'&&sub==='faq')faqLD();else setLD(null);window.scrollTo({top:0})}
// Private dispatch page (/track?t=<token>): the parcel photo, courier and tracking number for one order.
async function renderTrack(){const B=$('#trkBody'),t=new URLSearchParams(location.search).get('t')||'';
 const bad=()=>{B.innerHTML=`<h1>We could not find that page</h1><p class="mut">The link may be incomplete. Open the link in your dispatch email again, or sign in to see your orders.</p><div class="trkacts"><a class="sbtn teal" href="/account">My orders</a></div>`};
 if(!/^[a-f0-9]{32,64}$/.test(t)){bad();return}
 B.innerHTML='<p class="mut">Loading your tracking details…</p>';
 try{const r=await fetch('/api/track?t='+t,{cache:'no-store'});if(!r.ok){bad();return}const j=await r.json(),day=j.shippedAt?new Date(j.shippedAt).toLocaleDateString('en-SG',{day:'numeric',month:'long',year:'numeric'}):'';
  B.innerHTML=`<div><span class="kick">Order ${esc(j.ref)}</span><h1>Your order is completed and dispatched</h1><p class="mut" style="margin:6px 0 0">${j.keepsakes} keepsake${j.keepsakes===1?'':'s'}${day?` · sent on ${day}`:''}${j.gift?' · a gift':''}</p></div>
  <div class="trkcard"><span class="k">${j.untracked?'Sent by':'Courier'}</span><span class="v">${esc(j.courier||'Mail')}</span>
   ${j.untracked?`<p class="mut" style="margin:6px 0 0">This parcel went by untracked mail, so there is no tracking number. The photo below shows it when we posted it.</p>`
    :`<span class="k" style="margin-top:8px">Tracking number</span><div class="trkno"><span class="v" id="trkNo">${esc(j.no)}</span><button type="button" class="sbtn line sm" id="trkCopy">Copy</button></div>
     ${j.url?`<div class="trkacts" style="margin-top:10px"><a class="sbtn teal" href="${esc(j.url)}" target="_blank" rel="noopener noreferrer">Track with ${esc(j.courier||'the courier')}</a></div>${j.filled?'':'<p class="mut" style="margin:6px 0 0;font-size:13px">Paste the tracking number on the courier\'s page to see where your parcel is.</p>'}`:'<p class="mut" style="margin:6px 0 0;font-size:13px">Enter this number on your courier\'s website to follow your parcel.</p>'}`}
  </div>
  ${j.photo?`<figure class="trkphoto"><img src="${esc(j.photo)}" alt="Photo of your parcel when we dispatched it"><figcaption>Photo taken when your order was dispatched.</figcaption></figure>`:j.photoPurged?'<p class="mut">The dispatch photo is removed 90 days after shipping. Your tracking details above stay here.</p>':''}
  <p class="mut" style="font-size:13px">Questions about your order? See <a href="/contact">Contact</a>.</p>`;
  const cp=$('#trkCopy');if(cp)cp.onclick=async()=>{try{await navigator.clipboard.writeText(j.no);cp.textContent='Copied'}catch{const n=$('#trkNo');if(n){const rg=document.createRange();rg.selectNodeContents(n);const se=getSelection();se.removeAllRanges();se.addRange(rg)}cp.textContent='Select and copy'}setTimeout(()=>{cp.textContent='Copy'},2000)}
 }catch{B.innerHTML=`<h1>We could not load this page</h1><p class="mut">Please check your connection and try again.</p><div class="trkacts"><button class="sbtn teal" onclick="renderTrack()">Try again</button></div>`}}
// Private booking quote (/quote?t=<token>): the customer reads it, types their name to accept, then pays in full.
const QERR={QUOTE_CHANGED:'This quote was just updated. Please read it again before accepting.',QUOTE_EXPIRED:'This quote has expired. Please contact us for a new one.',QUOTE_CANCELLED:'This quote is no longer available. Please contact us.',NAME_REQUIRED:'Please type your full name.',AGREE_REQUIRED:'Please tick the box to agree to the terms.',NOT_FOUND:'We could not find this quote.'};
const qtDay=d=>d?new Date(d+'T12:00:00+08:00').toLocaleDateString('en-SG',{weekday:'long',day:'numeric',month:'long',year:'numeric'}):'';
const qtTime=(st,h)=>{if(!st)return '';const [H,M]=st.split(':').map(Number),f=m=>{m=((m%1440)+1440)%1440;const hh=Math.floor(m/60),mm=m%60;return `${hh%12||12}${mm?':'+String(mm).padStart(2,'0'):''}${hh<12?'am':'pm'}`};const a=H*60+M;return h?`${f(a)} to ${f(a+Math.round(h*60))}`:f(a)};
async function renderQuote(again){const B=$('#qtBody'),sp=new URLSearchParams(location.search),t=sp.get('t')||'';document.body.classList.add('qtp');
 const bad=(h,m)=>{B.innerHTML=`<h1>${h}</h1><p class="mut">${m}</p><div class="trkacts"><a class="sbtn teal" href="/events">Event packages</a><a class="sbtn line" href="/contact">Contact us</a></div>`};
 if(!/^[a-f0-9]{48}$/.test(t)){bad('We could not find this quote','The link may be incomplete. Open the link we sent you again, or contact us.');return}
 if(!(CLOUD&&CLOUD.on)){bad('We could not load this quote','Please try again in a moment.');return}
 if(!again)B.innerHTML='<p class="mut">Loading your quote…</p>';
 let j;try{j=await CLOUD.getQuote(t)}catch{B.innerHTML=`<h1>We could not load this quote</h1><p class="mut">Please check your connection and try again.</p><div class="trkacts"><button class="sbtn teal" type="button" id="qtRetry">Try again</button></div>`;$('#qtRetry').onclick=()=>renderQuote();return}
 if(!j){bad('We could not find this quote','The link may be incomplete or the quote was replaced. Open the latest link we sent you, or contact us.');return}
 const q=j.quote||{},st=j.status,sel=q.seller||{},paid=st==='paid',acc=st==='accepted',open=st==='sent'&&!j.expired,extra=Math.round((+q.blocks||0)*(+q.blockPrice||0)*100)/100,gst=Math.round((+q.total||0)*(+q.gstRate||0)/(100+(+q.gstRate||0))*100)/100;
 const back=sp.get('paid')==='1'&&!paid,when=a=>new Date(a).toLocaleString('en-SG',{day:'numeric',month:'long',year:'numeric',hour:'numeric',minute:'2-digit'});
 const banner=paid?`<div class="qtban ok">${I('check')}<span>Booking confirmed. Paid on ${esc(when(j.paidAt))}. We'll be in touch before your event.</span></div>`
  :back?`<div class="qtban">${I('clock')}<span>Thank you. We're confirming your payment; this page updates in a moment.</span></div>`
  :acc?`<div class="qtban">${I('check')}<span>Accepted by ${esc(j.accepted.name)} on ${esc(when(j.accepted.at))}. Pay below to reserve your date.</span></div>`
  :st==='cancelled'?`<div class="qtban">${I('x')}<span>This quote has been cancelled. Please contact us if you'd still like to book.</span></div>`
  :j.expired?`<div class="qtban">${I('clock')}<span>This quote expired on ${esc(qtDay(q.expires))}. Please contact us for a new quote.</span></div>`:'';
 B.innerHTML=`<div><span class="kick">Quotation ${esc(j.ref)}</span><h1>Your Snavvo live keepsake station</h1><p class="mut" style="margin:6px 0 0">Prepared for ${esc(q.name)}${open?` · valid until ${esc(qtDay(q.expires))}`:''}</p></div>${banner}
 <div class="trkcard qtev"><div><span>Date</span><b>${esc(qtDay(q.date))}</b></div><div><span>Time</span><b>${esc(qtTime(q.start,+q.hours))}</b></div>${q.venue?`<div><span>Venue</span><b>${esc(q.venue)}</b></div>`:''}</div>
 <table class="qttab"><thead><tr><th>Item</th><th class="n">Amount</th></tr></thead><tbody><tr><td>${esc(q.desc||'Live keepsake station')}<div class="mut" style="font-size:13px">${+q.comp||0} complimentary magnets</div></td><td class="n">${money(+q.price||0)}</td></tr>
  ${+q.blocks?`<tr><td>Extra magnets: ${+q.blocks} block${+q.blocks===1?'':'s'} of ${+q.blockSize||50} at ${money(+q.blockPrice||0)}</td><td class="n">${money(extra)}</td></tr>`:''}</tbody>
  <tfoot><tr><td>Total</td><td class="n">${money(+q.total||0)}</td></tr><tr class="g"><td colspan="2">Includes ${money(gst)} GST (${+q.gstRate||0}%)</td></tr></tfoot></table>
 ${(q.includes||[]).length?`<div class="trkcard"><h2>What's included</h2><ul class="qtinc">${q.includes.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:''}
 ${q.note?`<div class="trkcard"><h2>A note from us</h2><p style="margin:0;white-space:pre-line">${esc(q.note)}</p></div>`:''}
 <div><h2>Booking terms</h2><ol class="qtterms">${(q.terms||[]).map(x=>{const k=x.indexOf(': ');return `<li>${k>0&&k<30?`<b>${esc(x.slice(0,k))}:</b> ${esc(x.slice(k+2))}`:esc(x)}</li>`}).join('')}</ol></div>
 ${open?`<form class="qtacc qtnp" id="qtAcc" novalidate><h2 style="margin:0">Accept this quote</h2>
  <label class="qtlbl" for="qtName">Your full name</label><input type="text" id="qtName" autocomplete="name" maxlength="100" required aria-describedby="qtSigHelp">
  <p class="mut" id="qtSigHelp" style="margin:-4px 0 0;font-size:13px">Typing your name here is your signature. As proof of acceptance we record your typed name, the time, your IP address and browser type. See our <a href="/privacy" target="_blank" rel="noopener">Privacy policy</a>.</p>
  <label class="qtchk"><input type="checkbox" id="qtAgree"><span>I have read and agree to the booking terms above, and I accept this quote for ${money(+q.total||0)}.</span></label>
  <p class="qterr" id="qtErr" role="alert"></p><button class="sbtn teal wide" type="submit">Accept quote ${I('right')}</button>
  <p class="mut" style="margin:0;font-size:13px">Next, you'll pay ${money(+q.total||0)} online. Your date is reserved once payment is received.</p></form>`:''}
 ${acc||paid?`<div class="trkcard"><span class="k">Accepted and signed</span><span class="qtsig">${esc(j.accepted.name)}</span><span class="mut" style="font-size:13px">${esc(when(j.accepted.at))} · quote version ${esc(String(j.accepted.version||'').slice(0,10))}</span></div>`:''}
 ${acc&&!back?`<div class="qtnp" style="display:grid;gap:8px"><button class="sbtn teal wide" type="button" id="qtPay">Pay ${money(+q.total||0)} to confirm</button><p class="qterr" id="qtPayErr" role="alert"></p></div>`:''}
 <div class="qtfrom"><b>${esc(sel.name||'Custominations Pte Ltd')}</b>${sel.uen?` · UEN ${esc(sel.uen)}`:''}${sel.gstNo?` · GST Reg. No. ${esc(sel.gstNo)}`:''}<br>${esc(sel.address||'')}<br>${sel.email?`<a href="mailto:${esc(sel.email)}">${esc(sel.email)}</a>`:''}${sel.phone?` · ${esc(sel.phone)}`:''}<br>Snavvo is a brand of Custominations Pte Ltd.</div>
 ${acc||paid?`<div class="trkacts qtnp"><button class="sbtn line" type="button" id="qtPrint">${I('download')}Save as PDF</button></div>`:''}`;
 const pr=$('#qtPrint');if(pr)pr.onclick=()=>window.print();
 const f=$('#qtAcc');if(f)f.onsubmit=async e=>{e.preventDefault();const n=$('#qtName').value.trim(),ag=$('#qtAgree').checked,er=$('#qtErr'),b=f.querySelector('[type=submit]');
  if(n.replace(/\s+/g,' ').length<3||!/\p{L}/u.test(n)){er.textContent=QERR.NAME_REQUIRED;$('#qtName').focus();return}if(!ag){er.textContent=QERR.AGREE_REQUIRED;$('#qtAgree').focus();return}
  er.textContent='';b.disabled=true;try{await CLOUD.acceptQuote(t,n,true,j.version);await renderQuote(true);const p=$('#qtPay');if(p)p.focus()}
  catch(x){const k=Object.keys(QERR).find(k=>String(x&&x.message).includes(k));er.textContent=k?QERR[k]:'Could not accept. Please check your connection and try again.';b.disabled=false;if(k==='QUOTE_CHANGED'||k==='QUOTE_EXPIRED'||k==='QUOTE_CANCELLED')setTimeout(()=>renderQuote(true),2500)}};
 const pb=$('#qtPay');if(pb)pb.onclick=async()=>{const er=$('#qtPayErr');pb.disabled=true;er.textContent='';try{const r=await fetch('/api/checkout',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({kind:'quote',token:t})}),d=await r.json().catch(()=>({}));
  if(r.ok&&d.url){location.href=d.url;return}er.textContent=r.status===501?"Online payment isn't switched on yet. We'll contact you with payment details to confirm your date.":(d.error||'Payment could not start. Please try again.');pb.disabled=false}catch{er.textContent='Payment could not start. Please check your connection and try again.';pb.disabled=false}};
 if(back){const n=(+B.dataset.polls||0)+1;B.dataset.polls=n;if(n<12)setTimeout(()=>{if(!$('#sp-quote').hidden)renderQuote(true)},2500)}}
// Public Rewards page (/rewards). Every number comes from Settings → Snavvo Rewards, so the page always matches checkout.
function rwStepText(x){return x.kind==='addon'?'A free add-on':`${money(+x.amount||0)} off${x.freeShip?' + free delivery':''}`}
function renderRewardsPage(){const B=$('#rwPage');if(!B)return;const R=rwR(),L=(R.ladder||[]).slice().sort((a,b)=>a.n-b.n),u=CLOUD.on&&CLOUD.user&&!CLOUD.customer.isGuest();let ref='';try{ref=localStorage.getItem('snv_ref')||''}catch(e){}
 if(!R.on){B.innerHTML=`<span class="kick">Snavvo Rewards</span><h1>Rewards are taking a short break</h1><p class="lead">Check back soon. Your orders still count.</p><div class="rwacts"><a class="sbtn teal" href="/shop">Shop keepsakes</a></div>`;return}
 B.innerHTML=`${ref?`<p class="rwnote">${I('gift')}<span><b>Your friend's code ${esc(ref)} is saved.</b> You get ${money(R.refGive)} off your first order from ${money(R.minSpend)}. It's filled in for you at checkout.</span></p>`:''}
 <span class="kick">Snavvo Rewards</span><h1>A little thank-you for every memory you keep</h1>
 <p class="lead rwlead">Rewards come automatically with your free account. Keep ordering, and share your code so friends start with a treat too.</p>
 <h2 style="margin-top:34px">Your loyalty ladder</h2>
 <ol class="rwladder">${L.map((x,i)=>`<li class="${i===L.length-1?'hi':''}"><span class="n">${ordN(x.n)} order</span><b>${rwStepText(x)}</b><small>${x.kind==='addon'?'One keychain or bottle opener upgrade on us':i===L.length-1?'Our biggest thank-you':'Taken off automatically at checkout'}</small></li>`).join('')}</ol>
 <p class="mut" style="margin:0">Paid Shop orders count. Rewards apply on orders from ${money(R.minSpend)} before delivery. If an order doesn't qualify, the reward waits for your next one that does.</p>
 <h2 style="margin-top:38px">Give ${money(R.refGive)}, get ${money(R.refGet)}</h2>
 <ol class="rwref"><li><b>Share your code</b><span class="mut">Find it in My account, with a link you can send on WhatsApp.</span></li><li><b>Your friend saves ${money(R.refGive)}</b><span class="mut">On their first Snavvo order from ${money(R.minSpend)}.</span></li><li><b>You get ${money(R.refGet)} credit</b><span class="mut">Once their order is paid and on its way. It comes off your next order automatically.</span></li></ol>
 <div class="rwacts">${u?`<a class="sbtn teal" href="/account">Get my referral code</a>`:`<a class="sbtn teal" href="/login">Create a free account</a>`}<a class="sbtn line" href="/shop">Shop keepsakes</a></div>
 <h2 style="margin-top:38px;font-size:20px">The fine print</h2>
 <ul class="rwfine"><li>Rewards and codes apply to Shop orders from ${money(R.minSpend)} (before delivery). Every order leaves at least S$1 to pay.</li>
  <li>Loyalty rewards and credits need a free Snavvo account. Guests can still use a friend's code or a promo code.</li>
  <li>One code per order. A promo code replaces loyalty rewards and credits on that order; they don't combine.</li>
  <li>Referral codes are for a friend's first order only. You can't use your own code, or a code from someone at the same email, mobile number or address.</li>
  <li>Referral credit is added when your friend's order is paid and dispatched. You can earn up to ${R.refCap} referral credits a year. Credits expire ${R.creditMonths} months after they are added.</li>
  <li>Rewards have no cash value and can't be exchanged or transferred. We may cancel rewards gained through misuse.</li></ul>`}
function hideSite(){document.body.classList.remove('sitemode');document.title='Snavvo'}
$$('#site [data-go]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();const t=$('#a-'+a.dataset.go);if(t)t.scrollIntoView({behavior:'smooth'})}));
$$('[name=qWho]').forEach(r=>r.onchange=()=>{const org=$('[name=qWho]:checked').value==='org';$('#corpBox').hidden=!org;$('#enqForm').hidden=org});
$('#enqForm').onsubmit=e=>{e.preventDefault();const c=$('#qContact').value.trim(),isMail=/@/.test(c),err=(m,f)=>{$('#qErr').textContent=m;if(f)$(f).focus()};
 const v={kind:'check-date',who:'private',date:$('#qDate').value,guests:+$('#qGuests').value||0,type:$('#qType').value,pkg:$('#qPkg').value,name:$('#qName').value.trim(),email:isMail?c:'',mobile:isMail?'':c,t:Date.now()};
 if(!v.date)return err('Please pick your event date.','#qDate');if(v.date<new Date(Date.now()+288e5).toISOString().slice(0,10))return err('That date has passed. Please pick a date from today.','#qDate');
 if(!v.guests)return err('Please add your guest count.','#qGuests');if(!v.name)return err('Please add your name.','#qName');
 if(isMail?!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c):!/^\+?[\d\s-]{8,}$/.test(c))return err('Please add an email or a mobile number so we can reply.','#qContact');
 $('#qErr').textContent='';const ok=()=>{$('#enqForm').style.display='none';const t=$('#enqThanks');t.classList.add('on');t.focus()};
 if(CLOUD&&CLOUD.on){const b=$('#enqForm button[type=submit]');if(b)b.disabled=true;CLOUD.enquiry(v).then(ok).catch(()=>{if(b)b.disabled=false;toast('Could not send. Please check your connection and try again.','x')});return}
 S.enquiries=S.enquiries||[];S.enquiries.push(v);save();ok()};

// /events: packages (event activations by Snavvo). From-prices; the quote confirms hours and keepsakes.
const PKGS=[{id:'essential',name:'Essential',from:688,hours:2,keep:100,features:['2 hours on site','Up to 100 keepsakes','Station, crew, set-up and pack-down','Guest ordering by QR code','Proof pack after the event']},
 {id:'signature',name:'Signature',from:1288,hours:3,keep:200,hot:true,features:['3 hours on site','Up to 200 keepsakes','Branded frame with your logo on every piece','Live pickup screen','Proof pack after the event']},
 {id:'premium',name:'Premium',from:2188,hours:4,keep:350,features:['4 hours on site','Up to 350 keepsakes','Branded frame with your logo','30 NFC keychains that open your event gallery','Proof pack after the event']}];
function renderPackages(){const g0=$('#pkgGrid');if(g0)g0.innerHTML=PKGS.map(p=>`<div class="plan${p.hot?' hot':''}">${p.hot?'<span class="flag">Most popular</span>':''}<h3>${p.name}</h3><div class="amt"><small>from</small> S$${p.from.toLocaleString('en-SG')}</div><p class="mut" style="margin:0">${p.hours} hours · up to ${p.keep} keepsakes</p><ul>${p.features.map(f=>`<li>${I('check')}${esc(f)}</li>`).join('')}</ul><a class="sbtn ${p.hot?'teal':'dark'} wide" href="/events" data-pkg="${p.name}">Check my date</a></div>`).join('');
 $$('#pkgGrid [data-pkg]').forEach(a=>a.onclick=e=>{e.preventDefault();const s0=$('#qPkg');if(s0)s0.value=a.dataset.pkg;const t=$('#a-quote');if(t)t.scrollIntoView({behavior:'smooth'});setTimeout(()=>{const d=$('#qDate');if(d)d.focus({preventScroll:true})},500)});
 const n=(shopR().whatsapp||'').replace(/[^\d]/g,'');$$('[data-wa]').forEach(wa=>{wa.hidden=!n;if(n)wa.href=`https://wa.me/${n}?text=${encodeURIComponent('Hi Snavvo, I would like to check a date for an event.')}`})}
function renderHow(){const R=shopR(),d=$('#howDlv');if(d)d.textContent=`Standard delivery is tracked and costs ${money(R.deliveryFee)}. Orders from ${money(R.freeOver)} ship free.${R.mailOn!==false?` A single keepsake can also go by untracked mail for ${money(R.mailFee)}.`:''}`}
// Cart count in the menu (this device's Shop cart) and the mobile sticky bar.
function cartPcs(){if(g.cart&&g.cart.length&&bmode())return g.cart.length;try{const c=JSON.parse(sessionStorage.getItem('snv_cart')||'null');return c&&c.cart?c.cart.length:0}catch(e){return 0}}
function updCart(){const n=cartPcs(),c=$('#cartCnt'),a=$('#navCart');if(c){c.hidden=!n;c.textContent=n}if(a){a.href=n?'/#order':'/shop';a.setAttribute('aria-label',n?`Cart, ${n} keepsake${n>1?'s':''}`:'Cart is empty')}}
function updSticky(pg){const t=$('#mbarTxt'),go=$('#mbarGo'),R=shopR(),bs=liveBundles();if(!t)return;const each=bs.length?Math.min(...bs.map(b=>b.price/b.size)):0;
 t.textContent=[each?`From ${money(Math.round(each*100)/100)}`:'',+R.freeOver?`Free delivery from ${money(R.freeOver)}`:''].filter(Boolean).join(' · ');
 pg=pg||curPage();const sel=(pg==='shop'||pg==='')&&typeof shopPick==='function'?shopPick():null;if(go)go.href=pg==='shop'&&sel?'/#bundle-'+sel.id:'/shop';
 const bar=$('#mbar');if(bar)bar.hidden=['login','account','track','quote'].includes(pg)}
// Star rating, reviews and events done: only real numbers entered in Settings → Checkout rules are shown.
function renderProof(){const P=(shopR().proof)||{},r=+P.rating,n=+P.reviews,ev=+P.events;
 $$('[data-proof]').forEach(el=>{const parts=[];if(r>0&&n>0)parts.push(`<span><span class="stars" aria-hidden="true">${I('star').repeat(Math.round(r))}</span>${r.toFixed(1)} from ${n} review${n>1?'s':''}</span>`);if(ev>0)parts.push(`<span>${I('heart')}${ev} event${ev>1?'s':''} done</span>`);el.innerHTML=parts.join('');el.hidden=!parts.length})}

// ===== Shop, Login, My account =====
const SHOP_ART={key:'key:1',sqm:'sq:2',rdm:'rd:1',bad:'badge:2',bot:'opener:0',mir:'mirror:3'};
const shopPrice=p=>{const o=S.outlets[0]||{prices:{}};return (o.prices||{})[p.id]??p.price};
// Bundle picture: a tray of up to 9 photo tiles.
function bundleArt(n){const k=Math.min(n,16),c=Math.ceil(Math.sqrt(k)),r=Math.ceil(k/c),gap=6,w=(120-gap*(c+1))/c,h=w,top=(120-(r*h+gap*(r-1)))/2;let out='';
 for(let t=0;t<k;t++){const row=Math.floor(t/c),inRow=row===r-1?k-row*c:c,left=(120-(inRow*w+gap*(inRow-1)))/2,x=left+(t-row*c)*(w+gap),y=top+row*(h+gap);out+=ph((t+n)%6,t%3===1?'rd':'sq',x,y,w)}
 return `<svg viewBox="0 0 120 120" aria-hidden="true">${out}</svg>`}
function prodLine(b){return b.prods.map(id=>PROD(id)).filter(p=>p&&!p.custom).map(p=>esc(p.name)).join(' · ')}
// The bundle picked on /shop (the "Most popular" one until the shopper picks another). Also used by the sticky bar.
let SHOP_SEL=null;
const shopDefault=()=>{const bs=liveBundles();return (bs.find(b=>b.featured)||bs.find(b=>b.size===9)||bs.find(b=>/most popular/i.test(b.badge||''))||bs[Math.floor(bs.length/2)]||{}).id||null};
const shopPick=()=>{const bs=liveBundles();return bs.find(b=>b.id===SHOP_SEL)||bs.find(b=>b.id===shopDefault())||null};
// Delivery line on each bundle card (amounts from Settings).
function dlvLine(b){const R=shopR(),fo=+R.freeOver||0;return (fo&&b.price>=fo?'<b>Free delivery</b>':`Delivery ${money(R.deliveryFee)}${fo?` · free from ${money(fo)}`:''}`)+(b.size===1&&R.mailOn!==false?` · or ${money(R.mailFee)} untracked mail`:'')}
function renderShop(){const ev=S.events.find(e=>e.type==='online'),bs=liveBundles(),base=bs[0];
 let held=null;try{held=JSON.parse(sessionStorage.getItem('snv_cart')||'null')}catch(e){}const hb=held&&held.bundle&&BUN(held.bundle);
 $('#shopResume').innerHTML=hb&&held.cart&&held.cart.length?`<div class="resume"><span>${I('cart')}<b>${held.cart.length} of ${hb.size}</b> photos in your ${esc(hb.name)}</span><a class="sbtn teal sm" href="#order">Continue ${I('right')}</a></div>`:'';
 $('#bundleGrid').innerHTML=bs.length?bs.map(b=>{const save=base&&b!==base&&base.price/base.size>b.price/b.size?Math.round((base.price/base.size-b.price/b.size)*b.size*100)/100:0;
  const on=b.id===(shopPick()||{}).id;
  return `<label class="bcard${on?' on':''}"><input type="radio" class="sr" name="bun" value="${esc(b.id)}" ${on?'checked':''}>${b.badge?`<span class="flag">${esc(b.badge)}</span>`:''}${on?`<span class="bchk" aria-hidden="true">${I('check')}</span>`:''}<div class="bart">${bundleArt(b.size)}</div>
  <div class="bnum"><b>${b.size}</b><span>keepsake${b.size>1?'s':''}</span></div><h3>${esc(b.name)}</h3><div class="bpr">${money(b.price)}</div>
  <span class="each">${eachL(b)} each${save?` · <em>save ${money(save)}</em>`:''}</span><span class="sz">${prodLine(b)}</span><span class="xtra">${I('plus')}Need more? Extras ${eachL(b)} each</span>
  <span class="dlv">${I('truck')}<span>${dlvLine(b)}</span></span></label>`}).join(''):`<div class="empty" style="grid-column:1/-1"><b>The shop is restocking.</b><p class="mut" style="margin:6px 0 0">Please check back soon.</p></div>`;
 {const sel=shopPick(),go=$('#bunGo');if(go){go.hidden=!sel;if(sel){go.href='/#bundle-'+sel.id;go.innerHTML=`Make yours with ${esc(sel.name)} · ${money(sel.price)} ${I('right')}`}}
  $$('#bundleGrid input[name=bun]').forEach(r=>r.onchange=()=>{SHOP_SEL=r.value;renderShop();updSticky();const n=$(`#bundleGrid input[value="${r.value}"]`);if(n)n.focus()});
  const ad=$('#addonNote'),R=shopR();if(ad)ad.innerHTML=`${I('plus')}<span><b>Add-ons:</b> keychain or bottle opener +${money(R.addonPiece)} a piece · NFC chip on a keychain +${money(R.nfcFee)}</span>`}
 $('#shopGrid').innerHTML=PRODUCTS.filter(p=>bs.some(b=>b.prods.includes(p.id))&&(!ev||prodOn(ev,p))).map(p=>`<article class="sitem"><div class="art" data-art="${SHOP_ART[p.id]||'sq:0'}" data-photo="${p.id}"></div><h3>${esc(p.name)}</h3><span class="sz">${esc(p.sub)}</span></article>`).join('')}

// /operators: software plans for vendors (Free, Event Pass, Pro). Prices from Settings → Pricing model.
let BILL='month';
function renderOperators(){const R=planR(),go=`<a class="sbtn dark wide" href="/admin">Open the operator portal</a>`,yr=R.yearlyOn!==false&&+R.yearly>0,save=yr?Math.round((+R.monthly*12-+R.yearly)*100)/100:0;
 $$('.bill [data-bill]').forEach(b=>{b.setAttribute('aria-pressed',b.dataset.bill===BILL);b.onclick=()=>{BILL=b.dataset.bill;renderOperators()}});const bl=$('.bill');if(bl)bl.hidden=!yr||R.monthlyOn===false;if(!yr)BILL='month';
 const plans=[{id:'free',name:'Free',amt:`S$0 <small>+ ${money(R.freeFee)} a keepsake</small>`,blurb:`${+R.freeEvents||1} event a month. Pay only for the keepsakes you make.`,features:['Guest ordering by QR code','Standard crop and fit to every keepsake size','Photo quality checks','Print-ready PDF per order','Keepsake fees billed through Stripe']}];
 if(R.passesOn)plans.push({id:'pass',name:'Event Pass',amt:`${money(R.pass24)} <small>24 hours</small>`,amt2:`${money(R.pass48)} for 48 hours`,blurb:'Everything in Pro for one event. Ends on its own, no subscription, no keepsake fees.',features:['Unlimited events while it runs','Borders, banners and frame templates','Guest decorations: stickers, text, logo','Custom machine sizes','Download guest photos (single or ZIP)']});
 if(R.monthlyOn)plans.push({id:'pro',name:'Pro',hot:true,amt:BILL==='year'&&yr?`${money(R.yearly)} <small>/ year</small>`:`${money(R.monthly)} <small>/ month</small>`,amt2:BILL==='year'&&yr?(save>0?`Save ${money(save)} a year`:''):(yr?`or ${money(R.yearly)} a year`:''),blurb:'For regular vendors. Every day, every event, no keepsake fees. Cancel any time.',features:['Everything in Event Pass','Unlimited events, every day','No keepsake fees','Manage billing yourself']});
 $('#planGrid').innerHTML=plans.map(pl=>`<div class="plan${pl.hot?' hot':''}">${pl.hot?'<span class="flag">Best value</span>':''}<span class="tierb ${pl.id==='free'?'free':pl.id==='pro'?'pro':''}">${pl.name}</span>
  <div class="amt">${pl.amt}</div>${pl.amt2?`<div class="mut" style="margin-top:-6px;font-weight:700">${pl.amt2}</div>`:''}
  <p class="mut" style="margin:0">${esc(pl.blurb)}</p><ul>${pl.features.map(f=>`<li>${I('check')}${esc(f)}</li>`).join('')}</ul>${go}</div>`).join('');
 $('#planNote').innerHTML=`Plans are for businesses running Snavvo at their own events. Prices include GST. New to Snavvo? <a href="/events#a-quote">Talk to us</a> to set up your account.`;
 $$('[data-signup]').forEach(a=>a.onclick=()=>{setTimeout(()=>authTab('up'),0)});
 $$('[data-want]').forEach(b=>b.onclick=async()=>{if(!CLOUD.on){toast('Plans open on snavvo.com.','x');return}if(!CLOUD.user){sessionStorage.setItem('snv_next','operators');navTo('login');return}
  b.disabled=true;try{await CLOUD.customer.planInterest(b.dataset.want);b.textContent='Thanks! We will email you';toast('Noted. We will email you when it launches.','check')}catch(e){b.disabled=false;toast('Could not save. Please try again.','x')}})}

function authTab(t){const sent=t==='sent';$$('.authtabs [data-at]').forEach(b=>b.setAttribute('aria-selected',b.dataset.at===t));$('#fIn').hidden=t!=='in';$('#fUp').hidden=t!=='up';$('#fSent').hidden=!sent;$('.authtabs').hidden=sent}
function afterLogin(){const nx=sessionStorage.getItem('snv_next');sessionStorage.removeItem('snv_next');let cart=null;try{cart=sessionStorage.getItem('snv_cart')}catch(e){}location.hash=cart?'order':nx||'account'}
function renderLogin(){authTab('in');$$('.authmsg').forEach(m=>{m.textContent='';m.classList.remove('ok')});let cart=null;try{cart=sessionStorage.getItem('snv_cart')}catch(e){}
 if(cart)$('#inMsg').textContent='Sign in or create a free account to finish your order.',$('#inMsg').classList.add('ok')}
(function wireAuth(){
 $$('[data-at]').forEach(b=>b.onclick=()=>authTab(b.dataset.at));
 const off=m=>{$(m).textContent='Accounts work on snavvo.com.';return true};
 const busy=(f,on,label)=>{const b=f.querySelector('.sbtn');b.disabled=on;if(label)b.textContent=label};
 $('#fIn').onsubmit=async e=>{e.preventDefault();if(!CLOUD.on)return off('#inMsg');const f=e.target,m=$('#inMsg');m.classList.remove('ok');busy(f,true,'Signing in…');
  try{await CLOUD.customer.signIn($('#inEmail').value.trim(),$('#inPass').value);busy(f,false,'Sign in');afterLogin()}
  catch(err){busy(f,false,'Sign in');if(err.message==='NOT_CONFIRMED'){showSent($('#inEmail').value.trim(),'Your email is not verified yet. Click the link we sent you, or resend it below.');return}m.textContent=err.message}};
 $('#fUp').onsubmit=async e=>{e.preventDefault();if(!CLOUD.on)return off('#upMsg');const f=e.target,m=$('#upMsg'),email=$('#upEmail').value.trim();
  if($('#upPass').value.length<8){m.textContent='Use a password with at least 8 characters.';return}busy(f,true,'Creating…');
  try{const r=await CLOUD.customer.signUp($('#upName').value.trim(),email,$('#upPass').value);busy(f,false,'Create account');if(r==='signed-in')return afterLogin();
   showSent(email,`We sent a verification link to ${email}. Click it to activate your account, then you're signed in.`)}catch(err){busy(f,false,'Create account');m.textContent=err.message}};
 $('#inForgot').onclick=async()=>{const m=$('#inMsg'),email=$('#inEmail').value.trim();if(!CLOUD.on)return off('#inMsg');if(!email){m.textContent='Enter your email above first.';return}
  await CLOUD.customer.reset(email).catch(()=>{});m.classList.add('ok');m.textContent='If that email has an account, a reset link is on its way.'};
 $('#inLink').onclick=async()=>{const m=$('#inMsg'),email=$('#inEmail').value.trim();if(!CLOUD.on)return off('#inMsg');if(!email){m.textContent='Enter your email above first.';return}
  m.classList.remove('ok');try{await CLOUD.customer.magicLink(email);m.classList.add('ok');m.textContent=`If ${email} has an account, a sign-in link is on its way. Open it on this device.`}catch(err){m.textContent=err.message}};
 function showSent(email,txt){authTab('sent');$('#sentTxt').textContent=txt;$('#resendBtn').onclick=async()=>{const m=$('#sentMsg');try{await CLOUD.customer.resend(email);m.classList.add('ok');m.textContent='Sent again. Check your inbox and spam folder.'}catch(err){m.classList.remove('ok');m.textContent=err.message}}}
})();

const OST=o=>{const d=o.data||{},del=d.fulfil&&d.fulfil.method==='delivery';
 if(o.status==='new')return d.paid||d.pay!=='paynow'?['Received','']:['Awaiting payment','pay'];
 return ({printing:['Printing',''],ready:[del?'Packed, shipping soon':'Ready to collect','ready'],collected:[del?'Shipped':'Collected','collected']})[o.status]||[o.status,''];};
// ===== Receipts and payment (Shop) =====
let ACCT_FOCUS=null;
function receiptHTML(o){const d=o.data||{},f=d.fulfil||{},b=d.bundle||{},R=shopR(),n=(d.items||[]).reduce((a,i)=>a+(+i.qty||0),0),rate=d.gst_rate??R.gstRate,total=+d.total||0,gst=d.gst??gstOf(total,rate),counts={};
 (d.items||[]).forEach(i=>{counts[i.pname]=(counts[i.pname]||0)+(+i.qty||0)});const when=new Date(d.paidAt||o.created_at);
 return `<div class="rc-head"><img src="${LOGO}" alt="Snavvo"><div><b>${d.paid?(R.gstNo?'Tax invoice / receipt':'Receipt'):'Order summary'}</b><span>${esc(R.seller)}${R.gstNo?` · GST Reg. No. ${esc(R.gstNo)}`:''}</span></div></div>
 <div class="rc-meta"><div><span>Order</span><b>${esc(o.ref)}</b></div><div><span>${d.paid?'Paid':'Placed'}</span><b>${when.toLocaleString('en-SG',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})}</b></div><div><span>Status</span><b>${d.paid?'Paid'+(d.pay==='stripe'?' online':''):'Payment due'}</b></div></div>
 <table class="rc-t"><tr><td>${esc(b.name||'Keepsakes')}${b.extra?` + ${b.extra} extra`:''} · ${n} keepsake${n===1?'':'s'}${Object.entries(counts).map(([k,v])=>`<small>${v} × ${esc(k)}</small>`).join('')}</td><td>${money(d.sub)}</td></tr>
 ${rwRowsC(d).map(([l,a])=>`<tr><td>${esc(l)}</td><td>−${money(a)}</td></tr>`).join('')}<tr><td>Delivery</td><td>${+d.delivery_fee?money(d.delivery_fee):'Free'}</td></tr><tr class="tt"><td>Total${d.paid?' paid':''}</td><td>${money(total)}</td></tr>
 <tr class="gl"><td>Includes GST (${rate}%)</td><td>${money(gst)}</td></tr><tr class="gl"><td>Amount before GST</td><td>${money(total-gst)}</td></tr></table>
 ${f.address?`<div class="rc-addr"><b>Delivering to</b><br>${esc(f.name||'')}${f.phone?' · '+esc(f.phone):''}<br>${esc(f.address)}${f.unit?' '+esc(f.unit):''}<br>Singapore ${esc(f.postal||'')}${f.notes?`<br><span class="mut">Note: ${esc(f.notes)}</span>`:''}</div>`:''}
 <p class="rc-foot">Prices include GST. Powered by Custominations.</p>`}
// Order again: rebuilds a paid Shop order (same photos, keepsakes and bundle) as a new cart. Prices are worked out
// again at checkout, so a changed bundle price or delivery fee applies. Photos are fetched from the order's storage.
async function reorder(o,btn){const d=o.data||{},lab=btn.innerHTML;
 const hasCart=g.cart.length||(()=>{try{const c=JSON.parse(sessionStorage.getItem('snv_cart')||'null');return c&&c.cart&&c.cart.length}catch(e){return 0}})();
 if(hasCart&&btn.dataset.sure!=='1'){btn.dataset.sure='1';btn.innerHTML=`${I('repeat')}Replace my current cart?`;setTimeout(()=>{if(btn.isConnected){btn.dataset.sure='';btn.innerHTML=lab}},6000);return}
 btn.disabled=true;btn.innerHTML=`${I('repeat')}Getting your photos…`;
 try{const items=(d.items||[]).filter(i=>i.imgPath&&PROD(i.prod));
  const imgs=await Promise.all(items.map(i=>CLOUD.customer.photo(i.imgPath).catch(()=>null)));
  const cart=[];items.forEach((i,k)=>{if(imgs[k])cart.push({prod:i.prod,spec:i.spec||PROD(i.prod).spec,qty:Math.max(1,+i.qty||1),img:imgs[k]})});
  const missing=(d.items||[]).length-cart.length;
  if(!cart.length){toast('The photos from this order are no longer available. Pick a bundle to start again.','image');navTo('shop');return}
  const live=liveBundles(),n=cart.reduce((a,c)=>a+c.qty,0);
  let b=d.bundle&&BUN(d.bundle.id);if(!b||!b.active)b=live.filter(x=>x.size>=n).sort((x,y)=>x.size-y.size)[0]||live.slice().sort((x,y)=>y.size-x.size)[0];
  if(!b){toast('The Shop is closed right now. Please try again later.','x');return}
  const fit=cart.filter(c=>b.prods.includes(c.prod)),dropped=cart.length-fit.length;
  g.cart=fit;g.bundle=b.id;g.lastSlot=null;g.moreOk=fit.reduce((a,c)=>a+c.qty,0)>b.size;saveCart();await CARTDB.busy;
  const gone=missing+dropped;toast(gone?`Your order is back in the cart. ${gone} keepsake${gone>1?'s':''} could not be added again.`:'Your order is back in the cart. Check it over, then pay.','image');
  history.pushState(null,'','/#bundle-'+b.id);route()}
 catch(e){toast('Sorry, we could not load that order. Please try again.','x')}
 finally{if(btn.isConnected){btn.disabled=false;btn.innerHTML=lab;btn.dataset.sure=''}}}
function rwRowsC(d){const r=(d&&d.rewards)||{},out=[];if(r.reward)out.push([r.reward.kind==='addon'?`${ordN(r.reward.n)}-order reward: free add-on`:`${ordN(r.reward.n)}-order reward${r.reward.freeShip?' (+ free delivery)':''}`,+r.reward.amount]);if(r.credits)out.push(['Referral credit',+r.credits.amount]);if(r.referral)out.push([`Friend's code ${r.referral.code}`,+r.referral.amount]);if(r.coupon)out.push([`Code ${r.coupon.code} (${r.coupon.label})`,+r.coupon.amount]);return out.filter(x=>x[1]>0)}
function openReceipt(o){let w=$('#rcpt');if(!w){w=document.createElement('div');w.id='rcpt';w.className='rcpt-wrap';w.setAttribute('role','dialog');w.setAttribute('aria-modal','true');document.body.appendChild(w)}
 w.innerHTML=`<div class="rcpt">${receiptHTML(o)}<div class="rc-acts"><button class="sbtn line sm" id="rcPrint">${I('printer')}Print or save PDF</button><button class="sbtn dark sm" id="rcClose">Close</button></div></div>`;w.hidden=false;
 const close=()=>{w.hidden=true;document.body.classList.remove('printrc')};$('#rcClose').onclick=close;w.onclick=e=>{if(e.target===w)close()};
 $('#rcPrint').onclick=()=>{document.body.classList.add('printrc');setTimeout(()=>{window.print();setTimeout(()=>document.body.classList.remove('printrc'),500)},50)}}
async function payNow(id,btn){if(btn){btn.disabled=true;btn.textContent='Opening payment…'}try{location.href=await CLOUD.checkout({kind:'order',orderId:id})}catch(e){toast(e.code==='NOT_CONFIGURED'?'Online payment is not switched on yet. We will email you PayNow details.':e.message,'x');if(btn){btn.disabled=false;btn.textContent='Pay now'}}}
async function renderRwCard(){const C2=$('#rwCard');if(!C2||!CLOUD.myRewards)return;let r;try{r=await CLOUD.myRewards()}catch(e){C2.innerHTML=`<h2 class="rwh">Snavvo Rewards</h2><p class="mut" style="margin:0">We couldn't load your rewards just now. Please refresh the page.</p>`;return}
 if(!r||!r.member||!$('#rwCard'))return;const R={...rwR(),...(r.rules||{})},L=(R.ladder||[]).slice().sort((a,b)=>a.n-b.n),paid=+r.paidOrders||0,used=new Set(r.usedRewards||[]),top=Math.max(...L.map(x=>x.n),paid+1),ms=new Set(L.map(x=>x.n));
 const ready=L.filter(x=>x.n<=paid+1&&!used.has('L'+x.n)),next=L.find(x=>x.n>paid+1&&!used.has('L'+x.n)),link=`${location.origin}/shop?ref=${encodeURIComponent(r.code||'')}`;
 const msg=`Get ${money(R.refGive)} off your first Snavvo photo keepsakes with my code ${r.code}: ${link}`;
 C2.innerHTML=`<h2 class="rwh">Snavvo Rewards</h2>
  <ol class="rwprog" aria-label="${paid} paid order${paid===1?'':'s'} so far">${Array.from({length:Math.min(top,12)},(_,i)=>`<li class="${i<paid?'done':''}${ms.has(i+1)?' ms':''}" aria-hidden="true">${i+1}</li>`).join('')}</ol>
  <p class="rwstat">${I('spark')}<span>You have made <b>${paid} paid order${paid===1?'':'s'}</b>.${ready.length?` <b>Ready on your next order from ${money(R.minSpend)}:</b> ${rwStepText(ready[0])}${ready[0].kind==='addon'?' (add a keychain or bottle opener)':''}.`:next?` <b>${next.n-paid-1>0?next.n-paid-1+' more order'+(next.n-paid-1>1?'s':'')+' to go':'Next order'}</b> to unlock ${rwStepText(next)} on your ${ordN(next.n)} order.`:' You have unlocked every reward. Thank you!'}</span></p>
  ${+r.credit>0?`<p class="rwstat">${I('gift')}<span><b>${money(r.credit)} credit</b> comes off your next order from ${money(R.minSpend)}${r.creditExpires?`. Use it by ${new Date(r.creditExpires).toLocaleDateString('en-SG',{day:'numeric',month:'short',year:'numeric'})}`:''}.</span></p>`:''}
  <h3 style="margin:6px 0 0;font-size:16px">Give ${money(R.refGive)}, get ${money(R.refGet)}</h3>
  <div class="rwmycode"><code id="rwMy">${esc(r.code||'')}</code><button type="button" class="sbtn line sm" id="rwCopy">${I('copy')}Copy link</button><a class="sbtn teal sm" id="rwWa" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">${I('chat')}Share on WhatsApp</a></div>
  <p class="mut" style="margin:0;font-size:14px">Friends get ${money(R.refGive)} off their first order from ${money(R.minSpend)}. You get ${money(R.refGet)} credit when it ships. ${+r.referralsThisYear} of ${R.refCap} referral credits earned this year${+r.referralsPending?` · ${r.referralsPending} on the way`:''}. <a href="/rewards">How it works</a></p>`;
 const cp=$('#rwCopy');if(cp)cp.onclick=async()=>{try{if(navigator.share&&matchMedia('(pointer:coarse)').matches){await navigator.share({title:'Snavvo',text:msg,url:link});return}await navigator.clipboard.writeText(link);cp.lastChild.textContent='Copied'}catch(e){if(e&&e.name==='AbortError')return;cp.lastChild.textContent='Copy failed'}setTimeout(()=>{if(cp.isConnected)cp.lastChild.textContent='Copy link'},2000)}}
async function renderAccount(){const box=$('#acctBody');
 if(!CLOUD.on){box.innerHTML=`<div class="empty"><h2>My account</h2><p class="mut">Accounts work on snavvo.com.</p></div>`;return}
 if(!CLOUD.user){navTo('login');return}
 const pf=CLOUD.profile||{},nm=pf.full_name||'',tier=CLOUD.tier(),op=CLOUD.isOperator(),guest=CLOUD.customer.isGuest();let gEmail='';try{gEmail=(JSON.parse(sessionStorage.getItem('snv_gmail')||'""')||'')}catch(e){}
 const paidBack=guest&&ACCT_FOCUS&&ACCT_FOCUS.mode!=='unpaid';
 box.innerHTML=`<div class="acct${paidBack?' paidback':''}"><div style="display:grid;gap:18px">
  ${guest?`<div class="acard" id="gaCard"><h1 id="gaH" tabindex="-1">Create your free account</h1><p class="mut" style="margin:0">You checked out as a guest, so your orders are saved on this device only. Guests need an account to:</p>
   <ul class="gwhy"><li>${I('clock')}<span><b>Track your order</b> while we make it</span></li><li>${I('truck')}<span><b>Track your shipping</b> once it is on its way</span></li><li>${I('download')}<span><b>Download your receipts</b> any time</span></li>${rwR().on?`<li>${I('gift')}<span><b>Earn Snavvo Rewards</b>: ${money(+(rwR().ladder[0]||{}).amount||5)} off your ${ordN(+(rwR().ladder[0]||{}).n||3)} order, and ${money(rwR().refGet)} for every friend you refer</span></li>`:''}</ul>
   <p class="mut" style="margin:0;font-size:14px">Free, on any phone or computer. Your orders so far move into it.</p>
   ${CLOUD.user.new_email?`<div class="afocus ok">${I('check')}<span>We sent a link to <b>${esc(CLOUD.user.new_email)}</b>. Open it to finish creating your account. Check your spam folder too.</span></div>`:''}
   <form id="gaForm" class="authform"><label class="sfld">Email<input id="gaEmail" type="email" autocomplete="email" value="${esc(CLOUD.user.new_email||gEmail||'')}" required></label><p class="mut" style="margin:0;font-size:13px">We'll email you a link to confirm. No password needed.</p><p class="authmsg" id="gaMsg" role="status"></p><button class="sbtn teal wide">${CLOUD.user.new_email?'Send the link again':'Create my account'}</button></form>
   <a class="linkbtn" href="/login" style="align-self:flex-start">I already have an account</a></div>`:`<div class="acard"><div class="avatar">${esc((nm||CLOUD.user.email||'?').trim()[0].toUpperCase())}</div><div><h1>${esc(nm||'Your account')}</h1><div class="mut">${esc(CLOUD.user.email)}</div></div>
   <form id="pfForm" class="authform"><label class="sfld">Name<input id="pfName" value="${esc(nm)}" autocomplete="name"></label><label class="sfld">Mobile<input id="pfPhone" value="${esc(pf.phone||'')}" inputmode="tel" autocomplete="tel"></label><p class="authmsg" id="pfMsg"></p><button class="sbtn line wide">Save details</button></form>
   <button class="linkbtn" id="soCust" style="align-self:flex-start">Sign out</button></div>`}
  ${(pf.delivery&&pf.delivery.address)?`<div class="acard"><h3>Delivery address</h3><p class="mut" style="margin:0">${esc(pf.delivery.name||'')}${pf.delivery.phone?' · '+esc(pf.delivery.phone):''}<br>${esc(pf.delivery.address)}${pf.delivery.unit?' '+esc(pf.delivery.unit):''}<br>Singapore ${esc(pf.delivery.postal||'')}</p><p class="mut" style="margin:0;font-size:13px">Used to fill in your next order. Change it at checkout.</p></div>`:''}
  ${!guest&&rwR().on?`<div class="acard rwcard" id="rwCard" aria-live="polite"><h2 class="rwh">Snavvo Rewards</h2><p class="mut" style="margin:0">Loading your rewards…</p></div>`:''}
  <div class="acard" id="dataCard"><h3>Your data</h3><p class="mut" style="margin:0">Download a copy of what Snavvo holds about you${op?'':', or delete your account'}. See our <a href="/privacy">Privacy policy</a>.</p>
   <div style="display:flex;flex-wrap:wrap;gap:8px"><button class="sbtn line sm" type="button" id="dlData">${I('download')}Download my data</button>${op?'':`<button class="sbtn line sm" type="button" id="delAcct">${I('trash')}Delete my account</button>`}</div>${op?'<p class="mut" style="margin:0;font-size:13px">Staff logins are removed by your HQ admin.</p>':''}<p class="authmsg" id="dataMsg" role="status"></p></div>
  ${op?`<div class="acard"><h3>Operator</h3><p class="mut" style="margin:0">You also have access to the Snavvo operator portal.</p><a class="sbtn dark wide" href="/admin">Open operator portal ${I('right')}</a></div>`:''}
 </div><div class="acard ocard"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h2>My orders</h2><a class="sbtn teal sm" href="/shop">New order ${I('plus')}</a></div><div id="acctFocus"></div><div class="olist" id="olist"><p class="mut">Loading your orders…</p></div></div></div>`;
 const so=$('#soCust');if(so)so.onclick=()=>CLOUD.signOut();
 const dd=$('#dlData');if(dd)dd.onclick=async()=>{const m=$('#dataMsg');dd.disabled=true;m.classList.remove('ok');try{const j=await CLOUD.customer.exportData();await download(`snavvo_my_data_${new Date().toLocaleDateString('en-CA')}.json`,new Blob([JSON.stringify(j,null,2)],{type:'application/json'}));m.classList.add('ok');m.textContent='Your data file is downloaded. Photos of past orders are not included; email us if you need them.'}catch(e){m.textContent='Could not prepare your data. Please try again.'}finally{dd.disabled=false}};
 const da=$('#delAcct');if(da)da.onclick=async()=>{const m=$('#dataMsg');m.classList.remove('ok');const typed=await confirmDelete({n:1,label:'your account',text:'This permanently deletes your Snavvo account, saved details, rewards and order photos. Order records we must keep for tax (order number, items and amount) are kept without your contact details. This can\'t be undone.'});if(typed!=='DELETE')return;
  da.disabled=true;m.textContent='Deleting…';try{await CLOUD.customer.deleteAccount(typed);await CLOUD.signOut()}catch(e){da.disabled=false;m.textContent=e.message||'Could not delete your account. Please try again.'}};if($('#rwCard'))renderRwCard();
 const ga=$('#gaForm');if(ga)ga.onsubmit=async e=>{e.preventDefault();const m=$('#gaMsg'),em=$('#gaEmail').value.trim();m.classList.remove('ok');const bt=ga.querySelector('.sbtn'),busy=(f,on,l)=>{bt.disabled=on;if(l)bt.textContent=l};busy(ga,true,'Sending…');
  try{await CLOUD.customer.linkEmail(em);m.classList.add('ok');m.textContent=`Almost done. Open the link we sent to ${em} to finish creating your account.`;busy(ga,false,'Send the link again')}catch(err){busy(ga,false,'Save my account');m.textContent=err.message}};
 if($('#pfForm'))$('#pfForm').onsubmit=async e=>{e.preventDefault();const m=$('#pfMsg');try{await CLOUD.customer.save({full_name:$('#pfName').value.trim(),phone:$('#pfPhone').value.trim()});m.classList.add('ok');m.textContent='Saved.'}catch(err){m.classList.remove('ok');m.textContent=err.message}};
 try{let os=await CLOUD.customer.orders();const L=$('#olist');if(!L)return;
  const draw=()=>{L.innerHTML=os.length?os.map(o=>{const d=o.data||{},[lab,cls]=OST(o),n=(d.items||[]).reduce((a,i)=>a+(+i.qty||0),0),path=((d.items||[])[0]||{}).imgPath,shop=o.data&&d.fulfil&&d.fulfil.method==='delivery';
   return `<div class="orow${ACCT_FOCUS&&ACCT_FOCUS.id===o.id?' focus':''}"><div class="th">${path?`<img alt="" data-ph="${esc(path)}">`:''}</div><div><b>${esc(o.ref)}</b><small>${new Date(o.created_at).toLocaleDateString('en-SG',{day:'numeric',month:'short',year:'numeric'})} · ${d.bundle?esc(d.bundle.name)+' · ':''}${n} keepsake${n===1?'':'s'}${d.total?` · ${money(d.total)}`:''}${shop?(d.gift?' · Gift for '+esc((d.fulfil||{}).name||''):' · Delivery'):''}</small>${shop&&d.ship&&(d.ship.no||d.ship.token)?`<div class="oship">${I('truck')}<span>Shipped with <b>${esc(d.ship.courier||'')}</b>${d.ship.no?' · '+esc(d.ship.no):' · untracked mail'}${/^https:\/\//i.test(d.ship.url||'')?` · <a href="${esc(d.ship.url)}" target="_blank" rel="noopener">Track parcel</a>`:''}${/^[a-f0-9]{32,64}$/.test(d.ship.token||'')?` · <a href="/track?t=${esc(d.ship.token)}">Dispatch photo</a>`:''}</span></div>`:''}
    ${shop?`<div class="oacts"><button class="linkbtn" data-rc="${esc(o.id)}">${I('tag')}${d.paid?'Receipt':'Order summary'}</button>${!d.paid&&o.status==='new'?`<button class="sbtn teal sm" data-pn="${esc(o.id)}">Pay now</button>`:''}${d.paid&&(d.items||[]).some(i=>i.imgPath)?`<button class="linkbtn" data-ro="${esc(o.id)}">${I('repeat')}Order again</button>`:''}</div>`:''}</div><span class="ost ${cls}">${esc(lab)}</span></div>`}).join('')
   :`<div class="empty"><p style="margin:0 0 12px"><b>No orders yet.</b></p><a class="sbtn teal" href="/shop">Make your first keepsake</a></div>`;
   $$('#olist [data-ph]').forEach(img=>CLOUD.customer.photo(img.dataset.ph).then(u=>{if(u)img.src=u}).catch(()=>{}));
   $$('#olist [data-rc]').forEach(b=>b.onclick=()=>{const o=os.find(x=>x.id===b.dataset.rc);if(o)openReceipt(o)});
   $$('#olist [data-pn]').forEach(b=>b.onclick=()=>payNow(b.dataset.pn,b));
   $$('#olist [data-ro]').forEach(b=>b.onclick=()=>{const o=os.find(x=>x.id===b.dataset.ro);if(o)reorder(o,b)})};
  draw();
  // Back from Stripe: confirm the payment (the webhook may take a few seconds), then show the receipt.
  const F=ACCT_FOCUS,fb=$('#acctFocus');if(F&&fb){const o=os.find(x=>x.id===F.id);history.replaceState(null,'','/account');
   if(F.mode==='unpaid'){fb.innerHTML=o&&!(o.data||{}).paid?`<div class="afocus warn">${I('lock')}<span><b>Payment not completed.</b> Your order ${esc(o.ref)} is saved. Pay whenever you're ready.</span><button class="sbtn teal sm" id="fbPay">Pay now</button></div>`:'';const fp=$('#fbPay');if(fp)fp.onclick=()=>payNow(F.id,fp);ACCT_FOCUS=null}
   else{cartClear();fb.innerHTML=`<div class="afocus">${I('spark')}<span><b>Confirming your payment…</b> This takes a few seconds.</span></div>`;
    for(let k=0;k<12;k++){const cur=os.find(x=>x.id===F.id);if(cur&&(cur.data||{}).paid)break;await new Promise(r=>setTimeout(r,2500));if(!$('#acctFocus'))return;os=await CLOUD.customer.orders().catch(()=>os);draw()}
    const cur=os.find(x=>x.id===F.id),ok=cur&&(cur.data||{}).paid;ACCT_FOCUS=null;draw();if(ok)track('payment_succeeded',{total:+((cur.data||{}).total||cur.total||0)});
    const gNow=CLOUD.customer.isGuest(),gAsk=gNow?`<span class="gask">Create your free account to track your order and shipping and download your receipts any time.</span><button class="sbtn teal sm" id="fbAcct">Create my account</button>`:'';
    fb.innerHTML=ok?`<div class="afocus ok">${I('check')}<span><b>Payment received. Thank you!</b> Order ${esc(cur.ref)} is confirmed and a receipt is on its way to your email.</span><button class="sbtn line sm" id="fbRc">View receipt</button>${gAsk}</div>`
     :`<div class="afocus">${I('spark')}<span><b>Thanks! We're confirming your payment.</b> PayNow can take a few minutes. This page updates when it's done.</span>${gAsk}</div>`;
    const fr=$('#fbRc');if(fr){fr.onclick=()=>openReceipt(cur);if(!gNow)openReceipt(cur)}
    // Guests: the account prompt comes straight after payment (not before, and not at checkout).
    const fa=$('#fbAcct');if(fa){fa.onclick=()=>{const c=$('#gaCard');if(c)c.scrollIntoView({behavior:'smooth',block:'start'});const i=$('#gaEmail');if(i)setTimeout(()=>i.focus({preventScroll:true}),300)}}}}}
 catch(e){const L=$('#olist');if(L)L.innerHTML='<p class="mut">Could not load your orders. Please refresh.</p>'}}

// account link + mobile menu
function updAcctLinks(){const u=CLOUD.user,gu=u&&CLOUD.customer.isGuest();[$('#navAcct'),...$$('[data-acct-link]')].forEach(a=>{if(!a)return;const t=gu?'My orders':u?'My account':'Login';if(a.id==='navAcct')a.setAttribute('aria-label',t);else a.textContent=t;a.href=u?'/account':'/login';if(a.dataset.sl!==undefined)a.dataset.sl=u?'account':'login'});
 if(document.body.classList.contains('sitemode')){const pg=curPage();if(pg==='account'&&!$('#sp-account').hidden)renderAccount();if(pg==='operators')renderOperators()}}
window.addEventListener('snv-auth',updAcctLinks);setTimeout(updAcctLinks,0);
$('#menuBtn').onclick=()=>{const o=document.body.classList.toggle('navopen');$('#menuBtn').setAttribute('aria-expanded',o)};
$$('#snavLinks a').forEach(a=>a.addEventListener('click',()=>{document.body.classList.remove('navopen');$('#menuBtn').setAttribute('aria-expanded','false')}));

// ===== Help pages: Delivery, Reprints, Terms of sale, Contact, FAQ =====
// Approved by Eugene on 10 Dec 2026 (no cancellations or refunds after payment). Set INFO_LIVE=false to hide the pages again.
const INFO_LIVE=true;const infoLive=()=>INFO_LIVE||/[?&]preview=1\b/.test(location.search);
const infoVals=()=>{const R=shopR(),d=+R.dispatchDays||0;return {R,d,dd:d?`${d} working day${d>1?'s':''}`:'a few working days',fee:money(+R.deliveryFee||0),free:money(+R.freeOver||0),gst:+R.gstRate||0,seller:R.seller||'Custominations Pte. Ltd.'}};
const waLink=n=>'https://wa.me/'+String(n).replace(/[^\d]/g,'');
// Privacy settings shown on /privacy and /vendor-terms. Keep in step with api/cleanup.js (RETAIN) and the 7-day event clean-up.
const PRIVACY={updated:'13 December 2026',dpoName:'Eugene, Founder',dpoEmail:'eugene@custominations.com',eventDays:7,shopPhotoDays:90,dispatchDays:90,enquiryMonths:12,quoteMonths:12,recordYears:5,inactiveYears:3,analyticsDays:90,vendorTermsVersion:'2026-12-13'};
const INFO={
 delivery:{title:'Delivery',body:()=>{const v=infoVals();return `<p class="lead">We deliver Shop orders to any address in Singapore. Online orders are not available for pickup.</p>
  <h2>When it ships</h2><p>We print, press and pack every keepsake to order, then dispatch it within ${v.dd} of payment. Working days are Monday to Friday, excluding Singapore public holidays. For orders of more than 30 pieces we will tell you if we need longer.</p>
  <h2>Delivery fee</h2><ul><li>Orders under ${v.free}: ${v.fee}</li><li>Orders of ${v.free} and above: free</li></ul><p>The fee is shown at checkout before you pay.</p>
  <h2>Tracking your order</h2><p>Your order and its status are in <a href="/account">My account</a>. We email your receipt as soon as your order is paid.</p>
  <h2>Changing the address</h2><p>Contact us before your order is dispatched and we will update it. If a parcel comes back to us because the address was wrong or nobody could receive it, we may charge the delivery fee again to resend it.</p>`}},
 reprints:{title:'Reprints',body:()=>`<p class="lead">Every keepsake is made to order with your own photo, so all sales are final. Once you have paid, orders cannot be cancelled or refunded. If something is wrong with what we made, we will reprint it.</p>
  <h2>Damaged or faulty pieces</h2><p>If a piece arrives damaged, misprinted or faulty, tell us within 7 days of delivery and send a photo of it. We will reprint it and deliver it again at no cost to you.</p>
  <h2>What we cannot reprint for free</h2><ul><li>Photos that were blurry, dark or low resolution when uploaded. The editor warns you before you add a low-quality photo.</li><li>Faces or details placed outside the safe line in the editor.</li><li>Small colour differences between your screen and the printed piece.</li></ul>`},
 terms:{title:'Terms of sale',body:()=>{const v=infoVals(),R=v.R;return `<p class="lead">These terms apply when you buy keepsakes from the Snavvo online Shop. Event orders made at a booth or station follow the event organiser's arrangements.</p>
  <h2>Who you are buying from</h2><p>Snavvo is run by ${esc(v.seller)}${R.uen?`, UEN ${esc(R.uen)}`:''}, a company registered in Singapore${R.address?`, at ${esc(R.address)}`:''}.</p>
  <h2>Prices and payment</h2><p>Prices are in Singapore dollars${v.gst?` and include GST at ${v.gst}%`:''}. Bundle prices and the price of extra pieces are shown before you pay. You pay online by card or PayNow through Stripe; we never see or store your card details. We start making your order once payment is received. All sales are final: paid orders cannot be cancelled or refunded.</p>
  <h2>Your photos</h2><p>By uploading a photo you confirm that you have the right to use it and that it does not break the law or anyone else's rights. We may refuse to print a photo that is offensive, unlawful or uses someone else's brand. If we do, we will ask you for another photo.</p>
  <h2>The products</h2><p>Sizes are listed on the Shop page and may vary by about 1 mm. Colours can look slightly different in print than on a screen. Magnets, badges and keychains contain small parts and are not toys: keep them away from young children.</p>
  <h2>Delivery and reprints</h2><p>See <a href="/delivery">Delivery</a> and <a href="/reprints">Reprints</a>.</p>
  <h2>Privacy</h2><p>We handle your photos and details as set out in our <a href="/privacy">Privacy policy</a>, under Singapore's Personal Data Protection Act. Your orders are visible to you and to the Snavvo staff who make and deliver them.</p>
  <h2>Liability</h2><p>If something goes wrong, our responsibility is limited to reprinting the affected pieces. Nothing in these terms limits your rights under Singapore law.</p>
  <h2>Governing law</h2><p>These terms are governed by the laws of Singapore.</p>`}},
 privacy:{title:'Privacy policy',body:()=>{const v=infoVals(),R=v.R,co=esc(v.seller),dpo=esc(PRIVACY.dpoEmail),row=(...c)=>`<tr>${c.map(x=>`<td>${x}</td>`).join('')}</tr>`;return `<p class="lead">This policy explains what personal data Snavvo collects, why, who sees it, how long we keep it and how you can control it. It follows Singapore's Personal Data Protection Act 2012 (PDPA). Last updated ${PRIVACY.updated}.</p>
  <h2>Who we are</h2><p>Snavvo is run by ${co}${R.uen?`, UEN ${esc(R.uen)}`:''}${R.address?`, ${esc(R.address)}`:''}, Singapore. Our Data Protection Officer is ${esc(PRIVACY.dpoName)}. Email <a href="mailto:${dpo}">${dpo}</a> with any question, request or complaint about your personal data.</p>
  <h2>What we collect</h2><ul>
   <li><b>At events:</b> the photo you upload, your name and mobile number, your consent, and for children under 13 the name of the parent or guardian who consented.</li>
   <li><b>In the online Shop:</b> your photos, name, email, mobile number and delivery address, and for gifts the recipient's name, address and your gift note. Payment is made through Stripe: we never see or store card details.</li>
   <li><b>With a Snavvo account:</b> your email, name, order history, referral code and rewards.</li>
   <li><b>Enquiries and quotes:</b> your name, contact details and event details. When you accept a quote we record your typed name, the time, your IP address and browser type, as proof of acceptance.</li>
   <li><b>Dispatch:</b> a photo of your parcel when it is sent, which may show the address label.</li>
   <li><b>Site visits:</b> pages visited and errors, linked only to a random code for that browser tab. No cookies, no names, no tracking across other sites. Browsers that send Do Not Track or Global Privacy Control are not counted.</li></ul>
  <h2>Why we use it</h2><ul>
   <li>To make, hand over and deliver your keepsakes, and to send receipts and shipping updates.</li>
   <li>To reprint and support your order, and to answer your questions.</li>
   <li>At live keepsake stations booked by an organiser: to give the organiser a copy of each keepsake photo as a record of their event.</li>
   <li>At events run by another business using Snavvo (a vendor): to run that vendor's event. The vendor decides how guests' data is used at its own event and is responsible for it; we handle it on the vendor's behalf.</li>
   <li>To run rewards and referrals for account holders.</li>
   <li>To email offers and news, only if you ticked the box to receive them. Every email has a way to stop them.</li>
   <li>To keep the site working and secure, and to fix errors.</li>
   <li>To keep the order and payment records that tax and accounting law require.</li></ul>
  <h2>Who sees it</h2><p>Your data is seen by Snavvo staff who make and deliver your order, by the event organiser or vendor for their own event as described above, and by these service providers, only to provide their service to us:</p>
  <div class="scroll"><table class="ptab"><thead><tr><th>Provider</th><th>What they do</th><th>Where</th></tr></thead><tbody>
   ${row('Supabase','Database, sign-in and photo storage','Japan (Tokyo)')}${row('Vercel','Website hosting','United States and worldwide edge network')}${row('Stripe','Card and PayNow payments','United States and Singapore')}${row('Resend','Order and shipping emails','United States')}${row('Courier or postal service','Delivering your parcel','Singapore')}</tbody></table></div>
  <p>We do not sell your personal data, and we do not share it for other companies' marketing. We may disclose it where the law requires.</p>
  <h2>Data stored outside Singapore</h2><p>Some providers above store or process data in Japan and the United States. We use providers that are bound by written agreements to protect your data to a standard comparable to the PDPA.</p>
  <h2>Children</h2><p>If the person in a keepsake photo is under 13, a parent or guardian must give consent and enter their name. Young people aged 13 to 17 may consent for themselves. Event organisers and vendors running children's events must also make sure parents are informed.</p>
  <h2>How long we keep it</h2><div class="scroll"><table class="ptab"><thead><tr><th>Data</th><th>Deleted</th></tr></thead><tbody>
   ${row('Event photos and the guest’s mobile number',`${PRIVACY.eventDays} days after the event ends (walk-in orders: ${PRIVACY.eventDays} days after the order)`)}${row('Photos uploaded for an order that was never placed','After 1 day')}${row('Shop order photos',`${PRIVACY.shopPhotoDays} days after delivery`)}${row('Parcel photos taken at dispatch',`${PRIVACY.dispatchDays} days after dispatch`)}${row('Enquiries',`${PRIVACY.enquiryMonths} months after we receive them`)}${row('Quotes that were not accepted',`${PRIVACY.quoteMonths} months after they were sent`)}${row('Order records, receipts and paid bookings',`${PRIVACY.recordYears} years, as tax and accounting law requires`)}${row('Snavvo accounts',`After ${PRIVACY.inactiveYears} years without a sign-in. We email you 30 days before.`)}${row('Guest checkout sessions (no account)','After 1 year without use')}${row('Site visit records',`${PRIVACY.analyticsDays} days`)}</tbody></table></div>
  <h2>Your choices and rights</h2><ul>
   <li><b>See your data:</b> signed in, use <a href="/account">My account</a> → Download my data. Otherwise email our Data Protection Officer.</li>
   <li><b>Correct it:</b> email us before your order is dispatched and we will fix it.</li>
   <li><b>Withdraw consent or delete:</b> use My account → Delete my account, or email us. We stop using your data for that purpose and delete what we don't need to keep by law. Withdrawing consent before your order is made means we can't make it.</li>
   <li><b>Stop marketing emails:</b> use the link in any email, or email us.</li></ul>
  <p>We reply to requests within 30 days. If we need longer, we will tell you why and when to expect an answer.</p>
  <form class="card preq" id="privReq"><h2 style="margin-top:0">Make a data request</h2><p class="mut" style="margin-top:0">For event guests and anyone without an account. We reply by email within 30 days.</p>
   <label class="fld">Your name<input id="prName" maxlength="100" required autocomplete="name"></label>
   <label class="fld">Email or mobile we can reply to<input id="prContact" maxlength="120" required></label>
   <label class="fld">Request<select id="prType"><option value="access">Send me a copy of my data</option><option value="correct">Correct my data</option><option value="delete">Delete my data or withdraw consent</option><option value="other">Other question or complaint</option></select></label>
   <label class="fld">Details: event name and date, or order number<textarea id="prMsg" rows="3" maxlength="1000"></textarea></label>
   <button class="sbtn dark" type="submit">Send request</button><p class="mut" id="prOut" role="status" style="margin:10px 0 0"></p></form>
  <h2>How we protect it</h2><p>Data is encrypted in transit, access is limited by role and checked by the database, admin accounts need two-step sign-in, photos are private and every export and deletion is logged. If a data breach is likely to cause you significant harm, we will tell you and the Personal Data Protection Commission as the law requires.</p>
  <h2>Complaints</h2><p>Please contact our Data Protection Officer first at <a href="mailto:${dpo}">${dpo}</a>. You may also contact the <a href="https://www.pdpc.gov.sg" target="_blank" rel="noopener">Personal Data Protection Commission</a>.</p>
  <h2>Changes</h2><p>We will update this page if our practices change, and show the date at the top.</p>`}},
 vendorterms:{title:'Vendor data terms',body:()=>{const v=infoVals(),co=esc(v.seller),dpo=esc(PRIVACY.dpoEmail);return `<p class="lead">These terms apply to businesses (vendors) that run Snavvo at their own events. They set out who is responsible for guests' personal data. Version ${PRIVACY.vendorTermsVersion}.</p>
  <h2>Roles</h2><p>For guests at your events, <b>you are the organisation</b> that collects their personal data under the PDPA, and ${co} processes it on your behalf as your data intermediary. For the Snavvo Shop and our own events, ${co} is the organisation responsible.</p>
  <h2>What we do for you</h2><ul><li>Store guests' photos, names and mobile numbers securely in Snavvo, and use them only to run your events and make keepsakes.</li><li>Delete guests' photos and mobile numbers ${PRIVACY.eventDays} days after each event ends.</li><li>Keep your guests' data separate from other vendors'. Other vendors can't see it.</li><li>Tell you without undue delay if we find a data breach affecting your guests, and help you assess and report it.</li><li>Use service providers listed in our <a href="/privacy">Privacy policy</a>, bound by written agreements to protect the data.</li></ul>
  <h2>What you agree to do</h2><ul><li>Appoint your own Data Protection Officer and handle your guests' questions and requests. Forward any we receive to you, and we forward any we receive about your events.</li><li>Tell guests at your booth how their data is used (Snavvo shows a consent notice before every upload), and get a parent's or guardian's consent for children under 13.</li><li>Use photos and contact details you download from Snavvo only for your event, keep them secure, and delete them when no longer needed, at the latest ${PRIVACY.eventDays} days after the event unless the guest agrees otherwise.</li><li>Give staff logins only to people who need them, require two-step sign-in for owners, and remove staff who leave.</li><li>Tell us within 24 hours if you suspect a login, device or download has been misused.</li></ul>
  <h2>Ending</h2><p>If you stop using Snavvo, guests' data from your events is deleted on the usual schedule. Order and billing records are kept for ${PRIVACY.recordYears} years as tax law requires.</p>
  <h2>Contact</h2><p>Data questions: <a href="mailto:${dpo}">${dpo}</a>.</p>`}},
 contact:{title:'Contact us',body:()=>{const R=shopR(),bits=[];
  if(R.whatsapp)bits.push(`<div><b>WhatsApp</b><br><a href="${waLink(R.whatsapp)}" target="_blank" rel="noopener">${esc(R.whatsapp)}</a></div>`);
  if(R.email)bits.push(`<div><b>Email</b><br><a href="mailto:${esc(R.email)}">${esc(R.email)}</a></div>`);
  if(R.address)bits.push(`<div><b>Address</b><br>${esc(R.address)}</div>`);
  return `<p class="lead">Questions about an order, a reprint or a bulk order? Message or email us and we will get back to you.</p>
  ${bits.length?`<div class="card">${bits.join('')}</div>`:`<div class="card"><p style="margin:0">Contact details are being updated. Please check back shortly.</p></div>`}
  <p>For your order, have your order number ready (it starts with SNV). You can find it in <a href="/account">My account</a>.</p>
  <p>Planning an event? See <a href="/events">Event activations</a> and send us your date.</p>
  <p class="mut" style="font-size:14px">${esc(shopR().seller||'Custominations Pte. Ltd.')}${R.uen?` · UEN ${esc(R.uen)}`:''} · Singapore</p>`}},
 faq:{title:'Questions and answers',body:()=>{const v=infoVals(),q=(a,b)=>`<details><summary>${a}</summary><p>${b}</p></details>`;return `<p class="lead">Quick answers about ordering online. Can't find yours? <a href="/contact">Contact us</a>.</p><div class="faq">
  ${q('What sizes are the keepsakes?','Keychains are 37 mm round. Square magnets have a 51 mm front. Round magnets, button badges, pocket mirrors and bottle openers have a 58 mm front.')}
  ${q('Can I mix different keepsakes in one bundle?','Yes. You choose the keepsake for each photo as you go, and the bundle price stays the same.')}
  ${q('How long does delivery take?',`We dispatch within ${v.dd} of payment, anywhere in Singapore. Delivery is ${v.fee}, or free on orders of ${v.free} and above.`)}
  ${q('Can I collect my order instead?','Online orders are delivered only. At our events, keepsakes are made on the spot and you collect them at the booth.')}
  ${q('Do you deliver outside Singapore?','Not at the moment.')}
  ${q('Which photos print best?','Clear, well-lit photos straight from your phone camera work best. Keep faces inside the orange line in the editor. We warn you if a photo is too small or blurry to print well.')}
  ${q('Something arrived damaged. What now?','Tell us within 7 days of delivery with a photo of the piece, and we will reprint and redeliver it free. See Reprints.')}
  ${q('Can I cancel my order or get a refund?','No. Every keepsake is made to order with your photo, so all sales are final once you have paid. If a piece arrives damaged or faulty, we reprint it free.')}
  ${q('What happens to my photos?','We use them only to make and deliver your order, and only you can see your orders. Event photos are deleted 7 days after the event ends.')}
  ${q('Can you make keepsakes for my company or event?','Yes. For 50 or more pieces, branded pieces or a live station at your event, see Event activations or contact us.')}
  ${q('Is paying online safe?','Payments go through Stripe, a global payment provider. We never see or store your card details.')}
  </div>`}}};
function renderInfo(k){const p=INFO[k]||INFO.faq,box=$('#infoBody');if(!box)return;
 box.innerHTML=`${INFO_LIVE?'':'<div class="prevbar"><b>Preview.</b> This page is waiting for approval and is not linked anywhere on the site yet.</div>'}<span class="kick">Help</span><h1>${p.title}</h1>${p.body()}
 <nav class="infonav" aria-label="Help pages">${Object.entries(INFO).map(([id,x])=>`<a href="${SITE_PATH[id]}"${id===k?' class="on" aria-current="page"':''}>${x.title}</a>`).join('')}</nav>`;if(k==='privacy')wirePrivReq()}
// Data requests from /privacy (event guests and anyone without an account) arrive in HQ → Enquiries, marked as data requests.
function wirePrivReq(){const f=$('#privReq');if(!f)return;f.onsubmit=e=>{e.preventDefault();const o=$('#prOut'),name=$('#prName').value.trim(),c=$('#prContact').value.trim(),isMail=/@/.test(c);
 if(name.length<2){o.textContent='Please add your name.';return}if(isMail?!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c):!/^\+?[\d\s-]{8,}$/.test(c)){o.textContent='Please add an email or mobile number we can reply to.';return}
 const v={kind:'privacy',req:$('#prType').value,name,email:isMail?c:'',mobile:isMail?'':c,msg:$('#prMsg').value.trim().slice(0,1000),t:Date.now()},b=f.querySelector('button[type=submit]'),done=()=>{f.reset();o.textContent='Thank you. We have your request and will reply within 30 days.'};
 if(CLOUD&&CLOUD.on){b.disabled=true;CLOUD.enquiry(v).then(done).catch(()=>{o.textContent='Could not send. Please email '+PRIVACY.dpoEmail+' instead.'}).finally(()=>{b.disabled=false});return}
 S.enquiries=S.enquiries||[];S.enquiries.push(v);save();done()}}
function renderFootContact(){const fh=$('#footHelp'),fc=$('#footContact'),R=shopR();if(fh)fh.innerHTML=INFO_LIVE?Object.entries(INFO).map(([id,x])=>`<a href="${SITE_PATH[id]}">${x.title}</a>`).join(''):'';
 if(fc)fc.innerHTML=[R.whatsapp&&`WhatsApp <a href="${waLink(R.whatsapp)}" target="_blank" rel="noopener">${esc(R.whatsapp)}</a>`,R.email&&`<a href="mailto:${esc(R.email)}">${esc(R.email)}</a>`,R.uen&&`UEN ${esc(R.uen)}`].filter(Boolean).join(' · ')}

// ===== shell =====
function renderCtx(){$('#outlet').innerHTML=S.outlets.map(o=>`<option value="${esc(o.id)}"${o.id===S.cur?' selected':''}>${esc(o.name)}</option>`).join('');
 const evs=S.events.filter(e=>e.outlet===S.cur),sv=S.ev[S.cur]||'auto',le=liveEvent(S.cur);
 $('#event').innerHTML=`<option value="auto"${sv==='auto'?' selected':''}>Live now (auto) · ${esc(le?le.name:'—')}</option>`+evs.map(e=>`<option value="${esc(e.id)}"${sv===e.id?' selected':''}>${esc(e.name)}</option>`).join('');
 const w=S.orders.filter(o=>o.outlet===S.cur&&o.status==='new'&&!(isShopOrder(o)||o.fulfil)).length;$('#nb').hidden=!w;$('#nb').textContent=w}
$('#outlet').onchange=e=>{S.cur=e.target.value;if(!S.ev[S.cur])S.ev[S.cur]='auto';save();resetGuest();renderAll()};
$('#event').onchange=e=>{S.ev[S.cur]=e.target.value;save();resetGuest();renderAll()};
let view='guest';
// Kiosk mode started from Settings stays on after a page refresh, until the staff PIN is entered.
const KIOSK={get(){try{return sessionStorage.getItem('snv_kiosk')==='1'}catch(e){return false}},on(x){try{x?sessionStorage.setItem('snv_kiosk','1'):sessionStorage.removeItem('snv_kiosk')}catch(e){}}};
function go(v){if(v!=='guest'&&KIOSK.get()&&!document.body.classList.contains('kioskpub')){document.body.classList.add('kiosk','guestmode');if(typeof g!=='undefined'&&g)g.staff=false;v='guest'}if(v!=='guest'&&!CLOUD.staffOK()){CLOUD.showLogin();return}view=v;$$('.nav [data-v]').forEach(x=>x.dataset.v===v?x.setAttribute('aria-current','page'):x.removeAttribute('aria-current'));
 ['guest','dash','booth','orders','events','users','hq'].forEach(k=>{const el=$('#v-'+k);el.hidden=k!==v;if(k===v){el.style.animation='none';el.offsetHeight;el.style.animation=''}});renderAll();window.scrollTo({top:0})}
$$('.nav [data-v]').forEach(b=>b.onclick=()=>go(b.dataset.v));

// ===== guest =====
const startStep=()=>document.body.classList.contains('guestmode')&&!document.body.classList.contains('kiosk')?'item':'welcome';
// Cart photos are kept in IndexedDB on this device (sessionStorage only holds about 5 MB, which a 9 or 16-photo bundle
// overflows). The rest of the cart stays in sessionStorage. Photos are removed when the order is placed or paid,
// and anything left behind is cleared after 2 days.
const CARTDB={db:null,ok:null,busy:Promise.resolve(),warned:false};
function cartDb(){if(CARTDB.ok===false)return Promise.resolve(null);if(CARTDB.db)return Promise.resolve(CARTDB.db);
 return new Promise(res=>{try{const r=indexedDB.open('snavvo-cart',1);r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('img'))d.createObjectStore('img',{keyPath:'k'}).createIndex('t','t')};
  r.onsuccess=()=>{CARTDB.db=r.result;CARTDB.ok=true;res(r.result)};r.onerror=r.onblocked=()=>{CARTDB.ok=false;res(null)}}catch(e){CARTDB.ok=false;res(null)}})}
const cartTx=(mode,fn)=>cartDb().then(d=>d&&new Promise(res=>{try{const t=d.transaction('img',mode),st=t.objectStore('img'),out=fn(st);t.oncomplete=()=>res(out&&out.result!==undefined?out.result:true);t.onerror=t.onabort=()=>res(null)}catch(e){res(null)}}));
const dataToBlob=u=>{const [h,b]=u.split(','),bin=atob(b),a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);return new Blob([a],{type:(h.match(/:(.*?);/)||[])[1]||'image/jpeg'})};
const blobToData=b=>new Promise(res=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=()=>res(null);r.readAsDataURL(b)});
async function cartRoom(bytes){try{if(!navigator.storage||!navigator.storage.estimate)return true;const e=await navigator.storage.estimate();return !e.quota||e.quota-(e.usage||0)>bytes*1.5+5e6}catch(e){return true}}
function cartMeta(withImg){return {email:g.email||'',bundle:g.bundle,moreOk:!!g.moreOk,unit:g.unit||'',noUnit:!!g.noUnit,dnote:g.dnote||'',name:g.name,phone:g.phone,ful:g.ful,addr:g.addr,postal:g.postal,consent:g.consent,gift:!!g.gift,gnote:g.gnote||'',gfrom:g.gfrom||'',selfAddr:g.selfAddr||null,giftAddr:g.giftAddr||null,
 cart:g.cart.map(c=>withImg?c:Object.assign({},c,{img:null}))}}
function saveCart(){const pending=g.cart.filter(c=>c.img&&!c.k);g.cart.forEach(c=>{if(c.img&&!c.k)c.k=TRK.sid+'-'+Math.random().toString(36).slice(2,10)});
 const keys=new Set(g.cart.map(c=>c.k).filter(Boolean)),meta=cartMeta(false);try{sessionStorage.setItem('snv_cart',JSON.stringify(meta))}catch(e){}
 CARTDB.busy=CARTDB.busy.then(async()=>{const blobs=pending.map(c=>({k:c.k,sid:TRK.sid,t:Date.now(),b:dataToBlob(c.img)})),need=blobs.reduce((a,x)=>a+x.b.size,0);
  const ok=!blobs.length||(await cartRoom(need)&&await cartTx('readwrite',st=>{blobs.forEach(x=>st.put(x))}));
  if(!ok){pending.forEach(c=>{delete c.k});try{sessionStorage.setItem('snv_cart',JSON.stringify(cartMeta(true)))}catch(e){if(!CARTDB.warned){CARTDB.warned=true;toast('Your browser is short on storage, so your photos are kept only while this page stays open.','x')}}}
  // Tidy up: this tab's photos no longer in the cart, and anything older than 2 days from any tab.
  await cartTx('readwrite',st=>{const old=Date.now()-2*864e5;st.openCursor().onsuccess=ev=>{const cur=ev.target.result;if(!cur)return;const v=cur.value;if((v.sid===TRK.sid&&!keys.has(v.k))||v.t<old)cur.delete();cur.continue()}})}).catch(()=>{});if(typeof updCart==='function')updCart()}
function cartClear(){try{sessionStorage.removeItem('snv_cart')}catch(e){}const sid=TRK.sid;CARTDB.busy=CARTDB.busy.then(()=>cartTx('readwrite',st=>{st.openCursor().onsuccess=ev=>{const cur=ev.target.result;if(!cur)return;if(cur.value.sid===sid)cur.delete();cur.continue()}})).catch(()=>{})}
// Restores the cart at once; photos stored on the device fill in a moment later (g.imgLoad).
function restoreCart(){try{const c=JSON.parse(sessionStorage.getItem('snv_cart')||'null');if(c&&c.cart&&(c.cart.length||c.bundle)){Object.assign(g,c);
 const miss=g.cart.filter(x=>!x.img&&x.k);if(miss.length){g.imgLoad=Promise.all(miss.map(x=>cartTx('readonly',st=>st.get(x.k)).then(async r=>{if(r&&r.b)x.img=await blobToData(r.b)})))
  .then(()=>{const lost=g.cart.filter(x=>!x.img).length;if(lost){g.cart=g.cart.filter(x=>x.img);toast(`${lost} photo${lost>1?'s':''} could not be restored. Please add ${lost>1?'them':'it'} again.`,'image');saveCart()}g.imgLoad=null;if(document.body.classList.contains('online'))renderGuest()})}
 return true}}catch(e){}return false}
let g;function resetGuest(){g={staff:g?.staff||false,bundle:null,lastSlot:null,moreOk:false,prod:null,img:null,z:1,ox:0,oy:0,cart:[],name:'',phone:'',consent:false,u13:false,guardian:'',pay:null,code:'',ful:'collect',addr:'',postal:'',done:null,step:startStep(),dir:'fwd'}}resetGuest();
const STEPS=['item','photo','review'],BSTEPS=['bundle','photo','review'];
const bmode=()=>!!(g.bundle&&BUN(g.bundle)&&isOnline(curEv()));
const gSteps=()=>bmode()?BSTEPS:STEPS;
function step(s,dir='fwd'){g.step=s;g.dir=dir;renderGuest();const ph=$('#phone');if(ph&&ph.getBoundingClientRect().top<0)ph.scrollIntoView({block:'start'})}
const E=320;let edc;
const spNow=()=>SPECS[PROD(g.prod).spec];
const gDesign=()=>{const ev=curEv();if(!decorOK(ev))return null;return g.design!==undefined&&g.design!==null?g.design:designFor(ev)};
hooks.add(()=>{if(edc&&document.body.contains(edc)&&g.img)draw()});
function guestPay(ev){if(!ev)return 'booth';if(isStation(ev))return 'comp';if(isOnline(ev))return 'paynow';return g.pay||(ev.mode==='prepaid'?'prepaid':'booth')}
const pl=p=>isStation(curEv())?'Free':money(price(p));const totL=t=>t.pay==='booth'?money(t.total):PAYL[t.pay];
// ===== Snavvo Rewards at checkout (the database works out the real discount when the order is placed) =====
const RW_ERR=c=>{c=String(c||'');const n=c.split(':')[1];return c.startsWith('COUPON_NOT_YET')?`That code starts on ${n?new Date(n+'T00:00:00+08:00').toLocaleDateString('en-SG',{day:'numeric',month:'short',year:'numeric'}):'a later date'}.`:c.startsWith('COUPON_MIN')?`That code works on orders from ${money(+n||24)} (before delivery).`:c.startsWith('REF_MIN')?`Referral discounts apply to orders from ${money(+n||24)} (before delivery).`:
 ({CODE_INVALID:"We don't recognise that code. Check the spelling and try again.",COUPON_EXPIRED:'That code has expired.',COUPON_USED_UP:'That code has been fully used.',COUPON_ONCE:"You've already used that code.",COUPON_PRODUCT:"That code is for a different keepsake.",REF_SELF:"That's your own referral code. Share it with a friend instead.",REF_NOT_NEW:'Referral codes are for a first order only.'})[c]||''};
const normCode=v=>String(v||'').replace(/\s/g,'').toUpperCase().slice(0,24);
function rwFor(sub){const q=g.rwq;return q&&q.sub===sub&&q.code===normCode(g.promo)&&q.res&&!q.res.error?q.res:null}
const RW_LABEL=r=>{const R=shopR();if(!r)return '';return r.kind==='addon'?`Your ${ordN(r.n)}-order reward: a free add-on`:`Your ${ordN(r.n)}-order reward: ${money(r.amount)} off${r.freeShip?' + free delivery':''}`};
const ordN=n=>n+(n%10===1&&n%100!==11?'st':n%10===2&&n%100!==12?'nd':n%10===3&&n%100!==13?'rd':'th');
function rwLines(t){const r=t.rw,out=[];if(!r)return out;if(r.reward)out.push([RW_LABEL(r.reward).replace(/^Your /,'').replace(/^./,c=>c.toUpperCase()),r.reward.amount]);if(r.credits)out.push(['Referral credit',r.credits.amount]);if(r.referral)out.push([`Friend's code ${esc(r.referral.code)}`,r.referral.amount]);if(r.coupon)out.push([`Code ${esc(r.coupon.code)} · ${esc(r.coupon.label)}`,r.coupon.amount]);return out}
function rwInner(t){const R=rwR();if(!R.on)return '';const q=g.rwq,res=q&&q.code===normCode(g.promo)&&q.sub===t.sub?q.res:null,code=normCode(g.promo),ok=res&&!res.error&&(res.coupon||res.referral),err=res&&res.error?RW_ERR(res.error):'',u=CLOUD.on&&CLOUD.user,member=u&&!CLOUD.customer.isGuest();
 const got=[];if(t.rw&&t.rw.reward)got.push(`${I('spark')}<span><b>${RW_LABEL(t.rw.reward)}</b> is applied.</span>`);if(t.rw&&t.rw.credits)got.push(`${I('gift')}<span><b>${money(t.rw.credits.amount)} referral credit</b> is applied.</span>`);
 const nx=res&&res.next,below=t.sub<R.minSpend;
 return `${got.map(x=>`<p class="rwgot">${x}</p>`).join('')}
 ${ok?`<div class="rwcode on">${I('tag')}<span><b>${esc(code)}</b> applied · −${money((res.coupon||res.referral).amount)}</span><button type="button" class="lnk" id="rwRm">Remove</button></div>`
  :`<label class="fld rwfld" for="rwCode">Promo or referral code <span class="mut" style="font-weight:400">(optional)</span></label><div class="rwrow"><input id="rwCode" value="${esc(g.promo||'')}" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="24" placeholder="e.g. SNVAB12C" aria-describedby="rwMsg"><button type="button" class="btn" id="rwApply">Apply</button></div>`}
 <p class="rwmsg${err?' bad':''}" id="rwMsg" role="status" aria-live="polite">${err?esc(err):!ok&&code&&!res?'Checking your code…':''}</p>
 ${R.on&&(!t.rw||(!t.rw.reward&&!t.rw.coupon))?`<p class="rwhint">${I('heart')}<span>${member?(nx?`<b>${nx.ordersToGo} more order${nx.ordersToGo>1?'s':''}</b> to unlock ${nx.kind==='addon'?'a free add-on':money(nx.amount)+' off'+(nx.freeShip?' + free delivery':'')}.`:'Thanks for being a regular.'):`<b>Snavvo Rewards:</b> ${money(+(R.ladder[0]||{}).amount||5)} off your ${ordN(+(R.ladder[0]||{}).n||3)} order${u?' once you save your free account':' with a free account'}.`} <a href="/rewards" target="_blank" rel="noopener">How it works</a>${below?` · Rewards apply from ${money(R.minSpend)}.`:''}</span></p>`:''}`}
let rwSeq=0;
async function rwRefresh(force){if(!(CLOUD&&CLOUD.on&&CLOUD.previewRewards)||!bmode()||g.step!=='review')return;const t0=totals(),code=normCode(g.promo),ct={email:(CLOUD.user&&CLOUD.user.email)||(g.email||'').trim(),phone:g.phone||'',postal:g.postal||'',unit:g.unit||''};
 const key=JSON.stringify([t0.sub,g.cart.map(c=>c.prod),code,ct,CLOUD.user&&CLOUD.user.id]);if(!force&&key===g.rwKey)return;g.rwKey=key;const my=++rwSeq;
 try{const res=await CLOUD.previewRewards(t0.sub,g.cart.map(c=>({prod:c.prod,qty:c.qty})),code,ct);if(my!==rwSeq)return;g.rwq={sub:t0.sub,code,res:res||{}}}catch(e){if(my!==rwSeq)return;g.rwq=null}rwPaint()}
function rwPaint(){if(g.step!=='review'||!bmode())return;const t=totals(),box=$('#rwBox');if(box){const hadFocus=document.activeElement&&document.activeElement.id;box.innerHTML=rwInner(t);rwWire();if(hadFocus==='rwApply'||hadFocus==='rwCode'){const f=$('#'+hadFocus)||$('#rwRm');if(f)f.focus()}}
 const st=$('#sumtab');if(st)st.innerHTML=sumRows(t);const tb=$('.gfoot .tot b');if(tb)tb.textContent=money(t.total);const pb=$('#gNext.paybtn b');if(pb)pb.textContent='Pay '+money(t.total)}
function sumRows(t){const R=shopR();return `<div><span>Keepsakes (${t.pcs})</span><b>${money(t.sub)}</b></div>${rwLines(t).map(([l,a])=>`<div class="disc"><span>${l}</span><b>−${money(a)}</b></div>`).join('')}<div><span>Delivery</span><b>${t.fee?money(t.fee):t.fee0&&t.rw&&t.rw.freeShip?'<s class="mut">'+money(t.fee0)+'</s> Free':'Free'}</b></div><div class="tt"><span>Total</span><b>${money(t.total)}</b></div><div class="gl"><span>Includes GST (${R.gstRate}%)</span><span>${money(t.gst)}</span></div>`}
function rwWire(){const ap=$('#rwApply'),ci=$('#rwCode'),rm=$('#rwRm');
 if(ci){ci.oninput=e=>{g.promo=e.target.value;const m=$('#rwMsg');if(m&&m.classList.contains('bad')){m.textContent='';m.classList.remove('bad')}};ci.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();ap&&ap.click()}}}
 if(ap)ap.onclick=()=>{g.promo=normCode(ci?ci.value:g.promo);saveCart();const m=$('#rwMsg');if(!g.promo){g.rwq=null;rwRefresh(true);return}if(m){m.classList.remove('bad');m.textContent='Checking your code…'}rwRefresh(true)};
 if(rm)rm.onclick=()=>{g.promo='';try{localStorage.removeItem('snv_ref')}catch(x){}saveCart();rwRefresh(true).then(()=>{const c=$('#rwCode');if(c)c.focus()})}}
function totals(){const ev=curEv(),pay=guestPay(ev),pcs=g.cart.reduce((s,i)=>s+i.qty,0);if(bmode()){const b=BUN(g.bundle),q=bundleQuote(g.bundle,g.cart.map(c=>c.prod)),add=addonsOf(g.cart),sub=Math.round((q.total+add)*100)/100,ship=shipOf(pcs),fee0=ship==='mail'?Math.round(+shopR().mailFee*100)/100:delFee(sub),rw=rwFor(sub),disc=rw?Math.round((+rw.discount||0)*100)/100:0,fee=rw&&rw.freeShip?0:fee0,total=Math.round((sub-disc+fee)*100)/100;return {pcs,bundleTotal:q.total,add,sub,deal:0,disc,rw,fee,fee0,ship,total,gst:gstOf(total),pay,bundle:b,quote:q}}const sub=g.cart.reduce((s,i)=>s+price(PROD(i.prod))*i.qty,0);
 const deal=pay==='booth'&&ev&&ev.dmin>0&&pcs>=ev.dmin?sub*ev.doff/100:0;return {pcs,sub,deal,total:pay==='booth'||pay==='paynow'?sub-deal:0,pay}}
// ===== Event Mode: Bazaar Booth and Live Station (separate from the online Shop) =====
// Opening hours are in Singapore time. Each day from the event date to its last day runs from the start to
// the end time (an end before the start runs past midnight). The server checks the same hours in place_order.
const EVT_NAME={bazaar:'Bazaar Booth',station:'Live Station'};
const sgDay=t=>new Date(t+8*36e5).toISOString().slice(0,10);
const nextDay=d=>new Date(Date.parse(d+'T12:00:00Z')+864e5).toISOString().slice(0,10);
function evWindows(ev){if(!ev||ev.walkin||isOnline(ev)||!ev.date)return null;const d1=ev.dateTo&&ev.dateTo>ev.date?ev.dateTo:ev.date,t0=ev.start||'00:00',t1=ev.end||'23:59',out=[];
 for(let d=ev.date;d<=d1&&out.length<62;d=nextDay(d)){const st=Date.parse(`${d}T${t0}:00+08:00`);let en=Date.parse(`${d}T${t1}:00+08:00`);if(isNaN(st)||isNaN(en))return null;if(en<=st)en+=864e5;out.push([st,en])}return out}
function evOpenState(ev,now=Date.now()){const w=evWindows(ev);if(!w)return {open:true,always:true};const cur=w.find(([a,b])=>now>=a&&now<=b);if(cur)return {open:true,closesAt:cur[1]};
 const nx=w.find(([a])=>a>now);return {open:false,opensAt:nx?nx[0]:null,ended:!nx}}
const fmtWhen=t=>{const d=new Date(t),same=sgDay(t)===sgDay(Date.now());return (same?'today':d.toLocaleDateString('en-SG',{weekday:'short',day:'numeric',month:'short',timeZone:'Asia/Singapore'}))+' at '+d.toLocaleTimeString('en-SG',{hour:'numeric',minute:'2-digit',timeZone:'Asia/Singapore'})};
// One guest, one order: each order is for one person, up to the event's keepsakes per guest.
const perGuest=ev=>ev&&!isOnline(ev)?Math.max(0,+(ev.perGuest||0)):0;
const isKiosk=()=>document.body.classList.contains('kiosk');
const isPubKiosk=()=>document.body.classList.contains('kioskpub');
const kioskUrl=e=>`${PUBLIC_URL}#kiosk-${e.id}`;const tvUrl=e=>`${PUBLIC_URL}#tv-${e.id}`;
const guestGate=()=>!g.staff&&!document.body.classList.contains('preview');
function openOrderHere(ev){if(!ev||isPubKiosk()||!guestGate())return null;const mine=new Set(MINE.get());return S.orders.find(o=>mine.has(o.id)&&o.event===ev.id&&(o.status==='new'||o.status==='printing'))||null}
function closedScreen(ev,st){const o=outlet();return `<div class="gbody closed"><img src="/assets/logo.9d852b980a.png" alt="Snavvo" class="clogo"><span class="chip">${I('cal')}${esc(ev.name)}</span>
 <h1 class="gt">${st.ended?'Thanks for coming!':'We open soon'}</h1><p class="gs">${st.ended?'Ordering at this event has closed. We hope you love your keepsakes.':`Ordering opens <b>${esc(fmtWhen(st.opensAt))}</b>. See you then!`}</p>
 ${st.ended?'':`<div class="cclock" id="cclock"></div>`}<p class="mut" style="font-size:13px;margin-top:18px">${esc(o.name)} · Powered by Custominations</p></div>`}
// Kiosk: a fresh guest each time; after 2 minutes without a touch the screen goes back to the start.
function kioskIdle(){clearTimeout(kioskIdle.t);if(!isKiosk())return;kioskIdle.t=setTimeout(()=>{if(!isKiosk())return;if(g.step!=='welcome'&&!(g.step==='done'))toast('Starting over for the next guest.','image');CLOUD.newGuest&&CLOUD.newGuest();resetGuest();renderGuest()},120000)}
['pointerdown','keydown'].forEach(t=>document.addEventListener(t,()=>{if(isKiosk())kioskIdle()},{passive:true}));
// Auto-close at the end time; a guest already in the middle of an order gets up to 10 more minutes.
setInterval(()=>{if(view!=='guest'||!guestGate())return;const ev=curEv();if(!ev||isOnline(ev))return;const st=evOpenState(ev);
 if(!st.open&&!renderGuest.closed){if(['photo','review'].includes(g.step)){const last=(evWindows(ev)||[]).filter(([,b])=>b<=Date.now()).pop();if(last&&Date.now()-last[1]<10*6e4)return;resetGuest()}renderGuest()}
 else if(st.open&&renderGuest.closed){resetGuest();renderGuest()}
 const c=$('#cclock');if(c&&st.opensAt){const m=Math.max(0,Math.round((st.opensAt-Date.now())/6e4));c.textContent=m>=1440?'':m>=60?`Opens in ${Math.floor(m/60)} h ${m%60} min`:`Opens in ${m} min`}},30000);
let wakeLock=null;async function keepAwake(on){try{if(on&&!wakeLock&&navigator.wakeLock){wakeLock=await navigator.wakeLock.request('screen');wakeLock.addEventListener('release',()=>{wakeLock=null})}else if(!on&&wakeLock){await wakeLock.release();wakeLock=null}}catch(e){}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&(isKiosk()||document.body.classList.contains('tvmode')))keepAwake(true)});
function startKiosk(id){const e=evOf(id);if(!e||isOnline(e)){location.replace('#home');return}track('kiosk_started',{type:e.type||''});S.cur=e.outlet;S.ev[e.outlet]=e.id;g&&(g.staff=false);
 document.body.classList.add('kiosk','kioskpub','guestmode');document.body.classList.remove('preview','fromsite','online');CLOUD.newGuest&&CLOUD.newGuest();resetGuest();go('guest');keepAwake(true);kioskIdle();attractArm()}
// Wait estimate for event queues: orders ahead x the event's minutes per order (Settings, default 3), rounded up to 5 min.
const evMins=ev=>Math.min(30,Math.max(1,+(ev&&ev.mins)||3));
const waitTxt=m=>m<=0?'You are next':m<=5?'About 5 min':`About ${Math.ceil(m/5)*5} min`;
async function queueAhead(od){const ev=evOf(od.event);if(!ev)return null;let rows;
 try{rows=CLOUD&&CLOUD.on?await CLOUD.board(ev.id):S.orders.filter(o=>o.event===ev.id&&['new','printing','ready'].includes(o.status)).map(o=>({no:o.no,status:o.status}))}catch(e){return null}
 const ahead=rows.filter(r=>r.status!=='ready'&&r.no<od.no).length;return {ahead,mins:ahead*evMins(ev)+evMins(ev)}}
// Kiosk attract loop: after 60 s untouched on the start screen, a full-screen loop of the keepsakes and prices.
// Any touch closes it and starts an order. Stations show "Complimentary" instead of prices.
const ATTRACT={t:null,i:0,tick:null};
function attractArm(){clearTimeout(ATTRACT.t);if(!isKiosk())return;ATTRACT.t=setTimeout(()=>{if(isKiosk()&&view==='guest'&&g.step==='welcome'&&!document.querySelector('.pmodal,#attract'))attractShow()},60000)}
function attractShow(){const ev=curEv();if(!ev)return;const list=PRODUCTS.filter(p=>prodOn(ev,p)&&(!p.custom||(p.outlet===ev.outlet&&evPro(ev))));if(!list.length)return;
 const d=document.createElement('div');d.id='attract';d.setAttribute('role','button');d.setAttribute('tabindex','0');
 const slide=i=>{const p=list[i%list.length];return `<div class="atin"><img src="${LOGO}" alt="" class="atlogo"><div class="atart">${shapeArt(SPECS[p.spec],280)}</div><h2>${esc(p.name)}</h2><p class="atsub">${esc(p.sub||'')}</p><div class="atpr">${isStation(ev)?'Complimentary':money(price(p))}</div><div class="atcta">${I('camera')}Tap anywhere to make yours</div><div class="atdots">${list.map((_,k)=>`<span class="${k===i%list.length?'on':''}"></span>`).join('')}</div></div>`};
 d.innerHTML=slide(0);document.body.appendChild(d);ATTRACT.i=0;clearInterval(ATTRACT.tick);ATTRACT.tick=setInterval(()=>{ATTRACT.i++;d.innerHTML=slide(ATTRACT.i)},5000);
 const close=e=>{if(e){e.preventDefault();e.stopPropagation()}clearInterval(ATTRACT.tick);d.remove();attractArm();if(g.step==='welcome'){const b=$('#gNext');if(b)b.click()}};d.addEventListener('pointerdown',close,{once:true});d.addEventListener('keydown',close,{once:true});d.focus()}
['pointerdown','keydown'].forEach(t=>document.addEventListener(t,()=>{if(isKiosk()&&!document.getElementById('attract'))attractArm()},{passive:true}));
// TV sound: browsers only play sound after a tap, so the board shows a "Turn on sound" button until someone taps it.
function tvSound(on){TV.sound=on;try{localStorage.setItem('snv_tvsound',on?'1':'0')}catch(e){}
 if(on){try{const A=window.AudioContext||window.webkitAudioContext;if(A){const c=tvTick.c||(tvTick.c=new A());c.resume&&c.resume();tvChime()}}catch(e){}}tvTick()}
function tvChime(){try{const c=tvTick.c;if(!c||!TV.sound)return;const t=c.currentTime;[880,1175].forEach((f,i)=>{const o=c.createOscillator(),gn=c.createGain();o.frequency.value=f;gn.gain.setValueAtTime(.2,t+i*.18);gn.gain.exponentialRampToValueAtTime(.001,t+i*.18+.5);o.connect(gn).connect(c.destination);o.start(t+i*.18);o.stop(t+i*.18+.55)})}catch(x){}}
// ----- TV pickup board: full screen, numbers only (no names), refreshes every few seconds.
const TV={ev:null,ready:new Set(),t:null};
function startTV(id){const e=evOf(id);if(!e){location.replace('#home');return}TV.ev=e;TV.ready=new Set();TV.sound=false;TV.loaded=false;document.body.classList.add('tvmode');let box=$('#tvb');
 if(!box){box=document.createElement('div');box.id='tvb';document.body.appendChild(box)}keepAwake(true);clearInterval(TV.t);tvTick();TV.t=setInterval(tvTick,4000)}
function stopTV(){clearInterval(TV.t);document.body.classList.remove('tvmode');const b=$('#tvb');if(b)b.remove();keepAwake(false)}
async function tvTick(){const e=TV.ev,box=$('#tvb');if(!e||!box)return;let rows=[];
 try{rows=CLOUD&&CLOUD.on?await CLOUD.board(e.id):S.orders.filter(o=>o.event===e.id&&['new','printing','ready'].includes(o.status)&&Date.now()-o.t<864e5).map(o=>({no:o.no,status:o.status}))}catch(x){box.dataset.err='1'}
 const prep=rows.filter(r=>r.status!=='ready').map(r=>r.no).sort((a,b)=>a-b),ready=rows.filter(r=>r.status==='ready').map(r=>r.no).sort((a,b)=>a-b),fresh=ready.filter(n=>!TV.ready.has(n));
 const st=evOpenState(e),now=new Date();
 box.innerHTML=`<header><img src="/assets/logo.9d852b980a.png" alt="Snavvo"><div class="tvt"><h1 class="tvh">${esc(e.name)}</h1><span>${esc(EVT_NAME[e.type]||'')}${e.venue?' · '+esc(e.venue):''}</span></div><div class="tvclock">${now.toLocaleTimeString('en-SG',{hour:'numeric',minute:'2-digit',timeZone:'Asia/Singapore'})}</div></header>
 <main><section class="tvcol prep"><h2>${I('printer')}Preparing</h2>${st.open?`<p class="tvwait">${I('clock')}New orders: ${prep.length?waitTxt(prep.length*evMins(e)+evMins(e)).replace('About','about'):'about '+evMins(e)+' min'}</p>`:''}<div class="tvn">${prep.map(n=>`<span>${pad(n)}</span>`).join('')||'<p>No orders in the queue</p>'}</div></section>
 <section class="tvcol rdy"><h2>${I('check')}Ready for pickup</h2><div class="tvn">${ready.map(n=>`<span class="${TV.loaded&&fresh.includes(n)?'new':''}">${pad(n)}</span>`).join('')||'<p>Your number shows here when it is ready</p>'}</div></section>
 <aside class="tvqr">${st.open?`<div class="q">${qrSvg(evUrl(e))}</div><b>Scan to order</b><span>on your phone, or use the iPad</span>`:`<b>${st.ended?'Ordering has closed':'Ordering opens '+esc(fmtWhen(st.opensAt))}</b><span>Thanks for visiting!</span>`}</aside></main>
 <footer><span>Show your number at the counter to collect · Powered by Custominations${box.dataset.err?' · reconnecting…':''}</span><button class="tvsnd" id="tvSnd" aria-pressed="${!!TV.sound}">${I('volume')}${TV.sound?'Sound on':'Turn on sound'}</button></footer>`;const sb=$('#tvSnd');if(sb)sb.onclick=()=>tvSound(!TV.sound);
 if(fresh.length&&TV.loaded)tvChime();
 TV.ready=new Set(ready);TV.loaded=true;delete box.dataset.err}
function kioskSheet(e){if(!e)return;const old=$('#planModal');if(old)old.remove();const st=evOpenState(e),d=document.createElement('div');d.id='planModal';d.className='pmodal';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');
 d.innerHTML=`<div class="in" style="text-align:left"><h2>${I('grid')} iPad kiosk · ${esc(e.name)}</h2><p class="mut" style="margin:0">Open this link on each iPad. Every iPad runs on its own, and they all feed the same order list. No sign-in needed.</p>
 <div class="kshare"><div class="q">${qrSvg(kioskUrl(e))}</div><div><code id="kLink">${esc(kioskUrl(e))}</code><div class="row" style="justify-content:flex-start;margin-top:8px"><button class="btn sm" id="kCopy" style="flex:none">${I('copy')}Copy link</button><button class="btn sm" id="kOpen" style="flex:none">${I('phone')}Open here</button></div>
 <p class="mut" style="font-size:13px;margin:10px 0 0">${st.always?'Open all day.':st.open?`Open now, closes ${esc(fmtWhen(st.closesAt))}.`:st.ended?'This event has ended, so the kiosk shows a closed screen.':`Opens ${esc(fmtWhen(st.opensAt))}. Until then it shows a closed screen.`}</p></div></div>
 <ol class="ksteps"><li>On each iPad, scan this QR with the Camera, or open the link in Safari.</li><li>Tap Share → <b>Add to Home Screen</b> so it opens full screen.</li><li>Lock the iPad to the app with <b>Guided Access</b> (Settings → Accessibility).</li><li>Show the <b>TV screen</b> on a TV or spare tablet so guests see when their number is ready.</li></ol>
 <div class="row" style="justify-content:flex-end"><button class="btn sm" id="kTv" style="flex:none">${I('image')}Open TV screen</button><button class="btn p sm" id="kClose" style="flex:none">Done</button></div></div>`;
 document.body.appendChild(d);$('#kClose').onclick=()=>d.remove();d.onclick=x=>{if(x.target===d)d.remove()};
 $('#kCopy').onclick=async()=>{try{await navigator.clipboard.writeText(kioskUrl(e));toast('Kiosk link copied.','copy')}catch(x){toast('Copy failed. Select the link and copy it.','x')}};
 $('#kOpen').onclick=()=>{d.remove();location.hash='kiosk-'+e.id};$('#kTv').onclick=()=>window.open(tvUrl(e),'_blank','noopener')}
function renderGuest(){const o=outlet(),ev=curEv(),ph=$('#phone');if(CLOUD&&CLOUD.on&&CLOUD.boothCheckStart&&ev&&!isOnline(ev)&&!CLOUD.me)CLOUD.boothCheckStart();
 {const st=ev&&guestGate()&&!isOnline(ev)?evOpenState(ev):{open:true};renderGuest.closed=!st.open;
  if(!st.open&&ph&&!(g.step==='done'&&g.done)&&!['photo','review','mine'].includes(g.step)){ph.innerHTML=closedScreen(ev,st);return}
  if(ev&&!isOnline(ev)&&guestGate()&&!isPubKiosk()&&['welcome','item'].includes(g.step)){const open=openOrderHere(ev);if(open){g.done=open.id;g.step='done';return renderDone()}}}
 const qr=$('#gqr');if(qr&&ev){qr.innerHTML=qrSvg(evUrl(ev));$('#gqrl').textContent=ev.name}
 if(g.step==='done'&&g.done){return renderDone()}
 if(g.step==='mine')return renderMine();
 const ST=gSteps(),bm=bmode(),B=bm?BUN(g.bundle):null,idx=bm?(g.step==='review'?2:g.step==='photo'||g.cart.length?1:0):ST.indexOf(g.step);
 const head=g.step==='welcome'?'':`<div class="ghead"><button class="ibtn" id="gBack" aria-label="Back">${I('left')}</button><div class="prog" style="grid-template-columns:repeat(${ST.length},1fr)">${ST.map((s,i)=>`<i class="${i<=idx?'on':''}"></i>`).join('')}</div><span class="glabel">Step ${idx+1} of ${ST.length}</span>${g.step==='item'&&!g.staff?`<button class="ibtn" id="myo2" aria-label="My orders" title="My orders">${I('cart')}</button>`:''}</div>`;
 let body='',foot='';const t=totals();
 if(g.step==='welcome'){
  const nm=MINE.get().length;body=`${g.staff||isKiosk()?'':`<div class="gtop"><button class="btn sm" id="myo">${I('cart')}My orders${nm?` · ${nm}`:''}</button></div>`}<div class="hero"><img class="lg" src="${LOGO}" alt="Snavvo"><div>${ev?`<span class="chip evchip">${I('spark')}${esc(ev.name)}</span>`:''}</div>${isStation(ev)?`<div><span class="chip st-ready">${I('heart')}Complimentary${ev.client?' · courtesy of '+esc(ev.client):''}</span></div>`:''}
  <div class="floaters"><div style="left:8%;top:40px;--r0:-10deg">${shapeArt(SPECS.sq61,110)}</div><div style="left:38%;top:0;--r0:4deg;animation-delay:.6s">${shapeArt(SPECS.r70,130)}</div><div style="right:6%;top:70px;--r0:12deg;animation-delay:1.2s">${shapeArt(SPECS.k37,96)}</div></div>
  <h1 class="gt" style="font-size:30px">Turn your photo into a keepsake</h1><p class="gs">Made right here in minutes. No app, no sign-up.</p>${isKiosk()&&ev?`<div class="kqr"><div class="q">${qrSvg(evUrl(ev))}</div><span><b>In a queue?</b> Scan to order on your own phone. Collect here when your number is called.</span></div>`:''}
  <div class="how"><div>${I('camera')}Pick a photo</div><div>${I('spark')}Make it yours</div><div>${I('heart')}Collect it</div></div></div>`;
  foot=`<button class="btn p" id="gNext">Start ${I('right')}</button>`}
 if(g.step==='item'){const LIST=PRODUCTS.filter(p=>!p.custom||(ev&&p.outlet===ev.outlet&&evPro(ev))),ons=LIST.filter(p=>prodOn(ev,p));if(g.prod&&!prodOn(ev,PROD(g.prod)))g.prod=null;if(ons.length===1)g.prod=ons[0].id;
  body=`${g.staff?'':`<div class="gbrand"><img src="${LOGO}" alt="Snavvo"></div>`}<h1 class="gt">What would you like?</h1>${guestGate()&&perGuest(ev)&&!isOnline(ev)?`<p class="keepnote" style="margin:0 0 6px">${I('heart')}<span>Orders are just for you: up to ${perGuest(ev)} keepsake${perGuest(ev)>1?'s':''} each. Friends can order on their own phone or at the iPad.</span></p>`:''}<p class="gs">${ev&&!ev.walkin?`<b>${esc(ev.name)}</b> · `:''}${ons.length===1?`This event offers the <b>${esc(ons[0].name)}</b>. Tap Next to add your photo.`:ons.length<LIST.length?'Available at this event. You can add more later.':'Pick one to start. You can add more later.'}</p><div class="prods">${LIST.map((p,i)=>{const on=prodOn(ev,p);return `<button class="prod${on?'':' off'}" data-p="${p.id}" aria-pressed="${g.prod===p.id}" ${on?'':'disabled aria-disabled="true"'} style="animation-delay:${i*50}ms"><span class="tick">${I('check')}</span><span class="pr">${on?pl(p):'Not available'}</span><div class="art">${shapeArt(SPECS[p.spec])}</div><b>${esc(p.name)}</b><small>${esc(p.sub)}</small></button>`}).join('')}</div>`;
  foot=`<button class="btn p" id="gNext" ${g.prod?'':'disabled'}>Next: add photo ${I('right')}</button>`}
 if(g.step==='bundle'){const n=g.cart.length,q=bundleQuote(g.bundle,g.cart.map(c=>c.prod)),full=q.full,ons=PRODUCTS.filter(p=>!p.custom&&B.prods.includes(p.id)&&prodOn(ev,p));if(!g.prod||!ons.find(p=>p.id===g.prod))g.prod=(ons.find(p=>p.id===DEF_PROD)||ons[0]||{}).id||null;
  const last=g.lastSlot!=null&&g.cart[g.lastSlot]?g.cart[g.lastSlot]:null,smaller=!full&&n?liveBundles().find(x=>x.size===n&&x.id!==B.id&&g.cart.every(c=>x.prods.includes(c.prod))):null;
  const plus=pid=>{const nq=bundleQuote(g.bundle,[...g.cart.map(c=>c.prod),pid]);return nq.total-q.total+addonEach({prod:pid})};
  body=`<div class="bhd"><span class="chip evchip">${I('tag')}${esc(B.name)} · ${B.size} for ${money(B.price)}</span><button class="lnk" id="bChange">Change bundle</button></div>
  <h1 class="gt">${!full?(n?`Now photo ${n+1}`:'Add your first photo'):q.extra?`${n} keepsakes`:'Your bundle is ready'}</h1><p class="gs">${!full?`Upload and edit one photo at a time. ${B.size-n} to go.`:q.capped?`Check out now, or add ${q.toNext} more at no extra cost.`:`Check out now, or add more at ${money(q.each)} each.`}</p>
  <div class="bprog" role="progressbar" aria-label="Bundle progress" aria-valuemin="0" aria-valuemax="${Math.max(B.size,n)}" aria-valuenow="${n}"><div><b>${full?`${n} keepsake${n>1?'s':''}`:`${n} of ${B.size} done`}</b><span>${full?I('check')+esc(q.tier.name)+(q.extra?` + ${q.extra} extra`:''):eachL(B)+' each'}</span></div><div class="bar"><span style="width:${Math.min(1,n/B.size)*100}%"></span></div></div>
  ${n?freeBar(totals().sub):''}
  ${full&&q.next?(q.capped?`<div class="nudge ok">${I('spark')}<span>You're paying the <b>${esc(q.next.name)}</b> price already. Add ${q.toNext} more photo${q.toNext>1?'s':''} at no extra cost.</span></div>`
   :`<div class="nudge">${I('tag')}<span>Add <b>${q.toNext}</b> more for <b>${esc(q.next.name)}</b>: ${q.next.size} for ${money(q.next.price)}, just ${eachL(q.next)} each.${q.next.price>q.total?` That's <b>${money(q.next.price-q.total)}</b> more than now.`:''}</span><button class="btn sm" data-up="${esc(q.next.id)}">Upgrade</button></div>`):''}
  ${last?`<div class="dupe"><img src="${last.img||BLANK}" alt="" style="${clipStyle(SPECS[last.spec])}"><div><b>Photo ${g.lastSlot+1} added</b><span>Want it again? Copy it into slot ${n+1}${full?` (${addLabel(plus(last.prod))})`:''}.</span></div><button class="btn sm" data-dup="${g.lastSlot}">${I('copy')}Duplicate</button></div>`:''}
  ${bPicker(ev,B,'Next keepsake')}
  <div class="slots">${Array.from({length:Math.max(B.size,n)},(_,i)=>{const c=g.cart[i];if(c)return `<div class="slot on${i>=B.size?' xtra':''}" style="animation-delay:${Math.min(i,8)*30}ms"><img src="${c.img||BLANK}" alt="Photo ${i+1}" style="${clipStyle(SPECS[c.spec])}"><span class="sn">${i+1}</span><small>${esc(PROD(c.prod).name)}</small><div class="sact"><button data-ed="${i}" aria-label="Change photo ${i+1}" title="Change">${I('pen')}</button><button data-dup="${i}" aria-label="Duplicate photo ${i+1}" title="Duplicate">${I('copy')}</button><button data-rm="${i}" aria-label="Remove photo ${i+1}" title="Remove">${I('trash')}</button></div></div>`;
   return i===n?`<button class="slot add" data-add aria-label="Add photo ${i+1}">${I('plus')}<span>Add photo</span><span class="sn">${i+1}</span></button>`:`<div class="slot empty"><span class="sn">${i+1}</span></div>`}).join('')}
   ${full?`<button class="slot add more1" data-addx>${I('plus')}<span>Add one more</span><small>${g.prod?addLabel(plus(g.prod)):''}</small></button>`:''}</div>
  ${!full&&B.size-n>1?`<label class="multi">${I('image')}<span><b>Choose ${B.size-n===B.size?'all your':`your other ${B.size-n}`} photos at once</b><small>Then position each one in turn</small></span><input type="file" accept="image/*" multiple id="multi" class="sr"></label>`:''}
  ${smaller?`<p class="mut bsw">Only need ${n}? <button class="lnk" data-sw="${smaller.id}">Switch to ${esc(smaller.name)}, ${smaller.size} for ${money(smaller.price)}</button></p>`:''}`;
  const ts=totals();foot=`${subTot(ts.sub,ts.add)}${full?`<button class="btn p" id="gNext">Check out ${I('right')}</button>`:`<button class="btn p" id="gNext" ${g.prod?'':'disabled'}>${I('camera')}Add photo ${n+1} of ${B.size}</button>`}`}
 if(g.step==='photo'){const p=PROD(g.prod);
  body=`<h1 class="gt">${g.img?'Position your photo':'Add your photo'}</h1><p class="gs">${esc(p.name)} · ${bm&&g.replace!=null?`Replacing photo ${g.replace+1} in your ${esc(B.name)}`:bm?(g.cart.length<B.size?`Photo ${g.cart.length+1} of ${B.size} in your ${esc(B.name)}${g.queue&&g.queue.length?` · ${g.queue.length} more waiting`:''}`:`Extra photo ${g.cart.length+1} · ${addLabel(runSub().sub-totals().sub)}`):pl(p)}</p>${bm?bPicker(ev,B,'Keepsake for this photo',true):''}`+(g.img?`<div class="ed" id="ed"><canvas id="edc"></canvas></div><div class="edbar"><button class="ibtn" id="zo" aria-label="Zoom out">${I('minus')}</button><input type="range" id="zoom" min="1" max="4" step="0.01" aria-label="Zoom"><button class="ibtn" id="zi" aria-label="Zoom in">${I('plus')}</button><button class="ibtn" id="rot" aria-label="Rotate">${I('rotate')}</button><button class="ibtn" id="chg" aria-label="Change photo">${I('image')}</button></div>
   <div class="pvw"><canvas id="pvc" aria-hidden="true"></canvas><div><b>How it will look</b><span>${esc(pvLabel())}</span></div></div>
   <div class="hint"><i></i>Keep faces inside the orange line</div><div class="qa" id="qa"></div><div class="looks" id="looks"></div><div class="bctl" id="bctl"></div><p class="mut" style="margin:4px 0 0">Drag to move · pinch or slide to zoom${spNow().wraps?' · the pale edge wraps round the back':''}</p>
   ${ev&&ev.guestDecor!==false&&decorOK(ev)?`<button class="deco" id="deco">${I('spark')}More: border, stickers, emoji, logo</button>`:''}`
   :`<label class="drop"><span class="big">${I('camera')}</span><b>Take or choose a photo</b><span>From your camera or gallery</span><input type="file" accept="image/*" id="file"${bm&&g.replace==null&&B.size-g.cart.length>1?' multiple':''}></label>${bm&&g.replace==null&&B.size-g.cart.length>1?`<p class="mut" style="text-align:center;margin:8px 0 0">Tip: select several photos at once and we'll take you through each one.</p>`:''}<p class="mut" style="text-align:center;margin:14px 0 6px">We check every photo for you:</p><div class="tips"><span class="chip">${I('spark')}Lighting</span><span class="chip">${I('zoom')}Sharpness</span><span class="chip">${I('image')}Print quality</span></div>${!isOnline(ev)?`<p class="keepnote">${I('lock')}<span>${keepNote(ev)}</span></p>`:''}`);
  const rs=bm&&g.img?runSub():null;foot=`${rs?subTot(rs.sub,rs.add):''}${bm&&g.img&&g.queue&&g.queue.length?`<button class="btn ghost" id="gSkip">Skip</button>`:''}<button class="btn p" id="gNext" ${g.img?'':'disabled'}>${I('cart')}${bm&&g.replace!=null?'Replace photo':bm?(g.queue&&g.queue.length?'Add and next photo':'Add to my bundle'):'Add to my order'}</button>`}
 if(g.step==='review'&&bm&&g.promo===undefined){try{g.promo=localStorage.getItem('snv_ref')||''}catch(x){g.promo=''}}
 if(g.step==='review'){const need=ev&&ev.dmin>0&&t.pay==='booth'?Math.max(0,ev.dmin-t.pcs):null;const modes=ev?(ev.mode==='both'?['booth','prepaid']:[ev.mode]):['booth'];
  body=bm?(()=>{const q=t.quote;return `<h1 class="gt">Review and place order</h1><p class="gs">${esc(q.tier.name)}${q.extra?` + ${q.extra} extra`:''} · ${t.pcs} keepsake${t.pcs>1?'s':''}</p><div class="bsum"><div class="bthumbs">${g.cart.map(c=>`<img src="${c.img||BLANK}" alt="" style="${clipStyle(SPECS[c.spec])}">`).join('')}</div><div class="row" style="justify-content:space-between;flex-wrap:nowrap"><span><b>${esc(q.tier.name)}${q.extra?` + ${q.extra} extra`:''}</b><span class="mut" style="display:block">${q.tier.size} for ${money(q.tier.price)}${q.extra?` · extras ${money(q.each)} each`:''}${q.capped?` · capped at the ${esc(q.next.name)} price`:''}</span></span><b style="font-size:20px;flex:none">${money(q.total)}</b></div>${t.add?`<div class="row addrow" style="justify-content:space-between;flex-wrap:nowrap"><span><b>Add-ons</b><span class="mut" style="display:block">${addonLines(g.cart)}</span></span><b style="flex:none">+${money(t.add)}</b></div>`:''}</div>${nfcBlock()}
  <button class="addmore" id="more">${I('pen')}Edit or add more</button>${t.pcs<B.size?`<div class="deal">Add <b>${B.size-t.pcs}</b> more photo${B.size-t.pcs>1?'s':''} to complete your bundle.</div>`:q.capped?`<div class="deal">${I('spark')} You can add ${q.toNext} more photo${q.toNext>1?'s':''} at no extra cost.</div>`:''}`})():`<h1 class="gt">Review and place order</h1><p class="gs">${t.pcs} keepsake${t.pcs===1?'':'s'} so far${guestGate()&&perGuest(ev)?` · up to ${perGuest(ev)} per guest`:''} · pick up at the booth</p>${g.cart.map((c,i)=>`<div class="ci"><img src="${c.img||BLANK}" alt="" style="${clipStyle(SPECS[c.spec])}"><div><b>${esc(PROD(c.prod).name)}</b><span class="mut">${isStation(ev)?'Complimentary':money(price(PROD(c.prod))*c.qty)}</span></div><div class="qty"><button data-dq="${i}" aria-label="One less">${c.qty===1?I('trash'):I('minus')}</button><span>${c.qty}</span><button data-iq="${i}" aria-label="One more">${I('plus')}</button></div></div>`).join('')}
  <button class="addmore" id="more">${I('plus')}Add another keepsake</button>
  ${bm||need===null?'':need>0?`<div class="deal">Add <b>${need}</b> more to get <b>${ev.doff}% off</b> everything<div class="bar"><span style="width:${t.pcs/ev.dmin*100}%"></span></div></div>`:`<div class="deal got">${I('spark')} Pack deal unlocked: ${ev.doff}% off (−${money(t.deal)})</div>`}`;
  if(isOnline(ev)){const u=CLOUD.on&&CLOUD.user,needLogin=CLOUD.on&&!u&&!shopR().guests,guest=CLOUD.on&&!needLogin&&(!u||CLOUD.customer.isGuest()),pf=CLOUD.profile,dv=(pf&&pf.delivery)||{},R=shopR();g.ful='delivery';
   if(!g.gift){if(pf&&!g.name&&(dv.name||pf.full_name))g.name=dv.name||pf.full_name;if(pf&&!g.phone&&(dv.phone||pf.phone))g.phone=dv.phone||pf.phone;if(!g.addr&&dv.address){g.addr=dv.address;g.unit=dv.unit||'';g.noUnit=!!dv.noUnit;g.postal=dv.postal||''}}if(g.saveAddr===undefined)g.saveAddr=true;
   body+=`${freeBar(t.sub)}${mailOK(t.pcs)?`<fieldset class="shipopt"><legend>Delivery</legend><label><input type="radio" name="ship" value="standard" ${t.ship==='standard'?'checked':''}><span><b>Standard delivery, tracked</b><small>${delFee(t.sub)?money(delFee(t.sub)):'Free'}</small></span></label><label><input type="radio" name="ship" value="mail" ${t.ship==='mail'?'checked':''}><span><b>Mail, untracked</b><small>${money(R.mailFee)} · single keepsake only</small></span></label></fieldset>`:''}
   <label class="tog gifttog"><input type="checkbox" id="gf" ${g.gift?'checked':''}><span>${I('gift')}<b>This is a gift.</b> Send it to someone else.</span></label>
   <h2 class="rvh" style="margin:16px 0 8px">${g.gift?'Who is it for?':'Delivery address'}</h2><p class="mut" style="margin:-4px 0 10px">${g.gift?'We deliver to them anywhere in Singapore and leave the prices off the packing slip. Your receipt still comes to you.':'Delivered anywhere in Singapore.'}${dispatchBy()?` Pay today and we dispatch by <b>${dispatchBy()}</b>.`:''}${u&&u.email&&!guest?` Updates go to <b>${esc(u.email)}</b>.`:''}</p>
   <div class="row"><label class="fld">${g.gift?"Recipient's name":'Name'}<input id="nm" value="${esc(g.name)}" autocomplete="${g.gift?'off':'name'}" autocapitalize="words" placeholder="Who receives it"></label><label class="fld">${g.gift?"Recipient's mobile":'Mobile'}<input id="mb" type="tel" value="${esc(g.phone)}" inputmode="tel" autocomplete="${g.gift?'off':'tel'}" placeholder="8123 4567"></label></div>
   ${guest?`<label class="fld" style="margin-top:10px">Email for your receipt<input id="em" type="email" value="${esc(g.email||'')}" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" placeholder="you@example.com"></label>`:''}
   <label class="fld" style="margin-top:10px">Address<input id="ad" value="${esc(g.addr)}" autocomplete="street-address" placeholder="Block and street, e.g. 10 Anson Road"></label>
   <div class="row" style="margin-top:10px"><label class="fld">Unit no.<input id="un" value="${g.noUnit?'':esc(g.unit||'')}" placeholder="${g.noUnit?'Not needed':'#12-01'}" autocomplete="address-line2" aria-required="${g.noUnit?'false':'true'}" aria-describedby="unHint" ${g.noUnit?'disabled':''}></label><label class="fld">Postal code<input id="pc" value="${esc(g.postal)}" inputmode="numeric" maxlength="6" autocomplete="postal-code" placeholder="079903" aria-describedby="pcHint"></label></div><label class="nounit"><input type="checkbox" id="nu" ${g.noUnit?'checked':''}><span>My address has no unit number, e.g. a landed house</span></label><p class="mut" id="unHint" style="margin:4px 0 0;font-size:13px;font-style:italic">${g.noUnit?'No unit number. Please make sure your house number is in the address.':'Flats and condos need a unit number, e.g. #12-01, so your parcel reaches you.'}</p><p class="mut" id="pcHint" aria-live="polite" style="margin:6px 0 0;font-size:13px;font-style:italic">Type your postal code and we'll fill in the street.</p>
   <label class="fld" style="margin-top:10px">Delivery notes <span class="mut" style="font-weight:400">(optional)</span><input id="dn" value="${esc(g.dnote||'')}" maxlength="200" placeholder="e.g. leave with the guardhouse"></label>
   ${g.gift?`<label class="fld" style="margin-top:10px">Gift note <span class="mut" style="font-weight:400">(optional, printed on a card in the parcel)</span><textarea id="gn" rows="3" maxlength="200" placeholder="e.g. Happy birthday, Mei! Love, Auntie Grace" aria-describedby="gnC">${esc(g.gnote||'')}</textarea></label><p class="mut" id="gnC" style="margin:4px 0 0;font-size:13px;text-align:right">${(g.gnote||'').length}/200</p>
   <label class="fld" style="margin-top:6px">From<input id="gfr" value="${esc(g.gfrom||'')}" maxlength="60" autocapitalize="words" placeholder="Your name, as it should appear on the card"></label>`:''}
   ${u&&!guest&&!g.gift?`<label class="tog" style="margin:12px 0 0"><input type="checkbox" id="svA" ${g.saveAddr?'checked':''}><span>Save this address for next time</span></label>`:''}
   ${bm&&rwR().on?`<h2 class="rvh" style="margin:22px 0 8px">Rewards and codes</h2><div class="rwbox" id="rwBox">${rwInner(t)}</div>`:''}
   <h2 class="rvh" style="margin:22px 0 8px">Order summary</h2><div class="sumtab" id="sumtab">${sumRows(t)}</div>
   <div class="deal" style="margin-top:12px">${I('lock')} Pay securely by card or PayNow with Stripe. We email your receipt and start printing straight away.</div>
   <label class="chk"><input type="checkbox" id="cs" ${g.consent?'checked':''}><span>I agree that Snavvo uses my photos and details to make, deliver and support my order, as set out in the <a href="/privacy" target="_blank" rel="noopener">Privacy policy</a>.</span></label>
   <label class="chk"><input type="checkbox" id="mk" ${g.mkt?'checked':''}><span>Email me Snavvo offers and rewards news. <span class="mut">Optional. You can stop any time.</span></span></label>
   ${guest&&!u?`<p class="mut" style="margin:12px 0 0;font-size:14px">No account needed. Already have one? <button class="lnk" id="gLogin">Sign in</button> to use your saved address.</p>`:''}${needLogin?`<div class="deal" style="margin-top:14px">${I('lock')} Sign in or create a free account to pay. Your keepsakes stay in your cart.</div>`:''}<p class="err" id="ferr"></p>`;
   foot=`<div class="tot"><span class="mut">Total</span><b>${money(t.total)}</b></div>${needLogin?`<button class="btn p" id="gLogin">${I('lock')}Sign in to pay</button>`:`<button class="btn p paybtn" id="gNext" ${g.cart.length&&(!bm||t.pcs>=B.size)?'':'disabled'}>${I('lock')}<span><b>Pay ${money(t.total)}</b><small>Card or PayNow · secured by Stripe</small></span></button>`}`;
  }else{
  body+=`<h3 style="margin:22px 0 8px">Your details</h3><p class="mut" style="margin:-4px 0 10px">So we can call you when it's ready.</p><div class="row"><label class="fld">Name<input id="nm" value="${esc(g.name)}" autocomplete="given-name" autocapitalize="words" enterkeyhint="next" placeholder="Your name"></label><label class="fld">Mobile<input id="mb" type="tel" value="${esc(g.phone)}" inputmode="tel" autocomplete="tel" enterkeyhint="done" placeholder="8123 4567"></label></div>
  ${isStation(ev)?`<div class="deal got" style="margin-top:18px">${I('heart')} These keepsakes are complimentary${ev.client?', courtesy of '+esc(ev.client):''}.</div>`:`<h3 style="margin:20px 0 10px">How would you like to pay?</h3><div class="paycards">${modes.map(m=>`<button class="pay" data-pay="${m}" aria-pressed="${t.pay===m}"><span class="ic">${I(m==='booth'?'money':'tag')}</span><span><b>${m==='booth'?'Pay at the booth':'Prepaid by organiser'}</b><small>${m==='booth'?'Cash or PayNow when your number is called':'Enter your event claim code'}</small></span><span class="rd"></span></button>`).join('')}</div>`}
  ${t.pay==='prepaid'?`<label class="fld" style="margin-top:12px">Claim code<input id="cc" value="${esc(g.code)}" autocapitalize="characters" placeholder="From your invitation"></label><p class="mut">Covers up to ${ev.quota} piece${ev.quota>1?'s':''} per guest.</p>`:''}
  ${consentBlock(ev)}<p class="err" id="ferr"></p>`;
  foot=`<div class="tot"><span class="mut">Total</span><b>${totL(t)}</b></div><button class="btn p" id="gNext" ${g.cart.length?'':'disabled'}>${I('check')}Place order</button>`}}
 ph.innerHTML=head+`<div class="gbody ${g.dir}">${body}</div><div class="gfoot">${foot}</div>`;
 const bk=$('#gBack');if(bk)bk.onclick=()=>{if(bm){if(g.step==='bundle'){saveCart();navTo('shop');return}g.queue=[];g.replace=null;g.img=null;return step('bundle','back')}const i=STEPS.indexOf(g.step);if(i===0&&document.body.classList.contains('fromsite')){location.hash=document.body.classList.contains('online')?'shop':'home';return}if(g.step==='photo'&&!g.img&&document.body.classList.contains('online')&&!g.cart.length){navTo('shop');return}if(g.step==='photo'&&g.img){g.img=null;return renderGuest()}if(g.step==='review')return step('item','back');step(i<=0?'welcome':STEPS[i-1],'back')};
 const nx=$('#gNext');
 if(g.step==='welcome'){nx.onclick=()=>step('item');const my=$('#myo');if(my)my.onclick=()=>step('mine')}
 const my2=$('#myo2');if(my2)my2.onclick=()=>step('mine');
 if(g.step==='item'){$$('.prod').forEach(b=>b.onclick=()=>{buzz(12);g.prod=b.dataset.p;$$('.prod').forEach(x=>x.setAttribute('aria-pressed',x===b));nx.disabled=false;clearTimeout(g._a);g._a=setTimeout(()=>step('photo'),380)});nx.onclick=()=>step('photo')}
 if(g.step==='bundle'){const full=g.cart.length>=B.size,addOne=()=>{g.lastSlot=null;step('photo')};
  nx.onclick=()=>full?step('review'):addOne();$$('[data-add]').forEach(b=>b.onclick=addOne);
  $$('[data-addx]').forEach(b=>b.onclick=()=>moreSheet(addOne));
  $('#bChange').onclick=()=>{saveCart();navTo('shop')};
  const mu=$('#multi');if(mu)mu.onchange=e=>queueFiles(e.target.files);
  $$('[data-ed]').forEach(b=>b.onclick=()=>slotSheet(+b.dataset.ed));
  $$('[data-dup]').forEach(b=>b.onclick=()=>dupSlot(+b.dataset.dup));
  $$('[data-up]').forEach(b=>b.onclick=()=>{g.bundle=b.dataset.up;saveCart();buzz([20,40,20]);toast(`Upgraded to ${BUN(g.bundle).name}`,'spark');g.dir='';renderGuest()});
  $$('[data-rm]').forEach(b=>b.onclick=()=>{g.cart.splice(+b.dataset.rm,1);g.lastSlot=null;saveCart();g.dir='';renderGuest()});
  $$('[data-sw]').forEach(b=>b.onclick=()=>{g.bundle=b.dataset.sw;saveCart();g.dir='';renderGuest();toast('Switched to '+BUN(g.bundle).name,'tag')})}
 if(bm&&(g.step==='bundle'||g.step==='photo')){$$('[data-bpp]').forEach(b=>b.onclick=()=>{buzz(12);g.prod=b.dataset.bpp;g.dir='';renderGuest()})}
 if(g.step==='photo'){const f=$('#file');if(f)f.onchange=e=>{const fl=e.target.files;if(bm&&fl&&fl.length>1)return queueFiles(fl);load(fl[0])};if(g.img)buildEditor();nx.onclick=addToCart;
  const sk=$('#gSkip');if(sk)sk.onclick=()=>{g.img=null;if(g.queue&&g.queue.length)load(g.queue.shift());else step('bundle')}}
 if(g.step==='review'){$$('[data-dq]').forEach(b=>b.onclick=()=>{const c=g.cart[+b.dataset.dq];c.qty--;if(!c.qty)g.cart.splice(+b.dataset.dq,1);if(!g.cart.length)return step('item','back');renderGuest()});
  $$('[data-iq]').forEach(b=>b.onclick=()=>{const lim=guestGate()?perGuest(curEv()):0;if(lim&&totals().pcs>=lim){toast(`Up to ${lim} keepsake${lim>1?'s':''} per guest.`,'x');return}g.cart[+b.dataset.iq].qty++;renderGuest()});$('#more').onclick=()=>{const lim=!bm&&guestGate()?perGuest(curEv()):0;if(lim&&totals().pcs>=lim){toast(`Up to ${lim} keepsake${lim>1?'s':''} per guest. Orders are just for you.`,'x');return}step(bm?'bundle':'item','back')};$('#nm').oninput=e=>g.name=e.target.value;$('#mb').oninput=e=>g.phone=e.target.value;const csb=$('#cs');if(csb)csb.onchange=e=>g.consent=e.target.checked;const u13=$('#u13');if(u13)u13.onchange=e=>{g.u13=e.target.checked;if(!g.u13)g.guardian='';g.consent=false;renderGuest()};const gdn=$('#gdn');if(gdn)gdn.oninput=e=>g.guardian=e.target.value;const mkb=$('#mk');if(mkb)mkb.onchange=e=>g.mkt=e.target.checked;
  const cc=$('#cc');if(cc)cc.oninput=e=>g.code=e.target.value;$$('[data-pay]').forEach(b=>b.onclick=()=>{g.pay=b.dataset.pay;g.dir='';renderGuest()});
  $$('[data-ful]').forEach(b=>b.onclick=()=>{g.ful=b.dataset.ful;g.dir='';renderGuest()});const ad=$('#ad');if(ad)ad.oninput=e=>{g.addr=e.target.value;g.addrAuto=false};const pcI=$('#pc');if(pcI)pcI.oninput=async e=>{g.postal=e.target.value.replace(/\D/g,'').slice(0,6);if(g.postal.length===6&&(!g.addr||g.addrAuto)){const hint=$('#pcHint'),pc=g.postal;if(hint)hint.textContent='Looking up your address…';const a=await postalLookup(pc);if(pc!==g.postal)return;if(a){g.addr=a;g.addrAuto=true;const ai=$('#ad');if(ai)ai.value=a;if(hint)hint.textContent=g.noUnit?'Found it. Check your house number is in the address.':'Found it. Now add your unit number.'}else if(hint)hint.textContent="We couldn't find that postal code. Please type your address."}};const un=$('#un');if(un){un.oninput=e=>g.unit=e.target.value;un.onblur=e=>{const v=unitFix(e.target.value);if(v!==e.target.value){e.target.value=v;g.unit=v}}}const nu=$('#nu');if(nu)nu.onchange=e=>{g.noUnit=e.target.checked;if(g.noUnit)g.unit='';saveCart();renderGuest();const n2=$('#nu');if(n2)n2.focus()};const dn=$('#dn');if(dn)dn.oninput=e=>g.dnote=e.target.value;const sv=$('#svA');if(sv)sv.onchange=e=>g.saveAddr=e.target.checked;const emI=$('#em');if(emI)emI.oninput=e=>g.email=e.target.value;$$('input[name=ship]').forEach(r=>r.onchange=()=>{g.ship=r.value;saveCart();renderGuest()});wireNfc();const gf=$('#gf');if(gf)gf.onchange=e=>{const on=e.target.checked,cur={name:g.name,phone:g.phone,addr:g.addr,unit:g.unit,noUnit:!!g.noUnit,postal:g.postal,dnote:g.dnote};
   if(on){g.selfAddr=cur;Object.assign(g,g.giftAddr||{name:'',phone:'',addr:'',unit:'',noUnit:false,postal:'',dnote:''});if(!g.gfrom){const pf=CLOUD&&CLOUD.profile;g.gfrom=(g.selfAddr.name||(pf&&pf.full_name)||'').split(' ')[0]||''}}
   else{g.giftAddr=cur;Object.assign(g,g.selfAddr||{})}g.gift=on;g.addrAuto=false;saveCart();renderGuest();const f=$(on?'#nm':'#gf');if(f)f.focus()};
  const gn=$('#gn');if(gn)gn.oninput=e=>{g.gnote=e.target.value.slice(0,200);const c=$('#gnC');if(c)c.textContent=g.gnote.length+'/200'};const gfr=$('#gfr');if(gfr)gfr.oninput=e=>g.gfrom=e.target.value;const mf=$('#moreFree');if(mf)mf.onclick=()=>step('bundle','back');
  const gl=$('#gLogin');if(gl)gl.onclick=()=>{saveCart();navTo('login')};if(nx)nx.onclick=place;
  if(bm){rwWire();['#mb','#pc','#un','#em'].forEach(sel=>{const f=$(sel);if(f)f.addEventListener('change',()=>rwRefresh())});rwRefresh()}}
 g.dir=''}
function renderDone(){const od=S.orders.find(x=>x.id===g.done),ph=$('#phone');if(!od){resetGuest();return renderGuest()}
 if(od.fulfil){cartClear();const steps=['new','printing','ready','collected'],idx=steps.indexOf(od.status),del=od.fulfil.method==='delivery';
  ph.innerHTML=`<div class="gbody" style="padding-top:20px"><div style="text-align:center"><span class="chip st-ready">${I('check')}Order placed</span></div>
  <div class="ticket"><div class="ref">Your order</div><div class="qno" style="font-size:44px">${esc(od.ref)}</div><div class="ref">${esc(od.name)} · ${pcsCount(od)} keepsake${pcsCount(od)>1?'s':''} · ${money(od.total)}</div></div>
  <div class="track">${['Received','Printing',del?'Packed':'Ready',del?'Shipped':'Collected'].map((l,i)=>`<div class="${i<=idx?'on':''} ${i===idx?'now':''}"><span class="dot">${i<=idx?I('check'):''}</span>${l}</div>`).join('')}</div>
  <p style="text-align:center;margin:14px 6px">${od.paid?'Payment received. ':`We will email PayNow details for <b>${money(od.total)}</b>${od.email?` to <b>${esc(od.email)}</b>`:''}. `}${del?'We deliver once it is printed.':'We message you when it is ready to collect.'}</p>${od.gst?`<p class="mut" style="text-align:center;margin:0 6px 10px;font-size:13px">Total ${money(od.total)}${+od.delivery_fee?` incl. ${money(od.delivery_fee)} delivery`:' with free delivery'} · includes GST ${money(od.gst)}</p>`:''}
  <div style="display:grid;gap:10px;margin-top:8px"><a class="btn" href="/account">${I('cart')}See my orders</a><a class="btn ghost" href="/shop">Keep shopping</a></div></div>`;return}
 const steps=['new','printing','ready','collected'],idx=steps.indexOf(od.status);
 const rd=od.status==='ready';if(g.lastSt&&g.lastSt!==od.status&&rd)readyAlert(od);g.lastSt=od.status;
 ph.innerHTML=`<div class="gbody" style="padding-top:20px">${rd?`<div class="readyhd">${I('check')}<b>Ready for pickup!</b><span>Come to the booth and show this screen</span></div>`:`<div style="text-align:center"><span class="chip st-ready">${I('check')}Order placed</span></div>`}
 <div class="ticket${rd?' ready':''}"><div class="ref">${rd?'Collect with number':'Your queue number'}</div><div class="qno">#${pad(od.no)}</div><div class="ref">${esc(od.name)} · ${pcsCount(od)} keepsake${pcsCount(od)>1?'s':''}</div><hr><div class="ref">Order ${esc(od.ref)}</div></div>
 ${(()=>{const x=photoExpiry(od);return x?`<p class="keepnote" style="justify-content:center;margin:4px 0 10px">${I('lock')}<span>Your photo is deleted automatically on ${fmtDay(x)}.</span></p>`:''})()}<div class="track">${['Received','Printing','Ready','Collected'].map((l,i)=>`<div class="${i<=idx?'on':''} ${i===idx?'now':''}"><span class="dot">${i<=idx?I('check'):''}</span>${l}</div>`).join('')}</div>
 <p style="text-align:center;margin:14px 6px">${od.status==='ready'?`<b>Your keepsake${pcsCount(od)>1?'s are':' is'} ready.</b>${od.pay==='booth'&&!od.paid?` Please pay <b>${money(od.total)}</b> when you collect.`:''}`:od.status==='collected'?'Collected. Enjoy your keepsake!':od.pay==='booth'&&!od.paid?`Please pay <b>${money(od.total)}</b> at the booth when we call <b>#${pad(od.no)}</b>.`:'We will call your number when it is ready. This screen updates by itself.'}</p>${['new','printing'].includes(od.status)?`<p class="waitln" id="gWait" aria-live="polite">${I('clock')}<span>Working out your wait…</span></p>`:''}</div>
 ${(()=>{const evd=evOf(od.event),blocked=!g.staff&&!isKiosk()&&guestGate()&&(od.status==='new'||od.status==='printing');return `<div class="gfoot">${g.staff||isKiosk()?'':`<button class="btn" id="tomine" style="flex:none">${I('cart')}My orders</button>`}${blocked?`<p class="mut" style="margin:0;font-size:13px;align-self:center">Each guest has one order at a time. You can order again once this one is ready.</p>`:`<button class="btn p" id="again">${I(g.staff?'camera':'plus')}${g.staff?'Next photo':isKiosk()?'Done, next guest':'Start a new order'}</button>`}</div>`})()}`;
 const ag=$('#again');if(ag)ag.onclick=()=>{if(isKiosk()&&CLOUD.newGuest)CLOUD.newGuest();resetGuest();step(isKiosk()?'welcome':'item')};const tm=$('#tomine');if(tm)tm.onclick=()=>step('mine','back');updWait(od)}
// Guest phone: queue position and wait estimate, refreshed every 20 s while the order is being made.
async function updWait(od){clearTimeout(updWait.t);const el=$('#gWait');if(!el||!['new','printing'].includes(od.status))return;const q=await queueAhead(od);const e2=$('#gWait');if(!e2)return;
 if(q){e2.innerHTML=`${I('clock')}<span><b>${waitTxt(q.ahead?q.mins:0)}</b>${q.ahead?` · ${q.ahead} order${q.ahead>1?'s':''} ahead of you`:' · your order is being made'}</span>`}else e2.hidden=true;
 updWait.t=setTimeout(()=>{if(g.step==='done'&&g.done===od.id)updWait(od)},20000)}
function readyAlert(od){buzz([220,90,220,90,420]);try{const A=window.AudioContext||window.webkitAudioContext;if(A){const c=readyAlert.c||(readyAlert.c=new A()),t=c.currentTime;[784,1047,1319].forEach((f,i)=>{const o=c.createOscillator(),gn=c.createGain();o.frequency.value=f;o.type='sine';gn.gain.setValueAtTime(0,t+i*.16);gn.gain.linearRampToValueAtTime(.25,t+i*.16+.02);gn.gain.exponentialRampToValueAtTime(.001,t+i*.16+.5);o.connect(gn).connect(c.destination);o.start(t+i*.16);o.stop(t+i*.16+.55)})}}catch(e){}
 toast(`#${pad(od.no)} is ready for pickup!`,'heart');const T=document.title;let k=0;clearInterval(readyAlert.f);readyAlert.f=setInterval(()=>{document.title=k++%2?T:`Ready! #${pad(od.no)}`;if(k>12){clearInterval(readyAlert.f);document.title=T}},900)}
document.addEventListener('pointerdown',()=>{try{const A=window.AudioContext||window.webkitAudioContext;if(A&&!readyAlert.c){readyAlert.c=new A()}if(readyAlert.c&&readyAlert.c.state==='suspended')readyAlert.c.resume()}catch(e){}},{once:false,passive:true});
function renderMine(){const ph=$('#phone'),ids=MINE.get(),list=S.orders.filter(o=>ids.includes(o.id)).sort((a,b)=>b.t-a.t);
 ph.innerHTML=`<div class="ghead"><button class="ibtn" id="gBack" aria-label="Back">${I('left')}</button><b style="flex:1">My orders</b></div><div class="gbody ${g.dir}">
 <h1 class="gt">Your keepsakes</h1><p class="gs">${I('lock')} Private to you. Only orders placed on this phone, or found with both the order number and your mobile, appear here.</p>
 <div class="mine">${list.length?list.map(o=>`<button class="mo${o.status==='ready'?' rdy':''}" data-mo="${o.id}"><div class="row" style="flex-wrap:nowrap"><span style="flex:1"><b>Queue #${pad(o.no)}</b><small class="mut" style="display:block">${esc((evOf(o.event)||{}).name||'')} · ${fmtT(o.t)}</small></span><span class="chip st-${esc(o.status)}" style="flex:none">${o.status==='ready'?'Ready for pickup':STL[o.status]}</span></div>
  <div class="ph">${pieceCodes(o).slice(0,8).map(p=>`<img src="${p.it.img||BLANK}" alt="" style="${clipStyle(SPECS[p.it.spec])}">`).join('')}</div><div class="row"><span class="mut">${esc(o.ref)} · ${pcsCount(o)} piece${pcsCount(o)>1?'s':''}</span><b style="flex:none">${o.pay==='booth'?money(o.total):PAYL[o.pay]}</b></div></button>`).join(''):`<div class="empty">${I('cart')}<span>No orders on this phone yet.</span></div>`}</div>
 <div class="panel" style="margin-top:18px;box-shadow:none"><h3>Find an order</h3><p class="mut" style="margin:4px 0 10px">Ordered on another phone? Enter both details from your ticket.</p>
 <label class="fld">Order number<input id="fRef" placeholder="e.g. HQ-E01-007" autocapitalize="characters"></label><label class="fld" style="margin-top:10px">Mobile used<input id="fMob" type="tel" inputmode="tel" placeholder="8123 4567"></label><p class="err" id="fErr"></p><button class="btn block" id="fGo">${I('search')}Find my order</button></div></div>
 <div class="gfoot"><button class="btn p" id="again">${I('plus')}Start a new order</button></div>`;
 $('#gBack').onclick=()=>step(g.cart.length?'review':'item','back');$('#again').onclick=()=>{resetGuest();step('item')};
 $$('[data-mo]').forEach(b=>b.onclick=()=>{g.done=b.dataset.mo;step('done')});
 $('#fGo').onclick=()=>{const r=$('#fRef').value.trim().toUpperCase(),m=$('#fMob').value.replace(/\D/g,'').slice(-8),o=S.orders.find(x=>x.ref.toUpperCase()===r&&m.length>=8&&x.phone.replace(/\D/g,'').slice(-8)===m);
  if(!o){$('#fErr').textContent='No order matches both details. Check the number on your ticket.';buzz(60);return}MINE.add(o.id);toast('Order added to this phone','check');renderMine()};g.dir=''}
function load(file){if(!file)return;if(file.size>40e6){toast('That photo is too large. Try a smaller one.','x');return}const url=URL.createObjectURL(file),im=new Image();im.onload=()=>{const k=Math.min(1,2400/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(url);g.orig=c;g.img=c;g.lowOk=false;g.adj={auto:false,bright:false,sharp:false};g.qa=analyse(c);fit();g.dir='';renderGuest()};im.onerror=()=>toast('That photo could not be opened. Try a JPG or PNG.','x');im.src=url}
const cover=()=>Math.max(E/g.img.width,E/g.img.height);
function fit(){g.z=cover();g.ox=E/2;g.oy=E/2}
function clamp(){g.z=Math.max(g.z,cover());const mx=(g.img.width*g.z-E)/2,my=(g.img.height*g.z-E)/2;g.ox=Math.min(E/2+mx,Math.max(E/2-mx,g.ox));g.oy=Math.min(E/2+my,Math.max(E/2-my,g.oy))}
function buildEditor(){edc=$('#edc');const dpr=window.devicePixelRatio||1;edc.width=E*dpr;edc.height=E*dpr;$('#zoom').value=(g.z/cover()).toFixed(2);draw();
 const ed=$('#ed'),pts=new Map();let last=null;const sc=()=>E/ed.clientWidth;
 ed.onpointerdown=e=>{if(e.target.closest('.edbar'))return;ed.setPointerCapture(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY]);last=null};
 ed.onpointermove=e=>{if(!pts.has(e.pointerId))return;const p=pts.get(e.pointerId);if(pts.size===1){g.ox+=(e.clientX-p[0])*sc();g.oy+=(e.clientY-p[1])*sc()}
  pts.set(e.pointerId,[e.clientX,e.clientY]);if(pts.size===2){const [a,b]=[...pts.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(last)zoomBy(d/last);last=d}clamp();draw()};
 ed.onpointerup=ed.onpointercancel=e=>{pts.delete(e.pointerId);last=null};
 ed.onwheel=e=>{e.preventDefault();zoomBy(e.deltaY<0?1.06:1/1.06);clamp();draw()};
 $('#zoom').oninput=e=>{g.z=cover()*+e.target.value;clamp();draw()};$('#zi').onclick=()=>{zoomBy(1.15);clamp();draw()};$('#zo').onclick=()=>{zoomBy(1/1.15);clamp();draw()};
 $('#rot').onclick=()=>{const c=document.createElement('canvas'),s=g.orig||g.img;c.width=s.height;c.height=s.width;const x=c.getContext('2d');x.translate(c.width/2,c.height/2);x.rotate(Math.PI/2);x.drawImage(s,-s.width/2,-s.height/2);g.orig=c;g.img=processImg(c,g.adj||{});fit();draw();$('#zoom').value=1};
 $('#chg').onclick=()=>{g.img=null;renderGuest()};
 renderQA();renderLooks();bannerCtl();const dc=$('#deco');if(dc)dc.onclick=()=>openDesigner({design:gDesign(),specKey:PROD(g.prod).spec,lockSpec:true,title:'Decorate your keepsake',saveLabel:'Done',bg:(x,W)=>{drawPhoto(x,W/E)},onSave:dd=>{g.design=dd||{...blankDesign()};draw();bannerCtl()}})}
// ===== photo quality: analyse + enhance =====
function analyse(src){const k=Math.min(1,480/Math.max(src.width,src.height)),W=Math.max(8,Math.round(src.width*k)),H=Math.max(8,Math.round(src.height*k)),c=document.createElement('canvas');c.width=W;c.height=H;
 const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(src,0,0,W,H);const a=x.getImageData(0,0,W,H).data,L=new Float32Array(W*H);let sum=0,hi=0,lo=0;
 for(let i=0,p=0;i<a.length;i+=4,p++){const l=(.2126*a[i]+.7152*a[i+1]+.0722*a[i+2])/255;L[p]=l;sum+=l;if(l>.97)hi++;if(l<.04)lo++}
 const n=W*H,mean=sum/n;let ls=0,lq=0,m=0;for(let y=1;y<H-1;y++)for(let xx=1;xx<W-1;xx++){const p=y*W+xx,v=(4*L[p]-L[p-1]-L[p+1]-L[p-W]-L[p+W])*255;ls+=v;lq+=v*v;m++}
 const lap=lq/m-(ls/m)**2;return {mean,hi:hi/n,lo:lo/n,sharp:lap}}
function lightState(q){if(q.mean<.3||q.lo>.35)return ['warn','Looks dark','Tap Brighten or Auto-enhance'];if(q.mean>.78||q.hi>.25)return ['warn','Looks washed out','Tap Auto-enhance to balance it'];return ['ok','Good lighting','']}
function sharpState(q){if(q.sharp<40)return ['warn','May be out of focus','If faces look blurry, try another photo or tap Sharpen'];if(q.sharp<110)return ['mid','Slightly soft','Sharpen can help'];return ['ok','Sharp','']}
// Photo filters (looks) and brightness/contrast. Applied to the photo itself, so the editor, the preview, the cart
// thumbnail and the print file all show exactly the same thing. The untouched original stays in g.orig for Reset.
const LOOKS=[['none','Original'],['bw','Black & white'],['sepia','Vintage'],['warm','Warm'],['cool','Cool'],['vivid','Vivid'],['soft','Soft']];
const hasLook=a=>!!a&&((a.look&&a.look!=='none')||+a.br||+a.ct);
function lookPx(r,g2,b,look){if(look==='bw'){const l=.2126*r+.7152*g2+.0722*b,v=(l-128)*1.08+128;return [v,v,v]}
 if(look==='sepia'){const sr=.393*r+.769*g2+.189*b,sg=.349*r+.686*g2+.168*b,sb=.272*r+.534*g2+.131*b,m=.85;return [r+(sr-r)*m,g2+(sg-g2)*m,b+(sb-b)*m]}
 if(look==='warm')return [r*1.08+6,g2*1.02+2,b*.88];
 if(look==='cool')return [r*.9,g2*.99+2,b*1.08+8];
 if(look==='vivid'){const l=.2126*r+.7152*g2+.0722*b,k=1.35,c=x=>(l+(x-l)*k-128)*1.08+128;return [c(r),c(g2),c(b)]}
 if(look==='soft'){const l=.2126*r+.7152*g2+.0722*b,c=x=>(l+(x-l)*.82)*.86+24;return [c(r),c(g2),c(b)]}
 return [r,g2,b]}
function processImg(src,adj){if(!adj.auto&&!adj.bright&&!adj.sharp&&!hasLook(adj))return src;const W=src.width,H=src.height,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(src,0,0);
 const D=x.getImageData(0,0,W,H),a=D.data;let lo=0,hi=255,gam=1,sat=1;
 if(adj.auto){const hist=new Uint32Array(256);for(let i=0;i<a.length;i+=16)hist[(.2126*a[i]+.7152*a[i+1]+.0722*a[i+2])|0]++;const tot=hist.reduce((s,v)=>s+v,0);let acc=0;
  for(let v=0;v<256;v++){acc+=hist[v];if(acc>tot*.01){lo=v;break}}acc=0;for(let v=255;v>=0;v--){acc+=hist[v];if(acc>tot*.01){hi=v;break}}if(hi-lo<40){lo=0;hi=255}
  let ms=0;for(let v=0;v<256;v++)ms+=hist[v]*Math.min(1,Math.max(0,(v-lo)/(hi-lo)));const mn=Math.max(.05,ms/tot);gam=Math.min(1.5,Math.max(.6,Math.log(.5)/Math.log(mn)));sat=1.1}
 if(adj.bright)gam*=.75;
 const lut=new Uint8ClampedArray(256);for(let v=0;v<256;v++){const t=Math.min(1,Math.max(0,(v-lo)/(hi-lo)));lut[v]=255*Math.pow(t,gam)}
 const look=adj.look&&adj.look!=='none'?adj.look:'',bo=(+adj.br||0)*1.4,cf=1+(+adj.ct||0)/100,tone=bo||cf!==1;
 for(let i=0;i<a.length;i+=4){let r=lut[a[i]],g2=lut[a[i+1]],b=lut[a[i+2]];if(sat!==1){const l=.2126*r+.7152*g2+.0722*b;r=l+(r-l)*sat;g2=l+(g2-l)*sat;b=l+(b-l)*sat}
  if(look)[r,g2,b]=lookPx(r,g2,b,look);if(tone){r=(r-128)*cf+128+bo;g2=(g2-128)*cf+128+bo;b=(b-128)*cf+128+bo}a[i]=r;a[i+1]=g2;a[i+2]=b}
 if(adj.sharp){const o=new Uint8ClampedArray(a),amt=.6;for(let y=1;y<H-1;y++)for(let xx=1;xx<W-1;xx++){const p=(y*W+xx)*4;for(let ch=0;ch<3;ch++){const q=p+ch,v=o[q],lap=4*v-o[q-4]-o[q+4]-o[q-W*4]-o[q+W*4];a[q]=v+amt*lap}}}
 x.putImageData(D,0,0);return c}
function updRes(){const el=$('#qRes');if(!el||!g.dpi)return;const st=g.dpi<150?'warn':g.dpi<220?'mid':'ok';el.className='qb '+st;el.querySelector('b').textContent=st==='warn'?'Low resolution':st==='mid'?'OK for print':'Print-ready';el.querySelector('small').textContent=st==='warn'?'Zoom out or use a sharper photo':''}
function renderQA(){const box=$('#qa');if(!box||!g.qa)return;const q=g.adjQa||g.qa,[ls,lt,lh]=lightState(q),[ss,stt,sh]=sharpState(q),ic=st=>I(st==='ok'?'check':'spark');
 box.innerHTML=`<div class="qrow"><div class="qb ${ls}">${ic(ls)}<span><b>${lt}</b><small>${lh}</small></span></div><div class="qb ${ss}">${ic(ss)}<span><b>${stt}</b><small>${sh}</small></span></div><div class="qb ok" id="qRes">${I('image')}<span><b>Print-ready</b><small></small></span></div></div>
 <div class="qfix">${[['auto','spark','Auto-enhance'],['bright','spark','Brighten'],['sharp','zoom','Sharpen']].map(([k,i2,l])=>`<button class="chip qt" data-adj="${k}" aria-pressed="${!!g.adj[k]}">${I(i2)}${l}</button>`).join('')}${(g.adj.auto||g.adj.bright||g.adj.sharp||hasLook(g.adj))?`<button class="chip qt" data-adj="reset">${I('rotate')}Original</button>`:''}</div>`;
 $$('[data-adj]').forEach(b=>b.onclick=()=>{buzz(10);const k=b.dataset.adj;if(k==='reset')g.adj={auto:false,bright:false,sharp:false,look:'none',br:0,ct:0};else g.adj[k]=!g.adj[k];
  b.disabled=true;setTimeout(()=>{g.img=processImg(g.orig,g.adj);g.adjQa=(g.adj.auto||g.adj.bright||g.adj.sharp||hasLook(g.adj))?analyse(g.img):null;draw();renderQA();renderLooks()},20)});updRes()}
// Filters panel: one-tap looks (small previews of this photo) plus brightness and contrast sliders.
let lookThumbs={src:null,urls:{}};
function lookThumbFor(look){if(lookThumbs.src!==g.orig){lookThumbs={src:g.orig,urls:{}}}if(lookThumbs.urls[look])return lookThumbs.urls[look];
 const o=g.orig,S2=72,c=document.createElement('canvas');c.width=c.height=S2;const k=S2/Math.min(o.width,o.height),w=o.width*k,h=o.height*k;c.getContext('2d').drawImage(o,(S2-w)/2,(S2-h)/2,w,h);
 const out=processImg(c,{look});return lookThumbs.urls[look]=out.toDataURL('image/jpeg',.8)}
let lookTimer;
function applyLooks(fast){clearTimeout(lookTimer);lookTimer=setTimeout(()=>{if(!g.orig)return;g.img=processImg(g.orig,g.adj);g.adjQa=(g.adj.auto||g.adj.bright||g.adj.sharp||hasLook(g.adj))?analyse(g.img):null;if(edc&&document.body.contains(edc))draw();renderQA()},fast?0:90)}
function renderLooks(){const box=$('#looks');if(!box||!g.orig)return;const a=g.adj||(g.adj={auto:false,bright:false,sharp:false});const cur=a.look||'none',br=+a.br||0,ct=+a.ct||0;
 box.innerHTML=`<div class="lkhd"><b>Filters</b>${hasLook(a)?`<button type="button" class="lnk" id="lkReset">${I('rotate')}Reset filters</button>`:''}</div>
 <div class="lkrow" role="group" aria-label="Photo filters">${LOOKS.map(([k,l])=>`<button type="button" class="lkb" data-look="${k}" aria-pressed="${cur===k}"><img src="${lookThumbFor(k)}" alt=""><span>${l}</span></button>`).join('')}</div>
 <div class="lksl"><label><span>Brightness</span><output id="lkBrV">${br>0?'+':''}${br}</output><input type="range" id="lkBr" min="-40" max="40" step="2" value="${br}"></label><label><span>Contrast</span><output id="lkCtV">${ct>0?'+':''}${ct}</output><input type="range" id="lkCt" min="-40" max="40" step="2" value="${ct}"></label></div>`;
 $$('#looks [data-look]').forEach(b=>b.onclick=()=>{buzz(8);a.look=b.dataset.look;$$('#looks [data-look]').forEach(x=>x.setAttribute('aria-pressed',x===b));applyLooks(true);renderLooksHead()});
 const sl=(id,key)=>{const r=$('#'+id),o=$('#'+id+'V');r.oninput=()=>{a[key]=+r.value;o.textContent=(a[key]>0?'+':'')+a[key];applyLooks(false);renderLooksHead()};r.onchange=()=>applyLooks(true)};sl('lkBr','br');sl('lkCt','ct');
 renderLooksHead()}
function renderLooksHead(){const h=$('#looks .lkhd');if(!h)return;const on=hasLook(g.adj),btn=$('#lkReset');if(on&&!btn){h.insertAdjacentHTML('beforeend',`<button type="button" class="lnk" id="lkReset">${I('rotate')}Reset filters</button>`)}else if(!on&&btn)btn.remove();
 const r=$('#lkReset');if(r)r.onclick=()=>{Object.assign(g.adj,{look:'none',br:0,ct:0});applyLooks(true);renderLooks();const f=$('#looks [data-look=none]');if(f)f.focus()}}
const BSW=['#5B3DF5','#1f3a68','#c0392b','#e2432f','#d4a017','#f06292','#2e7d32','#111111','#ffffff'];
const bText=d=>d.items.find(i=>i.kind==='text'&&(i.y>.7||i.y<.3));
function bannerCtl(){const box=$('#bctl');if(!box)return;if(!decorOK(curEv())){box.innerHTML='';return}const d=gDesign(),on=!!(d&&d.layout==='banner'),t=on&&bText(d);
 box.innerHTML=`<label class="tog" style="margin:14px 0 8px"><input type="checkbox" id="bOn" ${on?'checked':''}><b>Add a banner</b><span class="mut" style="font-weight:400">optional</span></label>
 ${on?`<div class="bpanel"><label class="fld">Banner text<input id="bTx" value="${esc(t?t.text:'')}" maxlength="40" placeholder="e.g. Birthday 2026" enterkeyhint="done"></label>
 <div class="row" style="margin-top:10px;flex-wrap:nowrap"><div class="seg" style="flex:none"><button data-bp="top" aria-pressed="${d.pos==='top'}">Top</button><button data-bp="bottom" aria-pressed="${d.pos!=='top'}">Bottom</button></div>
 <div class="bsw">${BSW.map(c=>`<button data-bc="${c}" style="background:${c}" aria-label="Banner colour ${c}" aria-pressed="${d.color===c}"></button>`).join('')}</div></div></div>`:''}`;
 $('#bOn').onchange=e=>{buzz(10);let n=JSON.parse(JSON.stringify(gDesign()||blankDesign()));
  if(e.target.checked){n.layout='banner';n.pos=n.pos||'bottom';n.bh=n.bh||.26;if(!bText(n))n.items.push({id:'bt',kind:'text',text:'',font:'Figtree',color:'#ffffff',x:.5,y:n.pos==='top'?.15:.85,size:.075,rot:0})}
  else{n.layout='none';n.items=n.items.filter(i=>!(i.kind==='text'&&(i.y>.7||i.y<.3)))}
  g.design=n;draw();bannerCtl();const tx=$('#bTx');if(tx)tx.focus()};
 if(!on)return;
 $('#bTx').oninput=e=>{const n=g.design||(g.design=JSON.parse(JSON.stringify(gDesign())));const it=bText(n);if(it)it.text=e.target.value;draw()};
 $$('[data-bp]').forEach(b=>b.onclick=()=>{const n=g.design||(g.design=JSON.parse(JSON.stringify(gDesign())));const old=n.pos;n.pos=b.dataset.bp;if(old!==n.pos)n.items.forEach(i=>{if(i.y>.7||i.y<.3)i.y=1-i.y});draw();bannerCtl()});
 $$('[data-bc]').forEach(b=>b.onclick=()=>{const n=g.design||(g.design=JSON.parse(JSON.stringify(gDesign())));n.color=b.dataset.bc;const it=bText(n);if(it)it.color=['#ffffff','#f5c542','#d4a017'].includes(n.color)?'#120e2f':'#ffffff';draw();bannerCtl()})}
function zoomBy(f){g.ox=E/2+(g.ox-E/2)*f;g.oy=E/2+(g.oy-E/2)*f;g.z*=f;const zr=$('#zoom');if(zr)zr.value=(Math.max(g.z,cover())/cover()).toFixed(2)}
function drawPhoto(ctx,k){const w=g.img.width*g.z*k,h=g.img.height*g.z*k;ctx.drawImage(g.img,g.ox*k-w/2,g.oy*k-h/2,w,h)}
// Live preview of the finished piece: only the front face shows (the rest wraps round the back),
// with a little light and shadow, and the key ring for keychains.
const PV_BACK={key:'Key ring at the top',sqm:'Magnet on the back',rdm:'Magnet on the back',bad:'Safety pin on the back',mir:'Pocket mirror on the back',bot:'Bottle opener on the back'};
const pvLabel=()=>{const sp=spNow();return `${sp.face||sp.cut||sp.print} mm front${PV_BACK[g.prod]?' · '+PV_BACK[g.prod]:''}`};
function drawKeepsakePv(){const pc=$('#pvc');if(!pc||!g.img)return;const sp=spNow(),P=112,dpr=window.devicePixelRatio||1;if(pc.width!==P*dpr){pc.width=pc.height=P*dpr;pc.style.width=pc.style.height=P+'px'}
 const x=pc.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,P,P);const face=sp.face||sp.cut||sp.print,key=g.prod==='key',F=key?P*.62:P*.8,cx=P/2,cy=key?P*.6:P/2,k=(F/face)/(E/sp.print);
 if(key){x.lineWidth=3;x.strokeStyle='#4F6096';x.beginPath();x.arc(cx,cy-F/2-9,8,0,Math.PI*2);x.stroke();x.lineWidth=2;x.beginPath();x.moveTo(cx,cy-F/2-1);x.lineTo(cx,cy-F/2-3);x.stroke()}
 x.save();x.shadowColor='rgba(20,45,120,.32)';x.shadowBlur=10;x.shadowOffsetY=4;x.beginPath();shapePath(x,sp,face,cx,cy,F/face);x.fillStyle='#FFF8EF';x.fill();x.restore();
 x.save();x.beginPath();shapePath(x,sp,face,cx,cy,F/face);x.clip();x.translate(cx-E/2*k,cy-E/2*k);drawPhoto(x,k);x.setTransform(dpr,0,0,dpr,0,0);
 try{renderDesign(x,sp,gDesign(),cx,cy,F/face*(face/sp.print)*(sp.print/face));drawArt(x,sp,cx,cy,F/face)}catch(e){}
 const gl=x.createLinearGradient(cx-F/2,cy-F/2,cx+F/2,cy+F/2);gl.addColorStop(0,'rgba(255,248,239,.38)');gl.addColorStop(.45,'rgba(255,248,239,0)');gl.addColorStop(1,'rgba(11,25,66,.12)');x.fillStyle=gl;x.fillRect(cx-F/2,cy-F/2,F,F);x.restore();
 x.beginPath();shapePath(x,sp,face,cx,cy,F/face);x.lineWidth=1.5;x.strokeStyle=g.prod==='bad'||g.prod==='mir'||g.prod==='bot'?'rgba(79,96,150,.9)':'rgba(20,45,120,.18)';x.stroke()}
function draw(){const sp=spNow(),ctx=edc.getContext('2d'),dpr=edc.width/E,s=E/sp.print;
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,E,E);drawPhoto(ctx,1);renderDesign(ctx,sp,gDesign(),E/2,E/2,s);drawArt(ctx,sp,E/2,E/2,s);
 ctx.beginPath();ctx.rect(0,0,E,E);shapePath(ctx,sp,sp.print,E/2,E/2,s);ctx.fillStyle='rgba(11,25,66,.86)';ctx.fill('evenodd');
 if(sp.face<sp.print){ctx.beginPath();shapePath(ctx,sp,sp.print,E/2,E/2,s);shapePath(ctx,sp,sp.face,E/2,E/2,s);ctx.fillStyle='rgba(255,248,239,.38)';ctx.fill('evenodd')}
 ctx.beginPath();shapePath(ctx,sp,sp.safe,E/2,E/2,s);ctx.setLineDash([7,5]);ctx.lineWidth=2.5;ctx.strokeStyle='#FFA124';ctx.stroke();ctx.setLineDash([]);
 g.dpi=(E/g.z)/(sp.print/25.4);updRes();drawKeepsakePv()}
function addToCart(){if(!g.img)return;{const d=gDesign();if(d&&!designReady(d))return ensureDesignAssets(d).then(addToCart)}if(g.dpi&&g.dpi<150&&!g.lowOk)return lowResSheet();g.lowOk=false;{const lim=!bmode()&&guestGate()?perGuest(curEv()):0;if(lim&&totals().pcs>=lim){toast(`Up to ${lim} keepsake${lim>1?'s':''} per guest.`,'x');g.img=null;return step('review')}}const sp=spNow(),O=Math.round(sp.print/25.4*300),c=document.createElement('canvas');c.width=c.height=O;
 const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,O,O);x.save();x.beginPath();shapePath(x,sp,sp.print,O/2,O/2,O/sp.print);x.clip();drawPhoto(x,O/E);x.restore();renderDesign(x,sp,gDesign(),O/2,O/2,O/sp.print);drawArt(x,sp,O/2,O/2,O/sp.print);
 buzz(20);const item={prod:g.prod,spec:PROD(g.prod).spec,qty:1,img:c.toDataURL('image/jpeg',.9)};g.img=null;
 if(bmode()&&g.replace!=null&&g.cart[g.replace]){const i=g.replace;g.cart[i]=item;g.replace=null;g.lastSlot=null;saveCart();toast(`Photo ${i+1} replaced`,'check');return step('bundle')}
 g.cart.push(item);track('photo_added',{shop:!!bmode(),n:g.cart.length,prod:g.prod});
 if(bmode()){g.lastSlot=g.cart.length-1;saveCart();if(g.queue&&g.queue.length&&g.cart.length<BUN(g.bundle).size){toast(`Photo ${g.cart.length} added`,'check');g.lastSlot=null;return load(g.queue.shift())}g.queue=[];return step('bundle')}
 toast('Added to your order','cart');step('review')}
// Free-delivery progress bar (Shop cart and checkout).
function freeBar(sub){const R=shopR(),fo=+R.freeOver||0;if(!fo)return '';const gap=Math.round((fo-sub)*100)/100,pct=Math.min(100,Math.round(sub/fo*100));
 return `<div class="freebar${gap>0?'':' ok'}">${I('truck')}<div><span>${gap>0?`Add <b>${money(gap)}</b> more for <b>free delivery</b>`:`<b>Free delivery</b> unlocked`}</span><div class="fbtrack" role="progressbar" aria-label="Progress to free delivery" aria-valuemin="0" aria-valuemax="${fo}" aria-valuenow="${Math.min(fo,sub)}" aria-valuetext="${money(Math.min(fo,sub))} of ${money(fo)}"><span style="width:${pct}%"></span></div><small>${gap>0?`Standard delivery ${money(R.deliveryFee)} · free from ${money(fo)}`:`Orders from ${money(fo)} ship free`}</small></div></div>`}
function addonLines(cart){const R=shopR(),n=p=>cart.filter(c=>c.prod===p).reduce((a,c)=>a+c.qty,0),nf=cart.filter(c=>c.prod==='key'&&c.nfc).reduce((a,c)=>a+c.qty,0),out=[];
 if(n('key'))out.push(`${n('key')} keychain${n('key')>1?'s':''} × ${money(R.addonPiece)}`);if(n('bot'))out.push(`${n('bot')} bottle opener${n('bot')>1?'s':''} × ${money(R.addonPiece)}`);if(nf)out.push(`${nf} NFC chip${nf>1?'s':''} × ${money(R.nfcFee)}`);return out.join(' · ')}
// NFC chips: any keychain in the cart can have one (+S$10). The link it opens can be given now or sent later on WhatsApp.
function nfcBlock(){const keys=g.cart.map((c,i)=>[c,i]).filter(([c])=>c.prod==='key');if(!keys.length)return '';const R=shopR();
 return `<div class="nfcbox"><h3>${I('spark')}NFC chip for your keychain${keys.length>1?'s':''} <span class="mut" style="font-weight:600">+${money(R.nfcFee)} each</span></h3><p class="mut">Tap the keychain with a phone and it opens a link you choose, like a Google Photos album of the trip.</p>
 ${keys.length>1?`<div class="nfcall"><label class="tog"><input type="checkbox" id="nfcAll" ${keys.every(([c])=>c.nfc)?'checked':''}><span><b>Add NFC to all ${keys.length} keychains</b> <span class="mut">+${money(R.nfcFee*keys.length)}</span></span></label></div>`:''}
 ${keys.map(([c,i],k)=>`<div class="nfcrow"><img src="${c.img||BLANK}" alt="" style="${clipStyle(SPECS[c.spec])}"><div><label class="tog"><input type="checkbox" data-nfc="${i}" ${c.nfc?'checked':''}><span>Add NFC chip to keychain ${keys.length>1?k+1:''}</span></label>${c.nfc?`<label class="fld">Link it opens <span class="mut" style="font-weight:400">(optional now, or WhatsApp it to us later)</span><input type="url" data-nfu="${i}" value="${esc(c.nfcUrl||'')}" inputmode="url" autocapitalize="off" spellcheck="false" placeholder="https://photos.app.goo.gl/…"></label>`:''}</div></div>`).join('')}</div>`}
function wireNfc(){const all=$('#nfcAll');if(all)all.onchange=()=>{g.cart.forEach(c=>{if(c.prod!=='key')return;c.nfc=all.checked;if(!all.checked)delete c.nfcUrl});saveCart();renderGuest();const a=$('#nfcAll');if(a)a.focus()};
 $$('[data-nfc]').forEach(b=>b.onchange=()=>{const c=g.cart[+b.dataset.nfc];if(c){c.nfc=b.checked;if(!b.checked)delete c.nfcUrl;saveCart();renderGuest();const f=$(`[data-nfu="${b.dataset.nfc}"]`);if(f)f.focus()}});
 $$('[data-nfu]').forEach(f=>f.oninput=()=>{const c=g.cart[+f.dataset.nfu];if(c){c.nfcUrl=f.value.slice(0,300);saveCart()}})}
// Bundle keepsake picker: every keepsake by its own name. Shared by the bundle and photo steps.
function bPicker(ev,B,label,compact){const ons=PRODUCTS.filter(p=>!p.custom&&B.prods.includes(p.id)&&prodOn(ev,p));if(ons.length<2)return '';const R=shopR();
 return `<p class="blbl">${label}</p><div class="bpick${compact?' sm':''}" role="group" aria-label="${esc(label)}">${ons.map(p=>`<button class="bp" data-bpp="${p.id}" aria-pressed="${g.prod===p.id}">${shapeArt(SPECS[p.spec],compact?24:34)}<span>${esc(p.name)}</span>${ADDON_PRODS.includes(p.id)&&+R.addonPiece?`<small>+${money(R.addonPiece)}</small>`:''}</button>`).join('')}</div>`}
// Several photos picked at once: edit the first now, the rest follow one by one.
function queueFiles(list){const B=BUN(g.bundle);if(!B)return;const room=Math.max(0,B.size-g.cart.length);let fs=[...(list||[])].filter(f=>/^image\//.test(f.type)||/\.(jpe?g|png|webp|heic|heif)$/i.test(f.name));if(!fs.length)return;
 if(room&&fs.length>room){toast(`Your ${B.name} has room for ${room} more. Starting with the first ${room}.`,'image');fs=fs.slice(0,room)}
 g.queue=fs.slice(1);g.replace=null;g.lastSlot=null;g.img=null;g.step='photo';g.dir='';load(fs[0])}
// Change a finished slot: switch to another keepsake of the same shape, replace the photo, or remove it.
function slotSheet(i){const c=g.cart[i],ev=curEv(),B=BUN(g.bundle),ph=$('#phone');if(!c||!B||!ph)return;const old=$('#ups');if(old)old.remove();
 const backs=PRODUCTS.filter(p=>!p.custom&&B.prods.includes(p.id)&&prodOn(ev,p)&&p.spec===c.spec);
 const d=document.createElement('div');d.id='ups';d.className='ups';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-labelledby','upsT');
 d.innerHTML=`<div class="in"><img class="sthumb" src="${c.img||BLANK}" alt="" style="${clipStyle(SPECS[c.spec])}"><h2 id="upsT">Photo ${i+1}</h2><p class="mut">${esc(PROD(c.prod).name)}</p>
  ${backs.length>1?`<p class="blbl" style="text-align:left">Make it a</p><div class="bbacks" style="justify-content:center">${backs.map(p=>`<button class="chip qt" data-sb="${p.id}" aria-pressed="${c.prod===p.id}">${esc(p.name)}</button>`).join('')}</div>`:''}
  <button class="btn p block" id="stRep">${I('image')}Replace photo or keepsake</button><button class="btn block danger" id="stRm">${I('trash')}Remove</button><button class="btn ghost block" id="stNo">Done</button></div>`;
 ph.appendChild(d);const close=()=>d.remove();$('#stNo').onclick=close;d.onclick=e=>{if(e.target===d)close()};d.onkeydown=e=>{if(e.key==='Escape')close()};$('#stRep').focus();
 $$('#ups [data-sb]').forEach(b=>b.onclick=()=>{c.prod=b.dataset.sb;saveCart();buzz(12);close();g.dir='';renderGuest();toast(`Photo ${i+1} is now a ${PROD(c.prod).name.toLowerCase()}`,'check')});
 $('#stRep').onclick=()=>{close();g.replace=i;g.queue=[];g.prod=c.prod;g.img=null;step('photo')};
 $('#stRm').onclick=()=>{close();g.cart.splice(i,1);g.lastSlot=null;saveCart();g.dir='';renderGuest()}}
// A photo too small for its keepsake: say so before it goes in the order.
function lowResSheet(){const ph=$('#phone'),sp=spNow();if(!ph)return;const old=$('#ups');if(old)old.remove();
 const d=document.createElement('div');d.id='ups';d.className='ups';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-labelledby','upsT');
 d.innerHTML=`<div class="in"><span class="upic warn">${I('image')}</span><h2 id="upsT">This photo may print blurry</h2><p class="mut">It's small for a ${sp.face} mm keepsake, especially at this zoom. Zoom out, or choose a sharper photo for the best result.</p>
  <button class="btn p block" id="lrBack">Adjust or change photo</button><button class="btn ghost block" id="lrGo">Use it anyway</button></div>`;
 ph.appendChild(d);const close=()=>d.remove();d.onclick=e=>{if(e.target===d)close()};d.onkeydown=e=>{if(e.key==='Escape')close()};$('#lrBack').focus();
 $('#lrBack').onclick=close;$('#lrGo').onclick=()=>{close();g.lowOk=true;addToCart()}}
// Bundle: copy a finished photo into the next slot. Past the bundle size it becomes an extra piece.
function dupSlot(i){const b=BUN(g.bundle),c=g.cart[i];if(!b||!c)return;const go=()=>{buzz(15);g.cart.push({...c});g.lastSlot=i;saveCart();g.dir='';renderGuest();const sl=$$('.slot.on')[g.cart.length-1];if(sl&&sl.animate)sl.animate([{transform:'scale(.7)'},{transform:'scale(1.06)'},{transform:'none'}],{duration:350})};
 if(g.cart.length>=b.size)return moreSheet(go,c.prod);go()}
// Going past the bundle: offer the bigger bundle (saves money) or one extra at the bundle's per-piece price.
// Asked once per order; after "Just add one" extras are added straight away, with a tip in the builder.
function moreSheet(then,pid){const b=BUN(g.bundle),ph=$('#phone');if(!b||!ph)return;const prods=g.cart.map(c=>c.prod),q=bundleQuote(g.bundle,prods),add=pid||g.prod,q1=bundleQuote(g.bundle,[...prods,add]),up=q.next;
 if(g.moreOk||!up)return then();const old=$('#ups');if(old)old.remove();
 const d=document.createElement('div');d.id='ups';d.className='ups';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-labelledby','upsT');
 const save=Math.round(((q.total/Math.max(1,q.n))*up.size-up.price)*100)/100;
 d.innerHTML=`<div class="in"><span class="upic">${I('spark')}</span><h2 id="upsT">Want more keepsakes?</h2><p class="mut">Your ${esc(b.name)} is full. Go bigger and save, or just add one.</p>
  <button class="upc pick" id="upYes"><div><b>Upgrade to ${esc(up.name)}</b><span>${up.size} keepsakes · ${eachL(up)} each${save>0?` · save ${money(save)}`:''}${up.price>q.total?` · ${money(up.price-q.total)} more than now`:''}</span></div><em>${money(up.price)}</em></button>
  <button class="upc pick alt" id="upOne"><div><b>Just add one more</b><span>${q1.n} keepsakes · ${money(q1.total)} in total</span></div><em>${addLabel(q1.total-q.total)}</em></button>
  <button class="btn ghost block" id="upNo">Not now</button></div>`;
 ph.appendChild(d);const close=()=>d.remove();$('#upNo').onclick=close;d.onclick=e=>{if(e.target===d)close()};d.onkeydown=e=>{if(e.key==='Escape')close()};$('#upYes').focus();
 $('#upYes').onclick=()=>{close();g.bundle=up.id;saveCart();buzz([20,40,20]);toast(`Upgraded to ${up.name}`,'spark');then()};
 $('#upOne').onclick=()=>{close();g.moreOk=true;saveCart();then()}}
function nfcBad(){return g.cart.find(c=>c.prod==='key'&&c.nfc&&c.nfcUrl&&!/^https?:\/\/[^\s]+\.[^\s]+/i.test(c.nfcUrl.trim()))}
function place(e){if(g.imgLoad){const b0=e&&e.currentTarget;return g.imgLoad.then(()=>place(b0?{currentTarget:b0}:null))}const btn=e&&e.currentTarget,ev=curEv(),t=totals(),err=(m,f)=>{buzz(60);const fe=$('#ferr');fe.textContent=m;fe.setAttribute('role','alert');fe.animate&&fe.animate([{transform:'translateX(-6px)'},{transform:'translateX(6px)'},{transform:'none'}],{duration:250});$$('.ferrIn').forEach(x=>x.remove());$$('input[aria-invalid=true]').forEach(x=>x.removeAttribute('aria-invalid'));const el=f&&$(f);if(el&&el.offsetParent){el.setAttribute('aria-invalid','true');const q=document.createElement('span');q.className='err ferrIn';q.textContent=m;const lb=el.closest('label');lb?lb.appendChild(q):el.after(q);el.focus({preventScroll:true});el.scrollIntoView({block:'center',behavior:'smooth'});el.addEventListener('input',()=>{el.removeAttribute('aria-invalid');q.remove()},{once:true})}else fe.scrollIntoView({block:'center',behavior:'smooth'})};
 if(isOnline(ev)){if(CLOUD.on&&!CLOUD.user&&!shopR().guests){saveCart();navTo('login');return}const guest=CLOUD.on&&(!CLOUD.user||CLOUD.customer.isGuest());if(!g.name.trim())return err('Please enter your name.','#nm');if(!/^[689]\d{7}$/.test(g.phone.replace(/\s/g,'')))return err('Please enter your Singapore mobile number.','#mb');if(g.addr.trim().length<5)return err('Please enter your delivery address.','#ad');if(!g.noUnit){g.unit=unitFix(g.unit);const u=$('#un');if(u)u.value=g.unit;if(!g.unit)return err('Please enter your unit number, e.g. #12-01. If your address has no unit number, tick the box below it.','#un');if(!UNIT_RE.test(g.unit))return err('Please write your unit number with # and a dash, e.g. #12-01.','#un')}if(!/^\d{6}$/.test(g.postal.trim()))return err('Please enter your 6-digit postal code.','#pc');if(guest&&!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test((g.email||'').trim()))return err('Please enter your email so we can send your receipt.','#em');
  if(bmode()&&normCode(g.promo)&&g.rwq&&g.rwq.code===normCode(g.promo)&&g.rwq.res&&g.rwq.res.error)return err(RW_ERR(g.rwq.res.error)+' Remove the code to continue.');
  if(!bmode())return err('Please choose a bundle in the Shop first.');if(t.pcs<t.bundle.size)return err(`Your ${t.bundle.name} needs ${t.bundle.size} photos. You have ${t.pcs}.`);if(nfcBad())return err('Please check the NFC link. It should start with https://, or leave it empty and WhatsApp it to us later.')}
 if(!g.name.trim()&&!g.staff)return err('Please enter your name so we can call you.','#nm');if(ev&&!isOnline(ev)&&guestGate()){const lim=perGuest(ev);if(lim&&t.pcs>lim)return err(`Up to ${lim} keepsake${lim>1?'s':''} per guest. Orders are just for you.`);const os=evOpenState(ev);if(!os.open){const last=(evWindows(ev)||[]).filter(([,b])=>b<=Date.now()).pop();if(!(last&&Date.now()-last[1]<10*6e4))return err('Ordering is closed right now.')}}
 if(!g.consent)return err(g.staff?'Please confirm the guest agreed, then tick the consent box.':'Please tick the consent box to continue.','#cs');if(g.u13&&String(g.guardian||'').trim().length<3)return err("Please add the parent or guardian's full name.",'#gdn');
 if(isStation(ev)){const left=compLeft(ev);if(!left)return err('All complimentary keepsakes for this event have been made. Thank you!');if(t.pcs>left)return err(`Only ${left} complimentary keepsake${left>1?'s are':' is'} left. Please remove ${t.pcs-left}.`);if(ev.perGuest&&t.pcs>ev.perGuest)return err(`Each guest can have up to ${ev.perGuest} keepsake${ev.perGuest>1?'s':''}.`)}
 if(t.pay==='prepaid'){if(!ev||(!(CLOUD&&CLOUD.on&&!CLOUD.me)&&g.code.trim().toUpperCase()!==String(ev.claim||'').toUpperCase()))return err('That claim code is not valid for this event.');if(t.pcs>ev.quota)return err(`This prepaid event covers ${ev.quota} piece${ev.quota>1?'s':''} per guest. Remove some or pay at the booth.`)}
 const o=outlet(),no=S.orders.filter(x=>x.outlet===S.cur&&x.event===(ev&&ev.id)).reduce((m,x)=>Math.max(m,x.no),0)+1;
 const od={id:Date.now().toString(36)+Math.random().toString(36).slice(2,5),ref:`${o.code}-${ev?ev.code:'E00'}-${pad(no)}`,no,outlet:S.cur,event:ev&&ev.id,name:g.name.trim()||'Walk-in',phone:g.phone.trim(),consent:true,consentAt:Date.now(),...(g.u13?{u13:true,guardian:String(g.guardian||'').trim().slice(0,100)}:{}),staff:!!g.staff,pay:t.pay,paid:t.pay==='prepaid'||t.pay==='comp',status:'new',t:Date.now(),
  items:g.cart.map(c=>({prod:c.prod,pname:PROD(c.prod).name,spec:c.spec,qty:c.qty,unit:t.quote?Math.round(t.quote.total/t.quote.n*100)/100:price(PROD(c.prod)),img:c.img,...(t.quote&&c.prod==='key'&&c.nfc?{nfc:true,nfcUrl:(c.nfcUrl||'').trim().slice(0,300)}:{})})),sub:t.sub,deal:t.deal,total:t.total,printed:{}};
 if(t.quote){const q=t.quote;od.bundle={id:q.tier.id,name:q.tier.name,size:q.tier.size,price:q.tier.price,chosen:q.chosen.id,extra:q.extra,each:q.each,capped:q.capped}}
 if(isOnline(ev)){od.email=(CLOUD.user&&CLOUD.user.email)||(g.email||'').trim();try{if(od.email)sessionStorage.setItem('snv_gmail',JSON.stringify(od.email))}catch(x){}od.fulfil={method:'delivery',name:g.name.trim(),phone:g.phone.trim(),address:g.addr.trim(),unit:g.noUnit?'':(g.unit||'').trim(),...(g.noUnit?{noUnit:true}:{}),postal:g.postal.trim(),notes:(g.dnote||'').trim(),ship:t.ship};od.delivery_fee=t.fee;od.gst=t.gst;od.addons=t.add;od.bundle_total=t.bundleTotal;if(normCode(g.promo))od.promo=normCode(g.promo);if(t.disc)od.discount=t.disc;od.marketing=!!g.mkt;od.marketingAt=Date.now();
  if(g.gift)od.gift={note:(g.gnote||'').trim().slice(0,200),from:(g.gfrom||'').trim().slice(0,60)}}
 if(CLOUD&&CLOUD.on){if(g.busy)return;g.busy=true;if(btn){btn.disabled=true;btn.dataset.l=btn.innerHTML;btn.textContent='Sending…'}
  (async()=>{if(isOnline(ev)&&!CLOUD.user){if(btn)btn.textContent='Starting checkout…';const ok=await CLOUD.customer.guest();if(!ok){g.busy=false;saveCart();toast('Please sign in or create a free account to pay. Your keepsakes stay in your cart.','lock');navTo('login');return false}}return true})().then(go=>go&&CLOUD.placeOrder(od,`${o.code}-${ev?ev.code:'W'}`,g.code.trim()).then(async()=>{if(!isOnline(ev))track('event_order_placed',{type:(ev&&ev.type)||'walkin',pcs:t.pcs,staff:!!g.staff});if(isOnline(ev)){if(g.saveAddr&&!od.gift&&CLOUD.customer.saveDelivery)CLOUD.customer.saveDelivery(od.fulfil).catch(()=>{});if(btn)btn.textContent='Opening secure payment…';track('checkout_started',{bundle:od.bundle&&od.bundle.id,pcs:t.pcs,total:od.total});try{const url=await CLOUD.checkout({kind:'order',orderId:od.id});if(od.promo){try{localStorage.removeItem('snv_ref')}catch(x){}}cartClear();S.orders.push(od);MINE.add(od.id);location.href=url;return}catch(x){if(x.code!=='NOT_CONFIGURED'){g.busy=false;cartClear();toast(x.message,'x');ACCT_FOCUS={mode:'unpaid',id:od.id};showSite('account');return}}}g.busy=false;finish()})).catch(x=>{g.busy=false;if(btn&&btn.isConnected){btn.disabled=false;btn.innerHTML=btn.dataset.l}err(CLOUD.errMsg(x))});return}
 finish();function finish(){
 buzz([30,60,30]);S.orders.push(od);save();if(!g.staff)MINE.add(od.id);if(CLOUD&&CLOUD.on&&!CLOUD.me&&od.event)CLOUD.pieces[od.event]=(CLOUD.pieces[od.event]||0)+pcsCount(od);g.done=od.id;g.step='done';renderGuest();const ph=$('#phone');if(ph&&ph.getBoundingClientRect().top<0)ph.scrollIntoView({block:'start'});renderCtx();confetti();
 if(document.body.classList.contains('kiosk')){clearTimeout(g._k);g._k=setTimeout(()=>{resetGuest();renderGuest()},25000)}}}
function confetti(){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;const c=$('#confetti'),x=c.getContext('2d');c.width=innerWidth;c.height=innerHeight;
 const cols=['#FFA124','#142D78','#FFA124','#FFF8EF','#142D78','#FFA124'],ps=Array.from({length:140},()=>({x:innerWidth/2+(Math.random()-.5)*200,y:innerHeight*.35,vx:(Math.random()-.5)*14,vy:-Math.random()*14-4,r:Math.random()*6+4,c:cols[Math.random()*cols.length|0],a:Math.random()*6,va:(Math.random()-.5)*.4}));
 let f=0;(function tick(){x.clearRect(0,0,c.width,c.height);ps.forEach(p=>{p.vy+=.35;p.x+=p.vx;p.y+=p.vy;p.vx*=.99;p.a+=p.va;x.save();x.translate(p.x,p.y);x.rotate(p.a);x.fillStyle=p.c;x.fillRect(-p.r/2,-p.r/4,p.r,p.r/2);x.restore()});if(++f<150)requestAnimationFrame(tick);else x.clearRect(0,0,c.width,c.height)})()}

// ===== booth =====
let sheet=null;
function activeOrders(){return S.orders.filter(o=>o.outlet===S.cur&&o.status!=='collected'&&(!$('#evOnly').checked||o.event===(curEv()&&curEv().id)))}
const kpi=(ic,label,val)=>`<div class="kpi"><span class="ic">${I(ic)}</span><div><span>${label}</span><b>${val}</b></div></div>`;
function renderBooth(){const act=activeOrders().sort((a,b)=>a.no-b.no),col=S.orders.filter(o=>o.outlet===S.cur&&o.pay==='booth'&&o.paid).reduce((s,o)=>s+o.total,0),due=act.filter(o=>o.pay==='booth'&&!o.paid).reduce((s,o)=>s+o.total,0);
 $('#bk').innerHTML=kpi('cart','Received',act.filter(o=>o.status==='new').length)+kpi('printer','Printing',act.filter(o=>o.status==='printing').length)+kpi('check','Ready to collect',act.filter(o=>o.status==='ready').length)+kpi('money','To collect at booth',money(due));
 const colDef=[['new','Received','cart'],['printing','Printing','printer'],['ready','Ready for pickup','check']];
 $('#board').innerHTML=colDef.map(([k,l,ic])=>{const list=act.filter(o=>o.status===k);return `<div class="col"><h3>${I(ic)}${l}<span class="chip">${list.length}</span></h3>${list.length?list.map(o=>`<div class="oc"><div class="top"><span class="thumbs">${o.items.slice(0,3).map(i=>`<img src="${i.img||BLANK}" alt="">`).join('')}</span><span class="qn">#${pad(o.no)}</span><span style="flex:1;font-weight:700">${esc(o.name)}</span></div>
  <div class="meta">${o.items.map(i=>`${i.qty}× ${esc(i.pname)}`).join(' · ')}<br>${o.verified===false?'<span class="chip unv" title="The automatic bot check did not run for this order (often weak Wi-Fi). Check the guest is at the booth.">Unverified</span>':o.verified===true?'<span class="chip ver" title="Passed the automatic check: placed by a real person.">Verified</span>':''}${o.pay!=='booth'?`<span class="chip">${PAYL[o.pay]}</span>`:o.paid?`<span class="chip st-ready">Paid ${money(o.total)}</span>`:`<span class="chip st-new">To collect ${money(o.total)}</span>`}</div>
  <div class="acts">${o.pay==='booth'&&!o.paid?`<button class="btn sm" data-a="paid" data-id="${o.id}">${I('money')}Paid</button>`:''}${k!=='ready'?`<button class="btn sm" data-a="ready" data-id="${o.id}">${I('check')}Ready</button>`:`<button class="btn sm p" data-a="collected" data-id="${o.id}">${I('heart')}Collected</button>`}<button class="btn sm ghost" data-a="open" data-id="${o.id}">Details</button></div></div>`).join(''):`<div class="empty" style="padding:22px 10px">${I(ic)}<span>Nothing here</span></div>`}</div>`}).join('');
 $$('#board [data-a]').forEach(b=>b.onclick=()=>act1(b.dataset.a,b.dataset.id));
 const pend=pendingPieces();
 $('#specbtns').innerHTML=Object.entries(SPECS).map(([k,sp])=>{const n=pend.filter(p=>p.it.spec===k).length;return `<button data-sheet="${k}" aria-pressed="${!!(sheet&&sheet.k===k)}" ${n?'':'disabled'}>${esc(sp.name)}<small>${n} piece${n===1?'':'s'}</small></button>`}).join('');
 $$('[data-sheet]').forEach(b=>b.onclick=()=>{sheet={k:b.dataset.sheet};renderBooth()});
 if(!sheet){const first=Object.keys(SPECS).find(k=>pend.some(p=>p.it.spec===k));if(first)sheet={k:first}}
 if(sheet)sheet.list=pend.filter(p=>p.it.spec===sheet.k);if(sheet&&!sheet.list.length)sheet=null;
 $$('[data-sheet]').forEach(b=>b.setAttribute('aria-pressed',!!(sheet&&sheet.k===b.dataset.sheet)));drawPreview();renderServe();renderStation()}
function renderStation(){const ev=curEv(),box=$('#stn');if(!box)return;if(!isStation(ev)){box.hidden=true;return}box.hidden=false;
 const os=S.orders.filter(o=>o.event===ev.id),made=os.reduce((s,o)=>s+pcsCount(o),0),printed=os.reduce((s,o)=>s+Object.keys(o.printed).length,0),comp=ev.comp||0;
 const at=t=>{if(!ev.date||!t)return null;const [h,m]=t.split(':').map(Number),d=new Date(ev.date+'T00:00');d.setHours(h,m,0,0);return d};const st=at(ev.start),en=at(ev.end),now=new Date();
 let tl='—',tsub='Set start and end times';if(st&&en){if(now<st){const m=Math.round((st-now)/6e4);tl=m>=60?`${Math.floor(m/60)}h ${m%60}m`:`${m}m`;tsub='until start'}else if(now<en){const m=Math.round((en-now)/6e4);tl=`${Math.floor(m/60)}:${pad(m%60,2)}`;tsub='time left'}else{tl='Ended';tsub=`${esc(ev.start)}–${esc(ev.end)}`}}
 const hl=st&&en&&now>st&&now<en?(en-now)/36e5:null,el=st&&now>st?Math.min(now,en||now)-st:0,pace=el>6e5?printed/(el/36e5):null,need=hl?Math.ceil(Math.max(0,comp-printed)/hl):null;
 box.innerHTML=`<div><span class="kicker">Live Station${ev.client?' · '+esc(ev.client):''}</span><div class="big">${printed} <span class="mut" style="font-size:18px">of ${comp} printed</span></div><div class="pb"><span style="width:${Math.min(100,printed/comp*100)}%"></span></div><p class="mut" style="margin:6px 0 0">${made} ordered · ${Math.max(0,comp-made)} complimentary left</p></div>
 <div><span class="mut">${tsub}</span><div class="big">${tl}</div></div><div><span class="mut">Current pace</span><div class="big">${pace?Math.round(pace):'—'}<span class="mut" style="font-size:14px"> /hr</span></div></div><div><span class="mut">Pace needed for ${comp}</span><div class="big">${need!==null?need:'—'}<span class="mut" style="font-size:14px"> /hr</span></div></div>
 <div class="acts">${ev.capture!=='guest'?`<button class="btn p" id="stCap">${I('camera')}Staff capture</button>`:''}<button class="btn" id="stZip">${I('download')}Proof pack for client (ZIP)</button></div>`;
 const sc=$('#stCap');if(sc)sc.onclick=staffCapture;$('#stZip').onclick=()=>proofPack(ev)}
setInterval(()=>{if(view==='booth')renderStation()},30000);
function pendingPieces(){const out=[];activeOrders().sort((a,b)=>a.no-b.no).forEach(o=>pieceCodes(o).forEach(p=>{if(!o.printed[p.code])out.push({...p,o})}));return out}
function act1(a,id){const o=S.orders.find(x=>x.id===id);if(!o)return;if(a==='open')return openDrawer(id);
 if(a==='paid')o.paid=true;if(a==='ready'){o.status='ready';toast(`#${pad(o.no)} is ready. The guest's screen has updated.`)}if(a==='collected'&&needDispatch(o)){toast('Shop orders are marked shipped from the order, with a dispatch photo.','x');return openDrawer(id)}if(a==='collected'){o.status='collected';o.collectedAt=Date.now();if(o.pay==='booth')o.paid=true;toast(`#${pad(o.no)} collected`,'heart')}save();renderAll()}
function drawPreview(){const c=$('#pv'),x=c.getContext('2d'),s=c.width/210;x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);$('#dl').disabled=!sheet;
 if(!sheet){$('#pvmsg').textContent='Nothing waiting to print.';x.fillStyle='#4F6096';x.font='600 16px Figtree,sans-serif';x.textAlign='center';x.fillText('Sheet preview',c.width/2,c.height/2);return}
 const sp=SPECS[sheet.k],sl=slots(sheet.k),page=sheet.list.slice(0,sl.length);
 $('#pvmsg').textContent=`${sheet.list.length} piece${sheet.list.length>1?'s':''} · ${Math.ceil(sheet.list.length/sl.length)} page${Math.ceil(sheet.list.length/sl.length)>1?'s':''} · ${sl.length} per A4`;
 sl.forEach(([cx,cy],i)=>{x.beginPath();shapePath(x,sp,sp.cut,cx*s,cy*s,s);x.strokeStyle='#DEDCDE';x.lineWidth=1;x.setLineDash([3,3]);x.stroke();x.setLineDash([]);const pc=page[i];if(!pc)return;
  if(!pc.it.img)return;const im=new Image();im.onload=()=>{const w=sp.print*s;x.save();x.beginPath();shapePath(x,sp,sp.print,cx*s,cy*s,s);x.clip();x.drawImage(im,cx*s-w/2,cy*s-w/2,w,w);x.restore()};im.src=pc.it.img})}
$('#evOnly').onchange=()=>{sheet=null;renderBooth()};
$('#dl').onclick=async()=>{if(!sheet)return;const sp=SPECS[sheet.k],sl=slots(sheet.k),J=await needLib('jspdf');if(!J){toast('PDF library did not load. Check your connection.','x');return}
 const doc=new J.jsPDF({unit:'mm',format:'a4'}),gd=$('#guides').checked,o=outlet(),sid='S'+pad(S.sheets.filter(x=>x.outlet===S.cur).length+1),log=[];
 for(let p=0;p*sl.length<sheet.list.length;p++){if(p)doc.addPage();
  sheet.list.slice(p*sl.length,(p+1)*sl.length).forEach((pc,i)=>{const [cx,cy]=sl[i],P=sp.print;
   doc.saveGraphicsState();if(sp.shape==='circle')doc.circle(cx,cy,P/2,null);else doc.roundedRect(cx-P/2,cy-P/2,P,P,sp.radius,sp.radius,null);doc.clip();doc.discardPath();if(pc.it.img)doc.addImage(pc.it.img,'JPEG',cx-P/2,cy-P/2,P,P);doc.restoreGraphicsState();
   if(gd){doc.setDrawColor(0);doc.setLineWidth(.15);if(sp.shape==='circle')doc.circle(cx,cy,sp.cut/2,'S');else{const r=sp.radius*sp.cut/sp.print;doc.roundedRect(cx-sp.cut/2,cy-sp.cut/2,sp.cut,sp.cut,r,r,'S')}}
   const ly=cy+P/2+2.6;doc.setFontSize(5.5);const w=doc.getTextWidth(pc.code)+1.4;doc.setFillColor(255,255,255);doc.rect(cx-w/2,ly-2,w,2.6,'F');doc.setTextColor(60);doc.text(pc.code,cx,ly,{align:'center'});
   log.push({code:pc.code,oid:pc.o.id,page:p+1,slot:i+1})});
  doc.setFontSize(7);doc.setTextColor(120);doc.text(`Snavvo by Custominations · ${o.name} · ${sid} · ${sp.name} · page ${p+1} · print at 100% / Actual size`,8,293)}
 const ok=await download(`${o.code}_${sid}_${sp.name.replace(/\s/g,'_')}.pdf`,doc.output('blob'));if(!ok)return;
 S.sheets.push({id:sid,outlet:S.cur,spec:sheet.k,t:Date.now(),pieces:log.map(l=>l.code)});
 log.forEach(l=>{const od=S.orders.find(x=>x.id===l.oid);od.printed[l.code]=`${sid} p${l.page} #${l.slot}`});
 S.orders.forEach(od=>{if(od.status==='new'&&pieceCodes(od).every(p=>od.printed[p.code]))od.status='printing'});save();sheet=null;renderAll()};
function renderServe(){const act=S.orders.filter(o=>o.outlet===S.cur&&o.event===(curEv()&&curEv().id));
 $('#sReady').innerHTML=act.filter(o=>o.status==='ready').map(o=>`<span>#${pad(o.no)}</span>`).join('')||'<p style="color:#BDBFCE">None yet</p>';
 $('#sMaking').innerHTML=act.filter(o=>o.status==='new'||o.status==='printing').map(o=>`<span>#${pad(o.no)}</span>`).join('')||'<p style="color:#BDBFCE">—</p>'}
$('#openServe').onclick=()=>{const ev=curEv();if(!ev||isOnline(ev)){renderServe();$('#serve').classList.add('on');return}window.open(tvUrl(ev),'_blank','noopener')};$('#closeServe').onclick=()=>$('#serve').classList.remove('on');

// ===== orders =====
function filtered(){const q=$('#q').value.trim().toLowerCase(),fe=$('#fEv').value,fs=$('#fSt').value,ft=$('#fType').value;
 return S.orders.filter(o=>o.outlet===S.cur&&(!ft||(ft==='shop')===isShopOrder(o))&&(!fe||o.event===fe)&&(!fs||o.status===fs)&&(!q||[o.ref,o.name,o.phone,...pieceCodes(o).map(p=>p.code)].join(' ').toLowerCase().includes(q))).sort((a,b)=>b.t-a.t)}
// ===== Guest photo downloads (booth owners): one at a time, or a ZIP of the ones ticked =====
const GAL={sel:new Set(),shown:60,loaded:''};
const safeName=t=>String(t||'').normalize('NFKD').replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'_').slice(0,30);
const photoName=p=>`${p.code}${p.o.name?'_'+safeName(p.o.name):''}.jpg`;
function galPieces(){const out=[];filtered().forEach(o=>{if(o.purged)return;pieceCodes(o).forEach(p=>{if(p.qtyIdx)return;out.push({...p,o})})});
 const seen=new Set();return out.filter(p=>{const k=p.o.id+':'+p.ii;if(seen.has(k))return false;seen.add(k);return true})}
function renderGallery(){const box=$('#gal');if(!box)return;const gb=$('#galPanel .galbar');if(bizPlan(S.cur)!=='pro'){if(gb)gb.style.display='none';$('#galMore').style.display='none';box.innerHTML=`<div class="deal" style="grid-column:1/-1">${I('lock')} <b>Photo downloads are part of Pro.</b> Get an Event Pass or Pro in Users and plans. <button class="btn sm" id="galUp" style="margin-left:8px">See plans</button></div>`;$('#galUp').onclick=()=>{go('users');setTimeout(()=>{const p=$('#planPanel');if(p)p.scrollIntoView({behavior:'smooth'})},100)};return}if(gb)gb.style.display='';const all=galPieces(),keys=new Set(all.map(p=>p.code));[...GAL.sel].forEach(c=>{if(!keys.has(c))GAL.sel.delete(c)});
 const list=all.slice(0,GAL.shown);
 box.innerHTML=list.length?list.map(p=>`<label class="gi${GAL.sel.has(p.code)?' on':''}"><input type="checkbox" data-gc="${esc(p.code)}" ${GAL.sel.has(p.code)?'checked':''} aria-label="Select ${esc(p.code)}"><img src="${p.it.img||BLANK}" alt="" loading="lazy" style="${clipStyle(SPECS[p.it.spec]||SPECS.r70)}"><span class="gc"><code>${esc(p.code)}</code><small>${esc(p.o.name||'')} · ${esc(p.it.pname)}${p.it.qty>1?` ×${p.it.qty}`:''}</small></span><button type="button" class="ibtn" data-gd="${esc(p.code)}" aria-label="Download ${esc(p.code)}" title="Download">${I('download')}</button></label>`).join('')
  :`<div class="empty" style="grid-column:1/-1">${I('image')}<span>No photos for these filters.</span></div>`;
 $('#galMore').style.display=all.length>GAL.shown?'':'none';$('#galMore').onclick=()=>{GAL.shown+=60;renderGallery()};
 const n=GAL.sel.size;$('#galCount').textContent=`${all.length} photo${all.length===1?'':'s'}${n?` · ${n} selected`:''}`;$('#galDl').disabled=!n;$('#galDl').lastChild.textContent=n>1?`Download ${n} as ZIP`:n?'Download photo':'Download selected';
 $('#galAll').checked=!!all.length&&n===all.length;$('#galAll').indeterminate=n>0&&n<all.length;
 $$('#gal [data-gc]').forEach(c=>c.onchange=()=>{c.checked?GAL.sel.add(c.dataset.gc):GAL.sel.delete(c.dataset.gc);renderGallery()});
 $$('#gal [data-gd]').forEach(b=>b.onclick=e=>{e.preventDefault();e.stopPropagation();const p=all.find(x=>x.code===b.dataset.gd);if(p)dlPhotos([p])});
 $('#galAll').onchange=e=>{if(e.target.checked)all.forEach(p=>GAL.sel.add(p.code));else GAL.sel.clear();renderGallery()};
 $('#galClear').onclick=()=>{GAL.sel.clear();renderGallery()};
 $('#galDl').onclick=()=>dlPhotos(all.filter(p=>GAL.sel.has(p.code)));
 if(CLOUD&&CLOUD.on){const need=[...new Set(list.filter(p=>!p.it.img).map(p=>p.o))],sig=need.map(o=>o.id).join();if(need.length&&sig!==GAL.loaded){GAL.loaded=sig;CLOUD.ensureImgs(need).then(()=>{if(view==='orders')renderGallery()}).catch(()=>{})}}}
async function dlPhotos(ps){if(!ps.length)return;const btn=$('#galDl');if(btn)btn.disabled=true;
 try{if(CLOUD&&CLOUD.on){toast('Loading photos…','download');await CLOUD.ensureImgs([...new Set(ps.map(p=>p.o))])}
  const ok=ps.filter(p=>p.it.img);if(!ok.length){toast('These photos could not be loaded. Try again in a moment.','x');return}
  const blobOf=async src=>(await fetch(src)).blob();
  if(ok.length===1){await download(photoName(ok[0]),await blobOf(ok[0].it.img));return}
  const Z=await needLib('JSZip');if(!Z){toast('ZIP library did not load. Check your connection.','x');return}
  const zip=new Z(),used=new Set();for(const p of ok){let n=photoName(p);while(used.has(n))n=n.replace(/\.jpg$/,'_2.jpg');used.add(n);zip.file(n,await blobOf(p.it.img))}
  const ev=evOf($('#fEv').value),nm=`${outlet().code}_${ev?safeName(ev.name):'photos'}_${todayStr()}.zip`;
  await download(nm,await zip.generateAsync({type:'blob'}));if(ok.length<ps.length)toast(`${ps.length-ok.length} photo${ps.length-ok.length>1?'s':''} could not be loaded and were left out.`,'x')}
 finally{if(btn&&btn.isConnected)btn.disabled=!GAL.sel.size}}
const OSEL=new Set();
function renderOrders(){const ft=$('#fType').value,evs=S.events.filter(e=>e.outlet===S.cur&&(!ft||(ft==='shop')===isOnline(e))),fe=evs.some(e=>e.id===$('#fEv').value)?$('#fEv').value:'';
 $('#fEv').innerHTML='<option value="">All events</option>'+evs.map(e=>`<option value="${esc(e.id)}"${e.id===fe?' selected':''}>${esc(e.name)}</option>`).join('');
 const list=filtered(),rev=list.reduce((s,o)=>s+o.total,0),pcs=list.reduce((s,o)=>s+pcsCount(o),0);
 $('#stats').innerHTML=kpi('cart','Orders',list.length)+kpi('heart','Pieces',pcs)+kpi('money','Revenue',money(rev))+kpi('tag','Avg per order',money(list.length?rev/list.length:0))+kpi('printer','Sheets printed',S.sheets.filter(s=>s.outlet===S.cur).length);
 $('#otab').innerHTML=list.length?list.map(o=>`<tr class="click${OSEL.has(o.id)?' sel':''}" data-o="${o.id}"><td class="ck"><input type="checkbox" data-ock="${o.id}" ${OSEL.has(o.id)?'checked':''} aria-label="Select ${esc(o.ref)}"></td><td style="white-space:nowrap"><span class="thumbs" style="vertical-align:middle;margin-right:8px">${o.items.slice(0,2).map(i=>`<img src="${i.img||BLANK}" alt="">`).join('')}</span><b>${esc(o.ref)}</b><br><span class="evtag${isShopOrder(o)?' shop':''}">${isShopOrder(o)?(o.gift?'Shop · gift':'Shop · delivery'):esc((evOf(o.event)||{}).name||'Event')+' · pickup'}</span></td><td>${fmtT(o.t)}</td><td>${esc(o.name)}</td><td>${esc(o.phone||'—')}</td><td>${o.items.map(i=>`${i.qty}× ${esc(i.pname)}`).join('<br>')}</td><td class="n">${pcsCount(o)}</td><td class="n">${o.pay!=='booth'?PAYL[o.pay]:money(o.total)}</td><td>${o.pay!=='booth'?PAYL[o.pay]:o.paid?'Paid':'Unpaid'}</td><td><span class="chip st-${o.status}">${stLabel(o)}</span></td></tr>`).join(''):`<tr><td colspan="10"><div class="empty">${I('db')}<span>No orders yet. Place one from Guest experience.</span></div></td></tr>`;
 $$('#otab tr[data-o]').forEach(r=>r.onclick=e=>{if(e.target.closest('td.ck'))return;openDrawer(r.dataset.o)});
 const ids=new Set(list.map(o=>o.id));[...OSEL].forEach(id=>{if(!ids.has(id))OSEL.delete(id)});
 $$('#otab [data-ock]').forEach(c=>c.onchange=()=>{c.checked?OSEL.add(c.dataset.ock):OSEL.delete(c.dataset.ock);renderOrders()});
 const n=OSEL.size,printable=list.filter(o=>!o.purged).length;$('#oAll').checked=!!list.length&&n===list.length;$('#oAll').indeterminate=n>0&&n<list.length;
 $('#oCount').textContent=n?`${n} of ${list.length} selected`:`Select all ${list.length}`;$('#oClear').hidden=!n;
 $('#oPdf').lastChild.textContent=n?`PDF of ${n} selected`:`PDF of all ${printable} shown`;$('#oPdf').disabled=!(n||printable);
 const delPick=list.filter(o=>OSEL.has(o.id)&&canDelPhotos(o)),od=$('#oDel');od.hidden=!(isHQ()&&delPick.length);if(!od.hidden){od.lastChild.textContent=`Delete photos (${delPick.length})`;od.onclick=async()=>{od.disabled=true;try{if(await deleteOrderPhotos(delPick)){OSEL.clear();renderOrders()}}finally{if(od.isConnected)od.disabled=false}}}
 $('#oAll').onchange=e=>{if(e.target.checked)list.forEach(o=>OSEL.add(o.id));else OSEL.clear();renderOrders()};$('#oClear').onclick=()=>{OSEL.clear();renderOrders()};
 $('#oPdf').onclick=async()=>{const b=$('#oPdf'),pick=(n?list.filter(o=>OSEL.has(o.id)):list).filter(o=>!o.purged);if(!pick.length){toast('These orders have no photos left to print.','x');return}
  if(pick.length>60)toast(`Making one PDF of ${pick.length} orders. This can take a minute.`,'printer');b.disabled=true;try{await ordersPdf(pick)}finally{if(b.isConnected)b.disabled=false}};
 const by={};list.forEach(o=>o.items.forEach(i=>{by[i.pname]=by[i.pname]||{n:0,r:0};by[i.pname].n+=i.qty;by[i.pname].r+=o.pay!=='booth'?0:i.unit*i.qty}));const mx=Math.max(1,...Object.values(by).map(v=>v.n));
 $('#byprod').innerHTML=Object.keys(by).length?Object.entries(by).sort((a,b)=>b[1].n-a[1].n).map(([k,v])=>`<div><span>${esc(k)}</span><span class="tr"><span style="width:${v.n/mx*100}%"></span></span><span class="n">${v.n} pcs · ${money(v.r)}</span></div>`).join(''):'<p class="mut">No sales yet.</p>';
 renderGallery()}
['#q','#fType','#fEv','#fSt'].forEach(s=>$(s).addEventListener('input',renderOrders));
// Print-ready PDF for one event order. Each keepsake is placed at its machine template's image size,
// with the template's gap between images (2–3 mm makes cutting easy) and a thin cut guide.
const pdfTxt=t=>String(t||'').replace(/[^\x20-\x7E]/g,'').trim();
// Packing slip for a Shop order (A5): who it goes to, what is in the parcel, and the gift note. Never shows prices,
// so it can go in any parcel, gift or not. The buyer's receipt is emailed separately.
async function slipPage(doc,o){doc.addPage([148,210],'portrait');const L=12,W=124,f=o.fulfil||{},gft=o.gift;let y=16;
 try{const lg=await logoData();if(lg)doc.addImage(lg,'PNG',L,y-6,34,8)}catch(e){}
 doc.setTextColor(20,45,120);doc.setFontSize(9);doc.text('PACKING SLIP',L+W,y,{align:'right'});y+=12;
 doc.setFontSize(16);doc.text(pdfTxt(o.ref),L,y);doc.setFontSize(9);doc.setTextColor(79,96,150);doc.text(pdfTxt(new Date(o.t).toLocaleDateString('en-SG',{day:'numeric',month:'short',year:'numeric'})),L+W,y,{align:'right'});y+=9;
 doc.setDrawColor(20,45,120);doc.setLineWidth(.3);doc.line(L,y,L+W,y);y+=8;
 doc.setTextColor(79,96,150);doc.setFontSize(8);doc.text(gft?'A GIFT FOR':'DELIVER TO',L,y);y+=6;doc.setTextColor(20,45,120);doc.setFontSize(12);doc.text(pdfTxt(f.name||o.name),L,y);y+=6;doc.setFontSize(10);
 [f.phone,[f.address,f.unit||(f.noUnit?'(no unit no.)':'')].filter(Boolean).join(' '),f.postal?'Singapore '+f.postal:''].filter(Boolean).forEach(t=>{doc.splitTextToSize(pdfTxt(t),W).forEach(l=>{doc.text(l,L,y);y+=5})});
 if(f.notes){doc.setTextColor(79,96,150);doc.setFontSize(9);doc.splitTextToSize('Delivery note: '+pdfTxt(f.notes),W).forEach(l=>{doc.text(l,L,y);y+=4.5})}y+=5;
 doc.setTextColor(79,96,150);doc.setFontSize(8);doc.text('IN THIS PARCEL',L,y);y+=6;doc.setTextColor(20,45,120);doc.setFontSize(10);
 const cnt={};o.items.forEach(i=>{cnt[i.pname]=(cnt[i.pname]||0)+(+i.qty||1)});Object.entries(cnt).forEach(([k,v])=>{doc.text(`${v}  x  ${pdfTxt(k)}`,L,y);y+=5.5});
 const n=Object.values(cnt).reduce((a,b)=>a+b,0);doc.setDrawColor(200);doc.line(L,y-2,L+W,y-2);y+=3;doc.text(`${n} keepsake${n===1?'':'s'}${o.bundle?'  |  '+pdfTxt(o.bundle.name)+' bundle':''}`,L,y);y+=10;
 if(gft&&(gft.note||gft.from)){const lines=doc.splitTextToSize(pdfTxt(gft.note||''),W-16),h=12+lines.length*6+(gft.from?8:0);doc.setFillColor(255,235,209);doc.roundedRect(L,y,W,h,3,3,'F');let gy=y+9;doc.setTextColor(20,45,120);doc.setFontSize(12);lines.forEach(l=>{doc.text(l,L+8,gy);gy+=6});if(gft.from){doc.setFontSize(10);doc.text('From '+pdfTxt(gft.from),L+8,gy+2)}y+=h+8}
 doc.setFontSize(8);doc.setTextColor(79,96,150);doc.text(gft?'Made for you by Snavvo, Singapore. snavvo.com':'Thank you for your order. Questions? Visit snavvo.com/contact',L,198);if(gft)doc.text('Prices are not shown on this slip.',L,202)}
async function packingSlips(orders){const J=await needLib('jspdf');if(!J){toast('PDF library did not load. Check your connection.','x');return false}const shop=orders.filter(isShopOrder);if(!shop.length){toast('Packing slips are for Shop orders only.','x');return false}
 const doc=new J.jsPDF({unit:'mm',format:[148,210]});for(const o of shop)await slipPage(doc,o);doc.deletePage(1);
 return download(shop.length===1?`${shop[0].ref}_packing_slip.pdf`:`${outlet().code}_packing_slips_${todayStr()}.pdf`,doc.output('blob'))}
// One order, or a batch (ticked or filtered orders). Pieces are grouped by print spec so each page uses one
// machine template. Batches end with a pick list: page and slot (left to right, top to bottom) for every piece.
async function ordersPdf(orders){const J=await needLib('jspdf');if(!J){toast('PDF library did not load. Check your connection.','x');return false}
 orders=orders.filter(o=>!o.purged).sort((a,b)=>a.t-b.t);if(!orders.length){toast(`These photos were deleted after ${EVENT_KEEP_DAYS} days.`,'x');return false}
 if(CLOUD&&CLOUD.on){toast('Loading photos…','download');await CLOUD.ensureImgs(orders)}
 const bad=new Set();orders.forEach(o=>{if(pieceCodes(o).some(p=>!p.it.img))bad.add(o.id)});
 if(bad.size&&orders.length===1){toast('Some photos could not be loaded. Try again in a moment.','x');return false}
 const use=orders.filter(o=>!bad.has(o.id));if(!use.length){toast('These photos could not be loaded. Try again in a moment.','x');return false}
 const one=use.length===1?use[0]:null,pcs=[];use.forEach(o=>pieceCodes(o).forEach(p=>pcs.push({...p,o})));
 const groups={};pcs.forEach(p=>(groups[p.it.spec]=groups[p.it.spec]||[]).push(p));
 let doc=null,pageNo=0;const total=Object.entries(groups).reduce((n,[k,l])=>n+Math.ceil(l.length/gridFor(machineFor(k)).slots.length),0),marks=[],pick=[],day=fmtDay(Date.now());
 for(const [k,list] of Object.entries(groups)){const sp=SPECS[k],mt=machineFor(k),gr=gridFor(mt),per=gr.slots.length,sc=mt.img/sp.print,P=mt.img;
  for(let pg=0;pg*per<list.length;pg++){pageNo++;const fmt=[gr.W,gr.H];if(!doc)doc=new J.jsPDF({unit:'mm',format:fmt,orientation:'portrait'});else doc.addPage(fmt,'portrait');
   const ev=one&&evOf(one.event);doc.setTextColor(30);doc.setFontSize(10);
   doc.text(pdfTxt(one?`${one.ref}  |  ${one.name}  |  ${pcsCount(one)} keepsake${pcsCount(one)>1?'s':''}${isShopOrder(one)?'  |  DELIVERY':''}`:`Batch  |  ${use.length} orders  |  ${pcs.length} keepsakes  |  ${day}`),mt.margin,mt.margin+3);
   doc.setFontSize(7);doc.setTextColor(110);doc.text(pdfTxt(`${ev&&!isOnline(ev)?ev.name+'  |  ':''}${sp.name}  |  image ${P} mm  |  gap ${mt.gap} mm  |  page ${pageNo} of ${total}${one?'':'  |  slots run left to right, top to bottom; pick list at the end'}`),mt.margin,mt.margin+7.5);
   list.slice(pg*per,(pg+1)*per).forEach((pc,i)=>{const [cx,cy]=gr.slots[i];
    doc.saveGraphicsState();if(sp.shape==='circle')doc.circle(cx,cy,P/2,null);else doc.roundedRect(cx-P/2,cy-P/2,P,P,sp.radius*sc,sp.radius*sc,null);doc.clip();doc.discardPath();
    doc.addImage(pc.it.img,/^data:image\/png/.test(pc.it.img)?'PNG':'JPEG',cx-P/2,cy-P/2,P,P);doc.restoreGraphicsState();
    const C=sp.cut*sc;doc.setDrawColor(150);doc.setLineWidth(.12);if(sp.shape==='circle')doc.circle(cx,cy,C/2,'S');else{const r=sp.radius*C/sp.print;doc.roundedRect(cx-C/2,cy-C/2,C,C,r,r,'S')}
    marks.push([pc.o,pc.code,`${one?one.ref:'Batch '+day} PDF p${pageNo} #${i+1}`]);pick.push([pageNo,i+1,pc.code,pc.o.ref,pc.o.name,pc.it.pname,isShopOrder(pc.o)?'Delivery':'Pickup'])});
   doc.setFontSize(6.5);doc.setTextColor(120);doc.text(pdfTxt(`Print at 100% / Actual size (no scaling). Thin grey lines are cut guides.  |  Snavvo`),mt.margin,gr.H-mt.margin+2)}}
 if(!doc)return false;
 if(!one){const cols=[[12,'Page'],[24,'Slot'],[36,'Piece code'],[72,'Order'],[104,'Guest'],[146,'Product'],[183,'']];let y=0;
  const head=()=>{doc.addPage([210,297],'portrait');doc.setTextColor(30);doc.setFontSize(11);doc.text(pdfTxt(`Pick list  |  ${use.length} orders  |  ${pcs.length} keepsakes  |  ${day}`),12,16);doc.setFontSize(7.5);doc.setTextColor(110);cols.forEach(([x,t])=>doc.text(t,x,24));doc.setDrawColor(200);doc.line(12,26,198,26);y=31};
  head();pick.forEach(r=>{if(y>285)head();doc.setTextColor(40);doc.setFontSize(8);r.forEach((v,ci)=>doc.text(pdfTxt(String(v)).slice(0,ci===4?24:ci===5?22:30),cols[ci][0],y));y+=5});
  doc.setFontSize(6.5);doc.setTextColor(120);doc.text('Pick list for packing. Do not print this page on keepsake paper.',12,292);
  for(const o of use.filter(isShopOrder))await slipPage(doc,o)}
 const name=one?`${one.ref}_print.pdf`:`${outlet().code}_batch_${todayStr()}_${use.length}orders.pdf`;
 const ok=await download(name,doc.output('blob'));if(!ok)return false;
 marks.forEach(([o,c,l])=>{o.printed[c]=l});use.forEach(o=>{if(o.status==='new')o.status='printing'});save();renderAll();
 toast(one?`${one.ref}: print-ready PDF saved.`:`Print-ready PDF saved: ${use.length} orders, ${pcs.length} keepsakes.${bad.size?` ${bad.size} left out (photos did not load).`:''}`,'printer');return true}
const orderPdf=o=>ordersPdf([o]);
// Manual photo delete (HQ only): removes the guest's photos and mobile number for good.
// Confirmation window in two steps: "Are you sure?" → OK, then type DELETE → OK. Cancel or Esc at any point stops it.
// The server asks for the typed word as well and checks every rule again.
// Vendor data terms (PDPA): a business owner accepts once per version before using the portal. Stored in the outlet's
// private row (who, when, which version). HQ runs Snavvo's own events and doesn't need it.
function vendorTermsGate(){if(!(CLOUD&&CLOUD.on&&CLOUD.me&&CLOUD.me.role==='owner'))return;const o=(S.outlets||[]).find(x=>x.id===CLOUD.me.outlet_id),V=PRIVACY.vendorTermsVersion;if(!o||(o.vendorTerms&&o.vendorTerms.version===V)||document.getElementById('vtGate'))return;
 const w=document.createElement('div');w.className='cdel';w.id='vtGate';w.setAttribute('role','dialog');w.setAttribute('aria-modal','true');w.setAttribute('aria-labelledby','vtH');
 w.innerHTML=`<div class="cdbox"><h3 id="vtH">${I('lock')} Vendor data terms</h3><p>Guests at your events share photos, names and mobile numbers. Under Singapore's PDPA your business is responsible for them, and Snavvo handles them on your behalf. Please read and accept the <a href="/vendor-terms" target="_blank" rel="noopener">vendor data terms</a> to continue.</p>
  <label class="chk" style="margin:0 0 14px"><input type="checkbox" id="vtOk"><span>I accept the vendor data terms (version ${esc(V)}) for ${esc(o.name||'my business')}.</span></label>
  <div class="cdbtns"><button class="btn" id="vtOut">Sign out</button><button class="btn p" id="vtAcc" disabled>Accept</button></div></div>`;
 document.body.appendChild(w);const ok=w.querySelector('#vtOk'),acc=w.querySelector('#vtAcc');ok.onchange=()=>{acc.disabled=!ok.checked};w.querySelector('#vtOut').onclick=()=>CLOUD.signOut();
 acc.onclick=()=>{o.vendorTerms={version:V,at:Date.now(),by:(CLOUD.user&&CLOUD.user.email)||''};save();w.remove();toast('Thank you. Vendor data terms accepted.','check')}}
function confirmDelete(what){return new Promise(done=>{const w=document.createElement('div');w.className='cdel';w.setAttribute('role','dialog');w.setAttribute('aria-modal','true');w.setAttribute('aria-labelledby','cdelH');
 const close=v=>{document.removeEventListener('keydown',key,true);w.remove();done(v)},key=e=>{if(e.key==='Escape'){e.stopPropagation();e.preventDefault();close(null)}};
 const step1=()=>{w.innerHTML=`<div class="cdbox"><h3 id="cdelH">${I('trash')} Are you sure you want to delete?</h3><p>${what.text?esc(what.text):`This permanently deletes the photos and mobile number${what.n===1?'':'s'} for <b>${esc(what.label)}</b>. The order${what.n===1?'':'s'} and totals stay. This can't be undone.`}</p><div class="cdbtns"><button class="btn" data-x>Cancel</button><button class="btn danger" data-ok>OK</button></div></div>`;
  w.querySelector('[data-x]').onclick=()=>close(null);w.querySelector('[data-ok]').onclick=step2;w.querySelector('[data-x]').focus()};
 const step2=()=>{w.innerHTML=`<div class="cdbox"><h3 id="cdelH">${I('trash')} Type DELETE to confirm</h3><p>Type the word <b>DELETE</b> in capitals, then press OK.</p><input class="cdin" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Type DELETE to confirm"><div class="cdbtns"><button class="btn" data-x>Cancel</button><button class="btn danger" data-ok disabled>OK</button></div></div>`;
  const inp=w.querySelector('input'),ok=w.querySelector('[data-ok]');inp.oninput=()=>{ok.disabled=inp.value!=='DELETE'};inp.onkeydown=e=>{if(e.key==='Enter'&&!ok.disabled)ok.click()};
  w.querySelector('[data-x]').onclick=()=>close(null);ok.onclick=()=>{if(inp.value==='DELETE')close(inp.value)};inp.focus()};
 w.onclick=e=>{if(e.target===w)close(null)};document.addEventListener('keydown',key,true);document.body.appendChild(w);step1()})}
// Only event orders marked Picked up at least 12 hours ago can be deleted by hand. Shop orders never (the server checks this too).
// Orders picked up before pickup times were recorded count from when they were placed.
// Super admins (HQ admins with super_admin set in the database) may also delete Shop order photos once Shipped.
const isSuper=()=>!!(CLOUD&&CLOUD.on?CLOUD.me&&CLOUD.me.role==='hq'&&CLOUD.me.super_admin===true:isHQ());
const DEL_WAIT=12*36e5,delFrom=o=>(+o.collectedAt||+(o.ship&&o.ship.at)||+o.t||0)+DEL_WAIT;
const delEligible=o=>!!o&&!o.purged&&o.status==='collected'&&(!(isShopOrder(o)||o.fulfil)||isSuper());
const canDelPhotos=o=>delEligible(o)&&Date.now()>=delFrom(o);
async function deleteOrderPhotos(orders){const pick=orders.filter(canDelPhotos);if(!pick.length){toast(isSuper()?'Only orders picked up or shipped at least 12 hours ago can have their photos deleted.':'Only event orders picked up at least 12 hours ago can have their photos deleted. Shop orders: super admins only.','x');return 0}
 const typed=await confirmDelete({n:pick.length,label:pick.length===1?`order ${pick[0].ref}`:`${pick.length} orders`});if(typed!=='DELETE')return 0;
 try{let n=0,failed=0;if(CLOUD&&CLOUD.on){({purged:n,failed}=await CLOUD.deletePhotos(pick.map(o=>o.id),typed))}else{const now=Date.now();pick.forEach(o=>{o.items.forEach(i=>{i.img=null});o.phone='';o.purged=true;o.purgedAt=now});n=pick.length;save()}
  toast(failed?`Deleted photos from ${n} order${n===1?'':'s'}. ${failed} could not be deleted; try again.`:`Deleted photos and mobile numbers from ${n} order${n===1?'':'s'}.`,failed?'x':'trash');renderAll();return n}
 catch(e){toast('Delete failed: '+(e.message||e),'x');return 0}}
const needDispatch=o=>!!o&&isShopOrder(o)&&!!(o.fulfil&&o.fulfil.method==='delivery')&&!(o.ship&&(o.ship.photo||o.ship.photoLocal));
const rndHex=n=>{const a=new Uint8Array(n);(crypto||window.crypto).getRandomValues(a);return [...a].map(b=>b.toString(16).padStart(2,'0')).join('')};
// Dispatch photo: shrunk on the phone to about 1200px before it is stored, so it stays small.
async function shrinkPhoto(file,max=1200){let bmp;try{bmp=await createImageBitmap(file,{imageOrientation:'from-image'})}catch{bmp=await new Promise((ok,no)=>{const im=new Image(),u=URL.createObjectURL(file);im.onload=()=>{URL.revokeObjectURL(u);ok(im)};im.onerror=()=>no(new Error('bad image'));im.src=u})}
 const w=bmp.width||bmp.naturalWidth,h=bmp.height||bmp.naturalHeight,k=Math.min(1,max/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));
 const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(bmp,0,0,c.width,c.height);
 const blob=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.82));if(!blob)throw new Error('bad image');return {blob,url:c.toDataURL('image/jpeg',.82)}}
function openDrawer(id){const o=S.orders.find(x=>x.id===id),ev=evOf(o.event);
 $('#dIn').innerHTML=`<div class="row" style="justify-content:space-between;align-items:start"><div style="flex:1"><span class="kicker">Order</span><h2 style="font-size:26px">${esc(o.ref)}</h2></div><button class="ibtn" id="dClose" aria-label="Close" style="flex:none">${I('x')}</button></div>
 <div class="row" style="margin:12px 0;flex-wrap:wrap;gap:6px"><span class="chip st-${o.status}" style="flex:none">${stLabel(o)}</span><span class="chip" style="flex:none">${isShopOrder(o)?'Shop · delivery':'Event · pickup'}</span><span class="chip" style="flex:none">Queue #${pad(o.no)}</span><span class="chip" style="flex:none">${fmtT(o.t)}</span></div>
 <div class="panel" style="box-shadow:none;background:var(--card);border:0"><b>${esc(o.name)}</b> · ${esc(o.phone||'no mobile')}<div class="mut">${esc(ev?ev.name:'No event')} · consent given</div>${(()=>{const x=photoExpiry(o);return o.purged?`<div class="mut">${I('trash')} Photos deleted${o.purgedAt?' on '+fmtDay(o.purgedAt):''}</div>`:x?`<div class="mut">${I('lock')} Photos auto-delete on ${fmtDay(x)}</div>`:''})()}${o.email?`<div>${I('mail')} ${esc(o.email)}</div>`:''}${o.bundle?`<div style="margin-top:4px">${I('tag')} <b>${esc(o.bundle.name)}</b> bundle · ${o.bundle.size} for ${money(o.bundle.price)}</div>`:''}${o.fulfil?`<div style="margin-top:4px"><b>${o.gift?'Gift · deliver to':o.fulfil.method==='delivery'?'Delivery':'Self-collect'}</b>${o.fulfil.method==='delivery'?` · ${o.gift?esc(o.fulfil.name)+', ':''}${esc(o.fulfil.address)}${o.fulfil.unit?' '+esc(o.fulfil.unit):o.fulfil.noUnit?' (no unit no.)':''} ${esc(o.fulfil.postal)}`:''}</div>${o.gift&&(o.gift.note||o.gift.from)?`<div class="giftbox">${I('gift')} ${esc(o.gift.note||'')}${o.gift.from?`<div class="mut" style="margin-top:4px">From ${esc(o.gift.from)}</div>`:''}</div>`:''}`:''}<div style="margin-top:6px">${!isShopOrder(o)&&o.pay!=='booth'&&o.pay!=='paynow'?(PAYL[o.pay]||esc(o.pay||'')):`Subtotal ${money(o.sub)}${o.deal?` · deal −${money(o.deal)}`:''}${+o.discount?` · rewards −${money(o.discount)}`:''}${isShopOrder(o)&&+o.delivery_fee?` · delivery ${money(o.delivery_fee)}`:''} · <b>${money(o.total)}</b> ${o.paid?'paid':'unpaid'}${o.rewards&&(o.rewards.coupon||o.rewards.referral)?` · code ${esc((o.rewards.coupon||o.rewards.referral).code)}`:''}`}</div></div>
 ${!o.purged?`<button class="btn p block" id="dPdf" style="margin-top:14px">${I('printer')}Print-ready PDF for this order</button><p class="mut" style="margin:6px 0 0;font-size:13px">Laid out with the gap and image size from Settings → Machine templates.</p>`:''}
 ${isHQ()&&delEligible(o)&&!canDelPhotos(o)?`<p class="mut" style="margin:10px 0 0;font-size:13px">${I('lock')} You can delete this ${isShopOrder(o)||o.fulfil?'customer':'guest'}'s photos from ${fmtT(delFrom(o))}, 12 hours after ${isShopOrder(o)||o.fulfil?'shipping':'pickup'}.</p>`:''}
 ${canDelPhotos(o)&&isHQ()?`<button class="btn block" id="dDel" style="margin-top:10px">${I('trash')}<span>Delete this ${isShopOrder(o)||o.fulfil?'customer':'guest'}'s photos now</span></button><p class="mut" style="margin:6px 0 0;font-size:13px">Removes the photos and mobile number for good. The order and its total stay.</p>`:''}
 ${isShopOrder(o)?`<button class="btn block" id="dSlip" style="margin-top:10px">${I('tag')}Packing slip (no prices)</button>
 <h3 style="margin-top:18px">Shipping</h3>${(()=>{const sh=o.ship||{};return `<p class="mut" style="margin:0 0 8px">${sh.at?`Shipped on ${fmtDay(sh.at)}${sh.emailedAt?` · customer emailed ${fmtDay(sh.emailedAt)}`:''}.`:'Add the courier and tracking number when the parcel goes out. The customer sees them in My account.'}</p>
 <div class="row"><label class="fld">Courier<input id="shC" list="couriers" value="${esc(sh.courier||'')}" placeholder="e.g. SingPost"></label><label class="fld">Tracking number${o.fulfil&&o.fulfil.ship==='mail'?' <span class="mut" style="font-weight:400">(optional, untracked mail)</span>':''}<input id="shN" value="${esc(sh.no||'')}" autocapitalize="characters" spellcheck="false"></label></div>
 <datalist id="couriers">${['SingPost','Ninja Van','J&T Express','Qxpress','Lalamove','GrabExpress','Own delivery'].map(c=>`<option value="${esc(c)}">`).join('')}</datalist>
 <label class="fld" style="margin-top:8px">Tracking link <span class="mut" style="font-weight:400">(optional, from the courier)</span><input id="shU" type="url" value="${esc(sh.url||'')}" placeholder="https://"></label>
 <div class="fld" style="margin-top:12px"><span>Dispatch photo <b>(required)</b></span><div class="dph"><div class="th${sh.photo||sh.photoLocal?' ok':''}" id="shTh">${sh.photoLocal?`<img alt="Dispatch photo" src="${esc(sh.photoLocal)}">`:sh.photo?`<img alt="Dispatch photo" id="shThImg">`:I('camera')}</div><label class="btn" for="shPf">${I('camera')}${sh.photo||sh.photoLocal?'Retake photo':'Take or choose photo'}</label><input id="shPf" type="file" accept="image/*" hidden aria-label="Dispatch photo"><small>Photograph the parcel or the posting slip. The customer sees it with their tracking details.</small></div></div>
 <button class="btn p block" id="shSave" style="margin-top:10px">${I('truck')}${sh.at?'Update shipping':'Save and mark shipped'}</button>`})()}`:''}
 <h3 style="margin-top:18px">Pieces</h3><div class="pcs">${pieceCodes(o).map(p=>`<div class="pc"><img src="${p.it.img||BLANK}" alt="" style="${clipStyle(SPECS[p.it.spec])}"><code>${esc(p.code)}</code><div>${esc(p.it.pname)}</div><div class="mut">${o.printed[p.code]?'Sheet '+esc(o.printed[p.code]):'Not printed yet'}</div>${o.printed[p.code]?`<button class="btn sm" data-re="${esc(p.code)}" style="margin-top:6px">${I('rotate')}Reprint</button>`:''}</div>`).join('')}</div>
 <h3>Status</h3><div class="seg" style="margin:8px 0 12px">${['new','printing','ready','collected'].map(s=>`<button data-s="${s}" aria-pressed="${o.status===s}">${stLabel(o,s)}</button>`).join('')}</div>${o.pay==='booth'||o.pay==='paynow'?`<button class="btn" data-pd>${I('money')}${o.paid?'Mark unpaid':'Mark paid'}</button>`:''}`;
 $('#drawer').classList.add('on');$('#dClose').onclick=()=>$('#drawer').classList.remove('on');
 const sl=$('#dSlip');if(sl)sl.onclick=()=>packingSlips([o]);
 let shot=null;const ss=$('#shSave'),untr=!!(o.fulfil&&o.fulfil.ship==='mail'),hasPh=()=>!!(shot||(o.ship&&(o.ship.photo||o.ship.photoLocal)));
 const gate=()=>{if(!ss)return;const need=!hasPh();ss.disabled=need;if(need){ss.innerHTML=`${I('camera')}Add the dispatch photo to continue`}else ss.innerHTML=`${I('truck')}${o.ship&&o.ship.at?'Update shipping':'Save and mark shipped'}`};
 if(ss){gate();const th=$('#shThImg');if(th&&CLOUD&&CLOUD.on&&CLOUD.photoUrl)CLOUD.photoUrl(o.ship.photo).then(u=>{if(u&&th.isConnected)th.src=u}).catch(()=>{});
  $('#shPf').onchange=async e=>{const f=e.target.files&&e.target.files[0];if(!f)return;try{shot=await shrinkPhoto(f);$('#shTh').className='th ok';$('#shTh').innerHTML=`<img alt="Dispatch photo" src="${shot.url}">`;gate()}catch{shot=null;toast('That photo could not be read. Please try another.','x')}};
  ss.onclick=async()=>{const c=$('#shC').value.trim(),no=$('#shN').value.trim(),u=$('#shU').value.trim();
  if(!c||(!no&&!untr)){toast(untr?'Add the courier.':'Add the courier and the tracking number.','x');($('#shC').value.trim()?$('#shN'):$('#shC')).focus();return}
  if(!hasPh()){toast('Add the dispatch photo first.','x');return}
  if(u&&!/^https:\/\/[^\s]+$/i.test(u)){toast('The tracking link should start with https://','x');$('#shU').focus();return}
  const first=!(o.ship&&o.ship.at),next=Object.assign({},o.ship,{courier:c.slice(0,40),no:no.slice(0,60),url:u.slice(0,300),at:(o.ship&&o.ship.at)||Date.now()});
  ss.disabled=true;ss.textContent='Saving the photo…';
  try{if(shot){if(CLOUD&&CLOUD.on&&CLOUD.uploadDispatch){next.photo=await CLOUD.uploadDispatch(o,shot.blob);delete next.photoLocal}else{next.photoLocal=shot.url;delete next.photo}next.photoAt=Date.now();delete next.photoPurged;delete next.photoPurgedAt}}
  catch(err){toast('The photo could not be uploaded. Check the connection and try again.','x');gate();return}
  if(!next.token)next.token=rndHex(24);
  o.ship=next;o.status='collected';save();renderAll();
  let msg=first?`${o.ref} marked shipped.`:`${o.ref}: shipping updated.`;
  if(CLOUD&&CLOUD.on&&o.email&&CLOUD.shipNotify){ss.disabled=true;ss.textContent='Emailing the customer…';const r=await CLOUD.shipNotify(o.id);
   msg+=r==='sent'?' The customer has been emailed.':r==='off'?' Email is not set up yet, so the customer sees it in My account only.':r==='no-email'?' This order has no email address; the customer sees it in My account.':' The email could not be sent; the customer still sees it in My account.'}
  toast(msg,'truck');openDrawer(id)}}
$$('#dIn [data-s]').forEach(b=>b.onclick=()=>{if(b.dataset.s==='collected'&&needDispatch(o)){toast('Add the dispatch photo and tracking details, then use Save and mark shipped.','x');const t=$('#shPf');if(t&&t.parentElement)t.parentElement.scrollIntoView({block:'center'});return}if(b.dataset.s!==o.status){o.status=b.dataset.s;if(o.status==='collected')o.collectedAt=Date.now();else delete o.collectedAt}save();renderAll();openDrawer(id)});
 const pd=$('#dIn [data-pd]');if(pd)pd.onclick=()=>{o.paid=!o.paid;save();renderAll();openDrawer(id)};
 const dd=$('#dDel');if(dd)dd.onclick=async()=>{dd.disabled=true;try{if(await deleteOrderPhotos([o]))openDrawer(id)}finally{if(dd.isConnected)dd.disabled=false}};
 const dp=$('#dPdf');if(dp)dp.onclick=async()=>{dp.disabled=true;try{await ordersPdf([o])}finally{if(dp.isConnected)dp.disabled=false}openDrawer(id)};
 $$('#dIn [data-re]').forEach(b=>b.onclick=()=>{delete o.printed[b.dataset.re];if(o.status!=='new')o.status='new';save();renderAll();openDrawer(id);toast(b.dataset.re+' is back in the print queue.','printer')})}
$('#drawer').onclick=e=>{if(e.target.id==='drawer')$('#drawer').classList.remove('on')};
// CSV for Excel: a byte-order mark so names keep their accents, and cells that start like a formula are quoted with '.
const csvOut=rows=>'\ufeff'+rows.map(r=>r.map(v=>{let t=String(v??'');if(/^[=+\-@\t\r]/.test(t))t="'"+t;return `"${t.replace(/"/g,'""')}"`}).join(',')).join('\r\n');
$('#csvO').onclick=()=>{const rows=[['order_ref','time','type','event','customer','mobile','email','bundle','keepsakes','items','subtotal','delivery_fee','total','payment','paid','status','deliver_to','address','unit','postal','delivery_note','gift','gift_note','gift_from','courier','tracking_no','tracking_link','shipped_on']];
 filtered().forEach(o=>{const f=o.fulfil||{},sh=o.ship||{},gf=o.gift;rows.push([o.ref,new Date(o.t).toLocaleString('en-SG'),isShopOrder(o)?'Shop':'Event',(evOf(o.event)||{}).name||'',o.name,o.phone,o.email||'',o.bundle?o.bundle.name:'',pcsCount(o),o.items.map(i=>`${i.qty}x ${i.pname}`).join('; '),o.sub??'',o.delivery_fee??'',o.total,o.pay,o.paid?'yes':'no',STL[o.status],f.name||'',f.address||'',f.unit||(f.noUnit?'none (no unit no.)':''),f.postal||'',f.notes||'',gf?'yes':'',gf?gf.note||'':'',gf?gf.from||'':'',sh.courier||'',sh.no||'',sh.url||'',sh.at?new Date(sh.at).toLocaleDateString('en-SG'):''])});
 download(`${outlet().code}_orders_${new Date().toLocaleDateString('en-CA')}.csv`,csvOut(rows))};
$('#csv').onclick=()=>{const rows=[['piece_code','order_ref','queue_no','event','guest','mobile','product','spec','sheet','payment','paid','status','time']];
 filtered().forEach(o=>pieceCodes(o).forEach(p=>rows.push([p.code,o.ref,o.no,(evOf(o.event)||{}).name||'',o.name,o.phone,p.it.pname,SPECS[p.it.spec].name,o.printed[p.code]||'',o.pay,o.paid?'yes':'no',STL[o.status],new Date(o.t).toLocaleString('en-SG')])));
 download(`${outlet().code}_pieces_${new Date().toLocaleDateString('en-CA')}.csv`,csvOut(rows))};

// ===== proof pack =====
async function proofPack(ev){if(CLOUD&&CLOUD.on){toast('Loading photos…','download');await CLOUD.ensureImgs(S.orders.filter(o=>o.event===ev.id))}const Z=await needLib('JSZip'),J=await needLib('jspdf');if(!Z||!J){toast('Zip or PDF library did not load. Check your connection.','x');return}
 const os=S.orders.filter(o=>o.event===ev.id).sort((a,b)=>a.no-b.no),pcs=[];os.forEach(o=>pieceCodes(o).forEach(p=>pcs.push({...p,o})));
 if(!pcs.length){toast('No keepsakes for this event yet.','x');return}toast('Building proof pack…','download');
 const zip=new Z(),ph=zip.folder('photos');let withImg=0;pcs.forEach(p=>{if(p.it.img){ph.file(`${p.code}.jpg`,p.it.img.split(',')[1],{base64:true});withImg++}});
 const rows=[['piece_code','order_ref','queue_no','guest','product','print_spec','status','printed_on_sheet','time']];pcs.forEach(p=>rows.push([p.code,p.o.ref,p.o.no,p.o.name,p.it.pname,SPECS[p.it.spec].name,STL[p.o.status],p.o.printed[p.code]||'',new Date(p.o.t).toLocaleString('en-SG')]));
 zip.file('keepsakes.csv',rows.map(r=>r.map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(',')).join('\n'));
 const doc=new J.jsPDF({unit:'mm',format:'a4'}),printed=pcs.filter(p=>p.o.printed[p.code]).length;
 try{doc.addImage(await logoData(),'PNG',15,12,60,60*151/640)}catch(e){}
 doc.setTextColor(28,27,58);doc.setFontSize(20);doc.text(isStation(ev)?'Live Station report':'Bazaar Booth report',15,48);doc.setFontSize(13);doc.text(ev.name,15,56);
 const info=[['Client',ev.client||'—'],['Date and time',evWhen(ev)||'—'],['Venue',ev.venue||'—'],['Hours booked',ev.hours?ev.hours+' h':'—'],['Complimentary allowance',isStation(ev)?String(ev.comp):'—'],['Keepsakes made',String(pcs.length)],['Printed',String(printed)],['Guests served',String(os.length)]];
 doc.setFontSize(11);info.forEach(([k,v],i)=>{doc.setTextColor(94,98,120);doc.text(k,15,70+i*8);doc.setTextColor(28,27,58);doc.text(String(v),75,70+i*8,{maxWidth:120})});
 const by={};os.forEach(o=>{const h=new Date(o.t).getHours();by[h]=(by[h]||0)+pcsCount(o)});let y=142;doc.setFontSize(13);doc.text('Keepsakes by hour',15,y);y+=4;const mx=Math.max(1,...Object.values(by));
 Object.keys(by).sort((a,b)=>a-b).forEach(h=>{y+=8;doc.setFontSize(10);doc.setTextColor(94,98,120);doc.text(`${pad(h,2)}:00`,15,y);doc.setFillColor(255,161,36);doc.rect(32,y-3.5,140*by[h]/mx,4.5,'F');doc.setTextColor(28,27,58);doc.text(String(by[h]),176,y)});
 doc.setFontSize(8);doc.setTextColor(120);doc.text('Snavvo by Custominations · generated '+new Date().toLocaleString('en-SG'),15,290);
 const cw=36,chh=44,cols=5,rws=6;pcs.forEach((p,i)=>{if(i%(cols*rws)===0){doc.addPage();doc.setFontSize(13);doc.setTextColor(28,27,58);doc.text('Contact sheet: every keepsake made',15,14)}const k=i%(cols*rws),cx=15+(k%cols)*(cw+1.5),cy=20+Math.floor(k/cols)*chh;
  if(p.it.img)doc.addImage(p.it.img,'JPEG',cx,cy,cw,cw);else{doc.setFillColor(255,236,212);doc.rect(cx,cy,cw,cw,'F')}doc.setFontSize(6.5);doc.setTextColor(60);doc.text(p.code,cx+cw/2,cy+cw+3.5,{align:'center'})});
 zip.file(`${ev.code}_report.pdf`,doc.output('arraybuffer'));
 zip.file('README.txt',`Proof pack for ${ev.name}\n${evWhen(ev)} ${ev.venue||''}\n\nphotos/  one image per keepsake, named by its piece code (${withImg} files)\nkeepsakes.csv  one row per keepsake\n${ev.code}_report.pdf  summary and contact sheet\n\nThese photos are personal data. Share only with the event organiser, who should keep them secure and delete them when no longer needed.\n`);
 const blob=await zip.generateAsync({type:'blob',compression:'STORE'});download(`${ev.code}_${ev.name.replace(/[^A-Za-z0-9]+/g,'_').replace(/^_|_$/g,'')}_proof_pack.zip`,blob)}

// ===== events =====
const qrSvg=(text)=>{if(!window.qrcode)return '<p class="mut">QR library did not load.</p>';const q=qrcode(0,'M');q.addData(text);q.make();return q.createSvgTag({cellSize:4,margin:2,scalable:true})};
const evUrl=e=>`${PUBLIC_URL}#ev-${e.id}`;const shopUrl=oid=>`${PUBLIC_URL}#shop-${oid}`;
let editing=null;
let evType='bazaar';function setType(t){if(evType!==t&&!editing&&$('#ePer'))$('#ePer').value=t==='station'?2:5;evType=t;$$('[data-ty]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.ty===t));$$('[data-for]').forEach(x=>x.hidden=x.dataset.for!==t)}
$$('[data-ty]').forEach(b=>b.onclick=()=>setType(b.dataset.ty));
const hrs=()=>{const [a,b]=[$('#eStart').value,$('#eEnd').value].map(v=>{const [h,m]=(v||'0:0').split(':').map(Number);return h+m/60});return b>a?Math.round((b-a)*2)/2:0};
['#eStart','#eEnd'].forEach(k=>$(k).addEventListener('change',()=>{const h=hrs();if(h)$('#eHours').value=h}));
let evProds=null;function renderProdTog(){const PL=evProdList(S.cur);$('#eProds').innerHTML=PL.map(p=>{const on=!evProds||evProds.includes(p.id);return `<label class="pt ${on?'on':''}"><span class="art">${shapeArt(SPECS[p.spec],40)}</span><span><b>${esc(p.name)}</b><small>${esc(p.sub)}</small></span><span class="tog" style="margin:0"><input type="checkbox" data-ep="${p.id}" ${on?'checked':''} aria-label="${esc(p.name)} available"></span></label>`}).join('');
 $$('[data-ep]').forEach(c=>c.onchange=()=>{const cur=evProds||PL.map(p=>p.id);let nx=c.checked?[...new Set([...cur,c.dataset.ep])]:cur.filter(x=>x!==c.dataset.ep);if(!nx.length){c.checked=true;toast('Keep at least one product switched on.','x');return}evProds=nx.length===PL.length?null:PL.map(p=>p.id).filter(x=>nx.includes(x));renderProdTog()})}
function openEvForm(e){editing=e?e.id:null;evProds=e&&Array.isArray(e.products)?[...e.products]:null;$('#efTitle').textContent=e?'Edit event':'New event';$('#evform').reset();setType(e?e.type||'bazaar':'bazaar');if(!e){$('#ePer').value=5;$('#eMins').value=3}
 if(e){$('#eName').value=e.name;$('#eDate').value=e.date||'';$('#eDateTo').value=e.dateTo||'';$('#eStart').value=e.start||'';$('#eEnd').value=e.end||'';$('#eVenue').value=e.venue||'';$('#eDetails').value=e.details||'';$('#eClient').value=e.client||'';$('#eContact').value=e.contact||'';$('#eHours').value=e.hours||2;$('#eComp').value=e.comp||150;$('#ePer').value=e.perGuest||0;$('#eMins').value=e.mins||3;$('#eCap').value=e.capture||'both';
  $('#eMode').value=e.mode||'booth';$('#eCode').value=e.claim||'';$('#eQuota').value=e.quota||2;$('#eDmin').value=e.dmin??3;$('#eDoff').value=e.doff??10;$('#eDeco').checked=!!e.guestDecor;$('#eBanner').checked=!!e.banner&&!!e.design}
 {const pro=bizPlan(S.cur)==='pro';['#eDeco','#eBanner'].forEach(q=>{const el=$(q);el.disabled=!pro;if(!pro)el.checked=false;el.closest('.tog').style.opacity=pro?'':'.5'});$('#eProNote').hidden=pro}
 renderProdTog();$('#typeRow').hidden=!!(e&&e.walkin);$('#evPanel').classList.add('on');$('#evPanel').scrollIntoView({behavior:'smooth',block:'center'});$('#eName').focus()}
$('#newEv').onclick=()=>openEvForm(null);$('#evCancel').onclick=()=>$('#evPanel').classList.remove('on');
function renderEvents(){const evs=S.events.filter(e=>e.outlet===S.cur).sort((a,b)=>(b.walkin?1:0)-(a.walkin?1:0)||String(b.date).localeCompare(String(a.date))),o=outlet(),le=liveEvent(S.cur);
 $('#shopqr').innerHTML=`<div class="qr">${qrSvg(shopUrl(S.cur))}</div><div><span class="kicker">Always-on shop QR · ${esc(o.name)}</span><h2>One QR code for everything</h2><p class="mut" style="margin:6px 0 10px">Print this once for your banner, standee and website. It always opens the event running right now. When nothing is scheduled it opens the <b>Walk-in shop</b>.</p>
 <div class="tags" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px"><span class="chip st-ready">${I('spark')}Live now: ${esc(le?le.name:'—')}</span></div>
 <div class="row" style="justify-content:flex-start;gap:8px"><button class="btn sm p" id="shopPoster" style="flex:none">${I('qr')}Download shop poster</button><button class="btn sm" id="shopOpen" style="flex:none">${I('phone')}Open as a guest</button></div></div>`;
 $('#shopPoster').onclick=()=>poster({name:o.name,code:'SHOP_'+o.code},shopUrl(S.cur));$('#shopOpen').onclick=()=>{S.ev[S.cur]='auto';g.staff=false;guestMode(true)};
 $('#evlist').innerHTML=evs.length?evs.map((e,i)=>{const os=S.orders.filter(o=>o.event===e.id),pc=os.reduce((s,o)=>s+pcsCount(o),0),claimed=os.filter(o=>o.pay==='prepaid').reduce((s,o)=>s+pcsCount(o),0);
  return `<div class="panel evc" style="animation-delay:${i*60}ms"><canvas width="264" height="264" data-th="${e.id}"></canvas><div><span class="kicker">${e.walkin?'Walk-in shop':EVT_NAME[e.type]||'Bazaar Booth'} · ${esc(e.code)}${le&&le.id===e.id?' · <span class="livetag">LIVE NOW</span>':''}</span><h2>${esc(e.name)}</h2><p class="mut" style="margin:4px 0 0">${e.walkin?'Opens from the shop QR whenever no event is running. Edit its prices, products and deal like any event.':`${I('cal')} ${esc(evWhen(e)||'No date')}${e.venue?' · '+esc(e.venue):''}${e.client?' · '+esc(e.client):''}`}</p>
  <div class="tags">${isStation(e)?`<span class="chip">${I('heart')}${esc(e.comp)} complimentary${e.hours?' · '+esc(e.hours)+' h':''}</span><span class="chip">${I('camera')}${{both:'Guests + staff',guest:'Guests scan',staff:'Staff capture'}[e.capture||'both']}</span>`:`<span class="chip">${I('money')}${e.mode==='both'?'Booth or prepaid':e.mode==='prepaid'?'Prepaid':'Pay at booth'}</span>`}${e.claim?`<span class="chip">${I('tag')}Code ${esc(e.claim)} · ${esc(e.quota)}/guest</span>`:''}${e.dmin>0?`<span class="chip">${I('spark')}${esc(e.doff)}% off ${esc(e.dmin)}+</span>`:''}<span class="chip">${I('tag')}${!Array.isArray(e.products)?'All products':e.products.length===1?esc(PROD(e.products[0]).name)+' only':e.products.length+' of '+PRODUCTS.length+' products'}</span><span class="chip">${I('palette')}${designFor(e)?'Event banner on':'No event banner'}${e.guestDecor?' · guests decorate':''}</span></div>
  <div class="nums"><span><b>${os.length}</b>${isStation(e)?'guests':'orders'}</span><span><b>${pc}</b>${isStation(e)?'of '+esc(e.comp)+' made':'pieces'}</span>${isStation(e)?'':`<span><b>${claimed}</b>prepaid claimed</span><span><b>${money(os.reduce((s,o)=>s+o.total,0))}</b>sales</span>`}</div>
  ${e.details?`<p class="mut" style="margin:-4px 0 12px">${esc(e.details)}</p>`:''}<div class="row" style="justify-content:flex-start;gap:8px;flex-wrap:wrap">${[['p'+(decorOK(e)?'':' locked'),`data-edz="${e.id}"`,decorOK(e)?'palette':'lock',decorOK(e)?'Design frame':'Design frame · Pro'],['',`data-ego="${e.id}"`,'phone','Guest view'],['',`data-ekio="${e.id}"`,'grid','iPad kiosk'],['',`data-etv="${e.id}"`,'image','TV screen'],['',`data-epo="${e.id}"`,'qr','QR poster'],['',`data-ezp="${e.id}"`,'download','Proof pack'],['ghost',`data-eed="${e.id}"`,'pen','Edit'],...(e.walkin?[]:[['ghost danger',`data-edel="${e.id}"`,'trash','Delete']])].map(([c,a,ic,l])=>`<button class="btn sm ${c}" ${a} style="flex:none">${I(ic)}<span>${l}</span></button>`).join('')}</div></div>
  <div class="qr">${qrSvg(evUrl(e))}</div></div>`}).join(''):`<div class="empty">${I('cal')}<span>No events yet.</span><button class="btn p" onclick="document.getElementById('newEv').click()">Create your first event</button></div>`;
 $$('[data-ego]').forEach(b=>b.onclick=()=>{S.ev[S.cur]=b.dataset.ego;save();resetGuest();go('guest')});
 $$('[data-eed]').forEach(b=>b.onclick=()=>openEvForm(evOf(b.dataset.eed)));
 $$('[data-ekio]').forEach(b=>b.onclick=()=>kioskSheet(evOf(b.dataset.ekio)));$$('[data-etv]').forEach(b=>b.onclick=()=>window.open(tvUrl(evOf(b.dataset.etv)),'_blank','noopener'));
 $$('[data-edel]').forEach(b=>b.onclick=()=>{if(!b.dataset.sure){b.dataset.sure=1;b.lastChild.textContent='Tap again to delete';b.style.background='#FFA124';b.style.color='#142D78';setTimeout(()=>{if(b.isConnected){delete b.dataset.sure;b.lastChild.textContent='Delete';b.style.color=''}},3000);return}const id=b.dataset.edel;S.events=S.events.filter(x=>x.id!==id);Object.keys(S.ev).forEach(k=>{if(S.ev[k]===id)S.ev[k]='auto'});save();renderAll();toast('Event deleted. Its past orders stay in Orders.','trash')});
 $$('[data-epo]').forEach(b=>b.onclick=()=>poster(evOf(b.dataset.epo)));$$('[data-ezp]').forEach(b=>b.onclick=()=>proofPack(evOf(b.dataset.ezp)));
 $$('[data-edz]').forEach(b=>b.onclick=()=>{const ev=evOf(b.dataset.edz);if(!decorOK(ev)){toast('Borders and templates are on the Pro plan. Ask your HQ admin to upgrade this business.','lock');return}openDesigner({design:designFor(ev),specKey:'r70',title:ev.name,onSave:dd=>{ev.design=dd;ev.banner=!!dd;delete ev.frame;save();renderAll();toast('Frame saved. It prints on every keepsake at this event.','palette')}})});
 drawThumbs()}
function drawThumbs(){$$('[data-th]').forEach(c=>thumb(c,SPECS.r70,designFor(evOf(c.dataset.th))))}
hooks.add(()=>{if(view==='events')drawThumbs()});
$('#evform').onsubmit=e=>{e.preventDefault();const st=evType==='station';const v={type:evType,name:$('#eName').value.trim(),date:$('#eDate').value,dateTo:$('#eDateTo').value&&$('#eDateTo').value>$('#eDate').value?$('#eDateTo').value:'',start:$('#eStart').value,end:$('#eEnd').value,venue:$('#eVenue').value.trim(),details:$('#eDetails').value.trim(),client:$('#eClient').value.trim(),contact:$('#eContact').value.trim(),hours:+$('#eHours').value||0,comp:Math.max(1,+$('#eComp').value||150),perGuest:Math.min(60,Math.max(0,Math.round(+$('#ePer').value||0))),mins:Math.min(30,Math.max(1,Math.round(+$('#eMins').value||3))),capture:$('#eCap').value,mode:st?'comp':$('#eMode').value,claim:st?'':$('#eCode').value.trim().toUpperCase(),quota:Math.max(1,+$('#eQuota').value||1),dmin:st?0:+$('#eDmin').value||0,doff:+$('#eDoff').value||0,guestDecor:$('#eDeco').checked,banner:$('#eBanner').checked,products:evProds?[...evProds]:null};
 if(!v.name)return;const isNew=!editing;if(isNew){const blk=freeEventBlock(S.cur,v.date);if(blk){toast(blk,'lock');return}}if(editing){const ex=evOf(editing);if(ex.walkin){v.type='bazaar';v.mode=v.mode==='comp'?'booth':v.mode}Object.assign(ex,v)}else{const n=S.events.filter(x=>x.outlet===S.cur).length+1,id='e'+Date.now().toString(36);S.events.push({id,outlet:S.cur,code:'E'+pad(n,2),...v});S.ev[S.cur]=id}
 editing=null;$('#evPanel').classList.remove('on');save();renderAll();toast(isNew?'Event created. Tap Design frame to brand it.':'Event updated.','cal')};
function poster(e,url){const c=document.createElement('canvas');c.width=1240;c.height=1754;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
 x.fillStyle='#142D78';x.fillRect(0,1500,1240,254);
 const lg=new Image(),q=document.createElement('canvas'),qq=window.qrcode&&qrcode(0,'M');if(!qq){toast('QR library did not load.','x');return}qq.addData(url||evUrl(e));qq.make();
 const n=qq.getModuleCount(),cell=Math.floor(760/(n+4));q.width=q.height=cell*(n+4);const qx=q.getContext('2d');qx.fillStyle='#fff';qx.fillRect(0,0,q.width,q.height);qx.fillStyle='#0B1942';
 for(let r=0;r<n;r++)for(let k=0;k<n;k++)if(qq.isDark(r,k))qx.fillRect((k+2)*cell,(r+2)*cell,cell,cell);
 lg.onload=()=>{const w=760,h=lg.height*w/lg.width;x.drawImage(lg,(1240-w)/2,90,w,h);x.textAlign='center';x.fillStyle='#142D78';x.font='800 64px Figtree,sans-serif';x.fillText(e.name,620,90+h+110,1100);
  x.drawImage(q,(1240-q.width)/2,90+h+170);x.fillStyle='#142D78';x.font='800 58px Figtree,sans-serif';x.fillText('Scan to turn your photo into a keepsake',620,90+h+170+q.width+90,1150);
  x.fillStyle='#FFF8EF';x.font='700 46px Figtree,sans-serif';x.fillText('No app needed · ready in minutes',620,1640);c.toBlob(b=>download(`QR_poster_${e.code}.png`,b),'image/png')};lg.src=LOGO}

// ===== HQ =====
const isHQ=()=>!(CLOUD&&CLOUD.on)||!!(CLOUD.me&&CLOUD.me.role==='hq');
// ===== Event plan per business: Free (1 event a month + a fee a keepsake), Event Pass (24/48 hours) or Pro (monthly/yearly), via Stripe =====
const leftTxt=ms=>{const m=Math.max(0,Math.round(ms/6e4));return m>=2880?`${Math.round(m/1440)} days`:m>=60?`${Math.floor(m/60)} h ${m%60} min`:`${m} min`};
function planStatus(oid){const i=(S.planInfo||{})[oid]||{},t=bizPlan(oid),exp=i.expires_at?Date.parse(i.expires_at):null,now=Date.now(),pk=i.plan_kind==='pass48'?'48-hour':'24-hour';
 const R=planR(),freeNote=oid==='hq'?'':`${+R.freeEvents||1} event a month · ${money(R.freeFee)} a keepsake made.`;
 if(t!=='pro'){if(exp&&exp<=now&&i.source==='pass')return {t,label:'Free',note:`Your ${pk} Event Pass ended ${fmtT(exp)}. ${freeNote}`,ended:true,kind:pk+' Event Pass'};
  if(exp&&exp<=now&&i.source==='subscription')return {t,label:'Free',note:`Your Pro plan has ended. ${freeNote}`,ended:true,kind:'Pro plan'};return {t,label:'Free',note:`Guests get standard crop and fit. ${freeNote}`}}
 if(i.source==='pass')return {t,label:`Event Pass · ${pk}`,note:`Ends ${fmtT(exp)} · ${leftTxt(exp-now)} left`,pass:true};
 if(i.source==='subscription'){const yr=i.plan_kind==='yearly';return {t,label:yr?'Pro · yearly':'Pro · monthly',note:exp?`Cancelled. Pro stays on until ${fmtDay(exp)}.`:`Renews every ${yr?'year':'month'}. Cancel any time.`,sub:!exp,subEnding:!!exp}}
 return {t,label:'Pro',note:oid==='hq'?'Included for Snavvo HQ.':'Given by HQ.'}}
const canBuy=oid=>!!(CLOUD&&CLOUD.on&&CLOUD.me&&(CLOUD.me.role==='hq'||(CLOUD.me.role==='owner'&&CLOUD.me.outlet_id===oid)));
// Free plan keepsake fees: what the business owes (from the database) and a Stripe payment for it.
const FEES={};
async function loadFees(oid){if(!(CLOUD&&CLOUD.on&&CLOUD.planFees))return null;try{FEES[oid]=await CLOUD.planFees(oid)}catch(e){FEES[oid]=null}return FEES[oid]}
async function renderFees(el){const oid=el.dataset.fees,R=planR(),f=await loadFees(oid);if(!el.isConnected)return;if(!f||!(+f.due>0)){el.hidden=true;return}
 el.hidden=false;const over=+f.overdue>0;el.innerHTML=`<div><b>${I('money')}Keepsake fees owed: ${money(f.due)}</b><div class="mut" style="font-size:13px;margin-top:4px">${f.pieces} keepsake${f.pieces===1?'':'s'} made on the Free plan at ${money(R.freeFee)} each.${over?` <b>${money(f.overdue)} is from earlier months: please pay before adding a new event.</b>`:' Pay any time this month.'}</div></div>${canBuy(oid)?`<button class="btn p sm" data-payfees="${esc(oid)}">${I('lock')}Pay ${money(f.due)} with Stripe</button>`:''}`;
 const b=el.querySelector('[data-payfees]');if(b)b.onclick=async()=>{b.disabled=true;try{location.href=await CLOUD.checkout({kind:'fees',outlet:oid})}catch(e){toast(e.code==='NOT_CONFIGURED'?'Stripe is not connected yet. Add the Stripe keys in Vercel.':e.message,'x');b.disabled=false}}}
// Free plan: 1 event a month (Settings → Pricing model), and none while fees from earlier months are unpaid.
// The database enforces the same rule; this check explains it before saving.
function freeEventBlock(oid,date){if(oid==='hq'||bizPlan(oid)!=='free')return '';const R=planR(),lim=+R.freeEvents||0,f=FEES[oid];
 if(f&&+f.overdue>0)return `Please pay the ${money(f.overdue)} keepsake fees from earlier months (Users and plans) before adding a new event.`;
 if(!lim)return '';const m=(date||new Date(Date.now()+288e5).toISOString()).slice(0,7),n=S.events.filter(e=>e.outlet===oid&&!e.walkin&&e.type!=='online'&&(e.date||'').slice(0,7)===m).length;
 return n>=lim?`The Free plan includes ${lim} event a month. Get an Event Pass or Pro (Users and plans) to add more.`:''}
function planCards(oid){const R=planR(),st=planStatus(oid),days=Math.max(1,Math.ceil(+R.monthly/Math.max(1,+R.pass24))),cards=[];
 if(R.passesOn&&!st.sub){cards.push(['pass24',st.pass?'Add 24 hours':'Event Pass · 24 hours',money(R.pass24),'Everything in Pro for one event day.']);cards.push(['pass48',st.pass?'Add 48 hours':'Event Pass · 48 hours',money(R.pass48),'For two-day events and weekends.'])}
 if(R.monthlyOn&&!st.sub)cards.push(['monthly','Pro · monthly',money(R.monthly)+'<small>/month</small>',`Best value from ${days} event days a month. Cancel any time.`]);
 if(R.yearlyOn!==false&&+R.yearly>0&&!st.sub)cards.push(['yearly','Pro · yearly',money(R.yearly)+'<small>/year</small>',`${+R.monthly*12>+R.yearly?`Save ${money(+R.monthly*12-+R.yearly)} on monthly. `:''}Renews every year.`]);
 return `<div class="pcards">${cards.map(([k,t,p,d])=>`<button class="pcard${k==='yearly'?' best':''}" data-buy="${k}" data-oid="${esc(oid)}"><b>${t}</b><em>${p}</em><span>${d}</span><i>${I('lock')}Pay with Stripe</i></button>`).join('')}</div>
 ${st.sub||st.subEnding?`<button class="btn sm" data-bill="${esc(oid)}" style="margin-top:10px">${I('money')}Manage billing or cancel</button>`:''}`}
function wirePlanCards(root){$$(root+' [data-buy]').forEach(b=>b.onclick=async()=>{const oid=b.dataset.oid;if(!(CLOUD&&CLOUD.on)){toast('Payments work on snavvo.com.','x');return}if(!canBuy(oid)){toast('Only the business owner can buy a plan.','lock');return}
  b.disabled=true;const old=b.innerHTML;b.querySelector('i').textContent='Opening Stripe…';try{location.href=await CLOUD.checkout({kind:'plan',plan:b.dataset.buy,outlet:oid})}catch(e){toast(e.code==='NOT_CONFIGURED'?'Stripe is not connected yet. Add the Stripe keys in Vercel.':e.message,'x');b.disabled=false;b.innerHTML=old}});
 $$(root+' [data-bill]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{location.href=await CLOUD.billingPortal(b.dataset.bill)}catch(e){toast(e.message,'x');b.disabled=false}})}
const PRO_LIST='Borders, banners and frame templates · guest decorations · custom machine sizes · guest photo downloads';
function renderPlans(){const box=$('#planBody');if(!box)return;const list=FEATURES.franchise?S.outlets:[outlet()],hq=isHQ(),R=planR();
 box.innerHTML=list.map(o=>{const st=planStatus(o.id),buy=canBuy(o.id)||!(CLOUD&&CLOUD.on);return `<div class="planrow"><div><b>${esc(o.name)}</b> <span class="tierb ${st.t==='pro'?'pro':'free'}">${esc(st.label)}</span><div class="mut" style="font-size:13px;margin-top:4px">${esc(st.note)}</div></div>
  ${hq?`<label class="fld" style="flex:none;max-width:170px;font-size:12px">HQ override<select data-plan="${esc(o.id)}" aria-label="HQ override for ${esc(o.name)}">${Object.entries(PLAN_NAMES).map(([k,l])=>`<option value="${k}"${k===st.t&&!st.pass&&!st.sub?' selected':''}>${l}${k==='pro'?' (free of charge)':''}</option>`).join('')}</select></label>`:''}</div>
  ${st.t!=='pro'||st.pass||st.sub||st.subEnding?(buy?planCards(o.id):`<p class="mut" style="font-size:13px">Ask the business owner to choose a plan.</p>`):''}
  ${o.id!=='hq'?`<div class="feebox" data-fees="${esc(o.id)}" hidden></div>`:''}`}).join('')+
  `<p class="mut" style="font-size:13px;margin:12px 0 0">${I('spark')} <b>Pro includes:</b> ${PRO_LIST}. Prices include GST.</p>
  ${hq?`<p class="mut" style="font-size:13px;margin:6px 0 0">Event Pass, Pro and Free-plan prices are set in Settings → Pricing model.</p>`:''}`;
 $$('[data-fees]').forEach(el=>renderFees(el));
 $$('[data-plan]').forEach(sel=>sel.onchange=async()=>{const oid=sel.dataset.plan,t=sel.value;sel.disabled=true;
  try{if(CLOUD&&CLOUD.on)await CLOUD.setPlan(oid,t);S.plans=S.plans||{};S.plans[oid]=t;S.planInfo=S.planInfo||{};S.planInfo[oid]={outlet_id:oid,tier:t,expires_at:null,source:'hq'};save();toast(`${(S.outlets.find(x=>x.id===oid)||{}).name} is now on ${PLAN_NAMES[t]}.`,'tag')}catch(e){toast('Could not change the plan: '+(e.message||e),'x')}
  sel.disabled=false;renderAll()});

 wirePlanCards('#planBody')}
// Settings → Pricing model: how businesses pay for Pro. HQ edits; everyone else sees what's on sale.
function renderPricingModel(){const box=$('#pmBody');if(!box)return;const R=planR(),hq=isHQ();
 if(!hq){box.innerHTML=`<div class="pmro"><div><span class="mut">Free plan</span><b>${+R.freeEvents||1} event a month · ${money(R.freeFee)} a keepsake</b></div><div><span class="mut">Event Pass · 24 hours</span><b>${R.passesOn?money(R.pass24):'Not on sale'}</b></div><div><span class="mut">Event Pass · 48 hours</span><b>${R.passesOn?money(R.pass48):'Not on sale'}</b></div><div><span class="mut">Pro</span><b>${R.monthlyOn?money(R.monthly)+' / month':'Not on sale'}${R.yearlyOn!==false&&+R.yearly?` or ${money(R.yearly)} / year`:''}</b></div></div>`;return}
 box.innerHTML=`<div class="form">
   <h3 class="full" style="margin:0;font-size:15px">Free plan</h3>
   <label class="fld">Events a month<input type="number" min="0" step="1" data-pr2="freeEvents" value="${R.freeEvents}"></label><label class="fld">Fee a keepsake (S$)<input type="number" min="0" step="0.05" data-pr2="freeFee" value="${R.freeFee}"></label>
   <label class="tog full" style="margin:6px 0 0"><input type="checkbox" data-pr2="passesOn" ${R.passesOn?'checked':''}><span><b>Sell the Event Pass</b> (24 or 48 hours of everything in Pro, then back to Free)</span></label>
   <label class="fld">Event Pass · 24 hours (S$)<input type="number" min="1" step="0.5" data-pr2="pass24" value="${R.pass24}"></label><label class="fld">Event Pass · 48 hours (S$)<input type="number" min="1" step="0.5" data-pr2="pass48" value="${R.pass48}"></label>
   <label class="tog full" style="margin:6px 0 0"><input type="checkbox" data-pr2="monthlyOn" ${R.monthlyOn?'checked':''}><span><b>Sell the monthly subscription</b> (Pro until cancelled)</span></label>
   <label class="fld">Monthly (S$)<input type="number" min="1" step="0.5" data-pr2="monthly" value="${R.monthly}"></label>
   <label class="tog full" style="margin:6px 0 0"><input type="checkbox" data-pr2="yearlyOn" ${R.yearlyOn!==false?'checked':''}><span><b>Sell Pro yearly</b> (paid once a year)</span></label>
   <label class="fld">Yearly (S$)<input type="number" min="1" step="1" data-pr2="yearly" value="${R.yearly}"></label></div>
   <p class="mut" style="font-size:13px;margin:8px 0 0">New prices apply to new purchases. Existing monthly subscribers keep their price until they re-subscribe. Turn both off to stop selling Pro.</p>`;
 $$('#pmBody [data-pr2]').forEach(inp=>inp.onchange=()=>{const k=inp.dataset.pr2;let v=inp.type==='checkbox'?inp.checked:Math.round(+inp.value*100)/100;if(inp.type!=='checkbox'&&!(k==='freeEvents'||k==='freeFee'?v>=0:v>=1)){toast(k==='freeEvents'||k==='freeFee'?'Enter 0 or more.':'Enter a price of at least S$1.','x');return renderPricingModel()}
  S.planRules={...planR(),[k]:v};if(!S.planRules.monthlyOn&&!S.planRules.passesOn)toast('Nothing is on sale now. Businesses cannot upgrade.','x');else toast('Pricing model saved.','tag');save();renderPricingModel();renderPlans()})}
// ===== Users and plans: team logins (HQ), customer accounts and tiers, business plans =====
const AUDIT_L={export_customers:'Exported all customers (CSV)',export_marketing:'Exported marketing list (CSV)',export_orders:'Exported orders or pieces (CSV)',export_photos:'Downloaded guest photos (ZIP)',export_proof_pack:'Downloaded proof pack',download_photo:'Downloaded a guest photo',print_pdf:'Made a print PDF',delete_photos:'Deleted guest photos',delete_shop_photos:'Deleted Shop photos',delete_order:'Deleted an order',auto_retention:'Automatic clean-up',account_deleted:'A customer deleted their account'};
async function renderAudit(){const P=$('#auditPanel');if(!P)return;const show=!!(CLOUD&&CLOUD.on&&CLOUD.me&&CLOUD.me.role==='hq');P.hidden=!show;if(!show)return;
 try{const rows=await CLOUD.auditLog();$('#auditBody').innerHTML=rows.length?rows.map(r=>`<tr><td data-l="When">${esc(fmtT(Date.parse(r.at)))}</td><td data-l="Who">${esc(r.email||'System')}</td><td data-l="What">${esc(AUDIT_L[r.action]||r.action)}${r.outlet?` <span class="mut">· ${esc(r.outlet)}</span>`:''}${r.detail&&r.detail.file?`<div class="mut" style="font-size:13px">${esc(r.detail.file)}</div>`:''}</td><td class="n" data-l="Records">${r.count==null?'—':r.count}</td></tr>`).join(''):`<tr><td colspan="4"><div class="empty">${I('lock')}<span>Nothing exported or deleted yet.</span></div></td></tr>`}
 catch(e){$('#auditBody').innerHTML=`<tr><td colspan="4" class="mut">The log needs the latest database update (20261222000000_privacy_records.sql).</td></tr>`}}
function renderUsers(){renderPlans();renderCRM();renderAudit();const ul=$('#usersLocal');if(CLOUD&&CLOUD.on){CLOUD.renderTeam();CLOUD.renderCustomers();const hq=!!(CLOUD.me&&CLOUD.me.role==='hq');ul.hidden=hq;if(!hq)ul.innerHTML='<h2>Team logins</h2><p class="mut">Only HQ admins can add or remove team logins. Ask HQ if someone needs access.</p>'}else ul.hidden=false}
// ===== Costs (HQ only, stored in hq_private). Empty means "not known yet": reports say what's missing rather than guess.
// Payment fees default to Stripe's published Singapore rates (cards 3.4% + S$0.50, +0.5% international; PayNow 1.3%).
const COST_DEF={prod:{},nfc:null,pack:null,shipTracked:null,shipMail:null,cardPct:3.4,cardFix:0.5,intlPct:0.5,paynowPct:1.3};
const costR=()=>{const c=S.costs||{};return {...COST_DEF,...c,prod:{...(c.prod||{})}}};
const hasCost=v=>v!==null&&v!==undefined&&v!==''&&isFinite(+v);
function orderCost(o,C){C=C||costR();const out={items:0,nfc:0,pack:0,ship:0,fee:0,missing:new Set()};
 (o.items||[]).forEach(i=>{const c=C.prod[i.prod];if(hasCost(c))out.items+=(+c)*(+i.qty||0);else out.missing.add((PROD(i.prod)||{}).name||i.prod);
  if(i.nfc){if(hasCost(C.nfc))out.nfc+=(+C.nfc)*(+i.qty||0);else out.missing.add('NFC tag')}});
 if(isShopOrder(o)){if(hasCost(C.pack))out.pack=+C.pack;const mail=o.fulfil&&o.fulfil.ship==='mail',sc=mail?C.shipMail:C.shipTracked;if(hasCost(sc))out.ship=+sc;else out.missing.add(mail?'Untracked mail':'Tracked delivery');
  if(isRev(o)){const T=+o.total||0;out.fee=hasCost(o.stripeFee)?+o.stripeFee:o.payMethod==='paynow'?T*(+C.paynowPct||0)/100:T*((+C.cardPct||0)+(o.payMethod==='card_intl'?+C.intlPct||0:0))/100+(+C.cardFix||0);out.feeEst=!hasCost(o.stripeFee)}}
 out.total=out.items+out.nfc+out.pack+out.ship+out.fee;return out}
function renderCosts(){const P=$('#costPanel'),F=$('#costForm');if(!P||!F)return;const hq=isHQ()&&!!(CLOUD&&CLOUD.on?CLOUD.me&&CLOUD.me.role==='hq':true);P.hidden=!hq;if(!hq)return;const C=costR();
 const box=(key,label,val,step,hint)=>`<label class="fld">${label}${hint?` <span class="mut" style="font-weight:400">${hint}</span>`:''}<input type="number" min="0" step="${step||0.01}" inputmode="decimal" data-cost="${key}" value="${hasCost(val)?val:''}" placeholder="Not set"></label>`;
 F.innerHTML=`<h3 class="full" style="margin:0;font-size:15px">Each keepsake</h3>${PRODUCTS.map(p=>box('prod.'+p.id,`${esc(p.name)} (S$)`,C.prod[p.id])).join('')}
  ${box('nfc','NFC tag, each (S$)',C.nfc)}
  <h3 class="full" style="margin:8px 0 0;font-size:15px">Shop parcels</h3>${box('shipTracked','Tracked delivery, per parcel (S$)',C.shipTracked)}${box('shipMail','Untracked mail, per parcel (S$)',C.shipMail)}${box('pack','Packaging, per order (S$)',C.pack,0.01,'(optional)')}
  <h3 class="full" style="margin:8px 0 0;font-size:15px">Payment fees (Stripe)</h3>${box('cardPct','Cards (%)',C.cardPct,0.1)}${box('cardFix','Cards, fixed per payment (S$)',C.cardFix)}${box('intlPct','Extra for international cards (%)',C.intlPct,0.1)}${box('paynowPct','PayNow (%)',C.paynowPct,0.1)}
  <p class="mut full" style="margin:0;font-size:13px">Paid Shop orders use the actual Stripe fee when Stripe reports it, otherwise these rates. Event orders paid at the booth have no payment fee here.</p>`;
 $$('#costForm [data-cost]').forEach(inp=>inp.onchange=()=>{const k=inp.dataset.cost,v=inp.value.trim()===''?null:Math.round(+inp.value*10000)/10000;if(v!==null&&!(v>=0)){toast('Enter a cost of 0 or more, or leave it empty.','x');return renderCosts()}
  const c={...(S.costs||{}),prod:{...((S.costs||{}).prod||{})}};if(k.startsWith('prod.'))c.prod[k.slice(5)]=v;else c[k]=v;S.costs=c;save();toast('Cost saved.','tag')})}

// ===== Dashboard: profit, keepsakes, rewards (HQ only; other staff never receive costs)
function renderDashExtra(list,paid){const P=$('#dProfit'),M=$('#dMore');const hq=!!S.costs||(isHQ()&&!(CLOUD&&CLOUD.on));const show=isHQ()&&(!CLOUD||!CLOUD.on||(CLOUD.me&&CLOUD.me.role==='hq'));if(P)P.hidden=!show;if(M)M.hidden=!show;if(!show)return;
 const C=costR(),miss=new Set();let rev=0,items=0,nfc=0,pack=0,ship=0,fee=0,feeEst=false,delivCharged=0,disc=0,shopPaid=0;
 paid.forEach(o=>{const c=orderCost(o,C);rev+=+o.total||0;items+=c.items;nfc+=c.nfc;pack+=c.pack;ship+=c.ship;fee+=c.fee;if(c.feeEst)feeEst=true;c.missing.forEach(m=>miss.add(m));if(isShopOrder(o)){shopPaid++;delivCharged+=+o.delivery_fee||0;disc+=+o.discount||0}});
 const freeL=list.filter(o=>o.pay==='prepaid'||o.pay==='comp');let freeCost=0;freeL.forEach(o=>{const c=orderCost(o,C);freeCost+=c.items+c.nfc;c.missing.forEach(m=>miss.add(m))});
 const cost=items+nfc+pack+ship+fee,profit=rev-cost,mp=rev?Math.round(profit/rev*1000)/10:0,line=(l,v,neg,b)=>`<div class="${b?'tt':''}"><span>${l}</span><b>${neg&&v?'−':''}${money(Math.abs(v))}</b></div>`;
 $('#dProfitBody').innerHTML=!paid.length?`<div class="empty">${I('chart')}<span>No paid orders in this period.</span></div>`:`<div class="pfgrid"><div class="sumtab">${line('Paid revenue (after discounts)',rev)}${line('Keepsakes',items,1)}${nfc?line('NFC tags',nfc,1):''}${pack?line('Packaging',pack,1):''}${line('Delivery',ship,1)}${line(`Payment fees${feeEst?' (estimated)':''}`,fee,1)}${line(`Profit before overheads · ${mp}%`,profit,profit<0,1)}</div>
  <div class="pfnotes">${shopPaid?`<p class="rwstat">${I('truck')}<span>Delivery: customers paid <b>${money(delivCharged)}</b>, parcels cost <b>${money(ship)}</b>${ship>delivCharged?` · you covered <b>${money(ship-delivCharged)}</b>, mostly free delivery on bigger orders`:''}.</span></p>`:''}
  ${disc?`<p class="rwstat">${I('tag')}<span>Rewards and codes took <b>${money(disc)}</b> off Shop orders. See the breakdown below.</span></p>`:''}
  ${freeL.length?`<p class="rwstat">${I('gift')}<span>${freeL.length} prepaid or complimentary event order${freeL.length>1?'s':''} used <b>${money(freeCost)}</b> of keepsakes. Those are paid through event packages, so they're not in the profit figure.</span></p>`:''}
  ${miss.size?`<p class="rwstat bad">${I('x')}<span><b>Costs missing:</b> ${[...miss].map(esc).join(', ')}. Profit leaves these out until you add them in Settings → Costs.</span></p>`:''}
  ${!hasCost(C.pack)?`<p class="rwstat mut">${I('gift')}<span>Packaging isn't set, so it's not included.</span></p>`:''}</div></div>`;
 // by keepsake
 const by={};list.forEach(o=>(o.items||[]).forEach(i=>{const b=by[i.prod]=by[i.prod]||{n:0,nfc:0};b.n+=+i.qty||0;if(i.nfc)b.nfc+=+i.qty||0}));
 const rows=Object.entries(by).sort((a,b)=>b[1].n-a[1].n);let nfcN=rows.reduce((a,[,b])=>a+b.nfc,0);
 $('#dProd').innerHTML=rows.length?rows.map(([id,b])=>{const c=C.prod[id];return `<tr><td data-l="Keepsake"><b>${esc((PROD(id)||{}).name||id)}</b></td><td class="n" data-l="Pieces">${b.n}</td><td class="n" data-l="Cost each">${hasCost(c)?money(+c):'<span class="mut">Not set</span>'}</td><td class="n" data-l="Total cost">${hasCost(c)?money(+c*b.n):'—'}</td></tr>`}).join('')+(nfcN?`<tr><td data-l="Keepsake">NFC tags</td><td class="n" data-l="Pieces">${nfcN}</td><td class="n" data-l="Cost each">${hasCost(C.nfc)?money(+C.nfc):'<span class="mut">Not set</span>'}</td><td class="n" data-l="Total cost">${hasCost(C.nfc)?money(+C.nfc*nfcN):'—'}</td></tr>`:''):`<tr><td colspan="4"><div class="empty">${I('chart')}<span>No orders in this period.</span></div></td></tr>`;
 // rewards and codes
 const R={L:{n:0,d:0,r:0},C:{n:0,d:0,r:0},F:{n:0,d:0,r:0}},cps={};
 paid.filter(isShopOrder).forEach(o=>{const w=o.rewards||{},T=+o.total||0;if(w.reward){R.L.n++;R.L.d+=+w.reward.amount||0;R.L.r+=T}if(w.credits){R.C.n++;R.C.d+=+w.credits.amount||0;R.C.r+=T}if(w.referral){R.F.n++;R.F.d+=+w.referral.amount||0;R.F.r+=T}if(w.coupon){const k=normCode(w.coupon.code),c=cps[k]=cps[k]||{n:0,d:0,r:0};c.n++;c.d+=+w.coupon.amount||0;c.r+=T}});
 const rr=[['Loyalty rewards',R.L],['Referral credits used',R.C],["Friends' first orders (referral code)",R.F],...Object.entries(cps).sort((a,b)=>b[1].n-a[1].n).map(([k,v])=>[`Coupon ${esc(k)}`,v])].filter(([,v])=>v.n);
 $('#dRw').innerHTML=rr.length?rr.map(([l,v])=>`<tr><td data-l="Type"><b>${l}</b></td><td class="n" data-l="Orders">${v.n}</td><td class="n" data-l="Discount">−${money(v.d)}</td><td class="n" data-l="Order revenue">${money(v.r)}</td></tr>`).join(''):`<tr><td colspan="4"><div class="empty">${I('tag')}<span>No rewards or codes used in this period.</span></div></td></tr>`}

// ===== Shop customers (HQ only). Grouped by email (or account, or mobile). Marketing = their most recent order's choice, minus opt-outs.
const CRM={q:''};
function crmRows(){const m=new Map(),opt=new Set((S.crmOptOut||[]).map(x=>String(x).toLowerCase()));
 S.orders.filter(isShopOrder).sort((a,b)=>a.t-b.t).forEach(o=>{const em=String(o.email||'').trim().toLowerCase(),f=o.fulfil||{},ph=String(f.phone||o.phone||'').replace(/\D/g,'').slice(-8),k=em||(o.user_id?'u:'+o.user_id:'')||(ph?'p:'+ph:'')||'o:'+o.id;
  const r=m.get(k)||{key:k,email:em,name:'',phone:'',orders:0,paid:0,spend:0,first:o.t,last:0,mkt:false,mktAt:0};r.orders++;if(isRev(o)){r.paid++;r.spend+=+o.total||0}
  r.name=f.name||o.name||r.name;r.phone=f.phone||o.phone||r.phone;if(o.t>=r.last){r.last=o.t;if('marketing' in o){r.mkt=!!o.marketing;r.mktAt=o.marketingAt||o.t}}m.set(k,r)});
 return [...m.values()].map(r=>({...r,optedOut:!!r.email&&opt.has(r.email),offers:r.mkt&&!(r.email&&opt.has(r.email))})).sort((a,b)=>b.last-a.last)}
function renderCRM(){const P=$('#crmPanel');if(!P)return;const show=isHQ()&&(!CLOUD||!CLOUD.on||(CLOUD.me&&CLOUD.me.role==='hq'));P.hidden=!show;if(!show)return;
 const all=crmRows(),q=CRM.q.trim().toLowerCase(),rows=q?all.filter(r=>[r.name,r.email,r.phone].some(v=>String(v||'').toLowerCase().includes(q))):all,mk=all.filter(r=>r.offers&&r.email).length;
 $('#crmSum').textContent=`${all.length} customer${all.length===1?'':'s'} · ${mk} said yes to offers${q?` · ${rows.length} match "${CRM.q.trim()}"`:''}`;
 $('#crmBody').innerHTML=rows.length?rows.slice(0,300).map(r=>`<tr><td data-l="Customer"><b>${esc(r.name||'—')}</b></td><td data-l="Contact">${r.email?esc(r.email):'<span class="mut">No email</span>'}${r.phone?`<div class="mut">${esc(r.phone)}</div>`:''}</td><td class="n" data-l="Paid orders">${r.paid}${r.orders>r.paid?` <span class="mut">(+${r.orders-r.paid} unpaid)</span>`:''}</td><td class="n" data-l="Spend">${money(r.spend)}</td><td data-l="Last order">${esc(fmtDay(r.last))}</td>
  <td data-l="Offers">${r.optedOut?`<span class="cpst">Opted out</span> <button class="lnk" data-crmin="${esc(r.email)}">Undo</button>`:r.offers?`<span class="cpst live">Yes</span>${r.email?` <button class="lnk" data-crmout="${esc(r.email)}">Opt out</button>`:''}`:'<span class="cpst">No</span>'}</td></tr>`).join('')+(rows.length>300?`<tr><td colspan="6" class="mut">Showing the 300 most recent. Search or export to see everyone.</td></tr>`:''):`<tr><td colspan="6"><div class="empty">${I('user')}<span>${all.length?'No customers match that search.':'No Shop customers yet.'}</span></div></td></tr>`;
 const qi=$('#crmQ');if(qi&&qi.value!==CRM.q)qi.value=CRM.q;if(qi)qi.oninput=e=>{CRM.q=e.target.value;renderCRM();const x=$('#crmQ');if(x){x.focus();x.setSelectionRange(x.value.length,x.value.length)}};
 $$('#crmBody [data-crmout]').forEach(b=>b.onclick=()=>{S.crmOptOut=[...new Set([...(S.crmOptOut||[]),b.dataset.crmout.toLowerCase()])];save();renderCRM();toast('Marked as opted out. They are left out of marketing exports.','tag')});
 $$('#crmBody [data-crmin]').forEach(b=>b.onclick=()=>{S.crmOptOut=(S.crmOptOut||[]).filter(x=>x!==b.dataset.crmin.toLowerCase());save();renderCRM();toast('Opt-out removed.','tag')});
 const day=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Singapore'}),fmtIso=t=>t?new Date(t+288e5).toISOString().slice(0,10):'';
 $('#crmAll').onclick=()=>download(`snavvo_customers_${day}.csv`,csvOut([['name','email','mobile','paid_orders','all_orders','spend_sgd','first_order','last_order','offers_consent','opted_out'],...all.map(r=>[r.name,r.email,r.phone,r.paid,r.orders,r.spend.toFixed(2),fmtIso(r.first),fmtIso(r.last),r.mkt?'yes':'no',r.optedOut?'yes':'no'])]));
 $('#crmMkt').onclick=()=>{const L=all.filter(r=>r.offers&&r.email);if(!L.length){toast('Nobody has said yes to offers yet.','x');return}download(`snavvo_marketing_list_${day}.csv`,csvOut([['name','email','consent_given','last_order'],...L.map(r=>[r.name,r.email,fmtIso(r.mktAt),fmtIso(r.last)])]))}}
// ===== Sales dashboard. Revenue = paid orders (prepaid and complimentary event orders are counted as orders, not revenue).
const DASH={r:'30'};const sgStart=d=>Date.parse(d+'T00:00:00+08:00');
const isRev=o=>!!o.paid&&o.pay!=='prepaid'&&o.pay!=='comp';const sumT=l=>l.reduce((a,o)=>a+(+o.total||0),0);
function renderDash(){const now=Date.now(),td=sgDay(now),r=DASH.r,start=r==='all'?0:r==='today'?sgStart(td):sgStart(td)-(+r-1)*864e5;
 $$('#dRange [data-r]').forEach(b=>{b.setAttribute('aria-pressed',b.dataset.r===r);b.onclick=()=>{DASH.r=b.dataset.r;renderDash()}});
 const list=S.orders.filter(o=>o.outlet===S.cur&&o.t>=start),paid=list.filter(isRev),rev=sumT(paid),due=list.filter(o=>!o.paid&&(o.pay==='booth'||o.pay==='paynow'));
 const pcs=list.reduce((a,o)=>a+pcsCount(o),0),side=sh=>{const l=list.filter(o=>isShopOrder(o)===sh),p=l.filter(isRev);return {n:l.length,rev:sumT(p),paid:p.length,pcs:l.reduce((a,o)=>a+pcsCount(o),0)}},A=side(true),B=side(false);
 $('#dKpis').innerHTML=kpi('money','Paid revenue',money(rev))+kpi('cart','Orders',list.length)+kpi('tag','Avg order value',money(paid.length?rev/paid.length:0))+kpi('heart','Keepsakes',pcs)+kpi('clock',due.length?`Awaiting payment (${due.length})`:'Awaiting payment',money(sumT(due)));
 const bar=(lab,a,b,fmt)=>{const mx=Math.max(a,b,1e-9);return `<div class="dsm"><div class="dsl">${lab}</div>${[['Shop',a,'s'],['Events',b,'e']].map(([n,v,c])=>`<div class="dsr"><span>${n}</span><span class="dtr"><span class="d${c}" style="width:${v?Math.max(2,v/mx*100):0}%"></span></span><b>${fmt(v)}</b></div>`).join('')}</div>`},pc=(a,b)=>a+b?Math.round(a/(a+b)*100):0;
 $('#dSplit').innerHTML=`<div class="dleg"><span><i class="ds"></i>Shop (delivery)</span><span><i class="de"></i>Events (pickup)</span></div>`+bar('Paid revenue',A.rev,B.rev,money)+bar('Orders',A.n,B.n,v=>v)+bar('Keepsakes',A.pcs,B.pcs,v=>v)
  +`<p class="mut" style="font-size:13px;margin:10px 0 0">Shop brought in ${pc(A.rev,B.rev)}% of paid revenue and ${pc(A.n,B.n)}% of orders in this period.</p>`;
 // trend: hours for today, days up to 60, months beyond
 const first=list.length?Math.min(...list.map(o=>o.t)):now,span=r==='all'?Math.ceil((now-sgStart(sgDay(first)))/864e5)+1:r==='today'?1:+r,unit=r==='today'?'h':span>60?'m':'d',keys=[];
 if(unit==='h')for(let h=0;h<24;h++)keys.push(String(h).padStart(2,'0'));
 else if(unit==='d')for(let i=span-1;i>=0;i--)keys.push(sgDay(sgStart(td)-i*864e5));
 else{const s0=sgDay(first).slice(0,7);let [y,m]=s0.split('-').map(Number);const [ey,em]=td.slice(0,7).split('-').map(Number);while(y<ey||(y===ey&&m<=em)){keys.push(`${y}-${String(m).padStart(2,'0')}`);m++;if(m>12){m=1;y++}}}
 const kOf=o=>unit==='h'?new Date(o.t+288e5).toISOString().slice(11,13):unit==='d'?sgDay(o.t):sgDay(o.t).slice(0,7),agg={};keys.forEach(k=>agg[k]={s:0,e:0,n:0});
 paid.forEach(o=>{const a=agg[kOf(o)];if(a){a[isShopOrder(o)?'s':'e']+=+o.total||0;a.n++}});
 const lab=k=>unit==='h'?`${+k%12||12}${+k<12?'am':'pm'}`:unit==='d'?new Date(sgStart(k)).toLocaleDateString('en-SG',{day:'numeric',month:'short',timeZone:'Asia/Singapore'}):new Date(sgStart(k+'-01')).toLocaleDateString('en-SG',{month:'short',year:'2-digit',timeZone:'Asia/Singapore'});
 $('#dTrendH').textContent=`Paid revenue by ${unit==='h'?'hour':unit==='d'?'day':'month'}`;
 const W=640,H=220,L=48,Bm=24,T=10,mx=Math.max(1,...keys.map(k=>agg[k].s+agg[k].e)),nice=(()=>{const p=Math.pow(10,Math.floor(Math.log10(mx))),f=mx/p;return (f<=1?1:f<=2?2:f<=5?5:10)*p})(),bw=(W-L-8)/keys.length,y=v=>H-Bm-(v/nice)*(H-Bm-T),every=Math.ceil(keys.length/8);
 let g='';for(let i=0;i<=2;i++){const v=nice*i/2;g+=`<line x1="${L}" x2="${W-4}" y1="${y(v)}" y2="${y(v)}" class="dgl"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end" class="dax">${v>=1000?'$'+(v/1000).toFixed(v%1000?1:0)+'k':'$'+Math.round(v)}</text>`}
 keys.forEach((k,i)=>{const a=agg[k],w=Math.max(1,Math.min(32,bw-Math.min(4,bw*.3))),x=L+i*bw+(bw-w)/2,ys=y(a.s),ye=y(a.s+a.e);
  if(a.s)g+=`<rect x="${x}" y="${ys}" width="${w}" height="${H-Bm-ys}" rx="${Math.min(3,w/2)}" class="ds"/>`;
  if(a.e)g+=`<rect x="${x}" y="${ye}" width="${w}" height="${Math.max(0,ys-ye-(a.s?2:0))}" rx="${Math.min(3,w/2)}" class="de"/>`;
  if(i%every===0)g+=`<text x="${x+w/2}" y="${H-6}" text-anchor="middle" class="dax">${lab(k)}</text>`;
  g+=`<rect x="${L+i*bw}" y="${T}" width="${bw}" height="${H-Bm-T}" fill="transparent" data-dk="${k}"/>`});
 $('#dTrend').innerHTML=paid.length?`<div class="dleg"><span><i class="ds"></i>Shop</span><span><i class="de"></i>Events</span></div><div class="dch"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Paid revenue over time, Shop and Events">${g}</svg><div class="dtip" hidden></div></div>`:`<div class="empty">${I('chart')}<span>No paid orders in this period.</span></div>`;
 const tip=$('#dTrend .dtip');$$('#dTrend [data-dk]').forEach(h=>{h.onmouseenter=h.onfocus=()=>{const k=h.dataset.dk,a=agg[k];tip.innerHTML=`<b>${lab(k)}${unit==='h'?'':''}</b><div><i class="ds"></i>Shop ${money(a.s)}</div><div><i class="de"></i>Events ${money(a.e)}</div><div class="mut">${a.n} paid order${a.n===1?'':'s'}</div>`;tip.hidden=false;
  const bb=h.getBoundingClientRect(),cb=h.ownerSVGElement.getBoundingClientRect(),left=bb.left-cb.left+bb.width/2;tip.style.left=Math.min(cb.width-150,Math.max(0,left-75))+'px'};h.onmouseleave=()=>{tip.hidden=true}});
 // by event
 const by={};list.forEach(o=>{const k=isShopOrder(o)?'__shop':o.event||'__none';const b=by[k]=by[k]||{n:0,p:0,r:0,u:0};b.n++;b.p+=pcsCount(o);if(isRev(o))b.r+=+o.total||0;else if(!o.paid&&(o.pay==='booth'||o.pay==='paynow'))b.u+=+o.total||0});
 const rows=Object.entries(by).sort((a,b)=>b[1].r-a[1].r||b[1].n-a[1].n);
 $('#dEv').innerHTML=rows.length?rows.map(([k,b])=>{const ev=evOf(k);return `<tr><td><b>${k==='__shop'?'Online Shop':esc(ev?ev.name:'No event')}</b>${ev&&ev.date&&k!=='__shop'?`<div class="mut">${esc(fmtDay(sgStart(ev.date)))}</div>`:''}</td><td>${k==='__shop'?'Shop · delivery':ev?(isStation(ev)?'Live station':'Bazaar booth'):'—'}</td><td class="n">${b.n}</td><td class="n">${b.p}</td><td class="n">${money(b.r)}</td><td class="n">${b.u?money(b.u):'—'}</td></tr>`}).join(''):`<tr><td colspan="6"><div class="empty">${I('chart')}<span>No orders in this period.</span></div></td></tr>`;
 renderDashExtra(list,paid);renderSiteStats(r==='today'?1:r==='all'?90:+r)}
$$('.setnav [data-jump]').forEach(a=>a.onclick=e=>{e.preventDefault();const t=$('#'+a.dataset.jump);if(t)t.scrollIntoView({behavior:'smooth',block:'start'})});
// HQ only: the shop funnel and recent site errors from first-party measurement (site_events in Supabase).
let SITESTATS={k:'',at:0};
async function renderSiteStats(days){const p=$('#dSite'),B=$('#dSiteBody');if(!p)return;const hq=CLOUD&&CLOUD.on&&CLOUD.me&&CLOUD.me.role==='hq';p.hidden=!hq;if(!hq)return;
 const key=String(days);if(SITESTATS.k===key&&Date.now()-SITESTATS.at<6e4&&SITESTATS.html){B.innerHTML=SITESTATS.html;return}
 B.innerHTML='<p class="mut">Loading…</p>';let d;try{d=await CLOUD.siteStats(days)}catch(e){B.innerHTML='<p class="mut">Measurement is not switched on yet. It starts once the site measurement update is added to the database.</p>';return}
 if(!d){B.innerHTML='<p class="mut">Only HQ admins can see these numbers.</p>';return}
 const F=d.shopFunnel||{},S2=d.steps||{},steps=[['page_view','Visited the Shop'],['bundle_selected','Chose a bundle'],['photo_added','Added a photo'],['checkout_started','Started payment'],['payment_succeeded','Paid']],top=Math.max(1,...steps.map(([k])=>F[k]||0));
 let prev=null;const rows=steps.map(([k,l])=>{const v=F[k]||0,pct=prev?Math.round(v/prev*100):null;const out=`<div class="fnr"><span>${l}</span><span class="dtr"><span style="width:${v?Math.max(2,v/top*100):0}%"></span></span><b>${v}${pct!==null&&prev&&pct<=100?`<small>${pct}%</small>`:''}</b></div>`;prev=v||prev;return out}).join('');
 const errs=(d.errors||[]).slice(0,8).map(e=>`<li><b>${esc(new Date(e.at).toLocaleString('en-SG',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:'Asia/Singapore'}))}</b> · ${esc({js:'Page error',promise:'Page error',api:'Server error'}[e.kind]||e.kind)}${e.status?' '+esc(e.status):''} on <code>${esc(e.path||'/')}</code><br><span class="mut">${esc(e.msg||'')}</span></li>`).join('');
 const html=`<div class="fnl">${rows}</div><p class="mut" style="font-size:13px;margin:10px 0 0">${d.visits||0} visit${d.visits===1?'':'s'} in total. Percentages compare each step with the one before. Payments are counted when the buyer returns from Stripe to their account page.</p>
  <div class="g2" style="margin-top:16px"><div><h3>Event kiosks</h3><p class="mut" style="margin:4px 0 0">${S2.kiosk_started||0} kiosk session${S2.kiosk_started===1?'':'s'} started · ${S2.event_order_placed||0} with an event order placed</p></div>
  <div><h3>Site errors</h3><p class="mut" style="margin:4px 0 0">${d.errorCount?`${d.errorCount} in this period. Latest:`:'None in this period.'}</p>${errs?`<ul class="errl">${errs}</ul>`:''}</div></div>`;
 SITESTATS={k:key,at:Date.now(),html};B.innerHTML=html}
// When a pass or a cancelled subscription ends: back to Free, and ask what they'd like next (once).
function checkPlanExpiry(){if(view==='guest'||!(CLOUD.staffOK&&CLOUD.staffOK())||$('#planModal'))return;const oid=S.cur,i=(S.planInfo||{})[oid],st=planStatus(oid);if(!st.ended||!i)return;
 const key=`snv_ack_${oid}_${i.expires_at}`;try{if(localStorage.getItem(key))return}catch(e){}
 const d=document.createElement('div');d.id='planModal';d.className='pmodal';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');
 d.innerHTML=`<div class="in"><span class="upic">${I('spark')}</span><h2>Your ${esc(st.kind)} has ended</h2><p class="mut">${esc(outlet().name)} is back on Free: guests get standard crop and fit. Choose how to continue for your next event.</p>${canBuy(oid)?planCards(oid):'<p class="mut">Ask the business owner to choose a plan.</p>'}<button class="btn ghost block" id="pmFree" style="margin-top:10px">Stay on Free for now</button></div>`;
 document.body.appendChild(d);wirePlanCards('#planModal');$('#pmFree').onclick=()=>{try{localStorage.setItem(key,'1')}catch(e){}d.remove();renderAll()}}
async function planReturn(){toast('Payment received. Turning on Pro…','check');for(let k=0;k<12;k++){await new Promise(r=>setTimeout(r,2500));try{await CLOUD.loadPlans()}catch(e){}if(bizPlan(S.cur)==='pro'){const m=$('#planModal');if(m)m.remove();go('users');toast('Pro is on. Enjoy your event!','spark');return}}
 toast('Still confirming your payment. Your plan will update shortly.','x');renderAll()}
setInterval(()=>{if(view==='hq'&&$('#planBody'))renderPlans();checkPlanExpiry()},60000);
function renderMachines(){const t=$('#mtt');if(!t)return;syncMachines();const pro=bizPlan(S.cur)==='pro',mine=S.machines.custom.filter(c=>c.outlet===S.cur);
 const keys=[...Object.keys(SPECS).filter(k=>!SPECS[k].custom),...mine.map(c=>'c_'+c.id)];
 t.innerHTML=keys.map(k=>{const sp=SPECS[k],mt=machineFor(k),c=sp.custom?mine.find(x=>'c_'+x.id===k):null,per=gridFor(mt).slots.length;
  return `<tr data-mk="${esc(k)}"><td data-l="Template"><div class="row" style="flex-wrap:nowrap;gap:10px">${c&&safeArt(c.art)?`<img src="${esc(safeArt(c.art))}" alt="" class="mtart">`:`<span style="flex:none">${shapeArt(sp,36)}</span>`}<span><b>${esc(sp.name)}</b>${sp.custom?' <span class="tierb pro">Custom</span>':''}<div class="mut" style="font-size:12px">${sp.shape==='circle'?'Circle':'Rounded square'} · front ${sp.face} mm${sp.wraps?' · wraps':''}</div></span></div></td>
  <td data-l="Image size" class="n"><input type="number" data-mf="img" min="10" max="150" step="0.1" value="${mt.img}" aria-label="Image size in mm" style="width:84px;min-width:84px"></td>
  <td data-l="Gap" class="n"><input type="number" data-mf="gap" min="0" max="10" step="0.5" value="${mt.gap}" aria-label="Gap in mm" style="width:74px;min-width:74px"></td>
  <td data-l="Paper"><select data-mf="page" aria-label="Paper size">${Object.entries(PAGES).map(([pk,v])=>`<option value="${pk}"${pk===mt.page?' selected':''}>${v[2]}</option>`).join('')}</select></td>
  <td data-l="Per page" class="n">${per}</td>
  <td data-l="Price" class="n">${c?`<input type="number" data-mf="price" min="0" step="0.5" value="${c.price}" aria-label="Price" style="width:84px;min-width:84px">`:'<span class="mut">Products table</span>'}</td>
  <td class="n">${c?`<button class="ibtn danger" data-mdel="${esc(c.id)}" aria-label="Delete ${esc(c.name)}" title="Delete">${I('trash')}</button>`:''}</td></tr>`}).join('');
 $$('#mtt [data-mf]').forEach(inp=>inp.onchange=()=>{const k=inp.closest('tr').dataset.mk,f=inp.dataset.mf,sp=SPECS[k],c=sp.custom?S.machines.custom.find(x=>'c_'+x.id===k):null;let v=inp.value;
  if(f==='img'){v=Math.round(+v*10)/10;if(!(v>=10&&v<=150)){toast('Image size must be 10 to 150 mm.','x');return renderMachines()}}
  if(f==='gap'){v=Math.round(+v*10)/10;if(!(v>=0&&v<=10)){toast('Gap must be 0 to 10 mm.','x');return renderMachines()}}
  if(f==='price'){v=Math.max(0,Math.round(+v*100)/100)}
  if(c){if(f==='img'){const r=v/c.img;c.face=Math.round(c.face*r*10)/10;c.cut=Math.round(c.cut*r*10)/10;c.safe=c.safe?Math.round(c.safe*r*10)/10:0}c[f]=v}else{S.machines.std[k]={...(S.machines.std[k]||{}),[f]:v}}
  syncMachines();save();renderMachines();toast(f==='gap'&&(v<2||v>3)?'Saved. Tip: a 2–3 mm gap is easiest to cut.':'Machine template saved.','layout')});
 $$('#mtt [data-mdel]').forEach(b=>b.onclick=()=>{if(!b.dataset.armed){b.dataset.armed=1;b.classList.add('armed');b.innerHTML=I('check');toast('Tap the tick to delete this template.','trash');setTimeout(()=>{if(b.isConnected){delete b.dataset.armed;b.classList.remove('armed');b.innerHTML=I('trash')}},4000);return}
  S.machines.custom=S.machines.custom.filter(x=>x.id!==b.dataset.mdel);syncMachines();save();renderAll();toast('Template deleted. Past orders keep their photos.','trash')});
 const cb=$('#mtCustom');
 cb.innerHTML=pro?`<details class="mtadd"${mine.length?'':' open'}><summary>${I('plus')}<b>Add a custom machine template</b><span class="tierb pro">Pro</span></summary>
  <p class="mut" style="margin:6px 0 12px">For machines with non-standard sizes. Measure your die: the image size is the full printed circle or square (including any part that wraps round the back), the front is what shows, and the cut line is where you cut. Optional artwork is a PNG with a see-through centre, laid over every photo.</p>
  <form class="form" id="mtForm"><label class="fld">Name<input id="mtName" required maxlength="40" placeholder="e.g. 44 mm round magnet"></label>
  <label class="fld">Shape<select id="mtShape"><option value="circle">Circle</option><option value="rsq">Rounded square</option></select></label>
  <label class="fld">Image size (mm)<input id="mtImg" type="number" min="10" max="150" step="0.1" required placeholder="e.g. 50"></label>
  <label class="fld">Visible front (mm)<input id="mtFace" type="number" min="5" max="150" step="0.1" required placeholder="e.g. 44"></label>
  <label class="fld">Cut line (mm)<input id="mtCut" type="number" min="5" max="150" step="0.1" placeholder="Same as image size"></label>
  <label class="fld">Gap between images (mm)<input id="mtGap" type="number" min="0" max="10" step="0.5" value="2.5"></label>
  <label class="fld">Paper<select id="mtPage">${Object.entries(PAGES).map(([pk,v])=>`<option value="${pk}">${v[2]}</option>`).join('')}</select></label>
  <label class="fld">Price per piece (S$)<input id="mtPrice" type="number" min="0" step="0.5" value="10"></label>
  <label class="fld full">Template artwork (optional PNG, JPG or SVG)<input id="mtArt" type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp"></label>
  <p class="err full" id="mtErr"></p><button class="btn p">${I('plus')}Add template</button></form></details>`
  :`<div class="deal">${I('lock')} <b>Custom machine templates are on the Pro plan.</b> Pro businesses can add their own machine sizes and template artwork for events.</div>`;
 const f=$('#mtForm');if(f)f.onsubmit=async e=>{e.preventDefault();const err=m=>{$('#mtErr').textContent=m},num=q=>+$(q).value;
  const name=$('#mtName').value.trim(),img=Math.round(num('#mtImg')*10)/10,face=Math.round(num('#mtFace')*10)/10,cut=$('#mtCut').value?Math.round(num('#mtCut')*10)/10:img,gap=Math.round(num('#mtGap')*10)/10;
  if(!name)return err('Give the template a name.');if(!(img>=10&&img<=150))return err('Image size must be 10 to 150 mm.');if(!(face>0&&face<=img))return err('The visible front must be no bigger than the image size.');
  if(!(cut>=face&&cut<=img))return err('The cut line must sit between the visible front and the image size.');if(!(gap>=0&&gap<=10))return err('Gap must be 0 to 10 mm.');
  let art=null;const fl=$('#mtArt').files[0];if(fl){if(fl.size>8e6)return err('That artwork file is too large (8 MB max).');try{art=await artData(fl)}catch(x){return err('Could not read that artwork file.')}}
  S.machines.custom.push({id:'m'+Date.now().toString(36),outlet:S.cur,name,shape:$('#mtShape').value,img,face,cut,safe:Math.round(face*.9*10)/10,radius:4,gap,page:$('#mtPage').value,margin:8,price:Math.max(0,num('#mtPrice')||0),art});
  syncMachines();save();renderAll();toast(`${name} added. Switch it on for an event under Events → Edit.`,'layout')}}
// Template artwork: scaled to at most 1000 px and kept as a PNG (or WebP if the PNG is too big).
function artData(file){return new Promise((res,rej)=>{const fr=new FileReader();fr.onerror=rej;fr.onload=()=>{const im=new Image();im.onerror=rej;im.onload=()=>{let n=1000;for(;;){const k=Math.min(1,n/Math.max(im.width||n,im.height||n)),c=document.createElement('canvas');c.width=Math.max(1,Math.round((im.width||n)*k));c.height=Math.max(1,Math.round((im.height||n)*k));c.getContext('2d').drawImage(im,0,0,c.width,c.height);
  let d=c.toDataURL('image/png');if(d.length>700e3)d=c.toDataURL('image/webp',.85);if(d.length<=700e3||n<=300)return d.length<=900e3?res(d):rej(new Error('too big'));n=Math.round(n*.75)}};im.src=fr.result};fr.readAsDataURL(file)})}
function renderAutoDel(){const box=$('#autoDel');if(!box)return;const now=Date.now(),ev=S.orders.filter(o=>photoExpiry(o)),soon=ev.filter(o=>!o.purged&&photoExpiry(o)-now<2*864e5).length,gone=ev.filter(o=>o.purged).length,cloud=CLOUD&&CLOUD.on;
 box.innerHTML=`${I('lock')} <b>Event photos delete themselves.</b> Photos from booths and keepsake stations are deleted ${EVENT_KEEP_DAYS} days after each event ends (walk-in orders: ${EVENT_KEEP_DAYS} days after the order), together with the guest's mobile number. Guests see this notice before they upload. ${cloud?'The clean-up runs every night.':'The clean-up runs whenever this app is open.'}
  <div class="mut" style="margin-top:6px">${soon} order${soon===1?'':'s'} due within 2 days · ${gone} already deleted. Shop orders follow the setting below.</div>${isHQ()?`<button class="btn sm" id="runClean" style="margin-top:10px">${I('trash')}Run clean-up now</button>`:''}`;
 const b=$('#runClean');if(b)b.onclick=async()=>{b.disabled=true;try{const n=cloud?await CLOUD.runCleanup():purgeExpiredEvents();toast(n?`Deleted photos from ${n} order${n>1?'s':''}.`:'Nothing is due for deletion yet.','trash');renderAll()}catch(e){toast('Clean-up failed: '+(e.message||e),'x')}finally{if(b.isConnected)b.disabled=false}}}
function renderCheckoutRules(){const f=$('#ckForm');if(!f)return;const R=shopR(),hq=isHQ(),dis=hq?'':'disabled';
 f.innerHTML=`<label class="fld">Delivery fee (S$)<input type="number" min="0" step="0.5" data-ck="deliveryFee" value="${R.deliveryFee}" ${dis}></label>
  <label class="fld">Free delivery from (S$)<input type="number" min="0" step="1" data-ck="freeOver" value="${R.freeOver}" ${dis}></label>
  <label class="fld">GST rate (%)<input type="number" min="0" max="30" step="0.5" data-ck="gstRate" value="${R.gstRate}" ${dis}></label>
  <label class="fld">GST registration no.<input data-ck="gstNo" value="${esc(R.gstNo)}" maxlength="20" placeholder="e.g. 201234567X" ${dis}></label>
  <label class="tog full" style="margin:0"><input type="checkbox" data-ck="guests" ${R.guests?'checked':''} ${dis}><span><b>Guest checkout</b>: shoppers can pay without creating an account. Needs "Allow anonymous sign-ins" switched on in Supabase first.</span></label>
  <label class="fld">Dispatch within (working days)<input type="number" min="0" max="30" step="1" data-ck="dispatchDays" value="${R.dispatchDays}" ${dis}></label>
  <label class="fld">Keychain or bottle opener add-on (S$ a piece)<input type="number" min="0" step="0.5" data-ck="addonPiece" value="${R.addonPiece}" ${dis}></label>
  <label class="fld">NFC chip add-on (S$)<input type="number" min="0" step="0.5" data-ck="nfcFee" value="${R.nfcFee}" ${dis}></label>
  <label class="tog" style="margin:0"><input type="checkbox" data-ck="mailOn" ${R.mailOn!==false?'checked':''} ${dis}><span><b>Mail, untracked</b> for single-keepsake orders</span></label>
  <label class="fld">Untracked mail fee (S$)<input type="number" min="0" step="0.5" data-ck="mailFee" value="${R.mailFee}" ${dis}></label>
  ${+R.gstRate>0&&!R.gstNo?`<p class="note warn full" style="margin:0">${I('x')}<span><b>Add your GST registration number.</b> Receipts say "Includes GST" but are only valid tax invoices once the number is on them.</span></p>`:''}
  <label class="fld full">Company name on receipts<input data-ck="seller" value="${esc(R.seller)}" maxlength="80" ${dis}></label>
  <h3 class="full" style="margin:10px 0 0;font-size:15px">Contact details on the website</h3>
  <p class="mut full" style="margin:-4px 0 0;font-size:13px">Shown in the footer and on the Contact page. Leave a field empty to hide it.${!R.email&&!R.whatsapp?' <b>Nothing is filled in yet, so customers have no way to reach you from the site.</b>':''}</p>
  <label class="fld">Email<input type="email" data-ck="email" value="${esc(R.email)}" maxlength="80" placeholder="hello@snavvo.com" ${dis}></label>
  <label class="fld">WhatsApp (with +65)<input type="tel" data-ck="whatsapp" value="${esc(R.whatsapp)}" maxlength="20" placeholder="+65 9123 4567" ${dis}></label>
  <label class="fld">Company UEN<input data-ck="uen" value="${esc(R.uen)}" maxlength="12" placeholder="e.g. 202212345K" ${dis}></label>
  <label class="fld">Business address<input data-ck="address" value="${esc(R.address)}" maxlength="140" placeholder="Block, street, #unit, Singapore 123456" ${dis}></label>
  <h3 class="full" style="margin:10px 0 0;font-size:15px">Reviews and track record</h3>
  <p class="mut full" style="margin:-4px 0 0;font-size:13px">Shown on the home and Events pages only when filled in. Enter real numbers only, for example from your Google reviews.</p>
  <label class="fld">Average rating (out of 5)<input type="number" min="0" max="5" step="0.1" data-ck="proof.rating" value="${(R.proof||{}).rating||''}" ${dis}></label>
  <label class="fld">Number of reviews<input type="number" min="0" step="1" data-ck="proof.reviews" value="${(R.proof||{}).reviews||''}" ${dis}></label>
  <label class="fld">Events done<input type="number" min="0" step="1" data-ck="proof.events" value="${(R.proof||{}).events||''}" ${dis}></label>
  <p class="mut full" style="margin:0;font-size:13px">${I('truck')} Orders under ${money(R.freeOver)} pay ${money(R.deliveryFee)} standard delivery; ${money(R.freeOver)} and above deliver free.${R.mailOn!==false?` A single keepsake can go by untracked mail for ${money(R.mailFee)}.`:''}${hq?'':' Only HQ admins can change these.'}</p>`;
 $$('#ckForm [data-ck]').forEach(inp=>inp.onchange=()=>{const k=inp.dataset.ck;let v=inp.type==='checkbox'?inp.checked:inp.value;if(['deliveryFee','freeOver','gstRate','dispatchDays','addonPiece','nfcFee','mailFee','proof.rating','proof.reviews','proof.events'].includes(k)){v=v===''&&k.startsWith('proof.')?0:Math.round(+v*100)/100;if(!(v>=0)||(k==='gstRate'&&v>30)||(k==='proof.rating'&&v>5)||(k==='dispatchDays'&&(v>30||v%1))){toast('Enter a valid number.','x');return renderCheckoutRules()}}else if(typeof v==='string')v=v.trim();
  if(k.startsWith('proof.')){S.shopRules={...shopR(),proof:{...(shopR().proof||{}),[k.slice(6)]:v}};save();renderCheckoutRules();toast('Saved.','tag');return}
  S.shopRules={...shopR(),[k]:v};save();renderCheckoutRules();toast('Checkout settings saved.','tag')})}
// HQ: Snavvo Rewards settings and coupon codes.
function renderRewardsAdmin(){const f=$('#rwForm'),cl=$('#cpList');if(!f||!cl)return;
 // Keep a half-filled coupon form (and which field has focus) when the panel is redrawn in the background.
 const keep={open:!!(cl.querySelector('details[open]')),focus:document.activeElement&&cl.contains(document.activeElement)?document.activeElement.id:'',vals:Object.fromEntries($$('#cpForm [id]').filter(x=>'value' in x).map(x=>[x.id,x.type==='checkbox'?x.checked:x.value]))};const R=rwR(),hq=isHQ(),dis=hq?'':'disabled',L=R.ladder.slice(0,3);while(L.length<3)L.push({n:L.length?L[L.length-1].n+2:3,kind:'off',amount:0});
 const save1=(patch,msg)=>{S.shopRules={...shopR(),rewards:{...rwR(),...patch}};save();renderRewardsAdmin();toast(msg||'Rewards settings saved.','tag')};
 f.innerHTML=`<label class="tog full" style="margin:0"><input type="checkbox" id="rwOn" ${R.on?'checked':''} ${dis}><span><b>Rewards on</b>: loyalty rewards, referral codes and coupons at checkout.</span></label>
  <label class="fld">Minimum spend for every reward (S$, before delivery)<input type="number" min="0" step="1" data-rw="minSpend" value="${R.minSpend}" ${dis}></label>
  <h3 class="full" style="margin:8px 0 0;font-size:15px">Loyalty ladder</h3>
  ${L.map((x,i)=>`<fieldset class="rwstep full" ${dis}><legend>Reward ${i+1}</legend><label class="fld">On paid order no.<input type="number" min="1" max="99" step="1" data-ls="${i}" data-lk="n" value="${x.n}"></label>
   <label class="fld">Reward<select data-ls="${i}" data-lk="kind"><option value="off" ${x.kind!=='addon'?'selected':''}>S$ off</option><option value="addon" ${x.kind==='addon'?'selected':''}>Free add-on</option></select></label>
   ${x.kind!=='addon'?`<label class="fld">Amount off (S$)<input type="number" min="0" step="0.5" data-ls="${i}" data-lk="amount" value="${+x.amount||0}"></label>`:'<span></span>'}
   <label class="tog" style="margin:0"><input type="checkbox" data-ls="${i}" data-lk="freeShip" ${x.freeShip?'checked':''}><span>Plus free delivery</span></label></fieldset>`).join('')}
  <h3 class="full" style="margin:8px 0 0;font-size:15px">Referrals</h3>
  <label class="fld">Friend gets off their first order (S$)<input type="number" min="0" step="0.5" data-rw="refGive" value="${R.refGive}" ${dis}></label>
  <label class="fld">Referrer gets in credit (S$)<input type="number" min="0" step="0.5" data-rw="refGet" value="${R.refGet}" ${dis}></label>
  <label class="fld">Referral credits per person a year<input type="number" min="0" max="100" step="1" data-rw="refCap" value="${R.refCap}" ${dis}></label>
  <label class="fld">Credit expires after (months)<input type="number" min="1" max="36" step="1" data-rw="creditMonths" value="${R.creditMonths}" ${dis}></label>
  <p class="mut full" style="margin:0;font-size:13px">${I('gift')} A free add-on is one keychain or bottle-opener upgrade, so it applies when the order has one. ${I('heart')} The referrer's credit is added once the friend's first order is paid <b>and</b> dispatched. Own codes, and orders from a referrer's email, mobile or address, are refused.${hq?'':' Only HQ admins can change these.'}</p>`;
 const ro=$('#rwOn');if(ro)ro.onchange=()=>save1({on:ro.checked},ro.checked?'Rewards switched on.':'Rewards switched off. Codes and rewards no longer apply at checkout.');
 $$('#rwForm [data-rw]').forEach(inp=>inp.onchange=()=>{const k=inp.dataset.rw,v=Math.round(+inp.value*100)/100;if(!(v>=0)||((k==='refCap'||k==='creditMonths')&&v%1)||(k==='creditMonths'&&v<1)){toast('Enter a valid number.','x');return renderRewardsAdmin()}save1({[k]:v})});
 $$('#rwForm [data-ls]').forEach(inp=>inp.onchange=()=>{const i=+inp.dataset.ls,k=inp.dataset.lk,lad=L.map(x=>({...x}));let v=inp.type==='checkbox'?inp.checked:inp.value;
  if(k==='n'||k==='amount'){v=Math.round(+v*100)/100;if(!(v>=0)||(k==='n'&&(v<1||v%1))){toast('Enter a valid number.','x');return renderRewardsAdmin()}}
  lad[i]={...lad[i],[k]:v};if(k==='kind'&&v==='addon')delete lad[i].amount;const ns=lad.map(x=>x.n);if(new Set(ns).size!==ns.length){toast('Each reward needs a different order number.','x');return renderRewardsAdmin()}
  save1({ladder:lad.sort((a,b)=>a.n-b.n)})});
 // Coupons (HQ only: other staff never receive them)
 if(!hq||(CLOUD&&CLOUD.on&&!(CLOUD.me&&CLOUD.me.role==='hq'))){cl.innerHTML='<p class="mut" style="margin:0">Only HQ admins can see and create coupon codes.</p>';return}
 S.coupons=S.coupons||[];const P=PRODUCTS.map(p=>[p.id,p.name]);const today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Singapore'});
 // Uses so far: paid orders with the code, plus unpaid ones placed in the last 2 hours (they hold a use while the customer pays). Same rule as the database.
 const usedOf=c=>S.orders.filter(o=>o.rewards&&o.rewards.coupon&&normCode(o.rewards.coupon.code)===normCode(c.code)&&(o.paid||Date.now()-(o.t||0)<72e5)).length;
 const stOf=c=>{const u=usedOf(c);return c.active===false?['Off','']:c.starts&&c.starts>today?['Scheduled','sch']:c.expires&&c.expires<today?['Expired','']:c.limit&&u>=c.limit?['Used up','']:['Live','live']};
 const dRange=c=>`${c.starts?esc(fmtD(c.starts)):'Now'} – ${c.expires?esc(fmtD(c.expires)):'No end date'}`;
 function fmtD(d){return new Date(d+'T00:00:00+08:00').toLocaleDateString('en-SG',{day:'numeric',month:'short',year:'numeric'})}
 cl.innerHTML=`${S.coupons.length?`<div class="scroll"><table class="stack"><thead><tr><th>Code</th><th>Status</th><th>Discount</th><th>Valid</th><th>Used</th><th>Min spend</th><th>Keepsake</th><th>On</th><th><span class="sr">Delete</span></th></tr></thead><tbody>${S.coupons.map((c,i)=>`<tr><td data-l="Code"><b>${esc(c.code)}</b></td><td data-l="Status"><span class="cpst ${stOf(c)[1]}">${stOf(c)[0]}</span></td><td data-l="Discount">${c.kind==='pct'?esc(c.value)+'% off':money(c.value)+' off'}</td><td data-l="Valid">${dRange(c)}</td><td data-l="Used"><b>${usedOf(c)}</b>${c.limit?` of ${c.limit}`:' (no limit)'}${c.perCustomer!==false?'<br><small class="mut">once per customer</small>':''}</td><td data-l="Min spend">${money(c.minSpend??R.minSpend)}</td><td data-l="Keepsake">${(c.prods&&c.prods.length)?c.prods.map(id=>esc((PROD(id)||{}).name||id)).join(', '):'Any'}</td><td data-l="On"><label class="tog" style="margin:0"><input type="checkbox" data-cpon="${i}" ${c.active!==false?'checked':''} ${dis} aria-label="Coupon ${esc(c.code)} on"><span></span></label></td><td><button class="ibtn" data-cpdel="${i}" aria-label="Delete coupon ${esc(c.code)}" ${dis}>${I('trash')}</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="mut" style="margin:0 0 10px">No coupon codes yet.</p>'}
 ${hq?`<details class="mtadd" style="margin-top:12px"><summary>${I('plus')}<b>Add a coupon code</b></summary><div class="form" style="margin-top:12px" id="cpForm">
  <label class="fld">Code<input id="cpCode" maxlength="24" autocapitalize="characters" spellcheck="false" placeholder="e.g. WELCOME10"></label>
  <label class="fld">Type<select id="cpKind"><option value="pct">Percent off</option><option value="amt">S$ off</option></select></label>
  <label class="fld">Value<input id="cpVal" type="number" min="0" step="0.5" placeholder="10"></label>
  <label class="fld">Minimum spend (S$)<input id="cpMin" type="number" min="0" step="1" value="${R.minSpend}"></label>
  <label class="fld">Valid from <span class="mut" style="font-weight:400">(optional, start of day)</span><input id="cpStart" type="date" min="${today}"></label>
  <label class="fld">Valid until <span class="mut" style="font-weight:400">(optional, end of day)</span><input id="cpExp" type="date" min="${today}"></label>
  <label class="fld">Quantity: total uses <span class="mut" style="font-weight:400">(0 = no limit)</span><input id="cpLim" type="number" min="0" step="1" value="0"></label>
  <label class="fld">Only with this keepsake<select id="cpProd"><option value="">Any keepsake</option>${P.map(([id,n])=>`<option value="${esc(id)}">${esc(n)}</option>`).join('')}</select></label>
  <label class="tog" style="margin:0"><input type="checkbox" id="cpOnce" checked><span>Once per customer</span></label>
  <button class="btn p" id="cpAdd" type="button">${I('plus')}Add coupon</button></div></details>`:''}`;
 if(keep.open&&!keep.done){const d=cl.querySelector('details');if(d)d.open=true;Object.entries(keep.vals).forEach(([k,v])=>{const x=$('#'+k);if(x){if(x.type==='checkbox')x.checked=v;else x.value=v}});if(keep.focus){const x=$('#'+keep.focus);if(x)x.focus()}}
 $$('#cpList [data-cpon]').forEach(x=>x.onchange=()=>{S.coupons[+x.dataset.cpon].active=x.checked;save();toast(x.checked?'Coupon switched on.':'Coupon switched off.','tag')});
 $$('#cpList [data-cpdel]').forEach(b=>b.onclick=()=>{if(!b.dataset.sure){b.dataset.sure=1;b.setAttribute('aria-label','Tap again to delete');toast('Tap the bin again to delete this coupon.','trash');setTimeout(()=>{if(b.isConnected)delete b.dataset.sure},3000);return}S.coupons.splice(+b.dataset.cpdel,1);save();renderRewardsAdmin();toast('Coupon deleted.','trash')});
 const ad=$('#cpAdd');if(ad)ad.onclick=()=>{const code=normCode($('#cpCode').value),kind=$('#cpKind').value,val=Math.round(+$('#cpVal').value*100)/100,min=Math.round(+$('#cpMin').value*100)/100,lim=+$('#cpLim').value||0;
  if(!/^[A-Z0-9-]{3,24}$/.test(code)){toast('Use 3 to 24 letters or numbers for the code.','x');return $('#cpCode').focus()}
  if(/^SNV/.test(code)){toast('Codes starting with SNV are kept for referral codes.','x');return $('#cpCode').focus()}
  if(S.coupons.some(c=>normCode(c.code)===code)){toast('That code already exists.','x');return $('#cpCode').focus()}
  if(!(val>0)||(kind==='pct'&&val>90)){toast(kind==='pct'?'Enter a percentage from 1 to 90.':'Enter an amount above 0.','x');return $('#cpVal').focus()}
  if(!(min>=0)||lim<0||lim%1){toast('Enter a valid number.','x');return}
  const st=$('#cpStart').value||'',ex=$('#cpExp').value||'';if(st&&ex&&ex<st){toast('The end date is before the start date.','x');return $('#cpExp').focus()}
  const pr=$('#cpProd').value;S.coupons.push({code,kind,value:val,minSpend:min,starts:st,expires:ex,limit:lim,perCustomer:$('#cpOnce').checked,prods:pr?[pr]:[],active:true});const dd=cl.querySelector('details');if(dd)dd.open=false;$$('#cpForm input[id]').forEach(x=>{if(x.type!=='checkbox'&&x.type!=='number')x.value=''});save();renderRewardsAdmin();toast(`Coupon ${code} added.`,'tag')}}
function renderBundles(){const t=$('#bunt');if(!t)return;S.bundles=S.bundles||[];const cp=$('#bunCap');if(cp){cp.checked=shopCap();cp.onchange=()=>{S.shopRules={...(S.shopRules||{}),cap:cp.checked};save();toast(cp.checked?'Totals now stop at the next bundle price.':'Extras are now always charged per piece.','tag')}}
 t.innerHTML=S.bundles.length?S.bundles.map((b,i)=>`<tr data-bi="${i}"><td data-l="Name"><input data-bk="name" value="${esc(b.name)}" maxlength="40" aria-label="Bundle name" style="min-width:140px"></td>
  <td data-l="Photos" class="n"><input data-bk="size" type="number" min="1" max="60" step="1" value="${b.size}" aria-label="Number of photos" style="width:76px;min-width:76px"></td>
  <td data-l="Price (S$)" class="n"><input data-bk="price" type="number" min="0" step="0.5" value="${b.price}" aria-label="Bundle price" style="width:96px;min-width:96px"></td>
  <td data-l="Per piece" class="n">${b.size>0?eachL(b):'—'}</td>
  <td data-l="Allowed"><div class="bunp">${PRODUCTS.filter(p=>!p.custom).map(p=>`<label class="bunc${b.prods.includes(p.id)?' on':''}"><input type="checkbox" data-bpk="${p.id}" ${b.prods.includes(p.id)?'checked':''}>${esc(p.name)}</label>`).join('')}</div></td>
  <td data-l="Badge"><input data-bk="badge" value="${esc(b.badge||'')}" maxlength="24" placeholder="e.g. Most popular" aria-label="Badge" style="min-width:120px"></td>
  <td data-l="On sale"><label class="tog" style="margin:0"><input type="checkbox" data-bk="active" ${b.active?'checked':''} aria-label="On sale"></label></td>
  <td class="n"><button class="ibtn danger" data-bdel="${i}" aria-label="Delete ${esc(b.name)}" title="Delete">${I('trash')}</button></td></tr>`).join(''):`<tr><td colspan="8"><div class="empty">${I('tag')}<span>No bundles yet. The Shop shows nothing to buy until you add one.</span></div></td></tr>`;
 const done=(m)=>{save();renderBundles();toast(m||'Bundle saved. The Shop is updated.','tag')};
 $$('#bunt [data-bk]').forEach(inp=>inp.onchange=()=>{const b=S.bundles[+inp.closest('tr').dataset.bi],k=inp.dataset.bk;
  if(k==='active')b.active=inp.checked;
  else if(k==='size'){const v=Math.round(+inp.value);if(!(v>=1&&v<=60)){toast('Photos must be 1 to 60.','x');return renderBundles()}b.size=v}
  else if(k==='price'){const v=+inp.value;if(!(v>=0)){toast('Enter a price of 0 or more.','x');return renderBundles()}b.price=Math.round(v*100)/100}
  else{const v=inp.value.trim();if(k==='name'&&!v){toast('A bundle needs a name.','x');return renderBundles()}b[k]=v}
  if(k==='active'&&!b.active&&!liveBundles().length)toast('No bundles are on sale now, so the Shop has nothing to buy.','x');done()});
 $$('#bunt [data-bpk]').forEach(cb=>cb.onchange=()=>{const b=S.bundles[+cb.closest('tr').dataset.bi],id=cb.dataset.bpk;if(cb.checked){if(!b.prods.includes(id))b.prods.push(id)}else{if(b.prods.length<=1){toast('Allow at least one keepsake.','x');return renderBundles()}b.prods=b.prods.filter(x=>x!==id)}done()});
 $$('#bunt [data-bdel]').forEach(btn=>btn.onclick=()=>{if(btn.dataset.armed){const b=S.bundles.splice(+btn.dataset.bdel,1)[0];done(`${b.name} deleted.`);return}btn.dataset.armed=1;btn.classList.add('armed');btn.innerHTML=I('check');btn.title='Tap again to delete';toast('Tap the tick to delete this bundle.','trash');setTimeout(()=>{if(btn.isConnected){delete btn.dataset.armed;btn.classList.remove('armed');btn.innerHTML=I('trash')}},4000)})}
$('#bunAdd').onclick=()=>{S.bundles=S.bundles||[];const big=S.bundles.reduce((m,b)=>Math.max(m,b.size),0),size=big?Math.min(60,big+3):1;S.bundles.push({id:'b'+Date.now().toString(36),name:`${size} pack`,size,price:size*6,prods:PRODUCTS.slice(0,3).map(p=>p.id),active:false,badge:''});save();renderBundles();toast('Bundle added. Set its price, then switch it on.','plus');const r=$$('#bunt tr');const last=r[r.length-1];if(last){const n=last.querySelector('[data-bk=name]');if(n){n.focus();n.select()}}};
// ---------- Private bookings: enquiry -> quote -> customer accepts online (types name + ticks) -> pays in full.
// Corporate events never go through here: they email in and get a formal contract.
const CO={seller:'Custominations Pte Ltd',uen:'202201089M',gstNo:'202201089M',address:'421 Tagore Industrial Avenue, Tagore 8, #03-30, Singapore 787805',email:'eugene@custominations.com',phone:'+65 8881 6821'};
const QT={blockSize:50,blockPrice:50,validDays:14,refundPct:70,refundDays:7,termsVersion:'private-2026-12'};
const QPKG={Essential:{hours:2,comp:100,price:688},Signature:{hours:3,comp:200,price:1288},Premium:{hours:4,comp:350,price:2188}};
const qSeller=()=>{const R=shopR();return {name:R.seller||CO.seller,uen:R.uen||CO.uen,gstNo:R.gstNo||CO.gstNo,address:R.address||CO.address,email:CO.email,phone:R.whatsapp||CO.phone}};
const qLink=q=>`${location.origin}/quote?t=${q.token}`;
const qDay=d=>d?new Date(d+'T12:00:00+08:00').toLocaleDateString('en-SG',{weekday:'short',day:'numeric',month:'short',year:'numeric'}):'';
const qTerms=q=>{const bs=q.blockSize,bp=q.blockPrice,em=CO.email;return [
 `Payment: the full amount is paid online when you accept this quote. Your date is reserved only once payment is received.`,
 `Complimentary magnets: the ${q.comp} complimentary magnets are for this event only. Any that are not used are not refunded, exchanged, carried forward to another event or converted to cash.`,
 `Extra magnets: sold in blocks of ${bs} at S$${bp} a block. Blocks bought before the event must be confirmed at least 3 working days before it. Blocks added on the day are subject to availability. Each block is charged in full, even if not all ${bs} magnets are used.`,
 `Extra time: must be confirmed at least 30 minutes before the session ends. It is charged separately and does not include extra complimentary magnets.`,
 `Cancellation: email your request to ${em}. Cancellations are subject to our approval. If we receive your request ${QT.refundDays} days or more before the event date, we refund ${QT.refundPct}% of the amount paid. If we receive it less than ${QT.refundDays} days before, no refund is given.`,
 `Change of date: you may move your event to a new date once at no charge, if you email us at least ${QT.refundDays} days before the original date and we are available on the new date. Any other change of date is treated as a cancellation.`,
 `At the venue: please provide a power point near the station and a table and chairs. A backdrop is not included unless it is listed in this quote.`,
 `Prices include ${q.gstRate}% GST. This quote is valid until ${qDay(q.expires)}.`,
 `Events outside our control: Custominations Pte Ltd is not responsible for delays or for being unable to attend because of events outside its reasonable control, such as severe weather, government restrictions, venue closure or power failure. If this happens, we will contact you to arrange a new date.`,
 `Guests' personal data: guests' photos, names and mobile numbers are used to make and hand over their keepsakes. You receive a copy of each keepsake photo as a record of your event. Please use it only for your event, keep it secure, and do not publish it without the guests' agreement. Guests' photos and mobile numbers are deleted from Snavvo 7 days after the event. Both of us follow Singapore's Personal Data Protection Act; see snavvo.com/privacy.`,
 `Acceptance: by typing your full name and ticking the box, you accept this quote and these terms. Your typed name counts as your signature.`]};
const qCalc=q=>{const extra=Math.round((+q.blocks||0)*(+q.blockPrice||0)*100)/100,total=Math.round(((+q.price||0)+extra)*100)/100;return {extra,total,gst:gstOf(total,q.gstRate)}};
const qState=q=>q.status==='paid'?['Paid','st-ready']:q.status==='accepted'?['Accepted, awaiting payment','st-printing']:q.status==='cancelled'?['Cancelled','st-collected']:q.expires&&q.expires<new Date(Date.now()+288e5).toISOString().slice(0,10)?['Expired','st-collected']:['Sent','st-new'];
const qMsg=q=>`Hi ${q.name},\n\nThank you for your enquiry. Here is your Snavvo quote ${q.ref} for ${qDay(q.date)}:\n${qLink(q)}\n\nTo confirm your booking, open the link, read the terms, type your name to accept and pay online. The quote is valid until ${qDay(q.expires)}.\n\nThank you,\nSnavvo`;
function nextQRef(){const yy=String(new Date().getFullYear()).slice(2),n=(S.quotes||[]).reduce((m,q)=>{const x=/^SNQ(\d\d)-(\d+)$/.exec(q.ref||'');return x&&x[1]===yy?Math.max(m,+x[2]):m},0)+1;return `SNQ${yy}-${String(n).padStart(4,'0')}`}
function renderBookings(){const P=$('#bkPanel');if(!P)return;P.hidden=!isHQ();if(!isHQ())return;
 const Q=(S.quotes||[]).slice().reverse();
 $('#qList').innerHTML=Q.length?Q.map(q=>{const [lb,cl]=qState(q),open=q.status==='sent'&&lb==='Sent';return `<tr><td><b style="white-space:nowrap">${esc(q.ref)}</b><div class="mut">${fmtT(q.t)}</div></td><td>${esc(q.name)}<div class="mut">${esc([q.email,q.mobile].filter(Boolean).join(' · '))}</div></td><td>${esc(qDay(q.date))}${q.start?' · '+esc(q.start):''}<div class="mut">${esc(q.pkg||'')}${q.venue?' · '+esc(q.venue):''}</div></td><td class="n">${money(q.total)}</td>
  <td><span class="chip ${cl}">${lb}</span>${q.accepted?`<div class="mut" style="margin-top:4px">Signed by ${esc(q.accepted.name)}, ${fmtT(Date.parse(q.accepted.at))}</div>`:''}${q.paidAt?`<div class="mut">Paid ${fmtT(q.paidAt)}${q.payment&&q.payment.method==='manual'?' (marked by you)':''}</div>`:''}</td>
  <td><div class="row" style="gap:6px;flex-wrap:wrap">${q.status!=='cancelled'?`<button class="btn sm" data-qcopy="${q.id}" type="button">${I('copy')}Copy link</button>`:''}${open?`${q.email?`<a class="btn sm" href="mailto:${esc(q.email)}?subject=${encodeURIComponent('Your Snavvo quote '+q.ref)}&body=${encodeURIComponent(qMsg(q))}">${I('mail')}Email</a>`:''}${q.mobile?`<a class="btn sm" target="_blank" rel="noopener" href="https://wa.me/${(q.mobile.replace(/\D/g,'').length===8?'65':'')+q.mobile.replace(/\D/g,'')}?text=${encodeURIComponent(qMsg(q))}">${I('chat')}WhatsApp</a>`:''}<button class="btn sm" data-qedit="${q.id}" type="button">${I('pen')}Edit</button>`:''}${q.status==='accepted'?`<button class="btn sm" data-qpaid="${q.id}" type="button">${I('check')}Mark paid</button>`:''}${q.status==='sent'||q.status==='accepted'?`<button class="btn sm ghost" data-qcancel="${q.id}" type="button">${I('x')}Cancel</button>`:''}</div></td></tr>`}).join(''):`<tr><td colspan="6"><div class="empty">${I('send')}<span>No quotes yet. Make one from an enquiry below, or press New quote.</span></div></td></tr>`;
 const E=(S.enquiries||[]).slice().reverse();
 $('#enqt').innerHTML=E.length?E.map(q=>{const made=(S.quotes||[]).find(x=>x.enquiry&&x.enquiry===q.id&&x.status!=='cancelled');return `<tr><td>${fmtT(q.t)}</td><td><b>${esc(q.name)}</b>${q.company?`<div class="mut">${esc(q.company)}</div>`:''}</td><td>${esc([q.email,q.mobile].filter(Boolean).join(' · '))}</td><td>${q.kind==='privacy'?`<b>Data request: ${esc(({access:'copy of data',correct:'correction',delete:'delete or withdraw consent',other:'question or complaint'})[q.req]||q.req||'')}</b><div class="mut">Reply within 30 days of ${esc(fmtDay(q.t))}</div>`:q.kind==='plan'?'Vendor plan: '+esc(q.plan||''):esc(q.type||'')+(q.date?' · '+esc(qDay(q.date)):'')}${q.pkg?`<div class="mut">${esc(q.pkg)}</div>`:''}</td><td class="n">${esc(q.guests||'—')}</td><td>${esc(q.msg||'')}</td>
  <td>${q.kind==='plan'||q.kind==='privacy'?'':made?`<span class="chip">${esc(made.ref)}</span>`:q.id?`<button class="btn sm p" data-qfrom="${q.id}" type="button">${I('send')}Make quote</button>`:''}</td></tr>`}).join(''):`<tr><td colspan="7"><div class="empty">${I('cal')}<span>No enquiries yet.</span></div></td></tr>`;
 $$('[data-qcopy]').forEach(b=>b.onclick=async()=>{const q=S.quotes.find(x=>x.id===b.dataset.qcopy);try{await navigator.clipboard.writeText(qLink(q));toast('Quote link copied.','copy')}catch{toast('Copy failed: '+qLink(q),'x')}});
 $$('[data-qedit]').forEach(b=>b.onclick=()=>openQuoteForm(S.quotes.find(x=>x.id===b.dataset.qedit)));
 $$('[data-qfrom]').forEach(b=>b.onclick=()=>{const e=S.enquiries.find(x=>String(x.id)===b.dataset.qfrom);openQuoteForm(null,e)});
 const twice=(b,label,go)=>b.onclick=async()=>{if(!b.dataset.armed){b.dataset.armed='1';const t=b.innerHTML;b.textContent=label;setTimeout(()=>{if(b.isConnected){delete b.dataset.armed;b.innerHTML=t}},4000);return}b.disabled=true;try{await go()}catch(x){toast(x.message||'Could not save.','x');b.disabled=false}};
 $$('[data-qcancel]').forEach(b=>twice(b,'Press again to cancel',async()=>{await CLOUD.setQuoteStatus(b.dataset.qcancel,'cancelled');toast('Quote cancelled. The link no longer works.','x');renderBookings()}));
 $$('[data-qpaid]').forEach(b=>twice(b,'Press again: paid outside Stripe',async()=>{await CLOUD.setQuoteStatus(b.dataset.qpaid,'paid');toast('Marked as paid.','check');renderBookings()}));
 $('#qNew').onclick=()=>openQuoteForm();
}
function openQuoteForm(q,enq){const F=$('#qForm');if(!(CLOUD&&CLOUD.on)){toast('Sign in to the cloud to send quotes.','x');return}
 const plus14=new Date(Date.now()+288e5+QT.validDays*864e5).toISOString().slice(0,10),e=enq||{},pk=QPKG[e.pkg]||QPKG.Premium;
 const v=q?{...q}:{name:e.name||'',email:e.email||'',mobile:e.mobile||'',date:e.date||'',start:'',hours:pk.hours,venue:'',pkg:QPKG[e.pkg]?e.pkg:'Premium',comp:pk.comp,price:pk.price,blocks:0,expires:plus14,note:'',internal:'',client:'',
  desc:''};
 const inc=q&&q.includes?q.includes.join('\n'):'';
 F.innerHTML=`<form class="form qform" id="qf" novalidate><h3 class="full" style="margin:0">${q?'Edit quote '+esc(q.ref):'New quote'}${enq?` <span class="mut" style="font-weight:400">from ${esc(enq.name)}'s enquiry</span>`:''}</h3>
  <label class="fld">Customer name<input id="qfName" required autocomplete="off" value="${esc(v.name)}"></label>
  <label class="fld">Email<input id="qfEmail" type="email" value="${esc(v.email)}"></label>
  <label class="fld">Mobile<input id="qfMobile" inputmode="tel" value="${esc(v.mobile)}"></label>
  <label class="fld">Event date<input id="qfDate" type="date" required value="${esc(v.date)}"></label>
  <label class="fld">Start time<input id="qfStart" type="time" required value="${esc(v.start)}"></label>
  <label class="fld">Hours on site<input id="qfHours" type="number" min="1" max="12" step="0.5" value="${+v.hours||4}"></label>
  <label class="fld full">Venue<input id="qfVenue" value="${esc(v.venue)}" placeholder="e.g. 12 Jalan Bukit, function room"></label>
  <label class="fld">Package<select id="qfPkg">${[...Object.keys(QPKG),'Custom'].map(n=>`<option ${v.pkg===n?'selected':''}>${n}</option>`).join('')}</select></label>
  <label class="fld">Complimentary magnets<input id="qfComp" type="number" min="0" step="10" value="${+v.comp||0}"></label>
  <label class="fld">Package price, incl. GST (S$)<input id="qfPrice" type="number" min="0" step="1" value="${+v.price||0}"></label>
  <label class="fld">Extra magnets bought now (blocks of ${QT.blockSize})<input id="qfBlocks" type="number" min="0" max="40" step="1" value="${+v.blocks||0}"></label>
  <label class="fld">Valid until<input id="qfExp" type="date" value="${esc(v.expires||plus14)}"></label>
  <label class="fld full">What's included <span class="mut">(one per line)</span><textarea id="qfInc" rows="5">${esc(inc)}</textarea></label>
  <label class="fld full">Note to the customer <span class="mut">(optional)</span><textarea id="qfNote" rows="2">${esc(v.note||'')}</textarea></label>
  <label class="fld full">Internal note <span class="mut">(only HQ sees this)</span><input id="qfInt" value="${esc(v.internal||'')}"></label>
  <p class="full qtot" id="qfTot" aria-live="polite"></p><p class="full qerr" id="qfErr" role="alert"></p>
  <div class="full row" style="gap:8px"><button class="btn p" type="submit">${I('check')}${q?'Save changes':'Create quote'}</button><button class="btn ghost" type="button" id="qfX">Close</button></div></form>`;
 const g=id=>$('#'+id),defInc=()=>[`Live keepsake station for ${+g('qfHours').value||0} hours`,`${+g('qfComp').value||0} complimentary magnets`,'Set-up and pack-down','Our crew on site','All materials','We arrive 30 minutes before your start time'];
 let incTouched=!!inc;if(!inc)g('qfInc').value=defInc().join('\n');g('qfInc').oninput=()=>{incTouched=true};
 const tot=()=>{const c=qCalc({price:+g('qfPrice').value,blocks:+g('qfBlocks').value,blockPrice:QT.blockPrice,gstRate:shopR().gstRate});g('qfTot').innerHTML=`Total <b>${money(c.total)}</b>${c.extra?` (package ${money(+g('qfPrice').value||0)} + ${+g('qfBlocks').value} block${+g('qfBlocks').value===1?'':'s'} ${money(c.extra)})`:''} · includes ${money(c.gst)} GST`;if(!incTouched)g('qfInc').value=defInc().join('\n')};
 ['qfPrice','qfBlocks','qfHours','qfComp'].forEach(id=>g(id).oninput=tot);
 g('qfPkg').onchange=()=>{const p=QPKG[g('qfPkg').value];if(p){g('qfHours').value=p.hours;g('qfComp').value=p.comp;g('qfPrice').value=p.price}tot()};tot();
 g('qfX').onclick=()=>{F.innerHTML=''};
 g('qf').onsubmit=async ev=>{ev.preventDefault();const err=(m,f)=>{g('qfErr').textContent=m;if(f)g(f).focus()};
  const name=g('qfName').value.trim(),email=g('qfEmail').value.trim(),mobile=g('qfMobile').value.trim(),date=g('qfDate').value,start=g('qfStart').value,price=+g('qfPrice').value;
  if(!name)return err('Add the customer\'s name.','qfName');if(!email&&!mobile)return err('Add an email or mobile so you can send the link.','qfEmail');
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))return err('That email does not look right.','qfEmail');
  if(!date||date<new Date(Date.now()+288e5).toISOString().slice(0,10))return err('Pick an event date from today.','qfDate');if(!start)return err('Add the start time.','qfStart');
  if(!(price>0))return err('Add the package price.','qfPrice');
  const base={name,email,mobile,date,start,hours:+g('qfHours').value||0,venue:g('qfVenue').value.trim(),pkg:g('qfPkg').value,desc:`${g('qfPkg').value==='Custom'?'Live keepsake station':'Live keepsake station, '+g('qfPkg').value+' package'}, ${+g('qfHours').value||0} hours`,
   comp:+g('qfComp').value||0,price,blocks:Math.max(0,Math.floor(+g('qfBlocks').value||0)),blockSize:QT.blockSize,blockPrice:QT.blockPrice,gstRate:+shopR().gstRate||0,expires:g('qfExp').value||plus14,
   includes:g('qfInc').value.split('\n').map(x=>x.trim()).filter(Boolean).slice(0,12),note:g('qfNote').value.trim(),internal:g('qfInt').value.trim(),seller:qSeller(),termsVersion:QT.termsVersion};
  const c=qCalc(base);base.total=c.total;base.terms=qTerms(base);
  const rnd=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,'0')).join('');
  const row=q?{...q,...base}:{...base,id:'q'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),token:rnd(),ref:nextQRef(),enquiry:enq&&enq.id||null};
  const btn=g('qf').querySelector('[type=submit]');btn.disabled=true;g('qfErr').textContent='';
  try{await CLOUD.saveQuote(row);F.innerHTML='';renderBookings();toast(q?`Quote ${row.ref} updated. The customer sees the new version.`:`Quote ${row.ref} created. Copy the link or email it.`,'check')}
  catch(x){btn.disabled=false;err(/QUOTE_LOCKED/.test(x.message)?'This quote has been accepted, so it can no longer be changed. Cancel it and make a new one.':'Could not save: '+(x.message||'try again'))}};
 F.scrollIntoView({behavior:'smooth',block:'start'});setTimeout(()=>g('qfName').focus({preventScroll:true}),300)}
function renderHQ(){renderBundles();renderCheckoutRules();renderRewardsAdmin();renderCosts();renderPricingModel();renderMachines();renderAutoDel();const o=outlet(),all=S.orders,rev=all.reduce((s,x)=>s+x.total,0);
 $('#hqstats').innerHTML=(FEATURES.franchise?kpi('store','Outlets',S.outlets.length):'')+kpi('cal','Events',S.events.length)+kpi('heart','Pieces made',all.reduce((s,x)=>s+pcsCount(x),0))+kpi('money',FEATURES.franchise?'Network revenue':'Revenue',money(rev))+(FEATURES.franchise?kpi('tag','Royalty due',money(S.outlets.reduce((s,ou)=>s+all.filter(x=>x.outlet===ou.id).reduce((a,x)=>a+x.total,0)*ou.royalty/100,0))):'');
 $('#spect').innerHTML=Object.values(SPECS).map(s=>`<tr><td><div class="row" style="flex-wrap:nowrap;gap:12px"><span style="flex:none">${shapeArt(s,40)}</span><span><b>${esc(s.name)}</b><div class="mut">${s.shape==='circle'?'Circle':'Rounded square, '+esc(s.radius)+' mm corners'}</div></span></div></td><td class="n">${esc(s.print)} mm</td><td class="n">${esc(s.cut)} mm</td><td class="n">${esc(s.face)} mm ${s.wraps?'wraps':'flat'}</td><td class="n">${esc(s.safe)} mm</td><td class="n">${esc(s.per)}</td></tr>`).join('');
 $('#prodt').innerHTML=PRODUCTS.filter(p=>!p.custom).map(p=>`<tr><td><b>${esc(p.name)}</b><div class="mut">${esc(p.sub)}</div></td><td>${esc(SPECS[p.spec].name)}</td><td class="n">${money(p.price)}</td><td><input type="number" min="0" step="0.5" data-pr="${p.id}" value="${price(p,o)}" aria-label="${esc(p.name)} price" style="max-width:130px"></td></tr>`).join('');
 $$('[data-pr]').forEach(i=>i.onchange=()=>{const v=+i.value,p=PROD(i.dataset.pr);if(v===p.price)delete o.prices[p.id];else o.prices[p.id]=v;save();toast(`${p.name} price saved for ${o.name}.`,'tag')});
 $('#outc').innerHTML=S.outlets.map(x=>{const s=all.filter(r=>r.outlet===x.id).reduce((a,r)=>a+r.total,0);return `<div class="panel ocard"><div class="row" style="justify-content:space-between"><span class="code" style="flex:none">${esc(x.code)}</span>${x.id===S.cur?'<span class="chip st-ready" style="flex:none">Open now</span>':''}</div><h2 style="margin:6px 0 2px">${esc(x.name)}</h2><div class="mut">${esc(x.domain||'No domain yet')}</div>
  <div class="nums" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:14px 0"><div><span class="mut">Events</span><b style="display:block;font-size:20px">${S.events.filter(e=>e.outlet===x.id).length}</b></div><div><span class="mut">Staff seats</span><b style="display:block;font-size:20px">${x.staff}</b></div><div><span class="mut">Sales</span><b style="display:block;font-size:20px">${money(s)}</b></div><div><span class="mut">Royalty ${x.royalty}%</span><b style="display:block;font-size:20px">${money(s*x.royalty/100)}</b></div></div>
  <button class="btn sm block" data-go="${esc(x.id)}">${I('store')}Open this outlet</button></div>`}).join('');
 $$('[data-go]').forEach(b=>b.onclick=()=>{S.cur=b.dataset.go;if(!S.ev[S.cur])S.ev[S.cur]='auto';save();resetGuest();renderAll();toast('Switched to '+outlet().name,'store')});
 renderBookings();
 $('#pin').value=curPin();$('#ret').value=S.retention||30;$('#shopDel').hidden=!isSuper();const old=oldOrders();$('#purgeMsg').textContent=old.length?`${old.length} shipped Shop order${old.length>1?'s are':' is'} older than ${S.retention||30} days. Download any proof packs first.`:'No shipped Shop orders older than '+(S.retention||30)+' days.'}
// Shop order photos (HQ only): shipped Shop orders older than the set number of days, and at least 12 hours after shipping.
const oldOrders=()=>S.orders.filter(o=>!o.purged&&o.status==='collected'&&(isShopOrder(o)||!!o.fulfil)&&Date.now()-o.t>(S.retention||30)*864e5&&Date.now()>=delFrom(o));
$('#addo').onsubmit=e=>{e.preventDefault();const n=$('#on').value.trim();if(!n)return;const code=($('#ocode').value.trim()||n.replace(/[^A-Za-z]/g,'').slice(0,3)).toUpperCase();
 S.outlets.push({id:'o'+Date.now().toString(36),code,name:n,domain:$('#od').value.trim(),royalty:+$('#or').value||0,staff:1,prices:{}});ensureWalkins();save();e.target.reset();renderAll();toast('Outlet created with all master specs and products.','store')};
$('#ret').onchange=e=>{S.retention=Math.max(1,+e.target.value||30);save();renderHQ()};
$('#purge').onclick=async()=>{const b=$('#purge'),old=oldOrders(),days=S.retention||30;if(!isSuper())return;if(!old.length){toast('Nothing to delete.','check');return}
 const typed=await confirmDelete({n:old.length,label:`${old.length} shipped Shop order${old.length>1?'s':''} older than ${days} days`});if(typed!=='DELETE')return;
 b.disabled=true;try{let n=0,failed=0;if(CLOUD&&CLOUD.on){({purged:n,failed}=await CLOUD.deleteShopPhotos(days,typed))}else{const now=Date.now();old.forEach(o=>{o.items.forEach(i=>i.img=null);o.phone='';o.purged=true;o.purgedAt=now});n=old.length;save()}
  renderAll();toast(failed?`Deleted photos from ${n} Shop order${n===1?'':'s'}. ${failed} could not be deleted; try again.`:`Deleted photos and mobiles from ${n} Shop order${n===1?'':'s'}.`,failed?'x':'trash')}
 catch(e){toast('Delete failed: '+(e.message||e),'x')}finally{if(b.isConnected)b.disabled=false}};
$('#pin').onchange=e=>{if(/^\d{4,6}$/.test(e.target.value)){const o=outlet();if(o)o.pin=e.target.value;S.pin=e.target.value;save();toast('PIN updated for this outlet.','lock')}else toast('PIN must be 4 to 6 digits.','x')};
$('#kiosk').onclick=()=>{if(!/^\d{4,6}$/.test(curPin())){toast('Set a staff PIN (4 to 6 digits) first, so guests cannot leave kiosk mode.','lock');const p=$('#pin');if(p){p.scrollIntoView({block:'center'});p.focus()}return}KIOSK.on(true);document.body.classList.add('kiosk','guestmode');g.staff=false;resetGuest();go('guest')};
function guestMode(preview){document.body.classList.add('guestmode');document.body.classList.toggle('preview',!!preview);resetGuest();go('guest')}
$('#prevBtn').onclick=()=>{g.staff=false;guestMode(true)};$('#exitPrev').onclick=()=>{document.body.classList.remove('guestmode','preview');g.staff=false;resetGuest();renderAll()};
function staffCapture(){g.staff=true;guestMode(true);step('item')}
const buzz=ms=>{try{navigator.vibrate&&navigator.vibrate(ms)}catch(e){}};
$('#lock').onclick=()=>{$('#pinIn').value='';$('#pinMsg').textContent='';$('#pinpad').classList.add('on');$('#pinIn').focus()};
$('#pinCancel').onclick=()=>$('#pinpad').classList.remove('on');
const PINL={get(){try{return JSON.parse(localStorage.getItem('snv_pinlock')||'{}')}catch(e){return {}}},set(v){try{localStorage.setItem('snv_pinlock',JSON.stringify(v))}catch(e){}}};
$('#pinOk').onclick=()=>{const L=PINL.get(),now=Date.now(),msg=$('#pinMsg'),pin=curPin();
 if((L.until||0)>now){msg.textContent=`Too many wrong tries. Try again in ${Math.ceil((L.until-now)/60000)} min.`;return}
 const leave=()=>{PINL.set({});KIOSK.on(false);document.body.classList.remove('kiosk','guestmode');$('#pinpad').classList.remove('on')};
 // No PIN can be known on a device that isn't signed in as staff; leaving kiosk there only shows the public site.
 if(!pin){if(!(CLOUD&&CLOUD.me))return leave();msg.textContent='No staff PIN is set for this outlet. Set one in Settings.';return}
 if($('#pinIn').value===pin)return leave();
 const n=(L.fails||0)+1,lock=n>=5?60000*2**Math.min(n-5,5):0;PINL.set({fails:n,until:lock?now+lock:0});$('#pinIn').value='';
 msg.textContent=lock?`Too many wrong tries. Try again in ${Math.round(lock/60000)} min.`:`Wrong PIN. ${5-n} tr${5-n===1?'y':'ies'} left before a pause.`};
$('#pinIn').onkeydown=e=>{if(e.key==='Enter')$('#pinOk').click()};

// Stacked (mobile) tables show each cell's column name. Fill it in from the header wherever a cell has none.
function labelStacks(){$$('table.stack').forEach(t=>{const h=[...t.querySelectorAll('thead th')].map(th=>th.textContent.trim());t.querySelectorAll('tbody tr').forEach(tr=>{[...tr.children].forEach((td,i)=>{if(td.tagName==='TD'&&!td.hasAttribute('data-l')&&!td.hasAttribute('colspan')&&h[i])td.setAttribute('data-l',h[i])})})})}
function renderAll(){renderCtx();setTimeout(checkPlanExpiry,0);setTimeout(labelStacks,0);({guest:renderGuest,dash:renderDash,booth:renderBooth,orders:renderOrders,events:renderEvents,users:renderUsers,hq:renderHQ})[view]();renderServe()}
function route(){document.body.classList.remove('booting');CLOUD.lockUI();let h=location.hash.slice(1);if(h==='pricing')h='shop';if(h in SITE_PATH){history.replaceState(history.state,'',SITE_PATH[h]+location.search);h=''}if(!h)h=pathPage()||'';_lastR=location.href;if(!h&&/^\/admin\/?$/.test(location.pathname))h='staff';if(CLOUD.authFlow){CLOUD.showLogin('setpw');return}CLOUD.hideLogin();
 if(h.startsWith('tv-')){hideSite();startTV(h.slice(3));return}stopTV();
 if(h.startsWith('kiosk-')){hideSite();startKiosk(h.slice(6));return}if(isPubKiosk()){document.body.classList.remove('kiosk','kioskpub','guestmode');keepAwake(false)}
 const SITE={'':'home',home:'home',activations:'act',story:'story',shop:'shop',how:'how',operators:'operators',login:'login',account:'account',delivery:'info',reprints:'info',terms:'info',privacy:'info',vendorterms:'info',contact:'info',faq:'info',track:'track',rewards:'rewards',quote:'quote'};if(h in SITE){showSite(SITE[h],h);return}
 if(/^(paid|unpaid)-[a-z0-9]{4,32}$/.test(h)){const k=h.indexOf('-');ACCT_FOCUS={mode:h.slice(0,k),id:h.slice(k+1)};showSite('account');return}
 if(h==='plan-ok'||h==='plan-cancel'){history.replaceState(null,'','/admin#staff');if(h==='plan-ok')planReturn();else setTimeout(()=>toast('Payment cancelled. Your plan has not changed.','x'),300);h='staff'}
 if(h.startsWith('order-')){location.replace('#shop');return}if(h==='order'||h.startsWith('bundle-')){CLOUD.hideLogin();hideSite();startOnline(h.startsWith('bundle-')?h.slice(7):'');return}
 CLOUD.hideLogin();hideSite();if(h==='start'){S.ev[S.cur]=S.ev[S.cur]||'auto';g.staff=false;guestMode(false);document.body.classList.add('fromsite');return}
 if(h==='staff'){if(!CLOUD.staffOK()){CLOUD.showLogin();return}CLOUD.hideLogin();document.body.classList.remove('guestmode','preview','kiosk','fromsite');go(view==='guest'?'booth':view);return}
 fromHash()}
function startOnline(bid){const ev=S.events.find(e=>e.type==='online');if(!ev){location.replace('#shop');return}S.cur=ev.outlet;S.ev[ev.outlet]=ev.id;g.staff=false;guestMode(false);document.body.classList.add('fromsite','online');
 const had=restoreCart();
 if(bid){const b=BUN(bid);if(!b||!b.active){location.replace('#shop');return}
  track('bundle_selected',{bundle:bid,size:b.size,price:b.price});
  if(g.bundle!==bid){const keep=g.cart.filter(c=>b.prods.includes(c.prod));if(keep.length<g.cart.length)toast(`${g.cart.length-keep.length} photo${g.cart.length-keep.length>1?'s are':' is'} not part of ${b.name} and ${g.cart.length-keep.length>1?'were':'was'} removed`,'image');g.cart=keep;g.bundle=bid;g.lastSlot=null;g.moreOk=false;saveCart()}
  step('bundle');return}
 if(had&&g.bundle&&BUN(g.bundle)){const b=BUN(g.bundle);step(g.cart.length>=b.size?'review':'bundle');return}
 location.replace('#shop')}
function fromHash(){const h=location.hash.slice(1);if(h.startsWith('shop-')){const o=S.outlets.find(x=>x.id===h.slice(5));if(o){S.cur=o.id;S.ev[o.id]='auto';guestMode(false)}return}if(h.startsWith('ev-')){const e=evOf(h.slice(3));if(e){S.cur=e.outlet;S.ev[e.outlet]=e.id;guestMode(false)}}}
window.addEventListener('hashchange',route);
setInterval(()=>{if(purgeExpiredEvents()&&view!=='guest')renderAll()},36e5);
setInterval(()=>{if(view!=='guest')return;if(g.step==='done'){const od=S.orders.find(x=>x.id===g.done);if(od&&od.status!==g.lastSt)renderDone()}else if(g.step==='mine'){const sig=MINE.get().map(id=>(S.orders.find(o=>o.id===id)||{}).status).join();if(sig!==g.mineSig){g.mineSig=sig;renderMine()}}},1500);
const bc='BroadcastChannel' in window?new BroadcastChannel('clk-sync'):null;
if(bc)bc.onmessage=()=>(CLOUD&&CLOUD.on&&CLOUD.me)?null:DB.get().then(v=>{if(!v)return;const keep={cur:S.cur,ev:S.ev};Object.assign(S,v,keep);if(view!=='guest')renderAll();else{renderCtx();if(g.step==='done'||g.step==='mine'){const od=S.orders.find(x=>x.id===g.done);if(g.step==='mine'||!od||od.status!==g.lastSt)renderGuest()}}}).catch(()=>{});
// ===== cloud: Supabase backend =====
// Active only when /api/config.js supplies a Supabase URL and anon key (see README).
// Without them the app runs exactly as the prototype: everything stays in this browser.
var CLOUD = (() => {
  const cfg = window.MZ_CONFIG || {};
  const C = { on: false, me: null, user: null, pieces: {}, img: {}, authFlow: null };
  // Without Supabase the staff area only opens on this computer during development (localhost).
  const devHost = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  C.staffOK = () => C.on ? !!C.me : devHost;
  C.lockUI = () => { document.body.classList.toggle('locked', !C.staffOK()); document.body.classList.toggle('basicstaff', !!(C.me && C.me.role === 'staff')) };

  // ---------- staff sign-in screen (also shown, locked, when Supabase is not set up)
  function card(mode, note) {
    let d = $('#mzLogin');
    if (!d) { d = document.createElement('div'); d.id = 'mzLogin'; document.body.appendChild(d) }
    const head = `<img src="${LOGO}" alt="Snavvo">`;
    const back = `<a class="mzl-back" href="/">Back to the website</a>`;
    const forms = {
      off: `<h2>Staff area locked</h2><p class="mut">Staff sign-in isn't switched on for this site yet. Ask the site owner to connect the database.</p>`,
      signin: `<h2>Operator sign in</h2><p class="mut" id="mzlMsg">${note || 'For Snavvo operators only. Customers can sign in from the website.'}</p>
        <form id="mzlForm" class="form"><label class="fld">Email<input id="mzlEmail" type="email" autocomplete="username" required></label>
        <label class="fld">Password<input id="mzlPass" type="password" autocomplete="current-password" required></label>
        <button class="btn p">Sign in</button><button type="button" class="btn ghost" id="mzlForgot">Forgot password?</button></form>`,
      forgot: `<h2>Reset your password</h2><p class="mut" id="mzlMsg">Enter your staff email and we'll send you a link to set a new password.</p>
        <form id="mzlForm" class="form"><label class="fld">Email<input id="mzlEmail" type="email" autocomplete="username" required></label>
        <button class="btn p">Send reset link</button><button type="button" class="btn ghost" id="mzlBack">Back to sign in</button></form>`,
      mfa: `<h2>Two-step sign-in</h2><div id="mzlMfa"><p class="mut">Loading…</p></div>`,
      setpw: `<h2>${C.authFlow === 'invite' ? 'Welcome to Snavvo' : 'Set a new password'}</h2><p class="mut" id="mzlMsg">${C.authFlow === 'invite' ? 'Choose a password for your staff account.' : 'Choose a new password for your staff account.'}</p>
        <form id="mzlForm" class="form"><label class="fld">New password<input id="mzlPass" type="password" autocomplete="new-password" minlength="8" required></label>
        <label class="fld">Type it again<input id="mzlPass2" type="password" autocomplete="new-password" minlength="8" required></label>
        <button class="btn p">Save password</button></form>`,
    };
    d.innerHTML = `<div class="mzl-card">${head}${forms[mode]}${back}<p class="pby">Powered by Custominations</p></div>`;
    d.classList.add('on'); document.body.classList.add('locked');
    if (typeof hideSite === 'function') hideSite();
    return d;
  }
  C.showLogin = mode => { if (!mode && C.pendingMe && typeof showMfa === 'function') return showMfa(); const m = C.on ? (mode || (C.authFlow ? 'setpw' : 'signin')) : 'off'; card(m, m === 'signin' && C.user && !C.me ? `You're signed in as ${C.user.email}, which is a customer account. This page is for Snavvo operators.` : undefined); if (C.on) wire(); const f = $('#mzLogin input'); if (f) setTimeout(() => f.focus(), 50) };
  C.hideLogin = () => { const d = $('#mzLogin'); if (d) d.classList.remove('on') };
  let wire = () => {};
  // ---------- plans: tier lives on profiles.tier; can('feature') checks PLAN_FEATURES
  C.profile = null;
  C.tier = () => (C.profile && C.profile.tier) || 'free';
  C.can = feature => TIER_RANK[C.tier()] >= TIER_RANK[PLAN_FEATURES[feature] || 'free'];
  C.isOperator = () => !!C.me || !!(C.profile && C.profile.role === 'operator');
  const authEvent = () => { try { window.dispatchEvent(new Event('snv-auth')) } catch (e) {} };
  if (!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase && window.supabase.createClient)) return C;

  // Invite and password-reset emails land here with a token in the address.
  const authHash = /access_token=|error_description=/.test(location.hash) ? Object.fromEntries(new URLSearchParams(location.hash.slice(1))) : null;
  if (authHash && /^(invite|recovery)$/.test(authHash.type || '')) C.authFlow = authHash.type;
  if (authHash && /^(signup|email|magiclink)$/.test(authHash.type || '')) C.verified = true;
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  C.on = true; C.sb = sb;
  // Bot protection (Cloudflare Turnstile). Off until TURNSTILE_SITE_KEY is set in Vercel; then switch on Captcha in
  // Supabase → Authentication → Attack Protection with the matching secret key. Every sign-in call below carries a token.
  const TS_KEY = cfg.turnstileSiteKey || '';
  let tsLoad = null;
  const loadTs = () => (tsLoad = tsLoad || new Promise((ok, no) => { if (window.turnstile) return ok(); const sc = document.createElement('script'); sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; sc.async = true; sc.onload = ok; sc.onerror = () => { tsLoad = null; no(new Error('Bot check could not load. Check your connection.')) }; document.head.appendChild(sc) }));
  const captcha = async () => {
    if (!TS_KEY) return undefined;
    await loadTs();
    let box = document.getElementById('tsBox');
    if (!box) { box = document.createElement('div'); box.id = 'tsBox'; box.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:300'; document.body.appendChild(box) }
    return new Promise((ok, no) => {
      const id = window.turnstile.render(box, { sitekey: TS_KEY, appearance: 'interaction-only', callback: t => { setTimeout(() => { try { window.turnstile.remove(id) } catch (e) {} }, 0); ok(t) }, 'error-callback': () => { try { window.turnstile.remove(id) } catch (e) {} no(new Error('Bot check failed. Please try again.')) } });
    });
  };
  const withCaptcha = async (opts = {}) => { const t = await captcha(); return t ? { ...opts, captchaToken: t } : opts };

  // Invisible bot check for booth orders. Guests order without logging in, so the check runs quietly in the background
  // from the moment the order page opens; by the time they tap Place order a pass is usually ready. If not (weak Wi-Fi),
  // the order still goes through and the booth sees it marked Unverified. Only shows a tick box to suspicious traffic.
  const bp = { id: null, token: null, at: 0, waiting: [] };
  C.boothCheckStart = async () => {
    if (!TS_KEY || bp.id !== null) return;
    bp.id = 'starting';
    try {
      await loadTs();
      let box = document.getElementById('tsBooth');
      if (!box) { box = document.createElement('div'); box.id = 'tsBooth'; box.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:300'; document.body.appendChild(box) }
      const done = t => { bp.token = t; bp.at = Date.now(); bp.waiting.splice(0).forEach(f => f(t)) };
      bp.id = window.turnstile.render(box, { sitekey: TS_KEY, appearance: 'interaction-only', 'refresh-expired': 'auto', callback: done,
        'expired-callback': () => { bp.token = null }, 'error-callback': () => { done(null); return true } });
    } catch (e) { bp.id = null }
  };
  const boothToken = () => new Promise(ok => {
    if (bp.token && Date.now() - bp.at < 280e3) return ok(bp.token);
    if (bp.id === null) return ok(null);
    bp.waiting.push(ok); setTimeout(() => ok(null), 4000);
  });
  const boothTokenUsed = () => { bp.token = null; try { if (bp.id && bp.id !== 'starting') window.turnstile.reset(bp.id) } catch (e) {} };

  // ---------- local identity for guests (lets a phone see only its own orders)
  // Kiosk iPads: each guest gets a fresh token, so one guest never sees another's order.
  C.newGuest = () => { try { localStorage.removeItem('mz_gtoken'); localStorage.removeItem('clk_mine') } catch (e) {} };
  C.token = () => {
    let t = null; try { t = localStorage.getItem('mz_gtoken') } catch (e) {}
    if (!t) {
      if (crypto.randomUUID) t = crypto.randomUUID();
      else { const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128; const h = [...b].map(x => x.toString(16).padStart(2, '0')).join(''); t = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}` }
      try { localStorage.setItem('mz_gtoken', t) } catch (e) {}
    }
    return t;
  };

  // ---------- a clean start (no sample data) for a live site
  C.cleanStart = () => {
    S.outlets = [{ id: 'hq', code: 'SNV', name: 'Snavvo', domain: location.host, royalty: 0, staff: 1, prices: {} }];
    S.events = []; S.orders = []; S.sheets = []; S.enquiries = []; S.quotes = []; S.cur = 'hq'; S.ev = { hq: 'auto' };
    ensureWalkins();
  };
  C.cleanStart();

  // ---------- config: public part (outlets, events, prices) and staff-only part
  // Private fields: kept out of the public settings. Each outlet's go to its own outlet_private row (that outlet's staff + HQ only).
  const EV_PRIV = ['client', 'contact', 'claim'], OUT_PRIV = ['royalty', 'staff', 'pin', 'vendorTerms'];
  const sig = { pub: null, priv: null, hq: null, op: {} };
  function split() {
    const evPrivate = {}, outPrivate = {};
    const events = S.events.map(e => { const o = { ...e }; EV_PRIV.forEach(k => { if (k in o) { (evPrivate[e.id] = evPrivate[e.id] || {})[k] = o[k]; delete o[k] } }); return o });
    const outlets = S.outlets.map(x => { const o = { ...x }; OUT_PRIV.forEach(k => { if (k in o) { (outPrivate[x.id] = outPrivate[x.id] || {})[k] = o[k]; delete o[k] } }); return o });
    return { pub: { outlets, events, bundles: S.bundles || [], shopRules: S.shopRules || { cap: true }, planRules: S.planRules || {}, machines: S.machines || { std: {}, custom: [] }, retention: S.retention || 30 }, opriv: outletPriv(evPrivate, outPrivate), hq: { coupons: S.coupons || [], costs: S.costs || {}, crmOptOut: S.crmOptOut || [] } };
  }
  // { <outlet id>: { out: {...}, ev: { <event id>: {...} } } } for every outlet, from the split-off private fields.
  function outletPriv(evPrivate, outPrivate) {
    const rows = {};
    S.outlets.forEach(o => { rows[o.id] = { out: { ...(outPrivate[o.id] || {}) }, ev: {} } });
    S.events.forEach(e => { if (e.outlet && rows[e.outlet] && evPrivate[e.id]) rows[e.outlet].ev[e.id] = evPrivate[e.id] });
    return rows;
  }
  function applyOutletPriv(id, d) {
    if (!d) return;
    const o = S.outlets.find(x => x.id === id); if (o) Object.assign(o, d.out || {});
    S.events.forEach(e => { if (e.outlet === id && d.ev && d.ev[e.id]) Object.assign(e, d.ev[e.id]) });
  }
  const myOutlets = () => C.me && C.me.role === 'hq' ? S.outlets.map(o => o.id) : (C.me && C.me.outlet_id ? [C.me.outlet_id] : []);
  function applyPub(p) {
    if (!p || !Array.isArray(p.outlets) || !p.outlets.length) return;
    const keep = (arr, keys) => Object.fromEntries(arr.map(x => [x.id, Object.fromEntries(keys.filter(k => x[k] !== undefined).map(k => [k, x[k]]))]));
    const ke = keep(S.events, EV_PRIV), ko = keep(S.outlets, OUT_PRIV);
    S.outlets = p.outlets.map(o => ({ ...o, ...(ko[o.id] || {}) }));
    S.events = (p.events || []).map(e => ({ ...e, ...(ke[e.id] || {}) }));
    S.retention = p.retention || 30;
    if (Array.isArray(p.bundles)) S.bundles = p.bundles;
    S.shopRules = p.shopRules && typeof p.shopRules === 'object' ? p.shopRules : { cap: true };
    S.planRules = p.planRules && typeof p.planRules === 'object' ? p.planRules : {};
    if (p.machines && typeof p.machines === 'object') S.machines = p.machines;
    syncMachines();
    ensureWalkins();
    if (C.me && C.me.outlet_id && S.outlets.find(o => o.id === C.me.outlet_id)) S.cur = C.me.outlet_id;
    if (!S.outlets.find(o => o.id === S.cur)) S.cur = S.outlets[0].id;
    if (!S.ev[S.cur]) S.ev[S.cur] = 'auto';
  }
  // HQ-only settings (hq_private): coupons, costs, marketing opt-outs. Other staff never receive these.
  function applyHq(p) {
    if (!p) return;
    if (Array.isArray(p.coupons)) S.coupons = p.coupons;
    if (p.costs && typeof p.costs === 'object') S.costs = p.costs;
    if (Array.isArray(p.crmOptOut)) S.crmOptOut = p.crmOptOut;
  }
  const isHqMe = () => !!(C.me && C.me.role === 'hq');


  // ---------- orders: photos go to Storage, everything else to the orders table
  const snap = new Map(), sheetIds = new Set();
  const stripItems = o => ({ ...o, items: (o.items || []).map(({ img, ...r }) => r) });
  const row = o => ({ id: o.id, outlet: o.outlet, event: o.event || null, no: o.no, ref: o.ref, status: o.status, data: stripItems(o) });
  const rsig = o => JSON.stringify(row(o));
  const skey = s => `${s.outlet}:${s.id}:${s.t}`;
  function fromRow(r) {
    const prev = S.orders.find(x => x.id === r.id);
    const o = { ...r.data, id: r.id, outlet: r.outlet, event: r.event, no: r.no, ref: r.ref, status: r.status, printed: (r.data && r.data.printed) || {} };
    o.items = (o.items || []).map((it, i) => ({ ...it, img: (prev && prev.items[i] && prev.items[i].imgPath === it.imgPath && prev.items[i].img) || C.img[it.imgPath] || (it.imgPath ? BLANK : null) }));
    return o;
  }
  const toDataURL = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(b) });
  const pending = new Map();
  function getImg(path) {
    if (C.img[path]) return Promise.resolve(C.img[path]);
    if (!pending.has(path)) pending.set(path, (async () => {
      try {
        const { data, error } = await sb.storage.from('photos').download(path);
        if (error) throw error;
        C.img[path] = await toDataURL(data);
        S.orders.forEach(o => o.items.forEach(it => { if (it.imgPath === path) it.img = C.img[path] }));
        rerender();
      } catch (e) { console.warn('photo', path, e) } finally { pending.delete(path) }
    })());
    return pending.get(path);
  }
  // Loads photos for the given orders, four at a time. Awaited before proof packs.
  C.ensureImgs = async (orders) => {
    const paths = [...new Set(orders.flatMap(o => o.items.map(it => it.imgPath).filter(p => p && !C.img[p])))];
    let i = 0; const work = async () => { while (i < paths.length) await getImg(paths[i++]) };
    await Promise.all([work(), work(), work(), work()]);
  };
  const recent = () => S.orders.filter(o => o.status !== 'collected' || Date.now() - o.t < 2 * 864e5);
  let rr; function rerender() { clearTimeout(rr); rr = setTimeout(refresh, 250) }
  function refresh() {
    try {
      if (view !== 'guest') renderAll();
      else { renderCtx(); if (g.step === 'item') renderGuest() }
    } catch (e) { console.warn(e) }
  }

  async function fetchAll(table, order = 'created_at') {
    const out = []; for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from(table).select('*').order(order).range(from, from + 999);
      if (error) throw error; out.push(...data); if (data.length < 1000) return out;
    }
  }

  // Guest or staff places an order. The server assigns the order number.
  C.placeOrder = async (od, refPrefix, claim) => {
    for (let i = 0; i < od.items.length; i++) {
      const it = od.items[i]; if (!it.img) continue;
      const path = `orders/${od.outlet}/${od.id}/${i + 1}.jpg`;
      const blob = await (await fetch(it.img)).blob();
      const { error } = await sb.storage.from('photos').upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: false });
      if (error && !/exists|duplicate/i.test(error.message || '')) throw new Error('UPLOAD:' + error.message);
      it.imgPath = path; C.img[path] = it.img;
    }
    const ev = (S.events || []).find(x => x.id === od.event);
    if (TS_KEY && !C.me && ev && ev.type !== 'online') {
      // Booth guest: hand the background check to the server, which records a one-time pass for this order.
      const t = await boothToken();
      if (t) { try { const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 5000);
        await fetch('/api/booth-pass', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: t, orderId: od.id }), signal: ctl.signal });
        clearTimeout(tm) } catch (e) { } }
      boothTokenUsed();
    }
    const { data, error } = await sb.rpc('place_order', { p_order: { ...stripItems(od), refPrefix, claim: claim || '' }, p_token: C.token() });
    if (error) throw new Error(error.message || 'ORDER_FAILED');
    Object.assign(od, { no: data.no, ref: data.ref, pay: data.pay, paid: data.pay === 'prepaid' || data.pay === 'comp', printed: {} });
    snap.set(od.id, rsig(od));
    if (C.me) C.pieces = {};
    return od;
  };
  C.errMsg = e => {
    const m = String((e && e.message) || e || '');
    if (m.includes('COMP_LIMIT')) { const n = +(m.split('COMP_LIMIT:')[1] || 0) || 0; return n ? `Only ${n} complimentary keepsake${n > 1 ? 's are' : ' is'} left. Please remove some.` : 'All complimentary keepsakes for this event have been made. Thank you!' }
    if (m.includes('CLAIM_INVALID')) return 'That claim code is not valid for this event.';
    if (m.includes('QUOTA')) return 'Your claim code covers fewer pieces. Remove some or pay at the booth.';
    if (m.includes('UPLOAD')) return 'Your photo could not be uploaded. Check your connection and try again.';
    if (m.includes('EVENT_CLOSED')) return 'Ordering is closed right now. Please check the event times at the booth.';
    if (m.includes('GUEST_LIMIT')) { const n = +(m.split('GUEST_LIMIT:')[1] || 0) || 0; return `Each guest can order up to ${n || 'a few'} keepsake${n === 1 ? '' : 's'}. Friends can order on their own phone or at the iPad.` }
    if (m.includes('ONE_ORDER')) return 'You already have an order being made. You can order again once it is ready.';
    if (m.includes('NAME_REQUIRED')) return 'Please enter your name so we can call you.';
    if (m.includes('BAD_BUNDLE')) return 'That bundle is no longer available. Please go back to the Shop and choose another.';
    if (m.includes('BUNDLE_SIZE')) { const n = +(m.split('BUNDLE_SIZE:')[1] || 0) || 0; return `This bundle needs ${n || 'more'} photos. Please fill every slot.` }
    if (m.includes('BUNDLE_ITEM')) return 'One of your keepsakes is not part of this bundle. Please remove it and try again.';
    if (m.includes('LOGIN_REQUIRED')) return 'Please sign in to place your order.';
    if (m.includes('VERIFY_FAILED')) return "We couldn't confirm this order automatically. Please ask the booth staff to place it for you.";
    { const k = (m.match(/(CODE_INVALID|COUPON_[A-Z_]+(?::[\d.]+)?|REF_[A-Z_]+(?::[\d.]+)?)/) || [])[1]; if (k && typeof RW_ERR === 'function' && RW_ERR(k)) return RW_ERR(k) + ' Remove or change the code to continue.' }
    if (m.includes('BAD_OUTLET') || m.includes('BAD_EVENT')) return 'This shop is not set up yet. Please ask our staff.';
    return 'Your order could not be sent. Check your connection and try again.';
  };
  // Snavvo Rewards: what the checkout shows before the order (the order itself is priced again in place_order).
  C.previewRewards = async (sub, items, code, contact) => { const { data, error } = await sb.rpc('preview_rewards', { p_sub: sub, p_items: items, p_code: code || '', p_contact: contact || {} }); if (error) throw error; return data };
  C.myRewards = async () => { const { data, error } = await sb.rpc('my_rewards'); if (error) throw error; return data };
  C.enquiry = async v => { const { error } = await sb.from('enquiries').insert({ data: v }); if (error) throw error };
  // Private booking quotes. Customers read and accept by the private link only; HQ creates and manages them.
  C.getQuote = async t => { const { data, error } = await sb.rpc('get_quote', { p_token: t }); if (error) throw error; return data };
  C.acceptQuote = async (t, name, agree, version) => { const { data, error } = await sb.rpc('accept_quote', { p_token: t, p_name: name, p_agree: agree, p_version: version }); if (error) throw error; return data };
  const quoteRow = r => ({ id: r.id, token: r.token, enquiry: r.enquiry_id, status: r.status, version: r.version, accepted: r.accepted, payment: r.payment, paidAt: r.paid_at ? Date.parse(r.paid_at) : 0, t: Date.parse(r.created_at), ...r.data });
  const QFIELDS = ['ref', 'name', 'email', 'mobile', 'date', 'start', 'hours', 'venue', 'pkg', 'desc', 'price', 'comp', 'blocks', 'blockPrice', 'blockSize', 'total', 'gstRate', 'expires', 'includes', 'client', 'note', 'terms', 'termsVersion', 'seller', 'internal'];
  C.saveQuote = async q => {
    const data = {}; QFIELDS.forEach(k => { if (q[k] !== undefined) data[k] = q[k] });
    const ex = (S.quotes || []).find(x => x.id === q.id);
    const { error } = ex ? await sb.from('quotes').update({ data }).eq('id', q.id)
      : await sb.from('quotes').insert({ id: q.id, token: q.token, enquiry_id: q.enquiry || null, data });
    if (error) throw error; await C.loadQuotes();
  };
  C.setQuoteStatus = async (id, status) => { const { error } = await sb.from('quotes').update({ status, ...(status === 'paid' ? { payment: { method: 'manual', at: new Date().toISOString(), by: C.user && C.user.email } } : {}) }).eq('id', id); if (error) throw error; await C.loadQuotes() };
  C.loadQuotes = async () => { if (!isHqMe()) { S.quotes = []; return } const { data, error } = await sb.from('quotes').select('*').order('created_at'); if (!error) S.quotes = (data || []).map(quoteRow) };

  // ---------- staff: push local changes (called from save())
  let pushing = false, again = false, retry;
  C.push = async () => {
    if (!C.me) return;
    if (pushing) { again = true; return }
    pushing = true; clearTimeout(retry);
    try {
      const { pub, opriv, hq } = split(), ps = JSON.stringify(pub), hs = JSON.stringify(hq);
      const basic = C.me.role === 'staff';   // basic staff run the booth; event setup is for owners and HQ
      if (ps !== sig.pub && !basic) { const { error } = await sb.from('app_config').upsert({ id: 'main', data: pub }); if (error) throw error; sig.pub = ps }
      if (!basic) for (const id of myOutlets()) {
        const row = opriv[id]; if (!row || !(id in sig.op)) continue;   // only rows we have loaded, so we never overwrite blindly
        const s = JSON.stringify(row); if (s === sig.op[id]) continue;
        const { error } = await sb.from('outlet_private').upsert({ outlet_id: id, data: row, updated_at: new Date().toISOString() }); if (error) throw error; sig.op[id] = s;
      }
      if (isHqMe() && sig.hq !== null && hs !== sig.hq) { const { error } = await sb.from('hq_private').upsert({ id: 'main', data: hq, updated_at: new Date().toISOString() }); if (error) throw error; sig.hq = hs }
      const ids = new Set(), ups = [];
      for (const o of S.orders) {
        ids.add(o.id);
        if (o.purged) {
          const paths = o.items.map(i => i.imgPath).filter(Boolean);
          if (paths.length) { await sb.storage.from('photos').remove(paths); o.items.forEach(i => { i.imgPath = null; i.img = null }) }
        }
        const s = rsig(o); if (snap.get(o.id) !== s) ups.push([o, s]);
      }
      for (let k = 0; k < ups.length; k += 200) {
        const part = ups.slice(k, k + 200);
        const { error } = await sb.from('orders').upsert(part.map(([o]) => row(o)));
        if (error) throw error; part.forEach(([o, s]) => snap.set(o.id, s));
      }
      const dels = [...snap.keys()].filter(id => !ids.has(id));
      if (dels.length) { const { error } = await sb.from('orders').delete().in('id', dels); if (error) throw error; dels.forEach(id => snap.delete(id)) }
      const ns = (S.sheets || []).filter(s => !sheetIds.has(skey(s)));
      if (ns.length) { const { error } = await sb.from('sheets').upsert(ns.map(s => ({ id: skey(s), outlet: s.outlet, data: s }))); if (error) throw error; ns.forEach(s => sheetIds.add(skey(s))) }
      setSync('');
    } catch (e) {
      console.error('cloud save', e); setSync('Not saved yet. Retrying…');
      retry = setTimeout(C.push, 5000);
    } finally { pushing = false; if (again) { again = false; C.push() } }
  };
  function setSync(msg) { const el = $('#syncMsg'); if (el) { el.textContent = msg; el.hidden = !msg } }

  // ---------- staff: load everything for the outlets this login can see
  async function loadProfile() {
    C.profile = null; if (!C.user) return;
    const { data } = await sb.from('profiles').select('*').eq('id', C.user.id).maybeSingle();
    C.profile = data || { id: C.user.id, email: C.user.email, role: 'customer', tier: 'free' };
  }
  // Two-step sign-in (PDPA protection): HQ admins and business owners can see or export customer data, so their login
  // needs an authenticator-app code. Until the session is verified (aal2), C.me stays empty and the portal stays locked;
  // the database and the server functions check the same thing (supabase/migrations/20261222000000_privacy_security.sql).
  const NEEDS_MFA = r => !!r && (r.role === 'hq' || r.role === 'owner');
  async function loadMe() {
    C.me = null; C.pendingMe = null; if (!C.user) return;
    let { data } = await sb.from('staff').select('*').eq('user_id', C.user.id).maybeSingle();
    if (data && NEEDS_MFA(data)) {
      const { data: a } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      if (!a || a.currentLevel !== 'aal2') { C.pendingMe = data; return }
    }
    C.me = data || null;
  }
  async function showMfa() {
    card('mfa'); const box = $('#mzlMfa'); if (!box) return;
    let factorId = null, enroll = null;
    try {
      const { data: lf, error: le } = await sb.auth.mfa.listFactors(); if (le) throw le;
      const ok = ((lf && lf.totp) || []).filter(f => f.status === 'verified');
      if (ok.length) factorId = ok[0].id;
      else {
        for (const f of ((lf && lf.all) || []).filter(f => f.status !== 'verified')) { try { await sb.auth.mfa.unenroll({ factorId: f.id }) } catch (e) {} }
        const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Snavvo ' + new Date().toISOString().slice(0, 16).replace('T', ' ') });
        if (error) throw error; factorId = data.id; enroll = data.totp;
      }
    } catch (e) { box.innerHTML = `<p class="mut">Two-step sign-in could not start: ${esc(e.message || String(e))}. Please try again.</p><button type="button" class="btn ghost" id="mzlOut">Sign out</button>`; $('#mzlOut').onclick = C.signOut; return }
    box.innerHTML = `${enroll ? `<p class="mut">Your role can see customer data, so your login needs two-step sign-in. Scan this code with an authenticator app (Google Authenticator, Microsoft Authenticator or 1Password), then enter the 6-digit code it shows.</p>
      <img class="mzl-qr" id="mzlQr" alt="QR code for your authenticator app" width="180" height="180">
      <p class="mut" style="font-size:13px">Can't scan? Enter this key in the app: <code style="word-break:break-all">${esc(enroll.secret)}</code></p>` : `<p class="mut">Enter the 6-digit code from your authenticator app.</p>`}
      <form id="mzlMfaForm" class="form"><label class="fld">6-digit code<input id="mzlCode" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label>
      <p class="mut" id="mzlMsg" role="alert"></p><button class="btn p">Verify</button><button type="button" class="btn ghost" id="mzlOut">Sign out</button></form>`;
    // Supabase returns the QR as raw SVG markup after a data: prefix; encode it so it can't break the page.
    const qr = $('#mzlQr');
    if (qr && enroll) { const q = String(enroll.qr_code || ''), i = q.indexOf('<svg'); qr.src = i >= 0 ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(q.slice(i)) : q }
    $('#mzlOut').onclick = C.signOut; const inp = $('#mzlCode'); setTimeout(() => inp.focus(), 50);
    $('#mzlMfaForm').onsubmit = async e => {
      e.preventDefault(); const b = e.target.querySelector('.btn.p'), m = $('#mzlMsg'), code = inp.value.replace(/\D/g, '');
      if (code.length !== 6) { m.textContent = 'Enter the 6 digits from your app.'; return }
      b.disabled = true; b.textContent = 'Checking…';
      const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code });
      if (error) { b.disabled = false; b.textContent = 'Verify'; m.textContent = /invalid|expired/i.test(error.message) ? "That code didn't work. Check the time on your phone and try the newest code." : error.message; inp.select(); return }
      openDashboard().catch(err => { b.disabled = false; b.textContent = 'Verify'; m.textContent = 'Could not load your data: ' + err.message });
    };
  }
  // Data access log: best effort, never blocks the export itself.
  C.log = (action, outlet, count, detail) => { if (!C.me) return; sb.rpc('log_action', { p_action: action, p_outlet: outlet || null, p_count: count == null ? null : count, p_detail: detail || {} }).then(() => {}, () => {}) };
  C.auditLog = async () => { const { data, error } = await sb.from('audit_log').select('at,email,action,outlet,count,detail').order('at', { ascending: false }).limit(200); if (error) throw error; return data || [] };
  C.mfaFactors = async () => { const { data } = await sb.auth.mfa.listFactors(); return ((data && data.totp) || []).filter(f => f.status === 'verified') };
  async function loadStaff() {
    const [pv, od, sh, eq, , hp] = await Promise.all([
      sb.from('outlet_private').select('outlet_id,data'),
      fetchAll('orders'), fetchAll('sheets'), fetchAll('enquiries'), C.loadQuotes(),
      isHqMe() ? sb.from('hq_private').select('data').eq('id', 'main').maybeSingle() : Promise.resolve({ data: null }),
    ]);
    // Each outlet row we may see (RLS: our own outlet; HQ: all). An outlet with no row yet can be created by saving.
    if (!pv.error) {
      const got = new Map((pv.data || []).map(r => [r.outlet_id, r.data]));
      got.forEach((d, id) => applyOutletPriv(id, d));
      const rows = split().opriv;
      myOutlets().forEach(id => { sig.op[id] = got.has(id) ? JSON.stringify(rows[id]) : '' });
    }
    // HQ: hq_private loaded (or empty). sig.hq stays null if it could not be read, so we never overwrite it blindly.
    if (isHqMe()) { if (hp && !hp.error) { applyHq(hp.data && hp.data.data); sig.hq = JSON.stringify(split().hq) } }
    S.orders = od.map(fromRow); snap.clear(); S.orders.forEach(o => snap.set(o.id, rsig(o)));
    S.sheets = sh.map(r => r.data); sheetIds.clear(); sh.forEach(r => sheetIds.add(r.id));
    S.enquiries = eq.map(r => ({ ...r.data, id: r.id, t: Date.parse(r.created_at) }));
    if (C.me.outlet_id && S.outlets.find(o => o.id === C.me.outlet_id)) S.cur = C.me.outlet_id;
    C.ensureImgs(recent());
  }

  // ---------- live updates
  let ch;
  function subscribe() {
    if (ch) sb.removeChannel(ch);
    ch = sb.channel('mz-' + Math.random().toString(36).slice(2));
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'app_config' }, p => {
      if (!p.new || !p.new.data) return; const s = JSON.stringify(p.new.data);
      if (s === sig.pub) return; sig.pub = s; applyPub(p.new.data); refresh();
    });
    if (C.me) {
      ch.on('postgres_changes', { event: '*', schema: 'public', table: 'outlet_private' }, p => {
        if (!p.new || !p.new.data || !p.new.outlet_id) return; const id = p.new.outlet_id;
        applyOutletPriv(id, p.new.data); const s = JSON.stringify(split().opriv[id]);
        if (s === sig.op[id]) return; sig.op[id] = s; refresh();
      });
      if (isHqMe()) ch.on('postgres_changes', { event: '*', schema: 'public', table: 'hq_private' }, p => {
        if (!p.new || !p.new.data) return; applyHq(p.new.data); const s = JSON.stringify(split().hq);
        if (s === sig.hq) return; sig.hq = s; refresh();
      });
      if (isHqMe()) ch.on('postgres_changes', { event: '*', schema: 'public', table: 'quotes' }, p => {
        if (!p.new || !p.new.id) return; const q = quoteRow(p.new), i = (S.quotes || []).findIndex(x => x.id === q.id);
        const was = i >= 0 ? S.quotes[i].status : '';
        if (i < 0) (S.quotes = S.quotes || []).push(q); else S.quotes[i] = q;
        if (was && was !== q.status && (q.status === 'accepted' || q.status === 'paid')) toast(`Quote ${q.ref} ${q.status === 'paid' ? 'paid' : 'accepted by ' + ((q.accepted && q.accepted.name) || 'the customer')}`, 'check');
        rerender();
      });
      ch.on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, p => {
        if (p.eventType === 'DELETE') { const id = p.old && p.old.id; S.orders = S.orders.filter(o => o.id !== id); snap.delete(id); return rerender() }
        const o = fromRow(p.new), s = rsig(o);
        if (snap.get(o.id) === s) return;
        const i = S.orders.findIndex(x => x.id === o.id);
        if (i < 0) { S.orders.push(o); if (view === 'booth' && o.status === 'new') toast(`New order #${pad(o.no)} from ${o.name}`, 'cart') } else S.orders[i] = o;
        snap.set(o.id, s); C.ensureImgs([o]); rerender();
      });
    }
    ch.subscribe();
  }

  // ---------- guests: status of their own orders, and complimentary pieces left
  async function pollGuest() {
    if (C.me) return;
    const ids = MINE.get().filter(id => { const o = S.orders.find(x => x.id === id); return o && o.status !== 'collected' });
    let changed = false;
    if (ids.length) {
      const { data } = await sb.rpc('guest_orders', { p_token: C.token(), p_ids: ids });
      (data || []).forEach(r => { const o = S.orders.find(x => x.id === r.id); if (o && (o.status !== r.status || o.paid !== r.paid)) { o.status = r.status; o.paid = r.paid; changed = true } });
    }
    const ev = curEv();
    if (ev && ev.type === 'station') {
      const { data } = await sb.rpc('event_pieces', { p_event: ev.id });
      if (typeof data === 'number' && C.pieces[ev.id] !== data) { C.pieces[ev.id] = data; renderCtx() }
    }
    if (changed) DB.put(S).catch(() => {});
  }
  C.evPieces = ev => C.pieces[ev.id] || 0;

  // ---------- sign in, password reset, invite acceptance
  const openDashboard = async () => {
    C.user = (await sb.auth.getUser()).data.user; await loadMe();
    if (C.pendingMe) return showMfa();
    if (!C.me) { await loadProfile(); authEvent(); card('signin', 'This is the Snavvo operator portal. Your account is a customer account. You can find your orders under My account on the website.'); wire(); return }
    await loadStaff(); if (sig.pub === null && C.me.role === 'hq') C.push();
    subscribe(); updFoot(); C.hideLogin(); C.lockUI();
    if (!/^#?(staff)?$/.test(location.hash)) location.hash = 'staff'; else route();
    if (typeof vendorTermsGate === 'function') setTimeout(vendorTermsGate, 300);
  };
  wire = () => {
    const f = $('#mzlForm'); if (!f) return;
    const msg = t => { const m = $('#mzlMsg'); if (m) m.textContent = t };
    const btn = f.querySelector('.btn.p');
    const busy = (on, label) => { btn.disabled = on; if (label) btn.textContent = label };
    if ($('#mzlForgot')) $('#mzlForgot').onclick = () => { card('forgot'); wire() };
    if ($('#mzlBack')) $('#mzlBack').onclick = () => { card('signin'); wire() };
    f.onsubmit = async e => {
      e.preventDefault();
      if ($('#mzlPass2')) {                               // set password (invite or reset)
        const p1 = $('#mzlPass').value, p2 = $('#mzlPass2').value;
        if (p1.length < 8) return msg('Use at least 8 characters.');
        if (p1 !== p2) return msg('The two passwords do not match.');
        busy(true, 'Saving…');
        const { error } = await sb.auth.updateUser({ password: p1 });
        if (error) { busy(false, 'Save password'); return msg(error.message) }
        C.authFlow = null; msg('Password saved.');
        C.user = (await sb.auth.getUser()).data.user; await loadMe(); await loadProfile(); authEvent();
        if (!C.me) { C.hideLogin(); C.lockUI(); location.hash = 'account'; return }
        return openDashboard().catch(err => msg('Could not load your data: ' + err.message));
      }
      const email = $('#mzlEmail').value.trim();
      if (!$('#mzlPass')) {                               // forgot password
        busy(true, 'Sending…');
        await sb.auth.resetPasswordForEmail(email, await withCaptcha({ redirectTo: location.origin + '/admin' }));
        busy(false, 'Send reset link');
        return msg('If that email belongs to a staff account, a reset link is on its way. Check your inbox.');
      }
      busy(true, 'Signing in…');                            // sign in
      const { error } = await sb.auth.signInWithPassword({ email, password: $('#mzlPass').value, options: await withCaptcha() });
      if (error) { busy(false, 'Sign in'); return msg(/invalid/i.test(error.message) ? 'Wrong email or password.' : error.message) }
      openDashboard().catch(err => { busy(false, 'Sign in'); msg('Could not load your data: ' + err.message) });
    };
  };
  C.signOut = async () => { await sb.auth.signOut(); location.href = '/' };

  // ---------- customer accounts (website Login / My account)
  const authMsg = e => {
    const m = String((e && e.message) || e || '');
    if (/not confirmed/i.test(m)) return 'NOT_CONFIRMED';
    if (/invalid login/i.test(m)) return 'Wrong email or password.';
    if (/already registered|already been registered/i.test(m)) return 'An account with this email already exists. Sign in instead.';
    if (/password/i.test(m) && /least|short|weak/i.test(m)) return 'Use a password with at least 8 characters.';
    if (/signups not allowed|signup is disabled/i.test(m)) return 'New accounts are not open yet. Please try again later.';
    if (/rate limit|too many/i.test(m)) return 'Too many attempts. Please wait a minute and try again.';
    return m || 'Something went wrong. Please try again.';
  };
  C.customer = {
    // PDPA access: everything linked to this login, as a JSON file the customer downloads.
    async exportData() {
      const uid = C.user.id;
      const [pr, od, rc] = await Promise.all([
        sb.from('profiles').select('*').eq('id', uid).maybeSingle(),
        sb.from('orders').select('id,ref,status,created_at,data').eq('user_id', uid).order('created_at'),
        sb.from('reward_credits').select('*').eq('user_id', uid)]);
      const strip = d => { const x = { ...(d || {}) }; delete x.stripe; delete x.plan_fee; delete x.plan_fee_paid; x.items = (x.items || []).map(({ img, imgPath, ...r }) => r); return x };
      return { exported_at: new Date().toISOString(), from: 'Snavvo (Custominations Pte Ltd), snavvo.com',
        account: { id: uid, email: C.user.email || null, created_at: C.user.created_at, last_sign_in_at: C.user.last_sign_in_at },
        profile: pr.data || null, orders: (od.data || []).map(o => ({ ref: o.ref, status: o.status, placed_at: o.created_at, ...strip(o.data) })), reward_credits: rc.data || [] };
    },
    async deleteAccount(typed) {
      const { data: { session } } = await sb.auth.getSession();
      const r = await fetch('/api/account', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (session && session.access_token) }, body: JSON.stringify({ action: 'delete', confirm: typed }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Could not delete your account. Please try again.');
      return true;
    },
    async signUp(name, email, password) {
      const { data, error } = await sb.auth.signUp({ email, password, options: await withCaptcha({ data: { full_name: name }, emailRedirectTo: location.origin + '/' }) });
      if (error) throw new Error(authMsg(error));
      if (data.session) { C.user = data.user; await loadMe(); await loadProfile(); authEvent(); return 'signed-in' }
      return 'check-email';
    },
    async signIn(email, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email, password, options: await withCaptcha() });
      if (error) throw new Error(authMsg(error));
      C.user = data.user; await loadMe(); await loadProfile();
      if (C.me) { await loadStaff(); subscribe(); updFoot(); C.lockUI() }
      authEvent(); return true;
    },
    // Guest checkout: a Supabase anonymous session, so Shop shoppers can pay without making an account first.
    // Returns false when anonymous sign-ins are switched off in Supabase (the shopper is asked to sign in instead).
    async guest() { if (C.user) return true; try { const { data, error } = await sb.auth.signInAnonymously({ options: await withCaptcha() }); if (error || !data || !data.user) return false; C.user = data.user; await loadProfile(); authEvent(); return true } catch (e) { return false } },
    isGuest() { return !!(C.user && (C.user.is_anonymous || !C.user.email)) },
    // Turn a guest into a full account: Supabase emails a confirmation link; afterwards they sign in by email link or set a password.
    async linkEmail(email) { const { data, error } = await sb.auth.updateUser({ email }, { emailRedirectTo: location.origin + '/#account' }); if (error) throw new Error(authMsg(error)); return data },
    async magicLink(email) { const { error } = await sb.auth.signInWithOtp({ email, options: await withCaptcha({ shouldCreateUser: false, emailRedirectTo: location.origin + '/#account' }) }); if (error) throw new Error(authMsg(error)) },
    async resend(email) { const { error } = await sb.auth.resend({ type: 'signup', email, options: await withCaptcha({ emailRedirectTo: location.origin + '/' }) }); if (error) throw new Error(authMsg(error)) },
    async reset(email) { await sb.auth.resetPasswordForEmail(email, await withCaptcha({ redirectTo: location.origin + '/' })) },
    async save(fields) {
      const { error } = await sb.from('profiles').update({ full_name: fields.full_name, phone: fields.phone }).eq('id', C.user.id);
      if (error) throw new Error(authMsg(error)); await loadProfile(); authEvent();
    },
    async saveDelivery(f) {
      if (!C.user) return;
      const delivery = { name: f.name, phone: f.phone, address: f.address, unit: f.unit || '', ...(f.noUnit ? { noUnit: true } : {}), postal: f.postal };
      const { error } = await sb.from('profiles').update({ delivery }).eq('id', C.user.id);
      if (!error && C.profile) C.profile.delivery = delivery;
    },
    async orders() {
      if (!C.user) return [];
      const { data, error } = await sb.from('orders').select('id,ref,status,data,created_at').eq('user_id', C.user.id).order('created_at', { ascending: false }).limit(100);
      if (error) throw error; return data;
    },
    async photo(path) { await getImg(path); return C.img[path] },
    async planInterest(plan) {
      const { error } = await sb.from('enquiries').insert({ data: { kind: 'plan', plan, email: C.user ? C.user.email : '', name: (C.profile && C.profile.full_name) || '', t: Date.now() } });
      if (error) throw error;
    },
  };

  // ---------- customers and plans (operator portal)
  C.renderCustomers = async () => {
    const p = $('#custPanel'); if (!p) return;
    p.hidden = !C.me; if (p.hidden) return;
    const { data, error } = await sb.from('profiles').select('id,email,full_name,role,tier,created_at').order('created_at', { ascending: false }).limit(500);
    if (error) { $('#custt').innerHTML = `<tr><td colspan="4">${esc(error.message)}</td></tr>`; return }
    const hq = C.me.role === 'hq';
    $('#custt').innerHTML = data.length ? data.map(u => `<tr><td><b>${esc(u.full_name || (u.email ? '—' : 'Guest'))}</b><div class="mut">${u.email ? esc(u.email) : 'Guest checkout, no account yet'}</div></td><td>${new Date(u.created_at).toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric' })}</td><td>${u.role === 'operator' ? 'Operator' : 'Customer'}</td>
      <td>${hq ? `<select data-tier="${esc(u.id)}" aria-label="Tier for ${esc(u.email||u.name||'customer')}">${['free', 'basic', 'pro'].map(t => `<option value="${t}"${u.tier === t ? ' selected' : ''}>${{ free: 'Free', basic: 'Basic', pro: 'Pro' }[t]}</option>`).join('')}</select>` : `<span class="tierb ${esc(u.tier)}">${esc(u.tier)}</span>`}</td></tr>`).join('') : '<tr><td colspan="4" class="mut">No customer accounts yet.</td></tr>';
    if (typeof labelStacks === 'function') labelStacks();
    $$('[data-tier]').forEach(sel => sel.onchange = async () => {
      const { error } = await sb.from('profiles').update({ tier: sel.value }).eq('id', sel.dataset.tier);
      toast(error ? error.message : 'Plan updated.', error ? 'x' : 'check');
    });
  };
  function updFoot() {
    const f = $('#sideFoot'); if (!f) return;
    if (!C.me) { f.textContent = 'Live. Sign in to see orders.'; return }
    const role = { hq: 'HQ admin', owner: 'Outlet owner', staff: 'Staff' }[C.me.role] || C.me.role;
    f.innerHTML = `<span>${esc(C.user.email)} · ${role}</span><span id="syncMsg" hidden></span><button class="btn sm" id="soBtn" style="margin-top:8px">Sign out</button>`;
    $('#soBtn').onclick = C.signOut;
  }

  // ---------- team logins (HQ: everyone; outlet owners: their own helpers)
  C.renderTeam = async () => {
    const p = $('#teamPanel'); if (!p) return;
    const hq = !!(C.me && C.me.role === 'hq'), owner = !!(C.me && C.me.role === 'owner' && C.me.outlet_id);
    p.hidden = !(hq || owner); if (p.hidden) return;
    $('#tmTitle').textContent = hq ? 'Team logins' : 'Your helpers';
    $('#tmIntro').textContent = hq
      ? "Enter someone's email, outlet and role. They get an email invite to set a password, then sign in at /admin. HQ admins see every outlet. Outlet owners and staff see only their own outlet's orders and photos."
      : "Add the people who help at your events. They get an email invite, then sign in at /admin. Helpers can take, print and hand out orders at your booth. They can't change your prices, events or settings. Up to 25 helpers.";
    $('#tmOutletL').hidden = !hq; $('#tmRoleL').hidden = !hq;
    if (hq) $('#tmOutlet').innerHTML = S.outlets.map(o => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('');
    else { $('#tmOutlet').innerHTML = `<option value="${esc(C.me.outlet_id)}"></option>`; $('#tmRole').value = 'staff' }
    const { data, error } = await sb.rpc('list_staff');
    if (error) { $('#teamt').innerHTML = `<tr><td colspan="4">${esc(error.message)}</td></tr>`; return }
    const oname = id => (S.outlets.find(o => o.id === id) || {}).name || (id ? id : 'All outlets');
    $('#teamt').innerHTML = data.map(s => `<tr><td>${esc(s.email)}</td><td>${esc(s.role === 'hq' ? 'All outlets' : oname(s.outlet_id))}</td><td>${esc({ hq: 'HQ admin', owner: 'Outlet owner', staff: 'Staff' }[s.role])}</td>
      <td class="n">${s.user_id === C.user.id ? '<span class="mut">You</span>' : (hq || s.role === 'staff') ? `<button class="btn sm" data-rm="${esc(s.user_id)}" data-rme="${esc(s.email)}">Remove</button>` : ''}</td></tr>`).join('');
    if (typeof labelStacks === 'function') labelStacks();
    $$('[data-rm]').forEach(b => b.onclick = async () => {
      if (!confirm(`Remove ${b.dataset.rme || 'this person'} from the team? They can no longer sign in to your dashboard.`)) return;
      const { error } = await sb.rpc('remove_staff', { p_user: b.dataset.rm });
      if (error) toast(/NOT_YOUR_HELPER|NOT_ALLOWED/.test(error.message) ? 'You can remove only your own helpers.' : error.message, 'x'); else toast('Removed from the team.', 'check');
      C.renderTeam() });
    $('#teamAdd').onsubmit = async e => {
      e.preventDefault();
      const email = $('#tmEmail').value.trim(), outlet = hq ? $('#tmOutlet').value : C.me.outlet_id, role = hq ? $('#tmRole').value : 'staff';
      const btn = e.target.querySelector('button'); btn.disabled = true;
      try {
        const { data: { session } } = await sb.auth.getSession();
        const r = await fetch('/api/invite', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (session && session.access_token) }, body: JSON.stringify({ email, outlet, role }) });
        if (r.ok) { const j = await r.json(); toast(j.invited ? `Invite sent to ${email}.` : `${email} now has access.`, 'check') }
        else if (r.status === 501 || r.status === 404) {
          const { error } = await sb.rpc('add_staff', { p_email: email, p_outlet: outlet, p_role: role });
          if (error) throw new Error(error.message.includes('NO_SUCH_USER') ? (hq ? 'Email invites are not set up yet. Create this person in Supabase (Authentication → Users → Add user) first, then add them here.' : 'Email invites are not set up yet. Ask Snavvo HQ to add this helper.')
            : error.message.includes('ALREADY_ON_A_TEAM') ? "This person is already on another team, so they can't be added here. Use a different email."
            : error.message.includes('HELPER_LIMIT') ? 'You already have 25 helpers. Remove one first.' : error.message);
          toast(`${email} now has access.`, 'check');
        } else { const j = await r.json().catch(() => ({})); throw new Error(j.error || 'Could not add this person.') }
        e.target.reset(); C.renderTeam();
      } catch (err) { toast(err.message, 'x') } finally { btn.disabled = false }
    };
  };

  // ---------- event plan per business (public read, HQ write) and photo clean-up
  async function loadPlans() {
    try {
      let { data, error } = await sb.from('business_plans').select('outlet_id,tier,expires_at,source,plan_kind,updated_at');
      if (error) ({ data, error } = await sb.from('business_plans').select('outlet_id,tier'));
      if (!error && data) { S.plans = {}; S.planInfo = {}; data.forEach(r => { S.plans[r.outlet_id] = r.tier; S.planInfo[r.outlet_id] = r }) }
    } catch (e) { }
  }
  C.loadPlans = loadPlans;
  // HQ: shop funnel and site errors (first-party, see supabase/migrations/20261213000000_site_events.sql).
  // Staff: store the parcel photo for a shipped Shop order. Returns the storage path (dispatch/<outlet>/<order id>/<time>.jpg).
  C.uploadDispatch = async (o, blob) => {
    const path = `dispatch/${o.outlet}/${o.id}/${Date.now()}.jpg`;
    const { error } = await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
    if (error) throw new Error('UPLOAD:' + error.message);
    return path;
  };
  C.photoUrl = async path => { try { await getImg(path); return C.img[path] || '' } catch (e) { return '' } };
  // Staff: email the customer their tracking details (api/ship-notify). Saves pending changes first.
  // Returns 'sent', 'off' (email not set up), 'no-email' or 'error'.
  C.shipNotify = async id => {
    try {
      await C.push(); for (let k = 0; k < 50 && pushing; k++) await new Promise(r => setTimeout(r, 100));
      const { data } = await sb.auth.getSession(); const tok = data && data.session && data.session.access_token;
      const r = await fetch('/api/ship-notify', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok }, body: JSON.stringify({ orderId: id }) });
      if (r.status === 501) return 'off';
      const j = await r.json().catch(() => ({})); return r.ok ? (j.status || 'sent') : 'error';
    } catch (e) { return 'error' }
  };
  // Free plan keepsake fees owed by a business (supabase/migrations/20261214000000_addons_and_billing.sql).
  C.planFees = async oid => { const { data, error } = await sb.rpc('plan_fees', { p_outlet: oid }); if (error) throw error; return data };
  C.siteStats = async days => { const { data, error } = await sb.rpc('site_stats', { p_days: days }); if (error) throw error; return data };
  // TV pickup board: order numbers and status only (no names), readable without signing in.
  C.board = async ev => { const { data, error } = await sb.rpc('event_board', { p_event: ev }); if (error) throw error; return data || [] };
  async function bearer() { const { data: { session } } = await sb.auth.getSession(); return 'Bearer ' + (session && session.access_token) }
  // Stripe: returns the Checkout page URL. err.code 'NOT_CONFIGURED' when Stripe keys are not set yet.
  C.checkout = async body => {
    const r = await fetch('/api/checkout', { method: 'POST', headers: { 'content-type': 'application/json', authorization: await bearer() }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.url) { const err = new Error(r.status === 501 ? 'Card payments are not switched on yet.' : (j.error || 'Payment could not start.')); err.code = r.status === 501 ? 'NOT_CONFIGURED' : r.status; throw err }
    return j.url;
  };
  C.billingPortal = async outlet => {
    const r = await fetch('/api/billing-portal', { method: 'POST', headers: { 'content-type': 'application/json', authorization: await bearer() }, body: JSON.stringify({ outlet }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.url) throw new Error(j.error || 'Billing could not open.');
    return j.url;
  };
  C.setPlan = async (oid, tier) => {
    const { error } = await sb.from('business_plans').upsert({ outlet_id: oid, tier, updated_at: new Date().toISOString(), expires_at: null, source: 'hq', plan_kind: null });
    if (error) throw new Error(/permission|policy/i.test(error.message) ? 'Only HQ admins can change plans.' : error.message);
    S.plans = S.plans || {}; S.plans[oid] = tier; S.planInfo = S.planInfo || {}; S.planInfo[oid] = { outlet_id: oid, tier, expires_at: null, source: 'hq' };
  };
  C.runCleanup = async () => {
    const { data: { session } } = await sb.auth.getSession();
    const r = await fetch('/api/cleanup', { method: 'POST', headers: { authorization: 'Bearer ' + (session && session.access_token) } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'The clean-up service is not set up yet.');
    if (j.purged) { const ids = new Set(j.ids || []); S.orders.forEach(o => { if (ids.has(o.id)) { o.purged = true; o.purgedAt = Date.now(); o.phone = ''; o.items.forEach(i => { i.img = null }) } }) }
    return j.purged || 0;
  };

  // HQ: delete photos by hand through the server, which checks every rule again (api/cleanup.js).
  // body: { ids } for picked-up event orders, or { shopDays } for old shipped Shop orders. typed must be the word DELETE.
  async function manualDelete(body, typed) {
    const { data: { session } } = await sb.auth.getSession();
    const r = await fetch('/api/cleanup', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (session && session.access_token) }, body: JSON.stringify({ ...body, confirm: typed }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'The delete service is not set up yet.');
    const done = new Set(j.ids || []), now = Date.now();
    S.orders.forEach(o => { if (done.has(o.id)) { o.purged = true; o.purgedAt = o.purgedAt || now; o.phone = ''; o.items.forEach(i => { i.img = null; i.imgPath = null }) } });
    done.forEach(id => { const o = S.orders.find(x => x.id === id); if (o) snap.set(id, rsig(o)) }); // the server already saved these
    return { purged: done.size, failed: (j.failed || 0) + (j.skipped || 0) };
  }
  C.deletePhotos = (ids, typed) => manualDelete({ ids }, typed);
  C.deleteShopPhotos = (days, typed) => manualDelete({ shopDays: days }, typed);

  // ---------- start up (called once local data has loaded)
  C.boot = async () => {
    try {
      const [{ data: cfgRow }, { data: { session } }] = await Promise.all([
        sb.from('app_config').select('data').eq('id', 'main').maybeSingle(),
        sb.auth.getSession(),
      ]);
      C.user = session && session.user;
      if (authHash) {
        history.replaceState(null, '', location.pathname + (C.authFlow ? '#staff' : C.verified ? '#account' : location.search));
        if (authHash.error_description) { C.authFlow = null; C.authError = authHash.error_description.replace(/\+/g, ' ') }
        if (C.authFlow && !C.user) { C.authFlow = null; C.authError = 'This link has expired. Ask your HQ admin to send a new invite, or use “Forgot password?”.' }
      }
      if (C.user && !C.authFlow) { await loadMe(); await loadProfile() }
      await loadPlans();
      if (cfgRow && cfgRow.data) { applyPub(cfgRow.data); sig.pub = JSON.stringify(cfgRow.data) }
      else { const mine = new Set(MINE.get()), keep = S.orders.filter(o => mine.has(o.id)); C.cleanStart(); S.orders = keep }
      if (C.me) { await loadStaff(); if (sig.pub === null && C.me.role === 'hq') C.push(); if (typeof vendorTermsGate === 'function') setTimeout(vendorTermsGate, 600) }
    } catch (e) { console.error('cloud boot', e); toast('Could not reach the server. Check your connection.', 'x') }
    subscribe(); updFoot(); C.lockUI();
    if (C.authError) { location.hash = 'staff'; setTimeout(() => { card('signin', C.authError); wire() }, 0) }
    if (C.verified && C.user) { history.replaceState(null, '', location.pathname + '#account'); setTimeout(() => toast('Email verified. Welcome to Snavvo!', 'check'), 300) }
    authEvent();
    setInterval(() => pollGuest().catch(() => {}), 4000); pollGuest().catch(() => {});
    sb.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT' && C.me) location.reload(); if (ev === 'SIGNED_OUT') { C.user = null; C.profile = null; authEvent() } });
  };
  return C;
})();

document.body.classList.toggle('franchise',FEATURES.franchise);if(!FEATURES.franchise)$$('[data-fr-label]').forEach(e=>e.textContent='Settings');
go('guest');
DB.get().then(v=>{if(v&&v.outlets){S=Object.assign(S,v);if(!S.v8){S.events.forEach(e=>{if(/^Sample:/.test(e.name)){e.design=null;e.banner=false;delete e.frame;e.guestDecor=true}});S.v8=1;save()}if(!S.v9){Object.keys(S.ev).forEach(k=>S.ev[k]='auto');S.v9=1}if(!Array.isArray(S.bundles))S.bundles=defBundles();if(!S.plans)S.plans={hq:'pro'};syncMachines();purgeExpiredEvents();ensureWalkins();save()}}).catch(()=>{}).then(()=>CLOUD&&CLOUD.on?CLOUD.boot():null).then(()=>{renderAll();route()}).catch(()=>{route()});
}
