(function(window) {
// --- QRMode.js ---
var QRMode = {
    MODE_NUMBER :       1 << 0,
    MODE_ALPHA_NUM :    1 << 1,
    MODE_8BIT_BYTE :    1 << 2,
    MODE_KANJI :        1 << 3
};

// --- QRErrorCorrectLevel.js ---
var QRErrorCorrectLevel = {
	L : 1,
	M : 0,
	Q : 3,
	H : 2
};


// --- QRMaskPattern.js ---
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

// --- QRMath.js ---
var QRMath = {

	glog : function(n) {
	
		if (n < 1) {
			throw new Error("glog(" + n + ")");
		}
		
		return QRMath.LOG_TABLE[n];
	},
	
	gexp : function(n) {
	
		while (n < 0) {
			n += 255;
		}
	
		while (n >= 256) {
			n -= 255;
		}
	
		return QRMath.EXP_TABLE[n];
	},
	
	EXP_TABLE : new Array(256),
	
	LOG_TABLE : new Array(256)

};
	
for (var i = 0; i < 8; i++) {
	QRMath.EXP_TABLE[i] = 1 << i;
}
for (var i = 8; i < 256; i++) {
	QRMath.EXP_TABLE[i] = QRMath.EXP_TABLE[i - 4]
		^ QRMath.EXP_TABLE[i - 5]
		^ QRMath.EXP_TABLE[i - 6]
		^ QRMath.EXP_TABLE[i - 8];
}
for (var i = 0; i < 255; i++) {
	QRMath.LOG_TABLE[QRMath.EXP_TABLE[i] ] = i;
}


// --- QRPolynomial.js ---
function QRPolynomial(num, shift) {
	if (num.length === undefined) {
		throw new Error(num.length + "/" + shift);
	}

	var offset = 0;

	while (offset < num.length && num[offset] === 0) {
		offset++;
	}

	this.num = new Array(num.length - offset + shift);
	for (var i = 0; i < num.length - offset; i++) {
		this.num[i] = num[i + offset];
	}
}

QRPolynomial.prototype = {

	get : function(index) {
		return this.num[index];
	},
	
	getLength : function() {
		return this.num.length;
	},
	
	multiply : function(e) {
	
		var num = new Array(this.getLength() + e.getLength() - 1);
	
		for (var i = 0; i < this.getLength(); i++) {
			for (var j = 0; j < e.getLength(); j++) {
				num[i + j] ^= QRMath.gexp(QRMath.glog(this.get(i) ) + QRMath.glog(e.get(j) ) );
			}
		}
	
		return new QRPolynomial(num, 0);
	},
	
	mod : function(e) {
	
		if (this.getLength() - e.getLength() < 0) {
			return this;
		}
	
		var ratio = QRMath.glog(this.get(0) ) - QRMath.glog(e.get(0) );
	
		var num = new Array(this.getLength() );
		
		for (var i = 0; i < this.getLength(); i++) {
			num[i] = this.get(i);
		}
		
		for (var x = 0; x < e.getLength(); x++) {
			num[x] ^= QRMath.gexp(QRMath.glog(e.get(x) ) + ratio);
		}
	
		// recursive call
		return new QRPolynomial(num, 0).mod(e);
	}
};


// --- QRRSBlock.js ---
function QRRSBlock(totalCount, dataCount) {
	this.totalCount = totalCount;
	this.dataCount  = dataCount;
}

QRRSBlock.RS_BLOCK_TABLE = [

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
	[11, 36, 12],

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

QRRSBlock.getRSBlocks = function(typeNumber, errorCorrectLevel) {
	
	var rsBlock = QRRSBlock.getRsBlockTable(typeNumber, errorCorrectLevel);
	
	if (rsBlock === undefined) {
		throw new Error("bad rs block @ typeNumber:" + typeNumber + "/errorCorrectLevel:" + errorCorrectLevel);
	}

	var length = rsBlock.length / 3;
	
	var list = [];
	
	for (var i = 0; i < length; i++) {

		var count = rsBlock[i * 3 + 0];
		var totalCount = rsBlock[i * 3 + 1];
		var dataCount  = rsBlock[i * 3 + 2];

		for (var j = 0; j < count; j++) {
			list.push(new QRRSBlock(totalCount, dataCount) );	
		}
	}
	
	return list;
};

QRRSBlock.getRsBlockTable = function(typeNumber, errorCorrectLevel) {

	switch(errorCorrectLevel) {
	case QRErrorCorrectLevel.L :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
	case QRErrorCorrectLevel.M :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
	case QRErrorCorrectLevel.Q :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
	case QRErrorCorrectLevel.H :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
	default :
		return undefined;
	}
};


// --- QRBitBuffer.js ---
function QRBitBuffer() {
	this.buffer = [];
	this.length = 0;
}

QRBitBuffer.prototype = {

	get : function(index) {
		var bufIndex = Math.floor(index / 8);
		return ( (this.buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
	},
	
	put : function(num, length) {
		for (var i = 0; i < length; i++) {
			this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
		}
	},
	
	getLengthInBits : function() {
		return this.length;
	},
	
	putBit : function(bit) {
	
		var bufIndex = Math.floor(this.length / 8);
		if (this.buffer.length <= bufIndex) {
			this.buffer.push(0);
		}
	
		if (bit) {
			this.buffer[bufIndex] |= (0x80 >>> (this.length % 8) );
		}
	
		this.length++;
	}
};


// --- QR8bitByte.js ---
function QR8bitByte(data) {
	this.mode = QRMode.MODE_8BIT_BYTE;
	this.data = data;
}

QR8bitByte.prototype = {

	getLength : function() {
		return this.data.length;
	},
	
	write : function(buffer) {
		for (var i = 0; i < this.data.length; i++) {
			// not JIS ...
			buffer.put(this.data.charCodeAt(i), 8);
		}
	}
};


// --- QRUtil.js ---
var QRUtil = {

    PATTERN_POSITION_TABLE : [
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
    ],

    G15 : (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0),
    G18 : (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0),
    G15_MASK : (1 << 14) | (1 << 12) | (1 << 10)    | (1 << 4) | (1 << 1),

    getBCHTypeInfo : function(data) {
        var d = data << 10;
        while (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G15) >= 0) {
            d ^= (QRUtil.G15 << (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G15) ) );    
        }
        return ( (data << 10) | d) ^ QRUtil.G15_MASK;
    },

    getBCHTypeNumber : function(data) {
        var d = data << 12;
        while (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G18) >= 0) {
            d ^= (QRUtil.G18 << (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G18) ) );    
        }
        return (data << 12) | d;
    },

    getBCHDigit : function(data) {

        var digit = 0;

        while (data !== 0) {
            digit++;
            data >>>= 1;
        }

        return digit;
    },

    getPatternPosition : function(typeNumber) {
        return QRUtil.PATTERN_POSITION_TABLE[typeNumber - 1];
    },

    getMask : function(maskPattern, i, j) {
        
        switch (maskPattern) {
            
        case QRMaskPattern.PATTERN000 : return (i + j) % 2 === 0;
        case QRMaskPattern.PATTERN001 : return i % 2 === 0;
        case QRMaskPattern.PATTERN010 : return j % 3 === 0;
        case QRMaskPattern.PATTERN011 : return (i + j) % 3 === 0;
        case QRMaskPattern.PATTERN100 : return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 === 0;
        case QRMaskPattern.PATTERN101 : return (i * j) % 2 + (i * j) % 3 === 0;
        case QRMaskPattern.PATTERN110 : return ( (i * j) % 2 + (i * j) % 3) % 2 === 0;
        case QRMaskPattern.PATTERN111 : return ( (i * j) % 3 + (i + j) % 2) % 2 === 0;

        default :
            throw new Error("bad maskPattern:" + maskPattern);
        }
    },

    getErrorCorrectPolynomial : function(errorCorrectLength) {

        var a = new QRPolynomial([1], 0);

        for (var i = 0; i < errorCorrectLength; i++) {
            a = a.multiply(new QRPolynomial([1, QRMath.gexp(i)], 0) );
        }

        return a;
    },

    getLengthInBits : function(mode, type) {

        if (1 <= type && type < 10) {

            // 1 - 9

            switch(mode) {
            case QRMode.MODE_NUMBER     : return 10;
            case QRMode.MODE_ALPHA_NUM  : return 9;
            case QRMode.MODE_8BIT_BYTE  : return 8;
            case QRMode.MODE_KANJI      : return 8;
            default :
                throw new Error("mode:" + mode);
            }

        } else if (type < 27) {

            // 10 - 26

            switch(mode) {
            case QRMode.MODE_NUMBER     : return 12;
            case QRMode.MODE_ALPHA_NUM  : return 11;
            case QRMode.MODE_8BIT_BYTE  : return 16;
            case QRMode.MODE_KANJI      : return 10;
            default :
                throw new Error("mode:" + mode);
            }

        } else if (type < 41) {

            // 27 - 40

            switch(mode) {
            case QRMode.MODE_NUMBER     : return 14;
            case QRMode.MODE_ALPHA_NUM  : return 13;
            case QRMode.MODE_8BIT_BYTE  : return 16;
            case QRMode.MODE_KANJI      : return 12;
            default :
                throw new Error("mode:" + mode);
            }

        } else {
            throw new Error("type:" + type);
        }
    },

    getLostPoint : function(qrCode) {
        
        var moduleCount = qrCode.getModuleCount();
        var lostPoint = 0;
        var row = 0; 
        var col = 0;

        
        // LEVEL1
        
        for (row = 0; row < moduleCount; row++) {

            for (col = 0; col < moduleCount; col++) {

                var sameCount = 0;
                var dark = qrCode.isDark(row, col);

                for (var r = -1; r <= 1; r++) {

                    if (row + r < 0 || moduleCount <= row + r) {
                        continue;
                    }

                    for (var c = -1; c <= 1; c++) {

                        if (col + c < 0 || moduleCount <= col + c) {
                            continue;
                        }

                        if (r === 0 && c === 0) {
                            continue;
                        }

                        if (dark === qrCode.isDark(row + r, col + c) ) {
                            sameCount++;
                        }
                    }
                }

                if (sameCount > 5) {
                    lostPoint += (3 + sameCount - 5);
                }
            }
        }

        // LEVEL2

        for (row = 0; row < moduleCount - 1; row++) {
            for (col = 0; col < moduleCount - 1; col++) {
                var count = 0;
                if (qrCode.isDark(row,     col    ) ) count++;
                if (qrCode.isDark(row + 1, col    ) ) count++;
                if (qrCode.isDark(row,     col + 1) ) count++;
                if (qrCode.isDark(row + 1, col + 1) ) count++;
                if (count === 0 || count === 4) {
                    lostPoint += 3;
                }
            }
        }

        // LEVEL3

        for (row = 0; row < moduleCount; row++) {
            for (col = 0; col < moduleCount - 6; col++) {
                if (qrCode.isDark(row, col) && 
                        !qrCode.isDark(row, col + 1) && 
                         qrCode.isDark(row, col + 2) && 
                         qrCode.isDark(row, col + 3) && 
                         qrCode.isDark(row, col + 4) && 
                        !qrCode.isDark(row, col + 5) && 
                         qrCode.isDark(row, col + 6) ) {
                    lostPoint += 40;
                }
            }
        }

        for (col = 0; col < moduleCount; col++) {
            for (row = 0; row < moduleCount - 6; row++) {
                if (qrCode.isDark(row, col) &&
                        !qrCode.isDark(row + 1, col) &&
                         qrCode.isDark(row + 2, col) &&
                         qrCode.isDark(row + 3, col) &&
                         qrCode.isDark(row + 4, col) &&
                        !qrCode.isDark(row + 5, col) &&
                         qrCode.isDark(row + 6, col) ) {
                    lostPoint += 40;
                }
            }
        }

        // LEVEL4
        
        var darkCount = 0;

        for (col = 0; col < moduleCount; col++) {
            for (row = 0; row < moduleCount; row++) {
                if (qrCode.isDark(row, col) ) {
                    darkCount++;
                }
            }
        }
        
        var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
        lostPoint += ratio * 10;

        return lostPoint;       
    }

};


// --- index.js ---
//---------------------------------------------------------------------
// QRCode for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//   http://www.opensource.org/licenses/mit-license.php
//
// The word "QR Code" is registered trademark of 
// DENSO WAVE INCORPORATED
//   http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------
// Modified to work in node for this project (and some refactoring)
//---------------------------------------------------------------------

function QRCode(typeNumber, errorCorrectLevel) {
	this.typeNumber = typeNumber;
	this.errorCorrectLevel = errorCorrectLevel;
	this.modules = null;
	this.moduleCount = 0;
	this.dataCache = null;
	this.dataList = [];
}

QRCode.prototype = {
	
	addData : function(data) {
		var newData = new QR8bitByte(data);
		this.dataList.push(newData);
		this.dataCache = null;
	},
	
	isDark : function(row, col) {
		if (row < 0 || this.moduleCount <= row || col < 0 || this.moduleCount <= col) {
			throw new Error(row + "," + col);
		}
		return this.modules[row][col];
	},

	getModuleCount : function() {
		return this.moduleCount;
	},
	
	make : function() {
		// Calculate automatically typeNumber if provided is < 1
		if (this.typeNumber < 1 ){
			var typeNumber = 1;
			for (typeNumber = 1; typeNumber < 40; typeNumber++) {
				var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, this.errorCorrectLevel);

				var buffer = new QRBitBuffer();
				var totalDataCount = 0;
				for (var i = 0; i < rsBlocks.length; i++) {
					totalDataCount += rsBlocks[i].dataCount;
				}

				for (var x = 0; x < this.dataList.length; x++) {
					var data = this.dataList[x];
					buffer.put(data.mode, 4);
					buffer.put(data.getLength(), QRUtil.getLengthInBits(data.mode, typeNumber) );
					data.write(buffer);
				}
				if (buffer.getLengthInBits() <= totalDataCount * 8)
					break;
			}
			this.typeNumber = typeNumber;
		}
		this.makeImpl(false, this.getBestMaskPattern() );
	},
	
	makeImpl : function(test, maskPattern) {
		
		this.moduleCount = this.typeNumber * 4 + 17;
		this.modules = new Array(this.moduleCount);
		
		for (var row = 0; row < this.moduleCount; row++) {
			
			this.modules[row] = new Array(this.moduleCount);
			
			for (var col = 0; col < this.moduleCount; col++) {
				this.modules[row][col] = null;//(col + row) % 3;
			}
		}
	
		this.setupPositionProbePattern(0, 0);
		this.setupPositionProbePattern(this.moduleCount - 7, 0);
		this.setupPositionProbePattern(0, this.moduleCount - 7);
		this.setupPositionAdjustPattern();
		this.setupTimingPattern();
		this.setupTypeInfo(test, maskPattern);
		
		if (this.typeNumber >= 7) {
			this.setupTypeNumber(test);
		}
	
		if (this.dataCache === null) {
			this.dataCache = QRCode.createData(this.typeNumber, this.errorCorrectLevel, this.dataList);
		}
	
		this.mapData(this.dataCache, maskPattern);
	},

	setupPositionProbePattern : function(row, col)  {
		
		for (var r = -1; r <= 7; r++) {
			
			if (row + r <= -1 || this.moduleCount <= row + r) continue;
			
			for (var c = -1; c <= 7; c++) {
				
				if (col + c <= -1 || this.moduleCount <= col + c) continue;
				
				if ( (0 <= r && r <= 6 && (c === 0 || c === 6) ) || 
                     (0 <= c && c <= 6 && (r === 0 || r === 6) ) || 
                     (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
					this.modules[row + r][col + c] = true;
				} else {
					this.modules[row + r][col + c] = false;
				}
			}		
		}		
	},
	
	getBestMaskPattern : function() {
	
		var minLostPoint = 0;
		var pattern = 0;
	
		for (var i = 0; i < 8; i++) {
			
			this.makeImpl(true, i);
	
			var lostPoint = QRUtil.getLostPoint(this);
	
			if (i === 0 || minLostPoint >  lostPoint) {
				minLostPoint = lostPoint;
				pattern = i;
			}
		}
	
		return pattern;
	},
	
	createMovieClip : function(target_mc, instance_name, depth) {
	
		var qr_mc = target_mc.createEmptyMovieClip(instance_name, depth);
		var cs = 1;
	
		this.make();

		for (var row = 0; row < this.modules.length; row++) {
			
			var y = row * cs;
			
			for (var col = 0; col < this.modules[row].length; col++) {
	
				var x = col * cs;
				var dark = this.modules[row][col];
			
				if (dark) {
					qr_mc.beginFill(0, 100);
					qr_mc.moveTo(x, y);
					qr_mc.lineTo(x + cs, y);
					qr_mc.lineTo(x + cs, y + cs);
					qr_mc.lineTo(x, y + cs);
					qr_mc.endFill();
				}
			}
		}
		
		return qr_mc;
	},

	setupTimingPattern : function() {
		
		for (var r = 8; r < this.moduleCount - 8; r++) {
			if (this.modules[r][6] !== null) {
				continue;
			}
			this.modules[r][6] = (r % 2 === 0);
		}
	
		for (var c = 8; c < this.moduleCount - 8; c++) {
			if (this.modules[6][c] !== null) {
				continue;
			}
			this.modules[6][c] = (c % 2 === 0);
		}
	},
	
	setupPositionAdjustPattern : function() {
	
		var pos = QRUtil.getPatternPosition(this.typeNumber);
		
		for (var i = 0; i < pos.length; i++) {
		
			for (var j = 0; j < pos.length; j++) {
			
				var row = pos[i];
				var col = pos[j];
				
				if (this.modules[row][col] !== null) {
					continue;
				}
				
				for (var r = -2; r <= 2; r++) {
				
					for (var c = -2; c <= 2; c++) {
					
						if (Math.abs(r) === 2 || 
                            Math.abs(c) === 2 ||
                            (r === 0 && c === 0) ) {
							this.modules[row + r][col + c] = true;
						} else {
							this.modules[row + r][col + c] = false;
						}
					}
				}
			}
		}
	},
	
	setupTypeNumber : function(test) {
	
		var bits = QRUtil.getBCHTypeNumber(this.typeNumber);
        var mod;
	
		for (var i = 0; i < 18; i++) {
			mod = (!test && ( (bits >> i) & 1) === 1);
			this.modules[Math.floor(i / 3)][i % 3 + this.moduleCount - 8 - 3] = mod;
		}
	
		for (var x = 0; x < 18; x++) {
			mod = (!test && ( (bits >> x) & 1) === 1);
			this.modules[x % 3 + this.moduleCount - 8 - 3][Math.floor(x / 3)] = mod;
		}
	},
	
	setupTypeInfo : function(test, maskPattern) {
	
		var data = (this.errorCorrectLevel << 3) | maskPattern;
		var bits = QRUtil.getBCHTypeInfo(data);
        var mod;
	
		// vertical		
		for (var v = 0; v < 15; v++) {
	
			mod = (!test && ( (bits >> v) & 1) === 1);
	
			if (v < 6) {
				this.modules[v][8] = mod;
			} else if (v < 8) {
				this.modules[v + 1][8] = mod;
			} else {
				this.modules[this.moduleCount - 15 + v][8] = mod;
			}
		}
	
		// horizontal
		for (var h = 0; h < 15; h++) {
	
			mod = (!test && ( (bits >> h) & 1) === 1);
			
			if (h < 8) {
				this.modules[8][this.moduleCount - h - 1] = mod;
			} else if (h < 9) {
				this.modules[8][15 - h - 1 + 1] = mod;
			} else {
				this.modules[8][15 - h - 1] = mod;
			}
		}
	
		// fixed module
		this.modules[this.moduleCount - 8][8] = (!test);
	
	},
	
	mapData : function(data, maskPattern) {
		
		var inc = -1;
		var row = this.moduleCount - 1;
		var bitIndex = 7;
		var byteIndex = 0;
		
		for (var col = this.moduleCount - 1; col > 0; col -= 2) {
	
			if (col === 6) col--;
	
			while (true) {
	
				for (var c = 0; c < 2; c++) {
					
					if (this.modules[row][col - c] === null) {
						
						var dark = false;
	
						if (byteIndex < data.length) {
							dark = ( ( (data[byteIndex] >>> bitIndex) & 1) === 1);
						}
	
						var mask = QRUtil.getMask(maskPattern, row, col - c);
	
						if (mask) {
							dark = !dark;
						}
						
						this.modules[row][col - c] = dark;
						bitIndex--;
	
						if (bitIndex === -1) {
							byteIndex++;
							bitIndex = 7;
						}
					}
				}
								
				row += inc;
	
				if (row < 0 || this.moduleCount <= row) {
					row -= inc;
					inc = -inc;
					break;
				}
			}
		}
		
	}

};

QRCode.PAD0 = 0xEC;
QRCode.PAD1 = 0x11;

QRCode.createData = function(typeNumber, errorCorrectLevel, dataList) {
	
	var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectLevel);
	
	var buffer = new QRBitBuffer();
	
	for (var i = 0; i < dataList.length; i++) {
		var data = dataList[i];
		buffer.put(data.mode, 4);
		buffer.put(data.getLength(), QRUtil.getLengthInBits(data.mode, typeNumber) );
		data.write(buffer);
	}

	// calc num max data.
	var totalDataCount = 0;
	for (var x = 0; x < rsBlocks.length; x++) {
		totalDataCount += rsBlocks[x].dataCount;
	}

	if (buffer.getLengthInBits() > totalDataCount * 8) {
		throw new Error("code length overflow. (" + 
            buffer.getLengthInBits() + 
            ">" +  
            totalDataCount * 8 + 
            ")");
	}

	// end code
	if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
		buffer.put(0, 4);
	}

	// padding
	while (buffer.getLengthInBits() % 8 !== 0) {
		buffer.putBit(false);
	}

	// padding
	while (true) {
		
		if (buffer.getLengthInBits() >= totalDataCount * 8) {
			break;
		}
		buffer.put(QRCode.PAD0, 8);
		
		if (buffer.getLengthInBits() >= totalDataCount * 8) {
			break;
		}
		buffer.put(QRCode.PAD1, 8);
	}

	return QRCode.createBytes(buffer, rsBlocks);
};

QRCode.createBytes = function(buffer, rsBlocks) {

	var offset = 0;
	
	var maxDcCount = 0;
	var maxEcCount = 0;
	
	var dcdata = new Array(rsBlocks.length);
	var ecdata = new Array(rsBlocks.length);
	
	for (var r = 0; r < rsBlocks.length; r++) {

		var dcCount = rsBlocks[r].dataCount;
		var ecCount = rsBlocks[r].totalCount - dcCount;

		maxDcCount = Math.max(maxDcCount, dcCount);
		maxEcCount = Math.max(maxEcCount, ecCount);
		
		dcdata[r] = new Array(dcCount);
		
		for (var i = 0; i < dcdata[r].length; i++) {
			dcdata[r][i] = 0xff & buffer.buffer[i + offset];
		}
		offset += dcCount;
		
		var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
		var rawPoly = new QRPolynomial(dcdata[r], rsPoly.getLength() - 1);

		var modPoly = rawPoly.mod(rsPoly);
		ecdata[r] = new Array(rsPoly.getLength() - 1);
		for (var x = 0; x < ecdata[r].length; x++) {
            var modIndex = x + modPoly.getLength() - ecdata[r].length;
			ecdata[r][x] = (modIndex >= 0)? modPoly.get(modIndex) : 0;
		}

	}
	
	var totalCodeCount = 0;
	for (var y = 0; y < rsBlocks.length; y++) {
		totalCodeCount += rsBlocks[y].totalCount;
	}

	var data = new Array(totalCodeCount);
	var index = 0;

	for (var z = 0; z < maxDcCount; z++) {
		for (var s = 0; s < rsBlocks.length; s++) {
			if (z < dcdata[s].length) {
				data[index++] = dcdata[s][z];
			}
		}
	}

	for (var xx = 0; xx < maxEcCount; xx++) {
		for (var t = 0; t < rsBlocks.length; t++) {
			if (xx < ecdata[t].length) {
				data[index++] = ecdata[t][xx];
			}
		}
	}

	return data;

};



window.QRCodeEngine = QRCode;
window.QRErrorCorrectLevel = QRErrorCorrectLevel;
})(typeof window !== "undefined" ? window : globalThis);


// =========================================================
// מערכת QR לכל פרופיל + QR מרכזי לכל הזמנה לסריקה ל-Priority ERP
// + הרשמת לקוחות באישור ספק + חיפוש ומיון מלא
// =========================================================
const STORAGE_KEY_CUSTOMERS = 'klil_golan_customers_v4';
const STORAGE_KEY_CUST_QR_MODE = 'klil_golan_cust_qr_mode_v1';
const STORAGE_KEY_ADMIN_USERS = 'klil_golan_admin_users_v3';
const STORAGE_KEY_ADMIN_AUDIT_LOG = 'klil_golan_admin_audit_log_v2';
const STORAGE_KEY_CURRENT_ADMIN_SESSION = 'klil_golan_current_admin_session_v1';
const STORAGE_KEY_CHAT_MESSAGES = 'klil_golan_live_chat_messages_v2';
const STORAGE_KEY_ORDERS = 'klil_golan_orders_v5';
const STORAGE_KEY_ORDER_SEQ = 'klil_golan_order_seq_v5';
const STORAGE_KEY_CURRENT_CUST_SESSION = 'klil_golan_logged_customer_session_v2';
const STORAGE_KEY_CURRENT_CUST_REMEMBER = 'klil_golan_logged_customer_remember_v2';

function sanitizeSessionUser(u) {
    if (!u || typeof u !== 'object') return u;
    const copy = Object.assign({}, u);
    delete copy.password;
    return copy;
}

function reportSupabaseWriteError(contextLabel, err) {
    if (!err) return;
    console.error('[Supabase Write Error]', contextLabel, err);
    if (typeof showToast === 'function') {
        showToast(`⚠️ שגיאת סנכרון בענן (${contextLabel}) — הנתון נשמר מקומית.`, 'warning');
    }
}
const STORAGE_KEY_FAVORITES = 'klil_golan_favorites_by_user_v1';
const STORAGE_KEY_PROFILE_EDITS = 'klil_golan_profile_edits_v3';
const STORAGE_KEY_PRIORITY_QR_MODE = 'klil_golan_priority_qr_mode_v1';

const _klilMemStorage = {};
function safeGetStorage(key, useSession = false) {
    try {
        const st = useSession ? window.sessionStorage : window.localStorage;
        const val = st.getItem(key);
        if (val !== null && val !== undefined) return val;
    } catch (e) {}
    return Object.prototype.hasOwnProperty.call(_klilMemStorage, key) ? _klilMemStorage[key] : null;
}
function safeSetStorage(key, val, useSession = false) {
    _klilMemStorage[key] = String(val);
    try {
        const st = useSession ? window.sessionStorage : window.localStorage;
        st.setItem(key, String(val));
    } catch (e) {}
    if (!useSession && typeof persistKeyToVaultDB === 'function') {
        persistKeyToVaultDB(key, String(val));
    }
}
function safeRemoveStorage(key, useSession = false) {
    delete _klilMemStorage[key];
    try {
        const st = useSession ? window.sessionStorage : window.localStorage;
        st.removeItem(key);
    } catch (e) {}
}
// =========================================================
// 0. כספת נתונים תמידית (IndexedDB + localStorage + מיגרציית גרסאות + גיבוי ושחזור מלא)
// מבטיחה שכל שדרוג של האתר ב-GitHub לעולם לא יפגע בלקוחות, בפרופילים, בעדכונים ובהיסטוריית ההזמנות!
// =========================================================
const KLIL_PERSISTENT_VAULT_DB = 'klil_golan_persistent_vault_v1';
const KLIL_VAULT_STORE = 'state_store';
const KLIL_PROTECTED_KEYS = [
    STORAGE_KEY_CUSTOMERS,
    STORAGE_KEY_ORDERS,
    STORAGE_KEY_ORDER_SEQ,
    STORAGE_KEY_PROFILE_EDITS,
    STORAGE_KEY_ADMIN_USERS,
    STORAGE_KEY_ADMIN_AUDIT_LOG,
    STORAGE_KEY_FAVORITES,
    STORAGE_KEY_CHAT_MESSAGES
];

let _klilVaultDbPromise = null;
function openKlilPersistentVaultDB() {
    if (_klilVaultDbPromise) return _klilVaultDbPromise;
    if (typeof window.indexedDB === 'undefined') return Promise.resolve(null);
    _klilVaultDbPromise = new Promise((resolve) => {
        try {
            const req = window.indexedDB.open(KLIL_PERSISTENT_VAULT_DB, 1);
            req.onupgradeneeded = function(ev) {
                const db = ev.target.result;
                if (!db.objectStoreNames.contains(KLIL_VAULT_STORE)) {
                    db.createObjectStore(KLIL_VAULT_STORE);
                }
            };
            req.onsuccess = function(ev) { resolve(ev.target.result); };
            req.onerror = function() { resolve(null); };
        } catch (e) { resolve(null); }
    });
    return _klilVaultDbPromise;
}

async function persistKeyToVaultDB(key, valStr) {
    if (!KLIL_PROTECTED_KEYS.includes(key)) return;
    try {
        const db = await openKlilPersistentVaultDB();
        if (!db) return;
        const tx = db.transaction(KLIL_VAULT_STORE, 'readwrite');
        tx.objectStore(KLIL_VAULT_STORE).put(String(valStr), key);
    } catch (e) {}
}

async function requestPersistentBrowserStorage() {
    try {
        if (navigator.storage && typeof navigator.storage.persist === 'function') {
            await navigator.storage.persist();
        }
    } catch (e) {}
}

// מיזוג בטוח ללא דריסה: משמר נתונים ישנים + חדשים
function mergeProtectedDataArrays(existingArr, incomingArr, uniqueKeyFn) {
    const map = new Map();
    (Array.isArray(existingArr) ? existingArr : []).forEach(item => {
        if (!item) return;
        const k = uniqueKeyFn(item);
        if (k) map.set(k, item);
    });
    (Array.isArray(incomingArr) ? incomingArr : []).forEach(item => {
        if (!item) return;
        const k = uniqueKeyFn(item);
        if (!k) return;
        if (!map.has(k)) {
            map.set(k, item);
        } else {
            const cur = map.get(k);
            // בהזמנות: שמור את הגרסה המתקדמת יותר (לפי revision / updatedAt) מבלי למחוק שדות קיימים
            if (item.orderNumber) {
                const revCur = Number(cur.revision) || 1;
                const revInc = Number(item.revision) || 1;
                if (revInc > revCur) {
                    map.set(k, { ...cur, ...item });
                }
            }
        }
    });
    return Array.from(map.values());
}

function migrateLegacyStorageKeysNonDestructive() {
    try {
        // מיזוג מפתחות לקוחות ישנים (v1..v3 -> v4)
        ['klil_golan_customers_v1', 'klil_golan_customers_v2', 'klil_golan_customers_v3'].forEach(oldK => {
            const rawOld = safeGetStorage(oldK);
            if (!rawOld) return;
            try {
                const arrOld = JSON.parse(rawOld);
                if (Array.isArray(arrOld) && arrOld.length > 0) {
                    const curRaw = safeGetStorage(STORAGE_KEY_CUSTOMERS);
                    const curArr = curRaw ? JSON.parse(curRaw) : [];
                    const merged = mergeProtectedDataArrays(curArr, arrOld, c => String(c.username || '').toLowerCase());
                    safeSetStorage(STORAGE_KEY_CUSTOMERS, JSON.stringify(merged));
                }
            } catch (e) {}
        });

        // מיזוג מפתחות הזמנות ישנות (v1..v4 -> v5) כדי שהיסטוריית הזמנות ישנות תישמר תמיד!
        ['klil_golan_orders_v1', 'klil_golan_orders_v2', 'klil_golan_orders_v3', 'klil_golan_orders_v4'].forEach(oldK => {
            const rawOld = safeGetStorage(oldK);
            if (!rawOld) return;
            try {
                const arrOld = JSON.parse(rawOld);
                if (Array.isArray(arrOld) && arrOld.length > 0) {
                    const curRaw = safeGetStorage(STORAGE_KEY_ORDERS);
                    const curArr = curRaw ? JSON.parse(curRaw) : [];
                    const merged = mergeProtectedDataArrays(curArr, arrOld, o => String(o.orderNumber || o.id || '').toUpperCase());
                    safeSetStorage(STORAGE_KEY_ORDERS, JSON.stringify(merged));
                }
            } catch (e) {}
        });

        // מיזוג עריכות ופרופילים חדשים קודמים (v1..v2 -> v3)
        ['klil_golan_profile_edits_v1', 'klil_golan_profile_edits_v2'].forEach(oldK => {
            const rawOld = safeGetStorage(oldK);
            if (!rawOld) return;
            try {
                const objOld = JSON.parse(rawOld);
                if (objOld && typeof objOld === 'object') {
                    const curRaw = safeGetStorage(STORAGE_KEY_PROFILE_EDITS);
                    const curObj = curRaw ? JSON.parse(curRaw) : { edits: {}, deleted: [] };
                    curObj.edits = { ...(objOld.edits || {}), ...(curObj.edits || {}) };
                    curObj.deleted = Array.from(new Set([...(curObj.deleted || []), ...(objOld.deleted || [])]));
                    safeSetStorage(STORAGE_KEY_PROFILE_EDITS, JSON.stringify(curObj));
                }
            } catch (e) {}
        });
    } catch (e) {}
}

async function hydrateAllProtectedDataFromVaultDB() {
    try {
        const db = await openKlilPersistentVaultDB();
        if (!db) return false;
        const restoredKeys = [];
        await new Promise((resolve) => {
            const tx = db.transaction(KLIL_VAULT_STORE, 'readonly');
            const store = tx.objectStore(KLIL_VAULT_STORE);
            let pending = KLIL_PROTECTED_KEYS.length;
            if (pending === 0) { resolve(); return; }
            KLIL_PROTECTED_KEYS.forEach(key => {
                const req = store.get(key);
                req.onsuccess = function() {
                    const vaultVal = req.result;
                    if (typeof vaultVal === 'string' && vaultVal.length > 2) {
                        const localVal = safeGetStorage(key);
                        if (!localVal) {
                            // שחזור אוטומטי אם localStorage התרוקן!
                            _klilMemStorage[key] = vaultVal;
                            try { window.localStorage.setItem(key, vaultVal); } catch (e) {}
                            restoredKeys.push(key);
                        } else if (key === STORAGE_KEY_ORDERS) {
                            try {
                                const locArr = JSON.parse(localVal);
                                const vArr = JSON.parse(vaultVal);
                                const merged = mergeProtectedDataArrays(locArr, vArr, o => String(o.orderNumber || o.id || '').toUpperCase());
                                if (merged.length > locArr.length) {
                                    const s = JSON.stringify(merged);
                                    _klilMemStorage[key] = s;
                                    try { window.localStorage.setItem(key, s); } catch (e) {}
                                    restoredKeys.push(key);
                                }
                            } catch (e) {}
                        } else if (key === STORAGE_KEY_CUSTOMERS) {
                            try {
                                const locArr = JSON.parse(localVal);
                                const vArr = JSON.parse(vaultVal);
                                const merged = mergeProtectedDataArrays(locArr, vArr, c => String(c.username || '').toLowerCase());
                                if (merged.length > locArr.length) {
                                    const s = JSON.stringify(merged);
                                    _klilMemStorage[key] = s;
                                    try { window.localStorage.setItem(key, s); } catch (e) {}
                                    restoredKeys.push(key);
                                }
                            } catch (e) {}
                        } else if (key === STORAGE_KEY_PROFILE_EDITS) {
                            try {
                                const locObj = JSON.parse(localVal);
                                const vObj = JSON.parse(vaultVal);
                                const mergedEdits = { ...(vObj.edits || {}), ...(locObj.edits || {}) };
                                if (Object.keys(mergedEdits).length > Object.keys(locObj.edits || {}).length) {
                                    const s = JSON.stringify({
                                        edits: mergedEdits,
                                        deleted: Array.from(new Set([...(vObj.deleted || []), ...(locObj.deleted || [])]))
                                    });
                                    _klilMemStorage[key] = s;
                                    try { window.localStorage.setItem(key, s); } catch (e) {}
                                    restoredKeys.push(key);
                                }
                            } catch (e) {}
                        }
                    } else if (safeGetStorage(key)) {
                        // גיבוי ראשוני של הנתונים הקיימים לתוך הכספת
                        persistKeyToVaultDB(key, safeGetStorage(key));
                    }
                    pending--;
                    if (pending === 0) resolve();
                };
                req.onerror = function() {
                    pending--;
                    if (pending === 0) resolve();
                };
            });
        });

        if (restoredKeys.length > 0) {
            loadCustomersData();
            loadOrdersRepositoryData();
            loadAdminUsersData();
            loadAdminAuditLogData();
            const _w = document.getElementById('welcome-screen');
            const _wVis = _w && _w.style.display !== 'none' && getComputedStyle(_w).display !== 'none';
            if (!_wVis && typeof window.ensureCatalogAndAdminUIReady === 'function') {
                window.ensureCatalogAndAdminUIReady();
                applySavedProfileEdits(true);
            } else {
                window._klilPendingCatalogEditsRefresh = true;
            }
            updatePendingCustomersBadges();
            updateCustomerOrdersCountBadge();
            renderInlineOrdersPanel();
            renderAdminOrdersRepository();
            renderAdminCustomersList();
            if (typeof renderMgrProfileList === 'function') renderMgrProfileList();
        }
        return restoredKeys.length > 0;
    } catch (e) {
        return false;
    }
}
window.hydrateAllProtectedDataFromVaultDB = hydrateAllProtectedDataFromVaultDB;

function buildFullSystemBackupObject() {
    loadCustomersData();
    loadOrdersRepositoryData();
    loadAdminUsersData();
    loadAdminAuditLogData();
    loadFavoritesData();
    loadChatMessagesData(false);
    const profileEdits = getSavedProfileEditsMap();
    return {
        app: 'Klil_Golan_Ordering_System',
        backupVersion: 1,
        exportedAt: new Date().toISOString(),
        customers: customersList,
        orders: ordersRepository,
        orderSeq: safeGetStorage(STORAGE_KEY_ORDER_SEQ) || '1004',
        profileEdits: profileEdits,
        adminUsers: adminUsersList,
        auditLog: adminAuditLogList,
        favorites: favoritesByUser,
        chatMessages: chatMessagesList
    };
}
window.buildFullSystemBackupObject = buildFullSystemBackupObject;

function downloadFullSystemBackupFile() {
    const data = buildFullSystemBackupObject();
    const jsonStr = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateTag = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `Klil_Golan_Full_Backup_${dateTag}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    showToast(`💾 קובץ גיבוי מלא הורד (${data.customers.length} לקוחות, ${data.orders.length} הזמנות, ${Object.keys(data.profileEdits.edits || {}).length} פרופילים מעודכנים)!`, 'success');
}
window.downloadFullSystemBackupFile = downloadFullSystemBackupFile;

function restoreFullSystemBackupFromObject(backupObj) {
    if (!backupObj || typeof backupObj !== 'object') {
        showToast('קובץ הגיבוי אינו תקין.', 'error');
        return false;
    }
    loadCustomersData();
    loadOrdersRepositoryData();
    loadAdminUsersData();
    loadAdminAuditLogData();

    if (Array.isArray(backupObj.customers)) {
        customersList = mergeProtectedDataArrays(customersList, backupObj.customers, c => String(c.username || '').toLowerCase());
        saveCustomersData();
    }
    if (Array.isArray(backupObj.orders)) {
        ordersRepository = mergeProtectedDataArrays(ordersRepository, backupObj.orders, o => String(o.orderNumber || o.id || '').toUpperCase())
            .sort((a, b) => (b.orderSeq || 0) - (a.orderSeq || 0));
        saveOrdersRepositoryData();
    }
    if (backupObj.orderSeq) {
        const curSeq = parseInt(safeGetStorage(STORAGE_KEY_ORDER_SEQ) || '1000', 10) || 1000;
        const incSeq = parseInt(backupObj.orderSeq, 10) || 1000;
        safeSetStorage(STORAGE_KEY_ORDER_SEQ, String(Math.max(curSeq, incSeq)));
    }
    if (backupObj.profileEdits && typeof backupObj.profileEdits === 'object') {
        const curEdits = getSavedProfileEditsMap();
        const mergedEdits = { ...(backupObj.profileEdits.edits || {}), ...(curEdits.edits || {}) };
        const mergedDeleted = Array.from(new Set([...(backupObj.profileEdits.deleted || []), ...(curEdits.deleted || [])]));
        saveProfileEditsMap({ edits: mergedEdits, deleted: mergedDeleted });
        if (typeof window.ensureCatalogAndAdminUIReady === 'function') window.ensureCatalogAndAdminUIReady();
    applySavedProfileEdits(true);
    }
    if (Array.isArray(backupObj.adminUsers)) {
        adminUsersList = mergeProtectedDataArrays(adminUsersList, backupObj.adminUsers, a => String(a.username || '').toLowerCase());
        saveAdminUsersData();
    }
    if (Array.isArray(backupObj.auditLog)) {
        adminAuditLogList = mergeProtectedDataArrays(adminAuditLogList, backupObj.auditLog, l => String(l.id || l.timestamp || ''));
        saveAdminAuditLogData();
    }
    if (Array.isArray(backupObj.chatMessages)) {
        loadChatMessagesData(false);
        chatMessagesList = mergeProtectedDataArrays(chatMessagesList, backupObj.chatMessages, m => String(m.id || ''));
        saveChatMessagesData(true, true);
    }

    updatePendingCustomersBadges();
    updateCustomerOrdersCountBadge();
    renderInlineOrdersPanel();
    renderAdminOrdersRepository();
    renderAdminCustomersList();
    renderAdminUsersList();
    if (typeof renderMgrProfileList === 'function') renderMgrProfileList();
    refreshBackupVaultStatsUI();
    showToast('✅ כל הנתונים מהגיבוי שוחזרו ומוזגו בהצלחה מבלי לפגוע בהיסטוריה הקיימת!', 'success');
    return true;
}
window.restoreFullSystemBackupFromObject = restoreFullSystemBackupFromObject;

function handleBackupFileUpload(inputEl) {
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(ev) {
        try {
            const parsed = JSON.parse(ev.target.result);
            restoreFullSystemBackupFromObject(parsed);
        } catch (e) {
            showToast('שגיאה בקריאת קובץ הגיבוי. ודא שזהו קובץ JSON תקין.', 'error');
        }
    };
    reader.readAsText(file, 'utf-8');
    inputEl.value = '';
}
window.handleBackupFileUpload = handleBackupFileUpload;

function refreshBackupVaultStatsUI() {
    const el = document.getElementById('klilVaultBackupStatsBox');
    if (!el) return;
    const editsCount = Object.keys(getSavedProfileEditsMap().edits || {}).length;
    el.innerHTML = `
        <div>👥 <b>לקוחות שמורים:</b> ${customersList.length}</div>
        <div>📦 <b>הזמנות והיסטוריה:</b> ${ordersRepository.length}</div>
        <div>📐 <b>פרופילים חדשים/ערוכים:</b> ${editsCount}</div>
        <div>🛡️ <b>משתמשי מנהל:</b> ${adminUsersList.length}</div>
    `;
}

function openBackupVaultModal() {
    refreshBackupVaultStatsUI();
    const ov = document.getElementById('klilBackupVaultModalOverlay');
    if (ov) ov.style.display = 'flex';
}
window.openBackupVaultModal = openBackupVaultModal;

function closeBackupVaultModal() {
    const ov = document.getElementById('klilBackupVaultModalOverlay');
    if (ov) ov.style.display = 'none';
}
window.closeBackupVaultModal = closeBackupVaultModal;



// 3 מצבי קידוד QR עבור מערכת Priority של הספק:
// 1. 'wedge_sku_qty': מק"ט + TAB + כמות + ENTER (לסריקה ישירה לתוך טבלת פירוט הזמנה ב-Priority באמצעות סורק מקלדת)
// 2. 'wedge_full_row': מק"ט + TAB + כמות + TAB + אורך + TAB + צבע + ENTER
// 3. 'full_order_packet': כותרת הזמנה מלאה (מס' הזמנה, ח.פ/לקוח, תאריך, מיקום) + כל שורות הפרופילים
let activePriorityQrMode = safeGetStorage(STORAGE_KEY_PRIORITY_QR_MODE) || 'priority_enter_row';
let activePriorityModalOrderNumber = null;
let activeCustomerPriorityQrMode = safeGetStorage(STORAGE_KEY_CUST_QR_MODE) || 'wedge_customer_tab';
let activeCustomerPriorityModalCustId = null;

// בדיקת תקינות סיסמה: לפחות 6 תווים, לפחות אות אחת באנגלית ולפחות ספרה אחת
function isValidCustomerPassword(pass) {
    const s = String(pass || '').trim();
    if (s.length < 6) return false;
    if (!/[a-zA-Z]/.test(s)) return false;
    if (!/[0-9]/.test(s)) return false;
    return true;
}
window.isValidCustomerPassword = isValidCustomerPassword;

// בניית מחרוזת QR לפתיחת כרטיס לקוח במערכת Priority (שם העסק, שם הלקוח/איש קשר, ח.פ/ע.מ/ת.ז, טלפון, אימייל, כתובת)
function buildCustomerPriorityQrPayload(custObj, modeOverride = null) {
    if (!custObj) return '';
    const mode = modeOverride || activeCustomerPriorityQrMode || 'wedge_customer_tab';
    const bName = String(custObj.businessName || '').trim();
    const cName = String(custObj.contactName || custObj.businessName || '').trim();
    const compId = String(custObj.companyId || '').trim();
    const phone = String(custObj.phone || custObj.username || '').trim();
    const email = String(custObj.email || '').trim();
    const addr = String(custObj.deliveryLocation || '').trim();

    if (mode === 'wedge_customer_tab') {
        // מצב 1 (סורק מקלדת למסך "לקוחות" ב-Priority): שם העסק -> TAB -> שם הלקוח/איש קשר -> TAB -> ח.פ/ע.מ -> TAB -> טלפון -> TAB -> אימייל -> TAB -> כתובת -> ENTER
        return `${bName}\t${cName}\t${compId}\t${phone}\t${email}\t${addr}\r\n`;
    }

    // מצב 2 (חבילת כרטיס לקוח מובנית ל-Priority):
    return `PRIORITY_CUSTOMER|BIZ:${bName}|CONTACT:${cName}|ID:${compId}|PHONE:${phone}|EMAIL:${email}|ADDR:${addr}`;
}
window.buildCustomerPriorityQrPayload = buildCustomerPriorityQrPayload;

function getCustomerForPriorityQrModal(custId = null) {
    loadCustomersData();
    if (custId !== null && custId !== undefined && custId !== '') {
        const found = customersList.find(c => String(c.id) === String(custId) || String(c.username).toLowerCase() === String(custId).toLowerCase());
        if (found) return found;
    }
    if (currentLoggedCustomer && !currentLoggedCustomer.isAdmin) {
        const found = customersList.find(c => String(c.id) === String(currentLoggedCustomer.id) || String(c.username).toLowerCase() === String(currentLoggedCustomer.username).toLowerCase());
        return found || currentLoggedCustomer;
    }
    return customersList[0] || null;
}

function openCustomerPriorityQrModal(custId = null) {
    loadCustomersData();
    activeCustomerPriorityModalCustId = custId;
    renderCustomerPriorityQrModalContent();
    const ov = document.getElementById('customerPriorityQrModalOverlay');
    if (ov) ov.style.display = 'flex';
}
window.openCustomerPriorityQrModal = openCustomerPriorityQrModal;

function closeCustomerPriorityQrModal() {
    const ov = document.getElementById('customerPriorityQrModalOverlay');
    if (ov) ov.style.display = 'none';
}
window.closeCustomerPriorityQrModal = closeCustomerPriorityQrModal;

function setCustomerPriorityQrMode(newMode) {
    activeCustomerPriorityQrMode = newMode;
    try { safeSetStorage(STORAGE_KEY_CUST_QR_MODE, newMode); } catch (e) {}
    renderCustomerPriorityQrModalContent();
    renderAdminCustomersList();
    refreshCustomerAuthUI();
}
window.setCustomerPriorityQrMode = setCustomerPriorityQrMode;

function renderCustomerPriorityQrModalContent() {
    const body = document.getElementById('customerPriorityQrModalBody');
    if (!body) return;
    const cust = getCustomerForPriorityQrModal(activeCustomerPriorityModalCustId);
    if (!cust) {
        body.innerHTML = '<div style="padding:20px; text-align:center;">לא נמצאו פרטי לקוח.</div>';
        return;
    }

    const titleEl = document.getElementById('customerPriorityQrModalTitle');
    const statusLabel = cust.approved === false ? '⏳ ממתין לאישור הרשמה (ניתן לסרוק ל-Priority כבר עכשיו!)' : '🟢 לקוח מאושר במערכת';
    if (titleEl) {
        titleEl.innerHTML = `🪪 QR לפתיחת כרטיס לקוח ב-Priority: ${escapeXml(cust.businessName)}`;
    }

    const payload = buildCustomerPriorityQrPayload(cust, activeCustomerPriorityQrMode);
    const qrSvgUri = generateQrSvgDataUri(payload, 250);

    body.innerHTML = `
        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(270px, 1fr)); gap:16px; align-items:center;">
            <div style="background:#ffffff; border:3px solid #0f766e; border-radius:14px; padding:16px; text-align:center; box-shadow:0 4px 14px rgba(15,118,110,0.12);">
                <div style="font-weight:bold; color:#002060; font-size:1.05rem; margin-bottom:2px;">🏢 ${escapeXml(cust.businessName)}</div>
                <div style="font-size:0.86rem; color:#0f766e; font-weight:bold; margin-bottom:6px;">👤 איש קשר: ${escapeXml(cust.contactName || cust.businessName || '-')} | 🪪 ${klilIdLabel(cust.companyId)}: ${escapeXml(cust.companyId || '-')}</div>
                <img src="${qrSvgUri}" alt="Priority Customer QR" style="width:240px; height:240px; display:block; margin:0 auto; border:1px solid #cbd5e1; padding:8px; background:#fff; border-radius:8px;">
                <div style="font-size:0.8rem; color:#0f766e; font-weight:bold; margin-top:8px;">✅ סרוק עם הסורק כדי לפתוח ולהזין כרטיס לקוח ישירות ב-Priority</div>
            </div>

            <div style="display:flex; flex-direction:column; gap:10px;">
                <div style="display:flex; justify-content:flex-start;">
                    <span style="font-size:0.82rem; font-weight:bold; background:#f0fdfa; padding:4px 12px; border-radius:12px; border:1.5px solid #14b8a6; color:#0f766e;">${statusLabel}</span>
                </div>
                <div style="background:#ffffff; border:1px solid #cbd5e1; border-radius:10px; padding:14px;">
                    <div style="font-weight:bold; color:#002060; margin-bottom:8px; font-size:0.95rem;">📋 הפרמטרים שמקודדים ב-QR לפתיחת כרטיס ב-Priority:</div>
                    <div style="font-size:0.9rem; color:#1e293b; line-height:1.75;">
                        • <b>שם העסק:</b> ${escapeXml(cust.businessName || '-')}<br>
                        • <b>שם הלקוח / איש קשר:</b> ${escapeXml(cust.contactName || '-')}<br>
                        • <b>${klilIdLabel(cust.companyId)}:</b> ${escapeXml(cust.companyId || '-')}<br>
                        • <b>מספר טלפון:</b> ${escapeXml(cust.phone || '-')}<br>
                        • <b>כתובת אימייל:</b> ${escapeXml(cust.email || '-')}<br>
                        • <b>כתובת אספקה:</b> ${escapeXml(cust.deliveryLocation || '-')}
                    </div>
                </div>
                ${isAdminAuthenticated && cust.approved === false ? `
                <button type="button" onclick="approveCustomerRegistration('${cust.id}'); renderCustomerPriorityQrModalContent();" style="background:#16a34a; color:#fff; border:none; padding:11px 16px; border-radius:9px; font-weight:bold; font-size:0.96rem; cursor:pointer; box-shadow:0 3px 10px rgba(22,163,74,0.3);">
                    ✅ הזנתי ב-Priority — אשר כעת רישום לקוח לכניסה למערכת
                </button>
                ` : ''}
            </div>
        </div>
    `;
}

function runCustomerQrSimulationTest() {
    const cust = getCustomerForPriorityQrModal(activeCustomerPriorityModalCustId);
    if (!cust) return;
    const resBox = document.getElementById('customerQrSimulationResultBox');
    if (!resBox) return;

    resBox.style.display = 'block';
    resBox.innerHTML = `
        <div style="font-weight:bold; color:#0f766e; margin-bottom:6px; font-size:0.9rem;">
            🎯 סימולציית סריקת QR כרטיס לקוח ל-Priority — כל 6 השדות נקלטו בהצלחה:
        </div>
        <div style="overflow-x:auto;">
            <table style="width:100%; border-collapse:collapse; font-size:0.84rem; border:1px solid #cbd5e1;">
                <thead>
                    <tr style="background:#002060; color:#fff;">
                        <th style="padding:6px;">עמודה 1: שם העסק</th>
                        <th style="padding:6px;">עמודה 2: שם הלקוח / איש קשר</th>
                        <th style="padding:6px;">עמודה 3: ח.פ / ע.מ / ת.ז</th>
                        <th style="padding:6px;">עמודה 4: טלפון</th>
                        <th style="padding:6px;">עמודה 5: אימייל</th>
                        <th style="padding:6px;">עמודה 6: כתובת</th>
                    </tr>
                </thead>
                <tbody>
                    <tr style="border-bottom:1px solid #e2e8f0; text-align:center;">
                        <td style="padding:6px; font-weight:bold; color:#002060;">${escapeXml(cust.businessName || '')}</td>
                        <td style="padding:6px; font-weight:bold; color:#0f766e;">${escapeXml(cust.contactName || '')}</td>
                        <td style="padding:6px; font-family:monospace; font-weight:bold;">${escapeXml(cust.companyId || '')}</td>
                        <td style="padding:6px;">${escapeXml(cust.phone || '')}</td>
                        <td style="padding:6px;">${escapeXml(cust.email || '')}</td>
                        <td style="padding:6px;">${escapeXml(cust.deliveryLocation || '')}</td>
                    </tr>
                </tbody>
            </table>
        </div>
    `;
    resBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
window.runCustomerQrSimulationTest = runCustomerQrSimulationTest;

function buildCustomerPriorityHebrewFileText(cust) {
    if (!cust) return '';
    return [
        `שם העסק: ${cust.businessName || '-'}`,
        `שם הלקוח / איש קשר: ${cust.contactName || '-'}`,
        `${klilIdLabel(cust.companyId)}: ${cust.companyId || '-'}`,
        `מספר טלפון: ${cust.phone || '-'}`,
        `כתובת אימייל: ${cust.email || '-'}`,
        `כתובת אספקה: ${cust.deliveryLocation || '-'}`
    ].join('\r\n');
}
window.buildCustomerPriorityHebrewFileText = buildCustomerPriorityHebrewFileText;

function sanitizeBusinessFilename(rawName, fallback = 'לקוח') {
    const cleaned = String(rawName || '')
        .replace(/[\/:*?"<>|״׳'"]/g, '')
        .replace(/\s+/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_+|_+$/g, '')
        .trim();
    return cleaned || fallback;
}
window.sanitizeBusinessFilename = sanitizeBusinessFilename;

function downloadCurrentCustomerPriorityFile() {
    const cust = getCustomerForPriorityQrModal(activeCustomerPriorityModalCustId);
    if (!cust) return;
    const content = '\uFEFF' + buildCustomerPriorityHebrewFileText(cust);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sanitizeBusinessFilename(cust.businessName || cust.username, 'לקוח')}_Priority_Customer.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    showToast('📥 קובץ הקמת כרטיס לקוח בעברית הורד למחשב!', 'success');
}
window.downloadCurrentCustomerPriorityFile = downloadCurrentCustomerPriorityFile;

function getProfileBarcodeCode(itemId, sku) {
    const cleanSku = (sku && sku !== 'null' && String(sku).trim() !== '') ? String(sku).trim() : '';
    if (cleanSku) return cleanSku;
    const idStr = String(itemId || '').trim();
    if (idStr) return 'KLIL-P' + idStr;
    return 'KLIL-ITEM';
}
window.getProfileBarcodeCode = getProfileBarcodeCode;

function generateQrMatrix(text) {
    // 20.12 (יורם): QR לא מופיע באתר (16.12), אז גם לא מייצרים אותו. הנתונים נשארים. להחזרה: window.KLIL_QR_ON = true
    if (!window.KLIL_QR_ON) return null;
    if (typeof window.QRCodeEngine !== 'function') return null;
    try {
        const rawText = String(text || '');
        const utf8Bytes = unescape(encodeURIComponent(rawText));
        // בחירת רמת תיקון שגיאות M לעד 500 תווים, או L להזמנות גדולות מאוד כדי שהריבועים יישארו גדולים ונוחים לסריקה
        const errLevel = utf8Bytes.length > 450 ? window.QRErrorCorrectLevel.L : window.QRErrorCorrectLevel.M;
        const qr = new window.QRCodeEngine(-1, errLevel);
        qr.addData(utf8Bytes);
        qr.make();
        return qr;
    } catch (e) {
        console.warn('QR generation error:', e);
        return null;
    }
}

function generateQrSvgString(text, sizePx = 150) {
    const qr = generateQrMatrix(text);
    if (!qr) return '';
    const count = qr.getModuleCount();
    const quietZone = 3;
    const totalModules = count + quietZone * 2;
    let paths = '';
    for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
            if (qr.isDark(r, c)) {
                paths += `M${c + quietZone},${r + quietZone}h1v1h-1z`;
            }
        }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalModules} ${totalModules}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#ffffff"/><path d="${paths}" fill="#000000"/></svg>`;
}

function generateQrSvgDataUri(text, sizePx = 150) {
    const svg = generateQrSvgString(text, sizePx);
    if (!svg) return '';
    return 'data:image/svg+xml;base64,' + window.btoa(unescape(encodeURIComponent(svg)));
}
window.generateQrSvgDataUri = generateQrSvgDataUri;

function generateQrPngDataUri(text, sizePx = 220) {
    const qr = generateQrMatrix(text);
    if (!qr) return '';
    try {
        const count = qr.getModuleCount();
        const quietZone = 4;
        const totalModules = count + quietZone * 2;
        const scale = Math.max(3, Math.floor(sizePx / totalModules));
        const canvasSize = totalModules * scale;
        const canvas = document.createElement('canvas');
        canvas.width = canvasSize;
        canvas.height = canvasSize;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvasSize, canvasSize);
        ctx.fillStyle = '#000000';
        for (let r = 0; r < count; r++) {
            for (let c = 0; c < count; c++) {
                if (qr.isDark(r, c)) {
                    ctx.fillRect((c + quietZone) * scale, (r + quietZone) * scale, scale, scale);
                }
            }
        }
        return canvas.toDataURL('image/png');
    } catch (e) {
        return '';
    }
}
window.generateQrPngDataUri = generateQrPngDataUri;

// בניית מחרוזת הנתונים של שורת פרופיל בודדת עבור Priority:
// מק"ט -> Enter פעמיים (מדלג על תאור מוצר) -> כמות -> Enter -> אורך -> Enter -> קוד צבע
function buildSingleOrderItemQrPayload(item, defaultColor = 'לבן') {
    const barcode = getProfileBarcodeCode(item.itemId, item.cat);
    const qty = Number(item.qty) || 1;
    const len = Number(item.length) || 6;
    const col = String(item.color || defaultColor || 'לבן').trim();
    return `${barcode}\r\n\r\n${qty}\r\n${len}\r\n${col}`;
}

// בניית מחרוזת הנתונים של ההזמנה המלאה לתוך ה-QR המרכזי עבור Priority ERP
function buildOrderPriorityQrPayload(orderObj, modeOverride = null) {
    const mode = modeOverride || activePriorityQrMode || 'priority_enter_row';
    const items = Array.isArray(orderObj.items) ? orderObj.items : [];
    const defColor = orderObj.defaultColor || 'לבן';

    if (mode === 'priority_enter_row') {
        // מצב פריוריטי מדויק (Enter): מק"ט -> Enterx2 (דילוג על תאור מוצר) -> כמות -> Enter -> אורך -> Enter -> קוד צבע
        return items.map(it => {
            const code = getProfileBarcodeCode(it.itemId, it.cat);
            const qty = Number(it.qty) || 1;
            const len = Number(it.length) || 6;
            const col = String(it.color || defColor).trim();
            return `${code}\r\n\r\n${qty}\r\n${len}\r\n${col}`;
        }).join('\r\n') + '\r\n';
    }

    if (mode === 'wedge_sku_qty') {
        // מצב TAB מקוצר: מק"ט + TAB + כמות + ENTER לכל שורה
        return items.map(it => {
            const code = getProfileBarcodeCode(it.itemId, it.cat);
            const qty = Number(it.qty) || 1;
            return `${code}\t${qty}`;
        }).join('\r\n') + '\r\n';
    }

    if (mode === 'wedge_full_row') {
        // מצב TAB מלא: מק"ט + TAB + כמות + TAB + אורך + TAB + צבע + ENTER לכל שורה
        return items.map(it => {
            const code = getProfileBarcodeCode(it.itemId, it.cat);
            const qty = Number(it.qty) || 1;
            const len = Number(it.length) || 6;
            const col = String(it.color || defColor).trim();
            return `${code}\t${qty}\t${len}\t${col}`;
        }).join('\r\n') + '\r\n';
    }

    // מצב 3 ('full_order_packet'): כל פרטי ההזמנה (כותרת + לקוח + ח.פ + כל השורות) בקוד QR אחד
    const custRecord = customersList.find(c =>
        (orderObj.customerUsername && c.username.toLowerCase() === orderObj.customerUsername.toLowerCase()) ||
        (orderObj.businessName && c.businessName === orderObj.businessName)
    );
    const companyId = custRecord && custRecord.companyId ? custRecord.companyId : '';
    const ordNum = orderObj.orderNumber || 'NEW';
    const biz = orderObj.businessName || '';
    const loc = orderObj.deliveryLocation || '';
    const clientLbl = orderObj.clientLabel || '';
    const dateStr = getShortDateDisplay(orderObj.updatedAt || orderObj.createdAt || new Date().toLocaleDateString('he-IL'));

    const linesStr = items.map(it => {
        const code = getProfileBarcodeCode(it.itemId, it.cat);
        const qty = Number(it.qty) || 1;
        const len = Number(it.length) || 6;
        const col = String(it.color || defColor).trim();
        return `${code},${qty},${len},${col}`;
    }).join(';');

    return `PRIORITY_ORDER|ORD:${ordNum}|COMPANY_ID:${companyId}|BIZ:${biz}|CLIENT:${clientLbl}|LOC:${loc}|DATE:${dateStr}|ITEMS:${linesStr}`;
}

function openSingleProfileQrModal(itemId) {
    const row = document.querySelector(`.item-row[data-id="${itemId}"]`);
    if (!row) return;
    const id = row.dataset.id || '';
    const desc = row.dataset.desc || '';
    const sku = (row.dataset.cat && row.dataset.cat !== 'null') ? row.dataset.cat : '';
    const weight = row.dataset.weight || '';
    const barcode = getProfileBarcodeCode(id, sku);
    const qrSvgUri = generateQrSvgDataUri(barcode, 165);

    const imgEl = row.querySelector('.item-img');
    const imgSrc = row.dataset.dimImg || ((imgEl && imgEl.src) ? imgEl.src : (typeof DEFAULT_PROFILE_SVG !== 'undefined' ? DEFAULT_PROFILE_SVG : ''));
    const catSec = row.closest('.category-section');
    const categoryName = catSec ? (catSec.querySelector('.category-title')?.textContent.trim() || 'כללי') : 'כללי';

    const wNum = parseFloat(weight);
    const hasNumericWeight = !isNaN(wNum) && wNum > 0;
    const weight6mText = hasNumericWeight ? `${wNum} ק״ג למוט (6 מ׳)` : 'מכירה לפי יחידה';
    const weight1mText = hasNumericWeight ? `${(wNum / 6).toFixed(3)} ק״ג למטר רץ (1 מ׳)` : 'מכירה לפי יחידה';

    const titleEl = document.getElementById('singleProfileQrTitle');
    if (titleEl) titleEl.textContent = `🪪 תעודת זהות פרופיל #${window.klilProfileNo ? window.klilProfileNo(id) : id}: ${desc} (${barcode})`;

    const bodyEl = document.getElementById('singleProfileQrBody');
    if (bodyEl) {
        bodyEl.innerHTML = `
            <div id="printableSingleProfileQrCard" style="border:2.5px solid #002060; border-radius:14px; padding:18px; background:#ffffff; box-shadow:0 4px 14px rgba(0,32,96,0.1);">
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; border-bottom:2px solid #e2e8f0; padding-bottom:10px; margin-bottom:14px;">
                    <div>
                        <div style="font-size:0.84rem; color:#0f766e; font-weight:bold;">🪪 קליל גולן — תעודת זהות פרופיל ושרטוט מוגדל</div>
                        <div style="font-size:1.3rem; font-weight:bold; color:#002060; margin-top:2px;">#${escapeXml(window.klilProfileNo ? window.klilProfileNo(id) : id)} — ${escapeXml(desc)}</div>
                    </div>
                    <span style="background:#eef2ff; color:#1e3a8a; border:1.5px solid #93c5fd; padding:4px 12px; border-radius:20px; font-weight:bold; font-size:0.88rem;">קטגוריה: ${escapeXml(categoryName)}</span>
                </div>

                <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap:18px; align-items:stretch;">
                    <!-- ריבוע התמונה המוגדלת עם קונטור כפול מדגיש -->
                    <div style="background:#ffffff; border:3px solid #002060; outline:3px solid #EC8F56; outline-offset:2px; border-radius:12px; padding:14px; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; box-shadow:0 4px 12px rgba(0,32,96,0.12);">
                        <div style="font-size:0.84rem; font-weight:bold; color:#002060; margin-bottom:8px;">📐 שרטוט פרופיל מוגדל</div>
                        <img src="${imgSrc}" alt="${escapeXml(desc)}" style="width:210px; height:190px; object-fit:contain; display:block; margin:0 auto; background:#fff; padding:6px; border:1.5px solid #cbd5e1; border-radius:8px;">
                        <div style="font-size:0.8rem; color:#475569; margin-top:8px; font-weight:bold;">${escapeXml(desc)}</div>
                    </div>

                    <!-- פרטי תעודת הזהות המלאה + קוד ה-QR של הפרופיל ביחד -->
                    <div style="display:flex; flex-direction:column; justify-content:space-between; gap:12px;">
                        <div style="background:#f8fafc; border:1.5px solid #cbd5e1; border-radius:10px; padding:12px 14px;">
                            <div style="font-weight:bold; color:#002060; font-size:0.95rem; margin-bottom:8px; border-bottom:1px solid #e2e8f0; padding-bottom:4px;">📋 נתוני תעודת זהות פרופיל:</div>
                            <div style="font-size:0.9rem; color:#1e293b; line-height:1.75;">
                                • <b>מספר סידורי בקטלוג:</b> <span style="color:#002060; font-weight:bold;">#${escapeXml(window.klilProfileNo ? window.klilProfileNo(id) : id)}</span><br>
                                • <b>שם / תיאור הפרופיל:</b> <b>${escapeXml(desc)}</b><br>
                                • <b>מק״ט / ברקוד פרופיל:</b> <span style="font-family:monospace; background:#eef2ff; color:#002060; padding:1px 7px; border-radius:4px; font-weight:bold;">${escapeXml(barcode)}</span><br>
                                • <b>קטגוריית פרופיל:</b> ${escapeXml(categoryName)}<br>
                                • <b>משקל תאורטי למוט (6 מ׳):</b> <b style="color:#0f766e;">${escapeXml(weight6mText)}</b><br>
                                • <b>משקל תאורטי למטר רץ:</b> ${escapeXml(weight1mText)}
                            </div>
                        </div>

                        
                    </div>
                </div>
            </div>
        `;
    }
    document.getElementById('singleProfileQrModalOverlay').style.display = 'flex';
}
window.openSingleProfileQrModal = openSingleProfileQrModal;
window.openProfileIdentityModal = openSingleProfileQrModal;

function closeSingleProfileQrModal() {
    const ov = document.getElementById('singleProfileQrModalOverlay');
    if (ov) ov.style.display = 'none';
}

function printSingleProfileQrLabel() {
    const card = document.getElementById('printableSingleProfileQrCard');
    if (!card) return;
    const w = window.open('', '_blank', 'width=500,height=500');
    if (!w) return;
    w.document.write('<html dir="rtl" lang="he"><head><title>מדבקת QR לפרופיל</title></head><body style="font-family:Tahoma,sans-serif;text-align:center;padding:30px;">');
    w.document.write(card.outerHTML);
    w.document.write('</bo' + 'dy></ht' + 'ml>');
    w.document.close();
    w.focus();
    setTimeout(() => { w.print(); w.close(); }, 350);
}

function openPriorityOrderQrModal(orderNumber = null) {
    loadOrdersRepositoryData();
    activePriorityModalOrderNumber = orderNumber;
    renderPriorityOrderQrModalContent();
    document.getElementById('priorityQrModalOverlay').style.display = 'flex';
}
window.openPriorityOrderQrModal = openPriorityOrderQrModal;

function closePriorityQrModal() {
    const ov = document.getElementById('priorityQrModalOverlay');
    if (ov) ov.style.display = 'none';
}

function copyPriorityOrderRowsToClipboard() {
    const ord = getActiveOrSelectedOrderObject(activePriorityModalOrderNumber);
    const items = Array.isArray(ord.items) ? ord.items : [];
    const defColor = ord.defaultColor || 'לבן';
    if (items.length === 0) {
        showToast('אין שורות בהזמנה להעתקה.', 'error');
        return;
    }
    const mode = activePriorityQrMode || 'wedge_sku_qty';
    const tsvText = items.map(it => {
        const code = getProfileBarcodeCode(it.itemId, it.cat);
        const qty = Number(it.qty) || 1;
        const len = Number(it.length) || 6;
        const col = String(it.color || defColor).trim();
        return mode === 'wedge_full_row'
            ? `${code}	${qty}	${len}	${col}`
            : `${code}	${qty}`;
    }).join(String.fromCharCode(10));

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(tsvText).then(() => {
            showToast(`✅ הועתקו ${items.length} שורות! עמוד ב-Priority בעמודת "* מק״ט" ולחץ Ctrl+V.`, 'success');
        }).catch(() => {
            const ta = document.getElementById('priorityQrRawPayloadBox');
            if (ta) { ta.select(); document.execCommand('copy'); }
            showToast(`✅ השורות הועתקו! עמוד בעמודת "* מק״ט" ב-Priority ולחץ Ctrl+V.`, 'success');
        });
    } else {
        const ta = document.getElementById('priorityQrRawPayloadBox');
        if (ta) { ta.select(); document.execCommand('copy'); }
        showToast(`✅ השורות הועתקו! עמוד בעמודת "* מק״ט" ב-Priority ולחץ Ctrl+V.`, 'success');
    }
}
window.copyPriorityOrderRowsToClipboard = copyPriorityOrderRowsToClipboard;

function togglePerItemPriorityQrSection() {
    const box = document.getElementById('perItemPriorityQrListBox');
    if (!box) return;
    if (box.style.display === 'block') {
        box.style.display = 'none';
        return;
    }
    const ord = getActiveOrSelectedOrderObject(activePriorityModalOrderNumber);
    const items = Array.isArray(ord.items) ? ord.items : [];
    box.innerHTML = items.map((it, idx) => {
        const code = getProfileBarcodeCode(it.itemId, it.cat);
        const qty = Number(it.qty) || 1;
        const len = Number(it.length) || 6;
        const col = String(it.color || ord.defaultColor || 'לבן').trim();
        const rowPayload = buildSingleOrderItemQrPayload({ ...it, cat: code }, ord.defaultColor || 'לבן');
        const qrUri = generateQrSvgDataUri(rowPayload, 84);
        return `
            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; padding:6px 8px; border-bottom:1px solid #e2e8f0;">
                <div style="text-align:right;">
                    <div style="font-weight:bold; color:#002060; font-size:0.86rem;">${idx + 1}. ${escapeXml(it.desc || code)}</div>
                    <div style="font-size:0.78rem; color:#334155;">מק״ט: <b style="font-family:monospace;">${escapeXml(code)}</b> | כמות: <b style="color:#166534;">${qty}</b> | אורך: <b>${len}</b> | צבע: <b>${escapeXml(col)}</b></div>
                    <div style="font-size:0.7rem; color:#64748b;">רצף סריקה: מק״ט ⬅️ Enter×2 ⬅️ כמות ⬅️ Enter ⬅️ אורך ⬅️ Enter ⬅️ צבע</div>
                </div>
                <img src="${qrUri}" alt="QR ${escapeXml(code)}" style="width:74px; height:74px; border:1px solid #cbd5e1; border-radius:6px; padding:2px; background:#fff; flex-shrink:0;">
            </div>
        `;
    }).join('');
    box.style.display = 'block';
}
window.togglePerItemPriorityQrSection = togglePerItemPriorityQrSection;


function setPriorityQrMode(newMode) {
    activePriorityQrMode = newMode;
    try { safeSetStorage(STORAGE_KEY_PRIORITY_QR_MODE, newMode); } catch (e) {}
    renderPriorityOrderQrModalContent();
    renderAdminOrdersRepository();
}

function getActiveOrSelectedOrderObject(orderNumber = null) {
    if (orderNumber) {
        const found = ordersRepository.find(o => o.orderNumber === orderNumber);
        if (found) return found;
    }
    // אם לא נבחרה הזמנה שמורה - בנה אובייקט מסל ההזמנה הנוכחי
    const bName = document.getElementById('businessName')?.value.trim() || (currentLoggedCustomer ? currentLoggedCustomer.businessName : 'לא צוין');
    const dLoc = document.getElementById('deliveryLocation')?.value.trim() || (currentLoggedCustomer ? currentLoggedCustomer.deliveryLocation : 'לא צוין');
    const cName = document.getElementById('customerName')?.value.trim() || 'לא צוין';
    const defColor = document.getElementById('global-color')?.value.trim() || 'לבן';
    return {
        orderNumber: currentGeneratedOrderNumber || activeEditingOrderNumber || 'טיוטה-בסל',
        businessName: bName,
        deliveryLocation: dLoc,
        clientLabel: cName,
        defaultColor: defColor,
        createdAt: new Date().toLocaleDateString('he-IL'),
        items: orderCart
    };
}

function escapePowerShellSendKeys(str) {
    // Escape SendKeys special characters (+, ^, %, ~, (, ), [, ], {, })
    return String(str || '').replace(/([+^%~()\[\]{}])/g, '{$1}');
}

function downloadPriorityAutoTyperBat() {
    const ord = getActiveOrSelectedOrderObject(activePriorityModalOrderNumber);
    const items = Array.isArray(ord.items) ? ord.items : [];
    const defColor = ord.defaultColor || 'לבן';
    if (items.length === 0) {
        showToast('אין שורות בהזמנה להקלדה אוטומטית.', 'error');
        return;
    }

    const rowCommands = items.map((it, idx) => {
        const code = escapePowerShellSendKeys(getProfileBarcodeCode(it.itemId, it.cat));
        const qty = escapePowerShellSendKeys(String(Number(it.qty) || 1));
        const len = escapePowerShellSendKeys(String(Number(it.length) || 6));
        const col = escapePowerShellSendKeys(String(it.color || defColor).trim());
        const moveNext = (idx < items.length - 1)
            ? "[System.Windows.Forms.SendKeys]::SendWait('{DOWN}'); Start-Sleep -Milliseconds 120; [System.Windows.Forms.SendKeys]::SendWait('{RIGHT}{RIGHT}{RIGHT}{RIGHT}'); Start-Sleep -Milliseconds 150;"
            : "";
        return [
            `[System.Windows.Forms.SendKeys]::SendWait('${code}'); Start-Sleep -Milliseconds 120;`,
            `[System.Windows.Forms.SendKeys]::SendWait('{ENTER}'); Start-Sleep -Milliseconds 220;`,
            `[System.Windows.Forms.SendKeys]::SendWait('{ENTER}'); Start-Sleep -Milliseconds 140;`,
            `[System.Windows.Forms.SendKeys]::SendWait('${qty}'); Start-Sleep -Milliseconds 110;`,
            `[System.Windows.Forms.SendKeys]::SendWait('{ENTER}'); Start-Sleep -Milliseconds 120;`,
            `[System.Windows.Forms.SendKeys]::SendWait('${len}'); Start-Sleep -Milliseconds 110;`,
            `[System.Windows.Forms.SendKeys]::SendWait('{ENTER}'); Start-Sleep -Milliseconds 120;`,
            `[System.Windows.Forms.SendKeys]::SendWait('${col}'); Start-Sleep -Milliseconds 140;`,
            moveNext
        ].filter(Boolean).join(" ");
    });

    const psBody = [
        "Add-Type -AssemblyName System.Windows.Forms;",
        "Write-Host '======================================================' -ForegroundColor Cyan;",
        "Write-Host ' Klil Golan -> Priority Auto-Typer (Order " + String(ord.orderNumber || '').replace(/'/g, '') + ")' -ForegroundColor Green;",
        "Write-Host ' Click inside the FIRST *SKU cell in Priority within 5 seconds...' -ForegroundColor Yellow;",
        "Write-Host ' (Make sure keyboard is on English / ENG)' -ForegroundColor Yellow;",
        "Write-Host '======================================================' -ForegroundColor Cyan;",
        "for ($i=5; $i -ge 1; $i--) { Write-Host ('Starting in ' + $i + '...'); Start-Sleep -Seconds 1 }",
        ...rowCommands,
        "Write-Host 'DONE! All " + items.length + " rows entered into Priority!' -ForegroundColor Green;"
    ].join(" ");

    const batContent = [
        "@echo off",
        "chcp 65001 >nul",
        `title Klil Golan - Priority Auto-Typer (${ord.orderNumber || 'Order'})`,
        `powershell -NoProfile -ExecutionPolicy Bypass -Command "${psBody.replace(/"/g, String.fromCharCode(92, 34))}"`,
        "pause"
    ].join(String.fromCharCode(13, 10));

    const blob = new Blob([batContent], { type: 'application/bat;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sanitizeBusinessFilename(ord.businessName, 'לקוח')}_AutoType_${ord.orderNumber || 'Order'}.bat`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    showToast('⚡ סקריפט ההקלדה האוטומטית לפריוריטי הורד! הפעל אותו, לחץ בתא *מק״ט בפריוריטי תוך 5 שניות והוא ימלא הכל לבד!', 'success');
}
window.downloadPriorityAutoTyperBat = downloadPriorityAutoTyperBat;

function renderPriorityOrderQrModalContent() {
    const body = document.getElementById('priorityQrModalBody');
    if (!body) return;
    const ord = getActiveOrSelectedOrderObject(activePriorityModalOrderNumber);
    const titleEl = document.getElementById('priorityQrModalTitle');
    if (titleEl) {
        titleEl.innerHTML = `📱 סריקת QR הזמנה #${escapeXml(ord.orderNumber)} (${escapeXml(ord.businessName)}) ישירות ל-Priority`;
    }

    const payload = buildOrderPriorityQrPayload(ord, activePriorityQrMode);
    const qrSvgUri = generateQrSvgDataUri(payload, 270);

    body.innerHTML = `
        <div style="background:#eef6ff; border:1.5px solid #93c5fd; border-radius:10px; padding:12px 14px; margin-bottom:14px;">
            <div style="font-weight:bold; color:#002060; margin-bottom:8px; font-size:0.95rem;">⚙️ בחר את פורמט ה-QR המתאים לאופן הסריקה שלך ב-Priority:</div>
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(195px, 1fr)); gap:8px;">
                <button type="button" onclick="setPriorityQrMode('priority_enter_row')" class="supplier-mode-btn ${activePriorityQrMode === 'priority_enter_row' ? 'active' : ''}" style="text-align:right; padding:8px 10px; font-size:0.81rem;">
                    🎯 <b>מצב פריוריטי מדויק (Enter):</b><br>
                    מק״ט ⬅️ Enter×2 (דילוג תאור) ⬅️ כמות ⬅️ אורך ⬅️ צבע
                </button>
                <button type="button" onclick="setPriorityQrMode('wedge_sku_qty')" class="supplier-mode-btn ${activePriorityQrMode === 'wedge_sku_qty' ? 'active' : ''}" style="text-align:right; padding:8px 10px; font-size:0.81rem;">
                    ⚡ <b>מצב TAB מקוצר:</b><br>
                    מק״ט ⬅️ TAB ⬅️ כמות ⬅️ ENTER
                </button>
                <button type="button" onclick="setPriorityQrMode('wedge_full_row')" class="supplier-mode-btn ${activePriorityQrMode === 'wedge_full_row' ? 'active' : ''}" style="text-align:right; padding:8px 10px; font-size:0.81rem;">
                    📋 <b>מצב TAB מלא:</b><br>
                    מק״ט ⬅️ TAB ⬅️ כמות ⬅️ אורך ⬅️ צבע
                </button>
                <button type="button" onclick="setPriorityQrMode('full_order_packet')" class="supplier-mode-btn ${activePriorityQrMode === 'full_order_packet' ? 'active' : ''}" style="text-align:right; padding:8px 10px; font-size:0.81rem;">
                    📦 <b>חבילת הזמנה מלאה:</b><br>
                    כותרת לקוח + מס׳ הזמנה + כל השורות
                </button>
            </div>
        </div>

        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap:16px; align-items:center;">
            <div style="background:#ffffff; border:3px solid #002060; border-radius:14px; padding:16px; text-align:center; box-shadow:0 4px 14px rgba(0,32,96,0.12);">
                <div style="font-weight:bold; color:#002060; font-size:1.05rem; margin-bottom:4px;">הזמנה #${escapeXml(ord.orderNumber)} | ${escapeXml(ord.businessName)}</div>
                <div style="font-size:0.82rem; color:#475569; margin-bottom:8px;">כוון את סורק ה-2D של Priority אל קוד ה-QR:</div>
                <img src="${qrSvgUri}" alt="Priority Order QR" style="width:260px; height:260px; display:block; margin:0 auto; border:1px solid #cbd5e1; padding:8px; background:#fff; border-radius:8px;">
                <div style="font-size:0.8rem; color:#166534; font-weight:bold; margin-top:8px;">✅ מכיל את כל ${(ord.items || []).length} שורות ההזמנה (${ord.totalUnits || (ord.items || []).reduce((s,i)=>s+(Number(i.qty)||0),0)} יח')</div>
            </div>

            <div style="display:flex; flex-direction:column; gap:10px;">
                <div style="background:#ecfdf5; border:2px solid #16a34a; border-radius:10px; padding:12px;">
                    <div style="font-weight:bold; color:#166534; margin-bottom:6px; font-size:0.93rem;">⚡ פתרון אוטומטי מלא לירידת שורה בפריוריטי (חץ למטה + 4 חצים ימינה):</div>
                    <div style="font-size:0.82rem; color:#1e293b; line-height:1.45; margin-bottom:9px;">
                        סורק ברקוד רגיל יכול לשלוח רק טקסט ו-<code>Enter</code> (אין קוד ASCII לחץ למטה או חץ ימינה).<br>
                        כדי להתגבר על הירידה לעמודת <b>קוד צבע</b> ולדלג אוטומטית על <b>תאור מוצר</b>, לחץ על הכפתור למטה — הוא יוריד קובץ הפעלה קטן למחשב (ללא התקנה) שיקליד את כל ${(ord.items || []).length} השורות בפריוריטי עם <b>Enter×2</b> ועם <b>↓ חץ למטה + 4× חץ ימינה</b> בין שורה לשורה!
                    </div>
                    <button type="button" onclick="downloadPriorityAutoTyperBat()" style="width:100%; background:#16a34a; color:#fff; border:none; padding:10px 14px; border-radius:8px; font-weight:bold; font-size:0.9rem; cursor:pointer; box-shadow:0 3px 8px rgba(22,163,74,0.28);">
                        ⚡ הורד והפעל הזנה אוטומטית מלאה לפריוריטי (.bat)
                    </button>
                </div>

                <div style="background:#fffbeb; border:1.5px solid #f59e0b; border-radius:10px; padding:12px;">
                    <div style="font-weight:bold; color:#92400e; margin-bottom:6px; font-size:0.9rem;">📱 סריקה ידנית שורה-שורה עם סורק QR (ללא ירידת שורה):</div>
                    <div style="font-size:0.81rem; color:#334155; line-height:1.45; margin-bottom:8px;">
                        אפשר גם לפתוח QR נפרד לכל שורה: עומדים על <code>* מק״ט</code>, סורקים את השורה (היא ממלאת מק״ט, מדלגת על תאור מוצר ב-2 אנטרים, וממלאת כמות, אורך וצבע), ואז יורדים שורה ידנית.
                    </div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap;">
                        <button type="button" onclick="togglePerItemPriorityQrSection()" style="flex:1; background:#002060; color:#fff; border:none; padding:8px 10px; border-radius:8px; font-weight:bold; font-size:0.83rem; cursor:pointer;">
                            📱 הצג QR נפרד לכל שורה
                        </button>
                        <button type="button" onclick="copyPriorityOrderRowsToClipboard()" style="flex:1; background:#0284c7; color:#fff; border:none; padding:8px 10px; border-radius:8px; font-weight:bold; font-size:0.83rem; cursor:pointer;">
                            📋 העתק טבלה (Ctrl+V)
                        </button>
                    </div>
                    <div id="perItemPriorityQrListBox" style="display:none; margin-top:10px; background:#ffffff; border:1px solid #cbd5e1; border-radius:8px; padding:10px; max-height:240px; overflow-y:auto;"></div>
                </div>

                <div style="background:#ffffff; border:1px solid #cbd5e1; border-radius:10px; padding:12px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; flex-wrap:wrap; gap:6px;">
                        <span style="font-weight:bold; color:#002060; font-size:0.86rem;">🔍 תוכן המידע המקודד בתוך ה-QR:</span>
                        <button type="button" onclick="runPriorityQrSimulationTest()" style="background:#16a34a; color:#fff; border:none; padding:6px 12px; border-radius:7px; font-weight:bold; font-size:0.82rem; cursor:pointer;">🧪 בדוק והדמה קליטת QR לטבלה</button>
                    </div>
                    <textarea id="priorityQrRawPayloadBox" readonly style="width:100%; height:78px; font-family:monospace; font-size:0.8rem; padding:8px; border:1px solid #cbd5e1; border-radius:6px; background:#f8fafc; direction:ltr; text-align:left; box-sizing:border-box;">${escapeXml(payload)}</textarea>
                </div>
            </div>
        </div>

        <div id="priorityQrSimulationResultBox" style="display:none; margin-top:12px; background:#ffffff; border:1.5px solid #16a34a; border-radius:8px; padding:10px;"></div>
    `;
}

function runPriorityQrSimulationTest() {
    const ord = getActiveOrSelectedOrderObject(activePriorityModalOrderNumber);
    const payload = buildOrderPriorityQrPayload(ord, activePriorityQrMode);
    const resBox = document.getElementById('priorityQrSimulationResultBox');
    if (!resBox) return;

    let parsedRows = [];
    if (activePriorityQrMode === 'full_order_packet') {
        const m = payload.match(/ITEMS:(.*)$/);
        const itemsPart = m ? m[1] : '';
        itemsPart.split(';').filter(Boolean).forEach((seg, idx) => {
            const [sku, qty, len, col] = seg.split(',');
            parsedRows.push({ line: idx + 1, sku: sku || '', qty: qty || '', len: len || '6', col: col || 'לבן' });
        });
    } else if (activePriorityQrMode === 'priority_enter_row') {
        const tokens = payload.replace(/\r\n/g, '\n').split('\n');
        // Each row has 5 tokens: [sku, "", qty, len, col] (6th is empty between rows if trailing)
        let idx = 0;
        let lineNum = 1;
        while (idx < tokens.length) {
            const sku = tokens[idx];
            if (!sku) { idx++; continue; }
            const qty = tokens[idx + 2] || '';
            const len = tokens[idx + 3] || '';
            const col = tokens[idx + 4] || '';
            parsedRows.push({ line: lineNum++, sku, qty, len, col });
            idx += 5;
        }
    } else {
        payload.split(String.fromCharCode(13)).join('').split(String.fromCharCode(10)).filter(Boolean).forEach((lineStr, idx) => {
            const parts = lineStr.split(String.fromCharCode(9));
            parsedRows.push({
                line: idx + 1,
                sku: parts[0] || '',
                qty: parts[1] || '',
                len: parts[2] || (ord.items && ord.items[idx] ? ord.items[idx].length : '6'),
                col: parts[3] || (ord.items && ord.items[idx] ? ord.items[idx].color : 'לבן')
            });
        });
    }

    const rowsHtml = parsedRows.map((r, i) => {
        const origItem = (ord.items || [])[i] || {};
        return `
            <tr style="border-bottom:1px solid #e2e8f0;">
                <td style="padding:6px; font-weight:bold; text-align:center;">${r.line}</td>
                <td style="padding:6px; font-family:monospace; font-weight:bold; color:#002060; text-align:center;">${escapeXml(r.sku)}</td>
                <td style="padding:6px; text-align:right;">${escapeXml(origItem.desc || '-')}</td>
                <td style="padding:6px; font-weight:bold; color:#166534; text-align:center;">${escapeXml(String(r.qty))}</td>
                <td style="padding:6px; text-align:center;">${escapeXml(String(r.len))}</td>
                <td style="padding:6px; text-align:center;">${escapeXml(String(r.col))}</td>
                <td style="padding:6px; text-align:center; color:#166534; font-weight:bold;">✅ מק״ט ⬅️ Enter×2 ⬅️ כמות ⬅️ אורך ⬅️ צבע</td>
            </tr>
        `;
    }).join('');

    resBox.style.display = 'block';
    resBox.innerHTML = `
        <div style="font-weight:bold; color:#166534; margin-bottom:6px; font-size:0.9rem;">
            🎯 תוצאת בדיקת פענוח: נקלטו בהצלחה כל ${parsedRows.length} השורות!
        </div>
        <div style="overflow-x:auto;">
            <table style="width:100%; border-collapse:collapse; font-size:0.84rem; border:1px solid #cbd5e1;">
                <thead>
                    <tr style="background:#002060; color:#fff;">
                        <th style="padding:6px;">שורה</th>
                        <th style="padding:6px;">מק״ט</th>
                        <th style="padding:6px;">תיאור מוצר (דילוג Enter×2)</th>
                        <th style="padding:6px;">כמות מוטות</th>
                        <th style="padding:6px;">אורך (מ')</th>
                        <th style="padding:6px;">קוד צבע</th>
                        <th style="padding:6px;">רצף הזנה</th>
                    </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
            </table>
        </div>
    `;
    resBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function downloadCurrentPriorityImportFile() {
    const ord = getActiveOrSelectedOrderObject(activePriorityModalOrderNumber);
    const custRecord = customersList.find(c =>
        (ord.customerUsername && c.username.toLowerCase() === ord.customerUsername.toLowerCase()) ||
        (ord.businessName && c.businessName === ord.businessName)
    );
    const companyId = custRecord && custRecord.companyId ? custRecord.companyId : '';
    const lines = [
        ['ORDER_NUMBER', 'BUSINESS_NAME', 'COMPANY_ID', 'CLIENT_PROJECT', 'DELIVERY_LOCATION', 'LINE_NO', 'PART_BARCODE_SKU', 'PART_DESC', 'QTY', 'LENGTH_M', 'COLOR', 'WEIGHT_KG', 'NOTE'].join('\t')
    ];
    (ord.items || []).forEach((it, idx) => {
        const code = getProfileBarcodeCode(it.itemId, it.cat);
        lines.push([
            ord.orderNumber || '',
            ord.businessName || '',
            companyId,
            ord.clientLabel || '',
            ord.deliveryLocation || '',
            idx + 1,
            code,
            it.desc || '',
            it.qty || 1,
            it.length || 6,
            it.color || ord.defaultColor || 'לבן',
            Number(it.weight || 0).toFixed(2),
            it.note || ''
        ].join('\t'));
    });
    const content = '\uFEFF' + lines.join('\r\n');
    const blob = new Blob([content], { type: 'text/tab-separated-values;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sanitizeBusinessFilename(ord.businessName, 'לקוח')}_Priority_${ord.orderNumber || 'Draft'}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    showToast('📥 קובץ טעינה ל-Priority הורד למחשב!', 'success');
}

// 5 הסטטוסים המדויקים שנקבעו:
const SUPPLIER_WORKFLOW_STAGES = [
    { id: 'לא טופל', shortLabel: '🔴 לא טופל', css: 'st-unhandled', locked: false, colorCode: '#dc2626' },
    { id: 'בטיפול', shortLabel: '🟡 בטיפול', css: 'st-inreview', locked: true, colorCode: '#d97706' },
    { id: 'נשלח לצבע', shortLabel: '🎨 נשלח לצבע', css: 'st-sentpaint', locked: true, colorCode: '#db2777' },
    { id: 'מוכן לאספקה', shortLabel: '📦 מוכן לאספקה', css: 'st-ready', locked: true, colorCode: '#0284c7' },
    { id: 'סופק', shortLabel: '✅ סופק', css: 'st-delivered', locked: true, colorCode: '#16a34a' }
];

let customersList = [];
let ordersRepository = [];
let currentLoggedCustomer = null;
let activeEditingOrderNumber = null;
let activeEditingOrderRevision = 1;
let currentGeneratedOrderNumber = null;
let showOnlyFavoritesFilter = false;
let favoritesByUser = {};
let activeSidebarTab = 'cart';
let supplierEditingOrderClone = null;

let supplierViewMode = 'by_customer';
let supplierSelectedCustomer = null;
let supplierSelectedColor = null;
let supplierSelectedOrderNum = null;
let supplierOrderSortAsc = false;
let activeSuppliedPeriod = ''; // סינון זמן רק ל"סופק" (יורם 17.12): '' הכול, yesterday, week, month - לפי תאריך האספקה
function klilLocalIso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function klilSuppliedInPeriod(o, p) {
    if (!p) return true;
    const d = String(o.deliveredDateIso || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
    const now = new Date(); const today = klilLocalIso(now);
    if (p === 'yesterday') { const y = new Date(now); y.setDate(y.getDate() - 1); return d === klilLocalIso(y); }
    if (p === 'week') { const w = new Date(now); w.setDate(w.getDate() - w.getDay()); return d >= klilLocalIso(w) && d <= today; }
    if (p === 'month') { return d >= today.slice(0, 8) + '01' && d <= today; }
    return true;
}
function setSuppliedPeriod(p) { activeSuppliedPeriod = p || ''; renderAdminOrdersRepository(); }
let activeSupplierStatusFilter = 'open'; // שלב ב' 14.12.2026: ברירת מחדל - הזמנות שלא סופקו במלואן
let activeSupplierCustomerFilter = 'all';

const SITE_PUBLIC_URL = 'https://adihazot-bot.github.io/adihazut.github.io/';
window.SITE_PUBLIC_URL = SITE_PUBLIC_URL;

function copyCustomerPortalUrl() {
    const url = SITE_PUBLIC_URL;
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(url).then(() => {
            showToast('🔗 הקישור ללקוחות (' + url + ') הועתק ללוח!', 'success');
        }).catch(() => {
            showToast('🔗 קישור המערכת ללקוחות: ' + url, 'info');
        });
    } else {
        showToast('🔗 קישור המערכת ללקוחות: ' + url, 'info');
    }
}
window.copyCustomerPortalUrl = copyCustomerPortalUrl;

let adminUsersList = [];
let adminAuditLogList = [];
let currentLoggedAdminUser = null;
let activeAdminAuditCategoryFilter = 'all';
let globalAdminLogDockCollapsed = true;
let globalAdminLogDockVisible = false;

// בדיקות הרשאה והפרדה מלאה בין מנהל ראשי (Master Admin) למשתמשי מנהל רגילים
function isCurrentAdminMaster() {
    if (!isAdminAuthenticated) return false;
    if (!currentLoggedAdminUser) return true;
    return !!currentLoggedAdminUser.isMaster || String(currentLoggedAdminUser.username || '').toLowerCase() === ADMIN_USER.toLowerCase();
}
window.isCurrentAdminMaster = isCurrentAdminMaster;

function currentAdminCanManageProfiles() {
    if (!isAdminAuthenticated) return false;
    if (isCurrentAdminMaster()) return true;
    return !!(currentLoggedAdminUser && currentLoggedAdminUser.canManageProfiles);
}
window.currentAdminCanManageProfiles = currentAdminCanManageProfiles;

function currentAdminCanDeleteOrders() {
    if (!isAdminAuthenticated) return false;
    if (isCurrentAdminMaster()) return true;
    return !!(currentLoggedAdminUser && currentLoggedAdminUser.canDeleteOrders);
}
window.currentAdminCanDeleteOrders = currentAdminCanDeleteOrders;

function currentAdminCanDeleteCustomers() {
    return isCurrentAdminMaster();
}
window.currentAdminCanDeleteCustomers = currentAdminCanDeleteCustomers;

function syncCurrentLoggedAdminUserRef() {
    if (!currentLoggedAdminUser) return;
    const found = adminUsersList.find(a =>
        String(a.id) === String(currentLoggedAdminUser.id) ||
        String(a.username || '').toLowerCase() === String(currentLoggedAdminUser.username || '').toLowerCase()
    );
    if (found) {
        currentLoggedAdminUser = found;
    }
}

function loadAdminUsersData() {
    // הוחלף ב-klil-auth.js (משתמשי מנהל נטענים מהשרת)
    if (!Array.isArray(adminUsersList)) adminUsersList = [];
}

window.__onKlilStorageCloudSynced = function() {
    try {
        loadAdminUsersData();
        loadCustomersData();
        if (currentLoggedCustomer && !currentLoggedCustomer.isAdmin) {
            const refreshedCust = customersList.find(c =>
                String(c.id) === String(currentLoggedCustomer.id) ||
                String(c.username || '').trim().toLowerCase() === String(currentLoggedCustomer.username || '').trim().toLowerCase()
            );
            if (refreshedCust) {
                currentLoggedCustomer = refreshedCust;
            }
        }
        loadOrdersRepositoryData();
        loadFavoritesData();
        loadAdminAuditLogData();
        if (typeof applySavedProfileEdits === 'function') applySavedProfileEdits();
        updatePendingCustomersBadges();
        updatePendingAdminsBadges();
        updateCustomerOrdersCountBadge();
        renderInlineOrdersPanel();
        if (typeof refreshCustomerAuthUI === 'function') refreshCustomerAuthUI();
        if (typeof renderCart === 'function') renderCart();
        if (typeof renderAdminColorSkusManager === 'function') renderAdminColorSkusManager();
        if (typeof renderAdminPricesControlTable === 'function') renderAdminPricesControlTable();
        if (document.getElementById('profileManagerOverlay')?.style.display === 'flex') {
            renderAdminOrdersRepository();
            renderAdminCustomersList();
            renderAdminUsersList();
            renderFullAdminAuditLogTable();
            if (typeof renderMgrProfileList === 'function') renderMgrProfileList();
        }
    } catch (e) {}
};

function saveAdminUsersData(skipCloudPush = false) {
    const nowMs = Date.now();
    adminUsersList = adminUsersList.map(a => ({ ...a, _updatedAtMs: a._updatedAtMs || nowMs }));
    try {
        safeSetStorage(STORAGE_KEY_ADMIN_USERS, JSON.stringify(adminUsersList));
    } catch (e) {}
    syncCurrentLoggedAdminUserRef();
    updatePendingAdminsBadges();
    if (!skipCloudPush && window.KlilStorage) {
        window.KlilStorage.pushEntity('adminUsers', adminUsersList);
    }
}

function getPendingApprovalAdminsCount() {
    return adminUsersList.filter(a => a.approved === false && !a.isMaster).length;
}

function updatePendingAdminsBadges() {
    const pendingCount = getPendingApprovalAdminsCount();
    const isMaster = isCurrentAdminMaster();
    const tabBadge = document.getElementById('pendingAdminsTabBadge');
    if (tabBadge) {
        tabBadge.textContent = pendingCount;
        tabBadge.style.background = pendingCount > 0 ? '#dc2626' : '#0f766e';
        tabBadge.style.display = isMaster ? 'inline-block' : 'none';
    }
    const headerBtn = document.getElementById('supplierHeaderPendingAdminBtn');
    if (headerBtn) {
        if (isMaster && pendingCount > 0) {
            headerBtn.style.display = 'inline-flex';
            headerBtn.innerHTML = `🛡️ ${pendingCount} משתמשי מנהל ממתינים לאישור!`;
        } else {
            headerBtn.style.display = 'none';
        }
    }
}

function getActiveAdminActorLabel() {
    if (currentLoggedAdminUser && currentLoggedAdminUser.fullName) {
        return `${currentLoggedAdminUser.fullName} (${currentLoggedAdminUser.username})`;
    }
    return `יורם - מנהל ראשי (${ADMIN_USER})`;
}

function isLogEntryByMasterAdmin(item) {
    if (!item) return false;
    if (item.isMasterActor === true) return true;
    const u = String(item.adminUsername || '').toLowerCase();
    if (u && u === ADMIN_USER.toLowerCase()) return true;
    const masterObj = adminUsersList.find(a => a.isMaster && String(a.username || '').toLowerCase() === u);
    return !!masterObj;
}

function getVisibleAuditLogsForCurrentAdmin() {
    loadAdminAuditLogData();
    // הפרדה מוחלטת: משתמשי מנהל רגילים לא רואים את המנהל הראשי או פעולות של המנהל הראשי בלוג
    if (isCurrentAdminMaster()) {
        return adminAuditLogList;
    }
    return adminAuditLogList.filter(item => !isLogEntryByMasterAdmin(item));
}

function loadAdminAuditLogData() {
    try {
        const raw = safeGetStorage(STORAGE_KEY_ADMIN_AUDIT_LOG);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                adminAuditLogList = parsed;
                return;
            }
        }
    } catch (e) {}

    adminAuditLogList = [
        {
            id: 1,
            timestamp: '10/11/2026, 09:00',
            adminName: 'מוקד מעקב הזמנות (moked@klil-golan.co.il)',
            adminUsername: 'moked@klil-golan.co.il',
            isMasterActor: false,
            actionTitle: '🛡️ כניסה למעקב הזמנות',
            targetEntity: 'מערכת ניהול קליל גולן',
            details: 'יומן מעקב פעולות מנהלים פעיל (מתעד כל שינוי ומחיקת הזמנה)',
            category: 'admin_user'
        }
    ];
    saveAdminAuditLogData();
}

function saveAdminAuditLogData(skipCloudPush = false) {
    try {
        safeSetStorage(STORAGE_KEY_ADMIN_AUDIT_LOG, JSON.stringify(adminAuditLogList));
    } catch (e) {}
    if (!skipCloudPush && window.KlilStorage) {
        window.KlilStorage.pushEntity('auditLog', adminAuditLogList.slice(0, 150));
    }
}

function recordAdminAuditLog(actionTitle, targetEntity, details, category = 'info') {
    loadAdminAuditLogData();
    const nowStr = new Date().toLocaleString('he-IL', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
    const actor = getActiveAdminActorLabel();
    const actorUser = currentLoggedAdminUser ? currentLoggedAdminUser.username : ADMIN_USER;
    const masterFlag = isCurrentAdminMaster();

    const entry = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        timestamp: nowStr,
        adminName: actor,
        adminUsername: actorUser,
        isMasterActor: masterFlag,
        actionTitle: String(actionTitle || ''),
        targetEntity: String(targetEntity || ''),
        details: String(details || ''),
        category: String(category || 'info')
    };

    adminAuditLogList.unshift(entry);
    if (adminAuditLogList.length > 500) {
        adminAuditLogList = adminAuditLogList.slice(0, 500);
    }
    saveAdminAuditLogData();
    renderGlobalAdminAuditLogDock();
    renderFullAdminAuditLogTable();
    return entry;
}
window.recordAdminAuditLog = recordAdminAuditLog;

let customerOrdersViewMode = 'by_order_num';
let customerSelectedClientGroup = null;
let customerSelectedColorGroup = null;

function initCustomersAndOrdersSystem() {
    try { safeRemoveStorage('klil_golan_logged_customer_v1'); } catch (e) {}
    const strayLink = document.getElementById('admin-link');
    if (strayLink) strayLink.remove();

    [
        'toastContainer',
        'secretSupplierCornerTrigger',
        'myOrdersModalOverlay',
        'profileManagerOverlay',
        'adminLoginModalOverlay',
        'supplierOrderEditorOverlay',
        'priorityQrModalOverlay',
        'singleProfileQrModalOverlay',
        'customerPriorityQrModalOverlay',
        'klilBackupVaultModalOverlay',
        'customerChatModalOverlay',
        'floatingCustomerChatBtn',
        'excelModalOverlay'
    ].forEach(ovId => {
        const el = document.getElementById(ovId);
        if (el && el.parentElement !== document.body) {
            document.body.appendChild(el);
        }
    });

    const mgrOverlay = document.getElementById('profileManagerOverlay');
    if (mgrOverlay) {
        mgrOverlay.onclick = null;
    }

    requestPersistentBrowserStorage();
    migrateLegacyStorageKeysNonDestructive();
    // שלב 1 מיידי (<3ms): טעינת זיהוי משתמש ומסך הכניסה בלבד כדי ששדה שם המשתמש יגיב מיידית ללא שום דיליי!
    loadColorSkusMeta();
    loadAdminUsersData();
    loadCustomersData();
    restoreCustomerSession();
    setupKlilGolanLogoAndTwoStepWelcome();
    enhanceAdminLoginModalWithSelfReg();

    // האזנה גלובלית ללחיצה על כל תמונת פרופיל (.item-img) כדי לפתוח תמיד את השרטוט המוגדל + תעודת הזהות + ה-QR
    document.addEventListener('click', function(e) {
        const img = e.target && e.target.closest ? e.target.closest('.item-row .item-img') : null;
        if (img) {
            const row = img.closest('.item-row');
            if (row && row.dataset.id) {
                e.stopPropagation();
                openSingleProfileQrModal(row.dataset.id);
            }
        }
    });

    // שלב 2 אסינכרוני ברקע (או מיידי ברגע שלוחצים כניסה לקטלוג / ניהול): טעינת 173 הפרופילים, לשוניות הניהול והענן בלי לחסום הקלדה!
    window._klilCatalogAndAdminHydrated = false;
    window._klilPendingCatalogEditsRefresh = false;
    window.ensureCatalogAndAdminUIReady = function() {
        if (window._klilCatalogAndAdminHydrated) {
            if (window._klilPendingCatalogEditsRefresh) {
                window._klilPendingCatalogEditsRefresh = false;
                applySavedProfileEdits(true);
            }
            return;
        }
        window._klilCatalogAndAdminHydrated = true;
        const catMount = document.getElementById('klilCatalogMount');
        if (catMount && typeof window.__KLIL_CATALOG_HTML__ === 'string' && window.__KLIL_CATALOG_HTML__.length > 0) {
            catMount.outerHTML = window.__KLIL_CATALOG_HTML__;
            window.__KLIL_CATALOG_HTML__ = '';
        }
        loadFavoritesData();
        loadAdminAuditLogData();
        loadChatMessagesData();
        loadOrdersRepositoryData();
        configureInternalOrderSubmissionButtons();
        injectFavoritesAndNotesAndInlineOrdersUI();
        setupMobileCartDrawerAndBackHandler();
        enhanceProfileControlsWithLabelsAndColor();
        injectAdminTabsForCustomersAndOrders();
        applySavedProfileEdits(true);
    };

    function runDeferredBackgroundHydration() {
        const welcome = document.getElementById('welcome-screen');
        const isWelcomeVisible = welcome && welcome.style.display !== 'none' && getComputedStyle(welcome).display !== 'none';
        const ae = document.activeElement;
        const isTypingInInput = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA');
        if (isTypingInInput) {
            setTimeout(runDeferredBackgroundHydration, 1200);
            return;
        }
        // כל עוד מסך הכניסה פתוח, לא מעמיסים את ה-DOM של 174 הפרופילים ברקע אלא רק כשהמשתמש עובר לקטלוג/ניהול
        if (!isWelcomeVisible) {
            try {
                window.ensureCatalogAndAdminUIReady();
            } catch (e) { console.error('ensureCatalogAndAdminUIReady error:', e); }
        }
        setTimeout(function() {
            try {
                const curAe = document.activeElement;
                if (curAe && (curAe.tagName === 'INPUT' || curAe.tagName === 'TEXTAREA')) return;
                hydrateAllProtectedDataFromVaultDB();
                syncCustomersAndOrdersWithSupabase();
                if (window.KlilStorage && typeof window.KlilStorage.pullAllFromCloud === 'function') {
                    window.KlilStorage.pullAllFromCloud(true);
                }
            } catch (e) {}
        }, 250);
    }
    // דחייה חכמה של 1.5 שניות כדי ששדה שם המשתמש והסיסמה יהיו זמינים להקלדה מיידית ב-0ms!
    setTimeout(runDeferredBackgroundHydration, 1500);

    if (_isImpersonatingInSeparateTab && currentLoggedCustomer && !currentLoggedCustomer.isAdmin) {
        if (typeof window.activateImpersonatedCustomerInCurrentTab === 'function') {
            window.activateImpersonatedCustomerInCurrentTab(currentLoggedCustomer);
        }
    } else if (new URLSearchParams(window.location.search).get('admin') === '1' || new URLSearchParams(window.location.search).get('manage') === '1') {
        openProfileManager('orders');
    }

    document.addEventListener('visibilitychange', function() {
        if (!document.hidden && document.getElementById('mgrTabPrices')?.style.display === 'block') {
            syncPricesFromFirebaseControl(true);
        }
    });
    window.addEventListener('focus', function() {
        if (document.getElementById('mgrTabPrices')?.style.display === 'block') {
            syncPricesFromFirebaseControl(true);
        }
    });

    window.addEventListener('storage', function(ev) {
        if (!ev.key || ev.key === STORAGE_KEY_ORDERS || ev.key === STORAGE_KEY_ORDER_SEQ) {
            loadOrdersRepositoryData();
            updateCustomerOrdersCountBadge();
            renderInlineOrdersPanel();
            renderMyOrdersList();
            renderAdminOrdersRepository();
        }
        if (!ev.key || ev.key === STORAGE_KEY_CUSTOMERS) {
            loadCustomersData();
            updatePendingCustomersBadges();
            renderAdminCustomersList();
            if (typeof renderAdminPricesControlTable === 'function') renderAdminPricesControlTable();
        }
        if (ev && (ev.key === 'klil_golan_prices_cloud_ping_v1' || ev.key === STORAGE_KEY_PRICE_AUDIT_LOG)) {
            syncPricesFromFirebaseControl(true);
        }
        if (!ev.key || ev.key === STORAGE_KEY_PROFILE_EDITS) {
            applySavedProfileEdits();
            if (typeof renderMgrProfileList === 'function') renderMgrProfileList();
        }
    });

    setInterval(function() {
        const mgr = document.getElementById('profileManagerOverlay');
        if (mgr && mgr.style.display === 'flex') {
            const prevCount = ordersRepository.length;
            const prevJson = JSON.stringify(ordersRepository.map(o => o.orderNumber + ':' + o.status + ':' + o.updatedAt));
            loadOrdersRepositoryData();
            const newJson = JSON.stringify(ordersRepository.map(o => o.orderNumber + ':' + o.status + ':' + o.updatedAt));
            if (prevCount !== ordersRepository.length || prevJson !== newJson) {
                renderAdminOrdersRepository();
            }

            const prevCustJson = JSON.stringify(customersList.map(c => c.username + ':' + c.approved + ':' + c.password));
            loadCustomersData();
            const newCustJson = JSON.stringify(customersList.map(c => c.username + ':' + c.approved + ':' + c.password));
            if (prevCustJson !== newCustJson) {
                updatePendingCustomersBadges();
                renderAdminCustomersList();
            }
        }
    }, 2500);
}

function getSavedProfileEditsMap() {
    try {
        const raw = safeGetStorage(STORAGE_KEY_PROFILE_EDITS);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') return parsed;
        }
    } catch (e) {}
    return { edits: {}, deleted: [] };
}

function saveProfileEditsMap(mapObj, skipCloudPush = false) {
    try {
        safeSetStorage(STORAGE_KEY_PROFILE_EDITS, JSON.stringify(mapObj));
    } catch (e) {}
    if (!skipCloudPush && window.KlilStorage) {
        window.KlilStorage.pushEntity('profileEdits', mapObj);
    }
}

// תמונה עם מידות (לתעודת זהות בלבד). רשימות ובחירת פרופילים מציגות את התמונה הרגילה.
function profileDimImgUrl(item) {
    const u = item && item.dimImgUrl;
    return (u && /^https?:\/\//i.test(u)) ? String(u) : '';
}
window.profileDimImgUrl = profileDimImgUrl;

// 26.12 (יורם): "צפה וערוך הזמנה" אצל לקוח הראה בלי תמונות - התמונה נלקחה רק משורת הקטלוג שעל המסך,
// ואצל לקוח (או "כנס למשתמש") הקטלוג לא מוצג ולכן תמונות הפרופילים לא הוחלו עליו. עכשיו התמונה נלקחת קודם מנתוני הקטלוג עצמם.
function klilOrderItemImg(it) {
    if (!it) return '';
    const def = (typeof DEFAULT_PROFILE_SVG !== 'undefined') ? DEFAULT_PROFILE_SVG : '';
    try {
        const edits = (getSavedProfileEditsMap() || {}).edits || {};
        let p = (it.itemId !== undefined && it.itemId !== null) ? edits[String(it.itemId)] : null;
        if (!p && it.cat) p = Object.values(edits).find(x => x && x.cat && String(x.cat) === String(it.cat)) || null;
        if (p && !p.useOrigImg) {
            if (p.customImgUrl && /^https?:\/\//i.test(p.customImgUrl)) return String(p.customImgUrl);
            if (p.customImgData && String(p.customImgData).startsWith('data:image/')) return String(p.customImgData);
        }
        const rowEl = (it.itemId && document.querySelector(`.item-row[data-id="${it.itemId}"]`))
            || Array.from(document.querySelectorAll('.item-row')).find(r => (it.desc && r.dataset.desc === it.desc) || (it.cat && r.dataset.cat === it.cat));
        if (rowEl) {
            if (rowEl.dataset.imgDataUri) return rowEl.dataset.imgDataUri;
            const im = rowEl.querySelector('.item-img');
            const src = im && im.getAttribute('src');
            if (src && !klilIsDefaultImg(src)) return src;
        }
        if (it.imgSrc && !klilIsDefaultImg(it.imgSrc)) return it.imgSrc;
        if (p && !p.useOrigImg && typeof profileDimImgUrl === 'function' && profileDimImgUrl(p)) return profileDimImgUrl(p);
    } catch (e) {}
    return it.imgSrc || def;
}
window.klilOrderItemImg = klilOrderItemImg;
function klilIsDefaultImg(src) {
    if (!src || typeof DEFAULT_PROFILE_SVG === 'undefined') return !src;
    if (src === DEFAULT_PROFILE_SVG) return true;
    try { return decodeURIComponent(src) === decodeURIComponent(DEFAULT_PROFILE_SVG); } catch (e) { return false; }
}

function applySavedProfileEdits(forceEvenIfHidden = false) {
    if (!window._klilCatalogAndAdminHydrated) {
        window._klilPendingCatalogEditsRefresh = true;
        return;
    }
    const mainAppEl = document.getElementById('main-app');
    const mgrEl = document.getElementById('profileManagerOverlay');
    const isVisible = (mainAppEl && mainAppEl.style.display !== 'none') || (mgrEl && mgrEl.style.display === 'flex');
    if (!forceEvenIfHidden && !isVisible) {
        window._klilPendingCatalogEditsRefresh = true;
        return;
    }
    window._klilPendingCatalogEditsRefresh = false;
    if (typeof restoreCatalogRowsToHomeSections === 'function') restoreCatalogRowsToHomeSections();
    const mapObj = getSavedProfileEditsMap();
    const edits = mapObj.edits || {};
    const deleted = Array.isArray(mapObj.deleted) ? mapObj.deleted : [];

    // 18.12 (יורם, איטיות): מפה אחת של שורות ושל קטגוריות במקום חיפוש בכל הדף לכל פרופיל, וכתיבה רק כשמשהו השתנה
    const rowById = new Map();
    document.querySelectorAll('.item-row').forEach(r => { const k = r.dataset.id; if (k !== undefined && !rowById.has(k)) rowById.set(k, r); });
    const findRow = id => { if (id === undefined || id === null) return null; const r = rowById.get(String(id)); return (r && r.isConnected) ? r : null; };
    let secByTitle = null;
    const secTitleMap = () => {
        if (!secByTitle) {
            secByTitle = new Map();
            document.querySelectorAll('.category-section').forEach(sec => { const t = sec.querySelector('.category-title'); if (t) secByTitle.set(t.textContent.trim(), sec); });
        }
        return secByTitle;
    };
    deleted.forEach(delId => {
        const row = findRow(delId);
        if (row) { row.remove(); rowById.delete(String(delId)); }
    });

    Object.keys(edits).forEach(keyId => {
        const item = edits[keyId];
        if (!item) return;

        let targetSec = null;
        if (item.catSecId) {
            targetSec = document.getElementById(item.catSecId);
        }
        if (!targetSec && item.catName) {
            targetSec = secTitleMap().get(item.catName.trim()) || null;
            if (!targetSec) {
                const mainContainer = document.querySelector('.main-content-wrapper .container');
                if (mainContainer) {
                    targetSec = document.createElement('div');
                    targetSec.className = 'category-section';
                    targetSec.id = item.catSecId || ('cat-' + (document.querySelectorAll('.category-section').length + 1));
                    targetSec.innerHTML = `<div class="category-title">${escapeXml(item.catName)}</div>`;
                    mainContainer.appendChild(targetSec);
                    secTitleMap().set(item.catName.trim(), targetSec);
                }
            }
        }
        if (!targetSec) targetSec = document.querySelector('.category-section');

        let row = findRow(keyId) || findRow(item.id);
        if (row) {
            const setDs = (k, v) => { v = String(v); if (row.dataset[k] !== v) row.dataset[k] = v; }; // כמו השמה רגילה, רק בלי לכתוב אותו ערך שוב
            setDs('id', item.id || keyId);
            if (!rowById.has(row.dataset.id)) rowById.set(row.dataset.id, row);
            setDs('desc', item.desc || row.dataset.desc);
            setDs('cat', item.cat !== undefined ? item.cat : row.dataset.cat);
            setDs('weight', item.weight || row.dataset.weight);

            const titleEl = row.querySelector('.item-title');
            if (titleEl) {
                const tt = `${window.klilProfileNo ? window.klilProfileNo(row.dataset.id) : row.dataset.id}. ${row.dataset.desc}`;
                if (titleEl.textContent !== tt) titleEl.textContent = tt;
            }
            const metaEl = row.querySelector('.item-meta');
            if (metaEl && typeof formatMetaText === 'function') {
                const mh = formatMetaText(row.dataset.cat || '', row.dataset.weight || '');
                if (metaEl.innerHTML !== mh) metaEl.innerHTML = mh;
            }
            const customSrc = (item.customImgUrl && /^https?:\/\//i.test(item.customImgUrl))
                ? item.customImgUrl
                : ((item.customImgData && item.customImgData.startsWith('data:image/')) ? item.customImgData : '')
                || profileDimImgUrl(item); // אין תמונה רגילה: הרשימה מציגה את התמונה עם המידות
            if (customSrc) {
                const imgEl = row.querySelector('.item-img');
                if (imgEl) {
                    if (imgEl.getAttribute('src') !== customSrc) imgEl.src = customSrc;
                    if (imgEl.alt !== row.dataset.desc) imgEl.alt = row.dataset.desc;
                }
            }
            setDs('dimImg', profileDimImgUrl(item));
            if (targetSec && row.closest('.category-section') !== targetSec) {
                targetSec.appendChild(row);
            }
        } else if (targetSec && typeof createProfileRowElement === 'function') {
            const newRow = createProfileRowElement({
                id: item.id || keyId,
                desc: item.desc || '',
                cat: item.cat || '',
                weight: item.weight || 'מכירה לפי יחידה',
                imgSrc: item.customImgUrl || item.customImgData || profileDimImgUrl(item) || DEFAULT_PROFILE_SVG
            });
            newRow.dataset.dimImg = profileDimImgUrl(item);
            targetSec.appendChild(newRow);
            if (!rowById.has(newRow.dataset.id)) rowById.set(newRow.dataset.id, newRow);
        }
    });

    applyProfileImageApprovalDecisions();
    refreshProfileQrBadgesInCatalog();
    if (typeof enhanceProfileControlsWithLabelsAndColor === 'function') enhanceProfileControlsWithLabelsAndColor();
}
window.applySavedProfileEdits = applySavedProfileEdits;

function toggleProfileOriginalOrNewImage(id) {
    if (!currentAdminCanManageProfiles()) {
        showToast('🔒 שינוי תמונת פרופיל מותר למנהל ראשי או למנהל בעל הרשאה בלבד.', 'error');
        return false;
    }
    const pid = String(id || '').trim();
    const row = findProfileRowById(pid);
    if (!row) return false;
    const imgEl = row.querySelector('.item-img');
    if (!imgEl) return false;
    const origSrc = imgEl.getAttribute('data-orig-src') || '';
    const newSrc = imgEl.getAttribute('data-new-src') || '';
    if (!origSrc || !newSrc) return false;

    let decisions = {};
    try {
        const raw = safeGetStorage('klil_golan_profile_img_decisions_v1');
        if (raw) decisions = JSON.parse(raw) || {};
    } catch (e) {}

    const currentlyUsingNew = (decisions[pid] !== false);
    const nextUseNew = !currentlyUsingNew;
    decisions[pid] = nextUseNew;
    try {
        safeSetStorage('klil_golan_profile_img_decisions_v1', JSON.stringify(decisions));
        const rejectedList = Object.keys(decisions).filter(k => decisions[k] === false);
        if (typeof publishCloudChatPacket === "function") {
            publishCloudChatPacket({ op: "img_decisions", rejectedIds: rejectedList, ts: Date.now() });
        }
    } catch (e) {}

    imgEl.src = nextUseNew ? newSrc : origSrc;
    row.dataset.imgDataUri = imgEl.src;

    const mapObj = getSavedProfileEditsMap();
    if (!mapObj.edits) mapObj.edits = {};
    if (mapObj.edits[pid]) {
        mapObj.edits[pid].useOrigImg = !nextUseNew;
        saveProfileEditsMap(mapObj);
    }

    renderMgrProfileList();
    showToast(nextUseNew ? `✨ פרופיל #${klilPNo(pid)} הוחזר לתמונה המחודדת/פרופורציונלית החדשה!` : `🖼️ פרופיל #${klilPNo(pid)} הוחזר לתמונה המקורית!`, 'info');
    return true;
}
window.toggleProfileOriginalOrNewImage = toggleProfileOriginalOrNewImage;

function applyProfileImageApprovalDecisions(broadcastCloud = false) {
    let decisions = {};
    try {
        const raw = safeGetStorage('klil_golan_profile_img_decisions_v1');
        if (raw) decisions = JSON.parse(raw) || {};
    } catch (e) {}
    const rejectedList = Object.keys(decisions).filter(k => decisions[k] === false);
    if (broadcastCloud && rejectedList.length > 0 && typeof publishCloudChatPacket === "function") {
        publishCloudChatPacket({ op: "img_decisions", rejectedIds: rejectedList, ts: Date.now() });
    }
    const mapObj = getSavedProfileEditsMap();
    const editsMap = (mapObj && mapObj.edits) ? mapObj.edits : {};
    const hasAnyOrigOverride = rejectedList.length > 0 || Object.keys(editsMap).some(k => editsMap[k] && editsMap[k].useOrigImg);
    if (!hasAnyOrigOverride) return;

    document.querySelectorAll('.item-row').forEach(row => {
        const pid = String(row.dataset.id || '').trim();
        const imgEl = row.querySelector('.item-img');
        if (!imgEl) return;
        if (!imgEl.dataset.cachedNewSrc) imgEl.dataset.cachedNewSrc = imgEl.src;
        const origSrc = imgEl.getAttribute('data-orig-src');
        const newSrc = imgEl.getAttribute('data-new-src') || imgEl.dataset.cachedNewSrc;
        if (!origSrc || !newSrc) return;
        const savedEdit = editsMap[pid] || null;
        if (savedEdit && ((savedEdit.customImgUrl && /^https?:\/\//i.test(savedEdit.customImgUrl)) || (savedEdit.customImgData && savedEdit.customImgData.startsWith('data:image/')))) {
            return;
        }
        if (decisions[pid] === false || (savedEdit && savedEdit.useOrigImg)) {
            imgEl.src = origSrc;
        } else {
            imgEl.src = newSrc;
        }
        row.dataset.imgDataUri = imgEl.src;
    });
}
window.applyProfileImageApprovalDecisions = applyProfileImageApprovalDecisions;


const origRenderMgrProfileList = window.renderMgrProfileList;
window.renderMgrProfileList = function() {
    if (typeof restoreCatalogRowsToHomeSections === 'function') restoreCatalogRowsToHomeSections();
    if (typeof origRenderMgrProfileList === 'function') {
        origRenderMgrProfileList();
    }
    const q = (document.getElementById('mgrSearchInput')?.value || '').trim();
    const listContainer = document.getElementById('mgrItemsListContainer');
    if (q && listContainer && typeof computeSmartProfileSearchScore === 'function') {
        const rows = Array.from(listContainer.querySelectorAll('.mgr-item-row'));
        // 20.12: מחפשים את השורה בקטלוג פעם אחת לכל המספרים (קודם חיפוש מלא לכל שורה)
        const byId = new Map(); document.querySelectorAll('.item-row').forEach(el => { const k = String(el.dataset.id || '').trim(); if (k && !byId.has(k)) byId.set(k, el); });
        const scored = rows.map((r, idx) => {
            const editBtn = r.querySelector('button[onclick*="editProfileById"]');
            const m = editBtn ? (editBtn.getAttribute('onclick') || '').match(/'([^']+)'/) : null;
            const pid = m ? m[1] : '';
            const catRow = pid ? (byId.get(String(pid).trim()) || null) : null;
            const sc = catRow ? computeSmartProfileSearchScore(catRow, q).score : 50;
            return { el: r, score: sc, idx };
        });
        scored.sort((a, b) => (a.score !== b.score ? a.score - b.score : a.idx - b.idx));
        scored.forEach(s => listContainer.appendChild(s.el));
    }
    const canManage = currentAdminCanManageProfiles();
    const addBtn = document.querySelector('#mgrTabList .mgr-list-toolbar button');
    if (addBtn) {
        addBtn.style.display = canManage ? 'inline-block' : 'none';
    }
    const formTabBtn = document.getElementById('mgrTabFormBtn');
    if (formTabBtn) {
        formTabBtn.style.display = 'none';
    }
    let decisions = {};
    try {
        const raw = safeGetStorage('klil_golan_profile_img_decisions_v1');
        if (raw) decisions = JSON.parse(raw) || {};
    } catch (e) {}

    if (!canManage) {
        document.querySelectorAll('#mgrItemsListContainer .mgr-item-actions').forEach(actDiv => {
            actDiv.innerHTML = `<span style="font-size:0.8rem; color:#64748b; background:#f1f5f9; padding:4px 10px; border-radius:6px; border:1px solid #cbd5e1; font-weight:bold;">🔒 צפייה בלבד (ללא הרשאת עריכת פרופיל)</span>`;
        });
    }
};

const origEditProfileById = window.editProfileById;
window.editProfileById = function(id) {
    if (!currentAdminCanManageProfiles()) {
        recordAdminAuditLog('⛔ חסימת ניסיון עריכת פרופיל', `פרופיל #${id}`, 'ניסיון עריכת פרופיל נחסם — נדרשת הרשאת עריכת פרופילים ממנהל ראשי', 'warning');
        showToast('🔒 עריכת או הוספת פרופיל מותרת רק למנהל ראשי או למנהל שקיבל הרשאה לכך מהמנהל הראשי!', 'error');
        return false;
    }
    if (typeof origEditProfileById === 'function') {
        const ok = origEditProfileById(id);
        const r = findProfileRowById(id);
        mgrDimFormFill(r ? (r.dataset.dimImg || '') : '');
        return ok;
    }
    return false;
};

// משבצת שנייה בטופס: תמונה עם מידות
let mgrDimRemoveRequested = false;
function mgrDimFormFill(url) {
    mgrDimRemoveRequested = false;
    const fileIn = document.getElementById('mgrFieldDimImgFile');
    if (fileIn) fileIn.value = '';
    const prev = document.getElementById('mgrFormDimImgPreview');
    if (prev) prev.src = url || DEFAULT_PROFILE_SVG;
}
(function wireMgrDimSlot() {
    const fileIn = document.getElementById('mgrFieldDimImgFile');
    const clr = document.getElementById('mgrDimImgClear');
    if (fileIn && !fileIn.__kdim) {
        fileIn.__kdim = true;
        fileIn.addEventListener('change', function () {
            const f = fileIn.files && fileIn.files[0];
            if (!f) return;
            mgrDimRemoveRequested = false;
            const rd = new FileReader();
            rd.onload = function (e) { const p = document.getElementById('mgrFormDimImgPreview'); if (p) p.src = e.target.result; };
            rd.readAsDataURL(f);
        });
    }
    if (clr && !clr.__kdim) {
        clr.__kdim = true;
        clr.addEventListener('click', function () {
            // 21.12 (יורם): אישור עם שם הפרופיל, ומה בדיוק קורה
            const pid = (document.getElementById('mgrEditOriginalId') || {}).value || (document.getElementById('mgrFieldId') || {}).value || '';
            const pdesc = (document.getElementById('mgrFieldDesc') || {}).value || '';
            const pname = (pid ? (window.klilProfileNo ? window.klilProfileNo(pid) : pid) : '') + (pdesc ? ' · ' + pdesc : '');
            if (!window.confirm('להסיר את התמונה עם המידות' + (pname ? ' של ' + pname : '') + '?\n\nהתמונה הרגילה נשארת.\nההסרה נשמרת רק כשלוחצים "שמור". אם סוגרים בלי לשמור, שום דבר לא משתנה.')) return;
            mgrDimFormFill('');
            mgrDimRemoveRequested = true;
        });
    }
    const origReset = window.resetMgrForm;
    if (typeof origReset === 'function' && !origReset.__kdim) {
        const w = function () { const r = origReset.apply(this, arguments); mgrDimFormFill(''); return r; };
        w.__kdim = true;
        window.resetMgrForm = w;
    }
})();

async function uploadProfileImageFile(client, rawFile, slugBase) {
    const extMatch = String(rawFile.name || '').match(/\.([a-zA-Z0-9]+)$/);
    const ext = extMatch ? extMatch[1].toLowerCase() : ((rawFile.type && rawFile.type.split('/')[1]) || 'png');
    const safeSlug = String(slugBase || 'profile').replace(/[^a-zA-Z0-9_-]/g, '_') || 'profile';
    const storagePath = `profile_${safeSlug}_${Date.now()}.${ext}`;
    const { error: upErr } = await client.storage
        .from('product-images')
        .upload(storagePath, rawFile, { upsert: true, contentType: rawFile.type || 'image/png', cacheControl: '2592000' });
    if (upErr) throw upErr;
    const { data: pubData } = client.storage.from('product-images').getPublicUrl(storagePath);
    if (pubData && pubData.publicUrl) return pubData.publicUrl;
    const base = (typeof STORAGE_BASE_URL !== 'undefined' && STORAGE_BASE_URL)
        ? STORAGE_BASE_URL
        : (window.STORAGE_BASE_URL || 'https://ovmtaeqstvrmmecyskka.supabase.co/storage/v1/object/public/product-images/');
    return base + storagePath;
}

window.saveProfileFromForm = async function() {
    if (!currentAdminCanManageProfiles()) {
        recordAdminAuditLog('⛔ חסימת שמירת/הוספת פרופיל', 'קטלוג פרופילים', 'ניסיון הוספת/עריכת פרופיל נחסם — נדרשת הרשאה ממנהל ראשי', 'warning');
        showToast('🔒 הוספה או עריכת פרופילים מותרת רק למנהל ראשי או למנהל שקיבל הרשאה לכך מהמנהל הראשי!', 'error');
        return false;
    }
    const originalId = (document.getElementById('mgrEditOriginalId')?.value || '').trim();
    const newId = (document.getElementById('mgrFieldId')?.value || '').trim() || originalId || getNextProfileId();
    const newDesc = (document.getElementById('mgrFieldDesc')?.value || '').trim();
    const newSku = (document.getElementById('mgrFieldSku')?.value || '').trim();
    const isUnit = !!document.getElementById('mgrFieldUnitSale')?.checked;
    const rawWeight = (document.getElementById('mgrFieldWeight')?.value || '').trim();
    const newWeight = isUnit ? 'מכירה לפי יחידה' : (rawWeight || 'מכירה לפי יחידה');
    const catNameInput = (document.getElementById('mgrFieldCategory')?.value || '').trim() || 'פנלים';

    if (!newDesc) {
        showToast('נא להזין תיאור פרופיל.', 'error');
        return false;
    }

    const editingRow = document.querySelector('.item-row[data-editing-target="true"]') ||
        (originalId ? findProfileRowById(originalId) : findProfileRowById(newId));
    const oldDesc = editingRow ? (editingRow.dataset.desc || '') : '';
    const oldSku = editingRow ? (editingRow.dataset.cat || '') : '';
    const supaId = editingRow ? (editingRow.dataset.supaId || '') : '';

    const fileInput = document.getElementById('mgrFieldImgFile');
    const hasNewUploadedFile = !!(fileInput && fileInput.files && fileInput.files.length > 0 && currentUploadedImgData && currentUploadedImgData !== DEFAULT_PROFILE_SVG);

    let targetSec = null;
    document.querySelectorAll('.category-section').forEach(sec => {
        const t = sec.querySelector('.category-title');
        if (t && t.textContent.trim() === catNameInput) targetSec = sec;
    });
    if (!targetSec && catNameInput) {
        const mainContainer = document.querySelector('.main-content-wrapper .container');
        if (mainContainer) {
            targetSec = document.createElement('div');
            targetSec.className = 'category-section';
            targetSec.id = 'cat-' + (document.querySelectorAll('.category-section').length + 1);
            targetSec.innerHTML = `<div class="category-title">${escapeXml(catNameInput)}</div>`;
            mainContainer.appendChild(targetSec);
        }
    }
    if (!targetSec) targetSec = document.querySelector('.category-section');

    if (editingRow) {
        editingRow.removeAttribute('data-editing-target');
        editingRow.dataset.id = newId;
        editingRow.dataset.desc = newDesc;
        editingRow.dataset.cat = newSku;
        editingRow.dataset.weight = newWeight;
        const titleEl = editingRow.querySelector('.item-title');
        if (titleEl) titleEl.textContent = `${window.klilProfileNo ? window.klilProfileNo(newId) : newId}. ${newDesc}`;
        const metaEl = editingRow.querySelector('.item-meta');
        if (metaEl) metaEl.innerHTML = formatMetaText(newSku, newWeight);
        const imgEl = editingRow.querySelector('.item-img');
        if (imgEl && currentUploadedImgData) imgEl.src = currentUploadedImgData;
        if (targetSec && editingRow.closest('.category-section') !== targetSec) {
            targetSec.appendChild(editingRow);
        }
    } else if (targetSec && typeof createProfileRowElement === 'function') {
        const newRow = createProfileRowElement({
            id: newId,
            desc: newDesc,
            cat: newSku,
            weight: newWeight,
            imgSrc: currentUploadedImgData || DEFAULT_PROFILE_SVG
        });
        targetSec.appendChild(newRow);
    }

    const updatedRow = findProfileRowById(newId);
    const sec = updatedRow ? updatedRow.closest('.category-section') : targetSec;
    const catSecId = sec ? sec.id : '';
    const catName = sec?.querySelector('.category-title')?.textContent.trim() || catNameInput;

    // שמירה מיידית ב-klil_golan_profile_edits_v3 *לפני* המעבר חזרה ללשונית הרשימה!
    const mapObj = getSavedProfileEditsMap();
    if (!mapObj.edits) mapObj.edits = {};
    if (!Array.isArray(mapObj.deleted)) mapObj.deleted = [];
    if (originalId && originalId !== newId) {
        delete mapObj.edits[originalId];
    }
    mapObj.deleted = mapObj.deleted.filter(x => String(x) !== String(newId));
    const client = window.supabaseClient || (typeof supabaseClient !== 'undefined' ? supabaseClient : null);
    let uploadedStorageUrl = '';
    if (hasNewUploadedFile && client && client.storage) {
        try {
            const rawFile = fileInput.files[0];
            const extMatch = String(rawFile.name || '').match(/\.([a-zA-Z0-9]+)$/);
            const ext = extMatch ? extMatch[1].toLowerCase() : ((rawFile.type && rawFile.type.split('/')[1]) || 'png');
            const safeSlug = String(newSku || newId || 'profile').replace(/[^a-zA-Z0-9_-]/g, '_') || 'profile';
            const storagePath = `profile_${safeSlug}_${Date.now()}.${ext}`;
            const { error: upErr } = await client.storage
                .from('product-images')
                .upload(storagePath, rawFile, { upsert: true, contentType: rawFile.type || 'image/png', cacheControl: '2592000' });
            if (upErr) {
                reportSupabaseWriteError('העלאת תמונה ל-Supabase Storage', upErr);
            } else {
                const { data: pubData } = client.storage.from('product-images').getPublicUrl(storagePath);
                if (pubData && pubData.publicUrl) {
                    uploadedStorageUrl = pubData.publicUrl;
                } else {
                    const base = (typeof STORAGE_BASE_URL !== 'undefined' && STORAGE_BASE_URL)
                        ? STORAGE_BASE_URL
                        : (window.STORAGE_BASE_URL || 'https://ovmtaeqstvrmmecyskka.supabase.co/storage/v1/object/public/product-images/');
                    uploadedStorageUrl = base + storagePath;
                }
            }
        } catch (upEx) {
            reportSupabaseWriteError('העלאת תמונה ל-Supabase Storage', upEx);
        }
    }

    const dimFileInput = document.getElementById('mgrFieldDimImgFile');
    const dimRawFile = (dimFileInput && dimFileInput.files && dimFileInput.files[0]) || null;
    let uploadedDimUrl = '';
    if (dimRawFile && client && client.storage) {
        try {
            uploadedDimUrl = await uploadProfileImageFile(client, dimRawFile, (newSku || newId || 'profile') + '_dim');
        } catch (upEx) {
            reportSupabaseWriteError('העלאת תמונה עם מידות ל-Supabase Storage', upEx);
        }
    }

    const prevSaved = mapObj.edits[newId] || {};
    const prevDim = prevSaved.dimImgUrl || (editingRow ? (editingRow.dataset.dimImg || '') : '') || '';
    const newDimUrl = uploadedDimUrl || (mgrDimRemoveRequested ? '' : prevDim);
    mapObj.edits[newId] = {
        id: newId,
        desc: newDesc,
        cat: newSku,
        weight: newWeight,
        catSecId: catSecId,
        catName: catName,
        useOrigImg: hasNewUploadedFile ? false : !!prevSaved.useOrigImg,
        customImgUrl: uploadedStorageUrl || prevSaved.customImgUrl || '',
        customImgData: uploadedStorageUrl ? '' : (hasNewUploadedFile ? currentUploadedImgData : (prevSaved.customImgData || '')),
        dimImgUrl: newDimUrl,
        ...((window.KlilDivisions && typeof window.KlilDivisions.formFields === 'function') ? window.KlilDivisions.formFields(prevSaved) : {})
    };
    // 17.12: המספר המוצג נשמר בעריכה כל עוד התחום לא השתנה (השרת שומר אותו בכל מקרה)
    if (prevSaved.serialNo && ((mapObj.edits[newId].division === 'windows' || mapObj.edits[newId].division === 'curtain') ? mapObj.edits[newId].division : 'p') === ((prevSaved.division === 'windows' || prevSaved.division === 'curtain') ? prevSaved.division : 'p')) mapObj.edits[newId].serialNo = prevSaved.serialNo;
    saveProfileEditsMap(mapObj);
    applySavedProfileEdits();
    refreshFavoriteStarsUI();

    if (isAdminAuthenticated) {
        recordAdminAuditLog(
            originalId ? '📐 עדכון פרופיל בקטלוג' : '➕ הוספת פרופיל חדש לקטלוג',
            `פרופיל #${newId} (${newDesc})`,
            `תיאור: "${newDesc}" | מק"ט: "${newSku || '-'}" | משקל ל-6 מ': "${newWeight || '-'}"`,
            'profile'
        );
    }

    showToast(
        uploadedStorageUrl
            ? `✅ הפרופיל "${newDesc}" (#${klilPNo(newId)}) והתמונה נשמרו בענן בהצלחה!`
            : `✅ הפרופיל "${newDesc}" (#${klilPNo(newId)}) עודכן ונשמר בהצלחה!`,
        'success'
    );
    switchMgrTab('list');

    // הפרופיל נשמר בשרת דרך klil-catalog-sync.js (טבלת catalog_profiles). טבלת products הישנה לא בשימוש.
    return true;
};

// 17.12: המספר שמוצג למנהל (9001, 173...) במקום המספר הפנימי
function klilPNo(x) { try { return window.klilProfileNo ? window.klilProfileNo(x) : String(x); } catch (e) { return String(x); } }

window.deleteProfileRow = function(row) {
    if (!row) return false;
    const delId = String(row.dataset.id || '').trim();
    const delDesc = row.dataset.desc || '';
    const delNo = klilPNo(delId);
    if (!currentAdminCanManageProfiles()) {
        recordAdminAuditLog('⛔ חסימת מחיקת פרופיל', `פרופיל #${delId}`, 'ניסיון מחיקת פרופיל נחסם — נדרשת הרשאת ניהול פרופילים ממנהל ראשי', 'warning');
        showToast('🔒 מחיקת או עריכת פרופיל מותרת רק למנהל ראשי או למנהל שקיבל הרשאה לכך!', 'error');
        return false;
    }
    row.remove();
    if (delId) {
        const mapObj = getSavedProfileEditsMap();
        if (!mapObj.edits) mapObj.edits = {};
        if (!Array.isArray(mapObj.deleted)) mapObj.deleted = [];
        delete mapObj.edits[delId];
        if (!mapObj.deleted.includes(delId)) mapObj.deleted.push(delId);
        saveProfileEditsMap(mapObj);
        if (isAdminAuthenticated) {
            recordAdminAuditLog('🗑️ מחיקת פרופיל מהקטלוג', `פרופיל #${delId}`, `נמחק פרופיל #${delId} (${delDesc})`, 'profile');
        }
    }
    renderMgrProfileList();
    refreshFavoriteStarsUI();
    showToast(`🗑️ הפרופיל "${delDesc}" (#${delNo}) נמחק בהצלחה!`, 'info');
    return true;
};

window.deleteProfileById = function(id) {
    const row = findProfileRowById(id);
    if (!row) {
        showToast('לא נמצא פרופיל #' + klilPNo(id) + ' למחיקה.', 'error');
        return false;
    }
    return window.deleteProfileRow(row);
};

function setupKlilGolanLogoAndTwoStepWelcome() {
    const welcome = document.getElementById('welcome-screen');
    if (welcome) {
        const existingGolan = welcome.querySelector('.klil-golan-word');
        if (existingGolan) {
            existingGolan.onclick = function() { openProfileManager('orders'); };
        }
        const logoImg = welcome.querySelector('img[alt="קליל גולן"]');
        if (logoImg && !welcome.querySelector('.klil-golan-brand-row')) {
            const brandRow = document.createElement('div');
            brandRow.className = 'klil-golan-brand-row';
            logoImg.parentNode.insertBefore(brandRow, logoImg);

            const golanSpan = document.createElement('span');
            golanSpan.className = 'klil-golan-word';
            golanSpan.textContent = 'גולן';
            golanSpan.title = 'קליל גולן';
            golanSpan.onclick = function() {
                openProfileManager('orders');
            };

            // ב-RTL האלמנט הראשון ב-flex מופיע בצד ימין ("גולן" בכתום של הפרפר) והשני משמאלו (הלוגו של קליל)
            brandRow.appendChild(golanSpan);
            brandRow.appendChild(logoImg);
        }
    }

    injectCustomerAuthUI();
}

function renderCleanExcelModalFooter() {
    const footer = document.querySelector('#excelModalOverlay .excel-modal-footer');
    if (!footer) return;
    footer.innerHTML = `
        <button type="button" onclick="closeExcelModal()" class="btn-modal-action" style="flex:1; background-color:#002060; color:white; border:none; padding:12px; border-radius:8px; font-weight:bold; font-size:1.02rem; cursor:pointer; margin-left:8px;">🔙 חזור לחלון הקודם</button>
        <button type="button" onclick="openPriorityOrderQrModal(activeExcelModalOrderNumber)" class="btn-modal-action" style="flex:1; background-color:#002060; color:white; border:none; padding:12px; border-radius:8px; font-weight:bold; font-size:1.02rem; cursor:pointer; margin-left:8px;">📱 הגדל QR לסריקה ב-Priority</button>
        <button type="button" onclick="window.printOrderClean()" class="btn-modal-action" style="flex:1; background-color:#002060; color:white; border:none; padding:12px; border-radius:8px; font-weight:bold; font-size:1.02rem; cursor:pointer; ">🖨️ הדפס / שמור כ-PDF</button>
    `;

    const header = document.querySelector('#excelModalOverlay .excel-modal-header');
    if (header && !document.getElementById('btnExcelHeaderBack')) {
        const closeBtn = header.querySelector('.excel-modal-close');
        const wrap = document.createElement('div');
        wrap.style.display = 'flex';
        wrap.style.gap = '8px';
        wrap.style.alignItems = 'center';
        wrap.innerHTML = `<button type="button" id="btnExcelHeaderBack" onclick="closeExcelModal()" style="background:#475569; color:#fff; border:none; padding:6px 14px; border-radius:6px; font-weight:bold; cursor:pointer; font-size:0.88rem;">🔙 חזור לחלון הקודם</button>`;
        if (closeBtn) wrap.appendChild(closeBtn);
        header.appendChild(wrap);
    }
}

function configureInternalOrderSubmissionButtons() {
    const btnPlace = document.getElementById('btnPlaceOrder');
    if (btnPlace) {
        btnPlace.innerHTML = activeEditingOrderNumber
            ? `📤 שלח עדכון הזמנה #${activeEditingOrderNumber} לספק`
            : '📤 שלח הזמנה לספק';
        btnPlace.style.backgroundColor = '#002060';
        btnPlace.style.display = 'flex';
    }
    const btnShowExcel = document.getElementById('btnShowExcel');
    if (btnShowExcel) {
        btnShowExcel.innerHTML = '📊 הצג טופס הזמנה';
        btnShowExcel.style.display = orderCart.length > 0 ? 'flex' : 'none';
    }
    const btnWa = document.getElementById('btnShareWhatsApp');
    if (btnWa) {
        btnWa.style.display = 'none';
    }

    renderCleanExcelModalFooter();
}

function loadFavoritesData() {
    try {
        const raw = safeGetStorage(STORAGE_KEY_FAVORITES);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
                favoritesByUser = parsed;
                return;
            }
        }
    } catch (e) {}
    favoritesByUser = {
        'לקוח1': ['1', '2', '3', '4'],
        'default': ['1', '2', '3']
    };
    saveFavoritesData();
}

function saveFavoritesData(skipCloudPush = false) {
    try {
        safeSetStorage(STORAGE_KEY_FAVORITES, JSON.stringify(favoritesByUser));
    } catch (e) {}
    if (!skipCloudPush && window.KlilStorage) {
        window.KlilStorage.pushEntity('favorites', favoritesByUser);
    }
}

function getCurrentUserFavKey() {
    return currentLoggedCustomer && currentLoggedCustomer.username
        ? currentLoggedCustomer.username.toLowerCase()
        : 'default';
}

function getCurrentUserFavorites() {
    const key = getCurrentUserFavKey();
    if (!Array.isArray(favoritesByUser[key])) {
        favoritesByUser[key] = [...(favoritesByUser['default'] || ['1', '2', '3'])];
    }
    return favoritesByUser[key];
}

function toggleProfileFavorite(itemId, btnEl) {
    const idStr = String(itemId);
    const key = getCurrentUserFavKey();
    const favs = getCurrentUserFavorites();
    const idx = favs.indexOf(idStr);
    if (idx !== -1) {
        favs.splice(idx, 1);
        showToast('הפרופיל הוסר מהמועדפים שלך.', 'info');
    } else {
        favs.push(idStr);
        showToast('⭐ הפרופיל נוסף למועדפים שלך!', 'success');
    }
    favoritesByUser[key] = favs;
    saveFavoritesData();
    refreshFavoriteStarsUI();
    if (showOnlyFavoritesFilter) {
        filterItems();
    }
}

function normalizePhoneDigits(p) {
    return String(p || '').replace(/\D/g, '');
}

const KLIL_VAT_RATE = 0.18; // מע"מ 18%
const PRICE_CONTROL_FIREBASE_URL = "https://prices-customer-2026-default-rtdb.europe-west1.firebasedatabase.app";
const PRICE_CONTROL_FIREBASE_URLS = [
    "https://prices-customer-2026-default-rtdb.europe-west1.firebasedatabase.app",
    "https://prices-customer-2026-default-rtdb.firebaseio.com",
    "https://prices-customer-2026-default-rtdb.asia-southeast1.firebasedatabase.app"
];
let priceControlEffectiveDates = {};
const PRICE_CONTROL_CATALOG_137 = [{"row": 6, "name": "*** לא פעיל ע.מ.י.ת רחל ייזום ואחזקות בע\"מ", "shortName": "", "accountKey": "100502", "taxId": "514448208", "phone": "054-6868790", "inactive": true, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 7, "name": "Do-Deck דודק", "shortName": "דודק", "accountKey": "90729", "taxId": "028612307", "phone": "דודי 0544599421", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 8, "name": "Vital חיפוי מבנים", "shortName": "ויטלי", "accountKey": "100419", "taxId": "311965685", "phone": "050-5846711", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 9, "name": "א.א. פרגולות  בע\"מ", "shortName": "א א פרגולות", "accountKey": "100420", "taxId": "516493541", "phone": "054-7870964 אבי", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 10, "name": "א.י.א תעשיות אלומיניום", "shortName": "א י א תעשיות אלומיניום", "accountKey": "100445", "taxId": "37726882", "phone": "052-4448410", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 11, "name": "א.נ אלומיניום", "shortName": "א נ אלומיניום", "accountKey": "100453", "taxId": "320505514", "phone": "052-4070559 מיכאל", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 12, "name": "א.ש השקעות ואחזקה", "shortName": "א ש השקעות ואחזקה", "accountKey": "100451", "taxId": "37567799", "phone": "שגיב 054-6791418", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 13, "name": "אביב ארט פרגולות עץ ואלומיניום", "shortName": "ארט", "accountKey": "100442", "taxId": "200933471", "phone": "משה 053-8306888", "inactive": false, "prices": {"A40": 23, "A50_A70": 24, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 14, "name": "אבישי א.א אלומיניום", "shortName": "אבישי", "accountKey": "100434", "taxId": "303078729", "phone": "053-5308323", "inactive": false, "prices": {"A40": 23, "A50_A70": 24, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 22, "BA40": 30, "A100": 340, "A90": 210}}, {"row": 15, "name": "אדם אלומיניום ושיפוצים", "shortName": "אדם אלומיניום", "accountKey": "100452", "taxId": "326322013", "phone": "053-9261545", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 16, "name": "איי ג'יי אלומיניום", "shortName": "איי ג'יי אלומיניום", "accountKey": "104561", "taxId": "320917834", "phone": "יגאל 0525929229", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 17, "name": "אלום בלגי אומן", "shortName": "אלום בלגי אומן", "accountKey": "126", "taxId": "011091378", "phone": "04-8773566", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 18, "name": "אלום ברק", "shortName": "אלום ברק", "accountKey": "2420", "taxId": "27348853", "phone": "03-9563605", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 19, "name": "אלום גולן", "shortName": "אלום גולן", "accountKey": "1128", "taxId": "056257546", "phone": "050-7640053", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 20, "name": "אלום חיים", "shortName": "אלום חיים", "accountKey": "100524", "taxId": "016516940", "phone": "", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 21, "name": "אלום מרקוס", "shortName": "אלום מרקוס", "accountKey": "141", "taxId": "055407217", "phone": "04-8715633", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 22, "name": "אלומות תעשיות אלומיניום בע\"מ", "shortName": "אלומות תעשיות", "accountKey": "104500", "taxId": "516691342", "phone": "איב 0525515082", "inactive": false, "prices": {"A40": 24, "A50_A70": 25.2, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 23, "name": "אלומינה פרגולות וחיפויים בע\"מ", "shortName": "אלומינה", "accountKey": "100394", "taxId": "515377000", "phone": "04-6196690", "inactive": false, "prices": {"A40": 23.8, "A50_A70": 24.8, "A20": 20.3, "A60": 35, "V60": 25.5, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 18.5, "BA00": 22, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 24, "name": "אלומיניום פלוס פרגולות", "shortName": "אלומיניום פלוס", "accountKey": "100410", "taxId": "046221644", "phone": "בני 054-9791391", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 25, "name": "אלומפרו", "shortName": "אלומפרו", "accountKey": "90737", "taxId": "066496951", "phone": "", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 26, "name": "אמידור", "shortName": "אמידור", "accountKey": "100402", "taxId": "311529697", "phone": "050-8667111", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 27, "name": "אמינוב סרגי עבודות אלומיניום", "shortName": "אמינוב", "accountKey": "100418", "taxId": "311805147", "phone": "סרגי 052-3820325", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 28, "name": "אמינות", "shortName": "אמינות", "accountKey": "100500", "taxId": "028974442", "phone": "ארז 058-5444684", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 29, "name": "אסדור אלומיניום", "shortName": "אסדור", "accountKey": "100510", "taxId": "312068646", "phone": "אסי 052-8909170", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 30, "name": "אפיק מערכות אלומיניום", "shortName": "אפיק", "accountKey": "100404", "taxId": "034465807", "phone": "052-2544844", "inactive": false, "prices": {"A40": 21.5, "A50_A70": 22.5, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 22, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 31, "name": "ארז צל הרים", "shortName": "ארז צל הרים", "accountKey": "100496", "taxId": "208379362", "phone": "ארז 054-2262952", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 32, "name": "ארזי הנגב ייזום ובניה בע\"מ", "shortName": "ארזי הנגב", "accountKey": "100345", "taxId": "513233569", "phone": "0508388844 יאיר", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 33, "name": "ארט אוף דיזיין", "shortName": "ארט אוף דיזיין", "accountKey": "104562", "taxId": "515773075", "phone": "", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 34, "name": "אריאלי פרוייקטים", "shortName": "אריאלי פרוייקטים", "accountKey": "104560", "taxId": "034663369", "phone": "מתן אריאלי 0504522545", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 35, "name": "ב.י נובה עיצוב באלומיניום בע\"מ", "shortName": "נובה", "accountKey": "100535", "taxId": "515673572", "phone": "בני 052-4402524", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 36, "name": "בארי פרוייקטים", "shortName": "בארי", "accountKey": "100509", "taxId": "203614599", "phone": "077-5518231", "inactive": false, "prices": {"A40": 23.8, "A50_A70": 24.8, "A20": 19.5, "A60": 33, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19, "BA00": 20, "BA40": 30, "A100": 340, "A90": 210}}, {"row": 37, "name": "בוגן אלומיניום - לא פעיל", "shortName": "בוגן", "accountKey": "1086", "taxId": "203797253", "phone": "03-7384888", "inactive": true, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 38, "name": "בודי איי אלומיניום", "shortName": "בודי איי", "accountKey": "100444", "taxId": "516236486", "phone": "רינת 03-3733265", "inactive": false, "prices": {"A40": 23.6, "A50_A70": 23.8, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.5, "BA00": 22, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 39, "name": "בוחבוט מארק", "shortName": "בוחבוט מארק", "accountKey": "90719", "taxId": "025657628", "phone": "0547780000", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 40, "name": "בינום הנדסה ופיתוח בע\"מ", "shortName": "בינום הנדסה", "accountKey": "100531", "taxId": "511763765", "phone": "", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 41, "name": "בס\"ד עבודות אלומיניום", "shortName": "בסד", "accountKey": "100435", "taxId": "38754800", "phone": "053-7771010", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 42, "name": "ג.נוימן מקצוענים בעץ בע\"מ", "shortName": "נוימן", "accountKey": "100492", "taxId": "511499600", "phone": "04-6339422", "inactive": false, "prices": {"A40": 22.8, "A50_A70": 22.8, "A20": 20.3, "A60": 34, "V60": 27, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 18.5, "BA00": 20, "BA40": 28, "A100": 340, "A90": 210}}, {"row": 43, "name": "גולדור א.ד בע\"מ(1992)", "shortName": "גולדור", "accountKey": "100482", "taxId": "511643488", "phone": "08-6645130", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 44, "name": "גרנדטק בע\"מ", "shortName": "בן", "accountKey": "100430", "taxId": "517021051", "phone": "בן 054-7414012", "inactive": false, "prices": {"A40": 23, "A50_A70": 24, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 22, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 45, "name": "ד.ה פתרונות (orax)", "shortName": "דניאל", "accountKey": "100485", "taxId": "309964815", "phone": "דניאל 054-2202055", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 33, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19, "BA00": 24, "BA40": 30, "A100": 340, "A90": 210}}, {"row": 46, "name": "ד.נ פרגולות אלומיניום בע\"מ", "shortName": "דביר", "accountKey": "100426", "taxId": "516980638", "phone": "דביר 054-4711161", "inactive": false, "prices": {"A40": 22, "A50_A70": 23, "A20": 19.5, "A60": 33, "V60": 27, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 18.5, "BA00": 22, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 47, "name": "דאבלגייט בע\"מ", "shortName": "דאבלגייט", "accountKey": "100516", "taxId": "515592954", "phone": "050-5338166", "inactive": false, "prices": {"A40": 23.8, "A50_A70": 23.8, "A20": 20.3, "A60": 34, "V60": 27, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 22, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 48, "name": "דבי אלומיניום בע\"מ", "shortName": "דבי אלומיניום", "accountKey": "100490", "taxId": "511344426", "phone": "04-6224334", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 49, "name": "דור אלומיניום בע\"מ", "shortName": "דור אלומיניום", "accountKey": "100504", "taxId": "512999707", "phone": "052-2439619", "inactive": false, "prices": {"A40": 23, "A50_A70": 23, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 50, "name": "דוריוס", "shortName": "דוריוס", "accountKey": "100525", "taxId": "056085483", "phone": "0546730007 יוסי בן דוד", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 51, "name": "דלתות שובל", "shortName": "מינימל", "accountKey": "100393", "taxId": "039231568", "phone": "050-2007105", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 52, "name": "דניאל הוכגלרנטר", "shortName": "דניאל", "accountKey": "100527", "taxId": "346221450", "phone": "053-807-3936", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 53, "name": "דקמן יזמות בע\"מ", "shortName": "הדר", "accountKey": "100268", "taxId": "516461910", "phone": "050-9953054 הדר מנהלת משרד", "inactive": false, "prices": {"A40": 22.8, "A50_A70": 23.8, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 30, "A100": 340, "A90": 210}}, {"row": 54, "name": "ה. זוהר מערכות אלומיניום בע\"מ", "shortName": "זוהר מערכות", "accountKey": "100450", "taxId": "516538097", "phone": "", "inactive": false, "prices": {"A40": 22.8, "A50_A70": 23.8, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 22, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 55, "name": "הגג היפה", "shortName": "סשה", "accountKey": "100503", "taxId": "323483677", "phone": "סשה  053-4313859", "inactive": false, "prices": {"A40": 23, "A50_A70": 24, "A20": 19.5, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19, "BA00": 20, "BA40": 30, "A100": 340, "A90": 210}}, {"row": 56, "name": "המסגריה עבודות ברזל בע\"מ", "shortName": "עבודות ברזל", "accountKey": "100443", "taxId": "515813095", "phone": "052-5544641", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 57, "name": "המצבעה האלקטרוסטטית", "shortName": "המצבעה", "accountKey": "100406", "taxId": "055773790", "phone": "050-9717709", "inactive": false, "prices": {"A40": 22.8, "A50_A70": 23.8, "A20": 20.3, "A60": 24, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 18.8, "BA00": 22, "BA40": 24, "A100": 340, "A90": 210}}, {"row": 58, "name": "זוהר בדשא עבודות ברזל ועץ", "shortName": "זוהר בדשא", "accountKey": "90618", "taxId": "028456283", "phone": "054-7846565", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 59, "name": "חיים כהן", "shortName": "חיים כהן", "accountKey": "100415", "taxId": "305542672", "phone": "050-2708524", "inactive": false, "prices": {"A40": 23.8, "A50_A70": 24.8, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 22, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 60, "name": "י.א הראל מערכות אלומיניום בע\"מ", "shortName": "הראל", "accountKey": "100486", "taxId": "517068672", "phone": "053-5308323/050-9070100", "inactive": false, "prices": {"A40": 22.8, "A50_A70": 23.8, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 22, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 61, "name": "י.ג חלונות ופרגולות", "shortName": "י.ג חלונות ופרגולות", "accountKey": "100515", "taxId": "207563354", "phone": "058-6668596", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 62, "name": "יוביט בע\"מ", "shortName": "יוביט בע\"מ", "accountKey": "90724", "taxId": "516134715", "phone": "0524011004", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 63, "name": "יוחאי עבודות מסגרות", "shortName": "יוחאי מסגרות", "accountKey": "100397", "taxId": "201494218", "phone": "054-3295440", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 19.5, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19, "BA00": 22, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 64, "name": "יוסי פסח מסגרות כללית", "shortName": "פסח", "accountKey": "90593", "taxId": "054574637", "phone": "08-9464460", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 65, "name": "יש אלומיניום", "shortName": "יש אלומיניום", "accountKey": "100423", "taxId": "025439431", "phone": "050-5988488", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 66, "name": "ליברטי שערים", "shortName": "ליברטי שערים", "accountKey": "100484", "taxId": "032514754", "phone": "050-9850559", "inactive": false, "prices": {"A40": 23.8, "A50_A70": 24.8, "A20": 19.5, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 18, "BA00": 24, "BA40": 32, "A100": "", "A90": 210}}, {"row": 67, "name": "לידור נחמני", "shortName": "לידור נחמני", "accountKey": "90607", "taxId": "329181515", "phone": "054-9080091", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 33, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 68, "name": "לירי ייצור פנלים מאלומיניום בע\"מ", "shortName": "מריה", "accountKey": "100405", "taxId": "516526530", "phone": "מריה 08-9988100", "inactive": false, "prices": {"A40": 22.8, "A50_A70": 23.8, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 69, "name": "מ.א.מעקות", "shortName": "מ א מעקות", "accountKey": "10407", "taxId": "038042040", "phone": "", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 70, "name": "מ.אלומיניום כל הסוגים של האלומיניום", "shortName": "מ אלומיניום", "accountKey": "100433", "taxId": "086959905", "phone": "$052-6988182", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 71, "name": "מ.נ.ט גדרות ופרגולות", "shortName": "055-7294890", "accountKey": "100403", "taxId": "200877553", "phone": "055-7294890 נתנאל", "inactive": false, "prices": {"A40": 22.8, "A50_A70": 22.8, "A20": 20.3, "A60": 35, "V60": 27, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 72, "name": "מ.פ רפאל אלומיניום בע\"מ", "shortName": "מ פ רפאל", "accountKey": "100497", "taxId": "516963980", "phone": "08-9988044", "inactive": false, "prices": {"A40": 22.5, "A50_A70": 22.5, "A20": 20.3, "A60": 35, "V60": 27, "PASS_IMPORT": null, "RAW_IMPORT": 17.5, "A00": 18.5, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 73, "name": "מאי לי דור", "shortName": "ניצה", "accountKey": "100407", "taxId": "031940869", "phone": "ניצה 050-6872715", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 74, "name": "מבט לחלון בע\"מ", "shortName": "גנדי", "accountKey": "100427", "taxId": "515871317", "phone": "גנדי 052-7900947", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 75, "name": "מגן אלומיניום", "shortName": "מגן", "accountKey": "90755", "taxId": "203702345", "phone": "חזי054-4653191", "inactive": false, "prices": {"A40": 23.8, "A50_A70": 24.8, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 76, "name": "מוטי עבודות אלומיניום", "shortName": "עבודות אלומיניום", "accountKey": "90728", "taxId": "031211469", "phone": "", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 77, "name": "מוטי שערים", "shortName": "מוטי שערים", "accountKey": "100440", "taxId": "039976527", "phone": "050-6917512", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 78, "name": "מטאדור שער-התחלה בע\"מ", "shortName": "מטאדור", "accountKey": "100266", "taxId": "514649565", "phone": "1700-505345", "inactive": false, "prices": {"A40": 23.8, "A50_A70": 24.8, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": 18.5, "A00": 19, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 79, "name": "מנחם מנדל רוזנברג", "shortName": "מנחם", "accountKey": "90733", "taxId": "322881442", "phone": "055-9128080", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 80, "name": "מסגריית העמק", "shortName": "נתאנל", "accountKey": "90716", "taxId": "203782123", "phone": "נתאנל 054-614-6226", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 81, "name": "מסגריית רמי", "shortName": "רמי", "accountKey": "100498", "taxId": "59617548", "phone": "רמי 050-5297514", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 82, "name": "מסגרית חי נתיבות", "shortName": "0547456056", "accountKey": "90708", "taxId": "055431605", "phone": "0547456056 יוסף", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 83, "name": "מרום תקשורת בע\"מ", "shortName": "ליאור", "accountKey": "90732", "taxId": "512129362", "phone": "ליאור 0529433453", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 84, "name": "מתכת מלכה", "shortName": "מתכת מלכה", "accountKey": "122102", "taxId": "026890541", "phone": "", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 85, "name": "נ.בונדר סנטר בע\"מ", "shortName": "בונדר", "accountKey": "100489", "taxId": "513938258", "phone": "08-8670270", "inactive": false, "prices": {"A40": 23, "A50_A70": 23, "A20": 19.5, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 30, "A100": 340, "A90": 210}}, {"row": 86, "name": "נועם רוטנשטרייך", "shortName": "נועם רוטנשטרייך", "accountKey": "90621", "taxId": "205575582", "phone": "", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 87, "name": "נופים ירוקים", "shortName": "נופים ירוקים", "accountKey": "100413", "taxId": "208782342", "phone": "050-4844887", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 88, "name": "נוריאל רשתות", "shortName": "נוריאל", "accountKey": "2477", "taxId": "027334333", "phone": "08-9726716", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 89, "name": "ניצוצי פז פרופילים ומתחות בע\"מ", "shortName": "אריק", "accountKey": "100414", "taxId": "515606630", "phone": "אריק 054-4547402", "inactive": false, "prices": {"A40": 23, "A50_A70": 23, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 90, "name": "ס.נ.ה הנדסה בע\"מ", "shortName": "סנה הנדסה", "accountKey": "100479", "taxId": "513111872", "phone": "04-9561418", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 91, "name": "סופר שערים", "shortName": "סופר שערים", "accountKey": "100513", "taxId": "317134153", "phone": "054-4942065", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 92, "name": "סטילדקו בע\"מ", "shortName": "חיים", "accountKey": "90713", "taxId": "513378141", "phone": "חיים 054-4960003", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 93, "name": "סיאל יניב שוקרון", "shortName": "סיאל", "accountKey": "100398", "taxId": "034856963", "phone": "", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 94, "name": "סנפיר יציקות אלומיניום בע\"מ", "shortName": "סנפיר", "accountKey": "1947", "taxId": "512219965", "phone": "08-9153404", "inactive": false, "prices": {"A40": 23.8, "A50_A70": 24.8, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 18.5, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 95, "name": "עולם המכירות", "shortName": "עולם המכירות", "accountKey": "90703", "taxId": "200767002", "phone": "054-7002213", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 96, "name": "עידן אלומיניום", "shortName": "050-9140779", "accountKey": "1232", "taxId": "028626422", "phone": "050-9140779 קארין", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 97, "name": "עילית אלומיניום בע\"מ", "shortName": "עילית", "accountKey": "100399", "taxId": "515345478", "phone": "כרמית08-8585823", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 98, "name": "פאר סוככים ופרגולות", "shortName": "פאר", "accountKey": "100424", "taxId": "203108493", "phone": "050-9897975", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 99, "name": "פלא מערכות אלומיניום", "shortName": "פלא", "accountKey": "100422", "taxId": "558500559", "phone": "058-5555955", "inactive": false, "prices": {"A40": 21.5, "A50_A70": 21.5, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 100, "name": "פנדה תעשיות אלומיניום בע\"מ", "shortName": "פנדה", "accountKey": "20122", "taxId": "515151140", "phone": "08-6311828", "inactive": false, "prices": {"A40": 22, "A50_A70": 22, "A20": 19, "A60": 31, "V60": 25.5, "PASS_IMPORT": 17.5, "RAW_IMPORT": null, "A00": 18, "BA00": 21, "BA40": 26, "A100": 300, "A90": 180}}, {"row": 101, "name": "צל הנדסה", "shortName": "צל הנדסה", "accountKey": "100508", "taxId": "", "phone": "", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 340, "A90": 210}}, {"row": 102, "name": "פרגולות ויצמן בע\"מ", "shortName": "ויצמן", "accountKey": "100455", "taxId": "517187332", "phone": "052-6891502", "inactive": false, "prices": {"A40": 23, "A50_A70": 24, "A20": 19.8, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19, "BA00": 20, "BA40": 28, "A100": 340, "A90": 210}}, {"row": 103, "name": "פתרונות אלומיניום SA", "shortName": "SA", "accountKey": "100494", "taxId": "302645635", "phone": "0543087201", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 20, "BA00": 23, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 104, "name": "צל פור יו", "shortName": "צל פו יו", "accountKey": "100437", "taxId": "209132356", "phone": "052-6302563", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 105, "name": "צללה פרגולות מרחפות בע\"מ", "shortName": "צללה", "accountKey": "100478", "taxId": "515886760", "phone": "", "inactive": false, "prices": {"A40": 23.8, "A50_A70": 23.8, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 106, "name": "קבוצת Y.B.O", "shortName": "יעקוב", "accountKey": "90625", "taxId": "037710126", "phone": "יעקוב 050-3058910", "inactive": false, "prices": {"A40": 23.8, "A50_A70": 23.8, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": "-", "A00": 19.8, "BA00": 22, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 107, "name": "קבוצת ארי קינן ניהול פרוייקטים בע\"מ", "shortName": "קינו", "accountKey": "100449", "taxId": "516540176", "phone": "", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 108, "name": "קבוצת הראל טופדור בע\"מ", "shortName": "פרח", "accountKey": "100446", "taxId": "516871043", "phone": "פרח 050-4887715", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 109, "name": "קבוצת חגי בע\"מ", "shortName": "שי", "accountKey": "100431", "taxId": "515803542", "phone": "שי 054-5555712", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 110, "name": "קבוצת סייביס בע\"מ", "shortName": "הלל", "accountKey": "100493", "taxId": "516068772", "phone": "הלל 054-2244931", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 18.9, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 111, "name": "קורן אלומיניום", "shortName": "קורן", "accountKey": "100454", "taxId": "24801228", "phone": "", "inactive": false, "prices": {"A40": 22.8, "A50_A70": 23.8, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 18.9, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 112, "name": "קינג דור יצירות אלומיניום בע\"מ", "shortName": "קינג דור", "accountKey": "100439", "taxId": "516763893", "phone": "050-7917184", "inactive": false, "prices": {"A40": 23, "A50_A70": 24, "A20": 19.5, "A60": 32, "V60": 26, "PASS_IMPORT": null, "RAW_IMPORT": 18.5, "A00": 19, "BA00": 24, "BA40": 32, "A100": 300, "A90": 210}}, {"row": 113, "name": "רביב -ים בע\"מ", "shortName": "רביב", "accountKey": "90745", "taxId": "515948644", "phone": "", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 114, "name": "רביד התקנות בע\"מ", "shortName": "רביד", "accountKey": "1394", "taxId": "512982950", "phone": "04-8726311", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 115, "name": "רהאל \"נ.ש.א\" בע\"מ", "shortName": "ראהל", "accountKey": "100477", "taxId": "514831569", "phone": "$08-6553755", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 116, "name": "שובל אלומיניום", "shortName": "ניסים", "accountKey": "100411", "taxId": "516731361", "phone": "ניסים 050-9555956", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 117, "name": "שילוב -יזמות עסקית וחברתית בע\"מ", "shortName": "שילוב", "accountKey": "90592", "taxId": "514681204", "phone": "0508184008", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 118, "name": "שלוש חשמל", "shortName": "שירן", "accountKey": "100480", "taxId": "300251857", "phone": "שירן 050-2824408", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 119, "name": "שמעון אייל", "shortName": "שרבל", "accountKey": "90710", "taxId": "059726737", "phone": "050-8428454", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 120, "name": "שמרון פרץ פרגולות וגדרות", "shortName": "שרבל", "accountKey": "100417", "taxId": "039225305", "phone": "054-2339095", "inactive": false, "prices": {"A40": 23.3, "A50_A70": 24.3, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 20, "BA40": 32, "A100": 360, "A90": 180}}, {"row": 121, "name": "שמשון חן", "shortName": "שרבל", "accountKey": "100481", "taxId": "039249230", "phone": "050-3002006", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 122, "name": "שערי השרון", "shortName": "שרבל", "accountKey": "100483", "taxId": "036733004", "phone": "054-8123112", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 123, "name": "שרבל הלוו", "shortName": "שרבל", "accountKey": "1186", "taxId": "59963934", "phone": "", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 124, "name": "תמר מערכות הצללה בע\"מ", "shortName": "חנן", "accountKey": "100491", "taxId": "517152062", "phone": "חנן 054-2800350", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 125, "name": "תריסי עובדה", "shortName": "עובדה", "accountKey": "1022", "taxId": "59202713", "phone": "08-9408049", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 126, "name": "דורון שני-בנייה קלה", "shortName": "דורון", "accountKey": "1443", "taxId": "", "phone": "052-5607090", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 127, "name": "אחיה חגג", "shortName": "אחיה", "accountKey": "90796", "taxId": "", "phone": "050-3909940", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 128, "name": "אן אס פאנל", "shortName": "פאנל", "accountKey": "20211", "taxId": "", "phone": "052-2142076", "inactive": false, "prices": {"A40": 22.3, "A50_A70": 22.3, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 18.3, "BA00": 20, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 129, "name": "אופאל", "shortName": "אופאל", "accountKey": "100521", "taxId": "", "phone": "", "inactive": false, "prices": {"A40": 23, "A50_A70": 23, "A20": 19.5, "A60": 32, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19, "BA00": 24, "BA40": 32, "A100": 340, "A90": 180}}, {"row": 130, "name": "פרימיום", "shortName": "פרימיום", "accountKey": "90792", "taxId": "", "phone": "", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 131, "name": "זוזו אנרגייה וקידוחים-עווד", "shortName": "אנרגיה", "accountKey": "90720", "taxId": "", "phone": "54-806-0968", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 132, "name": "רשת הגנה בע\"מ", "shortName": "רשת הגנה", "accountKey": "100526", "taxId": "", "phone": "", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 133, "name": "יהונתן מצליח", "shortName": "מצליח", "accountKey": "90815", "taxId": "", "phone": "", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 134, "name": "צחי דדון מלאכי", "shortName": "מלאכי", "accountKey": "100281", "taxId": "", "phone": "0549202868", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "A100": 360, "A90": 210}}, {"row": 135, "name": "עצים איתן טל בע\"מ", "shortName": "עצים", "accountKey": "90714", "taxId": "", "phone": "0502022244", "inactive": false, "prices": {"A40": 23.8, "A50_A70": 24.8, "A20": 20.3, "A60": 32, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 22, "BA40": 30, "A100": 360, "A90": 210}}, {"row": 136, "name": "י.י פרגולות גן ויופי בע\"מ", "shortName": "גן ויופי", "accountKey": "10087", "taxId": "", "phone": "", "inactive": false, "prices": {"A40": 22, "A50_A70": 23, "A20": 19.5, "A60": 33, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 18.5, "BA00": 20, "BA40": 25, "A100": 360, "A90": 210}}, {"row": 137, "name": "שגיב DS אלומיניום", "shortName": "שגיב", "accountKey": "100494", "taxId": "", "phone": "0543087201", "inactive": false, "prices": {"A40": 23, "A50_A70": 24, "A20": 20.3, "A60": 33, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 20, "BA00": 23, "BA40": 30, "A100": 360, "A90": 210}}, {"row": 138, "name": "א.ים ארץ ומלואה נדלן בעמ", "shortName": "מאיר", "accountKey": "90843", "taxId": "", "phone": "0542305000", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 33, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.5, "BA00": 24, "BA40": 30, "A100": 360, "A90": 210}}, {"row": 139, "name": "א.א.ע עבודות אלומיניום צחי סופר", "shortName": "סופר", "accountKey": "90841", "taxId": "", "phone": "0507993799", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 20.3, "A60": 33, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.5, "BA00": 23, "BA40": 30, "A100": 360, "A90": 210}}, {"row": 140, "name": "אופק מעקות שדרות", "shortName": "אופק", "accountKey": "2594", "taxId": "", "phone": "", "inactive": false, "prices": {"A40": 22, "A50_A70": 23, "A20": 19, "A60": 33, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19, "BA00": 23, "BA40": 30, "A100": 300, "A90": 210}}, {"row": 141, "name": "דוקה בע\"מ", "shortName": "דוקה", "accountKey": "90211", "taxId": "", "phone": "0547637353", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 19.5, "A60": 33, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 23, "BA40": 30, "A100": 360, "A90": 210}}, {"row": 142, "name": "ש כהן מחסן ברזל", "shortName": "כהן", "accountKey": "90876", "taxId": "", "phone": "0504093223", "inactive": false, "prices": {"A40": 24, "A50_A70": 25, "A20": 19.5, "A60": 33, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 23, "BA40": 30, "A100": 360, "A90": 210}}];
const STORAGE_KEY_COLOR_SKUS = 'klil_golan_color_skus_v1';
const DEFAULT_KLIL_PRICE_ITEMS_META = [
    { key: 'A40', code: 'A40', label: 'צבע רגיל RAL', unitType: 'kg' },
    { key: 'A50_A70', code: 'A50/A70', label: 'מטאלי / מגורען / I / F', unitType: 'kg' },
    { key: 'A01', code: 'A01', label: 'פסיבציה', unitType: 'kg' },
    { key: 'A60', code: 'A60', label: 'צבע עץ בארץ', unitType: 'kg' },
    { key: 'V60', code: 'V60', label: 'צבע עץ ייבוא', unitType: 'kg' },
    { key: 'A00', code: 'A00', label: 'בלי ציפוי / מילפיניש (כולל יבוא מחסן)', unitType: 'kg' },
    { key: 'BA00', code: 'BA00', label: 'קורות גדולות מילפיניש', unitType: 'kg' },
    { key: 'BA40', code: 'BA40', label: 'קורות גדולות צבוע', unitType: 'kg' },
    { key: 'M40', code: 'M40', label: 'מחורץ הייטק צבוע, יח׳ 6 מ׳', unitType: 'unit6m' },
    { key: 'MT40', code: 'MT40', label: 'מסרק טריקה יח׳ 6 מ׳ אנודייז', unitType: 'unit6m' },
    { key: 'PASS_IMPORT', code: 'יבוא פסיבציה', label: 'פסיבציה יבוא', unitType: 'kg' },
    { key: 'AN220', code: 'AN220', label: 'אנודייז', unitType: 'kg', keywords: ['אנודייז', 'אנודיז'] },
    // 30.12 (יורם): הזמנת יבוא, מחיר לק״ג לפי שנות אחריות הצבע. נבחר רק ידנית בשורה, לא מזוהה מהצבע
    { key: 'V40', code: 'V40', label: 'הזמנת יבוא, 10 שנות אחריות צבע', unitType: 'kg' },
    { key: 'V15', code: 'V15', label: 'הזמנת יבוא, 15 שנות אחריות צבע', unitType: 'kg' },
    { key: 'V20', code: 'V20', label: 'הזמנת יבוא, 20 שנות אחריות צבע', unitType: 'kg' },
    // 30.12 (יורם): עוד שורות במחירון היבוא
    { key: 'IMP_A00', code: 'יבוא A00', label: 'הזמנת יבוא, ללא ציפוי', unitType: 'kg' },
    { key: 'IMP_ANB', code: 'יבוא AN', label: 'הזמנת יבוא, אנודייז שחור', unitType: 'kg' },
    { key: 'IMP_PT', code: 'יבוא פי', label: 'הזמנת יבוא, פי לתריס', unitType: 'perm' },
    { key: 'IMP_PM', code: 'יבוא פלח', label: 'הזמנת יבוא, פלח מנוקב', unitType: 'perm' }
];
// קודי הזמנת יבוא (יורם 30.12.2026): V40 = 10 שנים, V15 = 15, V20 = 20, ועוד ללא ציפוי, אנודייז שחור, פי לתריס, פלח מנוקב
const KLIL_IMPORT_YEAR_CODES = ['V40', 'V15', 'V20'];
const KLIL_IMPORT_CODES = ['V40', 'V15', 'V20', 'IMP_A00', 'IMP_ANB', 'IMP_PT', 'IMP_PM'];
window.KLIL_IMPORT_YEAR_CODES = KLIL_IMPORT_YEAR_CODES;
window.KLIL_IMPORT_CODES = KLIL_IMPORT_CODES;
// קודים שחייבים להיות ברשימה (יורם 14.12.2026: AN220 אנודייז, לפי ק״ג)
function klilEnsureRequiredCodes(list) {
    const out = Array.isArray(list) ? list.slice() : [];
    DEFAULT_KLIL_PRICE_ITEMS_META.filter(d => d.key === 'AN220' || KLIL_IMPORT_CODES.includes(d.key)).forEach(d => {
        if (!out.some(x => x && x.key === d.key)) out.push({ ...d });
    });
    return out;
}
let KLIL_PRICE_ITEMS_META = DEFAULT_KLIL_PRICE_ITEMS_META.map(x => ({ ...x }));
window.KLIL_PRICE_ITEMS_META = KLIL_PRICE_ITEMS_META;

function loadColorSkusMeta() {
    try {
        const raw = safeGetStorage(STORAGE_KEY_COLOR_SKUS);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) {
                const cleaned = parsed
                    .filter(x => x && (x.key || x.code))
                    .map(x => ({
                        key: String(x.key || x.code).trim(),
                        code: String(x.code || x.key).trim(),
                        label: String(x.label || x.code || x.key).trim(),
                        unitType: (x.unitType === 'unit6m' || x.unitType === 'perm') ? x.unitType : 'kg',
                        keywords: Array.isArray(x.keywords) ? x.keywords : (typeof x.keywords === 'string' && x.keywords.trim() ? x.keywords.split(',').map(s => s.trim()).filter(Boolean) : [])
                    }));
                if (cleaned.length > 0) {
                    KLIL_PRICE_ITEMS_META = cleaned;
                    window.KLIL_PRICE_ITEMS_META = KLIL_PRICE_ITEMS_META;
                    return KLIL_PRICE_ITEMS_META;
                }
            }
        }
    } catch (e) {}
    KLIL_PRICE_ITEMS_META = DEFAULT_KLIL_PRICE_ITEMS_META.map(x => ({ ...x }));
    window.KLIL_PRICE_ITEMS_META = KLIL_PRICE_ITEMS_META;
    return KLIL_PRICE_ITEMS_META;
}
window.loadColorSkusMeta = loadColorSkusMeta;

function saveColorSkusMeta(list) {
    const cleaned = (Array.isArray(list) ? list : [])
        .filter(x => x && (x.key || x.code))
        .map(x => ({
            key: String(x.key || x.code).trim(),
            code: String(x.code || x.key).trim(),
            label: String(x.label || x.code || x.key).trim(),
            unitType: (x.unitType === 'unit6m' || x.unitType === 'perm') ? x.unitType : 'kg',
            keywords: Array.isArray(x.keywords) ? x.keywords : []
        }));
    if (cleaned.length === 0) return;
    KLIL_PRICE_ITEMS_META = cleaned;
    window.KLIL_PRICE_ITEMS_META = KLIL_PRICE_ITEMS_META;
    try {
        safeSetStorage(STORAGE_KEY_COLOR_SKUS, JSON.stringify(cleaned));
    } catch (e) {}
    if (window.KlilStorage && typeof window.KlilStorage.pushEntity === 'function') {
        try { window.KlilStorage.pushEntity('colorSkus', cleaned); } catch (e) {}
    }
    // שלב ב' (14.12.2026): הקודים נשמרים בשרת, כדי שכל המכשירים וכל הלקוחות יראו אותם
    try {
        if (window.KlilColors && typeof window.KlilColors.saveCodes === 'function') {
            window.KlilColors.saveCodes(cleaned, window.getBasePriceListTemplate ? window.getBasePriceListTemplate() : null).then(function (r) {
                if (r && r.reason === 'auth' && typeof showToast === 'function') showToast('⚠️ הקוד נשמר רק במכשיר הזה. היכנס כמנהל כדי שיישמר בשרת.', 'error');
            });
        }
    } catch (e) {}
}
window.saveColorSkusMeta = saveColorSkusMeta;

// קודים שהגיעו מהשרת: נשמרים במכשיר בלי לשלוח בחזרה
window.applyServerPriceCodes = function (codes, base) {
    const cleaned = klilEnsureRequiredCodes((Array.isArray(codes) ? codes : []).filter(x => x && (x.key || x.code))).map(x => ({
        key: String(x.key || x.code).trim(),
        code: String(x.code || x.key).trim(),
        label: String(x.label || x.code || x.key).trim(),
        unitType: (x.unitType === 'unit6m' || x.unitType === 'perm') ? x.unitType : 'kg',
        keywords: Array.isArray(x.keywords) ? x.keywords : []
    }));
    const hasServerCodes = Array.isArray(codes) && codes.length > 0;
    let changedAny = hasServerCodes && JSON.stringify(cleaned) !== JSON.stringify(KLIL_PRICE_ITEMS_META);
    if (changedAny) {
        KLIL_PRICE_ITEMS_META = cleaned;
        window.KLIL_PRICE_ITEMS_META = KLIL_PRICE_ITEMS_META;
        try { safeSetStorage(STORAGE_KEY_COLOR_SKUS, JSON.stringify(cleaned)); } catch (e) {}
    }
    if (base && typeof base === 'object' && Object.keys(base).length) {
        let cur0 = {};
        try { cur0 = JSON.parse(safeGetStorage(STORAGE_KEY_BASE_PRICE_TEMPLATE) || '{}') || {}; } catch (e) {}
        // לפני שהקודים עלו לשרת: מה שבמכשיר נשאר, והשרת רק משלים
        const nb = normalizePriceKeysObj(hasServerCodes ? base : Object.assign({}, base, cur0));
        let cur = {};
        try { cur = JSON.parse(safeGetStorage(STORAGE_KEY_BASE_PRICE_TEMPLATE) || '{}') || {}; } catch (e) {}
        if (JSON.stringify(cur) !== JSON.stringify(nb)) {
            try { safeSetStorage(STORAGE_KEY_BASE_PRICE_TEMPLATE, JSON.stringify(nb)); } catch (e) {}
            changedAny = true;
        }
    }
    if (changedAny) { try { refreshAllColorSkuDependentUIs(); } catch (e) {} }
    return changedAny;
};
window.getLocalPriceCodesForServer = function () {
    return { codes: klilEnsureRequiredCodes(loadColorSkusMeta()).map(x => ({ ...x })), base: window.getBasePriceListTemplate ? window.getBasePriceListTemplate() : {} };
};
// יורם 14.12.2026: PT30 (פלסטיק תאורה) נמכר למטר בלבד; בהצעה בוחרים 6 או 7 מ׳
const KLIL_PERM_ONLY_CODES = ['PT30'];
window.setAdminColorSkuUnit = function (key, unit) {
    loadColorSkusMeta();
    if (KLIL_PERM_ONLY_CODES.includes(key) && unit !== 'perm') { showToast('PT30 נמכר למטר בלבד', 'info'); refreshAllColorSkuDependentUIs(); return; }
    const u = (unit === 'unit6m' || unit === 'perm') ? unit : 'kg';
    const target = KLIL_PRICE_ITEMS_META.find(m => m.key === key);
    if (!target || target.unitType === u) return;
    const unitTxt = x => x === 'unit6m' ? 'יח׳ 6 מ׳' : (x === 'perm' ? 'למטר' : 'ק״ג');
    if (!confirm(`לשנות את יחידת התמחור של ${target.code} מ-${unitTxt(target.unitType)} ל-${unitTxt(u)}?\n\nהצעות שכבר יצאו לא משתנות.`)) { refreshAllColorSkuDependentUIs(); return; }
    const before = target.unitType;
    saveColorSkusMeta(KLIL_PRICE_ITEMS_META.map(m => m.key === key ? { ...m, unitType: u } : m));
    recordAdminAuditLog('🎨 שינוי יחידת תמחור', target.code, `${unitTxt(before)} → ${unitTxt(u)}`, 'price');
    refreshAllColorSkuDependentUIs();
};

function refreshAllColorSkuDependentUIs() {
    if (typeof renderAdminColorSkusManager === 'function') renderAdminColorSkusManager();
    if (typeof renderAdminPricesControlTable === 'function') renderAdminPricesControlTable();
    if (typeof renderAdminCustomersList === 'function') renderAdminCustomersList();
    if (typeof renderCart === 'function') renderCart();
    if (typeof updateGlobalColorCategoryPill === 'function') updateGlobalColorCategoryPill();
}

window.renderAdminColorSkusManager = function() {
    loadColorSkusMeta();
    const wrap = document.getElementById('adminColorSkusManagerList');
    const countEl = document.getElementById('adminColorSkusCount');
    if (countEl) countEl.textContent = String(KLIL_PRICE_ITEMS_META.length);
    if (!wrap) return;
    wrap.innerHTML = KLIL_PRICE_ITEMS_META.map((m, idx) => {
        const unitTxt = m.unitType === 'unit6m' ? 'יחידת 6 מ׳' : (m.unitType === 'perm' ? 'למטר' : 'ק״ג');
        const kwTxt = (Array.isArray(m.keywords) && m.keywords.length > 0) ? m.keywords.join(', ') : '';
        return `
            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; background:#f8fafc; border:1.5px solid #bae6fd; border-radius:9px; padding:8px 11px;">
                <div style="min-width:0;">
                    <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                        <span style="background:#002060; color:#fff; padding:2px 8px; border-radius:6px; font-weight:bold; font-size:0.84rem; direction:ltr;">${escapeXml(m.code)}</span>
                        <span style="font-weight:bold; color:#0f172a; font-size:0.86rem;">${escapeXml(m.label)}</span>
                        ${KLIL_PERM_ONLY_CODES.includes(m.key) ? `<span title="נמכר למטר בלבד (6 או 7 מ׳ בהצעה)" style="font-size:0.74rem; color:#0284c7; background:#e0f2fe; padding:1px 8px; border-radius:10px; font-weight:bold; border:1px solid #bae6fd;">למטר</span>` : `<select onchange="setAdminColorSkuUnit('${escapeXml(m.key)}', this.value)" title="יחידת תמחור" style="font-size:0.74rem; color:#0284c7; background:#e0f2fe; padding:1px 4px; border-radius:10px; font-weight:bold; border:1px solid #bae6fd;">
                            <option value="kg"${m.unitType === 'kg' ? ' selected' : ''}>ק״ג</option>
                            <option value="unit6m"${m.unitType === 'unit6m' ? ' selected' : ''}>יחידת 6 מ׳</option>
                            <option value="perm"${m.unitType === 'perm' ? ' selected' : ''}>למטר</option>
                        </select>`}
                    </div>
                    ${kwTxt ? `<div style="font-size:0.73rem; color:#64748b; margin-top:3px;">זיהוי אוטומטי: ${escapeXml(kwTxt)}</div>` : ''}
                </div>
                <button type="button" onclick="removeAdminColorSku('${escapeXml(m.key)}')" title="הסר מק״ט צבע זה" style="background:#fff1f2; color:#be123c; border:1px solid #fecdd3; padding:5px 10px; border-radius:7px; font-weight:bold; font-size:0.78rem; cursor:pointer; flex-shrink:0;">🗑️ הסר</button>
            </div>
        `;
    }).join('');
};

window.addAdminColorSku = function() {
    loadColorSkusMeta();
    const codeRaw = (document.getElementById('newColorSkuCode')?.value || '').trim();
    const labelRaw = (document.getElementById('newColorSkuLabel')?.value || '').trim();
    const unitRaw = document.getElementById('newColorSkuUnit')?.value; const unitType = (unitRaw === 'unit6m' || unitRaw === 'perm') ? unitRaw : 'kg';
    const defPriceRaw = (document.getElementById('newColorSkuDefaultPrice')?.value || '').trim();
    const kwRaw = (document.getElementById('newColorSkuKeywords')?.value || '').trim();

    if (!codeRaw) {
        showToast('נא להזין קוד מק״ט צבע (למשל A80 או RAL9005).', 'error');
        return;
    }
    const cleanKey = codeRaw.toUpperCase().replace(/[^A-Z0-9_֐-׿]/gi, '_').replace(/_+/g, '_').replace(/^_|_$/g, '') || codeRaw;
    if (KLIL_PRICE_ITEMS_META.some(m => m.key.toUpperCase() === cleanKey.toUpperCase() || m.code.toUpperCase() === codeRaw.toUpperCase())) {
        showToast(`מק״ט "${codeRaw}" כבר קיים ברשימה.`, 'error');
        return;
    }
    const keywords = kwRaw ? kwRaw.split(',').map(s => s.trim()).filter(Boolean) : [];
    const newSku = {
        key: cleanKey,
        code: codeRaw,
        label: labelRaw || codeRaw,
        unitType: unitType,
        keywords: keywords
    };
    const nextList = [...KLIL_PRICE_ITEMS_META, newSku];
    saveColorSkusMeta(nextList);

    if (defPriceRaw !== '' && !isNaN(Number(defPriceRaw))) {
        const tmpl = getBasePriceListTemplate();
        tmpl[cleanKey] = Number(defPriceRaw);
        saveBasePriceListTemplate(tmpl);
    }

    ['newColorSkuCode', 'newColorSkuLabel', 'newColorSkuDefaultPrice', 'newColorSkuKeywords'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    recordAdminAuditLog('🎨 הוספת מק״ט צבע', codeRaw, `${newSku.label} (${unitType === 'unit6m' ? 'יח׳ 6 מ׳' : (unitType === 'perm' ? 'למטר' : 'ק״ג')})`, 'price');
    refreshAllColorSkuDependentUIs();
    showToast(`✅ מק״ט הצבע "${codeRaw}" נוסף בהצלחה!`, 'success');
};

window.removeAdminColorSku = function(keyToRemove) {
    loadColorSkusMeta();
    if (KLIL_PRICE_ITEMS_META.length <= 1) {
        showToast('לא ניתן להסיר את המק״ט האחרון במערכת.', 'error');
        return;
    }
    const target = KLIL_PRICE_ITEMS_META.find(m => m.key === keyToRemove);
    if (!target) return;
    if (!confirm(`האם להסיר את מק״ט הצבע "${target.code}" (${target.label}) מרשימת המק״טים?`)) return;
    const nextList = KLIL_PRICE_ITEMS_META.filter(m => m.key !== keyToRemove);
    saveColorSkusMeta(nextList);
    recordAdminAuditLog('🗑️ הסרת מק״ט צבע', target.code, target.label, 'price');
    refreshAllColorSkuDependentUIs();
    showToast(`מק״ט "${target.code}" הוסר מהרשימה.`, 'info');
};

window.resetAdminColorSkusToDefault = function() {
    if (!confirm('האם לשחזר את כל מק״טי הצבעים לברירת המחדל (A40, A50/A70, A01, A60, V60 וכו׳)?')) return;
    saveColorSkusMeta(DEFAULT_KLIL_PRICE_ITEMS_META);
    recordAdminAuditLog('↺ איפוס מק״טי צבעים', 'ברירת מחדל', 'שוחזרו מק״טי ברירת המחדל', 'price');
    refreshAllColorSkuDependentUIs();
    showToast('✅ מק״טי הצבעים שוחזרו לברירת המחדל.', 'success');
};

const DEFAULT_IMPORTED_CUSTOMERS = [{"id": 1007, "username": "0544599421", "businessName": "Do-Deck דודק", "contactName": "דודי", "companyId": "028612307", "phone": "0544599421", "email": "", "deliveryLocation": "יחזקאל 24, חולון", "accountKey": "90729", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90729)"}, {"id": 1008, "username": "0505846711", "businessName": "Vital חיפוי מבנים", "contactName": "ויטלי", "companyId": "311965685", "phone": "0505846711", "email": "", "deliveryLocation": "פריז 2, שדרות", "accountKey": "100419", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100419)"}, {"id": 1009, "username": "0547870964", "businessName": "א.א. פרגולות  בע\"מ", "contactName": "אבי", "companyId": "516493541", "phone": "0547870964", "email": "", "deliveryLocation": "אהבת אדם 73, כפר יונה", "accountKey": "100420", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100420)"}, {"id": 1010, "username": "0524448410", "businessName": "א.י.א תעשיות אלומיניום", "contactName": "א י א תעשיות אלומיניום", "companyId": "37726882", "phone": "0524448410", "email": "", "deliveryLocation": "יהושע בן חנניה 75, רחובות", "accountKey": "100445", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100445)"}, {"id": 1011, "username": "0524070559", "businessName": "א.נ אלומיניום", "contactName": "מיכאל", "companyId": "320505514", "phone": "0524070559", "email": "", "deliveryLocation": "הבנאי 7, אשקלון", "accountKey": "100453", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100453)"}, {"id": 1012, "username": "0546791418", "businessName": "א.ש השקעות ואחזקה", "contactName": "שגיב", "companyId": "37567799", "phone": "0546791418", "email": "", "deliveryLocation": "מושב בית יוסף 57, נהריה", "accountKey": "100451", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100451)"}, {"id": 1013, "username": "0538306888", "businessName": "אביב ארט פרגולות עץ ואלומיניום", "contactName": "משה", "companyId": "200933471", "phone": "0538306888", "email": "", "deliveryLocation": "הרב קוק 70, נתניה", "accountKey": "100442", "sortCode": "108", "prices": {"A40": 23, "A50_A70": 24, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100442)"}, {"id": 1014, "username": "0535308323", "businessName": "אבישי א.א אלומיניום", "contactName": "אבישי", "companyId": "303078729", "phone": "0535308323", "email": "", "deliveryLocation": "פריז 2, שדרות", "accountKey": "100434", "sortCode": "108", "prices": {"A40": 23, "A50_A70": 24, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 22, "BA40": 30, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100434)"}, {"id": 1015, "username": "0539261545", "businessName": "אדם אלומיניום ושיפוצים", "contactName": "אדם אלומיניום", "companyId": "326322013", "phone": "0539261545", "email": "", "deliveryLocation": "שכונה 8 בית  79 לקיה", "accountKey": "100452", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100452)"}, {"id": 1016, "username": "0525929229", "businessName": "איי ג'יי אלומיניום", "contactName": "יגאל", "companyId": "320917834", "phone": "0525929229", "email": "", "deliveryLocation": "ראשון לציון", "accountKey": "104561", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 104561)"}, {"id": 1017, "username": "048773566", "businessName": "אלום בלגי אומן", "contactName": "אלום בלגי אומן", "companyId": "011091378", "phone": "048773566", "email": "", "deliveryLocation": "שד' ההסתדרות 12, קריית ים", "accountKey": "126", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 126)"}, {"id": 1018, "username": "039563605", "businessName": "אלום ברק", "contactName": "אלום ברק", "companyId": "27348853", "phone": "039563605", "email": "", "deliveryLocation": "רח' אחד העם 19, ראשון לציון", "accountKey": "2420", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 2420)"}, {"id": 1019, "username": "0507640053", "businessName": "אלום גולן", "contactName": "אלום גולן", "companyId": "056257546", "phone": "0507640053", "email": "", "deliveryLocation": "רח' חטיבת גולני 8, חיפה", "accountKey": "1128", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 1128)"}, {"id": 1020, "username": "cust_100524", "businessName": "אלום חיים", "contactName": "אלום חיים", "companyId": "016516940", "phone": "", "email": "", "deliveryLocation": "הכישור 19, אשקלון", "accountKey": "100524", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["טלפון", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100524)"}, {"id": 1021, "username": "048715633", "businessName": "אלום מרקוס", "contactName": "אלום מרקוס", "companyId": "055407217", "phone": "048715633", "email": "", "deliveryLocation": "0, 0", "accountKey": "141", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 141)"}, {"id": 1022, "username": "0525515082", "businessName": "אלומות תעשיות אלומיניום בע\"מ", "contactName": "איב", "companyId": "516691342", "phone": "0525515082", "email": "", "deliveryLocation": "הצורף 11, א.ת דרומי אשקלון", "accountKey": "104500", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25.2, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 104500)"}, {"id": 1023, "username": "046196690", "businessName": "אלומינה פרגולות וחיפויים בע\"מ", "contactName": "אלומינה", "companyId": "515377000", "phone": "046196690", "email": "", "deliveryLocation": "רחוב היהלום 99, א.ת. קדמת הגליל", "accountKey": "100394", "sortCode": "108", "prices": {"A40": 23.8, "A50_A70": 24.8, "A01": 20.3, "A60": 35, "V60": 25.5, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 18.5, "BA00": 22, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100394)"}, {"id": 1024, "username": "0549791391", "businessName": "אלומיניום פלוס פרגולות", "contactName": "בני", "companyId": "046221644", "phone": "0549791391", "email": "", "deliveryLocation": "יהודה הלוי 2, אופקים", "accountKey": "100410", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100410)"}, {"id": 1025, "username": "cust_90737", "businessName": "אלומפרו", "contactName": "אלומפרו", "companyId": "066496951", "phone": "", "email": "", "deliveryLocation": "נחל שורק 15, יקנעם", "accountKey": "90737", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["טלפון", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90737)"}, {"id": 1026, "username": "0508667111", "businessName": "אמידור", "contactName": "אמידור", "companyId": "311529697", "phone": "0508667111", "email": "", "deliveryLocation": "מושב שדה דוד 46, שדרות", "accountKey": "100402", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100402)"}, {"id": 1027, "username": "0523820325", "businessName": "אמינוב סרגי עבודות אלומיניום", "contactName": "סרגי", "companyId": "311805147", "phone": "0523820325", "email": "", "deliveryLocation": "נפתלי פלטין 6, ראל\"צ", "accountKey": "100418", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100418)"}, {"id": 1028, "username": "0585444684", "businessName": "אמינות", "contactName": "ארז", "companyId": "028974442", "phone": "0585444684", "email": "", "deliveryLocation": "הפלדה 13, באר שבע", "accountKey": "100500", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100500)"}, {"id": 1029, "username": "0528909170", "businessName": "אסדור אלומיניום", "contactName": "אסי", "companyId": "312068646", "phone": "0528909170", "email": "", "deliveryLocation": "רומה 41, שדרות", "accountKey": "100510", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100510)"}, {"id": 1030, "username": "0522544844", "businessName": "אפיק מערכות אלומיניום", "contactName": "אפיק", "companyId": "034465807", "phone": "0522544844", "email": "", "deliveryLocation": "אברהם בומה שביט 1, ראשון לציון", "accountKey": "100404", "sortCode": "108", "prices": {"A40": 21.5, "A50_A70": 22.5, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 22, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100404)"}, {"id": 1031, "username": "0542262952", "businessName": "ארז צל הרים", "contactName": "ארז", "companyId": "208379362", "phone": "0542262952", "email": "", "deliveryLocation": "הזית 55, שדה עוזיה", "accountKey": "100496", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100496)"}, {"id": 1032, "username": "0508388844", "businessName": "ארזי הנגב ייזום ובניה בע\"מ", "contactName": "יאיר", "companyId": "513233569", "phone": "0508388844", "email": "", "deliveryLocation": "ארזים 74, נתיבות", "accountKey": "100345", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100345)"}, {"id": 1033, "username": "cust_104562", "businessName": "ארט אוף דיזיין", "contactName": "ארט אוף דיזיין", "companyId": "515773075", "phone": "", "email": "", "deliveryLocation": "אבולעפיה 34, ת\"א", "accountKey": "104562", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["טלפון", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 104562)"}, {"id": 1034, "username": "0504522545", "businessName": "אריאלי פרוייקטים", "contactName": "מתן אריאלי", "companyId": "034663369", "phone": "0504522545", "email": "", "deliveryLocation": "ברקן", "accountKey": "104560", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 104560)"}, {"id": 1035, "username": "0524402524", "businessName": "ב.י נובה עיצוב באלומיניום בע\"מ", "contactName": "בני", "companyId": "515673572", "phone": "0524402524", "email": "", "deliveryLocation": "ז'בוטינסקי 28, באר יעקב", "accountKey": "100535", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100535)"}, {"id": 1036, "username": "0775518231", "businessName": "בארי פרוייקטים", "contactName": "בארי", "companyId": "203614599", "phone": "0775518231", "email": "", "deliveryLocation": "מושב נועם משך 25, נועם", "accountKey": "100509", "sortCode": "108", "prices": {"A40": 23.8, "A50_A70": 24.8, "A01": 19.5, "A60": 33, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19, "BA00": 20, "BA40": 30, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100509)"}, {"id": 1038, "username": "033733265", "businessName": "בודי איי אלומיניום", "contactName": "רינת", "companyId": "516236486", "phone": "033733265", "email": "", "deliveryLocation": "אברהם בומה 3, מתחם לב שורק אלום 38, ראשל\"צ", "accountKey": "100444", "sortCode": "108", "prices": {"A40": 23.6, "A50_A70": 23.8, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.5, "BA00": 22, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100444)"}, {"id": 1039, "username": "0547780000", "businessName": "בוחבוט מארק", "contactName": "בוחבוט מארק", "companyId": "025657628", "phone": "0547780000", "email": "", "deliveryLocation": "פארן 2, יבנה", "accountKey": "90719", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90719)"}, {"id": 1040, "username": "cust_100531", "businessName": "בינום הנדסה ופיתוח בע\"מ", "contactName": "בינום הנדסה", "companyId": "511763765", "phone": "", "email": "", "deliveryLocation": "דרך בגין 53, ת\"א", "accountKey": "100531", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["טלפון", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100531)"}, {"id": 1041, "username": "0537771010", "businessName": "בס\"ד עבודות אלומיניום", "contactName": "בסד", "companyId": "38754800", "phone": "0537771010", "email": "", "deliveryLocation": "החרושת 72, קריית ביאליק", "accountKey": "100435", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100435)"}, {"id": 1042, "username": "046339422", "businessName": "ג.נוימן מקצוענים בעץ בע\"מ", "contactName": "נוימן", "companyId": "511499600", "phone": "046339422", "email": "", "deliveryLocation": "נר הלילה 3, קיסריה", "accountKey": "100492", "sortCode": "108", "prices": {"A40": 22.8, "A50_A70": 22.8, "A01": 20.3, "A60": 34, "V60": 27, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 18.5, "BA00": 20, "BA40": 28, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100492)"}, {"id": 1043, "username": "086645130", "businessName": "גולדור א.ד בע\"מ(1992)", "contactName": "גולדור", "companyId": "511643488", "phone": "086645130", "email": "", "deliveryLocation": "הבדיל 41, באר שבע", "accountKey": "100482", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100482)"}, {"id": 1044, "username": "0547414012", "businessName": "גרנדטק בע\"מ", "contactName": "בן", "companyId": "517021051", "phone": "0547414012", "email": "", "deliveryLocation": "ברור חיל", "accountKey": "100430", "sortCode": "108", "prices": {"A40": 23, "A50_A70": 24, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 22, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100430)"}, {"id": 1045, "username": "0542202055", "businessName": "ד.ה פתרונות (orax)", "contactName": "דניאל", "companyId": "309964815", "phone": "0542202055", "email": "", "deliveryLocation": "מיה רייסר 101, לוד", "accountKey": "100485", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 33, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19, "BA00": 24, "BA40": 30, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100485)"}, {"id": 1046, "username": "0544711161", "businessName": "ד.נ פרגולות אלומיניום בע\"מ", "contactName": "דביר", "companyId": "516980638", "phone": "0544711161", "email": "", "deliveryLocation": "", "accountKey": "100426", "sortCode": "108", "prices": {"A40": 22, "A50_A70": 23, "A01": 19.5, "A60": 33, "V60": 27, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 18.5, "BA00": 22, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["כתובת", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100426)"}, {"id": 1047, "username": "0505338166", "businessName": "דאבלגייט בע\"מ", "contactName": "דאבלגייט", "companyId": "515592954", "phone": "0505338166", "email": "", "deliveryLocation": "העמל 9, קריית מלאכי", "accountKey": "100516", "sortCode": "108", "prices": {"A40": 23.8, "A50_A70": 23.8, "A01": 20.3, "A60": 34, "V60": 27, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 22, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100516)"}, {"id": 1048, "username": "046224334", "businessName": "דבי אלומיניום בע\"מ", "contactName": "דבי אלומיניום", "companyId": "511344426", "phone": "046224334", "email": "", "deliveryLocation": "צבי הנחל 24, פארק תעשיות עמק חפר", "accountKey": "100490", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100490)"}, {"id": 1049, "username": "0522439619", "businessName": "דור אלומיניום בע\"מ", "contactName": "דור אלומיניום", "companyId": "512999707", "phone": "0522439619", "email": "", "deliveryLocation": "משה בקר 32, א.ת הישן", "accountKey": "100504", "sortCode": "108", "prices": {"A40": 23, "A50_A70": 23, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100504)"}, {"id": 1050, "username": "0546730007", "businessName": "דוריוס", "contactName": "יוסי בן דוד", "companyId": "056085483", "phone": "0546730007", "email": "", "deliveryLocation": "המגל משק 45, מושב מנוחה", "accountKey": "100525", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100525)"}, {"id": 1051, "username": "0502007105", "businessName": "דלתות שובל", "contactName": "מינימל", "companyId": "039231568", "phone": "0502007105", "email": "", "deliveryLocation": "הכשרת הישוב 3, באר שבע", "accountKey": "100393", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100393)"}, {"id": 1052, "username": "0538073936", "businessName": "דניאל הוכגלרנטר", "contactName": "דניאל", "companyId": "346221450", "phone": "0538073936", "email": "", "deliveryLocation": "השל\"ה 10, תל אביב", "accountKey": "100527", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100527)"}, {"id": 1053, "username": "0509953054", "businessName": "דקמן יזמות בע\"מ", "contactName": "הדר מנהלת משרד", "companyId": "516461910", "phone": "0509953054", "email": "", "deliveryLocation": "החשמל 2, קדימה", "accountKey": "100268", "sortCode": "108", "prices": {"A40": 22.8, "A50_A70": 23.8, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 30, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100268)"}, {"id": 1054, "username": "cust_100450", "businessName": "ה. זוהר מערכות אלומיניום בע\"מ", "contactName": "זוהר מערכות", "companyId": "516538097", "phone": "", "email": "", "deliveryLocation": "שדרות", "accountKey": "100450", "sortCode": "108", "prices": {"A40": 22.8, "A50_A70": 23.8, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 22, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["טלפון", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100450)"}, {"id": 1055, "username": "0534313859", "businessName": "הגג היפה", "contactName": "סשה", "companyId": "323483677", "phone": "0534313859", "email": "", "deliveryLocation": "שד' דוד המלך 546, אור עקיבא", "accountKey": "100503", "sortCode": "108", "prices": {"A40": 23, "A50_A70": 24, "A01": 19.5, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19, "BA00": 20, "BA40": 30, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100503)"}, {"id": 1056, "username": "0525544641", "businessName": "המסגריה עבודות ברזל בע\"מ", "contactName": "עבודות ברזל", "companyId": "515813095", "phone": "0525544641", "email": "", "deliveryLocation": "שכטרמן 5, נתניה", "accountKey": "100443", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100443)"}, {"id": 1057, "username": "0509717709", "businessName": "המצבעה האלקטרוסטטית", "contactName": "המצבעה", "companyId": "055773790", "phone": "0509717709", "email": "", "deliveryLocation": "באקה אל גרביה", "accountKey": "100406", "sortCode": "108", "prices": {"A40": 22.8, "A50_A70": 23.8, "A01": 20.3, "A60": 24, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 18.8, "BA00": 22, "BA40": 24, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100406)"}, {"id": 1058, "username": "0547846565", "businessName": "זוהר בדשא עבודות ברזל ועץ", "contactName": "זוהר בדשא", "companyId": "028456283", "phone": "0547846565", "email": "", "deliveryLocation": "הגפן 146, קרדן", "accountKey": "90618", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90618)"}, {"id": 1059, "username": "0502708524", "businessName": "חיים כהן", "contactName": "חיים כהן", "companyId": "305542672", "phone": "0502708524", "email": "", "deliveryLocation": "חטיבת כרמלי 34, שדרות", "accountKey": "100415", "sortCode": "108", "prices": {"A40": 23.8, "A50_A70": 24.8, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 22, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100415)"}, {"id": 1060, "username": "0535308323_2", "businessName": "י.א הראל מערכות אלומיניום בע\"מ", "contactName": "הראל", "companyId": "517068672", "phone": "0535308323", "email": "", "deliveryLocation": "פריז 14, שדרות", "accountKey": "100486", "sortCode": "108", "prices": {"A40": 22.8, "A50_A70": 23.8, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 22, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100486)"}, {"id": 1061, "username": "0586668596", "businessName": "י.ג חלונות ופרגולות", "contactName": "י.ג חלונות ופרגולות", "companyId": "207563354", "phone": "0586668596", "email": "", "deliveryLocation": "סילבר אבא הלל 12, לוד", "accountKey": "100515", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100515)"}, {"id": 1062, "username": "0524011004", "businessName": "יוביט בע\"מ", "contactName": "יוביט בע\"מ", "companyId": "516134715", "phone": "0524011004", "email": "", "deliveryLocation": "", "accountKey": "90724", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["כתובת", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90724)"}, {"id": 1063, "username": "0543295440", "businessName": "יוחאי עבודות מסגרות", "contactName": "יוחאי מסגרות", "companyId": "201494218", "phone": "0543295440", "email": "", "deliveryLocation": "תמוז 4, קריית גת", "accountKey": "100397", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 19.5, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19, "BA00": 22, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100397)"}, {"id": 1064, "username": "089464460", "businessName": "יוסי פסח מסגרות כללית", "contactName": "פסח", "companyId": "054574637", "phone": "089464460", "email": "", "deliveryLocation": "משה יתום 28, א.ת רחובות", "accountKey": "90593", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90593)"}, {"id": 1065, "username": "0505988488", "businessName": "יש אלומיניום", "contactName": "יש אלומיניום", "companyId": "025439431", "phone": "0505988488", "email": "", "deliveryLocation": "אוסישקין 7, חולון", "accountKey": "100423", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100423)"}, {"id": 1066, "username": "0509850559", "businessName": "ליברטי שערים", "contactName": "ליברטי שערים", "companyId": "032514754", "phone": "0509850559", "email": "", "deliveryLocation": "הנפח 19, אשדוד", "accountKey": "100484", "sortCode": "108", "prices": {"A40": 23.8, "A50_A70": 24.8, "A01": 19.5, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 18, "BA00": 24, "BA40": 32, "M40": "", "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100484)"}, {"id": 1067, "username": "0549080091", "businessName": "לידור נחמני", "contactName": "לידור נחמני", "companyId": "329181515", "phone": "0549080091", "email": "", "deliveryLocation": "", "accountKey": "90607", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 33, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["כתובת", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90607)"}, {"id": 1068, "username": "089988100", "businessName": "לירי ייצור פנלים מאלומיניום בע\"מ", "contactName": "מריה", "companyId": "516526530", "phone": "089988100", "email": "", "deliveryLocation": "ברור חיל 1", "accountKey": "100405", "sortCode": "108", "prices": {"A40": 22.8, "A50_A70": 23.8, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100405)"}, {"id": 1069, "username": "cust_10407", "businessName": "מ.א.מעקות", "contactName": "מ א מעקות", "companyId": "038042040", "phone": "", "email": "", "deliveryLocation": "אהוד קנמון 16, בת ים", "accountKey": "10407", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["טלפון", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 10407)"}, {"id": 1070, "username": "0526988182", "businessName": "מ.אלומיניום כל הסוגים של האלומיניום", "contactName": "מ אלומיניום", "companyId": "086959905", "phone": "0526988182", "email": "", "deliveryLocation": "ירושלים", "accountKey": "100433", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100433)"}, {"id": 1071, "username": "0557294890", "businessName": "מ.נ.ט גדרות ופרגולות", "contactName": "נתנאל", "companyId": "200877553", "phone": "0557294890", "email": "", "deliveryLocation": "שבעת המינים 57, אחיסמך", "accountKey": "100403", "sortCode": "108", "prices": {"A40": 22.8, "A50_A70": 22.8, "A01": 20.3, "A60": 35, "V60": 27, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100403)"}, {"id": 1072, "username": "089988044", "businessName": "מ.פ רפאל אלומיניום בע\"מ", "contactName": "מ פ רפאל", "companyId": "516963980", "phone": "089988044", "email": "", "deliveryLocation": "העמל 38, גן יבנה", "accountKey": "100497", "sortCode": "108", "prices": {"A40": 22.5, "A50_A70": 22.5, "A01": 20.3, "A60": 35, "V60": 27, "PASS_IMPORT": null, "RAW_IMPORT": 17.5, "A00": 18.5, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100497)"}, {"id": 1073, "username": "0506872715", "businessName": "מאי לי דור", "contactName": "ניצה", "companyId": "031940869", "phone": "0506872715", "email": "", "deliveryLocation": "האופה 7, אשקלון", "accountKey": "100407", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100407)"}, {"id": 1074, "username": "0527900947", "businessName": "מבט לחלון בע\"מ", "contactName": "גנדי", "companyId": "515871317", "phone": "0527900947", "email": "", "deliveryLocation": "שפרעם", "accountKey": "100427", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100427)"}, {"id": 1075, "username": "0544653191", "businessName": "מגן אלומיניום", "contactName": "חזי", "companyId": "203702345", "phone": "0544653191", "email": "", "deliveryLocation": "מושב גליה", "accountKey": "90755", "sortCode": "108", "prices": {"A40": 23.8, "A50_A70": 24.8, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90755)"}, {"id": 1076, "username": "cust_90728", "businessName": "מוטי עבודות אלומיניום", "contactName": "עבודות אלומיניום", "companyId": "031211469", "phone": "", "email": "", "deliveryLocation": "העבודה 38, אשדוד", "accountKey": "90728", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["טלפון", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90728)"}, {"id": 1077, "username": "0506917512", "businessName": "מוטי שערים", "contactName": "מוטי שערים", "companyId": "039976527", "phone": "0506917512", "email": "", "deliveryLocation": "דן, מושב ישרש", "accountKey": "100440", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100440)"}, {"id": 1078, "username": "1700505345", "businessName": "מטאדור שער-התחלה בע\"מ", "contactName": "מטאדור", "companyId": "514649565", "phone": "1700505345", "email": "", "deliveryLocation": "כסלו 7, קריית גת", "accountKey": "100266", "sortCode": "108", "prices": {"A40": 23.8, "A50_A70": 24.8, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": 18.5, "A00": 19, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100266)"}, {"id": 1079, "username": "0559128080", "businessName": "מנחם מנדל רוזנברג", "contactName": "מנחם", "companyId": "322881442", "phone": "0559128080", "email": "", "deliveryLocation": "הבעל שם טוב 6, קריית מלאכי", "accountKey": "90733", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90733)"}, {"id": 1080, "username": "0546146226", "businessName": "מסגריית העמק", "contactName": "נתאנל", "companyId": "203782123", "phone": "0546146226", "email": "", "deliveryLocation": "החלאי 16, מושב מנחמיה", "accountKey": "90716", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90716)"}, {"id": 1081, "username": "0505297514", "businessName": "מסגריית רמי", "contactName": "רמי", "companyId": "59617548", "phone": "0505297514", "email": "", "deliveryLocation": "ישוב דליית אל כרמל", "accountKey": "100498", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100498)"}, {"id": 1082, "username": "0547456056", "businessName": "מסגרית חי נתיבות", "contactName": "יוסף", "companyId": "055431605", "phone": "0547456056", "email": "", "deliveryLocation": "", "accountKey": "90708", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["כתובת", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90708)"}, {"id": 1083, "username": "0529433453", "businessName": "מרום תקשורת בע\"מ", "contactName": "ליאור", "companyId": "512129362", "phone": "0529433453", "email": "", "deliveryLocation": "הנצח 8, רמת השרון", "accountKey": "90732", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90732)"}, {"id": 1084, "username": "cust_122102", "businessName": "מתכת מלכה", "contactName": "מתכת מלכה", "companyId": "026890541", "phone": "", "email": "", "deliveryLocation": "", "accountKey": "122102", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["טלפון", "כתובת", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 122102)"}, {"id": 1085, "username": "088670270", "businessName": "נ.בונדר סנטר בע\"מ", "contactName": "בונדר", "companyId": "513938258", "phone": "088670270", "email": "", "deliveryLocation": "א.ת כנות", "accountKey": "100489", "sortCode": "108", "prices": {"A40": 23, "A50_A70": 23, "A01": 19.5, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 30, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100489)"}, {"id": 1086, "username": "cust_90621", "businessName": "נועם רוטנשטרייך", "contactName": "נועם רוטנשטרייך", "companyId": "205575582", "phone": "", "email": "", "deliveryLocation": "פנחס החוצב 19, באר שבע", "accountKey": "90621", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["טלפון", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90621)"}, {"id": 1087, "username": "0504844887", "businessName": "נופים ירוקים", "contactName": "נופים ירוקים", "companyId": "208782342", "phone": "0504844887", "email": "", "deliveryLocation": "השופט חיים כהן 8, ירושלים", "accountKey": "100413", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100413)"}, {"id": 1088, "username": "089726716", "businessName": "נוריאל רשתות", "contactName": "נוריאל", "companyId": "027334333", "phone": "089726716", "email": "", "deliveryLocation": "ת.ד.104, מבוא חורון", "accountKey": "2477", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 2477)"}, {"id": 1089, "username": "0544547402", "businessName": "ניצוצי פז פרופילים ומתחות בע\"מ", "contactName": "אריק", "companyId": "515606630", "phone": "0544547402", "email": "", "deliveryLocation": "משה בקר 18, ראשל\"צ", "accountKey": "100414", "sortCode": "108", "prices": {"A40": 23, "A50_A70": 23, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100414)"}, {"id": 1090, "username": "049561418", "businessName": "ס.נ.ה הנדסה בע\"מ", "contactName": "סנה הנדסה", "companyId": "513111872", "phone": "049561418", "email": "", "deliveryLocation": "אבו סנאן", "accountKey": "100479", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100479)"}, {"id": 1091, "username": "0544942065", "businessName": "סופר שערים", "contactName": "סופר שערים", "companyId": "317134153", "phone": "0544942065", "email": "", "deliveryLocation": "האומן 21, נתיבות", "accountKey": "100513", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100513)"}, {"id": 1092, "username": "0544960003", "businessName": "סטילדקו בע\"מ", "contactName": "חיים", "companyId": "513378141", "phone": "0544960003", "email": "", "deliveryLocation": "מבנה 200 א. תעשייה שח\"ק", "accountKey": "90713", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90713)"}, {"id": 1093, "username": "cust_100398", "businessName": "סיאל יניב שוקרון", "contactName": "סיאל", "companyId": "034856963", "phone": "", "email": "", "deliveryLocation": "פרופ' הרשקו אבנר 4, רחובות", "accountKey": "100398", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["טלפון", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100398)"}, {"id": 1094, "username": "089153404", "businessName": "סנפיר יציקות אלומיניום בע\"מ", "contactName": "סנפיר", "companyId": "512219965", "phone": "089153404", "email": "", "deliveryLocation": "ד.נ. שמשון  ת.ד.397, א.ת. מבוא חורון", "accountKey": "1947", "sortCode": "108", "prices": {"A40": 23.8, "A50_A70": 24.8, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 18.5, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 1947)"}, {"id": 1095, "username": "0547002213", "businessName": "עולם המכירות", "contactName": "עולם המכירות", "companyId": "200767002", "phone": "0547002213", "email": "", "deliveryLocation": "עיליה רמז 9, עפולה", "accountKey": "90703", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90703)"}, {"id": 1096, "username": "0509140779", "businessName": "עידן אלומיניום", "contactName": "קארין", "companyId": "028626422", "phone": "0509140779", "email": "", "deliveryLocation": "א.ת חדש מגדל עמק", "accountKey": "1232", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 1232)"}, {"id": 1097, "username": "088585823", "businessName": "עילית אלומיניום בע\"מ", "contactName": "כרמית", "companyId": "515345478", "phone": "088585823", "email": "", "deliveryLocation": "תנובה 59, א.ת באר טוביה", "accountKey": "100399", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100399)"}, {"id": 1098, "username": "0509897975", "businessName": "פאר סוככים ופרגולות", "contactName": "פאר", "companyId": "203108493", "phone": "0509897975", "email": "", "deliveryLocation": "הגפן 16, זרחיה", "accountKey": "100424", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100424)"}, {"id": 1099, "username": "0585555955", "businessName": "פלא מערכות אלומיניום", "contactName": "פלא", "companyId": "558500559", "phone": "0585555955", "email": "", "deliveryLocation": "איזמל 6, נס ציונה", "accountKey": "100422", "sortCode": "108", "prices": {"A40": 21.5, "A50_A70": 21.5, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100422)"}, {"id": 1100, "username": "086311828", "businessName": "פנדה תעשיות אלומיניום בע\"מ", "contactName": "פנדה", "companyId": "515151140", "phone": "086311828", "email": "", "deliveryLocation": "חוצות היוצר 25, אשקלון", "accountKey": "20122", "sortCode": "108", "prices": {"A40": 22, "A50_A70": 22, "A01": 19, "A60": 31, "V60": 25.5, "PASS_IMPORT": 17.5, "RAW_IMPORT": null, "A00": 18, "BA00": 21, "BA40": 26, "M40": 300, "MT40": 180}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 20122)"}, {"id": 1101, "username": "cust_100508", "businessName": "צל הנדסה", "contactName": "צל הנדסה", "companyId": "", "phone": "", "email": "", "deliveryLocation": "", "accountKey": "100508", "sortCode": "", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 210}, "missingFields": ["טלפון", "ח.פ/ת.ז", "כתובת", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100508)"}, {"id": 1102, "username": "0526891502", "businessName": "פרגולות ויצמן בע\"מ", "contactName": "ויצמן", "companyId": "517187332", "phone": "0526891502", "email": "", "deliveryLocation": "דרך היוגב 24, מושב סגולה", "accountKey": "100455", "sortCode": "108", "prices": {"A40": 23, "A50_A70": 24, "A01": 19.8, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19, "BA00": 20, "BA40": 28, "M40": 340, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100455)"}, {"id": 1103, "username": "0543087201", "businessName": "פתרונות אלומיניום SA", "contactName": "SA", "companyId": "302645635", "phone": "0543087201", "email": "", "deliveryLocation": "הגפן 75, שדיה עוזיה", "accountKey": "100494", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 20, "BA00": 23, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100494)"}, {"id": 1104, "username": "0526302563", "businessName": "צל פור יו", "contactName": "צל פו יו", "companyId": "209132356", "phone": "0526302563", "email": "", "deliveryLocation": "בן גוריון 83, ר\"ג", "accountKey": "100437", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100437)"}, {"id": 1105, "username": "cust_100478", "businessName": "צללה פרגולות מרחפות בע\"מ", "contactName": "צללה", "companyId": "515886760", "phone": "", "email": "", "deliveryLocation": "הפועלים 2, ב\"ש", "accountKey": "100478", "sortCode": "108", "prices": {"A40": 23.8, "A50_A70": 23.8, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["טלפון", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100478)"}, {"id": 1106, "username": "0503058910", "businessName": "קבוצת Y.B.O", "contactName": "יעקוב", "companyId": "037710126", "phone": "0503058910", "email": "", "deliveryLocation": "שיבת ציון 4, קריית עקרון", "accountKey": "90625", "sortCode": "108", "prices": {"A40": 23.8, "A50_A70": 23.8, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": "-", "A00": 19.8, "BA00": 22, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90625)"}, {"id": 1107, "username": "cust_100449", "businessName": "קבוצת ארי קינן ניהול פרוייקטים בע\"מ", "contactName": "קינו", "companyId": "516540176", "phone": "", "email": "", "deliveryLocation": "מבוא סיוון 10, קריית גת", "accountKey": "100449", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["טלפון", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100449)"}, {"id": 1108, "username": "0504887715", "businessName": "קבוצת הראל טופדור בע\"מ", "contactName": "פרח", "companyId": "516871043", "phone": "0504887715", "email": "", "deliveryLocation": "", "accountKey": "100446", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["כתובת", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100446)"}, {"id": 1109, "username": "0545555712", "businessName": "קבוצת חגי בע\"מ", "contactName": "שי", "companyId": "515803542", "phone": "0545555712", "email": "", "deliveryLocation": "לפיד 11, פ\"ת", "accountKey": "100431", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100431)"}, {"id": 1110, "username": "0542244931", "businessName": "קבוצת סייביס בע\"מ", "contactName": "הלל", "companyId": "516068772", "phone": "0542244931", "email": "", "deliveryLocation": "דרך הארגמן 9, יקנעם עלית", "accountKey": "100493", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 18.9, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100493)"}, {"id": 1111, "username": "cust_100454", "businessName": "קורן אלומיניום", "contactName": "קורן", "companyId": "24801228", "phone": "", "email": "", "deliveryLocation": "הזית 72, צרופה", "accountKey": "100454", "sortCode": "108", "prices": {"A40": 22.8, "A50_A70": 23.8, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 18.9, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["טלפון", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100454)"}, {"id": 1112, "username": "0507917184", "businessName": "קינג דור יצירות אלומיניום בע\"מ", "contactName": "קינג דור", "companyId": "516763893", "phone": "0507917184", "email": "", "deliveryLocation": "מבצע חירם 27, קריית גת", "accountKey": "100439", "sortCode": "108", "prices": {"A40": 23, "A50_A70": 24, "A01": 19.5, "A60": 32, "V60": 26, "PASS_IMPORT": null, "RAW_IMPORT": 18.5, "A00": 19, "BA00": 24, "BA40": 32, "M40": 300, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100439)"}, {"id": 1113, "username": "cust_90745", "businessName": "רביב -ים בע\"מ", "contactName": "רביב", "companyId": "515948644", "phone": "", "email": "", "deliveryLocation": "", "accountKey": "90745", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["טלפון", "כתובת", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90745)"}, {"id": 1114, "username": "048726311", "businessName": "רביד התקנות בע\"מ", "contactName": "רביד", "companyId": "512982950", "phone": "048726311", "email": "", "deliveryLocation": "ת.ד 111, קריית אתא", "accountKey": "1394", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 1394)"}, {"id": 1115, "username": "086553755", "businessName": "רהאל \"נ.ש.א\" בע\"מ", "contactName": "ראהל", "companyId": "514831569", "phone": "086553755", "email": "", "deliveryLocation": "הגורן 6, עומר", "accountKey": "100477", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100477)"}, {"id": 1116, "username": "0509555956", "businessName": "שובל אלומיניום", "contactName": "ניסים", "companyId": "516731361", "phone": "0509555956", "email": "", "deliveryLocation": "אשלגן 4, קריית גת", "accountKey": "100411", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100411)"}, {"id": 1117, "username": "0508184008", "businessName": "שילוב -יזמות עסקית וחברתית בע\"מ", "contactName": "שילוב", "companyId": "514681204", "phone": "0508184008", "email": "", "deliveryLocation": "", "accountKey": "90592", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["כתובת", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90592)"}, {"id": 1118, "username": "0502824408", "businessName": "שלוש חשמל", "contactName": "שירן", "companyId": "300251857", "phone": "0502824408", "email": "", "deliveryLocation": "האילנות 86, רמלה", "accountKey": "100480", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100480)"}, {"id": 1119, "username": "0508428454", "businessName": "שמעון אייל", "contactName": "שרבל", "companyId": "059726737", "phone": "0508428454", "email": "", "deliveryLocation": "קידר אחדות 132", "accountKey": "90710", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90710)"}, {"id": 1120, "username": "0542339095", "businessName": "שמרון פרץ פרגולות וגדרות", "contactName": "שרבל", "companyId": "039225305", "phone": "0542339095", "email": "", "deliveryLocation": "הצדפים 22, נצר חזני", "accountKey": "100417", "sortCode": "108", "prices": {"A40": 23.3, "A50_A70": 24.3, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 20, "BA40": 32, "M40": 360, "MT40": 180}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100417)"}, {"id": 1121, "username": "0503002006", "businessName": "שמשון חן", "contactName": "שרבל", "companyId": "039249230", "phone": "0503002006", "email": "", "deliveryLocation": "הדקל 78, תל מונד", "accountKey": "100481", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100481)"}, {"id": 1122, "username": "0548123112", "businessName": "שערי השרון", "contactName": "שרבל", "companyId": "036733004", "phone": "0548123112", "email": "", "deliveryLocation": "רמת הגולן 16, ראש העיין", "accountKey": "100483", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100483)"}, {"id": 1123, "username": "cust_1186", "businessName": "שרבל הלוו", "contactName": "שרבל", "companyId": "59963934", "phone": "", "email": "", "deliveryLocation": "עוספיה", "accountKey": "1186", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["טלפון", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 1186)"}, {"id": 1124, "username": "0542800350", "businessName": "תמר מערכות הצללה בע\"מ", "contactName": "חנן", "companyId": "517152062", "phone": "0542800350", "email": "", "deliveryLocation": "משק 11, מושב קוממיות", "accountKey": "100491", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100491)"}, {"id": 1125, "username": "089408049", "businessName": "תריסי עובדה", "contactName": "עובדה", "companyId": "59202713", "phone": "089408049", "email": "", "deliveryLocation": "המזמרה 13 (פאור סנטר), נס ציונה", "accountKey": "1022", "sortCode": "108", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 1022)"}, {"id": 1126, "username": "0525607090", "businessName": "דורון שני-בנייה קלה", "contactName": "דורון", "companyId": "", "phone": "0525607090", "email": "", "deliveryLocation": "", "accountKey": "1443", "sortCode": "", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["ח.פ/ת.ז", "כתובת", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 1443)"}, {"id": 1127, "username": "0503909940", "businessName": "אחיה חגג", "contactName": "אחיה", "companyId": "", "phone": "0503909940", "email": "", "deliveryLocation": "אופירה נבון 2, אשקלון", "accountKey": "90796", "sortCode": "", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["ח.פ/ת.ז", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90796)"}, {"id": 1128, "username": "0522142076", "businessName": "אן אס פאנל", "contactName": "פאנל", "companyId": "", "phone": "0522142076", "email": "", "deliveryLocation": "מבוא חורון", "accountKey": "20211", "sortCode": "", "prices": {"A40": 22.3, "A50_A70": 22.3, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 18.3, "BA00": 20, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["ח.פ/ת.ז", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 20211)"}, {"id": 1129, "username": "cust_100521", "businessName": "אופאל", "contactName": "אופאל", "companyId": "", "phone": "", "email": "", "deliveryLocation": "טבריה", "accountKey": "100521", "sortCode": "", "prices": {"A40": 23, "A50_A70": 23, "A01": 19.5, "A60": 32, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19, "BA00": 24, "BA40": 32, "M40": 340, "MT40": 180}, "missingFields": ["טלפון", "ח.פ/ת.ז", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100521)"}, {"id": 1130, "username": "cust_90792", "businessName": "פרימיום", "contactName": "פרימיום", "companyId": "", "phone": "", "email": "", "deliveryLocation": "ראשון", "accountKey": "90792", "sortCode": "", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["טלפון", "ח.פ/ת.ז", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90792)"}, {"id": 1131, "username": "548060968", "businessName": "זוזו אנרגייה וקידוחים-עווד", "contactName": "אנרגיה", "companyId": "", "phone": "548060968", "email": "", "deliveryLocation": "", "accountKey": "90720", "sortCode": "", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["ח.פ/ת.ז", "כתובת", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90720)"}, {"id": 1132, "username": "cust_100526", "businessName": "רשת הגנה בע\"מ", "contactName": "רשת הגנה", "companyId": "", "phone": "", "email": "", "deliveryLocation": "ראשון לציון", "accountKey": "100526", "sortCode": "", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["טלפון", "ח.פ/ת.ז", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100526)"}, {"id": 1133, "username": "cust_90815", "businessName": "יהונתן מצליח", "contactName": "מצליח", "companyId": "", "phone": "", "email": "", "deliveryLocation": "כפר קאסם", "accountKey": "90815", "sortCode": "", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["טלפון", "ח.פ/ת.ז", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90815)"}, {"id": 1134, "username": "0549202868", "businessName": "צחי דדון מלאכי", "contactName": "מלאכי", "companyId": "", "phone": "0549202868", "email": "", "deliveryLocation": "הבדיל 28/11, באר שבע", "accountKey": "100281", "sortCode": "", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 34, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 24, "BA40": 32, "M40": 360, "MT40": 210}, "missingFields": ["ח.פ/ת.ז", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100281)"}, {"id": 1135, "username": "0502022244", "businessName": "עצים איתן טל בע\"מ", "contactName": "עצים", "companyId": "", "phone": "0502022244", "email": "", "deliveryLocation": "המעלית 3 קדימה, קדימה", "accountKey": "90714", "sortCode": "", "prices": {"A40": 23.8, "A50_A70": 24.8, "A01": 20.3, "A60": 32, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 22, "BA40": 30, "M40": 360, "MT40": 210}, "missingFields": ["ח.פ/ת.ז", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90714)"}, {"id": 1136, "username": "cust_10087", "businessName": "י.י פרגולות גן ויופי בע\"מ", "contactName": "גן ויופי", "companyId": "", "phone": "", "email": "", "deliveryLocation": "קריית גת", "accountKey": "10087", "sortCode": "", "prices": {"A40": 22, "A50_A70": 23, "A01": 19.5, "A60": 33, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 18.5, "BA00": 20, "BA40": 25, "M40": 360, "MT40": 210}, "missingFields": ["טלפון", "ח.פ/ת.ז", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 10087)"}, {"id": 1137, "username": "0543087201_2", "businessName": "שגיב DS אלומיניום", "contactName": "שגיב", "companyId": "", "phone": "0543087201", "email": "", "deliveryLocation": "שדה עוזיה", "accountKey": "100494", "sortCode": "", "prices": {"A40": 23, "A50_A70": 24, "A01": 20.3, "A60": 33, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 20, "BA00": 23, "BA40": 30, "M40": 360, "MT40": 210}, "missingFields": ["ח.פ/ת.ז", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 100494)"}, {"id": 1138, "username": "0542305000", "businessName": "א.ים ארץ ומלואה נדלן בעמ", "contactName": "מאיר", "companyId": "", "phone": "0542305000", "email": "", "deliveryLocation": "סמילנסקי 36, באר שבע", "accountKey": "90843", "sortCode": "", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 33, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.5, "BA00": 24, "BA40": 30, "M40": 360, "MT40": 210}, "missingFields": ["ח.פ/ת.ז", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90843)"}, {"id": 1139, "username": "0507993799", "businessName": "א.א.ע עבודות אלומיניום צחי סופר", "contactName": "סופר", "companyId": "", "phone": "0507993799", "email": "", "deliveryLocation": "שושנה דאמרי, חולון", "accountKey": "90841", "sortCode": "", "prices": {"A40": 24, "A50_A70": 25, "A01": 20.3, "A60": 33, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.5, "BA00": 23, "BA40": 30, "M40": 360, "MT40": 210}, "missingFields": ["ח.פ/ת.ז", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90841)"}, {"id": 1140, "username": "cust_2594", "businessName": "אופק מעקות שדרות", "contactName": "אופק", "companyId": "", "phone": "", "email": "", "deliveryLocation": "שדרות", "accountKey": "2594", "sortCode": "", "prices": {"A40": 22, "A50_A70": 23, "A01": 19, "A60": 33, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19, "BA00": 23, "BA40": 30, "M40": 300, "MT40": 210}, "missingFields": ["טלפון", "ח.פ/ת.ז", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 2594)"}, {"id": 1141, "username": "0547637353", "businessName": "דוקה בע\"מ", "contactName": "דוקה", "companyId": "", "phone": "0547637353", "email": "", "deliveryLocation": "", "accountKey": "90211", "sortCode": "", "prices": {"A40": 24, "A50_A70": 25, "A01": 19.5, "A60": 33, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 23, "BA40": 30, "M40": 360, "MT40": 210}, "missingFields": ["ח.פ/ת.ז", "כתובת", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90211)"}, {"id": 1142, "username": "0504093223", "businessName": "ש כהן מחסן ברזל", "contactName": "כהן", "companyId": "", "phone": "0504093223", "email": "", "deliveryLocation": "עמית, רחובות", "accountKey": "90876", "sortCode": "", "prices": {"A40": 24, "A50_A70": 25, "A01": 19.5, "A60": 33, "V60": 28, "PASS_IMPORT": null, "RAW_IMPORT": null, "A00": 19.8, "BA00": 23, "BA40": 30, "M40": 360, "MT40": 210}, "missingFields": ["ח.פ/ת.ז", "אימייל"], "approved": true, "active": true, "registeredAt": "26/11/2026", "notes": "יובא מקובץ בקרת מחירים (מפתח: 90876)"}];


function normalizePhoneNoHyphen(val) {
    const s = String(val || '').trim();
    if (/^\d/.test(s)) {
        return s.replace(/[-\s]+/g, '');
    }
    return s;
}
window.normalizePhoneNoHyphen = normalizePhoneNoHyphen;

function copyCustomerCredentialsForWhatsApp(custId) {
    loadCustomersData();
    const c = customersList.find(x => String(x.id) === String(custId));
    if (!c) return;
    const cleanUser = normalizePhoneNoHyphen(c.username || '');
    const greetingName = c.contactName || c.businessName || '';
    const msgText = [
        `שלום ${greetingName},`,
        `פרטי הכניסה שלך למערכת הזמנות קליל גולן:`,
        `🔗 קישור לאתר: ${SITE_PUBLIC_URL}`,
        `👤 שם משתמש: ${cleanUser}`,
        `🔑 סיסמה: ${c.password || ''}`
    ].join(String.fromCharCode(10));

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(msgText).then(() => {
            showToast(`📋 פרטי הכניסה של "${c.businessName}" הועתקו! ניתן להדביק בוואטסאפ.`, 'success');
        }).catch(() => {
            fallbackCopyText(msgText, c.businessName);
        });
    } else {
        fallbackCopyText(msgText, c.businessName);
    }
}
function fallbackCopyText(txt, bizName) {
    try {
        const ta = document.createElement('textarea');
        ta.value = txt;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        showToast(`📋 פרטי הכניסה של "${bizName}" הועתקו! ניתן להדביק בוואטסאפ.`, 'success');
    } catch (e) {
        showToast('לא ניתן להעתיק אוטומטית בדפדפן זה.', 'error');
    }
}
window.copyCustomerCredentialsForWhatsApp = copyCustomerCredentialsForWhatsApp;

let _savedAdminImpersonator = null;
let _isImpersonatingInSeparateTab = false;

window.activateImpersonatedCustomerInCurrentTab = function(cust) {
    if (!cust) return false;
    _isImpersonatingInSeparateTab = true;
    isAdminAuthenticated = false;
    currentLoggedAdminUser = null;
    document.body.classList.remove('admin-mode');
    currentLoggedCustomer = { ...cust, isAdmin: false, _impersonatedTab: true };
    activePricingCustomerIdOverride = cust.id;
    try {
        safeSetStorage(STORAGE_KEY_CURRENT_CUST_SESSION, JSON.stringify(sanitizeSessionUser(currentLoggedCustomer)), true);
    } catch (e) {}

    const bIn = document.getElementById('businessName');
    const dIn = document.getElementById('deliveryLocation');
    if (bIn) bIn.value = cust.businessName || '';
    if (dIn) dIn.value = cust.deliveryLocation || '';

    const mainApp = document.getElementById('main-app');
    const welcome = document.getElementById('welcome-screen');
    if (mainApp) mainApp.style.display = 'none';
    if (welcome) welcome.style.display = 'flex';

    if (typeof refreshCustomerAuthUI === 'function') refreshCustomerAuthUI();
    if (typeof updateActiveOrderBanner === 'function') updateActiveOrderBanner();
    if (typeof renderCart === 'function') renderCart();

    let impBanner = document.getElementById('adminImpersonationBanner');
    if (!impBanner) {
        impBanner = document.createElement('div');
        impBanner.id = 'adminImpersonationBanner';
        document.body.insertBefore(impBanner, document.body.firstChild);
    }
    impBanner.innerHTML = `
        <div>👁️ <b>תצוגת לקוח בדף נפרד (מטעם המנהל):</b> ${escapeXml(cust.businessName)} <span style="opacity:0.85; font-size:0.84rem;">(${escapeXml(cust.contactName || cust.username)})</span>${window.klilNoPassHtml ? klilNoPassHtml({ id: cust.id }, { plain: true }) : ''}</div>
        <button type="button" onclick="exitAdminImpersonation()" style="background:#f59e0b; color:#0f172a; border:none; padding:6px 14px; border-radius:8px; font-weight:bold; cursor:pointer;">✕ סגור דף לקוח</button>
    `;
    return true;
};

window.adminEnterAsCustomer = function(custId) {
    { const cx = customersList.find(x => String(x.id) === String(custId));
      if (cx && cx.active === false) { showToast('הלקוח לא פעיל. הפוך אותו לפעיל קודם.', 'error'); return; } }
    loadCustomersData();
    const cust = customersList.find(c => String(c.id) === String(custId));
    if (!cust) {
        showToast('הלקוח לא נמצא.', 'error');
        return;
    }
    try {
        const targetUrl = new URL(window.location.href);
        targetUrl.searchParams.delete('manage');
        targetUrl.searchParams.delete('admin');
        targetUrl.searchParams.set('impersonate', String(cust.id));
        const newWin = window.open(targetUrl.toString(), '_blank');
        if (newWin) {
            showToast(`נפתח דף נפרד עבור הלקוח: ${cust.businessName}`, 'success');
            return;
        }
    } catch (e) {}
    showToast('הדפדפן חסם פתיחת דף נפרד. אנא אשר חלונות קופצים (Pop-ups) לאתר זה.', 'error');
};

window.exitAdminImpersonation = function() {
    const impBanner = document.getElementById('adminImpersonationBanner');
    if (impBanner) impBanner.remove();
    _isImpersonatingInSeparateTab = false;
    try {
        safeRemoveStorage(STORAGE_KEY_CURRENT_CUST_SESSION, true);
    } catch (e) {}
    try {
        if (window.opener && !window.opener.closed) {
            window.close();
        }
    } catch (e) {}
    try {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('impersonate');
        cleanUrl.searchParams.set('manage', '1');
        window.location.href = cleanUrl.toString();
    } catch (e) {
        if (typeof openProfileManager === 'function') openProfileManager('customers');
    }
};

const STORAGE_KEY_BASE_PRICE_TEMPLATE = 'klil_golan_base_price_template_v1';
const DEFAULT_KLIL_BASE_PRICES = { A40: 24, A50_A70: 25, A01: 20.3, A60: 34, V60: 28, A00: 19.8, BA00: 24, BA40: 32, M40: 340, MT40: 210 };

window.getBasePriceListTemplate = function() {
    try {
        const raw = safeGetStorage(STORAGE_KEY_BASE_PRICE_TEMPLATE);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') return normalizePriceKeysObj(parsed);
        }
    } catch (e) {}
    return { ...DEFAULT_KLIL_BASE_PRICES };
};

window.saveBasePriceListTemplate = function(pricesObj) {
    const nb = normalizePriceKeysObj(pricesObj || {});
    try {
        safeSetStorage(STORAGE_KEY_BASE_PRICE_TEMPLATE, JSON.stringify(nb));
    } catch (e) {}
    try {
        if (window.KlilColors && typeof window.KlilColors.saveCodes === 'function') window.KlilColors.saveCodes(loadColorSkusMeta().map(x => ({ ...x })), nb);
    } catch (e) {}
};

window.updateAttachBasePriceListBadge = function() {
    const cb = document.getElementById('custFieldAttachBasePriceList');
    const badge = document.getElementById('custAttachBasePriceBadge');
    if (!cb || !badge) return;
    if (cb.checked) {
        badge.textContent = '✅ מחירון בסיס יצורף ללקוח בשמירה';
        badge.style.background = '#dcfce7';
        badge.style.color = '#166534';
        badge.style.borderColor = '#4ade80';
    } else {
        badge.textContent = 'לא צורף';
        badge.style.background = '#fef3c7';
        badge.style.color = '#92400e';
        badge.style.borderColor = '#fcd34d';
    }
};

window.toggleAttachBasePriceListToForm = function(forceCheck = true) {
    const cb = document.getElementById('custFieldAttachBasePriceList');
    if (cb) {
        cb.checked = forceCheck ? true : !cb.checked;
        updateAttachBasePriceListBadge();
        if (typeof custSaveBtnPaint === 'function') custSaveBtnPaint();
        if (cb.checked) {
            showToast('📋 מחירון הבסיס צורף לטופס הלקוח! לחץ על "💾 שמור פרטי לקוח ומחירון" לשמירה.', 'success');
        }
    }
};

window.openBasePriceTemplateModal = function() {
    const tmpl = getBasePriceListTemplate();
    let ov = document.getElementById('basePriceTemplateModalOverlay');
    if (!ov) {
        ov = document.createElement('div');
        ov.id = 'basePriceTemplateModalOverlay';
        ov.style.cssText = 'position:fixed; inset:0; z-index:999999; background:rgba(15,23,42,0.68); display:flex; align-items:center; justify-content:center; padding:14px;';
        ov.addEventListener('click', function(e) { if (e.target === ov) ov.style.display = 'none'; });
        document.body.appendChild(ov);
    }
    ov.innerHTML = `
        <div style="background:#fff; border-radius:14px; width:100%; max-width:580px; max-height:90vh; overflow-y:auto; box-shadow:0 20px 50px rgba(0,0,0,0.35); direction:rtl;">
            <div style="padding:14px 18px; background:#002060; color:#fff; display:flex; justify-content:space-between; align-items:center; border-radius:14px 14px 0 0;">
                <h3 style="margin:0; font-size:1.05rem;">📋 תבנית מחירון בסיס ללקוחות חדשים</h3>
                <button type="button" onclick="document.getElementById('basePriceTemplateModalOverlay').style.display='none'" style="background:transparent; color:#fff; border:none; font-size:1.2rem; cursor:pointer;">✕</button>
            </div>
            <div style="padding:12px 18px; background:#fffbeb; border-bottom:1px solid #fde68a; font-size:0.84rem; color:#92400e;">
                מחירון בסיס זה מצורף ללקוחות חדשים בלחיצת כפתור, ולאחר מכן תוכל לשנות להם מחירים ידנית אחד-אחד באתר בקרת המחירים בענן.
            </div>
            <div style="padding:14px 18px; display:grid; grid-template-columns:repeat(auto-fit, minmax(160px, 1fr)); gap:10px;">
                ${KLIL_PRICE_ITEMS_META.map(m => {
                    const val = (tmpl[m.key] !== null && tmpl[m.key] !== undefined) ? tmpl[m.key] : '';
                    return `
                        <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:9px; padding:8px 10px;">
                            <div style="font-weight:bold; color:#002060; font-size:0.86rem;">${escapeXml(m.code)}</div>
                            <div style="font-size:0.75rem; color:#475569; margin-bottom:4px;">${escapeXml(m.label)}</div>
                            <input type="number" step="0.1" dir="ltr" data-base-price-key="${escapeXml(m.key)}" value="${escapeXml(String(val))}" style="width:100%; box-sizing:border-box; padding:6px 8px; border:1.5px solid #94a3b8; border-radius:7px; font-weight:bold; font-size:0.94rem;">
                        </div>
                    `;
                }).join('')}
            </div>
            <div style="padding:12px 18px; background:#f1f5f9; border-top:1px solid #cbd5e1; display:flex; justify-content:flex-end; gap:8px; border-radius:0 0 14px 14px;">
                <button type="button" onclick="document.getElementById('basePriceTemplateModalOverlay').style.display='none'" style="background:#cbd5e1; color:#1e293b; border:none; padding:8px 14px; border-radius:8px; font-weight:bold; cursor:pointer;">סגור</button>
                <button type="button" onclick="saveBasePriceTemplateFromModal()" style="background:#16a34a; color:#fff; border:none; padding:8px 18px; border-radius:8px; font-weight:bold; cursor:pointer;">💾 שמור תבנית מחירון בסיס</button>
            </div>
        </div>
    `;
    ov.style.display = 'flex';
};

window.saveBasePriceTemplateFromModal = function() {
    const ov = document.getElementById('basePriceTemplateModalOverlay');
    if (!ov) return;
    const obj = {};
    ov.querySelectorAll('input[data-base-price-key]').forEach(inp => {
        const k = inp.getAttribute('data-base-price-key');
        const v = inp.value.trim();
        obj[k] = v === '' ? null : Number(v);
    });
    saveBasePriceListTemplate(obj);
    ov.style.display = 'none';
    toggleAttachBasePriceListToForm(true);
    showToast('✅ תבנית מחירון הבסיס נשמרה וצורפה לטופס!', 'success');
};

window.copyCloudPriceControlUrl = function() {
    const url = 'https://adihazot-bot.github.io/adihazut.github.io/prices.html';
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(url).then(() => {
            showToast('📋 הקישור הישיר לבקרת המחירים בענן הועתק! פתח אותו מהטלפון.', 'success');
        }).catch(() => {
            showToast('🔗 קישור בקרת המחירים בענן: ' + url, 'info');
        });
    } else {
        showToast('🔗 קישור בקרת המחירים בענן: ' + url, 'info');
    }
};

function getTodayIsoDateStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function getTodayDisplayDateStr() {
    const d = new Date();
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function scoreCustomerSmartMatch(c, q) {
    if (!q) return 10;
    const ql = String(q).trim().toLowerCase();
    const terms = ql.split(/\s+/).filter(Boolean);
    const bName = String(c.businessName || '').toLowerCase();
    const cName = String(c.contactName || '').toLowerCase();
    const acc = String(c.accountKey || '').toLowerCase();
    const tax = String(c.companyId || '').toLowerCase();
    const ph = String(c.phone || '').toLowerCase();
    const usr = String(c.username || '').toLowerCase();
    const hay = `${bName} ${cName} ${acc} ${tax} ${ph} ${usr}`;
    if (!terms.every(t => hay.includes(t))) return 9999;

    if (bName === ql || acc === ql || tax === ql || ph === ql) return 1;
    if (bName.startsWith(ql) || cName.startsWith(ql) || acc.startsWith(ql)) return 2;
    if (terms.every(t => bName.includes(t) || cName.includes(t))) return 3;
    return 4;
}

window.renderAdminPriceTabCustomerSearchResults = function() {
    loadCustomersData();
    const box = document.getElementById('adminPriceTabCustomerSearchResults');
    if (!box) return;
    const q = (document.getElementById('adminPriceTabCustomerSearchInput')?.value || '').trim();
    const matches = customersList
        .map(c => ({ c, score: scoreCustomerSmartMatch(c, q) }))
        .filter(x => x.score < 9999)
        .sort((a, b) => {
            if (a.score !== b.score) return a.score - b.score;
            return String(a.c.businessName || '').localeCompare(String(b.c.businessName || ''), 'he');
        });

    const visible = q ? matches.slice(0, 30) : matches.slice(0, 15);
    if (visible.length === 0) {
        box.innerHTML = '<div style="padding:14px; text-align:center; color:#64748b; font-size:0.88rem;">לא נמצא לקוח התואם לחיפוש.</div>';
        return;
    }

    box.innerHTML = visible.map(({ c }) => {
        const p = normalizePriceKeysObj(c.prices || {});
        const a40 = p.A40 !== undefined && p.A40 !== null ? `${Number(p.A40).toFixed(1)} ₪` : '-';
        const a50 = p.A50_A70 !== undefined && p.A50_A70 !== null ? `${Number(p.A50_A70).toFixed(1)} ₪` : '-';
        const sub = [
            c.contactName && c.contactName !== c.businessName ? `👤 ${escapeXml(c.contactName)}` : '',
            c.accountKey ? `🔑 מפתח: ${escapeXml(c.accountKey)}` : '',
            c.phone ? `📞 ${escapeXml(c.phone)}` : '',
            `A40: ${a40}`,
            `A50: ${a50}`
        ].filter(Boolean).join(' | ');
        return `
            <div class="smart-cust-hit" onclick="openCustomerPriceEditorModal('${escapeXml(String(c.id))}')" style="padding:9px 12px; border-bottom:1px solid #e2e8f0; cursor:pointer; display:flex; justify-content:space-between; align-items:center; gap:8px; background:#fff;" onmouseover="this.style.background='#eff6ff'" onmouseout="this.style.background='#fff'">
                <div>
                    <div style="font-weight:bold; color:#002060; font-size:0.93rem;">🏢 ${escapeXml(c.businessName || c.username)}</div>
                    <div style="font-size:0.78rem; color:#475569; margin-top:2px;">${sub}</div>
                </div>
                <span style="background:#002060; color:#fff; padding:5px 11px; border-radius:7px; font-size:0.8rem; font-weight:bold; white-space:nowrap;">💰 ערוך מחירון</span>
            </div>
        `;
    }).join('');
};

window.populateAdminPriceTabCustomerSelect = function() {
    renderAdminPriceTabCustomerSearchResults();
};

window.renderAdminPricesControlTable = function() {
    loadCustomersData();
    const container = document.getElementById('adminPricesTableContainer');
    const countEl = document.getElementById('adminPricesTableCount');
    if (!container) return;

    const q = (document.getElementById('adminPricesTableSearchInput')?.value || '').trim().toLowerCase();
    const sorted = [...customersList].sort((a, b) =>
        String(a.businessName || a.username || '').localeCompare(String(b.businessName || b.username || ''), 'he')
    );
    const filtered = sorted.filter(c => scoreCustomerSmartMatch(c, q) < 9999);

    if (countEl) countEl.textContent = String(filtered.length);

    if (filtered.length === 0) {
        container.innerHTML = '<div style="padding:20px; text-align:center; color:#64748b;">לא נמצאו לקוחות התואמים לחיפוש.</div>';
        return;
    }

    const cols = KLIL_PRICE_ITEMS_META;
    const thCols = cols.map(m => `<th style="padding:8px 6px; text-align:center; white-space:nowrap; border-bottom:2px solid #cbd5e1;">${escapeXml(m.code)}</th>`).join('');

    const rowsHtml = filtered.map(c => {
        const p = normalizePriceKeysObj(c.prices || {});
        const rowNum = klilPriceRowKey(c);
        const effDate = formatEffectiveDateClean(c.priceEffectiveDate || ((rowNum && priceControlEffectiveDates && priceControlEffectiveDates[String(rowNum)]) ? priceControlEffectiveDates[String(rowNum)] : ''));
        const tdPrices = cols.map(m => {
            const v = p[m.key];
            const ok = v !== null && v !== undefined && v !== '' && !isNaN(Number(v));
            return `<td style="padding:7px 6px; text-align:center; font-weight:${ok ? 'bold' : 'normal'}; color:${ok ? '#15803d' : '#94a3b8'}; white-space:nowrap;">${ok ? Number(v).toFixed(2) : '-'}</td>`;
        }).join('');

        return `
            <tr style="border-bottom:1px solid #e2e8f0; background:#fff;">
                <td style="padding:8px 10px; min-width:190px; position:sticky; right:0; background:#fff; border-left:1px solid #e2e8f0;">
                    <div style="font-weight:bold; color:#002060; font-size:0.9rem;">${escapeXml(c.businessName || c.username)}</div>
                    <div style="font-size:0.74rem; color:#64748b;">
                        ${c.accountKey ? 'מפתח: <b>' + escapeXml(c.accountKey) + '</b>' : ''}
                        ${c.companyId ? (c.accountKey ? ' | ' : '') + klilIdLabel(c.companyId) + ': <b>' + escapeXml(c.companyId) + '</b>' : ''}
                        ${effDate ? ' | מתאריך: ' + escapeXml(effDate) : ''}
                    </div>
                </td>
                ${tdPrices}
                <td style="padding:7px 8px; white-space:nowrap; text-align:center;">
                    <button type="button" onclick="openCustomerPriceEditorModal('${escapeXml(String(c.id))}')" style="background:#002060; color:#fff; border:none; padding:5px 10px; border-radius:6px; font-size:0.78rem; font-weight:bold; cursor:pointer;">✏️ ערוך</button>
                    <button type="button" onclick="openMyPriceListModal('${escapeXml(String(c.id))}')" style="background:#d97706; color:#fff; border:none; padding:5px 9px; border-radius:6px; font-size:0.78rem; font-weight:bold; cursor:pointer; margin-right:4px;">👁️</button>
                </td>
            </tr>
        `;
    }).join('');

    container.innerHTML = `
        <table style="width:100%; border-collapse:collapse; font-size:0.84rem; direction:rtl;">
            <thead>
                <tr style="background:#f1f5f9; color:#002060; position:sticky; top:0; z-index:2;">
                    <th style="padding:9px 10px; text-align:right; border-bottom:2px solid #cbd5e1; position:sticky; right:0; background:#f1f5f9; z-index:3;">לקוח</th>
                    ${thCols}
                    <th style="padding:9px 8px; text-align:center; border-bottom:2px solid #cbd5e1;">פעולות</th>
                </tr>
            </thead>
            <tbody>
                ${rowsHtml}
            </tbody>
        </table>
    `;
};

function buildCustomerPriceListShareText(cust) {
    const prices = normalizePriceKeysObj(cust.prices || {});
    const rowNum = klilPriceRowKey(cust);
    const effDate = formatEffectiveDateClean(cust.priceEffectiveDate || ((rowNum && priceControlEffectiveDates && priceControlEffectiveDates[String(rowNum)]) ? priceControlEffectiveDates[String(rowNum)] : '')) || getTodayDisplayDateStr();
    const lines = [
        `*קליל גולן בע״מ | מחירון לקוח רשמי*`,
        `לכבוד: *${cust.businessName || cust.username}*`,
        `בתוקף מתאריך: *${effDate}* (המחירים לפני מע״מ)`,
        `--------------------------------`
    ];
    KLIL_PRICE_ITEMS_META.forEach(m => {
        const pv = klilPriceForKey(prices, m.key);
        if (pv) {
            lines.push(`• *${m.code}* (${m.label}): *${pv.val.toFixed(2)} ₪* ${klilUnitText(m)}`);
        }
    });
    lines.push(`--------------------------------`);
    lines.push(`שינוי מחיר חל על הזמנות חדשות מתאריך התחולה בלבד (הזמנות קודמות שומרות על מחירן).`);
    return lines.join('\n');
}

window.copyCustomerPriceListForWhatsApp = function(custId) {
    loadCustomersData();
    const cust = customersList.find(c => String(c.id) === String(custId));
    if (!cust) return;
    const text = buildCustomerPriceListShareText(cust);
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).then(() => {
            showToast(`📋 המחירון של "${cust.businessName}" הועתק ללוח ומוכן לשליחה!`, 'success');
        }).catch(() => {
            showToast('המחירון מוכן לשליחה.', 'info');
        });
    } else {
        showToast('המחירון מוכן לשליחה.', 'info');
    }
};

window.shareCustomerPriceListToWhatsApp = function(custId) {
    loadCustomersData();
    const cust = customersList.find(c => String(c.id) === String(custId));
    if (!cust) return;
    const text = buildCustomerPriceListShareText(cust);
    let phDigits = normalizePhoneDigits(cust.phone || '');
    if (phDigits.startsWith('0')) phDigits = '972' + phDigits.slice(1);
    const waUrl = phDigits.length >= 10
        ? `https://wa.me/${phDigits}?text=${encodeURIComponent(text)}`
        : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(waUrl, '_blank');
};

window.openMyPriceListModal = function(explicitCustId = null) {
    loadCustomersData();
    let cust = null;
    if (explicitCustId) {
        cust = customersList.find(c => String(c.id) === String(explicitCustId));
    }
    if (!cust) {
        cust = getPricingCustomerForActiveOrder(null);
    }
    if (!cust && currentLoggedCustomer && !currentLoggedCustomer.isAdmin) {
        cust = customersList.find(c =>
            String(c.id) === String(currentLoggedCustomer.id) ||
            String(c.username || '').toLowerCase() === String(currentLoggedCustomer.username || '').toLowerCase() ||
            String(c.businessName || '').toLowerCase() === String(currentLoggedCustomer.businessName || '').toLowerCase()
        ) || currentLoggedCustomer;
    }
    const isAdminViewingPrice = !!(isAdminAuthenticated || (currentLoggedCustomer && currentLoggedCustomer.isAdmin));
    if (!cust && isAdminViewingPrice) {
        loadCustomersData();
        cust = customersList.find(c => hasAnyDefinedPrice(c.prices)) || customersList[0] || null;
    }
    if (!cust) {
        showToast('אנא התחבר כלקוח כדי לצפות במחירון האישי שלך.', 'info');
        return;
    }

    const prices = normalizePriceKeysObj(cust.prices || {});
    const hasPrices = hasAnyDefinedPrice(prices);
    const rowNum = klilPriceRowKey(cust);
    const effDate = cust.priceEffectiveDate || ((rowNum && priceControlEffectiveDates && priceControlEffectiveDates[String(rowNum)]) ? priceControlEffectiveDates[String(rowNum)] : '');

    let overlay = document.getElementById('myPriceListModalOverlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'myPriceListModalOverlay';
        overlay.style.cssText = 'position:fixed; inset:0; z-index:999999; background:rgba(15,23,42,0.68); display:flex; align-items:center; justify-content:center; padding:12px;';
        overlay.addEventListener('click', function(e) {
            if (e.target === overlay) overlay.style.display = 'none';
        });
        document.body.appendChild(overlay);
    }

    const rowsHtml = KLIL_PRICE_ITEMS_META.map(m => {
        const pv = klilPriceForKey(prices, m.key);
        const val = pv ? pv.val : null;
        const hasVal = !!pv;
        const unitText = klilUnitText(m);
        return `
            <tr style="border-bottom:1px solid #e2e8f0;">
                <td style="padding:10px 8px; font-weight:bold; color:#002060; white-space:nowrap;">${escapeXml(m.code)}</td>
                <td style="padding:10px 8px; color:#334155;">${escapeXml(m.label)}</td>
                <td style="padding:10px 8px; text-align:left; font-weight:bold; color:${hasVal ? '#15803d' : '#94a3b8'}; white-space:nowrap;">
                    ${hasVal ? (Number(val).toFixed(2) + ' ₪ <span style="font-size:0.75rem; font-weight:normal; color:#64748b;">' + unitText + '</span>') : 'לא הוגדר'}
                </td>
            </tr>
        `;
    }).join('');

    overlay.innerHTML = `
        <div style="background:#fff; border-radius:14px; width:100%; max-width:580px; max-height:90vh; overflow-y:auto; box-shadow:0 20px 50px rgba(0,0,0,0.35); direction:rtl;">
            <div style="padding:14px 16px; background:linear-gradient(135deg, #002060 0%, #0f4c81 100%); color:#fff; display:flex; justify-content:space-between; align-items:center; border-radius:14px 14px 0 0;">
                <div>
                    <h3 style="margin:0; font-size:1.05rem;">💰 ${isAdminViewingPrice ? 'צפייה במחירון לקוח (לקריאה ושליחה בלבד)' : 'המחירון שלי'} — ${escapeXml(cust.businessName || cust.username)}</h3>
                    <div style="font-size:0.78rem; color:#bae6fd; margin-top:3px;">
                        ${cust.accountKey ? 'מפתח לקוח: <b>' + escapeXml(cust.accountKey) + '</b>' : ''}
                        ${cust.companyId ? (cust.accountKey ? ' | ' : '') + klilIdLabel(cust.companyId) + ': <b>' + escapeXml(cust.companyId) + '</b>' : ''}
                        ${effDate ? ' | 📅 בתוקף מתאריך: <b>' + escapeXml(effDate) + '</b>' : ''}
                    </div>
                </div>
                <button type="button" onclick="document.getElementById('myPriceListModalOverlay').style.display='none'" style="background:rgba(255,255,255,0.16); color:#fff; border:none; border-radius:8px; width:32px; height:32px; font-size:1.15rem; cursor:pointer;">✕</button>
            </div>
            <div style="padding:14px 16px;">
                ${isAdminViewingPrice && window.klilNoPassHtml ? klilNoPassHtml({ id: cust.id }) : ''}
                ${!hasPrices ? `
                    <div style="background:#fffbeb; border:1px solid #f59e0b; color:#92400e; padding:12px; border-radius:10px; font-size:0.9rem; margin-bottom:10px;">
                        ⚠️ עדיין לא שויך מחירון פעיל ללקוח זה.
                    </div>
                ` : `
                    <div style="background:#f0fdf4; border:1px solid #86efac; color:#166534; padding:9px 12px; border-radius:9px; font-size:0.83rem; margin-bottom:12px;">
                        ✅ המחירים המוצגים להלן הם <b>לפני מע״מ (18%)</b>${effDate ? ' ובתוקף מתאריך <b>' + escapeXml(effDate) + '</b>' : ''}. הזמנות קודמות שומרות על המחיר הישן שלהן, והזמנות חדשות מחושבות לפי המחיר המעודכן.
                    </div>
                `}
                <table style="width:100%; border-collapse:collapse; font-size:0.92rem;">
                    <thead>
                        <tr style="background:#f1f5f9; color:#002060; text-align:right;">
                            <th style="padding:8px;">קוד</th>
                            <th style="padding:8px;">תיאור גימור / פריט</th>
                            <th style="padding:8px; text-align:left;">מחיר ליחידה</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHtml}
                    </tbody>
                </table>
            </div>
            <div style="padding:12px 16px; border-top:1px solid #e2e8f0; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; background:#f8fafc; border-radius:0 0 14px 14px;">
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    <button type="button" onclick="copyCustomerPriceListForWhatsApp('${escapeXml(String(cust.id))}')" style="background:#16a34a; color:#fff; border:none; padding:7px 12px; border-radius:8px; font-weight:bold; font-size:0.82rem; cursor:pointer;">📋 העתק מחירון לשליחה</button>
                    <button type="button" onclick="shareCustomerPriceListToWhatsApp('${escapeXml(String(cust.id))}')" style="background:#25D366; color:#fff; border:none; padding:7px 12px; border-radius:8px; font-weight:bold; font-size:0.82rem; cursor:pointer;">📲 שלח בוואטסאפ</button>
                    <button type="button" onclick="syncPricesFromFirebaseControl(true).then(() => openMyPriceListModal('${escapeXml(String(cust.id))}'))" style="background:#e0f2fe; color:#0369a1; border:1px solid #7dd3fc; padding:7px 10px; border-radius:8px; font-weight:bold; font-size:0.8rem; cursor:pointer;">🔄 רענן מענן</button>
                </div>
                <button type="button" onclick="document.getElementById('myPriceListModalOverlay').style.display='none'" style="background:#002060; color:#fff; border:none; padding:8px 18px; border-radius:8px; font-weight:bold; font-size:0.88rem; cursor:pointer;">סגור</button>
            </div>
        </div>
    `;
    overlay.style.display = 'flex';
};

window.applyPriceListFromCatalogToCustomer = function(custId, catalogRow) {
    if (!catalogRow) return;
    loadCustomersData();
    const cust = customersList.find(c => String(c.id) === String(custId));
    const catItem = PRICE_CONTROL_CATALOG_137.find(x => String(x.row) === String(catalogRow));
    if (!cust || !catItem) return;
    cust.prices = normalizePriceKeysObj(catItem.prices || {});
    // 28.12: copies prices only; the customer keeps its own price key, so it is never tied to another customer's row
    cust.priceEffectiveDate = getTodayDisplayDateStr();
    if (!cust.accountKey && catItem.accountKey) cust.accountKey = catItem.accountKey;
    if (!cust.companyId && catItem.taxId) cust.companyId = catItem.taxId;
    saveCustomersData();
    if (typeof renderAdminCustomersList === 'function') renderAdminCustomersList();
    if (typeof renderAdminPricesControlTable === 'function') renderAdminPricesControlTable();
    if (typeof renderCart === 'function') renderCart();
    openCustomerPriceEditorModal(cust.id);
    showToast(`שויך מחירון "${catItem.name}" ללקוח "${cust.businessName}"!`, 'success');
};

window.openCustomerPriceEditorModal = function(custId) {
    loadCustomersData();
    const cust = customersList.find(c => String(c.id) === String(custId));
    if (!cust) return;
    const prices = normalizePriceKeysObj(cust.prices || {});
    const rowNum = klilPriceRowKey(cust);
    const existingEff = cust.priceEffectiveDate || ((rowNum && priceControlEffectiveDates && priceControlEffectiveDates[String(rowNum)]) ? priceControlEffectiveDates[String(rowNum)] : '') || getTodayDisplayDateStr();

    let overlay = document.getElementById('customerPriceEditorModal');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'customerPriceEditorModal';
        overlay.style.cssText = 'position:fixed; inset:0; z-index:999999; background:rgba(15,23,42,0.65); display:flex; align-items:center; justify-content:center; padding:16px;';
        document.body.appendChild(overlay);
    }
    overlay.innerHTML = `
        <div style="background:#fff; border-radius:14px; width:100%; max-width:650px; max-height:90vh; overflow-y:auto; box-shadow:0 20px 50px rgba(0,0,0,0.35); direction:rtl;">
            <div style="padding:14px 18px; background:#002060; color:#fff; display:flex; justify-content:space-between; align-items:center; border-radius:14px 14px 0 0;">
                <h3 style="margin:0; font-size:1.05rem;">💰 עריכת מחירון ללקוח: ${escapeXml(cust.businessName)}</h3>
                <button type="button" onclick="document.getElementById('customerPriceEditorModal').style.display='none'" style="background:transparent; color:#fff; border:none; font-size:1.2rem; cursor:pointer;">✕</button>
            </div>
            <div style="padding:0 18px;">${window.klilNoPassHtml ? klilNoPassHtml({ id: cust.id }) : ''}</div>
            <div style="padding:10px 18px; background:#f0fdf4; border-bottom:1px solid #bbf7d0; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                <div style="font-size:0.84rem; color:#166534; font-weight:bold;">
                    📅 תאריך תחולת השינוי (הזמנות קודמות נשמרות במחיר הישן):
                </div>
                <input type="text" id="custEditorEffectiveDateInput" value="${escapeXml(existingEff)}" placeholder="DD/MM/YYYY" style="padding:5px 10px; border:1.5px solid #16a34a; border-radius:7px; font-weight:bold; font-size:0.88rem; width:130px; text-align:center;">
            </div>
            <div style="padding:16px 18px; display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:10px;">
                ${KLIL_PRICE_ITEMS_META.map(m => {
                    const val = (prices[m.key] !== null && prices[m.key] !== undefined) ? prices[m.key] : '';
                    return `
                        <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:9px; padding:8px 10px;">
                            <div style="font-weight:bold; color:#002060; font-size:0.86rem;">${escapeXml(m.code)}</div>
                            <div style="font-size:0.76rem; color:#475569; margin-bottom:5px;">${escapeXml(m.label)}</div>
                            <input type="number" step="0.1" dir="ltr" data-price-key="${escapeXml(m.key)}" value="${escapeXml(String(val))}" placeholder="לא מוגדר" style="width:100%; box-sizing:border-box; padding:6px 8px; border:1.5px solid #94a3b8; border-radius:7px; font-weight:bold; font-size:0.95rem;">
                        </div>
                    `;
                }).join('')}
            </div>
            <div style="padding:12px 18px; background:#f1f5f9; border-top:1px solid #cbd5e1; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; border-radius:0 0 14px 14px;">
                <button type="button" onclick="copyCustomerPriceListForWhatsApp('${escapeXml(String(cust.id))}')" style="background:#0284c7; color:#fff; border:none; padding:8px 14px; border-radius:8px; font-weight:bold; cursor:pointer; font-size:0.84rem;">📋 העתק מחירון ללקוח</button>
                <div style="display:flex; gap:8px;">
                    <button type="button" onclick="document.getElementById('customerPriceEditorModal').style.display='none'" style="background:#cbd5e1; color:#1e293b; border:none; padding:8px 16px; border-radius:8px; font-weight:bold; cursor:pointer;">ביטול</button>
                    <button type="button" onclick="saveCustomerPricesFromModal('${escapeXml(String(cust.id))}')" style="background:#16a34a; color:#fff; border:none; padding:8px 18px; border-radius:8px; font-weight:bold; cursor:pointer;">💾 שמור מחירון וסנכרן לענן</button>
                </div>
            </div>
        </div>
    `;
    overlay.style.display = 'flex';
};

window.saveCustomerPricesFromModal = async function(custId) {
    const overlay = document.getElementById('customerPriceEditorModal');
    const cust = customersList.find(c => String(c.id) === String(custId));
    if (!cust || !overlay) return;
    const newPrices = normalizePriceKeysObj(cust.prices || {});
    overlay.querySelectorAll('input[data-price-key]').forEach(inp => {
        const k = inp.getAttribute('data-price-key');
        const v = inp.value.trim();
        newPrices[k] = v === '' ? null : Number(v);
    });
    const effDateStr = (document.getElementById('custEditorEffectiveDateInput')?.value || '').trim() || getTodayDisplayDateStr();
    const oldPricesSnapshot = { ...(cust.prices || {}) };
    const nowPriceMs = Date.now();
    cust.prices = newPrices;
    cust.priceEffectiveDate = effDateStr;
    cust._updatedAtMs = nowPriceMs;
    cust._pricesUpdatedAtMs = nowPriceMs;
    recordPriceChangeEntriesForCustomer(cust, oldPricesSnapshot, newPrices, effDateStr, 'ממשק ניהול באתר');
    const rowNum = klilPriceRowKey(cust);
    if (rowNum) {
        priceControlEffectiveDates[String(rowNum)] = effDateStr;
        _localDirtyPriceRows.add(String(rowNum));
    }
    saveCustomersData();
    overlay.style.display = 'none';
    if (typeof renderAdminCustomersList === 'function') renderAdminCustomersList();
    if (typeof renderAdminPricesControlTable === 'function') renderAdminPricesControlTable();
    if (typeof renderAdminPriceTabCustomerSearchResults === 'function') renderAdminPriceTabCustomerSearchResults();
    if (typeof renderPriceControlAuditLogTable === 'function') renderPriceControlAuditLogTable();
    if (typeof renderCart === 'function') renderCart();
    recordAdminAuditLog('💰 עדכון מחירון לקוח', cust.businessName, `עודכנו מחירי הלקוח (בתוקף מתאריך ${effDateStr})`, 'customer');
    await pushAllPricesToFirebaseControl(rowNum ? [Number(rowNum)] : null);
    showToast(`מחירון "${cust.businessName}" נשמר (בתוקף מ-${effDateStr}) וסונכרן לענן!`, 'success');
};

// בקרה כפולה לעדכון מחירים גורף (מניעת טעות סופר או טעות במזיד)
window.openBulkPriceDoubleConfirmModal = function() {
    const pctInput = document.getElementById('adminBulkPricePctInput');
    const pct = parseFloat(pctInput ? pctInput.value : '0');
    if (isNaN(pct) || pct === 0) {
        showToast('נא להזין אחוז שינוי תקין (שונה מ-0) לפני בקרת האישור.', 'error');
        return;
    }
    loadCustomersData();
    const affectedCount = customersList.filter(c => hasAnyDefinedPrice(c.prices)).length;
    const factor = 1 + (pct / 100);
    const sampleA40 = 24;
    const sampleA40After = (Math.round(sampleA40 * factor * 10) / 10).toFixed(1);
    const sampleA50 = 25;
    const sampleA50After = (Math.round(sampleA50 * factor * 10) / 10).toFixed(1);
    const pctLabel = `${pct > 0 ? '+' : ''}${pct}%`;
    const todayStr = getTodayDisplayDateStr();

    let ov = document.getElementById('bulkPriceDoubleConfirmModal');
    if (!ov) {
        ov = document.createElement('div');
        ov.id = 'bulkPriceDoubleConfirmModal';
        ov.style.cssText = 'position:fixed; inset:0; z-index:999999; background:rgba(15,23,42,0.72); display:flex; align-items:center; justify-content:center; padding:14px;';
        document.body.appendChild(ov);
    }

    ov.innerHTML = `
        <div style="background:#fff; border-radius:14px; width:100%; max-width:540px; box-shadow:0 20px 55px rgba(0,0,0,0.4); direction:rtl; overflow:hidden; border:2.5px solid #dc2626;">
            <div style="padding:14px 18px; background:linear-gradient(90deg, #991b1b, #dc2626); color:#fff; display:flex; justify-content:space-between; align-items:center;">
                <h3 style="margin:0; font-size:1.05rem;">🛡️ בקרה כפולה לפני עדכון מחירים גורף (${escapeXml(pctLabel)})</h3>
                <button type="button" onclick="document.getElementById('bulkPriceDoubleConfirmModal').style.display='none'" style="background:transparent; color:#fff; border:none; font-size:1.2rem; cursor:pointer;">✕</button>
            </div>
            <div style="padding:16px 18px; display:flex; flex-direction:column; gap:12px;">
                <div style="background:#fef2f2; border:1.5px solid #fca5a5; border-radius:10px; padding:10px 12px; color:#991b1b; font-size:0.88rem; line-height:1.45;">
                    ⚠️ <b>שים לב — פעולה מהותית!</b> פעולה זו תעדכן את כל המחירים של <b>${affectedCount} לקוחות</b> בשיעור של <b>${escapeXml(pctLabel)}</b>.
                    <br>הזמנות קודמות יישארו במחיר הישן; הזמנות חדשות מהתאריך שתבחר יחושבו לפי המחיר החדש.
                </div>

                <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:9px; padding:10px 12px; font-size:0.86rem; color:#1e293b;">
                    <b>דוגמה להשפעת השינוי:</b><br>
                    • קוד A40: <b>${sampleA40.toFixed(1)} ₪</b> ⬅️ <b style="color:#15803d;">${sampleA40After} ₪</b><br>
                    • קוד A50/A70: <b>${sampleA50.toFixed(1)} ₪</b> ⬅️ <b style="color:#15803d;">${sampleA50After} ₪</b>
                </div>

                <div>
                    <label style="display:block; font-weight:bold; color:#002060; font-size:0.86rem; margin-bottom:4px;">📅 בתוקף מתאריך:</label>
                    <input type="text" id="bulkConfirmEffectiveDateInput" value="${escapeXml(todayStr)}" style="width:100%; box-sizing:border-box; padding:8px 10px; border:1.5px solid #002060; border-radius:8px; font-weight:bold; font-size:0.94rem;">
                </div>

                <label style="display:flex; align-items:center; gap:8px; background:#fffbeb; border:1px solid #fcd34d; padding:9px 11px; border-radius:8px; cursor:pointer; font-size:0.86rem; font-weight:bold; color:#78350f;">
                    <input type="checkbox" id="bulkConfirmCheckbox" style="width:18px; height:18px;" onchange="validateBulkDoubleConfirmInputs()">
                    <span>1️⃣ בדקתי את אחוז השינוי (${escapeXml(pctLabel)}) ואת תאריך התחולה ואני מאשר.</span>
                </label>

                <div>
                    <label style="display:block; font-weight:bold; color:#991b1b; font-size:0.85rem; margin-bottom:4px;">2️⃣ לאימות כפול, הקלד את המספר <b>${escapeXml(String(pct))}</b> (או את המילה <b>אשר</b>):</label>
                    <input type="text" id="bulkConfirmCodeInput" placeholder="הקלד ${escapeXml(String(pct))} או אשר" oninput="validateBulkDoubleConfirmInputs()" style="width:100%; box-sizing:border-box; padding:8px 10px; border:1.5px solid #dc2626; border-radius:8px; font-weight:bold; font-size:0.95rem; text-align:center;">
                </div>
            </div>
            <div style="padding:12px 18px; background:#f1f5f9; border-top:1px solid #cbd5e1; display:flex; justify-content:flex-end; gap:8px;">
                <button type="button" onclick="document.getElementById('bulkPriceDoubleConfirmModal').style.display='none'" style="background:#cbd5e1; color:#1e293b; border:none; padding:9px 16px; border-radius:8px; font-weight:bold; cursor:pointer;">ביטול</button>
                <button type="button" id="btnBulkConfirmFinalExecute" disabled onclick="executeConfirmedBulkPercentageIncrease(${pct})" style="background:#94a3b8; color:#fff; border:none; padding:9px 20px; border-radius:8px; font-weight:bold; cursor:not-allowed;">✅ בצע עדכון גורף סופי וסנכרן לענן</button>
            </div>
        </div>
    `;
    ov.style.display = 'flex';
};

window.validateBulkDoubleConfirmInputs = function() {
    const pct = parseFloat(document.getElementById('adminBulkPricePctInput')?.value || '0');
    const cb = document.getElementById('bulkConfirmCheckbox');
    const codeVal = (document.getElementById('bulkConfirmCodeInput')?.value || '').trim();
    const btn = document.getElementById('btnBulkConfirmFinalExecute');
    if (!btn) return;
    const codeOk = (codeVal === String(pct) || codeVal === 'אשר');
    const ok = !!(cb && cb.checked && codeOk);
    btn.disabled = !ok;
    btn.style.background = ok ? '#dc2626' : '#94a3b8';
    btn.style.cursor = ok ? 'pointer' : 'not-allowed';
};

window.executeConfirmedBulkPercentageIncrease = async function(pctOverride = null) {
    const pct = pctOverride !== null ? Number(pctOverride) : parseFloat(document.getElementById('adminBulkPricePctInput')?.value || '0');
    const effDate = (document.getElementById('bulkConfirmEffectiveDateInput')?.value || '').trim() || getTodayDisplayDateStr();
    const ov = document.getElementById('bulkPriceDoubleConfirmModal');
    if (ov) ov.style.display = 'none';
    return await applyBulkPercentageIncreaseToAllCustomers(pct, effDate);
};

window.applyBulkPercentageIncreaseToAllCustomers = async function(pctOverride = null, effDateOverride = null) {
    const pctInput = document.getElementById('adminBulkPricePctInput');
    const pct = pctOverride !== null ? Number(pctOverride) : parseFloat(pctInput ? pctInput.value : '0');
    if (isNaN(pct) || pct === 0) {
        showToast('נא להזין אחוז שינוי תקין (שונה מ-0).', 'error');
        return;
    }
    const effDate = effDateOverride || getTodayDisplayDateStr();
    const factor = 1 + (pct / 100);
    let updatedCount = 0;
    const bulkNowMs = Date.now();
    const touchedBulkRows = [];
    customersList.forEach(c => {
        if (!c.prices || typeof c.prices !== 'object') return;
        const oldSnap = { ...(c.prices || {}) };
        const p = normalizePriceKeysObj(c.prices || {});
        let touched = false;
        KLIL_PRICE_ITEMS_META.forEach(m => {
            const cur = p[m.key];
            if (cur !== null && cur !== undefined && cur !== '' && !isNaN(Number(cur)) && Number(cur) > 0) {
                p[m.key] = Math.round(Number(cur) * factor * 10) / 10;
                touched = true;
            }
        });
        c.prices = p;
        if (touched) {
            c.priceEffectiveDate = effDate;
            c._updatedAtMs = bulkNowMs;
            c._pricesUpdatedAtMs = bulkNowMs;
            const rowNum = klilPriceRowKey(c);
            if (rowNum) {
                priceControlEffectiveDates[String(rowNum)] = effDate;
                touchedBulkRows.push(rowNum);
                _localDirtyPriceRows.add(String(rowNum));
            }
            recordPriceChangeEntriesForCustomer(c, oldSnap, p, effDate, `עדכון גורף באתר (${pct > 0 ? '+' : ''}${pct}%)`);
            updatedCount++;
        }
    });
    saveCustomersData();
    if (typeof renderAdminCustomersList === 'function') renderAdminCustomersList();
    if (typeof renderAdminPricesControlTable === 'function') renderAdminPricesControlTable();
    if (typeof renderAdminPriceTabCustomerSearchResults === 'function') renderAdminPriceTabCustomerSearchResults();
    if (typeof renderCart === 'function') renderCart();
    recordAdminAuditLog('📈 עדכון מחירים גורף באחוזים', `${pct > 0 ? '+' : ''}${pct}%`, `עודכנו מחירי ${updatedCount} לקוחות (בתוקף מ-${effDate})`, 'customer');
    await pushAllPricesToFirebaseControl(touchedBulkRows);
    showToast(`✅ בוצע עדכון גורף של ${pct > 0 ? '+' : ''}${pct}% עבור ${updatedCount} לקוחות (בתוקף מ-${effDate}) וסונכרן לענן!`, 'success');
};

window.manualSyncFromPriceControlClick = async function() {
    showToast('↻ מושך עדכונים מבקרת המחירים...', 'info');
    const changed = await syncPricesFromFirebaseControl(true);
    if (changed) {
        showToast('✅ המחירים עודכנו וסונכרנו מבקרת המחירים!', 'success');
    } else {
        showToast('המערכת כבר מעודכנת מול בקרת המחירים בענן.', 'info');
    }
};

// מחיר ללקוח לקוד: מחיר הלקוח, ואם אין לו - מחיר הבסיס של המחירון (מסומן כבסיס)
function klilPriceForKey(prices, key) {
    const ok = v => v !== null && v !== undefined && v !== '' && !isNaN(Number(v));
    if (prices && ok(prices[key])) return { val: Number(prices[key]), isBase: false };
    try {
        const base = window.getBasePriceListTemplate ? window.getBasePriceListTemplate() : {};
        if (base && ok(base[key])) return { val: Number(base[key]), isBase: true };
    } catch (e) {}
    return null;
}
window.klilPriceForKey = klilPriceForKey;
function klilUnitText(m) { return m.unitType === 'unit6m' ? 'ליחידת 6 מ׳' : (m.unitType === 'perm' ? 'למטר' : 'לק״ג'); }

function normalizePriceKeysObj(rawPrices) {
    const src = (rawPrices && typeof rawPrices === 'object') ? { ...rawPrices } : {};
    if (src.A100 !== undefined) {
        if (src.M40 === undefined || src.M40 === null || src.M40 === '') src.M40 = src.A100;
        delete src.A100;
    }
    if (src.A90 !== undefined) {
        if (src.MT40 === undefined || src.MT40 === null || src.MT40 === '') src.MT40 = src.A90;
        delete src.A90;
    }
    if (src.RAW_IMPORT !== undefined) {
        if (src.A00 === undefined || src.A00 === null || src.A00 === '' || src.A00 === '-') {
            src.A00 = src.RAW_IMPORT;
        }
        delete src.RAW_IMPORT;
    }
    return src;
}

function hasAnyDefinedPrice(rawPrices) {
    if (!rawPrices || typeof rawPrices !== 'object') return false;
    return Object.keys(rawPrices).some(k => {
        const v = rawPrices[k];
        return v !== null && v !== undefined && v !== '' && !isNaN(Number(v));
    });
}

function mergePricesPreserveNonEmpty(basePrices, overlayPrices) {
    const base = normalizePriceKeysObj(basePrices);
    const over = normalizePriceKeysObj(overlayPrices);
    const out = { ...base };
    Object.keys(over).forEach(k => {
        const v = over[k];
        if (v !== null && v !== undefined && v !== '' && !isNaN(Number(v))) {
            out[k] = Number(v);
        }
    });
    return out;
}

function mergeCustomersWithPriceDefaults(existingList) {
    const list = Array.isArray(existingList) ? existingList.map(c => ({
        ...c,
        username: normalizePhoneNoHyphen(c.username || ''),
        phone: normalizePhoneNoHyphen(c.phone || ''),
        contactName: c.contactName || c.businessName || '',
        companyId: c.companyId || '',
        email: c.email || '',
        prices: normalizePriceKeysObj(c.prices),
        approved: c.approved !== false
    })) : [];

    const findMatchIdx = (imp) => {
        const impBiz = String(imp.businessName || '').trim().toLowerCase();
        const impAcc = String(imp.accountKey || '').trim();
        const impTax = String(imp.companyId || '').trim();
        const impPhoneDigits = normalizePhoneDigits(imp.phone || '');
        const impUser = String(imp.username || '').trim().toLowerCase();

        return list.findIndex(c => {
            if (impAcc && c.accountKey && String(c.accountKey) === impAcc) return true;
            if (impBiz && String(c.businessName || '').trim().toLowerCase() === impBiz) return true;
            if (impTax && c.companyId && String(c.companyId).trim() === impTax) return true;
            if (impPhoneDigits.length >= 9 && normalizePhoneDigits(c.phone || '') === impPhoneDigits) return true;
            if (impUser && String(c.username || '').trim().toLowerCase() === impUser) return true;
            return false;
        });
    };

    let deletedKeys = [];
    try {
        const rawDel = safeGetStorage("klil_golan_deleted_customers_v1");
        if (rawDel) deletedKeys = JSON.parse(rawDel) || [];
    } catch (e) {}

    DEFAULT_IMPORTED_CUSTOMERS.forEach(imp => {
        const isDeletedByAdmin = deletedKeys.some(dk =>
            (dk.id && String(dk.id) === String(imp.id)) ||
            (dk.accountKey && imp.accountKey && String(dk.accountKey) === String(imp.accountKey)) ||
            (dk.businessName && imp.businessName && String(dk.businessName).toLowerCase() === String(imp.businessName).toLowerCase())
        );
        if (isDeletedByAdmin) return;
        const idx = findMatchIdx(imp);
        if (idx === -1) {
            list.push({ ...imp, prices: normalizePriceKeysObj(imp.prices) });
        } else {
            const cur = list[idx];
            list[idx] = {
                ...cur,
                accountKey: cur.accountKey || imp.accountKey || '',
                sortCode: cur.sortCode || imp.sortCode || '',
                companyId: cur.companyId || imp.companyId || '',
                phone: cur.phone || imp.phone || '',
                deliveryLocation: cur.deliveryLocation || imp.deliveryLocation || '',
                contactName: cur.contactName || imp.contactName || '',
                prices: mergePricesPreserveNonEmpty(imp.prices || {}, cur.prices || {}),
                missingFields: imp.missingFields
            };
        }
    });
    const demo1 = list.find(c => String(c.username || '').trim() === 'לקוח1' || Number(c.id) === 1);
    if (demo1 && !hasAnyDefinedPrice(demo1.prices)) {
        demo1.prices = { A40: 24, A50_A70: 25, A01: 20.3, A60: 34, V60: 28, A00: 19.8, BA00: 24, BA40: 32, M40: 340, MT40: 210 };
    }
    return list;
}

let _firebasePricesSyncStarted = false;
const STORAGE_KEY_PRICE_AUDIT_LOG = 'klil_golan_price_audit_log_v1';
const STORAGE_KEY_PRICE_HISTORY_MAP = 'klil_golan_price_history_v1';
let priceControlAuditLog = [];
let priceControlHistoryMap = {};

function loadPriceAuditLogData() {
    try {
        const raw = safeGetStorage(STORAGE_KEY_PRICE_AUDIT_LOG);
        if (raw) {
            const p = JSON.parse(raw);
            if (Array.isArray(p)) priceControlAuditLog = p;
        }
        const rawH = safeGetStorage(STORAGE_KEY_PRICE_HISTORY_MAP);
        if (rawH) {
            const ph = JSON.parse(rawH);
            if (ph && typeof ph === 'object') priceControlHistoryMap = ph;
        }
    } catch (e) {}
}

function savePriceAuditLogData() {
    try {
        safeSetStorage(STORAGE_KEY_PRICE_AUDIT_LOG, JSON.stringify(priceControlAuditLog || []));
        safeSetStorage(STORAGE_KEY_PRICE_HISTORY_MAP, JSON.stringify(priceControlHistoryMap || {}));
    } catch (e) {}
}

function formatEffectiveDateClean(val) {
    if (!val) return '';
    if (typeof val === 'string') {
        const m = val.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
        return m ? `${m[3]}/${m[2]}/${m[1]}` : val.trim();
    }
    if (typeof val === 'object') {
        const vals = Object.values(val).filter(v => typeof v === 'string' && v.trim());
        if (vals.length === 0) return '';
        vals.sort();
        const latest = vals[vals.length - 1];
        const m = latest.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
        return m ? `${m[3]}/${m[2]}/${m[1]}` : latest.trim();
    }
    return '';
}

function recordPriceChangeEntriesForCustomer(cust, oldPrices, newPrices, effDateStr, sourceLabel) {
    loadPriceAuditLogData();
    const actor = getActiveAdminActorLabel();
    const nowTs = new Date().toLocaleString('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const rowNum = (klilPriceRowKey(cust) || cust.id);
    const oldNorm = normalizePriceKeysObj(oldPrices || {});
    const newNorm = normalizePriceKeysObj(newPrices || {});
    let count = 0;

    KLIL_PRICE_ITEMS_META.forEach(m => {
        const oVal = (oldNorm[m.key] !== undefined && oldNorm[m.key] !== null && oldNorm[m.key] !== '') ? Number(oldNorm[m.key]) : null;
        const nVal = (newNorm[m.key] !== undefined && newNorm[m.key] !== null && newNorm[m.key] !== '') ? Number(newNorm[m.key]) : null;
        if (oVal !== nVal) {
            const entry = {
                id: Date.now() + Math.floor(Math.random() * 10000),
                customerRow: rowNum,
                customerName: cust.businessName || cust.username || '',
                accountKey: cust.accountKey || '',
                fieldKey: m.key,
                code: m.code,
                label: m.label,
                oldPrice: oVal,
                newPrice: nVal,
                effectiveFrom: effDateStr || getTodayDisplayDateStr(),
                changedBy: actor,
                changedAt: nowTs,
                changedAtIso: new Date().toISOString(),
                source: sourceLabel || 'ממשק ניהול באתר'
            };
            priceControlAuditLog.unshift(entry);
            if (!Array.isArray(priceControlHistoryMap[String(rowNum)])) {
                priceControlHistoryMap[String(rowNum)] = [];
            }
            priceControlHistoryMap[String(rowNum)].unshift(entry);
            count++;
        }
    });

    if (priceControlAuditLog.length > 1000) {
        priceControlAuditLog = priceControlAuditLog.slice(0, 1000);
    }
    if (count > 0) savePriceAuditLogData();
    return count;
}

window.renderPriceControlAuditLogTable = function() {
    loadPriceAuditLogData();
    const container = document.getElementById('adminPriceAuditLogContainer');
    const countBadge = document.getElementById('adminPriceAuditLogCount');
    if (!container) return;
    const q = (document.getElementById('adminPriceAuditLogSearch')?.value || '').trim().toLowerCase();
    const filtered = (priceControlAuditLog || []).filter(e => {
        if (!q) return true;
        return `${e.changedBy || ''} ${e.customerName || ''} ${e.accountKey || ''} ${e.code || ''} ${e.label || ''} ${e.source || ''} ${e.changedAt || ''}`.toLowerCase().includes(q);
    });
    if (countBadge) countBadge.textContent = String(filtered.length);
    if (filtered.length === 0) {
        container.innerHTML = '<div style="padding:18px; text-align:center; color:#64748b; font-size:0.86rem;">טרם נרשמו שינויי מחירים בלוג.</div>';
        return;
    }
    container.innerHTML = filtered.slice(0, 200).map(e => {
        const oldStr = (e.oldPrice !== null && e.oldPrice !== undefined && e.oldPrice !== '') ? `₪${e.oldPrice}` : 'ללא מחיר';
        const newStr = (e.newPrice !== null && e.newPrice !== undefined && e.newPrice !== '') ? `₪${e.newPrice}` : 'ללא מחיר';
        return `
            <div style="background:#f8fafc; border:1px solid #cbd5e1; border-right:4px solid #4f46e5; border-radius:9px; padding:9px 12px; margin-bottom:7px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; font-size:0.83rem;">
                <div>
                    <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:3px;">
                        <span style="background:#eef2ff; color:#3730a3; border:1px solid #c7d2fe; padding:2px 8px; border-radius:6px; font-weight:bold;">👤 ${escapeXml(e.changedBy || 'לא צוין')}</span>
                        <span style="font-weight:bold; color:#002060;">${escapeXml(e.customerName || 'לקוח')}</span>
                        ${e.accountKey ? `<span style="color:#64748b; font-size:0.76rem;">(${escapeXml(e.accountKey)})</span>` : ''}
                    </div>
                    <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                        <span style="background:#fff; border:1px solid #94a3b8; color:#0f172a; padding:1px 7px; border-radius:5px; font-weight:bold;">${escapeXml(e.code || e.fieldKey)}</span>
                        <span>${escapeXml(e.label || '')}:</span>
                        <span style="color:#64748b; text-decoration:line-through;">${oldStr}</span>
                        <span>←</span>
                        <span style="color:#15803d; font-weight:bold;">${newStr}</span>
                    </div>
                </div>
                <div style="text-align:left;">
                    <div style="color:#334155; font-weight:bold; font-size:0.78rem;">🕒 ${escapeXml(e.changedAt || '')}</div>
                    <div style="color:#0369a1; font-size:0.74rem; margin-top:2px;">בתוקף מ: ${escapeXml(formatEffectiveDateClean(e.effectiveFrom || ''))} | ${escapeXml(e.source || '')}</div>
                </div>
            </div>
        `;
    }).join('');
};



const SUPABASE_PRICE_URL_MAIN = 'https://ovmtaeqstvrmmecyskka.supabase.co';
const SUPABASE_PRICE_KEY_MAIN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im92bXRhZXFzdHZybW1lY3lza2thIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU5NzM3MjksImV4cCI6MjExMTU0OTcyOX0.UJfktngfTDMFyMl-SUdtH_hRiUnJpiEdNnnm3hkJjfU';
const SUPABASE_PRICE_STATE_KEY_MAIN = 'price_control_state';
let _lastSyncedSupabasePriceUpdatedAt = '';

function getMainSupabaseHeaders() {
    return {
        'apikey': SUPABASE_PRICE_KEY_MAIN,
        'Authorization': 'Bearer ' + SUPABASE_PRICE_KEY_MAIN,
        'Content-Type': 'application/json',
        'Prefer': 'resolution=merge-duplicates,return=minimal'
    };
}

// === מחירון בשרת (Supabase) דרך פונקציות מאובטחות ===
// מנהל: קורא ושומר את כל המחירון. לקוח מחובר: מקבל רק את המחירון שלו. בלי כניסה: כלום.
// השירותים החיצוניים הישנים (Firebase, ntfy) כבר לא בשימוש, חוץ מקריאה חד-פעמית להעברת המחירון לשרת.
function klilPriceTokens() {
    const get = (k) => {
        try { const v = window.sessionStorage.getItem(k); if (v) return v; } catch (e) {}
        try { const w = window.localStorage.getItem(k); if (w) return w; } catch (e) {}
        return '';
    };
    return { admin: get('klil_auth_admin_token_v1'), cust: get('klil_auth_cust_token_v1') };
}
async function klilPriceRpc(name, args) {
    try {
        const res = await fetch(`${SUPABASE_PRICE_URL_MAIN}/rest/v1/rpc/${name}`, {
            method: 'POST',
            headers: getMainSupabaseHeaders(),
            body: JSON.stringify(args || {}),
            cache: 'no-store'
        });
        if (!res.ok) return null;
        return await res.json();
    } catch (e) {
        return null;
    }
}
let _klilPriceMigrationTried = false;
async function migrateLegacyPricesToServer(adminTok) {
    // פעם אחת: קוראים את המחירון מהמקום הישן ומעלים לשרת. שום דבר לא נמחק מהמקום הישן.
    let legacy = null;
    try { await _legacyPollMainPriceNtfyHistory(); } catch (e) {}
    for (const baseUrl of PRICE_CONTROL_FIREBASE_URLS) {
        try {
            const res = await fetch(baseUrl + '/klil_golan_state.json?t=' + Date.now(), { cache: 'no-store' });
            if (res.ok) {
                const d = await res.json();
                if (d && typeof d === 'object' && d.edits && Object.keys(d.edits).length) { legacy = d; break; }
            }
        } catch (e) {}
    }
    let state = null;
    if (legacy) {
        const r = await klilPriceRpc('klil_prices_admin_put', { p_token: adminTok, p: legacy });
        if (r && r.ok) state = r.state;
    }
    // משלימים מהמחירים שבמכשיר (כולל עדכונים אחרונים), כך שכל שורה תגיע לשרת
    setTimeout(async () => {
        try {
            const ok = await pushAllPricesToFirebaseControl();
            if (ok) showToast('☁️ המחירון הועבר לשרת ויסונכרן מעכשיו בין כל המכשירים.', 'success');
        } catch (e) {}
    }, 1500);
    return state;
}
async function fetchMainPriceControlFromSupabase() {
    const t = klilPriceTokens();
    if (t.admin) {
        const r = await klilPriceRpc('klil_prices_admin_get', { p_token: t.admin });
        if (r && r.ok) {
            if (r.updatedAt) _lastSyncedSupabasePriceUpdatedAt = String(r.updatedAt);
            if (r.empty && !_klilPriceMigrationTried) {
                _klilPriceMigrationTried = true;
                const migrated = await migrateLegacyPricesToServer(t.admin);
                if (migrated) return migrated;
            }
            return r.state || {};
        }
        return {};
    }
    if (t.cust) {
        const r = await klilPriceRpc('klil_prices_mine', { p_token: t.cust });
        if (r && r.ok) {
            if (r.updatedAt) _lastSyncedSupabasePriceUpdatedAt = String(r.updatedAt);
            return r.state || {};
        }
    }
    return {};
}

async function upsertMainPriceControlToSupabase(payload) {
    const t = klilPriceTokens();
    if (!t.admin) return false;
    const r = await klilPriceRpc('klil_prices_admin_put', { p_token: t.admin, p: payload });
    if (r && r.ok) {
        if (r.updatedAt) _lastSyncedSupabasePriceUpdatedAt = String(r.updatedAt);
        return true;
    }
    if (r && r.reason === 'auth' && typeof showToast === 'function') {
        showToast('⚠️ החיבור כמנהל פג. צא והיכנס שוב כדי שהמחירים יישמרו בשרת.', 'error');
    }
    return false;
}

// 28.12 (יורם): קשר מלא בין דף בקרת המחירים לאסקור, רק ללקוחות פרגולות.
// מפתח המחיר של לקוח: מספר שורה ללקוח 1001-1999 (כמו תמיד), "id:" ומספר הלקוח ללקוח פרגולות אחר.
// התאמה רק לפי המפתח הזה, בלי ניחוש לפי מפתח חשבון, ח"פ או שם (נמצאו מפתחות כפולים).
function klilIsPergolaCustomer(c) { return !!(c && Array.isArray(c.divisions) && c.divisions.indexOf('pergola') >= 0); }
function klilPriceRowKey(c) {
    if (!c) return null;
    if (c.priceListRow) return String(c.priceListRow);
    const n = Number(c.id);
    if (Number.isInteger(n) && n >= 1001 && n <= 1999) return String(n - 1000);
    if (klilIsPergolaCustomer(c)) return 'id:' + String(c.id);
    return null;
}
function klilFindCustomerByPriceRowKey(rowKey) {
    const k = String(rowKey == null ? '' : rowKey);
    if (k.indexOf('id:') === 0) { const id = k.slice(3); return customersList.find(c => String(c.id) === id) || null; }
    if (!/^\d+$/.test(k)) return null;
    const n = Number(k);
    return customersList.find(c => Number(c.id) === 1000 + n || Number(c.priceListRow) === n) || null;
}

const PRICE_NTFY_TOPIC_MAIN = 'klil_golan_price_control_sync_v3_9c4e1b7a';
const PRICE_DEVICE_ID_MAIN = 'main_' + Math.random().toString(36).slice(2, 9) + '_' + Date.now().toString(36);
const _seenMainPricePktIds = new Set();
let _mainPriceNtfyEs = null;

function applyIncomingMainPricePacket(pkt) {
    if (!pkt || typeof pkt !== 'object') return false;
    if (pkt.pktId) {
        if (_seenMainPricePktIds.has(pkt.pktId)) return false;
        _seenMainPricePktIds.add(pkt.pktId);
        if (_seenMainPricePktIds.size > 500) {
            const first = _seenMainPricePktIds.values().next().value;
            _seenMainPricePktIds.delete(first);
        }
    }
    if (pkt.deviceId && pkt.deviceId === PRICE_DEVICE_ID_MAIN) return false;
    if (pkt.op !== 'price_patch' || !Array.isArray(pkt.rows)) return false;

    loadPriceAuditLogData();
    let changed = false;
    const normBizMatch = (s) => String(s || '').replace(/[״"']/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

    pkt.rows.forEach(item => {
        if (!item || item.row === undefined || item.row === null) return;
        const rowKey = String(item.row);
        if (_localDirtyPriceRows.has(rowKey)) return;
        const cust = klilFindCustomerByPriceRowKey(rowKey);
        if (cust) {
            const incTs = Number(item.ts) || Number(pkt.ts) || 0;
            const lastSynced = Number(cust._lastSyncedNtfyPriceTs) || 0;
            const localTs = Number(cust._pricesUpdatedAtMs) || 0;
            if ((incTs > 0 && incTs > lastSynced) || localTs === 0 || incTs >= localTs) {
                if (item.prices && typeof item.prices === 'object') {
                    const merged = mergePricesPreserveNonEmpty(cust.prices || {}, item.prices);
                    if (JSON.stringify(merged) !== JSON.stringify(cust.prices || {})) {
                        changed = true;
                        const nowApplyMs = Math.max(Date.now(), incTs);
                        cust._updatedAtMs = Math.max(Number(cust._updatedAtMs) || 0, nowApplyMs);
                        cust._pricesUpdatedAtMs = nowApplyMs;
                    }
                    cust.prices = merged;
                }
                if (incTs > 0) cust._lastSyncedNtfyPriceTs = incTs;
                if (item.effectiveDates && typeof item.effectiveDates === 'object') {
                    priceControlEffectiveDates[rowKey] = item.effectiveDates;
                    const cleanEff = formatEffectiveDateClean(item.effectiveDates);
                    if (cleanEff) cust.priceEffectiveDate = cleanEff;
                }
                if (Array.isArray(item.historyEntries) && item.historyEntries.length > 0) {
                    if (!Array.isArray(priceControlHistoryMap[rowKey])) priceControlHistoryMap[rowKey] = [];
                    const existIds = new Set(priceControlHistoryMap[rowKey].map(h => String(h.id || '')));
                    item.historyEntries.forEach(h => {
                        if (h && !existIds.has(String(h.id || ''))) priceControlHistoryMap[rowKey].unshift(h);
                    });
                }
            }
        }
    });

    if (Array.isArray(pkt.auditEntries) && pkt.auditEntries.length > 0) {
        const byKey = new Map();
        const addLog = (e) => {
            if (!e) return;
            const k = e.id ? String(e.id) : `${e.customerRow || ''}_${e.fieldKey || e.code}_${e.changedAt || ''}_${e.newPrice}`;
            if (!byKey.has(k)) byKey.set(k, e);
        };
        pkt.auditEntries.forEach(addLog);
        (priceControlAuditLog || []).forEach(addLog);
        priceControlAuditLog = Array.from(byKey.values()).sort((a, b) => {
            const ta = a.changedAtIso ? Date.parse(a.changedAtIso) : (Number(a.id) || 0);
            const tb = b.changedAtIso ? Date.parse(b.changedAtIso) : (Number(b.id) || 0);
            return tb - ta;
        }).slice(0, 1000);
        savePriceAuditLogData();
    }

    if (changed) {
        savePriceAuditLogData();
        saveCustomersData(false);
        if (currentLoggedCustomer && !currentLoggedCustomer.isAdmin) {
            const refreshed = customersList.find(c =>
                String(c.id) === String(currentLoggedCustomer.id) ||
                String(c.username || '').toLowerCase() === String(currentLoggedCustomer.username || '').toLowerCase()
            );
            if (refreshed) {
                currentLoggedCustomer = refreshed;
                try { safeSetStorage(STORAGE_KEY_CURRENT_CUST_SESSION, JSON.stringify(sanitizeSessionUser(refreshed)), true); } catch (e) {}
            }
        }
        if (typeof renderCart === 'function') renderCart();
        if (typeof renderAdminCustomersList === 'function') renderAdminCustomersList();
        if (typeof renderAdminPricesControlTable === 'function') renderAdminPricesControlTable();
        if (typeof renderAdminPriceTabCustomerSearchResults === 'function') renderAdminPriceTabCustomerSearchResults();
        if (typeof renderPriceControlAuditLogTable === 'function') renderPriceControlAuditLogTable();
    }
    return changed;
}

async function publishMainPriceRowsToNtfy(rowItems, auditEntries = []) {
    return false; // בוטל: שירות ציבורי. המחירון נשמר בשרת בלבד.
    if (!Array.isArray(rowItems) || rowItems.length === 0) return false;
    let okAny = false;
    const batchSize = 12;
    for (let i = 0; i < rowItems.length; i += batchSize) {
        const slice = rowItems.slice(i, i + batchSize);
        const pkt = {
            op: 'price_patch',
            pktId: 'mp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
            deviceId: PRICE_DEVICE_ID_MAIN,
            ts: Date.now(),
            rows: slice,
            auditEntries: i === 0 ? (auditEntries || []).slice(0, 20) : []
        };
        _seenMainPricePktIds.add(pkt.pktId);
        try {
            const r = await fetch('https://ntfy.sh/' + PRICE_NTFY_TOPIC_MAIN, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
                body: JSON.stringify(pkt),
                keepalive: true
            });
            if (r.ok) okAny = true;
        } catch (e) {}
    }
    return okAny;
}

async function pollMainPriceNtfyHistory() { return false; } // בוטל: המחירון נמשך מהשרת
async function _legacyPollMainPriceNtfyHistory() {
    try {
        const res = await fetch('https://ntfy.sh/' + PRICE_NTFY_TOPIC_MAIN + '/json?poll=1&since=72h', { cache: 'no-store' });
        if (!res.ok) return false;
        const txt = await res.text();
        if (!txt) return false;
        let any = false;
        const lines = txt.trim().split(String.fromCharCode(10));
        for (let i = 0; i < lines.length; i++) {
            try {
                const ev = JSON.parse(lines[i]);
                if (ev && ev.event === 'message' && ev.message) {
                    const pkt = JSON.parse(ev.message);
                    if (applyIncomingMainPricePacket(pkt)) any = true;
                }
            } catch (e) {}
        }
        return any;
    } catch (e) {
        return false;
    }
}

function startMainPriceNtfyRealtimeStream() {
    return; // בוטל: שירות ציבורי
    if (typeof window.EventSource !== 'function') return;
    if (_mainPriceNtfyEs && (_mainPriceNtfyEs.readyState === 0 || _mainPriceNtfyEs.readyState === 1)) return;
    if (_mainPriceNtfyEs) { try { _mainPriceNtfyEs.close(); } catch (e) {} }
    try {
        const es = new window.EventSource('https://ntfy.sh/' + PRICE_NTFY_TOPIC_MAIN + '/sse?since=12h');
        es.onmessage = function(ev) {
            try {
                const parsed = JSON.parse(ev.data);
                if (parsed && parsed.event === 'message' && parsed.message) {
                    const pkt = JSON.parse(parsed.message);
                    applyIncomingMainPricePacket(pkt);
                }
            } catch (e) {}
        };
        es.onerror = function() {
            try { es.close(); } catch (e) {}
            _mainPriceNtfyEs = null;
            setTimeout(startMainPriceNtfyRealtimeStream, 4000);
        };
        _mainPriceNtfyEs = es;
    } catch (e) {}
}

let _resolvedFirebaseBaseUrl = null;
let _lastSyncedFirebaseUpdatedAt = "";
const _localDirtyPriceRows = new Set();
async function resolveFirebaseControlBaseUrl(forceProbe = false) {
    if (_resolvedFirebaseBaseUrl && !forceProbe) return _resolvedFirebaseBaseUrl;
    for (const baseUrl of PRICE_CONTROL_FIREBASE_URLS) {
        try {
            const res = await fetch(baseUrl + "/klil_golan_state.json?t=" + Date.now(), { cache: "no-store" });
            if (res.ok) {
                _resolvedFirebaseBaseUrl = baseUrl;
                return baseUrl;
            }
        } catch (err) {}
    }
    return PRICE_CONTROL_FIREBASE_URL;
}

async function syncPricesFromFirebaseControl(forceRefresh = false) {
    if (_firebasePricesSyncStarted && !forceRefresh) return false;
    _firebasePricesSyncStarted = true;
    startMainPriceNtfyRealtimeStream();
    const ntfyChanged = await pollMainPriceNtfyHistory();
    try {
        let data = await fetchMainPriceControlFromSupabase();
        if (!data || typeof data !== 'object') {
            for (const baseUrl of PRICE_CONTROL_FIREBASE_URLS) {
                for (const path of ["/klil_golan_state.json", "/price_control_state.json"]) {
                    try {
                        const res = await fetch(baseUrl + path + "?t=" + Date.now(), { cache: "no-store" });
                        if (res.ok) {
                            const d = await res.json();
                            if (d && typeof d === 'object') {
                                data = d;
                                _resolvedFirebaseBaseUrl = baseUrl;
                                break;
                            }
                        }
                    } catch (err) {}
                }
                if (data) break;
            }
        }
        if (!data || typeof data !== 'object') return ntfyChanged;
        if (data.updatedAt) _lastSyncedFirebaseUpdatedAt = String(data.updatedAt);
        const cloudEditsTsMap = (data.editsUpdatedAt && typeof data.editsUpdatedAt === 'object') ? data.editsUpdatedAt : {};
        const cloudGlobalTs = data.updatedAt ? (Date.parse(data.updatedAt) || 0) : 0;
        const edits = data.edits || {};
        if (data.effectiveDates && typeof data.effectiveDates === 'object') {
            priceControlEffectiveDates = data.effectiveDates;
        }
        loadPriceAuditLogData();
        if (data.priceHistory && typeof data.priceHistory === 'object') {
            priceControlHistoryMap = { ...priceControlHistoryMap, ...data.priceHistory };
        }
        if (Array.isArray(data.priceAuditLog)) {
            const byKey = new Map();
            const addLog = (e) => {
                if (!e) return;
                const k = e.id ? String(e.id) : `${e.customerRow || ''}_${e.fieldKey || e.code}_${e.changedAt || ''}_${e.newPrice}`;
                if (!byKey.has(k)) byKey.set(k, e);
            };
            data.priceAuditLog.forEach(addLog);
            (priceControlAuditLog || []).forEach(addLog);
            priceControlAuditLog = Array.from(byKey.values()).sort((a, b) => {
                const ta = a.changedAtIso ? Date.parse(a.changedAtIso) : (Number(a.id) || 0);
                const tb = b.changedAtIso ? Date.parse(b.changedAtIso) : (Number(b.id) || 0);
                return tb - ta;
            }).slice(0, 1000);
            savePriceAuditLogData();
        }

        const customList = Array.isArray(data.customCustomers) ? data.customCustomers : [];
        let changed = false;

        Object.keys(edits).forEach(rowKey => {
            const rowEdits = edits[rowKey];
            if (!rowEdits || typeof rowEdits !== 'object') return;
            const cust = klilFindCustomerByPriceRowKey(rowKey);
            if (cust) {
                if (_localDirtyPriceRows.has(String(rowKey))) return;
                const fbRowTs = Number(cloudEditsTsMap[String(rowKey)]) || cloudGlobalTs || 0;
                const lastSyncedFbTs = Number(cust._lastSyncedFbRowTs) || 0;
                const localRowTs = Number(cust._pricesUpdatedAtMs) || 0;
                const cloudHasNewer = (fbRowTs > 0 && fbRowTs !== lastSyncedFbTs) || localRowTs === 0 || fbRowTs >= localRowTs;
                if (cloudHasNewer) {
                    const merged = mergePricesPreserveNonEmpty(cust.prices || {}, rowEdits);
                    if (JSON.stringify(merged) !== JSON.stringify(cust.prices || {})) {
                        changed = true;
                        const nowApplyMs = Math.max(Date.now(), fbRowTs);
                        cust._updatedAtMs = Math.max(Number(cust._updatedAtMs) || 0, nowApplyMs);
                        cust._pricesUpdatedAtMs = nowApplyMs;
                    }
                    if (fbRowTs > 0) cust._lastSyncedFbRowTs = fbRowTs;
                    cust.prices = merged;
                    const effVal = priceControlEffectiveDates ? priceControlEffectiveDates[String(rowKey)] : null;
                    const cleanEff = formatEffectiveDateClean(effVal);
                    if (cleanEff) cust.priceEffectiveDate = cleanEff;
                }
            }
        });

        customList.forEach((cc, i) => {
            if (!cc || !cc.name) return;
            const bLow = String(cc.name).trim().toLowerCase();
            const existing = customersList.find(c =>
                (cc.accountKey && c.accountKey && String(c.accountKey) === String(cc.accountKey)) ||
                String(c.businessName || '').trim().toLowerCase() === bLow
            );
            if (existing) {
                if (cc.prices) {
                    const merged = mergePricesPreserveNonEmpty(existing.prices || {}, cc.prices);
                    if (JSON.stringify(merged) !== JSON.stringify(existing.prices || {})) changed = true;
                    existing.prices = merged;
                }
            } else {
                const ph = String(cc.phone || '').trim();
                const d = normalizePhoneDigits(ph || cc.taxId || String(2000 + i));
                customersList.push({
                    id: 2000 + i + (cc.row ? Number(cc.row) : 0),
                    username: normalizePhoneNoHyphen(ph) || ('cust_fb_' + (i + 1)),
                    password: 'kg' + (d.slice(-4).padStart(4, '0')),
                    businessName: cc.name,
                    contactName: cc.shortName || cc.name,
                    companyId: cc.taxId || '',
                    phone: normalizePhoneNoHyphen(ph),
                    email: '',
                    deliveryLocation: [cc.address, cc.city].filter(Boolean).join(', '),
                    accountKey: cc.accountKey || '',
                    prices: normalizePriceKeysObj(cc.prices),
                    approved: true,
                    active: true,
                    registeredAt: '29/11/2026',
                    notes: 'סונכרן מאתר בקרת המחירים'
                });
                changed = true;
            }
        });

        if (changed) {
            saveCustomersData(false);
            if (currentLoggedCustomer && !currentLoggedCustomer.isAdmin) {
                const refreshed = customersList.find(c =>
                    String(c.id) === String(currentLoggedCustomer.id) ||
                    String(c.username || '').toLowerCase() === String(currentLoggedCustomer.username || '').toLowerCase()
                );
                if (refreshed) {
                    currentLoggedCustomer = refreshed;
                    try { safeSetStorage(STORAGE_KEY_CURRENT_CUST_SESSION, JSON.stringify(sanitizeSessionUser(refreshed)), true); } catch (e) {}
                }
            }
        }
        if (typeof renderCart === 'function') renderCart();
        if (typeof renderAdminCustomersList === 'function') renderAdminCustomersList();
        if (typeof renderAdminPricesControlTable === 'function') renderAdminPricesControlTable();
        if (typeof renderAdminPriceTabCustomerSearchResults === 'function') renderAdminPriceTabCustomerSearchResults();
        if (typeof renderPriceControlAuditLogTable === 'function') renderPriceControlAuditLogTable();
        return changed || ntfyChanged;
    } catch (e) {
        return ntfyChanged;
    }
}
window.syncPricesFromFirebaseControl = syncPricesFromFirebaseControl;

try {
    if (typeof window.BroadcastChannel === 'function') {
        const pricesSyncBc = new window.BroadcastChannel('klil_golan_prices_sync_v1');
        pricesSyncBc.onmessage = function() {
            loadCustomersData();
            syncPricesFromFirebaseControl(true);
        };
    }
} catch (e) {}

window.addEventListener('storage', function(ev) {
    if (ev && (ev.key === 'klil_golan_prices_cloud_ping_v1' || ev.key === 'klil_golan_price_control_edits_v1')) {
        loadCustomersData();
        syncPricesFromFirebaseControl(true);
    }
});

document.addEventListener('visibilitychange', function() {
    if (!document.hidden) {
        syncPricesFromFirebaseControl(true);
    }
});
window.addEventListener('focus', function() {
    syncPricesFromFirebaseControl(true);
});

let _fbFastCheckBusy = false;
async function fastCheckFirebasePricesUpdate() {
    if (_fbFastCheckBusy || document.hidden) return;
    const t = klilPriceTokens();
    if (!t.admin && !t.cust) return;
    _fbFastCheckBusy = true;
    try {
        const r = await klilPriceRpc('klil_prices_stamp', {});
        if (r && r.ok && r.updatedAt && String(r.updatedAt) !== String(_lastSyncedSupabasePriceUpdatedAt || '')) {
            await syncPricesFromFirebaseControl(true);
        }
    } catch (e) {
    } finally {
        _fbFastCheckBusy = false;
    }
}
setInterval(fastCheckFirebasePricesUpdate, 15000);

async function pushAllPricesToFirebaseControl(touchedRowNums = null) {
    let ntfyPushed = false;
    try {
        loadPriceAuditLogData();
        const touchedSetNtfy = Array.isArray(touchedRowNums) ? new Set(touchedRowNums.map(r => String(r))) : null;
        const rowsForNtfy = [];
        customersList.forEach(c => {
            const rn = c && c.prices ? klilPriceRowKey(c) : null;
            if (rn) {
                if ((touchedSetNtfy && touchedSetNtfy.has(rn)) || _localDirtyPriceRows.has(rn)) {
                    rowsForNtfy.push({
                        row: /^\d+$/.test(rn) ? Number(rn) : rn,
                        accountKey: c.accountKey || '',
                        businessName: c.businessName || '',
                        ts: Number(c._pricesUpdatedAtMs) || Date.now(),
                        prices: normalizePriceKeysObj(c.prices),
                        effectiveDates: priceControlEffectiveDates[rn] || c.priceEffectiveDate || '',
                        historyEntries: (priceControlHistoryMap[rn] || []).slice(0, 10)
                    });
                }
            }
        });
        if (rowsForNtfy.length > 0) {
            ntfyPushed = await publishMainPriceRowsToNtfy(rowsForNtfy, (priceControlAuditLog || []).slice(0, 15));
        }
        let curState = await fetchMainPriceControlFromSupabase();
        if (!curState || typeof curState !== 'object') curState = {};
        const edits = (curState.edits && typeof curState.edits === 'object') ? { ...curState.edits } : {};
        const editsUpdatedAt = (curState.editsUpdatedAt && typeof curState.editsUpdatedAt === 'object') ? { ...curState.editsUpdatedAt } : {};
        const touchedSet = Array.isArray(touchedRowNums) ? new Set(touchedRowNums.map(r => String(r))) : null;
        const pushNowMs = Date.now();
        customersList.forEach(c => {
            const rowNum = c && c.prices ? klilPriceRowKey(c) : null;
            if (rowNum) {
                const localTs = Number(c._pricesUpdatedAtMs) || 0;
                const cloudTs = Number(editsUpdatedAt[rowNum]) || 0;
                if ((touchedSet && touchedSet.has(rowNum)) || _localDirtyPriceRows.has(rowNum) || localTs > cloudTs || !edits[rowNum]) {
                    const nextTs = Math.max(pushNowMs, localTs, cloudTs + 1);
                    edits[rowNum] = normalizePriceKeysObj(c.prices);
                    editsUpdatedAt[rowNum] = nextTs;
                    c._lastSyncedFbRowTs = nextTs;
                    c._pricesUpdatedAtMs = nextTs;
                }
            }
        });
        const mergedEff = { ...(curState.effectiveDates || {}), ...(priceControlEffectiveDates || {}) };
        const mergedHist = { ...(curState.priceHistory || {}), ...(priceControlHistoryMap || {}) };
        const byKey = new Map();
        const addLog = (e) => {
            if (!e) return;
            const k = e.id ? String(e.id) : `${e.customerRow || ''}_${e.fieldKey || e.code}_${e.changedAt || ''}_${e.newPrice}`;
            if (!byKey.has(k)) byKey.set(k, e);
        };
        (priceControlAuditLog || []).forEach(addLog);
        (Array.isArray(curState.priceAuditLog) ? curState.priceAuditLog : []).forEach(addLog);
        const mergedAuditLog = Array.from(byKey.values()).sort((a, b) => {
            const ta = a.changedAtIso ? Date.parse(a.changedAtIso) : (Number(a.id) || 0);
            const tb = b.changedAtIso ? Date.parse(b.changedAtIso) : (Number(b.id) || 0);
            return tb - ta;
        }).slice(0, 1000);

        const payload = {
            ...curState,
            edits,
            editsUpdatedAt,
            effectiveDates: mergedEff,
            priceHistory: mergedHist,
            priceAuditLog: mergedAuditLog,
            updatedAt: new Date().toISOString()
        };
        const sbOk = await upsertMainPriceControlToSupabase(payload);
        const fbOk = false; // Firebase כבר לא בשימוש
        if (sbOk || fbOk) {
            _lastSyncedFirebaseUpdatedAt = String(payload.updatedAt || '');
            _localDirtyPriceRows.clear();
            try { safeSetStorage('klil_golan_prices_cloud_ping_v1', String(Date.now())); } catch (e) {}
            try {
                if (typeof window.BroadcastChannel === 'function') {
                    const bc = new window.BroadcastChannel('klil_golan_prices_sync_v1');
                    bc.postMessage({ type: 'prices_updated', ts: Date.now() });
                    bc.close();
                }
            } catch (e) {}
        }
        return sbOk || fbOk || ntfyPushed;
    } catch (e) {
        return ntfyPushed;
    }
}
window.pushAllPricesToFirebaseControl = pushAllPricesToFirebaseControl;

function loadCustomersData() {
    // הוחלף ב-klil-auth.js (לקוחות נטענים מהשרת)
    if (!Array.isArray(customersList)) customersList = [];
}

// =========================================================
// מנוע חישוב מחירים לפי מחירון הלקוח + מע"מ (18%)
// =========================================================
let activePricingCustomerIdOverride = null;

function getPricingCustomerForActiveOrder(ordObj = null) {
    if (!customersList || customersList.length === 0) loadCustomersData();
    if (ordObj) {
        const oUser = String(ordObj.customerUsername || '').trim().toLowerCase();
        const oBiz = String(ordObj.businessName || '').trim().toLowerCase();
        const foundOrdCust = customersList.find(c =>
            (oUser && String(c.username || '').trim().toLowerCase() === oUser) ||
            (oBiz && String(c.businessName || '').trim().toLowerCase() === oBiz)
        );
        if (foundOrdCust) return foundOrdCust;
    }
    if (activePricingCustomerIdOverride) {
        const over = customersList.find(c => String(c.id) === String(activePricingCustomerIdOverride));
        if (over) return over;
    }
    if (currentLoggedCustomer && !currentLoggedCustomer.isAdmin) {
        const foundLogged = customersList.find(c =>
            String(c.id) === String(currentLoggedCustomer.id) ||
            String(c.username || '').toLowerCase() === String(currentLoggedCustomer.username || '').toLowerCase() ||
            String(c.businessName || '').toLowerCase() === String(currentLoggedCustomer.businessName || '').toLowerCase()
        );
        if (foundLogged) return foundLogged;
    }
    const bName = (document.getElementById('businessName')?.value || '').trim().toLowerCase();
    if (bName && !bName.startsWith('מנהל:')) {
        const byName = customersList.find(c => String(c.businessName || '').trim().toLowerCase() === bName);
        if (byName) return byName;
    }
    return null;
}
window.getPricingCustomerForActiveOrder = getPricingCustomerForActiveOrder;

function selectPricingCustomerForOrder(custId) {
    activePricingCustomerIdOverride = custId || null;
    const cust = customersList.find(c => String(c.id) === String(custId));
    if (cust) {
        const bIn = document.getElementById('businessName');
        const dIn = document.getElementById('deliveryLocation');
        if (bIn) bIn.value = cust.businessName || '';
        if (dIn && cust.deliveryLocation) dIn.value = cust.deliveryLocation;
        updateActiveOrderBanner();
    }
    renderCart();
}
window.selectPricingCustomerForOrder = selectPricingCustomerForOrder;

function isLargeBeamProfile(desc, cat, itemWeight6m, itemId) {
    const idStr = String(itemId || '').trim();
    if (idStr === '79' || idStr === '80' || idStr === '85' || idStr === '88') return true;
    const sku = String(cat || '').toUpperCase().trim();
    if (sku === 'KGP1263' || sku === 'KGP1267' || sku === 'KGP1281' || sku === 'KGP1285') return true;
    return false;
}

// מק"ט שיש לו קוד פריט קבוע במחירון הלקוחות (יורם 16.12.2026): KGPL7999 מתומחר רק כ-PT30,
// לפי מחירון הלקוח, ואם אין לו מחיר: מחירון הבסיס. המחירון הכללי לא חל עליו.
const KLIL_SKU_PRICE_CODE = { 'KGPL7999': 'PT30' };
window.KLIL_SKU_PRICE_CODE = KLIL_SKU_PRICE_CODE;
function skuPriceCodeForItem(item) {
    const k = KLIL_SKU_PRICE_CODE[String(item?.cat || '').toUpperCase().trim()];
    return (k && (KLIL_PRICE_ITEMS_META || []).some(m => m && m.key === k)) ? k : null;
}
// לבן בסיסטמות (יורם 17.12.2026): בסיסטמות ללבן יש מחיר משלו, קוד A20. בפרגולות הלבן נשאר A40.
// A20 שייך רק לסיסטמות ורק ללבן (9016). השם הישן A20 = פסיבציה בוטל.
const KLIL_WIN_WHITE_META = { key: 'A20', code: 'A20', label: 'לבן (סיסטמות)', unitType: 'kg' };
window.KLIL_WIN_WHITE_META = KLIL_WIN_WHITE_META;
// 18.12 (יורם): במחירון הסיסטמות של קליל IRON = A50 ומטאל = A70 (בפרגולות הם קוד אחד A50/A70), אילגון = AN220
const KLIL_WIN_CODES_META = {
    A20: KLIL_WIN_WHITE_META,
    A50: { key: 'A50', code: 'A50', label: 'IRON (סיסטמות)', unitType: 'kg' },
    A70: { key: 'A70', code: 'A70', label: 'מטאל (סיסטמות)', unitType: 'kg' }
};
window.KLIL_WIN_CODES_META = KLIL_WIN_CODES_META;
function klilWinRemapCode(code, color) {
    const col = String(color == null ? '' : color).toLowerCase().trim();
    if (code === 'A20' || code === 'AN220') return code;
    if (code === 'BA00' || code === 'RAW_IMPORT') return 'A00';
    if (/איירון|iron|מגורען/.test(col) || col === 'a50') return 'A50';
    if (code === 'A50_A70' || code === 'A70' || code === 'A50') return 'A70';
    if (code === 'BA40') {
        let g = null;
        try { g = (window.KlilColors && typeof window.KlilColors.group === 'function') ? window.KlilColors.group(color) : null; } catch (e) {}
        if (g === 'A50_A70' || /9006|9007|1035|1200|מטאל|metallic/.test(col) || col === 'a70') return 'A70';
        return 'A40';
    }
    if (code === 'A01' && /אילגון|אנוד/.test(col)) return 'AN220';
    return code;
}
function klilIsWindowsLine(item) {
    try {
        const D = window.KlilDivisions;
        if (!D) return false;
        if (item && (item.itemId || item.id) && typeof D.isWindowsItem === 'function') return !!D.isWindowsItem(item);
        if (item && item.__division) return item.__division === 'windows';
        if (typeof D.current === 'function') return D.current() === 'windows';
        const cd = typeof D.cartDiv === 'function' ? D.cartDiv() : null;
        return (cd && typeof cd === 'object' ? cd.division : cd) === 'windows';
    } catch (e) { return false; }
}
function klilIsPlainWhite(color) {
    const raw = String(color == null ? '' : color).trim();
    if (!raw) return false;
    try {
        if (window.KlilColors && typeof window.KlilColors.find === 'function') {
            const c = window.KlilColors.find(raw);
            if (c) return /^9016(\s|$)/.test(String(c.name || '').trim());
        }
    } catch (e) {}
    const c = raw.toLowerCase();
    if (c === 'a20') return true;
    if (c.includes('שבור') || c.includes('9010')) return false;
    return c === 'לבן' || /(^|\D)9016(\D|$)/.test(c);
}
window.klilIsPlainWhite = klilIsPlainWhite;
function detectPriceCodeForItem(item, defaultColor = 'לבן') {
    const code = detectPriceCodeForItemBase(item, defaultColor);
    if (!klilIsWindowsLine(item)) return code;
    if (item && item.codeManual) return code === 'A50_A70' ? 'A70' : code;
    return klilWinRemapCode(code, (item && item.color) || defaultColor || 'לבן');
}
function detectPriceCodeForItemBase(item, defaultColor = 'לבן') {
    if (!(item && item.priceCode)) { const sk = skuPriceCodeForItem(item); if (sk) return sk; }
    const _winLine = klilIsWindowsLine(item);
    if (_winLine && !(item && item.codeManual) && klilIsPlainWhite(item?.color || defaultColor || 'לבן')) return 'A20';
    if (item && item.priceCode) {
        if (item.priceCode === 'RAW_IMPORT') return 'A00';
        if (item.priceCode === 'A20' && !_winLine) return 'A40';
        return item.priceCode;
    }
    const desc = String(item?.desc || '').toLowerCase();
    const cat = String(item?.cat || '').toUpperCase();
    const col = String(item?.color || defaultColor || 'לבן').toLowerCase().trim();
    const qty = Number(item?.qty) || 1;
    const len = Number(item?.length) || 6;
    const wt = Number(item?.weight) || 0;
    const weight6m = (wt > 0 && qty > 0 && len > 0) ? (wt / (qty * (len / 6))) : 0;

    if (desc.includes('מסרק') && desc.includes('טריקה')) return 'MT40';
    if (desc.includes('מחורץ') || cat === 'KGP1312') return 'M40';

    // רשימת צבעים סגורה (14.12.2026): צבע מהרשימה קובע את קבוצת המחיר במחירון הלקוח
    const listGroup = (window.KlilColors && typeof window.KlilColors.group === 'function') ? window.KlilColors.group(item?.color || defaultColor) : null;
    if (listGroup === 'ANOD') return (KLIL_PRICE_ITEMS_META || []).some(m => m && m.key === 'AN220') ? 'AN220' : 'ANOD';
    if (listGroup) {
        const hasKey = (k) => (KLIL_PRICE_ITEMS_META || []).some(m => m && m.key === k);
        if (isLargeBeamProfile(desc, cat, weight6m, item?.itemId || item?.id)) {
            if (listGroup === 'A00' && hasKey('BA00')) return 'BA00';
            if ((listGroup === 'A40' || listGroup === 'A50_A70') && hasKey('BA40')) return 'BA40';
        }
        if (hasKey(listGroup)) return listGroup;
    }
    // שורה בלי משקל (למשל לפני שהוזנה כמות) ובלי צבע מהרשימה: כמו קודם
    if (wt <= 0) return 'M40';

    const isRaw = col.includes('מיל') || col.includes('ללא ציפוי') || col.includes('ללא צבע') || col.includes('בלי ציפוי') || col.includes('טבעי') || col.includes('גולמי') || col.includes('יבוא מחסן') || col.includes('mill finish') || col.includes('m.f') || /(?:^|[\s\-\/,])mf(?:$|[\s\-\/,])/i.test(col) || col === 'a00' || col === '00';
    const isPass = col.includes('פסיבצי') || col.includes('פאסיבצי') || col.includes('passiv') || col === 'a01' || col === 'ao1' || col.includes('אילגון') || col.includes('כסף') || col.includes('ברונזה');
    const isWoodImp = (col.includes('עץ') && (col.includes('יבוא') || col.includes('ייבוא'))) || col === 'v60';
    const isWoodLocal = col.includes('עץ') || col.includes('אלון') || col.includes('אגוז') || col === 'a60';
    const startsWithIorF = /(?:^|[\s\-\/,])[if][0-9a-z_-]*/i.test(col);
    const isMetallic = col.includes('9006') || col.includes('9007') || col.includes('1035') || col.includes('1200') || col.includes('מטאל') || col.includes('metallic') || col.includes('מגורען') || col.includes('פיין') || col.includes('איירון') || col === 'a50' || col === 'a70' || startsWithIorF;

    // בדיקת מק"טים מותאמים שנוספו ע"י המנהל (לפי קוד, מפתח או מילות זיהוי)
    const customMatched = (KLIL_PRICE_ITEMS_META || []).find(m => {
        if (!m || !m.key) return false;
        const isDefaultKey = ['A40','A50_A70','A01','A60','V60','A00','BA00','BA40','M40','MT40','PASS_IMPORT'].concat(KLIL_IMPORT_CODES).includes(m.key);
        if (isDefaultKey) return false;
        const cLow = String(m.code || '').toLowerCase();
        const kLow = String(m.key || '').toLowerCase();
        if ((cLow && col.includes(cLow)) || (kLow && col.includes(kLow))) return true;
        if (Array.isArray(m.keywords)) {
            return m.keywords.some(kw => kw && col.includes(String(kw).toLowerCase()));
        }
        return false;
    });
    if (customMatched) return customMatched.key;

    const pickActive = (preferred) => {
        if (KLIL_PRICE_ITEMS_META.some(m => m.key === preferred)) return preferred;
        return (KLIL_PRICE_ITEMS_META[0] && KLIL_PRICE_ITEMS_META[0].key) ? KLIL_PRICE_ITEMS_META[0].key : preferred;
    };

    if (isLargeBeamProfile(desc, cat, weight6m, item?.itemId || item?.id)) {
        if (isRaw) return pickActive('BA00');
        if (!isWoodImp && !isWoodLocal && !isPass) return pickActive('BA40');
    }
    if (isPass) return pickActive('A01');
    if (isRaw) return pickActive('A00');
    if (isWoodImp) return pickActive('V60');
    if (isWoodLocal) return pickActive('A60');
    if (isMetallic) return pickActive('A50_A70');
    return pickActive('A40');
}
window.detectPriceCodeForItem = detectPriceCodeForItem;

// 30.12 (יורם): הזמנת יבוא נבחרת פעם אחת להזמנה (10 / 15 / 20 שנות אחריות). כל שורה מקבלת את קוד היבוא שלה:
// צבוע = קוד השנים, ללא ציפוי ואנודייז שחור = השורה שלהם במחירון היבוא. קוד שנבחר ידנית בשורה גובר
// פי לתריס ופלח מנוקב (סיסטמות, יורם 30.12): 8 ₪ למטר ביבוא, לפי הפרופיל
const KLIL_IMPORT_PROFILE_CODES = { '1243': 'IMP_PT', '1278': 'IMP_PT', '1638': 'IMP_PT', '1066': 'IMP_PT', '1692': 'IMP_PM' };
const KLIL_IMPORT_LIST_CODES = ['IMP_PT', 'IMP_PM']; // מחיר מהמחירון הרגיל של הלקוח ומחירון הבסיס, גם בשורת סיסטמות
function klilImportCodeFor(item, defaultColor) {
    const yr = item && item.importCode;
    if (!yr || !KLIL_IMPORT_YEAR_CODES.includes(yr)) return '';
    const has = (k) => (KLIL_PRICE_ITEMS_META || []).some(m => m && m.key === k);
    const pc = KLIL_IMPORT_PROFILE_CODES[String(item.itemId || item.id || '')];
    if (pc) return has(pc) ? pc : '';
    const base = detectPriceCodeForItem(Object.assign({}, item, { importCode: '' }), defaultColor);
    const painted = ['A40', 'A50_A70', 'BA40', 'A20', 'A50', 'A70'].includes(base);
    if (klilIsWindowsLine(item)) return painted ? yr : '';
    let out = '';
    if (base === 'A00' || base === 'BA00' || base === 'RAW_IMPORT') out = 'IMP_A00';
    else if (base === 'AN220' || base === 'ANOD') out = /שחור|black/i.test(String(item.color || defaultColor || '')) ? 'IMP_ANB' : '';
    else if (painted) out = yr;
    return out && has(out) ? out : '';
}
window.klilImportCodeFor = klilImportCodeFor;

function calculateOrderItemPricing(item, custObj, defaultColor = 'לבן') {
    if (item && item.importCode && !item.codeManual && !(Number(item.customUnitPrice) > 0) && !(Number(item.unitPrice) > 0)) {
        const ic = klilImportCodeFor(item, defaultColor);
        if (ic) item = Object.assign({}, item, { priceCode: ic, codeManual: true });
    }
    // מחירון כללי (14.12.2026): מחיר אחד למטר לכל הלקוחות. שורה = מחיר למטר × אורך × כמות
    // קוד שנבחר ידנית בשורה גובר על המחירון הכללי
    // 17.12: פרופיל חלונות ודלתות לא מתומחר במחירון הכללי של הפרגולות, רק במחירון החלונות
    const _isWinLine = !!(window.KlilDivisions && window.KlilDivisions.isWindowsItem && window.KlilDivisions.isWindowsItem(item));
    const genPerM = (!_isWinLine && !item?.codeManual && !skuPriceCodeForItem(item) && window.KlilColors && typeof window.KlilColors.perM === 'function') ? window.KlilColors.perM(item?.itemId || item?.id) : 0;
    if (!_isWinLine && (genPerM > 0 || (item?.unitType === 'perm' && !item?.priceCode))) {
        let up = Number(item?.customUnitPrice);
        if (!(up > 0)) up = genPerM > 0 ? genPerM : (Number(item?.unitPrice) || 0);
        const gq = Number(item?.qty) || 0, gl = Number(item?.length) || 6;
        return { codeKey: 'GEN', displayCode: 'כללי', label: 'מחירון כללי', unitType: 'perm', unitLabel: '₪/מ׳',
                 unitPrice: Number(up.toFixed(2)), lineSubtotal: Number((up * gq * gl).toFixed(2)) };
    }
    let codeKey = detectPriceCodeForItem(item, defaultColor);
    if (codeKey === 'ANOD') {
        const ap = Number(item?.customUnitPrice) > 0 ? Number(item.customUnitPrice) : 0;
        return { codeKey: 'ANOD', displayCode: 'ANOD', label: 'אנודייז', unitType: 'kg', unitLabel: '₪/ק״ג',
                 unitPrice: Number(ap.toFixed(2)), lineSubtotal: Number((ap * (Number(item?.weight) || 0)).toFixed(2)) };
    }
    if (codeKey === 'RAW_IMPORT') codeKey = 'A00';
    const meta = KLIL_WIN_CODES_META[codeKey] || KLIL_PRICE_ITEMS_META.find(m => m.key === codeKey) || KLIL_PRICE_ITEMS_META[0];
    // חלונות ודלתות: מחירון חלונות של הלקוח (אותם קודי צבע, מחיר משלו)
    const _divWin = !!(window.KlilDivisions && window.KlilDivisions.isWindowsItem && window.KlilDivisions.isWindowsItem(item)) && !KLIL_IMPORT_LIST_CODES.includes(codeKey);
    const prices = _divWin ? normalizePriceKeysObj(window.KlilDivisions.customerWindowsPrices(custObj))
        : ((custObj && custObj.prices) ? normalizePriceKeysObj(custObj.prices) : {});
    let unitPrice = Number(item?.customUnitPrice);
    if (!(unitPrice > 0) && Number(item?.unitPrice) > 0) {
        unitPrice = Number(item.unitPrice);
    }
    if (!(unitPrice > 0) && _divWin) {
        // 18.12: סיסטמות לפי מחירון קליל: קבוצת הסדרה × קוד הצבע (אישי של הלקוח, אחרת בסיסי)
        let wv;
        try { wv = window.KlilDivisions.windowsLinePrice ? window.KlilDivisions.windowsLinePrice(item, codeKey, custObj) : undefined; } catch (e) {}
        unitPrice = (wv !== undefined && wv !== null && !isNaN(Number(wv))) ? Number(wv) : 0;
    }
    if (!(unitPrice > 0) && !_divWin) {
        let pVal = prices[codeKey];
        if ((pVal === null || pVal === undefined || pVal === '') && codeKey === 'PASS_IMPORT') {
            pVal = prices['A01'];
        }
        // אין ללקוח מחיר לקוד: מחיר הבסיס של המחירון (למשל קוד חדש שנוסף)
        if (pVal === null || pVal === undefined || pVal === '' || isNaN(Number(pVal))) {
            try {
                const base = _divWin ? normalizePriceKeysObj(window.KlilDivisions.windowsBase())
                    : (window.getBasePriceListTemplate ? window.getBasePriceListTemplate() : {});
                const bv = base ? base[codeKey] : null;
                if (bv !== null && bv !== undefined && bv !== '' && !isNaN(Number(bv))) pVal = Number(bv);
            } catch (e) {}
        }
        unitPrice = (pVal !== null && pVal !== undefined && !isNaN(Number(pVal))) ? Number(pVal) : 0;
    }
    const qty = Number(item?.qty) || 0;
    const len = Number(item?.length) || 6;
    const weight = Number(item?.weight) || 0;

    let lineSubtotal = 0;
    if (unitPrice > 0) {
        if (meta.unitType === 'unit6m') {
            lineSubtotal = unitPrice * qty * (len / 6);
        } else if (meta.unitType === 'perm') {
            lineSubtotal = unitPrice * qty * len;
        } else {
            lineSubtotal = unitPrice * weight;
        }
    }

    return {
        codeKey,
        displayCode: meta.code,
        label: meta.label,
        unitType: meta.unitType,
        unitLabel: meta.unitType === 'unit6m' ? '₪/יח׳ 6מ׳' : (meta.unitType === 'perm' ? '₪/מ׳' : '₪/ק״ג'),
        unitPrice: Number(unitPrice.toFixed(2)),
        lineSubtotal: Number(lineSubtotal.toFixed(2))
    };
}
window.calculateOrderItemPricing = calculateOrderItemPricing;

function calculateOrderFinancialTotals(items, custObj, defaultColor = 'לבן') {
    let subtotal = 0;
    const itemBreakdowns = (items || []).map(it => {
        const p = calculateOrderItemPricing(it, custObj, defaultColor);
        subtotal += p.lineSubtotal;
        return p;
    });
    subtotal = Number(subtotal.toFixed(2));
    const vatAmount = Number((subtotal * KLIL_VAT_RATE).toFixed(2));
    const totalWithVat = Number((subtotal + vatAmount).toFixed(2));
    return {
        hasCustomerPricing: !!custObj && Object.values(custObj.prices || {}).some(v => Number(v) > 0),
        customerName: custObj ? custObj.businessName : '',
        subtotal,
        vatRatePct: Math.round(KLIL_VAT_RATE * 100),
        vatAmount,
        totalWithVat,
        itemBreakdowns
    };
}
window.calculateOrderFinancialTotals = calculateOrderFinancialTotals;

function formatIlsMoney(num) {
    return Number(num || 0).toLocaleString('he-IL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₪';
}
window.formatIlsMoney = formatIlsMoney;

function saveCustomersData(skipCloudPush = false) {
    const nowMs = Date.now();
    customersList = customersList.map(c => ({ ...c, _updatedAtMs: c._updatedAtMs || nowMs }));
    try {
        safeSetStorage(STORAGE_KEY_CUSTOMERS, JSON.stringify(customersList));
    } catch (e) {}
    updatePendingCustomersBadges();
    if (!skipCloudPush && window.KlilStorage) {
        window.KlilStorage.pushEntity('customers', customersList);
    }
}

function getPendingApprovalCustomersCount() {
    return customersList.filter(c => c.approved === false).length;
}

function updatePendingCustomersBadges() {
    const pendingCount = getPendingApprovalCustomersCount();
    const tabBadge = document.getElementById('pendingCustomersTabBadge');
    if (tabBadge) {
        tabBadge.textContent = pendingCount;
        tabBadge.style.background = pendingCount > 0 ? '#dc2626' : '#64748b';
    }
    const headerAlertBtn = document.getElementById('supplierHeaderPendingCustBtn');
    if (headerAlertBtn) {
        if (pendingCount > 0) {
            headerAlertBtn.style.display = 'inline-flex';
            headerAlertBtn.innerHTML = `⏳ ${pendingCount} לקוחות ממתינים לאישור הרשמה!`;
        } else {
            headerAlertBtn.style.display = 'none';
        }
    }
}

function formatIsoDateToDisplay(isoStr) {
    if (!isoStr) return '';
    const m = String(isoStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    return String(isoStr).trim();
}

function getShortDateDisplay(dateStr) {
    if (!dateStr) return '';
    return String(dateStr).split(',')[0].trim();
}

function normalizeStatusToFiveStages(rawStatus) {
    const s = String(rawStatus || '').trim();
    if (!s || s === 'חדשה' || s.includes('לא טופל') || s.includes('התקבלה') || s.includes('עודכנה')) return 'לא טופל';
    if (s.includes('צבע')) return 'נשלח לצבע';
    if (s.includes('מוכן') || s.includes('מוכנה') || s.includes('יצא')) return 'מוכן לאספקה';
    if (s.includes('סופק') || s.includes('סופקה')) return 'סופק';
    return 'בטיפול';
}

function loadOrdersRepositoryData() {
    try {
        const raw = safeGetStorage(STORAGE_KEY_ORDERS);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) {
                ordersRepository = parsed.map(o => ({
                    ...o,
                    status: normalizeStatusToFiveStages(o.status)
                }));
                return;
            }
        }
    } catch (e) {}

    ordersRepository = [];
}

function saveOrdersRepositoryData(skipCloudPush = false) {
    const nowMs = Date.now();
    ordersRepository = ordersRepository.map(o => ({ ...o, _updatedAtMs: o._updatedAtMs || nowMs }));
    try {
        safeSetStorage(STORAGE_KEY_ORDERS, JSON.stringify(ordersRepository));
    } catch (e) {}
    // הזמנות מסונכרנות דרך טבלת orders ב-Supabase (KlilSync), לא דרך klil_app_state
}

function allocateNextUniqueOrderNumber() {
    loadOrdersRepositoryData();
    let maxSeq = 1000;
    try {
        const savedSeq = parseInt(safeGetStorage(STORAGE_KEY_ORDER_SEQ), 10);
        if (!isNaN(savedSeq) && savedSeq > maxSeq) maxSeq = savedSeq;
    } catch (e) {}

    ordersRepository.forEach(o => {
        if (o.orderSeq && Number(o.orderSeq) > maxSeq) {
            maxSeq = Number(o.orderSeq);
        } else if (o.orderNumber) {
            const m = String(o.orderNumber).match(/(\d+)$/);
            if (m) {
                const n = parseInt(m[1], 10);
                if (!isNaN(n) && n > maxSeq) maxSeq = n;
            }
        }
    });

    const nextSeq = maxSeq + 1;
    try {
        safeSetStorage(STORAGE_KEY_ORDER_SEQ, String(nextSeq));
    } catch (e) {}
    return {
        orderNumber: 'KG-' + nextSeq,
        orderSeq: nextSeq
    };
}

async function allocateNextUniqueOrderNumberFromServer() {
    const localAlloc = allocateNextUniqueOrderNumber();
    let bestSeq = localAlloc.orderSeq;
    const client = window.supabaseClient || (typeof supabaseClient !== 'undefined' ? supabaseClient : null);
    if (client) {
        try {
            const { data, error } = await client.rpc('next_order_number');
            if (!error && data && data.order_number && data.order_seq) {
                const seqNum = Number(data.order_seq);
                const existsLocally = ordersRepository.some(o => o.orderNumber === String(data.order_number));
                if (!existsLocally && seqNum >= bestSeq) {
                    try { safeSetStorage(STORAGE_KEY_ORDER_SEQ, String(seqNum)); } catch (e) {}
                    return {
                        orderNumber: String(data.order_number),
                        orderSeq: seqNum
                    };
                }
            }
        } catch (e) {
            console.warn('[Supabase RPC next_order_number fallback]', e);
        }
        // אין קריאה ישירה לטבלת orders מהדפדפן: הטבלה נעולה, והמספר מגיע רק מהשרת (next_order_number) או מהמאגר המקומי
    }
    try { safeSetStorage(STORAGE_KEY_ORDER_SEQ, String(bestSeq)); } catch (e) {}
    return {
        orderNumber: 'KG-' + bestSeq,
        orderSeq: bestSeq
    };
}

// שורות הלקוחות ב"הזמנות": חמשת השלבים ועוד "בוטל" (בוטל לא נבלע ב"בטיפול")
const KLIL_ROW_STAGES = [
    { id: 'לא טופל', label: 'לא טופל', css: 'st-unhandled' },
    { id: 'בטיפול', label: 'בטיפול', css: 'st-inreview' },
    { id: 'נשלח לצבע', label: 'בצבע', css: 'st-sentpaint' },
    { id: 'מוכן לאספקה', label: 'מוכן', css: 'st-ready' },
    { id: 'סופק', label: 'סופק', css: 'st-delivered' },
    { id: 'בוטל', label: 'בוטל', css: 'st-cancelled' }
];
function klilRowStageId(statusStr) {
    const s = String(statusStr || '').trim();
    if (/^(בוטל|מבוטל|בוטלה)/.test(s)) return 'בוטל';
    return getStageMeta(s).id;
}

function getStageMeta(statusStr) {
    const norm = normalizeStatusToFiveStages(statusStr);
    return SUPPLIER_WORKFLOW_STAGES.find(st => st.id === norm) || SUPPLIER_WORKFLOW_STAGES[0];
}

// "סופק 13.12": תאריך האספקה ליד הסטטוס, רק בהזמנה שסופקה
function klilStageLabelWithDate(o) {
    const meta = getStageMeta(o && o.status);
    if (meta.id !== 'סופק') return meta.shortLabel;
    const iso = String((o && o.deliveredDateIso) || '').slice(0, 10);
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    let d = m ? `${m[3]}.${m[2]}` : '';
    if (!d && o && o.deliveredDate) { const m2 = String(o.deliveredDate).match(/^(\d{1,2})[\/.](\d{1,2})/); if (m2) d = `${m2[1].padStart(2,'0')}.${m2[2].padStart(2,'0')}`; }
    return d ? `${meta.shortLabel} ${d}` : meta.shortLabel;
}

function getStatusBadgeHtml(status) {
    const meta = getStageMeta(status);
    const lockNote = meta.locked ? ' (בטיפול ספק - נעול לשינוי)' : ' (פתוח לשינוי)';
    return `<span class="status-badge ${meta.css}">${meta.shortLabel}${lockNote}</span>`;
}

function getDeliveryDateBadgeHtml(o) {
    const dStr = o.deliveredDate || formatIsoDateToDisplay(o.deliveredDateIso || '');
    if (dStr) {
        return `<span class="delivery-date-badge">🚚 סופק: ${escapeXml(dStr)}</span>`;
    }
    return `<span class="delivery-date-badge pending">🚚 אספקה: טרם סופק</span>`;
}

function isOrderLockedForCustomerEdit(order) {
    if (isAdminAuthenticated) return false;
    return getStageMeta(order.status).locked;
}

function getOrderColorsList(order) {
    const colorsSet = new Set();
    if (order.defaultColor && String(order.defaultColor).trim()) {
        colorsSet.add(String(order.defaultColor).trim());
    }
    (order.items || []).forEach(it => {
        const c = String(it.color || order.defaultColor || 'לבן').trim();
        if (c) colorsSet.add(c);
    });
    return Array.from(colorsSet);
}

async function refreshSupplierOrdersNow(showNotice = false) {
    loadCustomersData();
    loadOrdersRepositoryData();
    updatePendingCustomersBadges();
    renderAdminOrdersRepository();
    renderAdminCustomersList();
    await syncCustomersAndOrdersWithSupabase();
    renderAdminOrdersRepository();
    renderAdminCustomersList();
    if (showNotice) {
        showToast(`🔄 נתוני ההזמנות והלקוחות רועננו! (${ordersRepository.length} הזמנות במאגר)`, 'success');
    }
}

async function syncCustomersAndOrdersWithSupabase() {
    const client = window.supabaseClient || (typeof supabaseClient !== 'undefined' ? supabaseClient : null);
    if (!client) return;
    try {
        const k = String(window.SUPABASE_ANON_KEY || client.supabaseKey || '');
        if (!k || k.includes('placeholder')) return;
    } catch (e) {}

    try {
        let { data: supaCusts, error: custErr } = await client.from('customers').select('*').is('deleted_at', null).order('id', { ascending: true });
        if (custErr) {
            const retryCust = await client.from('customers').select('*').order('id', { ascending: true });
            supaCusts = retryCust.data;
            custErr = retryCust.error;
        }
        if (!custErr && Array.isArray(supaCusts) && supaCusts.length > 0) {
            loadCustomersData();
            const byUser = new Map();
            customersList.forEach(c => byUser.set(String(c.username || '').toLowerCase(), c));
            supaCusts.forEach(c => {
                const uKey = String(c.username || '').trim().toLowerCase();
                if (!uKey) return;
                const existing = byUser.get(uKey) || {};
                const bName = String(c.business_name || existing.businessName || '').trim();
                const defMatch = (typeof DEFAULT_IMPORTED_CUSTOMERS !== 'undefined')
                    ? DEFAULT_IMPORTED_CUSTOMERS.find(imp =>
                        (imp.username && String(imp.username).trim().toLowerCase() === uKey) ||
                        (bName && String(imp.businessName || '').trim().toLowerCase() === bName.toLowerCase())
                    )
                    : null;
                byUser.set(uKey, {
                    ...existing,
                    id: existing.id || c.id || (defMatch ? defMatch.id : Date.now()),
                    username: String(c.username || '').trim(),
                    password: String(c.password || '').trim(),
                    businessName: bName,
                    contactName: String(c.contact_name || existing.contactName || (defMatch ? defMatch.contactName : '') || bName || '').trim(),
                    companyId: String(c.company_id || existing.companyId || (defMatch ? defMatch.companyId : '') || '').trim(),
                    phone: String(c.phone || existing.phone || (defMatch ? defMatch.phone : '') || '').trim(),
                    email: String(c.email || existing.email || '').trim(),
                    deliveryLocation: String(c.delivery_location || existing.deliveryLocation || (defMatch ? defMatch.deliveryLocation : '') || '').trim(),
                    accountKey: existing.accountKey || c.account_key || (defMatch ? defMatch.accountKey : '') || '',
                    sortCode: existing.sortCode || c.sort_code || (defMatch ? defMatch.sortCode : '') || '',
                    prices: mergePricesPreserveNonEmpty(defMatch ? defMatch.prices : {}, existing.prices || c.prices || {}),
                    missingFields: existing.missingFields || (defMatch ? defMatch.missingFields : undefined),
                    approved: c.approved !== undefined ? !!c.approved : (existing.approved !== false),
                    active: c.active !== false,
                    registeredAt: existing.registeredAt || new Date().toLocaleDateString('he-IL'),
                    notes: String(c.notes || existing.notes || '').trim()
                });
            });
            customersList = mergeCustomersWithPriceDefaults(Array.from(byUser.values()));
            saveCustomersData();
        }
    } catch (e) {}

    try {
        if (window.KlilSync && typeof window.KlilSync.pullOrders === 'function') await window.KlilSync.pullOrders(true);
    } catch (e) {}
}

function restoreCustomerSession() {
    try {
        const impersonateParam = new URLSearchParams(window.location.search).get('impersonate');
        if (impersonateParam) {
            const impCust = customersList.find(c =>
                String(c.id) === String(impersonateParam) ||
                String(c.username || '').toLowerCase() === String(impersonateParam).toLowerCase()
            );
            if (impCust) {
                isAdminAuthenticated = false;
                currentLoggedAdminUser = null;
                document.body.classList.remove('admin-mode');
                currentLoggedCustomer = { ...impCust, isAdmin: false, _impersonatedTab: true };
                activePricingCustomerIdOverride = impCust.id;
                _isImpersonatingInSeparateTab = true;
                return;
            }
        }
        loadAdminUsersData();
        const rawAdminSession = safeGetStorage(STORAGE_KEY_CURRENT_ADMIN_SESSION, true) || safeGetStorage(STORAGE_KEY_CURRENT_ADMIN_SESSION, false);
        if (rawAdminSession) {
            const parsedAdmin = JSON.parse(rawAdminSession);
            if (parsedAdmin && parsedAdmin.username) {
                const matchedAdmin = adminUsersList.find(a => a.username.toLowerCase() === String(parsedAdmin.username).toLowerCase());
                if (matchedAdmin && matchedAdmin.active !== false && matchedAdmin.approved !== false) {
                    isAdminAuthenticated = true;
                    currentLoggedAdminUser = matchedAdmin;
                    document.body.classList.add('admin-mode');
                }
            }
        }

        const rawSession = safeGetStorage(STORAGE_KEY_CURRENT_CUST_SESSION, true);
        const rawRemember = safeGetStorage(STORAGE_KEY_CURRENT_CUST_REMEMBER);
        const raw = rawSession || rawRemember;
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.username) {
                if (parsed.isAdmin) {
                    currentLoggedCustomer = parsed;
                    const matchedAdmin = adminUsersList.find(a => a.username.toLowerCase() === String(parsed.username).toLowerCase()) || adminUsersList[0];
                    if (matchedAdmin && matchedAdmin.active !== false && matchedAdmin.approved !== false) {
                        isAdminAuthenticated = true;
                        currentLoggedAdminUser = matchedAdmin;
                        document.body.classList.add('admin-mode');
                    }
                    return;
                }
                const found = customersList.find(c =>
                    c.username.toLowerCase() === parsed.username.toLowerCase() ||
                    (normalizePhoneDigits(parsed.username).length >= 7 && normalizePhoneDigits(c.username) === normalizePhoneDigits(parsed.username))
                );
                if (found && found.active !== false && found.approved !== false) {
                    currentLoggedCustomer = found;
                    isAdminAuthenticated = false;
                    currentLoggedAdminUser = null;
                    document.body.classList.remove('admin-mode');
                    try {
                        safeRemoveStorage(STORAGE_KEY_CURRENT_ADMIN_SESSION, true);
                        safeRemoveStorage(STORAGE_KEY_CURRENT_ADMIN_SESSION, false);
                    } catch (e) {}
                }
            }
        }
    } catch (e) {}
}

function switchCustomerAuthMode(mode) {
    const loginView = document.getElementById('custLoginView');
    const regView = document.getElementById('custRegisterView');
    const resetView = document.getElementById('custResetPasswordView');
    const statusBanner = document.getElementById('custAuthStatusMessage');
    if (statusBanner) statusBanner.style.display = 'none';

    if (loginView) loginView.style.display = mode === 'login' ? 'block' : 'none';
    if (regView) regView.style.display = mode === 'register' ? 'block' : 'none';
    if (resetView) resetView.style.display = mode === 'reset' ? 'block' : 'none';
}

function showCustAuthBannerMessage(htmlText, isSuccess = true) {
    const banner = document.getElementById('custAuthStatusMessage');
    if (!banner) return;
    banner.style.display = 'block';
    banner.style.background = isSuccess ? '#dcfce7' : '#fef3c7';
    banner.style.border = isSuccess ? '1.5px solid #22c55e' : '1.5px solid #f59e0b';
    banner.style.color = isSuccess ? '#166534' : '#92400e';
    banner.innerHTML = htmlText;
}

function injectCustomerAuthUI() {
    const welcome = document.getElementById('welcome-screen');
    if (welcome && !document.getElementById('custAuthCard')) {
        const bNameInput = document.getElementById('businessName');
        const inputsWrapper = bNameInput ? bNameInput.parentElement : null;
        if (inputsWrapper) {
            inputsWrapper.id = 'welcomeStep2InputsWrapper';
            inputsWrapper.classList.add('welcome-inputs-box');
        }

        const authCard = document.createElement('div');
        authCard.id = 'custAuthCard';
        authCard.className = 'cust-auth-card';
        authCard.innerHTML = `
            <div id="custLoginBox">
                <div id="custAuthStatusMessage" style="display:none; padding:10px 12px; border-radius:9px; font-size:0.86rem; margin-bottom:10px; line-height:1.4;"></div>

                <div id="custLoginView">
                    <div class="cust-auth-title">
                        <span>🔐 כניסה למערכת ההזמנות</span>
                        <span style="font-size:0.76rem; color:#64748b; font-weight:normal;">לקוחות רשומים</span>
                    </div>
                    <div style="display:flex; flex-direction:column; gap:9px;">
                        <input type="text" id="custLoginUsername" class="cust-auth-input" placeholder="טלפון / אימייל / שם משתמש או שם העסק" onkeydown="if(event.key==='Enter') handleCustomerLogin()">
                        <div style="position:relative; display:flex; align-items:center; width:100%;">
                            <input type="password" id="custLoginPassword" class="cust-auth-input" placeholder="סיסמה" style="width:100%; padding-left:44px; box-sizing:border-box;" onkeydown="if(event.key==='Enter') handleCustomerLogin()">
                            <button type="button" onclick="togglePasswordVisibility('custLoginPassword', this)" title="הצג / הסתר סיסמה" style="position:absolute; left:8px; background:transparent; border:none; cursor:pointer; font-size:1.15rem; padding:4px 6px; color:#475569; line-height:1;">👁️</button>
                        </div>
                        <label style="display:flex; align-items:center; gap:7px; font-size:0.86rem; color:#334155; cursor:pointer; user-select:none;">
                            <input type="checkbox" id="custRememberMeCheckbox" style="width:16px; height:16px;">
                            <span>זכור אותי במחשב זה</span>
                        </label>
                        <button type="button" onclick="handleCustomerLogin()" style="width:100%; background:#002060; color:#fff; border:none; padding:11px; border-radius:9px; font-size:1.05rem; font-weight:bold; cursor:pointer; box-shadow:0 4px 10px rgba(0,32,96,0.2);">🔓 התחבר למערכת</button>

                        <div class="cust-auth-sub-btns">
                            <button type="button" class="cust-auth-link-btn" onclick="switchCustomerAuthMode('register')">📝 לקוח חדש? הרשמה למערכת</button>
                            <button type="button" class="cust-auth-link-btn" onclick="switchCustomerAuthMode('reset')">🔑 שכחתי סיסמה / סיסמה חדשה</button>
                        </div>
                        <button type="button" onclick="openProfileManager('orders')" style="width:100%; background:#f8fafc; color:#002060; border:1.5px solid #94a3b8; padding:8px 10px; border-radius:8px; font-size:0.84rem; font-weight:bold; cursor:pointer; margin-top:2px;">🏭 כניסת מנהל / ספק למערכת הניהול</button>
                    </div>
                </div>

                <div id="custRegisterView" style="display:none;">
                    <div class="cust-auth-title">
                        <span>📝 הרשמת לקוח חדש למערכת</span>
                        <button type="button" onclick="switchCustomerAuthMode('login')" style="background:#e2e8f0; color:#002060; border:none; padding:4px 10px; border-radius:6px; font-size:0.78rem; font-weight:bold; cursor:pointer;">🔙 חזור לכניסה</button>
                    </div>
                    <div style="font-size:0.8rem; color:#475569; background:#f8fafc; padding:7px 9px; border-radius:7px; border:1px solid #e2e8f0; margin-bottom:8px;">
                        מלא את פרטי העסק ואיש הקשר ובחר סיסמה (<b>מינימום 6 תווים, כולל אות באנגלית ומספרים</b>). עם שליחת הפרטים הבקשה מועברת לאישור הספק.
                    </div>
                    <div style="display:flex; flex-direction:column; gap:7px;">
                        <input type="text" id="regBusinessName" class="cust-auth-input" placeholder="🏢 שם העסק *">
                        <input type="text" id="regContactName" class="cust-auth-input" placeholder="👤 שם הלקוח / איש קשר *">
                        <input type="text" id="regCompanyId" class="cust-auth-input" placeholder="🪪 ח.פ / עוסק מורשה / תעודת זהות *">
                        <input type="tel" id="regPhone" class="cust-auth-input" placeholder="📞 מספר טלפון *">
                        <input type="email" id="regEmail" class="cust-auth-input" placeholder="✉️ כתובת אימייל *">
                        <input type="text" id="regAddress" class="cust-auth-input" placeholder="📍 כתובת (מיקום אספקה קבוע) *">
                        <input type="text" id="regPassword" class="cust-auth-input" placeholder="🔑 סיסמה (לפחות 6 תווים, אות באנגלית ומספרים) *">
                        <button type="button" onclick="handleCustomerSelfRegistration()" style="width:100%; background:#16a34a; color:#fff; border:none; padding:11px; border-radius:9px; font-size:1rem; font-weight:bold; cursor:pointer; margin-top:2px;">📤 שלח בקשת הרשמה לאישור הספק</button>
                    </div>
                </div>

                <div id="custResetPasswordView" style="display:none;">
                    <div class="cust-auth-title">
                        <span>🔑 בניית סיסמה חדשה</span>
                        <button type="button" onclick="switchCustomerAuthMode('login')" style="background:#e2e8f0; color:#002060; border:none; padding:4px 10px; border-radius:6px; font-size:0.78rem; font-weight:bold; cursor:pointer;">🔙 חזור לכניסה</button>
                    </div>
                    <div style="font-size:0.8rem; color:#475569; background:#fffbeb; padding:7px 9px; border-radius:7px; border:1px solid #fde68a; margin-bottom:8px;">
                        הזן את הטלפון (או האימייל) ואת מספר הח.פ / ע.מ / ת.ז שאיתם נרשמת ובחר סיסמה חדשה (<b>לפחות 6 תווים, כולל אות באנגלית ומספרים</b>). <br><b>💡 לידיעתך:</b> הסיסמה שלך שמורה גם אצלנו במערכת הספק, כך שתמיד ניתן גם לבקש אותה מאיתנו.
                    </div>
                    <div style="display:flex; flex-direction:column; gap:8px;">
                        <input type="text" id="resetIdentifier" class="cust-auth-input" placeholder="📞 מספר טלפון / אימייל / שם משתמש רשום *">
                        <input type="text" id="resetCompanyId" class="cust-auth-input" placeholder="🪪 ח.פ / עוסק מורשה / תעודת זהות (לאימות) *">
                        <input type="text" id="resetNewPassword" class="cust-auth-input" placeholder="🔑 סיסמה חדשה (לפחות 6 תווים, אות באנגלית ומספרים) *">
                        <button type="button" onclick="handleCustomerPasswordReset()" style="width:100%; background:#d35400; color:#fff; border:none; padding:11px; border-radius:9px; font-size:1rem; font-weight:bold; cursor:pointer;">🔄 בנה ועדכן סיסמה חדשה</button>
                    </div>
                </div>
            </div>

            <div id="custLoggedBox" style="display:none;">
                <div class="cust-logged-banner">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                        <div>
                            <div>🏢 שלום, <b id="custLoggedNameLabel"></b></div>
                            <div id="custLoggedContactSubLabel" style="font-size:0.8rem; color:#0f766e; font-weight:bold; margin-top:2px;"></div>
                        </div>
                        <button type="button" onclick="handleCustomerLogout()" style="background:#c0392b; color:#fff; border:none; border-radius:6px; padding:4px 9px; font-size:0.8rem; font-weight:bold; cursor:pointer; flex-shrink:0;">🚪 התנתק / החלף משתמש</button>
                    </div>
                    <!-- קוד QR כרטיס לקוח ל-Priority המופיע אצל הלקוח עצמו -->
                    <div id="custLoggedPriorityQrBox" style="margin-top:8px; background:#ffffff; border:1.5px solid #0f766e; border-radius:8px; padding:8px 10px; display:flex; align-items:center; justify-content:space-between; gap:10px;"></div>
                </div>
                <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap:8px; margin-bottom:8px;">
                    <button type="button" onclick="openMyOrdersModal()" style="width:100%; background:#1a5276; color:#fff; border:none; padding:8px 10px; border-radius:8px; font-size:0.88rem; font-weight:bold; cursor:pointer; display:flex; justify-content:center; align-items:center; gap:5px;">
                        📋 ההזמנות שלי (<span id="welcomeMyOrdersCount">0</span>)
                    </button>
                    <button type="button" id="btnWelcomeCustPriorityQr" onclick="openCustomerPriorityQrModal(currentLoggedCustomer ? currentLoggedCustomer.id : null)" style="width:100%; background:#0f766e; color:#fff; border:none; padding:8px 10px; border-radius:8px; font-size:0.88rem; font-weight:bold; cursor:pointer; display:flex; justify-content:center; align-items:center; gap:5px;">
                        🪪 QR כרטיס לקוח ל-Priority
                    </button>
                    <button type="button" id="btnWelcomeMyPriceList" onclick="openMyPriceListModal(currentLoggedCustomer ? currentLoggedCustomer.id : null)" style="width:100%; background:#d97706; color:#fff; border:none; padding:8px 10px; border-radius:8px; font-size:0.88rem; font-weight:bold; cursor:pointer; display:flex; justify-content:center; align-items:center; gap:5px;">
                        💰 המחירון שלי
                    </button>
                </div>
                <button type="button" onclick="openCustomerChatModal()" style="width:100%; background:#128c7e; color:#fff; border:none; padding:9px 12px; border-radius:8px; font-size:0.92rem; font-weight:bold; cursor:pointer; display:flex; justify-content:center; align-items:center; gap:8px;">
                    <span>💬 צ'אט אונליין מול מנהל ההזמנות</span>
                    <span id="welcomeChatUnreadBadge" class="chat-unread-pill" style="display:none;">0</span>
                </button>
                <button type="button" id="btnWelcomeOpenAdminPanel" onclick="openProfileManager('orders')" style="display:none; width:100%; margin-top:8px; background:linear-gradient(90deg, #002060, #1e3a8a); color:#fff; border:2px solid #EC8F56; padding:11px 14px; border-radius:9px; font-size:0.96rem; font-weight:bold; cursor:pointer; box-shadow:0 4px 12px rgba(0,32,96,0.25);">
                    🏭 כניסה למרכז ניהול הזמנות ופרופילים (מנהל)
                </button>
            </div>
        `;

        if (inputsWrapper) {
            welcome.insertBefore(authCard, inputsWrapper);
        } else {
            welcome.appendChild(authCard);
        }
    }

    const headerActions = document.querySelector('.header .header-actions');
    if (headerActions && !document.getElementById('btnHeaderMyOrders')) {
        const myOrdersBtn = document.createElement('button');
        myOrdersBtn.type = 'button';
        myOrdersBtn.id = 'btnHeaderMyOrders';
        myOrdersBtn.className = 'btn-catalog-header';
        myOrdersBtn.style.backgroundColor = '#27ae60';
        myOrdersBtn.onclick = function () { return window.openMyOrdersModal(); }; // 26.12: עובר דרך הרשימה הרגילה של הלקוח
        myOrdersBtn.innerHTML = '📋 ההזמנות שלי (<span id="headerMyOrdersCount">0</span>)';
        headerActions.insertBefore(myOrdersBtn, document.getElementById('btnHeaderCatalog') || null);
        if (typeof updateCustomerOrdersCountBadge === 'function') updateCustomerOrdersCountBadge();

        const myPriceHeaderBtn = document.createElement('button');
        myPriceHeaderBtn.type = 'button';
        myPriceHeaderBtn.id = 'btnHeaderMyPriceList';
        myPriceHeaderBtn.className = 'btn-catalog-header';
        myPriceHeaderBtn.style.backgroundColor = '#d97706';
        myPriceHeaderBtn.onclick = function() { openMyPriceListModal(currentLoggedCustomer ? currentLoggedCustomer.id : null); };
        myPriceHeaderBtn.innerHTML = '💰 המחירון שלי';
        headerActions.insertBefore(myPriceHeaderBtn, document.getElementById('btnHeaderCatalog') || null);

        const btnManage = document.getElementById('btnHeaderManage');
        if (btnManage) {
            btnManage.innerHTML = '🏭 ממשק ספק / ניהול';
        }
        const mainHdr = document.querySelector('#main-app .header');
        if (mainHdr && !mainHdr.querySelector('.header-brand-top')) {
            const h1El = mainHdr.querySelector('h1');
            const imgEl = mainHdr.querySelector('img');
            if (imgEl) {
                imgEl.src = 'klil-logo-header.png';
                imgEl.alt = 'קליל גולן';
            }
            const brandTop = document.createElement('div');
            brandTop.className = 'header-brand-top';
            if (imgEl) {
                // "גולן" בכתום, על אותו קו תחתון של הלוגו ובגודל יחסי, כמו בשאר הלוגואים באתר (יורם 17.12)
                const brandEl = document.createElement('span');
                brandEl.className = 'hdr-gw-brand';
                const gwEl = document.createElement('span');
                gwEl.className = 'hdr-gw';
                gwEl.textContent = 'גולן';
                brandEl.appendChild(gwEl);
                brandEl.appendChild(imgEl);
                brandTop.appendChild(brandEl);
            }
            if (h1El) brandTop.appendChild(h1El);
            mainHdr.insertBefore(brandTop, mainHdr.firstChild);
        }


    }

    const stickyArea = document.querySelector('#main-app .top-sticky-area');
    if (stickyArea && !document.getElementById('activeOrderStatusBanner')) {
        const banner = document.createElement('div');
        banner.id = 'activeOrderStatusBanner';
        banner.className = 'active-order-banner';
        stickyArea.insertBefore(banner, stickyArea.firstChild);
    }

    const searchCont = document.querySelector('#main-app .search-container');
    const oldSettingsCard = document.querySelector('#main-app .container .settings-card');
    const globalColorInput = document.getElementById('global-color');
    if (searchCont && globalColorInput && !document.getElementById('stickyGlobalColorWrap')) {
        const colorWrap = document.createElement('div');
        colorWrap.id = 'stickyGlobalColorWrap';
        colorWrap.className = 'sticky-global-color-wrap';
        const lbl = document.createElement('label');
        lbl.setAttribute('for', 'global-color');
        lbl.textContent = '🎨 צבע ברירת מחדל:';
        colorWrap.appendChild(lbl);
        colorWrap.appendChild(globalColorInput);
        const catPill = document.createElement('span');
        catPill.id = 'globalColorCategoryPill';
        catPill.className = 'global-color-cat-pill';
        colorWrap.appendChild(catPill);
        searchCont.appendChild(colorWrap);
        if (oldSettingsCard) oldSettingsCard.style.setProperty('display', 'none', 'important');
        const refreshPill = () => {
            const val = (globalColorInput.value || '').trim() || 'לבן';
            const code = detectPriceCodeForItem({ desc: '', cat: '', weight: 5, qty: 1, length: 6, color: val }, val);
            const meta = (window.KLIL_WIN_CODES_META && window.KLIL_WIN_CODES_META[code]) || KLIL_PRICE_ITEMS_META.find(m => m.key === code);
            catPill.textContent = meta ? `${meta.code}` : code;
            catPill.title = meta ? `קטגוריית תמחור: ${meta.code} (${meta.label})` : code;
        };
        globalColorInput.addEventListener('input', refreshPill);
        globalColorInput.addEventListener('change', refreshPill);
        window.updateGlobalColorCategoryPill = refreshPill;
        refreshPill();
    }

    refreshCustomerAuthUI();
    updateActiveOrderBanner();
}

async function handleCustomerSelfRegistration() {
    loadCustomersData();
    const bName = (document.getElementById('regBusinessName')?.value || '').trim();
    const cName = (document.getElementById('regContactName')?.value || '').trim();
    const compId = (document.getElementById('regCompanyId')?.value || '').trim();
    const phone = normalizePhoneNoHyphen((document.getElementById('regPhone')?.value || '').trim());
    const email = (document.getElementById('regEmail')?.value || '').trim();
    const addr = (document.getElementById('regAddress')?.value || '').trim();
    const pass = (document.getElementById('regPassword')?.value || '').trim();

    if (!bName || !cName || !compId || !phone || !email || !addr || !pass) {
        showToast('נא למלא את כל שדות החובה בהרשמה (שם העסק, שם הלקוח / איש קשר, ח.פ/ע.מ/ת.ז, טלפון, אימייל, כתובת וסיסמה).', 'error');
        return;
    }

    if (!isValidCustomerPassword(pass)) {
        showToast('הסיסמה חייבת להכיל לפחות 6 תווים, לפחות אות אחת באנגלית (a-z / A-Z) ולפחות ספרה אחת (0-9).', 'error');
        return;
    }

    const cleanPhone = normalizePhoneDigits(phone);
    const existing = customersList.find(c =>
        (cleanPhone && normalizePhoneDigits(c.phone) === cleanPhone) ||
        (email && c.email && c.email.toLowerCase() === email.toLowerCase()) ||
        (c.username && c.username.toLowerCase() === phone.toLowerCase())
    );

    if (existing) {
        if (existing.approved === false) {
            showCustAuthBannerMessage(`⏳ החשבון עבור <b>${escapeXml(existing.businessName)}</b> כבר רשום במערכת וממתין לאישור הספק.`, false);
            switchCustomerAuthMode('login');
        } else {
            showToast('לקוח עם מספר טלפון או אימייל זה כבר רשום במערכת! ניתן להתחבר או לבנות סיסמה חדשה.', 'error');
        }
        return;
    }

    const newCust = {
        id: Date.now(),
        username: phone,
        password: pass,
        businessName: bName,
        contactName: cName,
        companyId: compId,
        phone: phone,
        email: email,
        deliveryLocation: addr,
        approved: false,
        active: true,
        registeredAt: new Date().toLocaleDateString('he-IL'),
        notes: 'נרשם עצמאית באתר - ממתין לאישור ספק'
    };

    customersList.unshift(newCust);
    saveCustomersData();
    renderAdminCustomersList();

    ['regBusinessName', 'regContactName', 'regCompanyId', 'regPhone', 'regEmail', 'regAddress', 'regPassword'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });

    const custQrUri = generateQrSvgDataUri(buildCustomerPriorityQrPayload(newCust), 88);
    switchCustomerAuthMode('login');
    showCustAuthBannerMessage(
        `<div style="display:flex; align-items:center; justify-content:space-between; gap:10px;">` +
            `<div style="flex:1;">` +
                `✅ <b>בקשת ההרשמה של "${escapeXml(bName)}" (איש קשר: ${escapeXml(cName)}) נקלטה בהצלחה!</b><br>` +
                `הבקשה ממתינה לאישור הספק. מיד לאחר האישור תוכל להיכנס עם הטלפון (<b>${escapeXml(phone)}</b>) והסיסמה שבחרת.` +
            `</div>` +
        `</div>`,
        false
    );
    showToast('✅ בקשת ההרשמה נשלחה וממתינה לאישור הספק!', 'success');

    const client = window.supabaseClient || (typeof supabaseClient !== 'undefined' ? supabaseClient : null);
    if (client) {
        try {
            await client.from('customers').upsert({
                username: newCust.username,
                password: newCust.password,
                business_name: newCust.businessName,
                contact_name: newCust.contactName,
                company_id: newCust.companyId,
                phone: newCust.phone,
                email: newCust.email,
                delivery_location: newCust.deliveryLocation,
                approved: false,
                active: true,
                notes: newCust.notes
            }, { onConflict: 'username' });
        } catch (e) {}
    }
}

async function handleCustomerPasswordReset() {
    loadCustomersData();
    const ident = (document.getElementById('resetIdentifier')?.value || '').trim();
    const compId = (document.getElementById('resetCompanyId')?.value || '').trim();
    const newPass = (document.getElementById('resetNewPassword')?.value || '').trim();

    if (!ident || !compId || !newPass) {
        showToast('נא להזין טלפון/אימייל, מספר ח.פ/ע.מ/ת.ז וסיסמה חדשה.', 'error');
        return;
    }
    if (!isValidCustomerPassword(newPass)) {
        showToast('הסיסמה החדשה חייבת להכיל לפחות 6 תווים, לפחות אות אחת באנגלית (a-z / A-Z) ולפחות ספרה אחת (0-9).', 'error');
        return;
    }

    const cleanIdentDigits = normalizePhoneDigits(ident);
    const cleanCompDigits = normalizePhoneDigits(compId);

    const matchedIdx = customersList.findIndex(c => {
        const matchIdent =
            (c.username && c.username.toLowerCase() === ident.toLowerCase()) ||
            (c.email && c.email.toLowerCase() === ident.toLowerCase()) ||
            (c.businessName && c.businessName.toLowerCase() === ident.toLowerCase()) ||
            (cleanIdentDigits && normalizePhoneDigits(c.phone) === cleanIdentDigits);

        if (!matchIdent) return false;
        if (c.companyId) {
            return normalizePhoneDigits(c.companyId) === cleanCompDigits || c.companyId.trim() === compId;
        }
        return true;
    });

    if (matchedIdx === -1) {
        showToast('לא נמצא לקוח התואם לפרטי הטלפון/אימייל ומספר הח.פ/ע.מ/ת.ז שהוזנו. ניתן גם לפנות לספק לבירור הסיסמה הרשומה.', 'error');
        return;
    }

    customersList[matchedIdx].password = newPass;
    const updatedCust = customersList[matchedIdx];
    saveCustomersData();
    renderAdminCustomersList();

    ['resetIdentifier', 'resetCompanyId', 'resetNewPassword'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });

    switchCustomerAuthMode('login');
    const loginUserEl = document.getElementById('custLoginUsername');
    const loginPassEl = document.getElementById('custLoginPassword');
    if (loginUserEl) loginUserEl.value = updatedCust.phone || updatedCust.username;
    if (loginPassEl) loginPassEl.value = newPass;

    showCustAuthBannerMessage(
        `✅ <b>הסיסמה החדשה של "${escapeXml(updatedCust.businessName)}" עודכנה בהצלחה ונרשמה במערכת!</b><br>` +
        `כעת תוכל ללחוץ על "התחבר למערכת" כדי להיכנס.`,
        true
    );
    showToast('✅ הסיסמה החדשה עודכנה ונשמרה במערכת!', 'success');

    const client = window.supabaseClient || (typeof supabaseClient !== 'undefined' ? supabaseClient : null);
    if (client) {
        try {
            await client.from('customers').update({
                password: updatedCust.password
            }).eq('username', updatedCust.username);
        } catch (e) {}
    }
}

function switchSidebarTab(tabName) {
    activeSidebarTab = tabName;
    const btnCart = document.getElementById('sidebarTabBtnCart');
    const btnOrders = document.getElementById('sidebarTabBtnOrders');
    const cartWrap = document.getElementById('sidebarCartViewWrap');
    const ordersWrap = document.getElementById('sidebarOrdersViewWrap');

    if (btnCart) btnCart.classList.toggle('active', tabName === 'cart');
    if (btnOrders) btnOrders.classList.toggle('active', tabName === 'orders');
    if (cartWrap) cartWrap.style.display = tabName === 'cart' ? 'flex' : 'none';
    if (ordersWrap) ordersWrap.style.display = tabName === 'orders' ? 'flex' : 'none';

    if (tabName === 'orders') {
        loadOrdersRepositoryData();
        renderInlineOrdersPanel();
    }
}

function refreshProfileQrBadgesInCatalog() {
    document.querySelectorAll('.item-row').forEach(row => {
        const id = row.dataset.id || '';
        const sku = (row.dataset.cat && row.dataset.cat !== 'null') ? row.dataset.cat : '';
        const barcode = getProfileBarcodeCode(id, sku);
        const imgEl = row.querySelector('.item-img');
        if (imgEl) {
            if (imgEl.title !== 'לחץ להגדלת התמונה וצפייה בתעודת הזהות של הפרופיל') imgEl.title = 'לחץ להגדלת התמונה וצפייה בתעודת הזהות של הפרופיל';
            imgEl.onclick = function(e) {
                e.stopPropagation();
                openSingleProfileQrModal(id);
            };
        }
        const details = row.querySelector('.item-details');
        if (!details) return;

        // עדכון טקסט המק"ט והמשקל כך שיציג גם את המק"ט/ברקוד
        const metaEl = details.querySelector('.item-meta');
        if (metaEl && typeof formatMetaText === 'function') {
            const mh = formatMetaText(sku, row.dataset.weight || '');
            if (metaEl.innerHTML !== mh) metaEl.innerHTML = mh;
        }

        let qrBtn = details.querySelector('.btn-profile-qr-badge');
        if (!qrBtn) {
            qrBtn = document.createElement('button');
            qrBtn.type = 'button';
            qrBtn.className = 'btn-profile-qr-badge';
            qrBtn.onclick = function(e) {
                e.stopPropagation();
                openSingleProfileQrModal(row.dataset.id);
            };
            details.appendChild(qrBtn);
        }
        const qh = `🪪 תעודת זהות: <b>${escapeXml(barcode)}</b>`;
        if (qrBtn.innerHTML !== qh) qrBtn.innerHTML = qh;
    });
}

function injectFavoritesAndNotesAndInlineOrdersUI() {
    const searchContainer = document.querySelector('#main-app .search-container');
    if (searchContainer && !document.getElementById('favFilterBar')) {
        const bar = document.createElement('div');
        bar.id = 'favFilterBar';
        bar.className = 'fav-filter-bar';
        bar.innerHTML = `
            <button type="button" id="btnFilterAllProfiles" class="btn-fav-filter active" onclick="setFavoritesFilterMode(false)">
                📋 כל הפרופילים (<span id="allProfilesCountBadge">174</span>)
            </button>
            <button type="button" id="btnFilterFavProfiles" class="btn-fav-filter" onclick="setFavoritesFilterMode(true)">
                ⭐ הפרופילים המועדפים שלי (<span id="favProfilesCountBadge">0</span>)
            </button>
        `;
        searchContainer.appendChild(bar);
    }

    document.querySelectorAll('.item-row').forEach(row => {
        const id = row.dataset.id;
        const details = row.querySelector('.item-details');
        if (details && !details.querySelector('.btn-fav-star')) {
            const starBtn = document.createElement('button');
            starBtn.type = 'button';
            starBtn.className = 'btn-fav-star';
            starBtn.dataset.favId = id;
            starBtn.onclick = function(e) {
                e.stopPropagation();
                toggleProfileFavorite(id, starBtn);
            };
            details.appendChild(starBtn);
        }
    });
    refreshFavoriteStarsUI();
    refreshProfileQrBadgesInCatalog();

    const cartSec = document.getElementById('cart-section');
    if (cartSec && !document.getElementById('sidebarModeTabs')) {
        const existingH2 = cartSec.querySelector('h2');
        const existingCartItems = document.getElementById('cart-items');

        const tabsDiv = document.createElement('div');
        tabsDiv.id = 'sidebarModeTabs';
        tabsDiv.className = 'sidebar-mode-tabs';
        tabsDiv.innerHTML = `
            <button type="button" id="sidebarTabBtnCart" class="sidebar-mode-tab active" onclick="switchSidebarTab('cart')">
                🛒 סל ההזמנה (<span id="sidebarCartCount">0</span>)
            </button>
            <button type="button" id="sidebarTabBtnOrders" class="sidebar-mode-tab" onclick="switchSidebarTab('orders')">
                📦 ההזמנות שלי (<span id="sidebarOrdersCount">0</span>)
            </button>
        `;
        cartSec.insertBefore(tabsDiv, cartSec.firstChild);

        const cartViewWrap = document.createElement('div');
        cartViewWrap.id = 'sidebarCartViewWrap';
        if (existingH2) cartViewWrap.appendChild(existingH2);
        if (existingCartItems) cartViewWrap.appendChild(existingCartItems);

        const notesBox = document.createElement('div');
        notesBox.id = 'orderGeneralNotesBox';
        notesBox.className = 'order-notes-box';
        notesBox.innerHTML = `
            <label for="orderGeneralNotes">📝 הערות מיוחדות להזמנה (פרויקט / דחיפות / אספקה):</label>
            <textarea id="orderGeneralNotes" placeholder="כתוב הערה שתופיע לספק במאגר ההזמנות (למשל: דחוף ליום ג', פרויקט הרצליה)..."></textarea>
            <div id="liveCartQrPreviewWrap" style="display:none; margin-top:8px; background:#fff; border:1.5px solid #002060; border-radius:8px; padding:8px; text-align:center;"></div>
            <div style="display:grid; grid-template-columns: 1fr; gap:6px; margin-top:8px;">
                <button type="button" id="btnSidebarSubmitOrder" onclick="placeOrder()" style="background:#002060; color:#fff; border:none; padding:10px; border-radius:8px; font-weight:bold; font-size:0.94rem; cursor:pointer; width:100%;">📤 שלח הזמנה לספק</button>
            </div>
        `;
        cartViewWrap.appendChild(notesBox);
        cartSec.appendChild(cartViewWrap);

        const ordersViewWrap = document.createElement('div');
        ordersViewWrap.id = 'sidebarOrdersViewWrap';
        ordersViewWrap.style.display = 'none';
        ordersViewWrap.innerHTML = `
            <div id="lastSubmittedOrderNotice" style="display:none; background:#dcfce7; border:1.5px solid #22c55e; color:#166534; padding:8px 10px; border-radius:8px; font-size:0.8rem; margin-bottom:8px; line-height:1.35;"></div>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; padding-bottom:6px; border-bottom:2px solid #e2e8f0;">
                <span style="font-weight:bold; color:#002060; font-size:0.92rem;">📦 ההזמנות שלי במאגר</span>
                <button type="button" onclick="openMyOrdersModal()" style="background:#002060; color:#fff; border:none; padding:4px 9px; border-radius:6px; font-size:0.76rem; font-weight:bold; cursor:pointer;">🔍 מסך מלא ומיון</button>
            </div>
            <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; padding:7px; margin-bottom:8px; display:flex; flex-direction:column; gap:5px;">
                <input type="text" id="sidebarOrdersSearchInput" placeholder="🔍 חפש מס' הזמנה, לקוח או צבע..." oninput="renderInlineOrdersPanel()" style="width:100%; padding:6px 8px; border:1px solid #002060; border-radius:6px; font-size:0.8rem; box-sizing:border-box;">
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:5px;">
                    <select id="sidebarOrdersClientFilter" onchange="renderInlineOrdersPanel()" style="width:100%; padding:5px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.76rem; background:#fff;">
                        <option value="all">👤 כל הלקוחות</option>
                    </select>
                    <select id="sidebarOrdersColorFilter" onchange="renderInlineOrdersPanel()" style="width:100%; padding:5px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.76rem; background:#fff;">
                        <option value="all">🎨 כל הצבעים</option>
                    </select>
                </div>
            </div>
            <div id="inlineOrdersListContainer"></div>
        `;
        cartSec.appendChild(ordersViewWrap);
    }
    renderInlineOrdersPanel();
}

function refreshFavoriteStarsUI() {
    const favs = getCurrentUserFavorites();
    const totalRows = document.querySelectorAll('.item-row').length;
    const allBadge = document.getElementById('allProfilesCountBadge');
    const favBadge = document.getElementById('favProfilesCountBadge');
    if (allBadge) allBadge.textContent = totalRows;
    if (favBadge) favBadge.textContent = favs.length;

    document.querySelectorAll('.btn-fav-star').forEach(btn => {
        const id = String(btn.dataset.favId || '');
        const on = favs.includes(id), cn = on ? 'btn-fav-star is-fav' : 'btn-fav-star', tx = on ? '⭐ במועדפים' : '☆ הוסף למועדפים';
        if (btn.className !== cn) btn.className = cn;
        if (btn.textContent !== tx) btn.textContent = tx;
    });
}

function setFavoritesFilterMode(onlyFavs) {
    showOnlyFavoritesFilter = !!onlyFavs;
    const btnAll = document.getElementById('btnFilterAllProfiles');
    const btnFav = document.getElementById('btnFilterFavProfiles');
    if (btnAll) btnAll.classList.toggle('active', !showOnlyFavoritesFilter);
    if (btnFav) btnFav.classList.toggle('active', showOnlyFavoritesFilter);
    filterItems();
}

// =========================================================
// חיפוש חכם ומדורג: קודם כל פרופילים/מק"טים שמתחילים במספר המבוקש (כולל קידומת FG),
// אחר כך מידה ראשית בתיאור, ורק בסוף נתונים משניים בתעודת הזהות (כמו KGP1001)
// =========================================================
// 17.12: כל שורה שנוספה אחרי הטעינה (למשל סדרת חלונות 9000) מקבלת בית, כדי שלא תיעלם אחרי חיפוש
let _catalogHomeNextIdx = 0;
function ensureCatalogRowsHomeMetadata() {
    document.querySelectorAll('.category-section').forEach(sec => {
        sec.querySelectorAll('.item-row').forEach(row => {
            if (!row._homeSection) row._homeSection = sec;
            if (row._homeOrderIdx === undefined) row._homeOrderIdx = _catalogHomeNextIdx++;
        });
    });
}

function restoreCatalogRowsToHomeSections() {
    ensureCatalogRowsHomeMetadata();
    const smartBox = document.getElementById('smartSearchResultsContainer');
    if (smartBox) {
        const rowsInSmart = Array.from(smartBox.querySelectorAll('.item-row'));
        if (rowsInSmart.length > 0) {
            rowsInSmart.sort((a, b) => (a._homeOrderIdx || 0) - (b._homeOrderIdx || 0));
            rowsInSmart.forEach(r => {
                if (r._homeSection) r._homeSection.appendChild(r);
            });
        }
        smartBox.style.display = 'none';
    }
    const allRows = Array.from(document.querySelectorAll('.category-section .item-row'));
    allRows.sort((a, b) => (a._homeOrderIdx || 0) - (b._homeOrderIdx || 0));
    allRows.forEach(r => {
        if (r._homeSection && r.parentElement !== r._homeSection) {
            r._homeSection.appendChild(r);
        }
    });
    // 17.12: שורה שחזרה מהחיפוש חוזרת למקום המקורי שלה ברשימה, לא לסוף הקטגוריה
    document.querySelectorAll('.category-section').forEach(sec => {
        const rows = Array.from(sec.children).filter(el => el.classList && el.classList.contains('item-row'));
        let sorted = true;
        for (let i = 1; i < rows.length; i++) { if ((rows[i - 1]._homeOrderIdx || 0) > (rows[i]._homeOrderIdx || 0)) { sorted = false; break; } }
        if (sorted) return;
        rows.sort((a, b) => (a._homeOrderIdx || 0) - (b._homeOrderIdx || 0));
        rows.forEach(r => sec.appendChild(r));
    });
}
window.restoreCatalogRowsToHomeSections = restoreCatalogRowsToHomeSections;

function isDigitChar(ch) {
    return ch >= "0" && ch <= "9";
}
function isAlphaNumHebChar(ch) {
    if (!ch) return false;
    return (ch >= "0" && ch <= "9") || (ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || (ch >= "א" && ch <= "ת");
}
function hasStandaloneTokenMatch(hay, needle) {
    let pos = hay.indexOf(needle);
    while (pos !== -1) {
        const before = pos > 0 ? hay[pos - 1] : "";
        const after = (pos + needle.length < hay.length) ? hay[pos + needle.length] : "";
        const isPureNum = isDigitChar(needle[0]);
        if (isPureNum) {
            // עבור חיפוש מספר (כמו 100): אסור שלפניו או אחריו תהיה ספרה (כדי ש-1001 לא ייחשב 100!) ולא נקודה עשרונית לפניו
            if (!isDigitChar(before) && before !== "." && !isDigitChar(after)) {
                return { matched: true, index: pos };
            }
        } else {
            if (!isAlphaNumHebChar(before) && !isAlphaNumHebChar(after)) {
                return { matched: true, index: pos };
            }
        }
        pos = hay.indexOf(needle, pos + 1);
    }
    return { matched: false, index: -1 };
}

function stripLeadingPrefixLetters(s) {
    let idx = 0;
    while (idx < s.length) {
        const ch = s[idx];
        if ((ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || ch === " " || ch === "-") {
            idx++;
        } else {
            break;
        }
    }
    return s.slice(idx);
}

function extractAllNumberTokens(s) {
    const tokens = [];
    let cur = "";
    for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (isDigitChar(ch) || (ch === "." && cur.length > 0 && i + 1 < s.length && isDigitChar(s[i + 1]))) {
            cur += ch;
        } else {
            if (cur.length > 0) {
                tokens.push(cur);
                cur = "";
            }
        }
    }
    if (cur.length > 0) tokens.push(cur);
    return tokens;
}

function computeSingleTermSmartRank(term, desc, cat, idStr) {
    const t = String(term || "").toLowerCase().trim();
    if (!t) return 1;
    const d = String(desc || "").replace(/&nbsp;/g, " ").toLowerCase().trim();
    const c = String(cat || "").toLowerCase().trim();
    const i = String(idStr || "").toLowerCase().trim();
    // 17.12: גם המספר בסדרה (9001...) נחשב מספר סידורי
    const iNo = (window.klilProfileNo ? String(window.klilProfileNo(idStr) || "") : "").toLowerCase().trim();

    const dAfterFg = stripLeadingPrefixLetters(d);
    const cAfterPrefix = stripLeadingPrefixLetters(c);
    const numTokensInDesc = extractAllNumberTokens(d);
    const firstNumInDesc = numTokensInDesc.length > 0 ? numTokensInDesc[0] : "";

    // דרגה 1 (עדיפות עליונה): הפרופיל עצמו מתחיל ב-100 או עם קידומת אותיות כמו FG100, או שהמק"ט שווה בדיוק למונח
    if (
        (dAfterFg.startsWith(t) && !isDigitChar(dAfterFg[t.length] || "")) ||
        c === t ||
        cAfterPrefix === t
    ) {
        return 10;
    }

    // דרגה 2: המידה הראשונה של הפרופיל בתיאור היא בדיוק 100 (כגון "מלבן 100X20", "ריבוע 100X100", "T 100 תאורה")
    if (firstNumInDesc === t) {
        return 20;
    }

    // דרגה 3: המונח מופיע כמספר/מידה שלמה בתיאור הפרופיל (כגון "מלבן 0.95*20*100", "FG300X100X3.5", "טריקה 20*100")
    const tokMatch = hasStandaloneTokenMatch(d, t);
    if (tokMatch.matched) {
        return 30;
    }

    // דרגה 4: מספר הפרופיל הסידורי שווה בדיוק למונח (#100) או שהתיאור מתחיל במונח הטקסטואלי
    if (i === t || (iNo && iNo === t) || d.startsWith(t)) {
        return 40;
    }

    // דרגה 5: תת-מחרוזת בתיאור הפרופיל
    if (d.includes(t)) {
        return 50;
    }

    // דרגה 6 (עדיפות אחרונה בהחלט): מופיע רק בתוך נתונים אחרים בתעודת הזהות של הפרופיל (כגון מק"ט KGP1001 של פרופיל 40X20 או מזהה 1001)
    if (c.includes(t) || i.includes(t)) {
        return 90;
    }

    return 9999;
}

function computeSmartProfileSearchScore(row, rawQuery) {
    const q = String(rawQuery || "").toLowerCase().trim();
    if (!q) return { match: true, score: 0 };
    const terms = q.split(" ").filter(Boolean);
    const desc = row.dataset.desc || "";
    const cat = (row.dataset.cat && row.dataset.cat !== "null") ? row.dataset.cat : "";
    const idStr = String(row.dataset.id || "");

    let totalScore = 0;
    for (let k = 0; k < terms.length; k++) {
        const r = computeSingleTermSmartRank(terms[k], desc, cat, idStr);
        if (r >= 9999) return { match: false, score: 9999 };
        totalScore += r;
    }
    return { match: true, score: totalScore };
}
window.computeSmartProfileSearchScore = computeSmartProfileSearchScore;

const origFilterItemsFn = window.filterItems;
window.filterItems = function() {
    ensureCatalogRowsHomeMetadata();
    restoreCatalogRowsToHomeSections();

    const input = (document.getElementById('searchInput')?.value || '').toLowerCase().trim();
    const favs = getCurrentUserFavorites();
    const mainContainer = document.querySelector('#main-app .main-content-wrapper > .container');

    let smartBox = document.getElementById('smartSearchResultsContainer');
    if (!smartBox && mainContainer) {
        smartBox = document.createElement('div');
        smartBox.id = 'smartSearchResultsContainer';
        smartBox.style.display = 'none';
        const settingsCard = mainContainer.querySelector('.settings-card');
        if (settingsCard && settingsCard.nextSibling) {
            mainContainer.insertBefore(smartBox, settingsCard.nextSibling);
        } else if (mainContainer.firstChild) {
            mainContainer.insertBefore(smartBox, mainContainer.firstChild);
        } else {
            mainContainer.appendChild(smartBox);
        }
    }

    // כאשר תיבת החיפוש ריקה — תצוגה רגילה לפי קטגוריות
    if (!input) {
        if (smartBox) smartBox.style.display = 'none';
        document.querySelectorAll('.category-section').forEach(section => {
            let hasVisibleItems = false;
            section.querySelectorAll('.item-row').forEach(row => {
                const id = String(row.dataset.id || '');
                if (showOnlyFavoritesFilter && !favs.includes(id)) {
                    row.style.display = 'none';
                    return;
                }
                row.style.display = 'flex';
                hasVisibleItems = true;
            });
            section.style.display = hasVisibleItems ? 'block' : 'none';
        });
        return;
    }

    // כאשר הלקוח מקליד חיפוש — דירוג חכם והצגת התוצאות המדויקות ביותר בראש הרשימה!
    const matchedEntries = [];
    document.querySelectorAll('.category-section').forEach(section => {
        section.querySelectorAll('.item-row').forEach(row => {
            const id = String(row.dataset.id || '');
            if (showOnlyFavoritesFilter && !favs.includes(id)) {
                row.style.display = 'none';
                return;
            }
            const res = computeSmartProfileSearchScore(row, input);
            if (res.match) {
                matchedEntries.push({ row, score: res.score, homeIdx: row._homeOrderIdx || 0 });
            } else {
                row.style.display = 'none';
            }
        });
        section.style.display = 'none';
    });

    matchedEntries.sort((a, b) => {
        if (a.score !== b.score) return a.score - b.score;
        return a.homeIdx - b.homeIdx;
    });

    if (smartBox) {
        smartBox.innerHTML = `<div class="category-title" style="margin-top:6px;">🔍 תוצאות חיפוש חכם עבור "${escapeXml(input)}" (${matchedEntries.length} פרופילים — מדורגים לפי התאמה מדויקת):</div>`;
        if (matchedEntries.length === 0) {
            smartBox.innerHTML += `<div style="background:#fff; padding:20px; border-radius:10px; text-align:center; color:#64748b; border:1px dashed #cbd5e1;">לא נמצאו פרופילים התואמים לחיפוש "${escapeXml(input)}".</div>`;
        } else {
            matchedEntries.forEach(entry => {
                entry.row.style.display = 'flex';
                smartBox.appendChild(entry.row);
            });
        }
        smartBox.style.display = 'block';
    }
};

// הוספת תוויות קבועות וברורות ("יחידות", "אורך (מ')", "צבע") לכל כרטיסי הפרופילים ועדכון חי של הצבע הנבחר
function enhanceProfileControlsWithLabelsAndColor() {
    const globalColor = (document.getElementById('global-color')?.value || '').trim() || 'לבן';
    document.querySelectorAll('.item-row').forEach(row => {
        const controls = row.querySelector('.item-controls');
        if (!controls) return;
        const qtyIn = controls.querySelector('.qty-input');
        const lenIn = controls.querySelector('.length-input');
        const colIn = controls.querySelector('.color-input');
        const addBtn = controls.querySelector('.btn-add-cart');

        if (qtyIn && !qtyIn.closest('.ctrl-labeled-box')) {
            const w1 = document.createElement('div');
            w1.className = 'ctrl-labeled-box';
            w1.innerHTML = `<span class="ctrl-box-label">📦 יחידות (כמות):</span>`;
            qtyIn.placeholder = 'הזן כמות';
            controls.insertBefore(w1, qtyIn);
            w1.appendChild(qtyIn);
        }
        if (lenIn && !lenIn.closest('.ctrl-labeled-box')) {
            const w2 = document.createElement('div');
            w2.className = 'ctrl-labeled-box';
            w2.innerHTML = `<span class="ctrl-box-label">📏 אורך (במטר):</span>`;
            lenIn.placeholder = 'אורך במטר';
            controls.insertBefore(w2, lenIn);
            w2.appendChild(lenIn);
        }
        if (colIn && !colIn.closest('.ctrl-labeled-box')) {
            const w3 = document.createElement('div');
            w3.className = 'ctrl-labeled-box';
            w3.innerHTML = `<span class="ctrl-box-label">🎨 צבע (<span class="ctrl-default-color-tag">${escapeXml(globalColor)}</span>):</span>`;
            colIn.placeholder = globalColor;
            controls.insertBefore(w3, colIn);
            w3.appendChild(colIn);
        } else if (colIn) {
            const tag = controls.querySelector('.ctrl-default-color-tag');
            if (tag && tag.textContent !== globalColor) tag.textContent = globalColor;
            if (colIn.placeholder !== globalColor) colIn.placeholder = globalColor;
        }
        if (addBtn && !addBtn.textContent.includes('הוסף לסל')) {
            addBtn.innerHTML = '➕ הוסף לסל';
        }
    });
}
window.enhanceProfileControlsWithLabelsAndColor = enhanceProfileControlsWithLabelsAndColor;

// חישוב חי של קוד הצבע בעת הקלדה ידנית בשורת הפרופיל + הבטחת העברת הצבע הידני והקוד המעודכן לסל
(function setupManualProfileColorAndAddToCart() {
    document.addEventListener('input', function(ev) {
        const inp = ev.target;
        if (!inp || !inp.classList || !inp.classList.contains('color-input')) return;
        const row = inp.closest('.item-row');
        if (!row) return;
        const tag = row.querySelector('.ctrl-default-color-tag');
        if (!tag) return;
        const globalColor = (document.getElementById('global-color')?.value || '').trim() || 'לבן';
        const typed = (inp.value || '').trim();
        const activeColor = typed || globalColor;
        const qty = parseFloat(row.querySelector('.qty-input')?.value) || 1;
        const len = parseFloat(row.querySelector('.length-input')?.value) || 6;
        const unitWt = parseFloat(row.dataset.weight) || 0;
        const estWt = unitWt > 0 ? (unitWt / 6) * len * qty : 0;
        const codeKey = (typeof detectPriceCodeForItem === 'function')
            ? detectPriceCodeForItem({ itemId: row.dataset.id || '', desc: row.dataset.desc || '', cat: row.dataset.cat || '', weight: estWt, qty, length: len, color: activeColor }, globalColor)
            : '';
        const meta = (typeof KLIL_PRICE_ITEMS_META !== 'undefined') ? KLIL_PRICE_ITEMS_META.find(m => m.key === codeKey) : null;
        const codeLabel = meta ? meta.code : codeKey;
        tag.textContent = typed ? `${typed} · ${codeLabel}` : globalColor;
    }, true);

    const origAddToCart = window.addToCart;
    if (typeof origAddToCart === 'function' && !window.__klilWrappedAddToCart) {
        window.__klilWrappedAddToCart = true;
        window.addToCart = function(row) {
            const manualColor = row ? (row.querySelector('.color-input')?.value || '').trim() : '';
            const prevLen = Array.isArray(orderCart) ? orderCart.length : 0;
            origAddToCart.call(this, row);
            if (Array.isArray(orderCart) && orderCart.length > prevLen) {
                const added = orderCart[orderCart.length - 1];
                if (added) {
                    const globalColor = (document.getElementById('global-color')?.value || '').trim() || 'לבן';
                    if (manualColor) {
                        added.color = manualColor;
                    }
                    delete added.priceCode;
                    added.priceCode = detectPriceCodeForItem(added, globalColor);
                    if (typeof renderCart === 'function') renderCart();
                }
            }
        };
    }
})();

const prevUpdateTotalsForColor = window.updateTotals;
window.updateTotals = function() {
    if (typeof prevUpdateTotalsForColor === 'function') prevUpdateTotalsForColor();
    const globalColor = (document.getElementById('global-color')?.value || '').trim() || 'לבן';
    document.querySelectorAll('.item-row .item-controls').forEach(controls => {
        const tag = controls.querySelector('.ctrl-default-color-tag');
        if (tag) tag.textContent = globalColor;
        const colIn = controls.querySelector('.color-input');
        if (colIn) {
            colIn.placeholder = globalColor;
        }
    });
};

// =========================================================
// ניהול חלון הסל בטלפון (פתיחה, הורדה בלחיצה, רקע וכפתור חזור בטלפון)
// =========================================================
function setupMobileCartDrawerAndBackHandler() {
    const cartSec = document.getElementById('cart-section');
    if (cartSec && !document.getElementById('mobileCartCloseBar')) {
        const closeBar = document.createElement('div');
        closeBar.id = 'mobileCartCloseBar';
        closeBar.onclick = function() { closeMobileCartDrawer(); };
        closeBar.innerHTML = `
            <span>⬇️ הורד חלון הזמנה וחזור לבחירת פרופילים</span>
            <span style="background:rgba(255,255,255,0.22); padding:2px 9px; border-radius:8px; font-size:0.84rem;">✕ סגור</span>
        `;
        cartSec.insertBefore(closeBar, cartSec.firstChild);
    }
    if (!document.getElementById('mobileCartBackdrop')) {
        const bd = document.createElement('div');
        bd.id = 'mobileCartBackdrop';
        bd.onclick = function() { closeMobileCartDrawer(); };
        document.body.appendChild(bd);
    }
}

function openMobileCartDrawer() {
    const cartSec = document.getElementById('cart-section');
    const bd = document.getElementById('mobileCartBackdrop');
    if (cartSec) cartSec.classList.add('open');
    if (bd && window.innerWidth <= 900) bd.style.display = 'block';
    pushInAppHistoryState('mobile-cart');
}
window.openMobileCartDrawer = openMobileCartDrawer;

function closeMobileCartDrawer() {
    const cartSec = document.getElementById('cart-section');
    const bd = document.getElementById('mobileCartBackdrop');
    if (cartSec) cartSec.classList.remove('open');
    if (bd) bd.style.display = 'none';
}
window.closeMobileCartDrawer = closeMobileCartDrawer;

window.toggleMobileCart = function() {
    const cartSec = document.getElementById('cart-section');
    if (!cartSec) return;
    if (cartSec.classList.contains('open')) {
        closeMobileCartDrawer();
    } else {
        openMobileCartDrawer();
    }
};

function pushInAppHistoryState(viewName) {
    // 27.12: מרכז הניהול פתוח: klil-nav.js רושם את הצעדים. כאן לא נרשם צעד נוסף, כדי שלא יהיו צעדים כפולים
    try { if (window.KlilNav && window.KlilNav.owns()) return; } catch (e) {}
    // 27.12: לקוח מחובר: klil-cust-nav.js רושם את הצעדים
    try { if (window.KlilCustNav && window.KlilCustNav.owns()) return; } catch (e) {}
    try {
        if (window.history && typeof window.history.pushState === 'function') {
            window.history.pushState({ klilView: viewName, ts: Date.now() }, '');
        }
    } catch (e) {}
}
window.pushInAppHistoryState = pushInAppHistoryState;

window.addEventListener('popstate', function() {
    // 27.12 (יורם: "X... זורק אותי ללקוחות"): כשמרכז הניהול פתוח, "חזור" מטופל רק ב-klil-nav.js. המאזין הזה, שסוגר את
    // כל מרכז הניהול, פועל רק בצד הלקוח
    try { if (window.KlilNav && window.KlilNav.owns()) return; } catch (e) {}
    // 27.12: לקוח מחובר: "חזור" מטופל רק ב-klil-cust-nav.js
    try { if (window.KlilCustNav && window.KlilCustNav.owns()) return; } catch (e) {}
    // 1. אם פתוח מודאל כלשהו — סגור אותו במקום לצאת מהאפליקציה!
    const modalIdsAndClosers = [
        ['singleProfileQrModalOverlay', closeSingleProfileQrModal],
        ['priorityQrModalOverlay', closePriorityQrModal],
        ['customerPriorityQrModalOverlay',
        'klilBackupVaultModalOverlay', closeCustomerPriorityQrModal],
        ['excelModalOverlay', typeof closeExcelModal === 'function' ? closeExcelModal : null],
        ['myOrdersModalOverlay', closeMyOrdersModal],
        ['customerChatModalOverlay', closeCustomerChatModal],
        ['supplierOrderEditorOverlay', closeSupplierOrderEditor],
        ['profileManagerOverlay', typeof closeProfileManager === 'function' ? closeProfileManager : null]
    ];
    for (let i = 0; i < modalIdsAndClosers.length; i++) {
        const [id, fn] = modalIdsAndClosers[i];
        const el = document.getElementById(id);
        if (el && el.style.display && el.style.display !== 'none') {
            if (typeof fn === 'function') fn();
            else el.style.display = 'none';
            return;
        }
    }
    // 2. אם חלון הסל בטלפון פתוח — הורד אותו למטה!
    const cartSec = document.getElementById('cart-section');
    if (cartSec && cartSec.classList.contains('open')) {
        closeMobileCartDrawer();
        return;
    }
    // 3. אם יש חיפוש פעיל — נקה חיפוש וחזור לקטלוג
    const sIn = document.getElementById('searchInput');
    if (sIn && sIn.value.trim() !== '') {
        sIn.value = '';
        window.filterItems();
        return;
    }
    // 4. אם נמצאים במסך ההזמנה (#main-app) — חזור למסך הראשי (#welcome-screen) במקום לצאת מהתוכנה!
    const mainApp = document.getElementById('main-app');
    if (mainApp && mainApp.style.display !== 'none') {
        goBackToWelcomeScreen();
        return;
    }
});

const origRenderCartFn = window.renderCart;
// הזמנת יבוא בסל: בחירה אחת לכל ההזמנה. שורה חדשה בסל מקבלת את הבחירה הנוכחית
let klilCartImportArr = null;
function klilCartImportSync() {
    try {
        if (klilCartImportArr !== orderCart) {
            klilCartImportArr = orderCart;
            const codes = orderCart.map(it => it && it.importCode || '');
            window.__cartImport = (codes.length && codes.every(c => c && c === codes[0])) ? codes[0] : '';
        }
        if (!orderCart.length) window.__cartImport = '';
        orderCart.forEach(it => { if (it && it.importCode === undefined) it.importCode = window.__cartImport || ''; });
    } catch (e) {}
}
window.setCartImportCode = function (v) {
    if (!isAdminAuthenticated) return;
    v = KLIL_IMPORT_YEAR_CODES.includes(v) ? v : '';
    window.__cartImport = v; klilCartImportArr = orderCart;
    orderCart.forEach(it => { if (it) it.importCode = v; });
    renderCart();
};
window.renderCart = function() {
    klilCartImportSync();
    const savedScrollY = window.scrollY;
    if (typeof origRenderCartFn === 'function') origRenderCartFn();
    if (window.innerWidth <= 900) {
        window.scrollTo(0, savedScrollY);
    }
    const sCartBadge = document.getElementById('sidebarCartCount');
    if (sCartBadge) sCartBadge.textContent = orderCart.length;

    const btnSidebarSubmit = document.getElementById('btnSidebarSubmitOrder');
    if (btnSidebarSubmit) {
        btnSidebarSubmit.innerHTML = activeEditingOrderNumber
            ? `📤 שלח עדכון להזמנה #${activeEditingOrderNumber} לספק`
            : `📤 שלח הזמנה לספק`;
    }

    // עדכון תצוגת ה-QR החיה של סל ההזמנה בבאנר השמאלי
    const liveQrWrap = document.getElementById('liveCartQrPreviewWrap');
    if (liveQrWrap) {
        if (orderCart.length === 0) {
            liveQrWrap.style.display = 'none';
        } else {
            const draftOrd = getActiveOrSelectedOrderObject(null);
            const qrSvgUri = generateQrSvgDataUri(buildOrderPriorityQrPayload(draftOrd), 105);
            liveQrWrap.style.display = 'block';
            liveQrWrap.innerHTML = `
                <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; text-align:right;">
                    <div style="flex:1;">
                        <div style="font-size:0.82rem; font-weight:bold; color:#002060;">📱 QR הזמנה ל-Priority</div>
                        <div style="font-size:0.74rem; color:#475569; margin-top:2px;">מכיל את כל ${orderCart.length} שורות הפרופילים בסל לסריקה מהירה ב-Priority.</div>
                        <button type="button" onclick="openPriorityOrderQrModal(null)" style="margin-top:5px; background:#6d28d9; color:#fff; border:none; padding:4px 8px; border-radius:6px; font-size:0.74rem; font-weight:bold; cursor:pointer;">🔍 הגדל QR לסריקה</button>
                    </div>
                    <img src="${qrSvgUri}" onclick="openPriorityOrderQrModal(null)" style="width:76px; height:76px; border:1px solid #cbd5e1; border-radius:6px; padding:2px; background:#fff; cursor:pointer;" title="לחץ להגדלת QR">
                </div>
            `;
        }
    }

    const cartContainer = document.getElementById('cart-items');
    if (!cartContainer || orderCart.length === 0) { try { updateCartAndFooterFinancialSummary(); } catch (e) {} return; }

    const itemDivs = cartContainer.querySelectorAll('.cart-item');
    itemDivs.forEach((div, index) => {
        const item = orderCart[index];
        if (!item) return;

        // עטיפת השורה העליונה (תמונה + שם + כפתור מחיקה) כדי שהפקדים לעריכה ישבו מתחתיהם בצורה נקייה
        const removeBtn = div.querySelector('.btn-remove');
        if (removeBtn) {
            // שם השורה לאישור המחיקה השני (במקום ❌)
            const nm = [item.desc, getProfileBarcodeCode(item.itemId, item.cat), `${item.qty} יח'`, `${item.length} מ'`, item.color].filter(x => x !== undefined && x !== null && String(x).trim() !== '').join(' · ');
            removeBtn.setAttribute('data-name', nm);
        }
        const infoWrap = div.firstElementChild;
        if (infoWrap && removeBtn && !div.querySelector('.cart-item-top-row')) {
            const topRow = document.createElement('div');
            topRow.className = 'cart-item-top-row';
            topRow.appendChild(infoWrap);
            topRow.appendChild(removeBtn);
            div.insertBefore(topRow, div.firstChild);
        }

        const details = div.querySelector('.cart-item-details');
        if (details && !details.querySelector('.cart-item-weight-badge')) {
            const barcode = getProfileBarcodeCode(item.itemId, item.cat);
            const metaDiv = details.querySelector('.cart-item-meta');
            if (metaDiv) metaDiv.style.display = 'none';

            const codeAndWeight = document.createElement('div');
            codeAndWeight.style.cssText = 'font-size:0.74rem; color:#002060; font-weight:bold; margin-top:2px; display:flex; align-items:center; gap:6px; flex-wrap:wrap;';
            const wStr = Number(item.weight) > 0 ? `${Number(item.weight).toFixed(2)} ק״ג` : 'לפי יחידה';
            codeAndWeight.innerHTML = `<span>📱 <span style="font-family:monospace; background:#eef2ff; padding:1px 5px; border-radius:4px;">${escapeXml(barcode)}</span></span><span class="cart-item-weight-badge" style="background:#dcfce7; color:#166534; padding:1px 6px; border-radius:4px;">⚖️ ${escapeXml(wStr)}</span>`;
            details.appendChild(codeAndWeight);
        }

        if (!div.querySelector('.cart-item-inline-edit-grid')) {
            const editGrid = document.createElement('div');
            editGrid.className = 'cart-item-inline-edit-grid';
            editGrid.innerHTML = `
                <div class="cart-inline-field">
                    <label>📦 יחידות</label>
                    <input type="number" class="cart-inline-qty" min="1" step="1" value="${Number(item.qty) || 1}" oninput="updateCartItemFieldInline(${index}, 'qty', this.value, this)">
                </div>
                <div class="cart-inline-field">
                    <label>📏 אורך (מ')</label>
                    <input type="number" class="cart-inline-len" min="0.5" step="0.5" value="${Number(item.length) || 6}" oninput="updateCartItemFieldInline(${index}, 'length', this.value, this)">
                </div>
                <div class="cart-inline-field">
                    <label>🎨 צבע</label>
                    <input type="text" class="cart-inline-color" value="${escapeXml(item.color || 'לבן')}" placeholder="צבע" oninput="updateCartItemFieldInline(${index}, 'color', this.value, this)">
                </div>
            `;
            div.appendChild(editGrid);
        }

        if (!div.querySelector('.cart-item-note-input')) {
            const noteInput = document.createElement('input');
            noteInput.type = 'text';
            noteInput.className = 'cart-item-note-input';
            noteInput.placeholder = '📝 הערה לפרופיל זה (אופציונלי)...';
            noteInput.value = item.note || '';
            noteInput.oninput = function() {
                if (orderCart[index]) {
                    orderCart[index].note = this.value;
                    resetOrderButtons();
                }
            };
            div.appendChild(noteInput);
        }

        // הצגת שורת תמחור אישית לפריט לפי מחירון הלקוח
        const pricingCust = getPricingCustomerForActiveOrder(null);
        const defCol = document.getElementById('global-color')?.value.trim() || 'לבן';
        const pInfo = calculateOrderItemPricing(item, pricingCust, defCol);
        let priceRow = div.querySelector('.cart-item-price-row');
        if (!priceRow) {
            priceRow = document.createElement('div');
            priceRow.className = 'cart-item-price-row';
            div.appendChild(priceRow);
        }
        const optsHtml = KLIL_PRICE_ITEMS_META.map(m =>
            `<option value="${m.key}" ${m.key === pInfo.codeKey ? 'selected' : ''}>${m.code}</option>`
        ).join('');
        const canOverrideCode = !!isAdminAuthenticated;
        const codeDisplayHtml = canOverrideCode
            ? `<select class="cart-item-price-code-sel" onchange="changeCartItemPriceCode(${index}, this.value)" title="שנה קוד מחירון לפרופיל זה">${optsHtml}</select>`
            : `<span class="cart-item-price-code-badge" style="background:#e0f2fe; color:#0369a1; border:1px solid #bae6fd; border-radius:5px; padding:1px 7px; font-weight:bold; font-size:0.78rem;">${escapeXml(pInfo.codeLabel || pInfo.codeKey)}</span>`;
        priceRow.innerHTML = pricingCust
            ? `
                <div style="display:flex; align-items:center; gap:5px;">
                    <span>💰 קוד:</span>
                    ${codeDisplayHtml}
                    <span class="cart-item-unit-price-span">(${pInfo.unitPrice > 0 ? pInfo.unitPrice.toFixed(2) + ' ' + pInfo.unitLabel : 'ללא מחיר'})</span>
                </div>
                <b class="cart-item-line-sub-b" style="color:#002060; font-size:0.84rem;">${pInfo.lineSubtotal > 0 ? formatIlsMoney(pInfo.lineSubtotal) : '-'}</b>
              `
            : `<span style="color:#64748b;">💡 בחר/התחבר כלקוח לצפייה במחיר לפי מחירון</span>`;
    });

    updateCartAndFooterFinancialSummary();
};

function changeCartItemPriceCode(index, newCode) {
    if (!isAdminAuthenticated) {
        showToast('🔒 שינוי קוד מחיר מותר למנהל בלבד.', 'error');
        return;
    }
    if (!orderCart[index]) return;
    orderCart[index].priceCode = newCode;
    renderCart();
}
window.changeCartItemPriceCode = changeCartItemPriceCode;

function updateCartAndFooterFinancialSummary() {
    const pricingCust = getPricingCustomerForActiveOrder(null);
    const defCol = document.getElementById('global-color')?.value.trim() || 'לבן';
    const totals = calculateOrderFinancialTotals(orderCart, pricingCust, defCol);

    // 1. סרגל בחירת לקוח לתמחור בראש הסל (מוצג תמיד למנהל, או תצוגת מחירון ללקוח מחובר)
    const cartWrap = document.getElementById('sidebarCartViewWrap');
    if (cartWrap) {
        let custBar = document.getElementById('cartPricingCustomerBar');
        if (!custBar) {
            custBar = document.createElement('div');
            custBar.id = 'cartPricingCustomerBar';
            custBar.className = 'cart-pricing-customer-bar';
            const h2El = cartWrap.querySelector('h2');
            if (h2El && h2El.nextSibling) cartWrap.insertBefore(custBar, h2El.nextSibling);
            else cartWrap.insertBefore(custBar, cartWrap.firstChild);
        }
        const canSwitchCust = !!(isAdminAuthenticated || !currentLoggedCustomer || currentLoggedCustomer.isAdmin);
        if (canSwitchCust) {
            const sortedForSel = [...customersList].sort((a, b) => String(a.businessName || '').localeCompare(String(b.businessName || ''), 'he'));
            const curId = pricingCust ? String(pricingCust.id) : '';
            custBar.innerHTML = `
                <div style="font-weight:bold;">💰 תמחור לפי מחירון לקוח:</div>
                <select onchange="selectPricingCustomerForOrder(this.value)">
                    <option value="">— בחר לקוח לחישוב מחירון —</option>
                    ${sortedForSel.map(c => `<option value="${c.id}" ${String(c.id) === curId ? 'selected' : ''}>${escapeXml(c.businessName)}${c.contactName && c.contactName !== c.businessName ? ' (' + escapeXml(c.contactName) + ')' : ''}</option>`).join('')}
                </select>
                ${isAdminAuthenticated ? `<div style="font-weight:bold; margin-top:6px;">הזמנת יבוא:</div>
                <select id="cartImportCodeSel" onchange="setCartImportCode(this.value)">
                    <option value="">לא</option>
                    ${[['V40', 10], ['V15', 15], ['V20', 20]].map(([k, y]) => `<option value="${k}" ${window.__cartImport === k ? 'selected' : ''}>כן, ${y} שנות אחריות צבע (${k})</option>`).join('')}
                </select>` : ''}
            `;
        } else if (pricingCust) {
            custBar.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
                    <span>💰 מחירון פעיל: <b>${escapeXml(pricingCust.businessName)}</b> (לפני מע״מ + ${totals.vatRatePct}%)</span>
                    <button type="button" onclick="openMyPriceListModal('${escapeXml(String(pricingCust.id))}')" style="background:#d97706; color:#fff; border:none; padding:3px 9px; border-radius:6px; font-size:0.75rem; font-weight:bold; cursor:pointer;">👁️ צפה במחירון</button>
                </div>
            `;
        }
    }

    // 2. קופסת סיכום כספי בתחתית הסל (לפני מע"מ + מע"מ + סה"כ כולל מע"מ)
    const notesBox = document.getElementById('orderGeneralNotesBox');
    if (notesBox) {
        let finBox = document.getElementById('cartFinancialSummaryBox');
        if (!finBox) {
            finBox = document.createElement('div');
            finBox.id = 'cartFinancialSummaryBox';
            finBox.className = 'cart-totals-financial-box';
            notesBox.insertBefore(finBox, notesBox.firstChild);
        }
        if (orderCart.length === 0 || !pricingCust) {
            finBox.style.display = 'none';
        } else {
            finBox.style.display = 'block';
            finBox.innerHTML = `
                <div class="cart-totals-row">
                    <span>סה״כ לפני מע״מ:</span>
                    <b>${formatIlsMoney(totals.subtotal)}</b>
                </div>
                <div class="cart-totals-row" style="color:#475569;">
                    <span>תוספת מע״מ (${totals.vatRatePct}%):</span>
                    <b>${formatIlsMoney(totals.vatAmount)}</b>
                </div>
                <div class="cart-totals-row grand-total">
                    <span>סה״כ לתשלום כולל מע״מ:</span>
                    <span>${formatIlsMoney(totals.totalWithVat)}</span>
                </div>
                <div class="klil-price-note" style="color:#667781; font-size:0.8rem; margin-top:4px; text-align:center;">המחיר משוער לפי משקל תאורטי, החיוב הסופי לפי משקל בפועל.</div>
            `;
        }
    }

    // 3. הצגת הסכום הכולל מע"מ גם בפוטר התחתון של הדף
    const footerInfo = document.querySelector('.footer-bar .footer-info');
    if (footerInfo) {
        let fp = document.getElementById('footerTotalPricePill');
        if (!fp) {
            fp = document.createElement('div');
            fp.id = 'footerTotalPricePill';
            fp.style.cssText = 'font-size:0.86rem; color:#fde047; font-weight:bold; margin-top:2px;';
            footerInfo.appendChild(fp);
        }
        if (orderCart.length > 0 && pricingCust && totals.totalWithVat > 0) {
            fp.textContent = `💰 כולל מע״מ: ${formatIlsMoney(totals.totalWithVat)}`;
            fp.style.display = 'block';
        } else {
            fp.style.display = 'none';
        }
    }
}
window.updateCartAndFooterFinancialSummary = updateCartAndFooterFinancialSummary;

function updateCartItemFieldInline(index, field, rawVal, inputEl) {
    const item = orderCart[index];
    if (!item) return;

    const prevQty = Number(item.qty) || 1;
    const prevLen = Number(item.length) || 6;

    if (field === 'qty') {
        const q = parseFloat(rawVal);
        if (isNaN(q) || q <= 0) return;
        item.qty = q;
    } else if (field === 'length') {
        const l = parseFloat(rawVal);
        if (isNaN(l) || l <= 0) return;
        item.length = l;
    } else if (field === 'color') {
        item.color = String(rawVal || '').trim() || (document.getElementById('global-color')?.value.trim() || 'לבן');
        delete item.priceCode;
        delete item.unitPrice;
        delete item.customUnitPrice;
        delete item.lineSubtotal;
        const defCol = document.getElementById('global-color')?.value.trim() || 'לבן';
        const pricingCust = getPricingCustomerForActiveOrder(null);
        const pInfo = calculateOrderItemPricing(item, pricingCust, defCol);
        item.priceCode = pInfo.codeKey;
        const cartRow = inputEl ? inputEl.closest('.cart-item') : null;
        const selEl = cartRow ? cartRow.querySelector('.cart-item-price-code-sel') : null;
        if (selEl) selEl.value = pInfo.codeKey;
        const badgeEl = cartRow ? cartRow.querySelector('.cart-item-price-code-badge') : null;
        if (badgeEl) badgeEl.textContent = pInfo.codeLabel || pInfo.codeKey;
        const unitSpan = cartRow ? cartRow.querySelector('.cart-item-unit-price-span') : null;
        if (unitSpan) unitSpan.textContent = `(${pInfo.unitPrice > 0 ? pInfo.unitPrice.toFixed(2) + ' ' + pInfo.unitLabel : 'ללא מחיר'})`;
        const subB = cartRow ? cartRow.querySelector('.cart-item-line-sub-b') : null;
        if (subB) subB.textContent = pInfo.lineSubtotal > 0 ? formatIlsMoney(pInfo.lineSubtotal) : '-';
    }

    // חישוב משקל מעודכן לפי משקל הפרופיל ל-6 מ'
    let unitWeight6m = 0;
    const rowEl = item.itemId
        ? document.querySelector(`.item-row[data-id="${item.itemId}"]`)
        : Array.from(document.querySelectorAll('.item-row')).find(r => r.dataset.desc === item.desc);
    if (rowEl && parseFloat(rowEl.dataset.weight) > 0) {
        unitWeight6m = parseFloat(rowEl.dataset.weight);
    } else if (Number(item.weight) > 0 && prevQty > 0 && prevLen > 0) {
        unitWeight6m = (Number(item.weight) / (prevQty * prevLen)) * 6;
    }
    if (unitWeight6m > 0) {
        item.weight = (unitWeight6m / 6) * (Number(item.length) || 6) * (Number(item.qty) || 1);
    }

    // עדכון תצוגת המשקל בשורה ובפוטר בלי לאבד פוקוס בהקלדה
    const cartRow = inputEl ? inputEl.closest('.cart-item') : null;
    const wBadge = cartRow ? cartRow.querySelector('.cart-item-weight-badge') : null;
    if (wBadge) {
        wBadge.textContent = Number(item.weight) > 0 ? `⚖️ ${Number(item.weight).toFixed(2)} ק״ג` : '⚖️ לפי יחידה';
    }

    let totalW = 0;
    orderCart.forEach(it => { totalW += Number(it.weight) || 0; });
    const totEl = document.getElementById('total-weight');
    if (totEl) totEl.innerText = totalW.toFixed(2);

    const liveQrWrap = document.getElementById('liveCartQrPreviewWrap');
    if (liveQrWrap && liveQrWrap.style.display !== 'none') {
        const draftOrd = getActiveOrSelectedOrderObject(null);
        const qrImg = liveQrWrap.querySelector('img');
        if (qrImg) qrImg.src = generateQrSvgDataUri(buildOrderPriorityQrPayload(draftOrd), 105);
    }
    resetOrderButtons();
}
window.updateCartItemFieldInline = updateCartItemFieldInline;

function refreshCustomerAuthUI() {
    const loginBox = document.getElementById('custLoginBox');
    const loggedBox = document.getElementById('custLoggedBox');
    const nameLbl = document.getElementById('custLoggedNameLabel');
    const bNameInput = document.getElementById('businessName');
    const dLocInput = document.getElementById('deliveryLocation');
    const step2Inputs = document.getElementById('welcomeStep2InputsWrapper') || (bNameInput ? bNameInput.parentElement : null);
    const btnStart = document.querySelector('#welcome-screen .btn-start');
    const btnCatalogWelcome = document.querySelector('#welcome-screen .btn-catalog-welcome');

    if (currentLoggedCustomer) {
        if (loginBox) loginBox.style.display = 'none';
        if (loggedBox) loggedBox.style.display = 'block';
        if (step2Inputs) step2Inputs.style.display = 'block';
        if (btnStart) btnStart.style.display = 'inline-block';
        if (btnCatalogWelcome) btnCatalogWelcome.style.display = 'inline-block';

        if (nameLbl) nameLbl.textContent = currentLoggedCustomer.businessName || currentLoggedCustomer.username;
        const contactSubLbl = document.getElementById('custLoggedContactSubLabel');
        if (contactSubLbl) {
            const cPerson = currentLoggedCustomer.contactName || currentLoggedCustomer.businessName || '';
            const cId = currentLoggedCustomer.companyId ? ` | ${klilIdLabel(currentLoggedCustomer.companyId)}: ${currentLoggedCustomer.companyId}` : '';
            contactSubLbl.textContent = cPerson ? `👤 שם הלקוח / איש קשר: ${cPerson}${cId}` : '';
        }
        const custQrBox = document.getElementById('custLoggedPriorityQrBox');
        if (custQrBox) {
            const custQrUri = generateQrSvgDataUri(buildCustomerPriorityQrPayload(currentLoggedCustomer), 84);
            custQrBox.innerHTML = `
                <div style="text-align:right; flex:1;">
                    <div style="font-size:0.84rem; font-weight:bold; color:#002060;">🪪 QR כרטיס לקוח ל-Priority</div>
                    <div style="font-size:0.75rem; color:#475569; margin-top:2px;">מכיל את שם העסק, איש הקשר (${escapeXml(currentLoggedCustomer.contactName || currentLoggedCustomer.businessName || '')}), ח.פ/ע.מ, טלפון, אימייל וכתובת.</div>
                    <button type="button" onclick="openCustomerPriorityQrModal('${currentLoggedCustomer.id || ''}')" style="margin-top:5px; background:#0f766e; color:#fff; border:none; padding:4px 9px; border-radius:6px; font-size:0.75rem; font-weight:bold; cursor:pointer;">🔍 הצג / הגדל QR לקוח</button>
                </div>
                <img src="${custQrUri}" onclick="openCustomerPriorityQrModal('${currentLoggedCustomer.id || ''}')" alt="Customer Priority QR" style="width:74px; height:74px; border:1px solid #cbd5e1; border-radius:6px; padding:2px; background:#fff; cursor:pointer; flex-shrink:0;" title="לחץ להגדלת QR כרטיס לקוח">
            `;
        }
        if (bNameInput) {
            bNameInput.value = currentLoggedCustomer.businessName || '';
        }
        if (dLocInput && currentLoggedCustomer.deliveryLocation) {
            dLocInput.value = currentLoggedCustomer.deliveryLocation;
        }
    } else {
        if (loginBox) loginBox.style.display = 'block';
        if (loggedBox) loggedBox.style.display = 'none';
        if (step2Inputs) step2Inputs.style.display = 'none';
        if (btnStart) btnStart.style.display = 'none';
        if (btnCatalogWelcome) btnCatalogWelcome.style.display = 'none';
    }
    const isRealAdminSession = !!(isAdminAuthenticated && currentLoggedAdminUser && (!currentLoggedCustomer || currentLoggedCustomer.isAdmin));
    if (!isRealAdminSession) {
        document.body.classList.remove('admin-mode');
    } else {
        document.body.classList.add('admin-mode');
    }
    const btnAdminWelcome = document.getElementById('btnWelcomeOpenAdminPanel');
    if (btnAdminWelcome) {
        btnAdminWelcome.style.display = isRealAdminSession ? 'block' : 'none';
    }
    const btnManage = document.getElementById('btnHeaderManage');
    if (btnManage) {
        if (isRealAdminSession) {
            btnManage.style.display = 'inline-flex';
            btnManage.innerHTML = `🏭 ממשק ספק (${currentLoggedAdminUser.fullName})`;
        } else {
            btnManage.style.display = 'none';
        }
    }
    updateCustomerOrdersCountBadge();
    updateAllChatUnreadBadges();
    refreshFavoriteStarsUI();
    renderInlineOrdersPanel();
}

function updateCustomerOrdersCountBadge() {
    if (typeof loadOrdersRepositoryData === 'function') loadOrdersRepositoryData();
    const myOrders = getOrdersForCurrentCustomer();
    const wBadge = document.getElementById('welcomeMyOrdersCount');
    const hBadge = document.getElementById('headerMyOrdersCount');
    const sBadge = document.getElementById('sidebarOrdersCount');
    if (wBadge) wBadge.textContent = myOrders.length;
    if (hBadge) hBadge.textContent = myOrders.length;
    if (sBadge) sBadge.textContent = myOrders.length;
}

function togglePasswordVisibility(inputId, btnEl) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    if (inp.type === 'password') {
        inp.type = 'text';
        if (btnEl) {
            btnEl.textContent = '🙈';
            btnEl.title = 'הסתר סיסמה';
        }
    } else {
        inp.type = 'password';
        if (btnEl) {
            btnEl.textContent = '👁️';
            btnEl.title = 'הצג סיסמה';
        }
    }
}
window.togglePasswordVisibility = togglePasswordVisibility;


function handleCustomerLoginAfterSync(matchedAdmin, _unused, rememberMe) {
    if (matchedAdmin.approved === false) {
        showToast('יוזר המנהל שלך ממתין לאישור מנהל ראשי.', 'info');
        return;
    }
    if (matchedAdmin.active === false) {
        showToast('יוזר מנהל זה חסום לכניסה.', 'error');
        return;
    }
    isAdminAuthenticated = true;
    currentLoggedAdminUser = matchedAdmin;
    try {
        safeSetStorage(STORAGE_KEY_CURRENT_ADMIN_SESSION, JSON.stringify(sanitizeSessionUser(matchedAdmin)), true);
        safeSetStorage(STORAGE_KEY_CURRENT_ADMIN_SESSION, JSON.stringify(sanitizeSessionUser(matchedAdmin)), false);
    } catch (e) {}
    document.body.classList.add('admin-mode');
    const btnManage = document.getElementById('btnHeaderManage');
    if (btnManage) btnManage.innerHTML = `🏭 ממשק ספק (${matchedAdmin.fullName})`;
    currentLoggedCustomer = {
        username: matchedAdmin.username,
        businessName: `מנהל: ${matchedAdmin.fullName} - קליל גולן`,
        deliveryLocation: '',
        isAdmin: true
    };
    try {
        safeSetStorage(STORAGE_KEY_CURRENT_CUST_SESSION, JSON.stringify(sanitizeSessionUser(currentLoggedCustomer)), true);
        if (rememberMe) safeSetStorage(STORAGE_KEY_CURRENT_CUST_REMEMBER, JSON.stringify(sanitizeSessionUser(currentLoggedCustomer)));
    } catch (e) {}
    recordAdminAuditLog('🔓 כניסת מנהל למערכת', matchedAdmin.fullName, `התחברות לממשק המנהל (${matchedAdmin.roleTitle || 'מנהל'})`, 'admin_user');
    refreshCustomerAuthUI();
    updateActiveOrderBanner();
    openProfileManager('orders');
    showToast(`התחברת בהצלחה כמנהל: ${matchedAdmin.fullName}!`, 'success');
}


async function triggerManualCloudSync() {
    if (!window.KlilStorage) {
        showToast('מודול השמירה klil-storage.js לא נטען.', 'error');
        return;
    }
    showToast('☁️ מסנכרן את כל הנתונים מול הענן...', 'info');
    await window.KlilStorage.pushFullSnapshot();
    await window.KlilStorage.pullAllFromCloud(true);
    if (typeof window.__onKlilStorageCloudSynced === 'function') window.__onKlilStorageCloudSynced('manual');
    showToast(`✅ כל הנתונים מסונכרנים בענן (${customersList.length} לקוחות, ${adminUsersList.length} מנהלים, ${ordersRepository.length} הזמנות)!`, 'success');
}
window.triggerManualCloudSync = triggerManualCloudSync;

async function handleCustomerLogin() {
    loadCustomersData();
    const uVal = (document.getElementById('custLoginUsername')?.value || '').trim();
    const pVal = (document.getElementById('custLoginPassword')?.value || '').trim();
    const rememberMe = !!document.getElementById('custRememberMeCheckbox')?.checked;

    if (!uVal || !pVal) {
        showToast('נא להזין שם משתמש/טלפון/אימייל וסיסמה.', 'error');
        return;
    }

    loadAdminUsersData();
    const matchedAdmin = adminUsersList.find(a =>
        a.username.toLowerCase() === uVal.toLowerCase() && a.password === pVal
    );
    if (matchedAdmin) {
        if (matchedAdmin.approved === false) {
            showToast('יוזר המנהל שלך ממתין לאישור מנהל ראשי.', 'info');
            return;
        }
        if (matchedAdmin.active === false) {
            showToast('יוזר מנהל זה חסום לכניסה.', 'error');
            return;
        }
        isAdminAuthenticated = true;
        currentLoggedAdminUser = matchedAdmin;
        try {
            safeSetStorage(STORAGE_KEY_CURRENT_ADMIN_SESSION, JSON.stringify(sanitizeSessionUser(matchedAdmin)), true);
            safeSetStorage(STORAGE_KEY_CURRENT_ADMIN_SESSION, JSON.stringify(sanitizeSessionUser(matchedAdmin)), false);
        } catch (e) {}
        document.body.classList.add('admin-mode');
        const btnManage = document.getElementById('btnHeaderManage');
        if (btnManage) btnManage.innerHTML = `🏭 ממשק ספק (${matchedAdmin.fullName})`;
        currentLoggedCustomer = {
            username: matchedAdmin.username,
            businessName: `מנהל: ${matchedAdmin.fullName} - קליל גולן`,
            deliveryLocation: '',
            isAdmin: true
        };
        try {
            safeSetStorage(STORAGE_KEY_CURRENT_CUST_SESSION, JSON.stringify(sanitizeSessionUser(currentLoggedCustomer)), true);
            if (rememberMe) safeSetStorage(STORAGE_KEY_CURRENT_CUST_REMEMBER, JSON.stringify(sanitizeSessionUser(currentLoggedCustomer)));
        } catch (e) {}
        recordAdminAuditLog('🔓 כניסת מנהל למערכת', matchedAdmin.fullName, `התחברות לממשק המנהל (${matchedAdmin.roleTitle || 'מנהל'})`, 'admin_user');
        if (typeof window.ensureCatalogAndAdminUIReady === 'function') {
            window.ensureCatalogAndAdminUIReady();
        }
        refreshCustomerAuthUI();
        updateActiveOrderBanner();
        openProfileManager('orders');
        showToast(`התחברת בהצלחה כמנהל: ${matchedAdmin.fullName}!`, 'success');
        return;
    }

    const cleanDigits = normalizePhoneDigits(uVal);
    let matched = customersList.find(c => {
        const isLegacyDemoPass = false;
        if (c.password !== pVal && !isLegacyDemoPass) return false;
        return (
            (c.username && c.username.toLowerCase() === uVal.toLowerCase()) ||
            (c.email && c.email.toLowerCase() === uVal.toLowerCase()) ||
            (c.businessName && c.businessName.toLowerCase() === uVal.toLowerCase()) ||
            (cleanDigits && normalizePhoneDigits(c.phone) === cleanDigits)
        );
    });

    if (!matched) {
        if (window.KlilStorage && typeof window.KlilStorage.pullAllFromCloud === 'function') {
            showToast('☁️ מסנכרן משתמשים מהענן...', 'info');
            await window.KlilStorage.pullAllFromCloud(true);
            loadAdminUsersData();
            loadCustomersData();
            const retryAdmin = adminUsersList.find(a =>
                a.username.toLowerCase() === uVal.toLowerCase() && a.password === pVal
            );
            if (retryAdmin) {
                return handleCustomerLoginAfterSync(retryAdmin, null, rememberMe);
            }
            const retryCust = customersList.find(c => {
                if (c.password !== pVal) return false;
                return (
                    (c.username && c.username.toLowerCase() === uVal.toLowerCase()) ||
                    (c.email && c.email.toLowerCase() === uVal.toLowerCase()) ||
                    (c.businessName && c.businessName.toLowerCase() === uVal.toLowerCase()) ||
                    (cleanDigits && normalizePhoneDigits(c.phone) === cleanDigits)
                );
            });
            if (retryCust) {
                matched = retryCust;
            }
        }
    }
    if (!matched) {
        showToast('פרטי הכניסה או הסיסמה שגויים. אם שכחת סיסמה לחץ על "🔑 שכחתי סיסמה / סיסמה חדשה".', 'error');
        return;
    }
    if (matched.approved === false) {
        const custQrUri = generateQrSvgDataUri(buildCustomerPriorityQrPayload(matched), 80);
        showCustAuthBannerMessage(
            `<div style="display:flex; align-items:center; justify-content:space-between; gap:10px;">` +
                `<div style="flex:1;">` +
                    `⏳ <b>חשבון הלקוח "${escapeXml(matched.businessName)}" (איש קשר: ${escapeXml(matched.contactName || '-')}) ממתין לאישור הספק.</b><br>` +
                    `ברגע שהספק יאשר את חשבונך תוכל להיכנס.` +
                `</div>` +
            `</div>`,
            false
        );
        showToast('חשבונך ממתין לאישור הספק (קליל גולן).', 'info');
        return;
    }
    if (matched.active === false) {
        showToast('חשבון לקוח זה אינו פעיל. אנא פנה להנהלת קליל גולן.', 'error');
        return;
    }

    isAdminAuthenticated = false;
    currentLoggedAdminUser = null;
    document.body.classList.remove('admin-mode');
    try {
        safeRemoveStorage(STORAGE_KEY_CURRENT_ADMIN_SESSION, true);
        safeRemoveStorage(STORAGE_KEY_CURRENT_ADMIN_SESSION, false);
    } catch (e) {}

    currentLoggedCustomer = matched;
    try {
        safeSetStorage(STORAGE_KEY_CURRENT_CUST_SESSION, JSON.stringify(sanitizeSessionUser(matched)), true);
        if (rememberMe) {
            safeSetStorage(STORAGE_KEY_CURRENT_CUST_REMEMBER, JSON.stringify(sanitizeSessionUser(matched)));
        } else {
            safeRemoveStorage(STORAGE_KEY_CURRENT_CUST_REMEMBER);
        }
    } catch (e) {}

    const bNameInput = document.getElementById('businessName');
    const dLocInput = document.getElementById('deliveryLocation');
    if (bNameInput) bNameInput.value = matched.businessName || '';
    if (dLocInput) dLocInput.value = matched.deliveryLocation || '';

    refreshCustomerAuthUI();
    updateActiveOrderBanner();
    showToast(`ברוך הבא, ${matched.businessName}! הפרטים מולאו אוטומטית.`, 'success');
}

function handleCustomerLogout() {
    currentLoggedCustomer = null;
    showOnlyFavoritesFilter = false;
    const _sInLogout = document.getElementById('searchInput');
    if (_sInLogout) _sInLogout.value = '';
    const _bAllLogout = document.getElementById('btnFilterAllProfiles');
    const _bFavLogout = document.getElementById('btnFilterFavProfiles');
    if (_bAllLogout) _bAllLogout.classList.add('active');
    if (_bFavLogout) _bFavLogout.classList.remove('active');
    activeEditingOrderNumber = null;
    activeEditingOrderRevision = 1;
    currentGeneratedOrderNumber = null;
    try {
        safeRemoveStorage(STORAGE_KEY_CURRENT_CUST_SESSION, true);
        safeRemoveStorage(STORAGE_KEY_CURRENT_CUST_REMEMBER);
        safeRemoveStorage(STORAGE_KEY_CURRENT_ADMIN_SESSION, true);
        safeRemoveStorage(STORAGE_KEY_CURRENT_ADMIN_SESSION, false);
        safeRemoveStorage('klil_golan_logged_customer_v1');
        isAdminAuthenticated = false;
        currentLoggedAdminUser = null;
        document.body.classList.remove('admin-mode');
    } catch (e) {}
    const uIn = document.getElementById('custLoginUsername');
    const pIn = document.getElementById('custLoginPassword');
    if (uIn) uIn.value = '';
    if (pIn) pIn.value = '';
    const bNameInput = document.getElementById('businessName');
    const dLocInput = document.getElementById('deliveryLocation');
    const cNameInput = document.getElementById('customerName');
    const notesInput = document.getElementById('orderGeneralNotes');
    if (bNameInput) bNameInput.value = '';
    if (dLocInput) dLocInput.value = '';
    if (cNameInput) cNameInput.value = '';
    if (notesInput) notesInput.value = '';
    orderCart = [];
    renderCart();
    resetOrderButtons();
    document.getElementById('main-app').style.display = 'none';
    document.getElementById('welcome-screen').style.display = 'flex';
    switchCustomerAuthMode('login');
    refreshCustomerAuthUI();
    updateActiveOrderBanner();
    showToast('התנתקת מהחשבון. חזרת לחלון הכניסה הראשי.', 'info');
}

const originalStartOrderFn = window.startOrder;
window.startOrder = function() {
    // 27.12 (יורם): לקוח מוקפא לא פותח הזמנה חדשה ולא שולח הזמנה (גם השרת חוסם)
    if (typeof currentLoggedCustomer !== 'undefined' && currentLoggedCustomer && currentLoggedCustomer.frozen && !isAdminAuthenticated) {
        showToast('החשבון מוקפא כרגע. לפרטים פנה לקליל גולן.', 'error');
        return;
    }
    if (!currentLoggedCustomer && !isAdminAuthenticated) {
        showToast('נא להתחבר תחילה עם שם משתמש וסיסמה.', 'error');
        return;
    }
    let bName = document.getElementById('businessName').value.trim();
    if (!bName && currentLoggedCustomer && currentLoggedCustomer.businessName) {
        document.getElementById('businessName').value = currentLoggedCustomer.businessName;
        bName = currentLoggedCustomer.businessName;
    }
    if (!bName) {
        showToast('אנא מלא את שם העסק לפני הכניסה למערכת.', 'error');
        return;
    }
    if (typeof window.ensureCatalogAndAdminUIReady === 'function') window.ensureCatalogAndAdminUIReady();
    showOnlyFavoritesFilter = false;
    const _sInStart = document.getElementById('searchInput');
    if (_sInStart) _sInStart.value = '';
    const _bAllStart = document.getElementById('btnFilterAllProfiles');
    const _bFavStart = document.getElementById('btnFilterFavProfiles');
    if (_bAllStart) _bAllStart.classList.add('active');
    if (_bFavStart) _bFavStart.classList.remove('active');
    if (typeof window.filterItems === 'function') window.filterItems();
    applySavedProfileEdits();
    loadOrdersRepositoryData();
    document.getElementById('welcome-screen').style.display = 'none';
    document.getElementById('main-app').style.display = 'block';
    closeMobileCartDrawer();
    pushInAppHistoryState('main-app');
    enhanceProfileControlsWithLabelsAndColor();
    configureInternalOrderSubmissionButtons();
    updateActiveOrderBanner();
    refreshFavoriteStarsUI();
    refreshProfileQrBadgesInCatalog();
    renderInlineOrdersPanel();
    window.scrollTo(0, 0);
};

// "הוקם על ידי": רק למנהל במערכת, לא בהדפסה ולא ללקוח (יורם 16.12)
function klilCreatedByText(o) {
    if (!o || !o.createdByName || typeof isAdminAuthenticated === 'undefined' || !isAdminAuthenticated) return '';
    const t = Date.parse(o.createdAt);
    const ds = isNaN(t) ? '' : new Date(t).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    return 'הוקם על ידי ' + o.createdByName + (ds ? ', ' + ds : '');
}
window.klilCreatedByText = klilCreatedByText;

function updateActiveOrderBanner() {
    const banner = document.getElementById('activeOrderStatusBanner');
    if (!banner) return;

    const custTitle = currentLoggedCustomer ? (currentLoggedCustomer.businessName || currentLoggedCustomer.username) : (document.getElementById('businessName')?.value || 'אורח');
    const clientRef = document.getElementById('customerName')?.value.trim() || '';
    const clientRefHtml = clientRef ? ` | שייך ללקוח: <b>${escapeXml(clientRef)}</b>` : '';

    if (activeEditingOrderNumber) {
        const ordObj = ordersRepository.find(o => o.orderNumber === activeEditingOrderNumber);
        const stBadge = ordObj ? getStatusBadgeHtml(ordObj.status) : '';
        banner.className = 'active-order-banner editing-mode';
        banner.innerHTML = `
            <div>
                ✏️ <b>עריכת הזמנה קיימת:</b> <span class="order-num-pill">#${escapeXml(activeEditingOrderNumber)}</span>
                (עדכון מס' ${activeEditingOrderRevision}) ${stBadge} | עסק: <b>${escapeXml(custTitle)}</b>${clientRefHtml}${klilCreatedByText(ordObj) ? ` | 🧾 ${escapeXml(klilCreatedByText(ordObj))}` : ''}
            </div>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                <button type="button" onclick="startBrandNewOrder()" style="background:#fff; color:#d35400; border:none; padding:4px 10px; border-radius:6px; font-weight:bold; font-size:0.82rem; cursor:pointer;">✖️ בטל עריכה ופתח הזמנה חדשה</button>
            </div>
        `;
    } else {
        const contactPersonStr = (currentLoggedCustomer && currentLoggedCustomer.contactName) ? ` (איש קשר: <b>${escapeXml(currentLoggedCustomer.contactName)}</b>)` : '';
        banner.className = 'active-order-banner';
        banner.innerHTML = `
            <div>
                🏢 לקוח מחובר: <b>${escapeXml(custTitle)}</b>${contactPersonStr}${clientRefHtml}
            </div>
            <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                <button type="button" onclick="openCustomerChatModal()" style="background:#128c7e; color:#fff; border:1px solid rgba(255,255,255,0.35); padding:3px 10px; border-radius:6px; font-size:0.8rem; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; gap:5px;">
                    <span>💬 צ'אט עם הספק</span>
                    <span id="bannerChatUnreadBadge" class="chat-unread-pill" style="display:none;">0</span>
                </button>
                <button type="button" id="btnBannerCustPriorityQr" onclick="openCustomerPriorityQrModal(currentLoggedCustomer ? currentLoggedCustomer.id : null)" style="background:rgba(255,255,255,0.14); color:#fff; border:1px solid rgba(255,255,255,0.35); padding:3px 9px; border-radius:6px; font-size:0.8rem; font-weight:600; cursor:pointer;">🪪 QR כרטיס לקוח</button>
                <button type="button" onclick="goBackToWelcomeScreen()" style="background:rgba(255,255,255,0.14); color:#fff; border:1px solid rgba(255,255,255,0.35); padding:3px 9px; border-radius:6px; font-size:0.8rem; cursor:pointer;">🏠 פרטי לקוח</button>
            </div>
        `;
    }
}

function goBackToWelcomeScreen() {
    document.getElementById('main-app').style.display = 'none';
    document.getElementById('welcome-screen').style.display = 'flex';
    refreshCustomerAuthUI();
}

function startBrandNewOrder() {
    activeEditingOrderNumber = null;
    activeEditingOrderRevision = 1;
    currentGeneratedOrderNumber = null;
    orderCart = [];
    const notesEl = document.getElementById('orderGeneralNotes');
    if (notesEl) notesEl.value = '';
    const noticeEl = document.getElementById('lastSubmittedOrderNotice');
    if (noticeEl) noticeEl.style.display = 'none';
    renderCart();
    resetOrderButtons();
    configureInternalOrderSubmissionButtons();
    closeMyOrdersModal();
    switchSidebarTab('cart');
    renderInlineOrdersPanel();
    if (document.getElementById('welcome-screen').style.display !== 'none') {
        window.startOrder();
    } else {
        updateActiveOrderBanner();
    }
}

async function saveOrUpdateOrderInRepository() {
    if (orderCart.length === 0) return null;

    loadOrdersRepositoryData();

    const bName = document.getElementById('businessName')?.value.trim() || (currentLoggedCustomer ? currentLoggedCustomer.businessName : 'לא צוין');
    const dLoc = document.getElementById('deliveryLocation')?.value.trim() || (currentLoggedCustomer ? currentLoggedCustomer.deliveryLocation : 'לא צוין');
    const cName = document.getElementById('customerName')?.value.trim() || 'לא צוין';
    const defColor = document.getElementById('global-color')?.value.trim() || 'לבן';
    const orderNotes = document.getElementById('orderGeneralNotes')?.value.trim() || '';
    const custUser = currentLoggedCustomer ? currentLoggedCustomer.username : bName;
    const nowStr = new Date().toLocaleString('he-IL', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' });

    let totalWeight = 0;
    let totalUnits = 0;
    const pricingCust = getPricingCustomerForActiveOrder(null);
    const cleanItems = orderCart.map(it => {
        totalWeight += Number(it.weight) || 0;
        totalUnits += Number(it.qty) || 0;
        const pInfo = calculateOrderItemPricing(it, pricingCust, defColor);
        return {
            itemId: it.itemId || '',
            desc: it.desc || '',
            cat: getProfileBarcodeCode(it.itemId, it.cat),
            qty: it.qty || 1,
            length: it.length || 6,
            color: it.color || defColor,
            weight: Number(it.weight) || 0,
            priceCode: pInfo.codeKey,
            unitPrice: pInfo.unitPrice,
            lineSubtotal: pInfo.lineSubtotal,
            note: it.note || '',
            ...(it.importCode ? { importCode: it.importCode } : {})
        };
    });
    const orderFinTotals = calculateOrderFinancialTotals(cleanItems, pricingCust, defColor);

    let orderRecord = null;

    if (activeEditingOrderNumber) {
        const existingIdx = ordersRepository.findIndex(o => o.orderNumber === activeEditingOrderNumber);
        if (existingIdx !== -1) {
            const existing = ordersRepository[existingIdx];
            existing.businessName = bName;
            existing.deliveryLocation = dLoc;
            existing.clientLabel = cName;
            existing.defaultColor = defColor;
            existing.orderNotes = orderNotes;
            existing.items = cleanItems;
            existing.totalUnits = totalUnits;
            existing.totalWeight = Number(totalWeight.toFixed(2));
            existing.subtotalBeforeVat = orderFinTotals.subtotal;
            existing.vatAmount = orderFinTotals.vatAmount;
            existing.totalWithVat = orderFinTotals.totalWithVat;
            existing.revision = activeEditingOrderRevision;
            existing.status = 'לא טופל';
            existing.updatedAt = nowStr;
            orderRecord = existing;
        }
        currentGeneratedOrderNumber = activeEditingOrderNumber;
    }

    if (!orderRecord) {
        const alloc = await allocateNextUniqueOrderNumberFromServer();
        currentGeneratedOrderNumber = alloc.orderNumber;
        orderRecord = {
            id: Date.now(),
            orderNumber: alloc.orderNumber,
            orderSeq: alloc.orderSeq,
            customerUsername: custUser,
            businessName: bName,
            deliveryLocation: dLoc,
            clientLabel: cName,
            defaultColor: defColor,
            orderNotes: orderNotes,
            supplierNotes: '',
            deliveredDate: '',
            deliveredDateIso: '',
            items: cleanItems,
            totalUnits: totalUnits,
            totalWeight: Number(totalWeight.toFixed(2)),
            subtotalBeforeVat: orderFinTotals.subtotal,
            vatAmount: orderFinTotals.vatAmount,
            totalWithVat: orderFinTotals.totalWithVat,
            status: 'לא טופל',
            revision: 1,
            createdAt: nowStr,
            updatedAt: nowStr
        };
        ordersRepository.unshift(orderRecord);
    }

    saveOrdersRepositoryData();
    updateCustomerOrdersCountBadge();

    if (window.KlilSync) await window.KlilSync.pushOrder(orderRecord);

    return orderRecord;
}

function getOrdersForCurrentCustomer() {
    if (isAdminAuthenticated && currentLoggedAdminUser && (!currentLoggedCustomer || currentLoggedCustomer.isAdmin)) {
        return ordersRepository;
    }
    if (!currentLoggedCustomer) {
        const bName = document.getElementById('businessName')?.value.trim();
        if (!bName) return ordersRepository;
        return ordersRepository.filter(o => o.businessName === bName);
    }
    return ordersRepository.filter(
        o => (o.customerUsername && o.customerUsername.toLowerCase() === currentLoggedCustomer.username.toLowerCase()) ||
             (o.businessName && o.businessName === currentLoggedCustomer.businessName)
    );
}

function populateCustomerFilterDropdowns(myOrders) {
    const clientsSet = new Set();
    const colorsSet = new Set();

    myOrders.forEach(o => {
        const cl = String(o.clientLabel || 'לא צוין').trim();
        if (cl) clientsSet.add(cl);
        getOrderColorsList(o).forEach(col => colorsSet.add(col));
    });

    const updateSelectOptions = (selectId, defaultLabel, valuesSet) => {
        const sel = document.getElementById(selectId);
        if (!sel) return;
        const prevVal = sel.value || 'all';
        sel.innerHTML = `<option value="all">${defaultLabel}</option>` +
            Array.from(valuesSet).map(v => `<option value="${escapeXml(v)}">${escapeXml(v)}</option>`).join('');
        if (Array.from(valuesSet).includes(prevVal)) {
            sel.value = prevVal;
        } else {
            sel.value = 'all';
        }
    };

    updateSelectOptions('myOrdersClientFilterSelect', '👤 כל הלקוחות / פרויקטים', clientsSet);
    updateSelectOptions('myOrdersColorFilterSelect', '🎨 כל הצבעים', colorsSet);
    updateSelectOptions('sidebarOrdersClientFilter', '👤 כל הלקוחות', clientsSet);
    updateSelectOptions('sidebarOrdersColorFilter', '🎨 כל הצבעים', colorsSet);
}

let sidebarInlineEditingOrderNum = null;
let sidebarInlineEditDraft = null;

function toggleSidebarInlineOrderEdit(orderNumber) {
    loadOrdersRepositoryData();
    if (sidebarInlineEditingOrderNum === orderNumber) {
        sidebarInlineEditingOrderNum = null;
        sidebarInlineEditDraft = null;
        renderInlineOrdersPanel();
        return;
    }
    const ord = ordersRepository.find(o => o.orderNumber === orderNumber);
    if (!ord) return;
    if (isOrderLockedForCustomerEdit(ord)) {
        showToast('🔒 הזמנה זו כבר בטיפול הספק ולכן לא ניתן לשנות אותה.', 'error');
        return;
    }
    sidebarInlineEditingOrderNum = orderNumber;
    sidebarInlineEditDraft = JSON.parse(JSON.stringify(ord));
    renderInlineOrdersPanel();
}
window.toggleSidebarInlineOrderEdit = toggleSidebarInlineOrderEdit;

function updateSidebarDraftOrderMeta(field, val) {
    if (!sidebarInlineEditDraft) return;
    sidebarInlineEditDraft[field] = val;
}
window.updateSidebarDraftOrderMeta = updateSidebarDraftOrderMeta;

function updateSidebarDraftOrderItem(itemIdx, field, val) {
    if (!sidebarInlineEditDraft || !sidebarInlineEditDraft.items || !sidebarInlineEditDraft.items[itemIdx]) return;
    const it = sidebarInlineEditDraft.items[itemIdx];
    const prevQty = Number(it.qty) || 1;
    const prevLen = Number(it.length) || 6;

    if (field === 'qty') {
        const q = parseFloat(val);
        if (isNaN(q) || q <= 0) return;
        it.qty = q;
    } else if (field === 'length') {
        const l = parseFloat(val);
        if (isNaN(l) || l <= 0) return;
        it.length = l;
    } else if (field === 'color') {
        it.color = String(val || '').trim() || 'לבן';
        delete it.priceCode;
        delete it.unitPrice;
        delete it.customUnitPrice;
        delete it.lineSubtotal;
        it.priceCode = detectPriceCodeForItem(it, sidebarInlineEditDraft.defaultColor || 'לבן');
        const codeBadge = document.getElementById('sidebarDraftItemCode_' + itemIdx);
        if (codeBadge) codeBadge.textContent = it.priceCode;
    } else if (field === 'note') {
        it.note = String(val || '');
    }

    let unitWeight6m = 0;
    const rowEl = it.itemId
        ? document.querySelector(`.item-row[data-id="${it.itemId}"]`)
        : Array.from(document.querySelectorAll('.item-row')).find(r => r.dataset.desc === it.desc);
    if (rowEl && parseFloat(rowEl.dataset.weight) > 0) {
        unitWeight6m = parseFloat(rowEl.dataset.weight);
    } else if (Number(it.weight) > 0 && prevQty > 0 && prevLen > 0) {
        unitWeight6m = (Number(it.weight) / (prevQty * prevLen)) * 6;
    }
    if (unitWeight6m > 0) {
        it.weight = Number(((unitWeight6m / 6) * (Number(it.length) || 6) * (Number(it.qty) || 1)).toFixed(2));
    }

    let totW = 0, totU = 0;
    sidebarInlineEditDraft.items.forEach(x => {
        totW += Number(x.weight) || 0;
        totU += Number(x.qty) || 0;
    });
    const summaryEl = document.getElementById('sidebarDraftTotalsLabel');
    if (summaryEl) {
        summaryEl.textContent = `סה״כ מעודכן: ${totU} יח' | ${totW.toFixed(2)} ק״ג`;
    }
}
window.updateSidebarDraftOrderItem = updateSidebarDraftOrderItem;

function removeSidebarDraftOrderItem(itemIdx) {
    if (!sidebarInlineEditDraft || !sidebarInlineEditDraft.items) return;
    if (sidebarInlineEditDraft.items.length <= 1) {
        showToast('חייב להישאר לפחות פרופיל אחד בהזמנה.', 'error');
        return;
    }
    sidebarInlineEditDraft.items.splice(itemIdx, 1);
    renderInlineOrdersPanel();
}
window.removeSidebarDraftOrderItem = removeSidebarDraftOrderItem;

async function saveSidebarInlineOrderEdit() {
    if (!sidebarInlineEditDraft) return false;
    loadOrdersRepositoryData();
    const ordIdx = ordersRepository.findIndex(o => o.orderNumber === sidebarInlineEditDraft.orderNumber);
    if (ordIdx === -1) return false;
    const existing = ordersRepository[ordIdx];
    if (isOrderLockedForCustomerEdit(existing)) {
        showToast('🔒 ההזמנה עברה לטיפול הספק ולא ניתן לשנותה.', 'error');
        sidebarInlineEditingOrderNum = null;
        sidebarInlineEditDraft = null;
        renderInlineOrdersPanel();
        return false;
    }

    const pricingCust = getPricingCustomerForActiveOrder(existing.customerUsername);
    const defCol = existing.defaultColor || 'לבן';
    let totalW = 0, totalU = 0;
    const cleanItems = (sidebarInlineEditDraft.items || []).map(it => {
        totalW += Number(it.weight) || 0;
        totalU += Number(it.qty) || 0;
        const itemColor = String(it.color || defCol).trim();
        const itemCopy = {
            ...it,
            qty: Number(it.qty) || 1,
            length: Number(it.length) || 6,
            color: itemColor,
            weight: Number(it.weight) || 0,
            note: it.note || ''
        };
        const pInfo = calculateOrderItemPricing(itemCopy, pricingCust, defCol);
        return {
            ...itemCopy,
            priceCode: pInfo.codeKey,
            unitPrice: pInfo.unitPrice,
            lineSubtotal: pInfo.lineSubtotal
        };
    });
    const orderFinTotals = calculateOrderFinancialTotals(cleanItems, pricingCust, defCol);
    existing.subtotalBeforeVat = orderFinTotals.subtotal;
    existing.vatAmount = orderFinTotals.vatAmount;
    existing.totalWithVat = orderFinTotals.totalWithVat;

    const nowStr = new Date().toLocaleString('he-IL', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' });
    existing.clientLabel = String(sidebarInlineEditDraft.clientLabel || '').trim() || existing.clientLabel || 'לא צוין';
    existing.orderNotes = String(sidebarInlineEditDraft.orderNotes || '').trim();
    existing.items = cleanItems;
    existing.totalUnits = totalU;
    existing.totalWeight = Number(totalW.toFixed(2));
    existing.revision = (Number(existing.revision) || 1) + 1;
    existing.updatedAt = nowStr;

    saveOrdersRepositoryData();
    const savedNum = existing.orderNumber;
    const savedRev = existing.revision;
    sidebarInlineEditingOrderNum = null;
    sidebarInlineEditDraft = null;

    renderInlineOrdersPanel();
    renderMyOrdersList();
    renderAdminOrdersRepository();
    showToast(`✅ ההזמנה #${savedNum} עודכנה ישירות ונשלחה לספק (עדכון #${savedRev})!`, 'success');

    const client = window.supabaseClient || (typeof supabaseClient !== 'undefined' ? supabaseClient : null);
    if (client) {
        try {
            await (window.KlilSync ? window.KlilSync.updateOrderFields(existing.orderNumber, {
                client_label: existing.clientLabel,
                order_notes: existing.orderNotes,
                items: existing.items,
                total_units: existing.totalUnits,
                total_weight: existing.totalWeight,
                revision: existing.revision,
                updated_at: new Date().toISOString()
            }) : null);
        } catch (e) {}
    }
    return true;
}
window.saveSidebarInlineOrderEdit = saveSidebarInlineOrderEdit;

let _largeOrderEditDraft = null;

function openLargeOrderViewEditModal(orderNumber) {
    // 26.12: מתוך "ההזמנות שלי" של הלקוח הקטלוג עוד לא נטען, ובלעדיו אין לשורות תמונות
    if (typeof window.ensureCatalogAndAdminUIReady === 'function') window.ensureCatalogAndAdminUIReady();
    loadOrdersRepositoryData();
    const ord = ordersRepository.find(o => o.orderNumber === orderNumber);
    if (!ord) {
        showToast('ההזמנה לא נמצאה.', 'error');
        return false;
    }
    _largeOrderEditDraft = JSON.parse(JSON.stringify(ord));

    let ov = document.getElementById('largeOrderViewEditOverlay');
    if (!ov) {
        ov = document.createElement('div');
        ov.id = 'largeOrderViewEditOverlay';
        ov.style.cssText = 'position:fixed; inset:0; z-index:999990; background:rgba(15,23,42,0.75); display:flex; align-items:center; justify-content:center; padding:14px; direction:rtl;';
        ov.onclick = function(e) { if (e.target === ov) closeLargeOrderViewEditModal(); };
        document.body.appendChild(ov);
    }
    renderLargeOrderViewEditModal();
    ov.style.display = 'flex';
    return true;
}
window.openLargeOrderViewEditModal = openLargeOrderViewEditModal;

function closeLargeOrderViewEditModal() {
    _largeOrderEditDraft = null;
    const ov = document.getElementById('largeOrderViewEditOverlay');
    if (ov) ov.style.display = 'none';
}
window.closeLargeOrderViewEditModal = closeLargeOrderViewEditModal;

function updateLargeOrderDraftItem(idx, field, val) {
    if (!_largeOrderEditDraft || !_largeOrderEditDraft.items || !_largeOrderEditDraft.items[idx]) return;
    const it = _largeOrderEditDraft.items[idx];
    const prevQty = Number(it.qty) || 1;
    const prevLen = Number(it.length) || 6;

    if (field === 'qty') {
        const q = parseFloat(val);
        if (isNaN(q) || q <= 0) return;
        it.qty = q;
    } else if (field === 'length') {
        const l = parseFloat(val);
        if (isNaN(l) || l <= 0) return;
        it.length = l;
    } else if (field === 'color') {
        it.color = String(val || '').trim() || 'לבן';
        delete it.priceCode;
        delete it.unitPrice;
        delete it.customUnitPrice;
        delete it.lineSubtotal;
    } else if (field === 'note') {
        it.note = String(val || '');
    } else if (field === 'price') {
        if (!isAdminAuthenticated || !klilOrderUnhandledStatus(_largeOrderEditDraft.status)) return;
        const pv = parseFloat(val);
        if (!isNaN(pv) && pv > 0) it.customUnitPrice = Number(pv.toFixed(2));
        else delete it.customUnitPrice;
    }

    let unitWeight6m = 0;
    const rowEl = it.itemId
        ? document.querySelector(`.item-row[data-id="${it.itemId}"]`)
        : Array.from(document.querySelectorAll('.item-row')).find(r => r.dataset.desc === it.desc);
    if (rowEl && parseFloat(rowEl.dataset.weight) > 0) {
        unitWeight6m = parseFloat(rowEl.dataset.weight);
    } else if (Number(it.weight) > 0 && prevQty > 0 && prevLen > 0) {
        unitWeight6m = (Number(it.weight) / (prevQty * prevLen)) * 6;
    }
    if (unitWeight6m > 0) {
        it.weight = Number(((unitWeight6m / 6) * (Number(it.length) || 6) * (Number(it.qty) || 1)).toFixed(2));
    }

    const pricingCust = getPricingCustomerForActiveOrder(_largeOrderEditDraft.customerUsername);
    const pInfo = calculateOrderItemPricing(it, pricingCust, _largeOrderEditDraft.defaultColor || 'לבן');
    it.priceCode = pInfo.codeKey;
    it.unitPrice = pInfo.unitPrice;
    it.lineSubtotal = pInfo.lineSubtotal;

    const codeCell = document.getElementById('largeOrdCode_' + idx);
    if (codeCell) codeCell.textContent = pInfo.codeKey;
    const wtCell = document.getElementById('largeOrdWt_' + idx);
    if (wtCell) wtCell.textContent = Number(it.weight || 0).toFixed(2) + ' ק״ג';
    const subCell = document.getElementById('largeOrdSub_' + idx);
    if (subCell) subCell.textContent = pInfo.lineSubtotal > 0 ? formatIlsMoney(pInfo.lineSubtotal) : '-';

    let totU = 0, totW = 0;
    _largeOrderEditDraft.items.forEach(x => { totU += Number(x.qty) || 0; totW += Number(x.weight) || 0; });
    const fin = calculateOrderFinancialTotals(_largeOrderEditDraft.items, pricingCust, _largeOrderEditDraft.defaultColor || 'לבן');
    const totBar = document.getElementById('largeOrdTotalsBar');
    if (totBar) {
        totBar.innerHTML = `סה״כ: <b>${totU} יח'</b> | <b>${totW.toFixed(2)} ק״ג</b>` +
            (fin.totalWithVat > 0 ? ` | לפני מע״מ: <b>${formatIlsMoney(fin.subtotal)}</b> | כולל מע״מ: <b style="color:#002060;">${formatIlsMoney(fin.totalWithVat)}</b>` : '');
    }
}
window.updateLargeOrderDraftItem = updateLargeOrderDraftItem;

function removeLargeOrderDraftItem(idx) {
    if (!_largeOrderEditDraft || !_largeOrderEditDraft.items) return;
    if (_largeOrderEditDraft.items.length <= 1) {
        showToast('חייב להישאר לפחות פרופיל אחד בהזמנה.', 'error');
        return;
    }
    _largeOrderEditDraft.items.splice(idx, 1);
    renderLargeOrderViewEditModal();
}
window.removeLargeOrderDraftItem = removeLargeOrderDraftItem;

function klilOrderUnhandledStatus(st) {
    const s = String(st == null ? '' : st).trim();
    return s === '' || s === 'חדשה' || s.includes('לא טופל') || s.includes('התקבלה') || s.includes('עודכנה');
}
window.klilOrderUnhandledStatus = klilOrderUnhandledStatus;

function renderLargeOrderViewEditModal() {
    const ov = document.getElementById('largeOrderViewEditOverlay');
    if (!ov || !_largeOrderEditDraft) return;
    const o = _largeOrderEditDraft;
    const locked = isOrderLockedForCustomerEdit(o) && !isAdminAuthenticated;
    const meta = getStageMeta(o.status);
    // 21.12 (יורם): מחיר לשורה, מנהל בלבד, רק כשההזמנה לא טופלה. השרת נועל גם הוא
    const priceEditable = !!isAdminAuthenticated && klilOrderUnhandledStatus(o.status);
    // 26.12 (יורם): טור "התקבל" (מה שהתקבל להזמנה, חוסר/עודף) הוא כלי של המנהל - אצל הלקוח ובכניסה כלקוח הוא לא מוצג
    const showReceived = !!isAdminAuthenticated;
    const pricingCust = getPricingCustomerForActiveOrder(o.customerUsername);

    let totU = 0, totW = 0;
    const rowsHtml = (o.items || []).map((it, idx) => {
        totU += Number(it.qty) || 0;
        totW += Number(it.weight) || 0;
        const pInfo = calculateOrderItemPricing(it, pricingCust, o.defaultColor || 'לבן');
        const barcode = getProfileBarcodeCode(it.itemId, it.cat);
        const itemImgSrc = klilOrderItemImg(it);
        return `
            <tr style="border-bottom:1px solid #e2e8f0;">
                <td style="padding:8px; text-align:center; font-weight:bold;">${idx + 1}</td>
                <td style="padding:6px; text-align:center;">${itemImgSrc ? `<img src="${escapeXml(itemImgSrc)}" alt="${escapeXml(it.desc || '')}" style="width:48px; height:48px; object-fit:contain; border:1px solid #cbd5e1; border-radius:6px; background:#fff; padding:2px;">` : '-'}</td>
                <td style="padding:8px; font-family:monospace; font-weight:bold; color:#002060;">${escapeXml(barcode)}</td>
                <td style="padding:8px; font-weight:600;">${escapeXml(it.desc || '')}${it.note ? `<div style="font-size:0.78rem; font-weight:normal; color:#334155; margin-top:2px;">הערה: ${escapeXml(it.note)}</div>` : ''}</td>
                <td style="padding:8px; text-align:center;">
                    ${it.originalQty != null ? `<b title="הכמות שהוזמנה. היא לא משתנה">${escapeXml(String(it.originalQty))}</b>` : locked ? escapeXml(String(it.qty || 1)) : `<input type="number" min="1" step="1" value="${Number(it.qty) || 1}" oninput="updateLargeOrderDraftItem(${idx}, 'qty', this.value)" style="width:68px; padding:5px; border:1px solid #94a3b8; border-radius:6px; text-align:center; font-weight:bold;">`}
                </td>
                ${showReceived ? `<td class="klil-paintback" data-line="${idx}" style="padding:8px; text-align:center; white-space:nowrap;">${(window.KlilPurchase && KlilPurchase.paintBackCell) ? KlilPurchase.paintBackCell(idx) : ''}</td>` : ''}
                <td style="padding:8px; text-align:center;">
                    ${locked ? escapeXml(String(it.length || 6)) : `<input type="number" min="0.5" step="0.5" value="${Number(it.length) || 6}" oninput="updateLargeOrderDraftItem(${idx}, 'length', this.value)" style="width:68px; padding:5px; border:1px solid #94a3b8; border-radius:6px; text-align:center;">`}
                </td>
                <td style="padding:8px; text-align:center;">
                    ${locked ? escapeXml(it.color || 'לבן') : `<input type="text" value="${escapeXml(it.color || 'לבן')}" oninput="updateLargeOrderDraftItem(${idx}, 'color', this.value)" style="width:115px; padding:5px; border:1px solid #94a3b8; border-radius:6px; text-align:center;">`}
                </td>
                <td style="padding:8px; text-align:center;"><span id="largeOrdCode_${idx}" style="background:#e0f2fe; color:#0369a1; border:1px solid #bae6fd; border-radius:5px; padding:2px 7px; font-weight:bold; font-size:0.82rem;">${escapeXml(pInfo.codeKey)}</span></td>
                <td style="padding:6px; text-align:center; white-space:nowrap;">${priceEditable
                    ? `<input type="number" min="0" step="0.01" value="${Number(it.customUnitPrice) > 0 ? Number(it.customUnitPrice) : ''}" placeholder="${Number(pInfo.unitPrice || 0).toFixed(2)}" title="מחיר ידני לשורה. ריק = לפי המחירון" oninput="updateLargeOrderDraftItem(${idx}, 'price', this.value)" style="width:78px; padding:5px; border:1px solid #f59e0b; border-radius:6px; text-align:center;"><div style="font-size:0.7rem; color:#64748b;">${escapeXml(pInfo.unitLabel || '')}${Number(it.customUnitPrice) > 0 ? ' · ידני' : ''}</div>`
                    : (Number(pInfo.unitPrice) > 0 ? `${formatIlsMoney(pInfo.unitPrice)}<div style="font-size:0.7rem; color:#64748b;">${escapeXml(pInfo.unitLabel || '')}</div>` : '-')}</td>
                <td id="largeOrdWt_${idx}" style="padding:8px; text-align:center;">${Number(it.weight || 0).toFixed(2)} ק״ג</td>
                <td id="largeOrdSub_${idx}" style="padding:8px; text-align:center; font-weight:bold; color:#002060;">${pInfo.lineSubtotal > 0 ? formatIlsMoney(pInfo.lineSubtotal) : '-'}</td>
                ${!locked ? `<td style="padding:8px; text-align:center;"><button type="button" onclick="removeLargeOrderDraftItem(${idx})" style="background:#fee2e2; color:#b91c1c; border:1px solid #fca5a5; border-radius:6px; padding:4px 8px; cursor:pointer; font-weight:bold;">🗑️</button></td>` : ''}
            </tr>
        `;
    }).join('');

    const fin = calculateOrderFinancialTotals(o.items || [], pricingCust, o.defaultColor || 'לבן');
    ov.innerHTML = `
        <div style="background:#ffffff; border-radius:14px; width:98vw; max-width:1420px; height:94vh; max-height:94vh; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 24px 60px rgba(0,0,0,0.45); border:2px solid #002060;">
            <div style="background:#002060; color:#fff; padding:14px 20px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                    <span style="font-size:1.15rem; font-weight:800;">👁️ צפייה ועריכת הזמנה #${escapeXml(o.orderNumber)}</span>
                    <span class="status-badge ${meta.css}">${klilStageLabelWithDate(o)}</span>
                    ${locked ? '<span style="background:#fee2e2; color:#991b1b; padding:3px 9px; border-radius:8px; font-size:0.8rem; font-weight:bold;">🔒 נעול לעריכה (בטיפול ספק)</span>' : '<span style="background:#dcfce7; color:#166534; padding:3px 9px; border-radius:8px; font-size:0.8rem; font-weight:bold;">🟢 פתוח לעריכה</span>'}
                </div>
                <button type="button" onclick="closeLargeOrderViewEditModal()" style="background:transparent; color:#fff; border:1px solid rgba(255,255,255,0.4); border-radius:8px; padding:4px 12px; font-size:1.1rem; cursor:pointer;">✕ סגור</button>
            </div>
            <div style="padding:16px 20px; overflow-y:auto; flex:1; background:#f8fafc;">
                <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:10px; background:#fff; padding:12px; border-radius:10px; border:1px solid #cbd5e1; margin-bottom:14px;">
                    <div><label style="display:block; font-size:0.78rem; color:#64748b; font-weight:bold;">עסק</label><div style="font-weight:bold; color:#0f172a;">${escapeXml(o.businessName || '')}</div></div>
                    <div>
                        <label style="display:block; font-size:0.78rem; color:#64748b; font-weight:bold;">שם לקוח / פרויקט</label>
                        ${locked ? `<div style="font-weight:bold;">${escapeXml(o.clientLabel || 'לא צוין')}</div>` : `<input type="text" value="${escapeXml(o.clientLabel || '')}" oninput="_largeOrderEditDraft.clientLabel = this.value" style="width:100%; box-sizing:border-box; padding:5px 8px; border:1px solid #94a3b8; border-radius:6px;">`}
                    </div>
                    <div>
                        <label style="display:block; font-size:0.78rem; color:#64748b; font-weight:bold;">הערות להזמנה</label>
                        ${locked ? `<div>${escapeXml(o.orderNotes || '-')}</div>` : `<input type="text" value="${escapeXml(o.orderNotes || '')}" oninput="_largeOrderEditDraft.orderNotes = this.value" placeholder="הערות לספק..." style="width:100%; box-sizing:border-box; padding:5px 8px; border:1px solid #94a3b8; border-radius:6px;">`}
                    </div>
                    <div><label style="display:block; font-size:0.78rem; color:#64748b; font-weight:bold;">אספקה</label><div style="font-weight:bold; color:#0f172a;">${escapeXml(o.deliveredDate || formatIsoDateToDisplay(o.deliveredDateIso || '') || 'טרם סופק')}</div></div>
                    <div><label style="display:block; font-size:0.78rem; color:#64748b; font-weight:bold;">משקל כולל</label><div style="font-weight:bold; color:#0f172a;">${Number(o.totalWeight || 0).toFixed(1)} ק״ג</div>
                    </div>
                </div>
                <div style="background:#fff; border-radius:10px; border:1px solid #cbd5e1; overflow-x:auto;">
                    <table style="width:100%; border-collapse:collapse; font-size:0.9rem;">
                        <thead>
                            <tr style="background:#002060; color:#fff;">
                                <th style="padding:9px;">#</th>
                                <th style="padding:9px;">תמונה</th>
                                <th style="padding:9px;">מק״ט</th>
                                <th style="padding:9px;">תיאור פרופיל</th>
                                <th style="padding:9px;">הוזמן</th>
                                ${showReceived ? '<th style="padding:9px;" title="מה שהתקבל להזמנה ויוצא ללקוח, וחוסר או עודף מול מה שהוזמן">התקבל</th>' : ''}
                                <th style="padding:9px;">אורך (מ')</th>
                                <th style="padding:9px;">צבע</th>
                                <th style="padding:9px;">קוד מחיר</th>
                                <th style="padding:9px;">${priceEditable ? 'מחיר (ניתן לשינוי)' : 'מחיר'}</th>
                                <th style="padding:9px;">משקל</th>
                                <th style="padding:9px;">סה״כ שורה</th>
                                ${!locked ? '<th style="padding:9px;">הסר</th>' : ''}
                            </tr>
                        </thead>
                        <tbody>${rowsHtml}</tbody>
                    </table>
                </div>
                <div id="largeOrdTotalsBar" style="margin-top:12px; background:#eff6ff; border:1.5px solid #93c5fd; border-radius:10px; padding:10px 16px; font-size:0.98rem; text-align:center;">
                    סה״כ: <b>${totU} יח'</b> | <b>${totW.toFixed(2)} ק״ג</b>` +
                    (fin.totalWithVat > 0 ? ` | לפני מע״מ: <b>${formatIlsMoney(fin.subtotal)}</b> | כולל מע״מ: <b style="color:#002060;">${formatIlsMoney(fin.totalWithVat)}</b>` : '') + `
                </div>
                ${fin.totalWithVat > 0 ? '<div class="klil-price-note" style="color:#667781; font-size:0.8rem; margin-top:4px; text-align:center;">המחיר משוער לפי משקל תאורטי, החיוב הסופי לפי משקל בפועל.</div>' : ''}
            </div>
            <div style="padding:12px 20px; background:#f1f5f9; border-top:1px solid #cbd5e1; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    ${!locked ? `<button type="button" onclick="saveLargeOrderViewEditModal()" style="background:#16a34a; color:#fff; border:none; padding:10px 20px; border-radius:9px; font-weight:bold; cursor:pointer; font-size:0.95rem;">💾 שמור ועדכן הזמנה</button>` : ''}
                    <button type="button" onclick="viewOrderInExcelDirectly('${escapeXml(o.orderNumber)}')" style="background:#217346; color:#fff; border:none; padding:10px 16px; border-radius:9px; font-weight:bold; cursor:pointer; font-size:0.92rem;">📊 טופס הזמנה / הדפסה</button>
                </div>
                <button type="button" onclick="closeLargeOrderViewEditModal()" style="background:#64748b; color:#fff; border:none; padding:10px 18px; border-radius:9px; font-weight:bold; cursor:pointer; font-size:0.92rem;">סגור</button>
            </div>
        </div>
    `;
}

async function saveLargeOrderViewEditModal() {
    if (!_largeOrderEditDraft) return false;
    loadOrdersRepositoryData();
    const ordIdx = ordersRepository.findIndex(o => o.orderNumber === _largeOrderEditDraft.orderNumber);
    if (ordIdx === -1) return false;
    const existing = ordersRepository[ordIdx];
    if (isOrderLockedForCustomerEdit(existing) && !isAdminAuthenticated) {
        showToast('🔒 ההזמנה עברה לטיפול הספק ולא ניתן לשנותה.', 'error');
        closeLargeOrderViewEditModal();
        return false;
    }

    const pricingCust = getPricingCustomerForActiveOrder(existing.customerUsername);
    const defCol = existing.defaultColor || 'לבן';
    let totalW = 0, totalU = 0;
    const cleanItems = (_largeOrderEditDraft.items || []).map(it => {
        totalW += Number(it.weight) || 0;
        totalU += Number(it.qty) || 0;
        const itemCopy = {
            ...it,
            qty: Number(it.qty) || 1,
            length: Number(it.length) || 6,
            color: String(it.color || defCol).trim(),
            weight: Number(it.weight) || 0,
            note: it.note || ''
        };
        const pInfo = calculateOrderItemPricing(itemCopy, pricingCust, defCol);
        return {
            ...itemCopy,
            priceCode: pInfo.codeKey,
            unitPrice: pInfo.unitPrice,
            lineSubtotal: pInfo.lineSubtotal
        };
    });
    const orderFinTotals = calculateOrderFinancialTotals(cleanItems, pricingCust, defCol);
    const nowStr = new Date().toLocaleString('he-IL', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' });

    existing.clientLabel = String(_largeOrderEditDraft.clientLabel || '').trim() || existing.clientLabel || 'לא צוין';
    existing.orderNotes = String(_largeOrderEditDraft.orderNotes || '').trim();
    existing.items = cleanItems;
    existing.totalUnits = totalU;
    existing.totalWeight = Number(totalW.toFixed(2));
    existing.subtotalBeforeVat = orderFinTotals.subtotal;
    existing.vatAmount = orderFinTotals.vatAmount;
    existing.totalWithVat = orderFinTotals.totalWithVat;
    existing.revision = (Number(existing.revision) || 1) + 1;
    existing.updatedAt = nowStr;

    saveOrdersRepositoryData();
    closeLargeOrderViewEditModal();
    renderInlineOrdersPanel();
    if (typeof renderMyOrdersList === 'function') renderMyOrdersList();
    if (typeof renderAdminOrdersRepository === 'function') renderAdminOrdersRepository();
    if (typeof updateActiveOrderBanner === 'function') updateActiveOrderBanner();
    showToast(`✅ הזמנה #${existing.orderNumber} עודכנה בכל המערכת (עדכון #${existing.revision})!`, 'success');

    const client = window.supabaseClient || (typeof supabaseClient !== 'undefined' ? supabaseClient : null);
    if (client) {
        try {
            const { error } = await (window.KlilSync ? window.KlilSync.updateOrderFields(existing.orderNumber, {
                client_label: existing.clientLabel,
                order_notes: existing.orderNotes,
                items: existing.items,
                total_units: existing.totalUnits,
                total_weight: existing.totalWeight,
                subtotal_before_vat: existing.subtotalBeforeVat,
                vat_amount: existing.vatAmount,
                total_with_vat: existing.totalWithVat,
                revision: existing.revision,
                updated_at: new Date().toISOString()
            }) : null);
            if (error) reportSupabaseWriteError('עדכון הזמנה בחלון גדול', error);
        } catch (e) {
            reportSupabaseWriteError('עדכון הזמנה בחלון גדול', e);
        }
    }
    return true;
}
window.saveLargeOrderViewEditModal = saveLargeOrderViewEditModal;

function toggleBottomFooterBarVisibility(hide) {
    const bar = document.querySelector('.footer-bar');
    if (!bar) return;
    let pill = document.getElementById('footerBarRestorePill');
    if (!pill) {
        pill = document.createElement('button');
        pill.id = 'footerBarRestorePill';
        pill.type = 'button';
        pill.innerHTML = '▲ הצג סרגל תחתון';
        pill.onclick = function() { toggleBottomFooterBarVisibility(false); };
        document.body.appendChild(pill);
    }
    if (hide) {
        bar.classList.add('footer-bar-hidden');
        pill.style.display = 'inline-flex';
    } else {
        bar.classList.remove('footer-bar-hidden');
        pill.style.display = 'none';
    }
}
window.toggleBottomFooterBarVisibility = toggleBottomFooterBarVisibility;

(function attachFooterHideButton() {
    function injectBtn() {
        const actions = document.querySelector('.footer-bar .footer-actions');
        if (!actions || document.getElementById('btnHideBottomFooterBar')) return;
        const btn = document.createElement('button');
        btn.id = 'btnHideBottomFooterBar';
        btn.type = 'button';
        btn.textContent = '⌄ הסתר סרגל';
        btn.style.cssText = 'background:rgba(255,255,255,0.16); color:#fff; border:1px solid rgba(255,255,255,0.4); padding:8px 12px; border-radius:18px; font-size:0.85rem; font-weight:bold; cursor:pointer;';
        btn.onclick = function() { toggleBottomFooterBarVisibility(true); };
        actions.appendChild(btn);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', injectBtn);
    else injectBtn();
})();

function buildCompactSidebarOrderCardHtml(o) {
    const meta = getStageMeta(o.status);
    const locked = isOrderLockedForCustomerEdit(o);
    const shortDate = getShortDateDisplay(o.updatedAt || o.createdAt);
    const dStr = o.deliveredDate || formatIsoDateToDisplay(o.deliveredDateIso || '') || 'טרם סופק';
    const revStr = (o.revision && o.revision > 1) ? ` (עדכון #${o.revision})` : '';
    const colorsStr = getOrderColorsList(o).join(', ');
    const clientStr = o.clientLabel || 'לא צוין';
    const notesHtml = o.orderNotes
        ? `<div style="font-size:0.75rem; color:#92400e; background:#fffbeb; border:1px solid #fde68a; border-radius:6px; padding:4px 7px; margin-bottom:6px; word-break:break-word;">📝 ${escapeXml(o.orderNotes)}</div>`
        : '';

    const isInlineEditingThis = (!locked && sidebarInlineEditingOrderNum === o.orderNumber && sidebarInlineEditDraft);
    let inlineEditorHtml = '';
    if (isInlineEditingThis) {
        let dUnits = 0, dWeight = 0;
        const itemsEditHtml = (sidebarInlineEditDraft.items || []).map((it, idx) => {
            dUnits += Number(it.qty) || 0;
            dWeight += Number(it.weight) || 0;
            return `
                <div class="sidebar-inline-edit-item">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:4px;">
                        <span style="font-weight:bold; font-size:0.78rem; color:#002060;">${idx + 1}. ${escapeXml(it.desc)}</span>
                        <div style="display:flex; align-items:center; gap:4px;">
                            <span id="sidebarDraftItemCode_${idx}" style="background:#e0f2fe; color:#0369a1; border:1px solid #bae6fd; border-radius:4px; padding:1px 5px; font-size:0.7rem; font-weight:bold;">${escapeXml(detectPriceCodeForItem(it, sidebarInlineEditDraft.defaultColor || 'לבן'))}</span>
                            <button type="button" onclick="removeSidebarDraftOrderItem(${idx})" style="background:#fee2e2; color:#b91c1c; border:none; border-radius:4px; padding:1px 6px; font-size:0.72rem; font-weight:bold; cursor:pointer;" title="הסר פרופיל">✕</button>
                        </div>
                    </div>
                    <div class="cart-item-inline-edit-grid">
                        <div class="cart-inline-field">
                            <label>יחידות</label>
                            <input type="number" min="1" step="1" value="${Number(it.qty) || 1}" oninput="updateSidebarDraftOrderItem(${idx}, 'qty', this.value)">
                        </div>
                        <div class="cart-inline-field">
                            <label>אורך (מ')</label>
                            <input type="number" min="0.5" step="0.5" value="${Number(it.length) || 6}" oninput="updateSidebarDraftOrderItem(${idx}, 'length', this.value)">
                        </div>
                        <div class="cart-inline-field">
                            <label>צבע</label>
                            <input type="text" value="${escapeXml(it.color || 'לבן')}" oninput="updateSidebarDraftOrderItem(${idx}, 'color', this.value)">
                        </div>
                    </div>
                    <input type="text" class="cart-item-note-input" style="margin-top:2px;" value="${escapeXml(it.note || '')}" placeholder="הערה לפרופיל..." oninput="updateSidebarDraftOrderItem(${idx}, 'note', this.value)">
                </div>
            `;
        }).join('');

        inlineEditorHtml = `
            <div class="sidebar-inline-edit-box">
                <div style="font-weight:bold; font-size:0.8rem; color:#b45309; border-bottom:1px solid #fde68a; padding-bottom:4px;">✏️ עריכת הזמנה #${escapeXml(o.orderNumber)} ישירות כאן:</div>
                <div class="cart-inline-field">
                    <label>👤 שם לקוח / פרויקט:</label>
                    <input type="text" style="text-align:right; padding:4px 7px;" value="${escapeXml(sidebarInlineEditDraft.clientLabel || '')}" oninput="updateSidebarDraftOrderMeta('clientLabel', this.value)">
                </div>
                <div class="cart-inline-field">
                    <label>📝 הערות כלליות להזמנה:</label>
                    <input type="text" style="text-align:right; padding:4px 7px;" value="${escapeXml(sidebarInlineEditDraft.orderNotes || '')}" placeholder="הערות לספק..." oninput="updateSidebarDraftOrderMeta('orderNotes', this.value)">
                </div>
                ${itemsEditHtml}
                <div id="sidebarDraftTotalsLabel" style="font-size:0.78rem; font-weight:bold; color:#002060; text-align:center;">סה״כ מעודכן: ${dUnits} יח' | ${dWeight.toFixed(2)} ק״ג</div>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
                    <button type="button" class="sidebar-btn" style="background:#16a34a;" onclick="saveSidebarInlineOrderEdit()">💾 שמור עדכון</button>
                    <button type="button" class="sidebar-btn" style="background:#64748b;" onclick="toggleSidebarInlineOrderEdit('${escapeXml(o.orderNumber)}')">✖️ ביטול</button>
                </div>
            </div>
        `;
    }

    // כרטיס הזמנה אחד, בלי כפילויות (יורם 17.12): הפרטים המלאים בתוך "צפה בהזמנה"
    const oq = escapeXml(o.orderNumber);
    const justSent = (typeof window.__klilJustSentOrder !== 'undefined' && window.__klilJustSentOrder === o.orderNumber);
    return `
        <div class="sidebar-order-top">
            <span class="sidebar-order-num">#${oq}${revStr}</span>
            <span class="sidebar-order-date">📅 ${escapeXml(shortDate)}</span>
        </div>
        ${justSent ? `<div class="klil-oc-sent">✅ נשלחה לספק עכשיו</div>` : ''}
        <div class="klil-oc-line">
            <span class="sidebar-status-box ${meta.css}" style="display:inline-block; margin:0;">${meta.shortLabel}</span>
            <span class="klil-oc-client">👤 ${escapeXml(clientStr)}</span>
        </div>
        <div class="klil-ord-btns klil-oc-actions">
            <button type="button" class="sidebar-btn" style="background:#ffffff; color:#002060; border:1.5px solid #002060;" onclick="openLargeOrderViewEditModal('${oq}')">👁️ ${locked ? 'צפה בהזמנה' : 'צפה וערוך'}</button>
            <button type="button" class="sidebar-btn" style="background:#ffffff; color:#002060; border:1.5px solid #002060;" onclick="viewOrderInExcelDirectly('${oq}')">📊 טופס / הדפסה</button>
            ${!locked ? `<button type="button" class="sidebar-btn" style="background:#ffffff; color:#002060; border:1.5px solid #002060;" onclick="loadOrderForEditing('${oq}', false)" title="מוסיף פרופילים לאותה הזמנה">🛒 הוסף להזמנה</button>` : ''}
            <button type="button" class="sidebar-btn" style="background:#ffffff; color:#002060; border:1.5px solid #002060;" onclick="loadOrderForEditing('${oq}', true)" title="מעתיק את כל השורות לסל כהזמנה חדשה. אפשר לשנות כמויות לפני השליחה">🔁 הזמן שוב</button>
        </div>
        ${locked ? `<div class="klil-oc-lock">🔒 בטיפול הספק, אי אפשר לשנות</div>` : ''}
        ${inlineEditorHtml}
    `;
}

function buildCustomerModalOrderCardHtml(o) {
    const locked = isOrderLockedForCustomerEdit(o);
    const revLabel = (o.revision && o.revision > 1) ? ` <span style="font-size:0.8rem; color:#d35400; font-weight:bold;">(עדכון #${o.revision})</span>` : '';
    const colorsStr = getOrderColorsList(o).join(', ');
    const qrSvgUri = generateQrSvgDataUri(buildOrderPriorityQrPayload(o), 84);
    const notesPreview = o.orderNotes ? `<div style="font-size:0.82rem; color:#92400e; background:#fffbeb; padding:4px 8px; border-radius:6px; margin-top:4px; border:1px solid #fde68a;">📝 <b>הערת לקוח:</b> ${escapeXml(o.orderNotes)}</div>` : '';
    const supNotesPreview = o.supplierNotes ? `<div style="font-size:0.82rem; color:#1e40af; background:#eff6ff; padding:4px 8px; border-radius:6px; margin-top:4px; border:1px solid #bfdbfe;">🏭 <b>עדכון מהספק:</b> ${escapeXml(o.supplierNotes)}</div>` : '';

    return `
        <div style="flex:1; min-width:230px;">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:5px;">
                <span style="font-size:1.08rem; font-weight:bold; color:#002060;">מס' הזמנה: #${escapeXml(o.orderNumber)}</span>
                ${revLabel}
                ${getStatusBadgeHtml(o.status)}
                ${getDeliveryDateBadgeHtml(o)}
            </div>
            <div style="font-size:0.88rem; color:#334155;">
                👤 לקוח / פרויקט: <b style="color:#002060;">${escapeXml(o.clientLabel || 'לא צוין')}</b>
                &nbsp;|&nbsp; 🎨 צבע: <b style="color:#002060;">${escapeXml(colorsStr || 'לבן')}</b>
                &nbsp;|&nbsp; 📍 אספקה: <b>${escapeXml(o.deliveryLocation || 'לא צוין')}</b>
            </div>
            <div style="font-size:0.82rem; color:#64748b; margin-top:3px;">
                📅 נשלחה: ${escapeXml(o.updatedAt || o.createdAt)} | 📦 ${o.items ? o.items.length : 0} סוגי פרופילים (${o.totalUnits || 0} יח') | ⚖️ סה״כ משקל: <b>${Number(o.totalWeight || 0).toFixed(2)} ק״ג</b>
            </div>
            ${notesPreview}
            ${supNotesPreview}
        </div>
        <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
            <div class="supplier-card-side-qr" onclick="openPriorityOrderQrModal('${escapeXml(o.orderNumber)}')" title="לחץ להגדלת QR הזמנה">
                <img src="${qrSvgUri}" style="width:68px; height:68px; display:block;">
                <span style="font-size:0.7rem; font-weight:bold; color:#002060;">📱 QR הזמנה</span>
            </div>
            <div class="klil-ord-btns" style="display:flex; flex-direction:column; gap:6px; align-items:stretch; width:230px;">
                <!-- 26.12 (יורם): כפתורי ההזמנה אחד מעל השני, כולם כחולים ובאותו רוחב -->
                ${!locked
                    ? `<button type="button" class="btn-mgr-edit klil-ord-btn" style="background:#ffffff; color:#002060; border:1.5px solid #002060; padding:8px 12px; width:100%; text-align:center;" onclick="openLargeOrderViewEditModal('${escapeXml(o.orderNumber)}')">✏️ צפה וערוך הזמנה (מסך רחב)</button>
                       <button type="button" class="btn-mgr-edit klil-ord-btn" style="background:#ffffff; color:#002060; border:1.5px solid #002060; padding:8px 12px; width:100%; text-align:center;" onclick="loadOrderForEditing('${escapeXml(o.orderNumber)}', false)">🛒 טען לסל להוספה</button>`
                    : `<button type="button" class="btn-mgr-edit klil-ord-btn" style="background:#ffffff; color:#002060; border:1.5px solid #002060; padding:8px 12px; width:100%; text-align:center;" onclick="openLargeOrderViewEditModal('${escapeXml(o.orderNumber)}')">👁️ צפה בהזמנה</button>
                       <span style="font-size:0.82rem; color:#334155; font-weight:bold; padding:7px 10px; background:#f1f5f9; border:1px solid #cbd5e1; border-radius:8px; text-align:center;">🔒 בטיפול הספק - לא ניתן לשנות</span>`
                }
                <button type="button" class="btn-mgr-edit klil-ord-btn" style="background:#ffffff; color:#002060; border:1.5px solid #002060; padding:8px 12px; width:100%; text-align:center;" onclick="loadOrderForEditing('${escapeXml(o.orderNumber)}', true)" title="מעתיק את כל השורות לסל כהזמנה חדשה. אפשר לשנות כמויות לפני השליחה">🔁 הזמן שוב</button>
                <button type="button" class="btn-mgr-edit klil-ord-btn" style="background:#ffffff; color:#002060; border:1.5px solid #002060; padding:8px 12px; width:100%; text-align:center;" onclick="viewOrderInExcelDirectly('${escapeXml(o.orderNumber)}')">📊 הצג / הדפס טופס הזמנה</button>
            </div>
        </div>
    `;
}

function renderInlineOrdersPanel() {
    const container = document.getElementById('inlineOrdersListContainer');
    if (!container) return;
    const myOrders = getOrdersForCurrentCustomer();
    populateCustomerFilterDropdowns(myOrders);

    if (myOrders.length === 0) {
        container.innerHTML = `<div style="text-align:center; padding:14px; color:#64748b; background:#fff; border-radius:8px; border:1px dashed #cbd5e1; font-size:0.85rem;">עדיין אין הזמנות שמורות. הוסף פרופילים לסל ולחץ על "📤 שלח הזמנה לספק".</div>`;
        return;
    }

    const q = (document.getElementById('sidebarOrdersSearchInput')?.value || '').toLowerCase().trim();
    const clientFilter = document.getElementById('sidebarOrdersClientFilter')?.value || 'all';
    const colorFilter = document.getElementById('sidebarOrdersColorFilter')?.value || 'all';

    const filtered = myOrders.filter(o => {
        if (clientFilter !== 'all' && String(o.clientLabel || 'לא צוין').trim() !== clientFilter) return false;
        const colors = getOrderColorsList(o);
        if (colorFilter !== 'all' && !colors.includes(colorFilter)) return false;
        if (!q) return true;
        const hay = `${o.orderNumber} ${o.clientLabel || ''} ${o.businessName || ''} ${colors.join(' ')} ${o.status || ''} ${o.orderNotes || ''}`.toLowerCase();
        return hay.includes(q);
    });

    if (filtered.length === 0) {
        container.innerHTML = `<div style="text-align:center; padding:12px; color:#64748b; background:#fff; border-radius:8px; border:1px dashed #cbd5e1; font-size:0.82rem;">לא נמצאו הזמנות התואמות לחיפוש.</div>`;
        return;
    }

    container.innerHTML = '';
    filtered.forEach(o => {
        const locked = isOrderLockedForCustomerEdit(o);
        const card = document.createElement('div');
        card.className = 'sidebar-order-card' + (activeEditingOrderNumber === o.orderNumber ? ' is-editing' : '') + (locked ? ' is-locked' : '');
        card.innerHTML = buildCompactSidebarOrderCardHtml(o);
        container.appendChild(card);
    });
}

function setCustomerOrdersViewMode(mode) {
    customerOrdersViewMode = mode;
    customerSelectedClientGroup = null;
    customerSelectedColorGroup = null;

    const bNum = document.getElementById('custModeBtnOrderNum');
    const bCli = document.getElementById('custModeBtnClient');
    const bCol = document.getElementById('custModeBtnColor');
    if (bNum) bNum.classList.toggle('active', mode === 'by_order_num');
    if (bCli) bCli.classList.toggle('active', mode === 'by_client');
    if (bCol) bCol.classList.toggle('active', mode === 'by_color');

    renderMyOrdersList();
}

function resetCustomerOrdersFilters() {
    const sIn = document.getElementById('myOrdersSearchInput');
    const cSel = document.getElementById('myOrdersClientFilterSelect');
    const colSel = document.getElementById('myOrdersColorFilterSelect');
    if (sIn) sIn.value = '';
    if (cSel) cSel.value = 'all';
    if (colSel) colSel.value = 'all';
    customerSelectedClientGroup = null;
    customerSelectedColorGroup = null;
    renderMyOrdersList();
}

function openMyOrdersModal() {
    if (typeof window.ensureCatalogAndAdminUIReady === 'function') window.ensureCatalogAndAdminUIReady();
    if (!currentLoggedCustomer && !isAdminAuthenticated) {
        showToast('נא להתחבר תחילה עם שם משתמש וסיסמה כדי לצפות בהזמנות שלך.', 'error');
        return;
    }
    loadOrdersRepositoryData();
    const titleSpan = document.getElementById('myOrdersModalTitleSpan');
    if (titleSpan) {
        if (currentLoggedCustomer && currentLoggedCustomer.businessName) {
            const contactNote = (currentLoggedCustomer.contactName && currentLoggedCustomer.contactName !== currentLoggedCustomer.businessName)
                ? ` (${currentLoggedCustomer.contactName})`
                : '';
            titleSpan.textContent = `📋 ההזמנות של: ${currentLoggedCustomer.businessName}${contactNote} — במאגר הספק`;
        } else if (isAdminAuthenticated) {
            titleSpan.textContent = '📋 כל ההזמנות במאגר הספק (תצוגת מנהל)';
        } else {
            titleSpan.textContent = '📋 ההזמנות שלי במאגר הספק - חיפוש ומיון לפי מס׳ הזמנה, לקוח או צבע';
        }
    }
    populateCustomerFilterDropdowns(getOrdersForCurrentCustomer());
    renderMyOrdersList();
    document.getElementById('myOrdersModalOverlay').style.display = 'flex';
    pushInAppHistoryState('my-orders-modal');
}

function closeMyOrdersModal() {
    document.getElementById('myOrdersModalOverlay').style.display = 'none';
}

function renderMyOrdersList() {
    const container = document.getElementById('myOrdersListContainer');
    if (!container) return;
    const myOrders = getOrdersForCurrentCustomer();
    populateCustomerFilterDropdowns(myOrders);

    const q = (document.getElementById('myOrdersSearchInput')?.value || '').toLowerCase().trim();
    const clientFilter = document.getElementById('myOrdersClientFilterSelect')?.value || 'all';
    const colorFilter = document.getElementById('myOrdersColorFilterSelect')?.value || 'all';

    const filtered = myOrders.filter(o => {
        if (clientFilter !== 'all' && String(o.clientLabel || 'לא צוין').trim() !== clientFilter) return false;
        const colors = getOrderColorsList(o);
        if (colorFilter !== 'all' && !colors.includes(colorFilter)) return false;
        if (!q) return true;
        const hay = `${o.orderNumber} ${o.businessName} ${o.clientLabel || ''} ${colors.join(' ')} ${o.status} ${o.deliveredDate || ''} ${o.orderNotes || ''} ${o.createdAt}`.toLowerCase();
        return hay.includes(q);
    });

    container.innerHTML = '';

    if (filtered.length === 0) {
        container.innerHTML = `<div style="text-align:center; padding:30px; color:#64748b; background:#fff; border-radius:10px; border:1px dashed #cbd5e1;">לא נמצאו הזמנות התואמות לחיפוש או לסינון שנבחר.</div>`;
        return;
    }

    const appendOrderCard = (o) => {
        const locked = isOrderLockedForCustomerEdit(o);
        const card = document.createElement('div');
        card.className = 'order-card-item' + (activeEditingOrderNumber === o.orderNumber ? ' is-editing' : '') + (locked ? ' is-locked' : '');
        card.innerHTML = buildCustomerModalOrderCardHtml(o);
        container.appendChild(card);
    };

    if (q) {
        filtered.forEach(appendOrderCard);
        return;
    }

    if (customerOrdersViewMode === 'by_client') {
        if (customerSelectedClientGroup) {
            const groupOrders = filtered.filter(o => String(o.clientLabel || 'לא צוין').trim() === customerSelectedClientGroup);
            const banner = document.createElement('div');
            banner.className = 'supplier-drilldown-banner';
            banner.innerHTML = `
                <div>👤 מציג הזמנות עבור לקוח / פרויקט: <b>${escapeXml(customerSelectedClientGroup)}</b> (${groupOrders.length} הזמנות)</div>
                <button type="button" onclick="customerSelectedClientGroup = null; renderMyOrdersList();" style="background:#fff; color:#002060; border:none; padding:6px 14px; border-radius:8px; font-weight:bold; cursor:pointer;">🔙 חזור לרשימת הלקוחות שלי</button>
            `;
            container.appendChild(banner);
            groupOrders.forEach(appendOrderCard);
            return;
        }

        const clientGroups = new Map();
        filtered.forEach(o => {
            const clName = String(o.clientLabel || 'לא צוין').trim();
            if (!clientGroups.has(clName)) {
                clientGroups.set(clName, { clientName: clName, orders: [], totalWeight: 0, totalUnits: 0 });
            }
            const g = clientGroups.get(clName);
            g.orders.push(o);
            g.totalWeight += Number(o.totalWeight) || 0;
            g.totalUnits += Number(o.totalUnits) || 0;
        });

        Array.from(clientGroups.values()).forEach(g => {
            const nums = g.orders.map(o => '#' + o.orderNumber).join(', ');
            const row = document.createElement('div');
            row.className = 'supplier-group-row';
            row.onclick = () => { customerSelectedClientGroup = g.clientName; renderMyOrdersList(); };
            row.innerHTML = `
                <div>
                    <div style="font-size:1.08rem; font-weight:bold; color:#002060;">👤 לקוח / פרויקט: ${escapeXml(g.clientName)}</div>
                    <div style="font-size:0.85rem; color:#475569; margin-top:3px;">📦 ${g.orders.length} הזמנות (${escapeXml(nums)}) | ⚖️ סה״כ משקל: <b>${g.totalWeight.toFixed(2)} ק״ג</b> (${g.totalUnits} יח')</div>
                </div>
                <button type="button" class="btn-mgr-edit" style="background:#002060; padding:8px 14px;">📂 הצג הזמנות של ${escapeXml(g.clientName)} (${g.orders.length}) ⬅️</button>
            `;
            container.appendChild(row);
        });
        return;
    }

    if (customerOrdersViewMode === 'by_color') {
        if (customerSelectedColorGroup) {
            const colorOrders = filtered.filter(o => getOrderColorsList(o).includes(customerSelectedColorGroup));
            const banner = document.createElement('div');
            banner.className = 'supplier-drilldown-banner';
            banner.innerHTML = `
                <div>🎨 מציג הזמנות בצבע: <b>${escapeXml(customerSelectedColorGroup)}</b> (${colorOrders.length} הזמנות)</div>
                <button type="button" onclick="customerSelectedColorGroup = null; renderMyOrdersList();" style="background:#fff; color:#002060; border:none; padding:6px 14px; border-radius:8px; font-weight:bold; cursor:pointer;">🔙 חזור לרשימת הצבעים</button>
            `;
            container.appendChild(banner);
            colorOrders.forEach(appendOrderCard);
            return;
        }

        const colorGroups = new Map();
        filtered.forEach(o => {
            getOrderColorsList(o).forEach(col => {
                if (!colorGroups.has(col)) {
                    colorGroups.set(col, { colorName: col, orders: [], totalWeight: 0, totalUnits: 0 });
                }
                const cg = colorGroups.get(col);
                cg.orders.push(o);
                cg.totalWeight += Number(o.totalWeight) || 0;
                cg.totalUnits += Number(o.totalUnits) || 0;
            });
        });

        Array.from(colorGroups.values()).forEach(cg => {
            const nums = cg.orders.map(o => `#${o.orderNumber} (${o.clientLabel || 'ללא שיוך'})`).join(' | ');
            const row = document.createElement('div');
            row.className = 'supplier-group-row';
            row.onclick = () => { customerSelectedColorGroup = cg.colorName; renderMyOrdersList(); };
            row.innerHTML = `
                <div>
                    <div style="font-size:1.08rem; font-weight:bold; color:#002060;">🎨 צבע: ${escapeXml(cg.colorName)}</div>
                    <div style="font-size:0.85rem; color:#475569; margin-top:3px;">📦 ${cg.orders.length} הזמנות בצבע זה: <b>${escapeXml(nums)}</b> | ⚖️ סה״כ: <b>${cg.totalWeight.toFixed(2)} ק״ג</b></div>
                </div>
                <button type="button" class="btn-mgr-edit" style="background:#002060; padding:8px 14px;">📂 הצג הזמנות בצבע ${escapeXml(cg.colorName)} (${cg.orders.length}) ⬅️</button>
            `;
            container.appendChild(row);
        });
        return;
    }

    filtered.forEach(appendOrderCard);
}

function loadOrderForEditing(orderNumber, asDuplicateNew = false) {
    if (typeof window.ensureCatalogAndAdminUIReady === 'function') window.ensureCatalogAndAdminUIReady();
    loadOrdersRepositoryData();
    const ord = ordersRepository.find(o => o.orderNumber === orderNumber);
    if (!ord) {
        showToast('ההזמנה לא נמצאה.', 'error');
        return;
    }

    if (!asDuplicateNew && isOrderLockedForCustomerEdit(ord)) {
        showToast('🔒 הזמנה זו כבר בטיפול הספק ולכן לא ניתן לשנות אותה (אלא אם הספק יחזיר אותה לסטטוס "לא טופל").', 'error');
        return;
    }

    document.getElementById('businessName').value = ord.businessName || '';
    document.getElementById('deliveryLocation').value = ord.deliveryLocation || '';
    document.getElementById('customerName').value = ord.clientLabel || '';
    if (document.getElementById('global-color') && ord.defaultColor) {
        document.getElementById('global-color').value = ord.defaultColor;
    }
    const notesEl = document.getElementById('orderGeneralNotes');
    if (notesEl) {
        notesEl.value = ord.orderNotes || '';
    }

    orderCart = (ord.items || []).map((it, idx) => {
        const row = it.itemId
            ? document.querySelector(`.item-row[data-id="${it.itemId}"]`)
            : Array.from(document.querySelectorAll('.item-row')).find(r => r.dataset.desc === it.desc);
        const imgEl = row ? row.querySelector('.item-img') : null;
        const imgSrc0 = row && row.dataset.imgDataUri ? row.dataset.imgDataUri : (imgEl ? imgEl.src : '');
        const imgSrc = (imgSrc0 && !klilIsDefaultImg(imgSrc0)) ? imgSrc0 : klilOrderItemImg(it); // 26.12: גם כשהקטלוג עוד לא הוחל על המסך
        const itemId = it.itemId || (row ? row.dataset.id : '');
        const sku = getProfileBarcodeCode(itemId, it.cat || (row ? row.dataset.cat : ''));
        return {
            id: Date.now() + idx,
            itemId: itemId,
            desc: it.desc || (row ? row.dataset.desc : ''),
            cat: sku,
            qty: Number(it.qty) || 1,
            length: Number(it.length) || 6,
            color: it.color || ord.defaultColor || 'לבן',
            weight: Number(it.weight) || 0,
            note: it.note || '',
            importCode: it.importCode || '',
            imgSrc: imgSrc
        };
    });

    if (asDuplicateNew) {
        activeEditingOrderNumber = null;
        activeEditingOrderRevision = 1;
        currentGeneratedOrderNumber = null;
    } else {
        activeEditingOrderNumber = ord.orderNumber;
        activeEditingOrderRevision = (Number(ord.revision) || 1) + 1;
        currentGeneratedOrderNumber = ord.orderNumber;
    }

    const noticeEl = document.getElementById('lastSubmittedOrderNotice');
    if (noticeEl) noticeEl.style.display = 'none';

    closeMyOrdersModal();
    closeProfileManager();
    document.getElementById('welcome-screen').style.display = 'none';
    document.getElementById('main-app').style.display = 'block';

    resetOrderButtons();
    configureInternalOrderSubmissionButtons();
    renderCart();
    switchSidebarTab('cart');
    closeMobileCartDrawer();
    updateActiveOrderBanner();
    renderInlineOrdersPanel();

    if (asDuplicateNew) {
        showToast(`🔁 ההזמנה #${ord.orderNumber} הועתקה לסל כהזמנה חדשה! ערוך כמויות ולחץ "📤 שלח הזמנה לספק".`, 'success');
    } else {
        showToast(`✏️ הזמנה #${ord.orderNumber} נטענה לעריכה (עדכון #${activeEditingOrderRevision}). שנה את הפריטים בסל ולחץ "📤 שלח עדכון הזמנה לספק".`, 'info');
    }
}

// =========================================================================
// צפייה בטופס ההזמנה / אקסל / הדפסה + QR מרכזי בצד ההזמנה + QR לכל פרופיל בטבלה!
// =========================================================================
let activeExcelModalOrderNumber = null;

function renderOrderFormWithQrIntoModal(ord) {
    activeExcelModalOrderNumber = ord.orderNumber && ord.orderNumber !== 'טיוטה-בסל' ? ord.orderNumber : null;

    const excelOverlay = document.getElementById('excelModalOverlay');
    if (excelOverlay && excelOverlay.parentElement !== document.body) {
        document.body.appendChild(excelOverlay);
    }

    const delivDate = (ord.deliveredDate || ord.deliveredDateIso) ? (ord.deliveredDate || formatIsoDateToDisplay(ord.deliveredDateIso)) : 'טרם סופק';
    const revSuffix = (ord.revision && ord.revision > 1) ? ` (עדכון #${ord.revision})` : '';
    const orderDisplay = (ord.orderNumber || 'טיוטה') + revSuffix;
    const dateStr = ord.updatedAt || ord.createdAt || new Date().toLocaleDateString('he-IL');

    const pricingCust = getPricingCustomerForActiveOrder(ord);
    const finTotals = calculateOrderFinancialTotals(ord.items || [], pricingCust, ord.defaultColor || 'לבן');

    const fullOrderQrPayload = buildOrderPriorityQrPayload(ord);
    const fullOrderQrSvgUri = generateQrSvgDataUri(fullOrderQrPayload, 145);

    let totalWeight = 0;
    let totalUnits = 0;
    let itemImages = [];
    let rowsHtml = '';

    let sheetData = [
        [`קליל גולן בע״מ - טופס הזמנה ומחירון ללקוח | מס' הזמנה: ${orderDisplay}`],
        ['שם העסק:', ord.businessName || '', 'מספר הזמנה:', orderDisplay, 'תאריך הזמנה:', dateStr],
        ['מיקום אספקה:', ord.deliveryLocation || '', 'סטטוס:', ord.status || 'חדשה', 'שייך ללקוח:', ord.clientLabel || ''],
        ['תאריך אספקה (מתי סופק):', delivDate, 'הערות לקוח:', ord.orderNotes || '', 'הערת ספק:', ord.supplierNotes || ''],
        ['מספר', 'תמונה', 'מק״ט', 'תיאור פרופיל', 'כמות (יחידות)', 'אורך (מטר)', 'צבע / גוון', 'משקל (ק״ג)', 'קוד מחיר', 'מחיר יח׳/ק״ג (₪)', 'סה״כ שורה (₪)', 'הערה לפרופיל']
    ];

    (ord.items || []).forEach((item, idx) => {
        const rowEl = item.itemId
            ? document.querySelector(`.item-row[data-id="${item.itemId}"]`)
            : Array.from(document.querySelectorAll('.item-row')).find(r => r.dataset.desc === item.desc);
        const imgEl = rowEl ? rowEl.querySelector('.item-img') : null;
        const imgSrc0 = (rowEl && rowEl.dataset.imgDataUri) ? rowEl.dataset.imgDataUri : (imgEl ? imgEl.src : (item.imgSrc || ''));
        const imgSrc = (imgSrc0 && !klilIsDefaultImg(imgSrc0)) ? imgSrc0 : klilOrderItemImg(item); // 26.12: גם כשהקטלוג עוד לא הוחל על המסך

        const wNum = Number(item.weight) || 0;
        const qNum = Number(item.qty) || 0;
        totalWeight += wNum;
        totalUnits += qNum;

        const pInfo = finTotals.itemBreakdowns[idx] || calculateOrderItemPricing(item, pricingCust, ord.defaultColor || 'לבן');
        const barcodeSku = getProfileBarcodeCode(item.itemId || (rowEl ? rowEl.dataset.id : (idx + 1)), item.cat || (rowEl ? rowEl.dataset.cat : ''));
        const wVal = wNum > 0 ? wNum.toFixed(2) : 'לפי יחידה';
        itemImages.push(imgSrc && imgSrc.startsWith('data:image/') ? imgSrc : '');

        const itemQrPayload = buildSingleOrderItemQrPayload({ ...item, cat: barcodeSku }, ord.defaultColor || 'לבן');
        const itemQrSvgUri = generateQrSvgDataUri(itemQrPayload, 54);

        sheetData.push([
            idx + 1,
            '',
            barcodeSku,
            item.desc || '',
            qNum,
            item.length || 6,
            item.color || 'לבן',
            wNum > 0 ? Number(wNum.toFixed(2)) : 'לפי יחידה',
            pInfo.displayCode,
            pInfo.unitPrice > 0 ? pInfo.unitPrice : '',
            pInfo.lineSubtotal > 0 ? pInfo.lineSubtotal : '',
            item.note || ''
        ]);

        const imgCell = imgSrc
            ? `<img src="${imgSrc}" style="width:46px;height:46px;object-fit:contain;background:#fff;border-radius:4px;border:1px solid #ddd;padding:2px;display:block;margin:0 auto;">`
            : '-';

        rowsHtml += `
            <tr>
                <td>${idx + 1}</td>
                <td>${imgCell}</td>
                <td style="text-align:center;">
                    <div style="font-weight:bold; font-family:monospace; font-size:0.8rem; color:#002060; margin-top:2px;">${escapeXml(barcodeSku)}</div>
                </td>
                <td style="text-align:right;">
                    <b>${escapeXml(item.desc || '')}</b>
                    ${item.note ? `<div style="font-size:0.78rem; color:#92400e;">📝 ${escapeXml(item.note)}</div>` : ''}
                </td>
                <td><b>${qNum}</b></td>
                <td>${item.length || 6}</td>
                <td><b>${escapeXml(item.color || 'לבן')}</b></td>
                <td>${wVal}</td>
                <td><span style="background:#eef2ff; color:#002060; padding:2px 6px; border-radius:4px; font-weight:bold; font-size:0.78rem;">${escapeXml(pInfo.displayCode)}</span></td>
                <td>${pInfo.unitPrice > 0 ? `${pInfo.unitPrice.toFixed(2)} <span style="font-size:0.72rem;color:#64748b;">${pInfo.unitLabel}</span>` : '-'}</td>
                <td style="font-weight:bold; color:#15803d;">${pInfo.lineSubtotal > 0 ? formatIlsMoney(pInfo.lineSubtotal) : '-'}</td>
            </tr>`;
    });

    sheetData.push([]);
    sheetData.push(['', '', '', 'סה״כ משקל ויחידות:', totalUnits, '', '', Number(totalWeight.toFixed(2)), '', 'סה״כ לפני מע״מ:', finTotals.subtotal, '']);
    sheetData.push(['', '', '', '', '', '', '', '', '', `מע״מ (${finTotals.vatRatePct}%):`, finTotals.vatAmount, '']);
    sheetData.push(['', '', '', '', '', '', '', '', '', 'סה״כ לתשלום כולל מע״מ:', finTotals.totalWithVat, '']);

    const modalBody = document.getElementById('excelModalBody');
    if (modalBody) {
        modalBody.innerHTML = `
            <div class="order-header-with-side-qr">
                <div class="excel-meta-box" style="margin-bottom:0;">
                    <div style="grid-column: 1 / -1; background: #002060; color: #fff; padding: 8px 12px; border-radius: 6px; font-size: 1rem;">
                        🔢 <b>מספר הזמנה:</b> #${escapeXml(orderDisplay)} &nbsp;|&nbsp; 📌 <b>סטטוס ספק:</b> ${escapeXml(ord.status || 'חדשה')} &nbsp;|&nbsp; 🚚 <b>תאריך אספקה:</b> ${escapeXml(delivDate)}
                    </div>
                    <div><b>🏢 שם העסק:</b> ${escapeXml(ord.businessName || '')}</div>
                    <div><b>📅 תאריך הזמנה:</b> ${escapeXml(dateStr)}</div>
                    <div><b>📍 מיקום אספקה:</b> ${escapeXml(ord.deliveryLocation || '')}</div>
                    <div><b>👤 שייך ללקוח / פרויקט:</b> ${escapeXml(ord.clientLabel || '')}</div>
                    ${pricingCust && pricingCust.companyId ? `<div><b>${klilIdLabel(pricingCust.companyId)}:</b> ${escapeXml(pricingCust.companyId)}</div>` : ''}
                    ${pricingCust && pricingCust.phone ? `<div><b>📞 טלפון לקוח:</b> ${escapeXml(pricingCust.phone)}</div>` : ''}
                    ${ord.orderNotes ? `<div style="grid-column: 1 / -1; background: #fffbeb; color: #92400e; border: 1px solid #fde68a; padding: 6px 10px; border-radius: 5px;">📝 <b>הערות לקוח להזמנה:</b> ${escapeXml(ord.orderNotes)}</div>` : ''}
                    ${ord.supplierNotes ? `<div style="grid-column: 1 / -1; background: #eff6ff; color: #1e40af; border: 1px solid #bfdbfe; padding: 6px 10px; border-radius: 5px;">🏭 <b>הערת מעקב ספק:</b> ${escapeXml(ord.supplierNotes)}</div>` : ''}
                </div>

                <div class="order-side-qr-box" onclick="openPriorityOrderQrModal(${activeExcelModalOrderNumber ? `'${escapeXml(activeExcelModalOrderNumber)}'` : 'null'})" title="לחץ להגדלת קוד ה-QR לסריקה ב-Priority">
                    <div style="font-size:0.84rem; font-weight:bold; color:#002060; margin-bottom:4px;">📱 QR הזמנה ל-Priority</div>
                    <img src="${fullOrderQrSvgUri}" alt="Order Priority QR">
                    <div style="font-size:0.74rem; color:#334155; margin-top:4px; font-weight:bold;">#${escapeXml(orderDisplay)} (${totalUnits} יח')</div>
                    <div style="font-size:0.7rem; color:#6d28d9; font-weight:bold; margin-top:2px;">🔍 לחץ להגדלה / הגדרת Priority</div>
                </div>
                <div class="order-side-logo-box" title="קליל גולן"><div class="klil-brand"><span class="gw">גולן</span><img class="logo" src="${new URL('klil-logo-full.png', document.baseURI).href}" alt="קליל גולן"></div></div>
            </div>

            <table class="excel-sheet-table">
                <thead>
                    <tr>
                        <th>מס'</th>
                        <th>תמונה</th>
                        <th>מק״ט</th>
                        <th>תיאור פרופיל</th>
                        <th>כמות</th>
                        <th>אורך (מ')</th>
                        <th>צבע / גוון</th>
                        <th>משקל (ק״ג)</th>
                        <th>קוד מחיר</th>
                        <th>מחיר ליח׳/ק״ג</th>
                        <th>סה״כ לפני מע״מ</th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHtml}
                    <tr style="background:#e8f5e9; font-weight:bold;">
                        <td colspan="4" style="text-align:left; padding-left:12px;">סה״כ כמויות ומשקל:</td>
                        <td>${totalUnits} יח'</td>
                        <td colspan="2"></td>
                        <td>${totalWeight.toFixed(2)} ק״ג</td>
                        <td colspan="2" style="text-align:left;">סה״כ לפני מע״מ:</td>
                        <td style="color:#002060;">${formatIlsMoney(finTotals.subtotal)}</td>
                    </tr>
                </tbody>
            </table>

            <div class="order-financial-summary-card">
                <div class="order-financial-summary-row">
                    <span>💰 סה״כ לפני מע״מ:</span>
                    <b>${formatIlsMoney(finTotals.subtotal)}</b>
                </div>
                <div class="order-financial-summary-row">
                    <span>🏛️ תוספת מע״מ (${finTotals.vatRatePct}%):</span>
                    <b>${formatIlsMoney(finTotals.vatAmount)}</b>
                </div>
                <div class="order-financial-summary-row grand">
                    <span>✅ סה״כ לתשלום כולל מע״מ:</span>
                    <span>${formatIlsMoney(finTotals.totalWithVat)}</span>
                </div>
            </div>
            <div style="color:#667781; font-size:0.85rem; margin-top:8px; text-align:right;">המחיר משוער לפי משקל תאורטי, החיוב הסופי לפי משקל בפועל.</div>
        `;
    }

    renderCleanExcelModalFooter();
    if (excelOverlay) {
        excelOverlay.style.display = 'flex';
        pushInAppHistoryState('excel-modal');
    }
    // מלאי לכל שורה (הוזמן / שמור / חסר), רק במסך ולא בהדפסה (יורם 15.12)
    try { if (activeExcelModalOrderNumber && window.KlilPurchase && KlilPurchase.formStock) KlilPurchase.formStock(activeExcelModalOrderNumber); } catch (e) {}

    try {
        const safeDate = String(dateStr).split(',')[0].replace(/[^0-9a-zA-Z_-]/g, '-');
        const bizFilePart = sanitizeBusinessFilename(ord.businessName || document.getElementById('businessName')?.value, 'לקוח');
        const ordFilePart = ord.orderNumber ? `_${ord.orderNumber}` : '';
        const fileName = `${bizFilePart}${ordFilePart}_${safeDate}.xlsx`;
        generatedExcelFileName = fileName;
        const blob = buildNativeXlsxBlob(sheetData, itemImages);
        generatedExcelFile = new File([blob], fileName, {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            lastModified: Date.now()
        });
        blobToBase64Async(blob, function(dataUri) {
            generatedExcelDataUri = dataUri;
            updateDirectDownloadLinks();
        });
    } catch (e) {}
}

function viewOrderInExcelDirectly(orderNumber) {
    if (typeof window.ensureCatalogAndAdminUIReady === 'function') window.ensureCatalogAndAdminUIReady(); // 26.12: תמונות בטופס גם מתוך "ההזמנות שלי"
    loadOrdersRepositoryData();
    const ord = ordersRepository.find(o => o.orderNumber === orderNumber);
    if (!ord) {
        showToast('ההזמנה לא נמצאה.', 'error');
        return;
    }
    renderOrderFormWithQrIntoModal(ord);
    klilRaiseExcelOverOrderWindow();
    klilExcelShortPoButton(ord);
}

// 27.12 (יורם: "ופה צריך להיות בעצם הכפתור של הזמנת רכש לחוסרים"): הכפתור עבר מכרטיס ההזמנה לתוך טופס ההזמנה.
// רק למנהל בתוך מרכז הניהול (לא בצד הלקוח ולא ב"כנס למשתמש"), ובאותם כללים כמו קודם: לא בסופק, לא בבוטל, לא בלקוח מוקפא.
function klilExcelShortPoButton(ord) {
    const old = document.getElementById('klilExcelShortPoBtn');
    if (old) old.remove();
    try {
        const footer = document.querySelector('#excelModalOverlay .excel-modal-footer');
        const pm = document.getElementById('profileManagerOverlay');
        const adminOpen = pm && pm.style.display && pm.style.display !== 'none';
        const impersonated = typeof currentLoggedCustomer !== 'undefined' && currentLoggedCustomer && currentLoggedCustomer._impersonatedTab;
        if (!footer || !ord || !ord.orderNumber || !isAdminAuthenticated || impersonated || !adminOpen) return;
        if (!window.KlilPurchase || typeof window.KlilPurchase.shortPo !== 'function') return;
        const st = getStageMeta(ord.status).id;
        if (st === 'סופק' || st === 'בוטל') return;
        if (klilOrderFrozenState(ord) === 'frozen') return;
        const b = document.createElement('button');
        b.type = 'button';
        b.id = 'klilExcelShortPoBtn';
        b.className = 'btn-modal-action';
        b.title = 'הזמנת רכש לכל ספק, רק לכמות שחסרה';
        b.style.cssText = 'flex:1; background:#ffffff; color:#002060; border:1.5px solid #002060; padding:12px; border-radius:8px; font-weight:bold; font-size:1.02rem; cursor:pointer;';
        b.textContent = 'הזמנות רכש לחוסרים';
        const num = ord.orderNumber;
        b.onclick = function () { window.KlilPurchase.shortPo(num); };
        footer.appendChild(b);
    } catch (e) {}
}

// 26.12 (יורם: "טופס הזמנה / הדפסה... לא פעיל"): כשחלון צפייה/עריכה בהזמנה פתוח (z-index 999990), הטופס נפתח מאחוריו.
// הטופס עולה מעליו רק כל עוד הוא פתוח; בסגירה חוזרים לחלון ההזמנה כמו שהיה, עם השינויים שעוד לא נשמרו.
function klilRaiseExcelOverOrderWindow() {
    const ex = document.getElementById('excelModalOverlay');
    const ov = document.getElementById('largeOrderViewEditOverlay');
    if (!ex || !ov || ov.style.display === 'none') return;
    ex.style.setProperty('z-index', '1000000', 'important');
    if (ex._klilLowerObs) return;
    ex._klilLowerObs = new MutationObserver(function () {
        if (ex.style.display === 'none' || getComputedStyle(ex).display === 'none') ex.style.removeProperty('z-index');
    });
    ex._klilLowerObs.observe(ex, { attributes: true, attributeFilter: ['style', 'class'] });
}

// שדרוג פונקציית ההדפסה כך שתדפיס בצורה מושלמת גם את ה-QR המרכזי בצד ההזמנה וגם את ה-QR של כל פרופיל!
window.printOrderClean = function() {
    const modalBody = document.getElementById('excelModalBody') || document.querySelector('.excel-modal-body');
    if (!modalBody) { window.print(); return; }

    const printWin = window.open('', '_blank', 'width=1000,height=800');
    if (!printWin) { alert('נא לאפשר חלונות קופצים (Pop-ups) בדפדפן.'); return; }

    printWin.document.write('<html dir="rtl" lang="he"><head><title>טופס הזמנה - קליל גולן</title>');
    printWin.document.write(`
        <style>
            @page { size: A4 landscape; margin: 8mm; }
            * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
            html, body { margin: 0; padding: 6px; width: 100%; max-width: 100%; font-family: Tahoma, sans-serif; direction: rtl; color: #111; }
            .order-header-with-side-qr { display: grid; grid-template-columns: 1fr 175px; gap: 10px; align-items: stretch; margin-bottom: 12px; width: 100%; }
            .excel-meta-box { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 10px; border: 1.5px solid #002060; border-radius: 8px; background: #f8fafc; font-size: 0.86rem; }
            .order-side-qr-box { border: 2px solid #002060; border-radius: 8px; padding: 6px; text-align: center; background: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; }
            .order-side-logo-box { border: 2px solid #002060; border-radius: 8px; display: flex; align-items: center; justify-content: center; background: #fff; padding: 8px; } .klil-brand { display: flex; flex-direction: row; flex-wrap: nowrap; align-items: flex-end; direction: rtl; } .klil-brand .gw { color: #EC8F56; font-family: 'Arial Black', Heebo, Rubik, 'Segoe UI', Tahoma, sans-serif; font-weight: 900; line-height: 0.78; position: relative; z-index: 10; white-space: nowrap; display: inline-block; font-size: 18.55px; letter-spacing: -0.27px; margin: 0 0 5.93px -13.48px; padding: 2.16px 3.23px; } .klil-brand .logo { height: 62px; width: auto; display: block; flex-shrink: 0; } .order-side-qr-box img { width: 115px !important; height: 115px !important; max-width: 115px !important; max-height: 115px !important; object-fit: contain; }
            table { width: 100%; max-width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 11px; table-layout: auto; }
            th, td { border: 1px solid #333; padding: 4px 3px; text-align: center; word-break: break-word; overflow-wrap: anywhere; }
            th { background-color: #002060; color: #fff; font-size: 11px; }
            td img { max-width: 40px !important; max-height: 40px !important; object-fit: contain; }
            tr { page-break-inside: avoid; break-inside: avoid; }
            .order-financial-summary-card { margin-top: 12px; margin-right: auto; width: 340px; max-width: 100%; border: 2px solid #002060; border-radius: 8px; overflow: hidden; page-break-inside: avoid; break-inside: avoid; }
            .order-financial-summary-row { display: flex; justify-content: space-between; padding: 6px 10px; border-bottom: 1px solid #cbd5e1; font-size: 0.88rem; }
            .order-financial-summary-row.grand { background: #002060; color: #fff; font-weight: bold; font-size: 1rem; border-bottom: none; }
        </style>
    </head><body>`);
    const printClone = modalBody.cloneNode(true);
    printClone.querySelectorAll('.klil-screen-only').forEach(function (el) { el.remove(); });
    printWin.document.write(printClone.innerHTML);
    printWin.document.write('</bo' + 'dy></ht' + 'ml>');
    printWin.document.close();
    printWin.focus();
    setTimeout(function() {
        printWin.print();
        printWin.close();
    }, 500);
};

// =========================================================================
// עריכת הזמנה ייעודית לספק בתוך ממשק הספק
// =========================================================================
function openSupplierOrderEditorModal(orderNumber) {
    loadOrdersRepositoryData();
    const ord = ordersRepository.find(o => o.orderNumber === orderNumber);
    if (!ord) {
        showToast('ההזמנה לא נמצאה.', 'error');
        return;
    }
    supplierEditingOrderClone = JSON.parse(JSON.stringify(ord));
    const titleEl = document.getElementById('supEditorHeaderTitle');
    if (titleEl) {
        titleEl.innerHTML = `✏️ עריכת הזמנה #${escapeXml(ord.orderNumber)} (${escapeXml(ord.businessName)}) - בתוך ממשק ספק`;
    }
    renderSupplierOrderEditorBody();
    document.getElementById('supplierOrderEditorOverlay').style.display = 'flex';
}

function closeSupplierOrderEditor() {
    supplierEditingOrderClone = null;
    const ov = document.getElementById('supplierOrderEditorOverlay');
    if (ov) ov.style.display = 'none';
}

function renderSupplierOrderEditorBody() {
    const body = document.getElementById('supEditorBody');
    if (!body || !supplierEditingOrderClone) return;
    const o = supplierEditingOrderClone;

    const allProfileOptions = Array.from(document.querySelectorAll('.item-row')).map(r => {
        const id = r.dataset.id || '';
        const desc = r.dataset.desc || '';
        const barcode = getProfileBarcodeCode(id, r.dataset.cat || '');
        return `<option value="${escapeXml(id)}">${escapeXml(window.klilProfileNo ? window.klilProfileNo(id) : id)}. ${escapeXml(desc)} (${escapeXml(barcode)})</option>`;
    }).join('');

    // 21.12 (יורם): מחיר לשורה, רק כשההזמנה לא טופלה. השרת נועל גם הוא
    const supPriceEditable = !!isAdminAuthenticated && klilOrderUnhandledStatus(o.status);
    const supPricingCust = getPricingCustomerForActiveOrder(o.customerUsername);
    const rowsHtml = (o.items || []).map((it, idx) => {
        const barcode = getProfileBarcodeCode(it.itemId, it.cat);
        const pInfo = calculateOrderItemPricing(it, supPricingCust, o.defaultColor || 'לבן');
        return `
        <tr style="border-bottom:1px solid #cbd5e1;">
            <td style="padding:6px; text-align:center; font-weight:bold;">${idx + 1}</td>
            <td style="padding:6px; font-weight:bold; color:#002060; font-family:monospace;">${escapeXml(barcode)}</td>
            <td style="padding:6px;">${escapeXml(it.desc || '')}</td>
            <td style="padding:6px;"><input type="number" min="1" value="${it.qty || 1}" oninput="updateSupplierEditItem(${idx}, 'qty', this.value)" style="width:65px; padding:5px; border:1px solid #002060; border-radius:6px; text-align:center; font-weight:bold;"></td>
            <td style="padding:6px;"><input type="number" min="0.5" step="0.5" value="${it.length || 6}" oninput="updateSupplierEditItem(${idx}, 'length', this.value)" style="width:65px; padding:5px; border:1px solid #cbd5e1; border-radius:6px; text-align:center;"></td>
            <td style="padding:6px;"><input type="text" value="${escapeXml(it.color || 'לבן')}" oninput="updateSupplierEditItem(${idx}, 'color', this.value)" style="width:95px; padding:5px; border:1px solid #cbd5e1; border-radius:6px;"></td>
            <td style="padding:6px; text-align:center; white-space:nowrap;">${supPriceEditable
                ? `<input type="number" min="0" step="0.01" value="${Number(it.customUnitPrice) > 0 ? Number(it.customUnitPrice) : ''}" placeholder="${Number(pInfo.unitPrice || 0).toFixed(2)}" title="מחיר ידני לשורה. ריק = לפי המחירון" oninput="updateSupplierEditItem(${idx}, 'price', this.value)" style="width:80px; padding:5px; border:1px solid #f59e0b; border-radius:6px; text-align:center;"><div style="font-size:0.7rem; color:#64748b;">${escapeXml(pInfo.unitLabel || '')}</div>`
                : (Number(pInfo.unitPrice) > 0 ? `${formatIlsMoney(pInfo.unitPrice)}<div style="font-size:0.7rem; color:#64748b;">${escapeXml(pInfo.unitLabel || '')}</div>` : '-')}</td>
            <td id="supLine_${idx}" style="padding:6px; text-align:center; font-weight:bold; color:#002060;">${pInfo.lineSubtotal > 0 ? formatIlsMoney(pInfo.lineSubtotal) : '-'}</td>
            <td style="padding:6px;"><input type="text" value="${escapeXml(it.note || '')}" placeholder="הערה..." oninput="updateSupplierEditItem(${idx}, 'note', this.value)" style="width:140px; padding:5px; border:1px solid #cbd5e1; border-radius:6px;"></td>
            <td style="padding:6px; text-align:center;"><button type="button" onclick="removeSupplierEditItem(${idx})" style="background:#fee2e2; color:#b91c1c; border:1px solid #fca5a5; border-radius:6px; padding:4px 8px; cursor:pointer; font-weight:bold;">🗑️</button></td>
        </tr>`;
    }).join('');

    body.innerHTML = `
        ${window.klilNoPassHtml ? klilNoPassHtml({ user: o.customerUsername, biz: o.businessName }) : ''}
        <div class="mgr-form-grid" style="margin-bottom:14px; background:#f8fafc; padding:12px; border-radius:10px; border:1px solid #cbd5e1;">
            <div class="mgr-field">
                <label>שם העסק</label>
                <input type="text" value="${escapeXml(o.businessName || '')}" oninput="supplierEditingOrderClone.businessName = this.value">
            </div>
            <div class="mgr-field">
                <label>מיקום אספקה</label>
                <input type="text" value="${escapeXml(o.deliveryLocation || '')}" oninput="supplierEditingOrderClone.deliveryLocation = this.value">
            </div>
            <div class="mgr-field">
                <label>פרויקט / שייך ללקוח</label>
                <input type="text" value="${escapeXml(o.clientLabel || '')}" oninput="supplierEditingOrderClone.clientLabel = this.value">
            </div>
            <div class="mgr-field">
                <label>הערות לקוח להזמנה</label>
                <input type="text" value="${escapeXml(o.orderNotes || '')}" oninput="supplierEditingOrderClone.orderNotes = this.value">
            </div>
            <div class="mgr-field">
                <label>🏭 הערת מעקב ספק</label>
                <input type="text" value="${escapeXml(o.supplierNotes || '')}" oninput="supplierEditingOrderClone.supplierNotes = this.value">
            </div>
        </div>

        <div style="background:#eef6ff; border:1px solid #93c5fd; border-radius:10px; padding:10px 12px; margin-bottom:12px; display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
            <span style="font-weight:bold; color:#002060; font-size:0.88rem;">➕ הוסף פרופיל להזמנה:</span>
            <select id="supAddProfileSelect" style="flex:1; min-width:200px; padding:7px; border:1px solid #002060; border-radius:6px;">
                ${allProfileOptions}
            </select>
            <input type="number" id="supAddProfileQty" value="1" min="1" placeholder="כמות" style="width:70px; padding:7px; border:1px solid #002060; border-radius:6px; text-align:center;">
            <input type="number" id="supAddProfileLength" value="6" min="0.5" max="20" step="0.5" placeholder="אורך (מ׳)" title="אורך במטר" style="width:70px; padding:7px; border:1px solid #002060; border-radius:6px; text-align:center;">
            <input type="text" id="supAddProfileColor" list="klilColorList" autocomplete="off" value="${escapeXml(o.defaultColor || 'לבן')}" placeholder="צבע" style="width:90px; padding:7px; border:1px solid #002060; border-radius:6px;">
            <button type="button" onclick="addProfileToSupplierEditedOrder()" style="background:#002060; color:#fff; border:none; padding:8px 14px; border-radius:6px; font-weight:bold; cursor:pointer;">➕ הוסף לשורות ההזמנה</button>
        </div>

        <div style="overflow-x:auto;">
            <table style="width:100%; border-collapse:collapse; background:#fff; border:1px solid #cbd5e1; font-size:0.88rem;">
                <thead>
                    <tr style="background:#002060; color:#fff;">
                        <th style="padding:8px;">#</th>
                        <th style="padding:8px;">מק״ט / ברקוד</th>
                        <th style="padding:8px;">תיאור פרופיל</th>
                        <th style="padding:8px;">כמות</th>
                        <th style="padding:8px;">אורך (מ')</th>
                        <th style="padding:8px;">צבע</th>
                        <th style="padding:8px;">${supPriceEditable ? 'מחיר (ניתן לשינוי)' : 'מחיר'}</th>
                        <th style="padding:8px;">סה״כ שורה</th>
                        <th style="padding:8px;">הערה</th>
                        <th style="padding:8px;">הסר</th>
                    </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
            </table>
        </div>
        <div id="supEdTotals" style="margin-top:10px; text-align:center; font-weight:bold; color:#002060;"></div>
    `;
    supEditorRefreshTotals();
}

function supEditorRefreshTotals() {
    const o = supplierEditingOrderClone; if (!o) return;
    const cust = getPricingCustomerForActiveOrder(o.customerUsername);
    const fin = calculateOrderFinancialTotals(o.items || [], cust, o.defaultColor || 'לבן');
    (o.items || []).forEach((it, i) => {
        const c = document.getElementById('supLine_' + i);
        const p = fin.itemBreakdowns && fin.itemBreakdowns[i];
        if (c && p) c.textContent = p.lineSubtotal > 0 ? formatIlsMoney(p.lineSubtotal) : '-';
    });
    const el = document.getElementById('supEdTotals');
    if (el) el.innerHTML = fin.totalWithVat > 0 ? `לפני מע״מ: ${formatIlsMoney(fin.subtotal)} | כולל מע״מ: ${formatIlsMoney(fin.totalWithVat)}` : '';
}

function updateSupplierEditItem(idx, field, val) {
    if (!supplierEditingOrderClone || !supplierEditingOrderClone.items[idx]) return;
    const item = supplierEditingOrderClone.items[idx];
    if (field === 'qty' || field === 'length') {
        item[field] = Number(val) || 1;
        const rowEl = item.itemId ? document.querySelector(`.item-row[data-id="${item.itemId}"]`) : null;
        const baseW = rowEl ? (parseFloat(rowEl.dataset.weight) || 0) : 0;
        if (baseW > 0) {
            item.weight = Number(((baseW / 6) * (Number(item.length) || 6) * (Number(item.qty) || 1)).toFixed(2));
        }
    } else if (field === 'price') {
        if (!isAdminAuthenticated || !klilOrderUnhandledStatus(supplierEditingOrderClone.status)) return;
        const pv = parseFloat(val);
        if (!isNaN(pv) && pv > 0) item.customUnitPrice = Number(pv.toFixed(2));
        else delete item.customUnitPrice;
    } else {
        item[field] = val;
    }
    supEditorRefreshTotals();
}

function removeSupplierEditItem(idx) {
    if (!supplierEditingOrderClone) return;
    supplierEditingOrderClone.items.splice(idx, 1);
    renderSupplierOrderEditorBody();
}

function addProfileToSupplierEditedOrder() {
    if (!supplierEditingOrderClone) return;
    const selId = document.getElementById('supAddProfileSelect')?.value;
    const qty = Number(document.getElementById('supAddProfileQty')?.value) || 1;
    const color = (document.getElementById('supAddProfileColor')?.value || 'לבן').trim();
    const lenRaw = Number(document.getElementById('supAddProfileLength')?.value);
    const length = (lenRaw > 0 && lenRaw <= 20) ? lenRaw : 6;
    const rowEl = document.querySelector(`.item-row[data-id="${selId}"]`);
    if (!rowEl) return;
    const baseW = parseFloat(rowEl.dataset.weight) || 0; // משקל מוט מלא של 6 מ׳
    const calcW = baseW > 0 ? Number((baseW / 6 * length * qty).toFixed(2)) : 0;

    supplierEditingOrderClone.items.push({
        itemId: selId,
        desc: rowEl.dataset.desc || '',
        cat: getProfileBarcodeCode(selId, rowEl.dataset.cat || ''),
        qty: qty,
        length: length,
        color: color,
        weight: calcW,
        note: ''
    });
    renderSupplierOrderEditorBody();
}

async function saveSupplierEditedOrder() {
    if (!supplierEditingOrderClone) return;
    const idx = ordersRepository.findIndex(o => o.orderNumber === supplierEditingOrderClone.orderNumber);
    if (idx === -1) return;

    let totalU = 0;
    let totalW = 0;
    (supplierEditingOrderClone.items || []).forEach(it => {
        totalU += Number(it.qty) || 0;
        totalW += Number(it.weight) || 0;
    });
    // 21.12: מחירי השורות והסה״כ מחושבים מחדש לפני השמירה (כולל מחיר ידני)
    try {
        const sc = getPricingCustomerForActiveOrder(supplierEditingOrderClone.customerUsername);
        const dc = supplierEditingOrderClone.defaultColor || 'לבן';
        (supplierEditingOrderClone.items || []).forEach(it => {
            const pi = calculateOrderItemPricing(it, sc, dc);
            it.priceCode = pi.codeKey; it.unitPrice = pi.unitPrice; it.lineSubtotal = pi.lineSubtotal;
        });
        const ft = calculateOrderFinancialTotals(supplierEditingOrderClone.items || [], sc, dc);
        supplierEditingOrderClone.subtotalBeforeVat = ft.subtotal;
        supplierEditingOrderClone.vatAmount = ft.vatAmount;
        supplierEditingOrderClone.totalWithVat = ft.totalWithVat;
    } catch (e) { console.error('sup editor totals', e); }
    supplierEditingOrderClone.totalUnits = totalU;
    supplierEditingOrderClone.totalWeight = Number(totalW.toFixed(2));
    supplierEditingOrderClone.updatedAt = new Date().toLocaleString('he-IL', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' });

    const prevOrd = ordersRepository[idx];
    const prevSummary = `${prevOrd.totalUnits || 0} יח' (${Number(prevOrd.totalWeight || 0).toFixed(2)} ק"ג)`;
    const newSummary = `${supplierEditingOrderClone.totalUnits || 0} יח' (${Number(supplierEditingOrderClone.totalWeight || 0).toFixed(2)} ק"ג)`;
    ordersRepository[idx] = supplierEditingOrderClone;
    saveOrdersRepositoryData();
    recordAdminAuditLog(
        '✏️ עריכת הזמנה ע"י מנהל',
        `הזמנה #${supplierEditingOrderClone.orderNumber}`,
        `עודכנו פרטי/שורות הזמנה #${supplierEditingOrderClone.orderNumber} של "${supplierEditingOrderClone.businessName}" (לפני: ${prevSummary} ⬅️ אחרי: ${newSummary})`,
        'order_edit'
    );
    renderAdminOrdersRepository();
    renderMyOrdersList();
    renderInlineOrdersPanel();

    const savedOrd = supplierEditingOrderClone;
    closeSupplierOrderEditor();
    showToast(`✅ השינויים בהזמנה #${savedOrd.orderNumber} נשמרו בהצלחה!`, 'success');

    if (window.KlilSync) await window.KlilSync.pushOrder(savedOrd);
}

const origBuildOrderSheetData = window.buildOrderSheetData;
window.buildOrderSheetData = function() {
    const res = origBuildOrderSheetData();
    const ordNum = currentGeneratedOrderNumber || activeEditingOrderNumber || 'טרם הוקצה';
    const revSuffix = (activeEditingOrderNumber && activeEditingOrderRevision > 1) ? ` (עדכון #${activeEditingOrderRevision})` : '';
    const orderNotes = document.getElementById('orderGeneralNotes')?.value.trim() || '';
    const ordObj = ordersRepository.find(o => o.orderNumber === ordNum);
    const delivDate = ordObj && (ordObj.deliveredDate || ordObj.deliveredDateIso) ? (ordObj.deliveredDate || formatIsoDateToDisplay(ordObj.deliveredDateIso)) : 'טרם סופק';
    res.orderNumber = ordNum;
    res.orderDisplay = ordNum + revSuffix;
    res.orderNotes = orderNotes;
    res.deliveredDate = delivDate;
    res.sheetData[0] = [`קליל גולן - טופס הזמנת פרופילים | מס' הזמנה: ${res.orderDisplay}`];
    res.sheetData[1] = ['שם העסק:', res.bName, 'מספר הזמנה:', res.orderDisplay, 'תאריך הזמנה:', res.dateStr];
    res.sheetData.push(['תאריך אספקה (מתי סופק):', delivDate]);
    if (orderNotes) {
        res.sheetData.push(['הערות להזמנה:', orderNotes]);
    }
    return res;
};

const origResetOrderButtons = window.resetOrderButtons;
window.resetOrderButtons = function() {
    if (typeof origResetOrderButtons === 'function') origResetOrderButtons();
    configureInternalOrderSubmissionButtons();
};

window.placeOrder = async function(skipIncrement = false) {
    // 27.12 (יורם): לקוח מוקפא לא פותח הזמנה חדשה ולא שולח הזמנה (גם השרת חוסם)
    if (typeof currentLoggedCustomer !== 'undefined' && currentLoggedCustomer && currentLoggedCustomer.frozen && !isAdminAuthenticated) {
        showToast('החשבון מוקפא כרגע. לפרטים פנה לקליל גולן.', 'error');
        return;
    }
    if (orderCart.length === 0) {
        showToast('ההזמנה ריקה. אנא הוסף פריטים לסל קודם.', 'error');
        return;
    }

    if (!skipIncrement) {
        await saveOrUpdateOrderInRepository();
        const submittedOrderNum = currentGeneratedOrderNumber || activeEditingOrderNumber || 'KG-1001';
        window.__klilJustSentOrder = submittedOrderNum;
        const wasUpdate = !!activeEditingOrderNumber;

        orderCart = [];
        activeEditingOrderNumber = null;
        activeEditingOrderRevision = 1;
        currentGeneratedOrderNumber = null;
        const notesEl = document.getElementById('orderGeneralNotes');
        if (notesEl) notesEl.value = '';

        renderCart();
        resetOrderButtons();
        configureInternalOrderSubmissionButtons();
        updateActiveOrderBanner();
        renderInlineOrdersPanel();
        renderAdminOrdersRepository();

        switchSidebarTab('orders');
        const noticeEl = document.getElementById('lastSubmittedOrderNotice');
        if (noticeEl) {
            noticeEl.style.display = 'block';
            noticeEl.innerHTML = wasUpdate
                ? `✅ <b>עדכון הזמנה #${escapeXml(submittedOrderNum)} נשלח לספק.</b> הסל נוקה.`
                : `✅ <b>הזמנה #${escapeXml(submittedOrderNum)} נשלחה לספק.</b> הסל נוקה.`;
        }

        showToast(`✅ ההזמנה #${submittedOrderNum} נשלחה לספק והסל נוקה!`, 'success');
    }
};

window.openOrderInExcel = function() {
    if (orderCart.length === 0) {
        showToast('ההזמנה ריקה. אנא הוסף פריטים לסל קודם.', 'error');
        return;
    }
    const draftOrd = getActiveOrSelectedOrderObject(activeEditingOrderNumber);
    renderOrderFormWithQrIntoModal(draftOrd);
};

// =========================================================
// ממשק ספק על מסך מלא: קונטרול עליון קבוע + סריקת QR לכל הזמנה ל-Priority
// =========================================================
// 27.12: תאריך מכל צורה שנשמרה (ISO מהשרת, או "15.12.2026, 11:06" מהדפדפן) למילישניות; 0 אם לא מזוהה
function klilAnyDateMs(v) {
    if (!v) return 0;
    const s = String(v).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) { const t = Date.parse(s); return isNaN(t) ? 0 : t; }
    const m = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})(?:[,\s]+(\d{1,2}):(\d{2}))?/);
    if (m) return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0)).getTime();
    return 0;
}
// תאריך ושעה בשעון ישראל: 15.12.2026, 11:06
function klilIlDateTime(ms) {
    try { return new Date(ms).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return new Date(ms).toLocaleString('he-IL'); }
}

function injectAdminTabsForCustomersAndOrders() {
    const tabsBar = document.querySelector('#profileManagerOverlay .mgr-tabs');
    const modalBody = document.querySelector('#profileManagerOverlay .mgr-modal-body');
    const modalHeader = document.querySelector('#profileManagerOverlay .mgr-modal-header');
    const modalFooter = document.querySelector('#profileManagerOverlay .mgr-modal-footer');
    if (!tabsBar || !modalBody || document.getElementById('mgrTabOrdersBtn')) return;

    if (modalHeader) {
        modalHeader.style.background = 'linear-gradient(135deg, #002060 0%, #0f3a7d 55%, #1e40af 100%)';
        modalHeader.style.borderBottom = '3px solid #EC8F56';
        modalHeader.innerHTML = `
            <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                <span style="font-size:1.12rem; font-weight:800; color:#ffffff; letter-spacing:0.2px;">🏭 מרכז ניהול — קליל גולן</span>
                <span id="headerLoggedAdminIdentity" style="background:rgba(224,242,254,0.16); color:#e0f2fe; border:1px solid rgba(125,211,252,0.45); padding:4px 12px; border-radius:16px; font-size:0.82rem; font-weight:bold;"></span>
                <button type="button" id="supplierHeaderChatAlertBtn" onclick="switchMgrTab('chat');" style="display:none; background:#0284c7; color:#ffffff; border:1.5px solid #bae6fd; padding:4px 11px; border-radius:16px; font-weight:bold; font-size:0.8rem; cursor:pointer;"></button>
                <button type="button" id="supplierHeaderPendingCustBtn" onclick="switchMgrTab('customers'); setSupplierCustomerFilter('pending');" style="display:none; background:#EC8F56; color:#002060; border:1px solid #fed7aa; padding:4px 11px; border-radius:16px; font-weight:bold; font-size:0.8rem; cursor:pointer;"></button>
                <button type="button" id="supplierHeaderPendingAdminBtn" onclick="switchMgrTab('admins');" style="display:none; background:#e0f2fe; color:#002060; border:1.5px solid #EC8F56; padding:4px 11px; border-radius:16px; font-weight:bold; font-size:0.8rem; cursor:pointer;"></button>
            </div>
            <div style="display:flex; gap:7px; align-items:center; flex-wrap:wrap;">
                <button type="button" onclick="copyCustomerPortalUrl()" title="העתק קישור מערכת ההזמנות לשליחה ללקוחות: https://adihazot-bot.github.io/adihazut.github.io/" style="background:rgba(224,242,254,0.14); color:#e0f2fe; border:1px solid rgba(125,211,252,0.42); padding:6px 11px; border-radius:8px; font-weight:600; cursor:pointer; font-size:0.81rem;">🔗 קישור ללקוחות</button>
                <button type="button" id="headerQuickBtnPrices" class="mgr-header-quick-btn" onclick="switchMgrTab('prices')" title="בקרת מחירים, קישור לקובץ המחירים ועדכון אחוזים גורף">💰 בקרת מחירים</button>
                <button type="button" id="btnHeaderCloudSyncNow" onclick="triggerManualCloudSync()" title="סנכרן מיד את כל הלקוחות, המשתמשים, ההזמנות והפרופילים מול הענן (klil-storage.js)" style="background:rgba(224,242,254,0.14); color:#e0f2fe; border:1px solid rgba(125,211,252,0.42); padding:6px 11px; border-radius:8px; font-weight:600; cursor:pointer; font-size:0.81rem;">☁️ סנכרן ענן</button>
                <button type="button" id="btnHeaderToggleAuditDock" onclick="toggleGlobalAdminAuditDockVisibility()" title="הצג או הסתר את שורת הלוג התחתונה" style="background:rgba(224,242,254,0.14); color:#e0f2fe; border:1px solid rgba(125,211,252,0.42); padding:6px 11px; border-radius:8px; font-weight:600; cursor:pointer; font-size:0.81rem;">📜 הצג שורת לוג</button>
                <button type="button" id="btnHeaderBackupVault" onclick="openBackupVaultModal()" title="כספת גיבוי ושחזור נתונים מלא" style="background:rgba(224,242,254,0.14); color:#e0f2fe; border:1px solid rgba(125,211,252,0.42); padding:6px 11px; border-radius:8px; font-weight:600; cursor:pointer; font-size:0.81rem;">💾 גיבוי נתונים</button>
                <button type="button" id="headerQuickBtnAdmins" class="mgr-header-quick-btn" onclick="switchMgrTab('admins')">📜 לוג ומנהלים</button>
                <button type="button" onclick="refreshSupplierOrdersNow(true)" style="background:#0284c7; color:#ffffff; border:1px solid #7dd3fc; padding:6px 12px; border-radius:8px; font-weight:bold; cursor:pointer; font-size:0.82rem;">🔄 רענן</button>
                <button type="button" onclick="closeProfileManager()" style="background:#EC8F56; color:#002060; border:1px solid #fed7aa; padding:6px 14px; border-radius:8px; font-weight:bold; cursor:pointer; font-size:0.82rem;">🔙 מסך ראשי</button>
            </div>
        `;
    }

    if (modalFooter) {
        const closeFooterBtn = modalFooter.querySelector('button[onclick="closeProfileManager()"]');
        if (closeFooterBtn) {
            closeFooterBtn.innerHTML = '🔙 חזור למסך הראשי';
            closeFooterBtn.style.background = '#475569';
        }
    }

    const ordersBtn = document.createElement('button');
    ordersBtn.type = 'button';
    ordersBtn.id = 'mgrTabOrdersBtn';
    ordersBtn.className = 'mgr-tab-btn';
    ordersBtn.onclick = () => switchMgrTab('orders');
    ordersBtn.innerHTML = '📦 מרכז ניהול הזמנות';

    const custBtn = document.createElement('button');
    custBtn.type = 'button';
    custBtn.id = 'mgrTabCustomersBtn';
    custBtn.className = 'mgr-tab-btn';
    custBtn.onclick = () => switchMgrTab('customers');
    custBtn.innerHTML = `👥 אישורי הרשמה וניהול לקוחות <span id="pendingCustomersTabBadge" style="background:#dc2626; color:#fff; padding:1px 8px; border-radius:12px; font-size:0.78rem; margin-right:4px;">0</span>`;

    const adminsBtn = document.createElement('button');
    adminsBtn.type = 'button';
    adminsBtn.id = 'mgrTabAdminsBtn';
    adminsBtn.className = 'mgr-tab-btn';
    adminsBtn.onclick = () => switchMgrTab('admins');
    adminsBtn.innerHTML = `🛡️ משתמשי מנהל ולוג מעקב <span id="pendingAdminsTabBadge" style="background:#0f766e; color:#fff; padding:1px 8px; border-radius:12px; font-size:0.78rem; margin-right:4px;">0</span>`;

    const chatBtn = document.createElement('button');
    chatBtn.type = 'button';
    chatBtn.id = 'mgrTabChatBtn';
    chatBtn.className = 'mgr-tab-btn';
    chatBtn.onclick = () => switchMgrTab('chat');
    chatBtn.innerHTML = `💬 צ'אט לקוחות אונליין <span id="adminChatUnreadTabBadge" style="background:#16a34a; color:#fff; padding:1px 8px; border-radius:12px; font-size:0.78rem; margin-right:4px;">0</span>`;

    const pricesBtn = document.createElement('button');
    pricesBtn.type = 'button';
    pricesBtn.id = 'mgrTabPricesBtn';
    pricesBtn.className = 'mgr-tab-btn';
    pricesBtn.onclick = () => switchMgrTab('prices');
    pricesBtn.innerHTML = '💰 בקרת מחירים ועדכון גורף';

    tabsBar.insertBefore(adminsBtn, tabsBar.firstChild);
    tabsBar.insertBefore(pricesBtn, tabsBar.firstChild);
    tabsBar.insertBefore(chatBtn, tabsBar.firstChild);
    tabsBar.insertBefore(custBtn, tabsBar.firstChild);
    tabsBar.insertBefore(ordersBtn, tabsBar.firstChild);

    const ordTabDiv = document.createElement('div');
    ordTabDiv.id = 'mgrTabOrders';
    ordTabDiv.style.display = 'none';
    ordTabDiv.innerHTML = `
        <style id="klilOrdersStripStyle">
@media (min-width: 900px) {
  #mgrTabOrders .supplier-fixed-controls-top{display:flex!important;flex-direction:column!important;gap:10px!important;padding:14px 18px 12px!important}
  #mgrTabOrders #supplierKpiDashboard{order:1;display:grid!important;grid-template-columns:repeat(7,minmax(0,1fr))!important;gap:8px!important;margin:0!important}
  #mgrTabOrders #supplierKpiDashboard .supplier-kpi-card{min-height:42px;padding:6px 8px!important;border-radius:10px!important;white-space:nowrap;overflow:hidden}
}
@media (min-width: 900px) and (max-width: 1400px) {
  #mgrTabOrders #supplierKpiDashboard .supplier-kpi-card{font-size:0.78rem!important;gap:5px!important;padding:6px 5px!important}
}
@media (min-width: 900px) {
  #mgrTabOrders #klilSuppliedPeriodBar{order:2}
  #mgrTabOrders .supplier-view-mode-bar{order:3;display:flex!important;flex-wrap:nowrap!important;align-items:center!important;justify-content:space-between!important;gap:16px!important;margin:0!important;padding:10px 0 0!important;border-bottom:none!important;border-top:1px solid #e2e8f0!important}
  #mgrTabOrders .supplier-view-mode-bar > div:last-child{order:1;flex:1 1 auto;display:flex!important;flex-wrap:nowrap!important;gap:8px!important}
  #mgrTabOrders .supplier-view-mode-bar > div:first-child{order:2;flex:0 0 auto;display:flex!important;flex-wrap:nowrap!important;gap:0!important;align-items:center!important}
  #mgrTabOrders .supplier-view-mode-bar > div:first-child > span{margin-left:8px;color:#64748b!important;font-weight:600!important;font-size:0.85rem!important}
  #mgrTabOrders #adminOrdersSearchInput{flex:1 1 auto;min-width:200px!important;height:38px;box-sizing:border-box;border:1px solid #cbd5e1!important;border-radius:8px!important}
  #mgrTabOrders #adminOrdersColorFilter,#mgrTabOrders #adminOrdersSortSelect{height:38px;box-sizing:border-box;border:1px solid #cbd5e1!important;border-radius:8px!important}
  #mgrTabOrders .supplier-mode-btn{height:38px;box-sizing:border-box;border:1px solid #cbd5e1!important;border-radius:0!important;margin:0 0 0 -1px!important;padding:0 14px!important;font-size:0.85rem!important;box-shadow:none!important;background:#fff!important;color:#002060!important}
  #mgrTabOrders .supplier-mode-btn:first-of-type{border-radius:0 8px 8px 0!important}
  #mgrTabOrders .supplier-mode-btn:last-of-type{border-radius:8px 0 0 8px!important}
  #mgrTabOrders .supplier-mode-btn.active{background:#002060!important;color:#fff!important;border-color:#002060!important}
}
#klilSuppliedPeriodBar{display:flex;align-items:center;gap:10px;direction:rtl;padding:8px 12px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px}
#klilSuppliedPeriodBar .kl-sp-label{font-weight:700;color:#15803d;font-size:0.88rem;white-space:nowrap}
#klilSuppliedPeriodBar .kl-sp-seg{display:inline-flex}
#mgrTabOrders #klilSuppliedPeriodBar .kl-sp-btn{height:32px;padding:0 14px!important;margin:0 0 0 -1px!important;border:1px solid #86efac!important;border-radius:0!important;background:#fff!important;color:#15803d!important;font-weight:700!important;font-size:0.85rem!important;cursor:pointer;box-shadow:none!important}
#mgrTabOrders #klilSuppliedPeriodBar .kl-sp-btn:first-child{border-radius:0 8px 8px 0!important}
#mgrTabOrders #klilSuppliedPeriodBar .kl-sp-btn:last-child{border-radius:8px 0 0 8px!important}
#mgrTabOrders #klilSuppliedPeriodBar .kl-sp-btn.on{background:#16a34a!important;color:#fff!important;border-color:#16a34a!important}
#klilSuppliedPeriodBar .kl-sp-n{opacity:.75;font-weight:600;margin-right:4px}
</style>
        <div class="supplier-fixed-controls-top">
            <div class="supplier-view-mode-bar">
                <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                    <span style="font-weight:bold; color:#002060; font-size:0.92rem;">תצוגה:</span>
                    <button type="button" id="supModeBtnCustomer" class="supplier-mode-btn active" onclick="setSupplierViewMode('by_customer')">🏢 לפי לקוח</button>
                    <button type="button" id="supModeBtnColor" class="supplier-mode-btn" onclick="setSupplierViewMode('by_color')">🎨 לפי צבע</button>
                    <button type="button" id="supModeBtnOrderNum" class="supplier-mode-btn" onclick="setSupplierViewMode('by_order_num')">🔢 לפי מס' הזמנה</button>
                </div>
                <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                    <input type="text" id="adminOrdersSearchInput" placeholder="🔍 חפש מס' הזמנה (KG-...), שם לקוח, צבע או פרויקט..." oninput="renderAdminOrdersRepository()" style="min-width:260px; padding:8px 12px; border:1.5px solid #002060; border-radius:8px; font-size:0.9rem;">
                    <select id="adminOrdersColorFilter" onchange="renderAdminOrdersRepository()" title="סינון לפי צבע" style="padding:8px 10px; border:1.5px solid #002060; border-radius:8px; font-size:0.9rem; background:#fff;"><option value="">🎨 כל הצבעים</option></select>
                    <select id="adminOrdersSortSelect" onchange="renderAdminOrdersRepository()" title="מיון" style="padding:8px 10px; border:1.5px solid #002060; border-radius:8px; font-size:0.9rem; background:#fff;">
                        <option value="">↕️ מיון: לפי התצוגה</option>
                        <option value="amount_desc">💰 סכום: מהגבוה לנמוך</option>
                        <option value="amount_asc">💰 סכום: מהנמוך לגבוה</option>
                        <option value="date_desc">📅 תאריך: מהחדש לישן</option>
                        <option value="date_asc">📅 תאריך: מהישן לחדש</option>
                    </select>
                </div>
            </div>

            <div id="supplierKpiDashboard" class="supplier-kpi-grid"></div>
        </div>

        <div id="adminOrdersListContainer" class="supplier-scrollable-orders-area"></div>
    `;
    modalBody.appendChild(ordTabDiv);

    const custTabDiv = document.createElement('div');
    custTabDiv.id = 'mgrTabCustomers';
    custTabDiv.style.display = 'none';
    custTabDiv.innerHTML = `
        <div style="background:#ffffff; border:1.5px solid #cbd5e1; border-radius:12px; padding:14px 18px; margin-bottom:16px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:10px;">
                <div>
                    <h3 style="margin:0; color:#002060; font-size:1.08rem;">👥 ניהול לקוחות רשומים, אישור לקוחות חדשים וצפייה בסיסמאות</h3>
                    <div style="font-size:0.85rem; color:#475569; margin-top:3px;">
                        כל לקוח מבצע הרשמה עצמית במסך הכניסה (שם העסק, ח.פ/ע.מ/ת.ז, טלפון, אימייל, כתובת וסיסמה). לקוח חדש ממתין לאישור שלך לפני שיוכל להיכנס למערכת. כל הפרטים והסיסמאות שמורים וגלויים כאן.
                    </div>
                </div>
            </div>
            <div id="supplierCustomersKpiBar" class="supplier-kpi-grid"></div>
        </div>

        <div style="display:flex; justify-content:flex-start; align-items:center; gap:8px; margin-bottom:10px;">
            <button type="button" id="btnToggleCustFormCard" onclick="toggleCustomerFormCard()" style="background:#002060; color:#fff; border:1px solid #001540; padding:7px 14px; border-radius:7px; font-size:0.85rem; font-weight:600; cursor:pointer; display:inline-flex; align-items:center; gap:6px;">➕ הוספת לקוח ידנית / עריכת לקוח</button>
        </div>
        <div class="mgr-form-card" id="custFormCardWrap" style="display:none; margin-bottom:14px;">
            <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #e2e8f0; padding-bottom:8px; margin-bottom:10px;">
                <h3 id="custFormHeader" style="margin:0; color:#002060; font-size:1rem;">➕ הוספת לקוח ידנית / עריכת פרטי לקוח וסיסמה</h3>
                <button type="button" onclick="toggleCustomerFormCard(false)" style="background:#f1f5f9; color:#334155; border:1px solid #cbd5e1; padding:4px 10px; border-radius:6px; font-size:0.78rem; font-weight:600; cursor:pointer;">✖️ סגור</button>
            </div>
            <input type="hidden" id="custEditId" value="">
            <div id="custNoPassNote" role="alert" style="display:none; margin-bottom:10px; padding:8px 12px; border:1px solid #94a3b8; border-radius:8px; color:#1e293b; font-size:0.92rem; line-height:1.45;"><b>חסרה סיסמה ללקוח.</b> אפשר לשמור גם בלי סיסמה, אבל הלקוח לא יוכל להיכנס לאסקור עד שתוזן לו סיסמה.</div>
            <div class="mgr-form-grid">
                <div class="mgr-field">
                    <label>🏢 שם העסק *</label>
                    <input type="text" id="custFieldBusiness" placeholder="לדוגמה: אלומיניום הצפון בע״מ">
                </div>
                <div class="mgr-field">
                    <label>👤 איש קשר *</label>
                    <input type="text" id="custFieldContactName" placeholder="לדוגמה: ישראל ישראלי">
                </div>
                <div class="mgr-field">
                    <label id="custFieldCompanyIdLabel" for="custFieldCompanyId">מספר מזהה *</label>
                    <input type="text" id="custFieldCompanyId" placeholder="לדוגמה: 514223344">
                </div>
                <div class="mgr-field">
                    <label>📞 מספר טלפון *</label>
                    <input type="text" id="custFieldPhone" placeholder="לדוגמה: 050-1234567">
                </div>
                <div class="mgr-field">
                    <label>✉️ כתובת אימייל</label>
                    <input type="text" id="custFieldEmail" placeholder="לדוגמה: office@company.co.il">
                </div>
                <div class="mgr-field">
                    <label>📍 כתובת אספקה קבועה</label>
                    <input type="text" id="custFieldLocation" placeholder="לדוגמה: אזור תעשייה כרמיאל">
                </div>
                <div class="mgr-field">
                    <label>👤 שם משתמש לכניסה *</label>
                    <input type="text" id="custFieldUsername" placeholder="לדוגמה: מספר הטלפון או שם משתמש">
                </div>
                <div class="mgr-field">
                    <label>🔑 סיסמה (מינ׳ 6 תווים, אות ומספרים) *</label>
                    <input type="text" id="custFieldPassword" placeholder="לפחות 6 תווים, אות באנגלית ומספרים">
                </div>
                <div class="mgr-field">
                    <label>סטטוס אישור וכניסה למערכת</label>
                    <select id="custFieldApprovalState">
                        <option value="approved">🟢 מאושר ופעיל (רשאי להיכנס ולהזמין)</option>
                        <option value="pending">⏳ ממתין לאישור ספק</option>
                        <option value="blocked" hidden>⚪ לא פעיל (משנים רק בכרטיס הלקוח)</option>
                    </select>
                </div>
                <div class="mgr-field">
                    <label>תחום הלקוח</label>
                    <select id="custFieldDivision">
                        <option value="">בחר תחום</option>
                        <option value="pergola">פרגולות, גדרות ושערים</option>
                        <option value="windows">סיסטמות</option>
                        <option value="both">שניהם</option>
                    </select>
                </div>
            </div>
            <div style="margin-top:12px; background:#fffbeb; border:1.5px solid #f59e0b; border-radius:10px; padding:10px 14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                    <input type="checkbox" id="custFieldAttachBasePriceList" style="width:18px; height:18px; cursor:pointer;" onchange="updateAttachBasePriceListBadge()">
                    <label for="custFieldAttachBasePriceList" style="font-weight:bold; color:#92400e; font-size:0.9rem; cursor:pointer;">💰 צרף מחירון בסיס ללקוח זה</label>
                    <span id="custAttachBasePriceBadge" style="font-size:0.78rem; padding:2px 9px; border-radius:12px; font-weight:bold; background:#fef3c7; color:#92400e; border:1px solid #fcd34d;">לא צורף</span>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" id="btnAttachBasePriceQuick" onclick="toggleAttachBasePriceListToForm(true)" style="background:#d97706; color:#fff; border:none; padding:6px 13px; border-radius:7px; font-weight:bold; font-size:0.84rem; cursor:pointer;">📋 צרף מחירון בסיס</button>
                    <button type="button" onclick="openBasePriceTemplateModal()" style="background:#ffffff; color:#002060; border:1.5px solid #002060; padding:6px 12px; border-radius:7px; font-weight:bold; font-size:0.82rem; cursor:pointer;">👁️ צפה / ערוך מחירון בסיס</button>
                </div>
            </div>
            <div style="display:flex; gap:10px; justify-content:flex-end; margin-top:12px;">
                <button type="button" onclick="resetCustomerForm()" style="background:#e9ecef; color:#333; border:none; padding:8px 16px; border-radius:8px; font-weight:bold; cursor:pointer;">נקה טופס</button>
                <button type="button" id="btnCustSaveFromAdmin" onclick="saveCustomerFromAdmin()" style="background:#27ae60; color:#fff; border:none; padding:9px 22px; border-radius:8px; font-weight:bold; cursor:pointer;">💾 שמור פרטי לקוח ומחירון</button>
            </div>
        </div>
        <div class="mgr-list-toolbar">
            <input type="text" id="custSearchInput" placeholder="🔍 חפש לקוח לפי שם עסק, ח.פ/ת.ז, טלפון, אימייל או כתובת..." oninput="renderAdminCustomersList()">
            <select id="custNoOrdersFilter" onchange="renderAdminCustomersList()" title="מציג בלבד, לא משנה כלום בלקוח" style="padding:8px 10px; border:1px solid #cbd5e1; border-radius:8px; font-weight:bold; color:#002060; background:#fff;">
                <option value="">📦 ללא הזמנות: הכול</option>
                <option value="1">ללא הזמנות בחודש האחרון</option>
                <option value="12">ללא הזמנות בשנה האחרונה</option>
                <option value="24">ללא הזמנות בשנתיים האחרונות</option>
            </select>
        </div>
        <div id="adminCustomersListContainer" class="mgr-items-list"></div>
    `;
    modalBody.appendChild(custTabDiv);

    const pricesTabDiv = document.createElement('div');
    pricesTabDiv.id = 'mgrTabPrices';
    pricesTabDiv.style.display = 'none';
    pricesTabDiv.innerHTML = `
        <div style="background:#ffffff; border:1.5px solid #cbd5e1; border-radius:12px; padding:16px 20px; margin-bottom:16px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
                <div>
                    <h3 style="margin:0; color:#002060; font-size:1.1rem;">💰 קונטרול מחירי לקוחות בענן, סנכרון חי ובקרה גורפת</h3>
                    <div style="font-size:0.86rem; color:#475569; margin-top:4px;">
                        כל שינוי מחיר באתר בקרת המחירים בענן (גם מהטלפון) מתעדכן אוטומטית באתר ההזמנות. הזמנות קודמות שומרות על המחיר הישן, והזמנות חדשות מקבלות את המחיר המעודכן מתאריך השינוי.
                        <br>קטגוריות: <b>A40</b> (RAL), <b>A50/A70</b> (9006, 9007, 1035, מטאלי, קודי <b>I</b> ו-<b>F</b>), <b>A01</b> (פסיבציה).
                    </div>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" id="btnOpenCloudPriceControl" onclick="window.open('prices.html', '_blank')" style="background:#002060; color:#fde68a; border:1.5px solid #1e3a8a; padding:10px 18px; border-radius:9px; font-weight:bold; cursor:pointer; font-size:0.92rem; box-shadow:0 2px 8px rgba(0,32,96,0.22);">🌐 פתח אתר בקרת מחירים בענן</button>
                    <button type="button" onclick="manualSyncFromPriceControlClick()" style="background:#0f766e; color:#fff; border:none; padding:10px 15px; border-radius:9px; font-weight:bold; cursor:pointer; font-size:0.88rem;">↻ משוך עדכונים מהענן</button>
                </div>
            </div>
            <div style="margin-top:12px; background:#f8fafc; border:1px dashed #94a3b8; border-radius:9px; padding:9px 12px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                <div style="font-size:0.84rem; color:#1e293b;">
                    📱 <b>קישור ישיר לטלפון (לשליטה מהירה בלי להיכנס לכל האתר):</b>
                    <a href="prices.html" target="_blank" style="color:#0284c7; font-weight:bold; direction:ltr; unicode-bidi:embed; margin-right:6px;">https://adihazot-bot.github.io/adihazut.github.io/prices.html</a>
                </div>
                <button type="button" onclick="copyCloudPriceControlUrl()" style="background:#0284c7; color:#fff; border:none; padding:6px 12px; border-radius:7px; font-weight:bold; font-size:0.8rem; cursor:pointer;">📋 העתק קישור ישיר לטלפון</button>
            </div>
        </div>

        <div style="background:#ffffff; border:1.5px solid #0284c7; border-radius:12px; padding:16px 20px; margin-bottom:16px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:10px;">
                <div>
                    <h4 style="margin:0; color:#002060; font-size:1.04rem;">🎨 שליטה במק״טי הצבעים והגימורים (<span id="adminColorSkusCount">0</span>)</h4>
                    <div style="font-size:0.82rem; color:#475569; margin-top:2px;">הוסף מק״טים חדשים (למשל A40, V60, A60, A80) או הסר מק״טים קיימים — השינוי מתעדכן מיד בטבלאות, במחירונים ובזיהוי הצבע.</div>
                </div>
                <button type="button" onclick="resetAdminColorSkusToDefault()" style="background:#e0f2fe; color:#002060; border:1px solid #7dd3fc; padding:6px 12px; border-radius:7px; font-weight:bold; font-size:0.78rem; cursor:pointer;">↺ איפוס לברירת מחדל</button>
            </div>
            <div style="background:#f0f9ff; border:1px solid #bae6fd; border-radius:10px; padding:12px; margin-bottom:12px;">
                <div style="font-weight:bold; color:#002060; font-size:0.86rem; margin-bottom:8px;">➕ הוספת מק״ט צבע חדש:</div>
                <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(145px, 1fr)); gap:8px; align-items:end;">
                    <div>
                        <label style="display:block; font-size:0.76rem; font-weight:bold; color:#334155; margin-bottom:3px;">קוד מק״ט *</label>
                        <input type="text" id="newColorSkuCode" placeholder="למשל A80 / RAL9005" dir="ltr" style="width:100%; box-sizing:border-box; padding:7px 9px; border:1.5px solid #7dd3fc; border-radius:7px; font-weight:bold; font-size:0.86rem;">
                    </div>
                    <div>
                        <label style="display:block; font-size:0.76rem; font-weight:bold; color:#334155; margin-bottom:3px;">תיאור הגימור</label>
                        <input type="text" id="newColorSkuLabel" placeholder="למשל צבע מיוחד / אנודייז" style="width:100%; box-sizing:border-box; padding:7px 9px; border:1.5px solid #cbd5e1; border-radius:7px; font-size:0.86rem;">
                    </div>
                    <div>
                        <label style="display:block; font-size:0.76rem; font-weight:bold; color:#334155; margin-bottom:3px;">יחידת תמחור</label>
                        <select id="newColorSkuUnit" style="width:100%; box-sizing:border-box; padding:7px 9px; border:1.5px solid #cbd5e1; border-radius:7px; font-size:0.86rem; background:#fff;">
                            <option value="kg">לפי ק״ג (kg)</option>
                            <option value="unit6m">ליחידת 6 מ׳ (unit6m)</option>
                            <option value="perm">למטר (perm)</option>
                        </select>
                    </div>
                    <div>
                        <label style="display:block; font-size:0.76rem; font-weight:bold; color:#334155; margin-bottom:3px;">מחיר בסיס (₪)</label>
                        <input type="number" step="0.1" dir="ltr" id="newColorSkuDefaultPrice" placeholder="אופציונלי" style="width:100%; box-sizing:border-box; padding:7px 9px; border:1.5px solid #cbd5e1; border-radius:7px; font-size:0.86rem;">
                    </div>
                    <div>
                        <label style="display:block; font-size:0.76rem; font-weight:bold; color:#334155; margin-bottom:3px;">מילות זיהוי (פסיק)</label>
                        <input type="text" id="newColorSkuKeywords" placeholder="אופציונלי: שחור מט, A80" style="width:100%; box-sizing:border-box; padding:7px 9px; border:1.5px solid #cbd5e1; border-radius:7px; font-size:0.86rem;">
                    </div>
                    <div>
                        <button type="button" onclick="addAdminColorSku()" style="width:100%; background:#002060; color:#fff; border:1.5px solid #EC8F56; padding:8px 12px; border-radius:8px; font-weight:bold; font-size:0.86rem; cursor:pointer;">➕ הוסף מק״ט</button>
                    </div>
                </div>
            </div>
            <div id="adminColorSkusManagerList" style="display:grid; grid-template-columns:repeat(auto-fill, minmax(250px, 1fr)); gap:8px;"></div>
        </div>

        <div style="background:#fffbeb; border:1.5px solid #f59e0b; border-radius:12px; padding:16px 20px; margin-bottom:16px;">
            <h4 style="margin:0 0 8px 0; color:#92400e; font-size:1.02rem;">📈 עדכון מחירים גורף באחוזים לכל הלקוחות (מוגן בבקרה כפולה)</h4>
            <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
                <label style="font-weight:bold; color:#78350f;">אחוז שינוי (%):</label>
                <input type="number" id="adminBulkPricePctInput" value="2" step="0.5" dir="ltr" style="width:90px; padding:7px 10px; border:1.5px solid #d97706; border-radius:8px; font-weight:bold; font-size:1rem; text-align:center;">
                <button type="button" onclick="document.getElementById('adminBulkPricePctInput').value='2'" style="background:#fef3c7; color:#92400e; border:1px solid #f59e0b; padding:6px 10px; border-radius:7px; font-weight:bold; cursor:pointer;">+2%</button>
                <button type="button" onclick="document.getElementById('adminBulkPricePctInput').value='3'" style="background:#fef3c7; color:#92400e; border:1px solid #f59e0b; padding:6px 10px; border-radius:7px; font-weight:bold; cursor:pointer;">+3%</button>
                <button type="button" onclick="document.getElementById('adminBulkPricePctInput').value='5'" style="background:#fef3c7; color:#92400e; border:1px solid #f59e0b; padding:6px 10px; border-radius:7px; font-weight:bold; cursor:pointer;">+5%</button>
                <button type="button" id="btnTriggerBulkDoubleConfirm" onclick="openBulkPriceDoubleConfirmModal()" style="background:#d97706; color:#fff; border:none; padding:9px 18px; border-radius:9px; font-weight:bold; cursor:pointer; font-size:0.92rem; box-shadow:0 2px 6px rgba(217,119,6,0.28);">🛡️ המשך לבקרה כפולה לפני עדכון גורף</button>
            </div>
        </div>

        <div style="background:#ffffff; border:1.5px solid #cbd5e1; border-radius:12px; padding:16px 20px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
                <div>
                    <h4 style="margin:0; color:#002060; font-size:1.05rem;">📋 מחירוני לקוחות: חיפוש, צפייה ועריכה (<span id="adminPricesTableCount">0</span>)</h4>
                    <div style="font-size:0.8rem; color:#475569; margin-top:2px;">כל המחירונים זמינים כאן ישירות לצפייה ועריכה גם בבדיקה מקומית על המחשב וגם באתר.</div>
                </div>
                <input type="text" id="adminPricesTableSearchInput" placeholder="🔍 חפש לקוח לפי שם, מפתח לקוח, ח.פ או טלפון..." oninput="renderAdminPricesControlTable()" style="flex:1; min-width:240px; max-width:380px; padding:8px 12px; border:1.5px solid #002060; border-radius:8px; font-size:0.9rem;">
            </div>
            <div id="adminPricesTableContainer" style="overflow-x:auto; max-height:480px; overflow-y:auto; border:1px solid #e2e8f0; border-radius:8px;"></div>
        </div>

        <div style="background:#ffffff; border:1.5px solid #4f46e5; border-radius:12px; padding:16px 20px; margin-top:16px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:10px;">
                <div>
                    <h4 style="margin:0; color:#312e81; font-size:1.04rem;">📜 בקרת לוג שינויי מחירים — מי שינה, מה ומתי (<span id="adminPriceAuditLogCount">0</span>)</h4>
                    <div style="font-size:0.8rem; color:#475569; margin-top:2px;">מתעד אוטומטית כל שינוי מחיר שבוצע באתר או בבקרת המחירים בענן, כולל שם המבצע והתאריך.</div>
                </div>
                <input type="text" id="adminPriceAuditLogSearch" placeholder="🔍 חפש בלוג לפי שם מבצע, לקוח או קוד פריט..." oninput="renderPriceControlAuditLogTable()" style="flex:1; min-width:220px; max-width:360px; padding:8px 12px; border:1.5px solid #4f46e5; border-radius:8px; font-size:0.88rem;">
            </div>
            <div id="adminPriceAuditLogContainer" style="max-height:360px; overflow-y:auto;"></div>
        </div>
    `;
    modalBody.appendChild(pricesTabDiv);

    const adminsTabDiv = document.createElement('div');
    adminsTabDiv.id = 'mgrTabAdmins';
    adminsTabDiv.style.display = 'none';
    adminsTabDiv.innerHTML = `
        <div style="background:#ffffff; border:1.5px solid #cbd5e1; border-radius:12px; padding:16px 20px; margin-bottom:16px;">
            <h3 style="margin:0 0 6px 0; color:#002060; font-size:1.1rem;">🛡️ ניהול משתמשי מנהל (בניית יוזר מנהל באישור מנהל ראשי) ויומן מעקב פעולות מלא</h3>
            <div style="font-size:0.86rem; color:#475569; line-height:1.5;">
                כאן ניתן להוסיף ולאשר משתמשי מנהל כדי שיוכלו להיכנס לחלונות המנהל ולעקוב אחר ההזמנות, וכן לצפות בלוג המלא שעוקב אחרי כל פעולה במערכת: <b>מי מחק הזמנה, מתי ואיזו הזמנה נמחקה</b>, וכן <b>מי שינה, מה שינה ומתי</b>.
            </div>
        </div>

        <div id="subAdminReadOnlyNoticeBox" style="display:none; background:#eff6ff; border:1.5px solid #93c5fd; color:#1e3a8a; border-radius:10px; padding:12px 16px; margin-bottom:16px; font-size:0.9rem; font-weight:bold;">
            👁️ תצוגת משתמש מנהל: באפשרותך לצפות ברשימת שאר המנהלים וביומן הפעולות (לוג) לקריאה בלבד. אינך רשאי לערוך או למחוק מנהלים אחרים או לשנות את הלוג.
        </div>

        <div id="adminUserMasterFormCard" class="mgr-form-card" style="margin-bottom:16px;">
            <h3 id="adminUserFormHeader" style="margin-top:0; color:#002060; border-bottom:2px solid #eef2f7; padding-bottom:8px;">➕ הוספת משתמש מנהל חדש / עריכת הרשאות וסיסמה (למנהל ראשי בלבד)</h3>
            <input type="hidden" id="adminUserEditId" value="">
            <div class="mgr-form-grid" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:12px; align-items:end;">
                <div class="mgr-field">
                    <label>👤 שם מלא של המנהל *</label>
                    <input type="text" id="adminFieldFullName" placeholder="לדוגמה: דניאל כהן">
                </div>
                <div class="mgr-field">
                    <label>📧 שם משתמש / אימייל לכניסה *</label>
                    <input type="text" id="adminFieldUsername" placeholder="לדוגמה: daniel@klil-golan.co.il">
                </div>
                <div class="mgr-field">
                    <label>🏷️ תפקיד במערכת</label>
                    <input type="text" id="adminFieldRole" placeholder="לדוגמה: מעקב הזמנות / מחסן">
                </div>
                <div class="mgr-field">
                    <label>📞 טלפון</label>
                    <input type="text" id="adminFieldPhone" placeholder="לדוגמה: 050-1234567">
                </div>
                <div class="mgr-field">
                    <label>🔑 סיסמה (מינ׳ 6 תווים, אות ומספרים) *</label>
                    <input type="text" id="adminFieldPassword" placeholder="לפחות 6 תווים, אות באנגלית ומספרים">
                </div>
                <div class="mgr-field">
                    <label>סטטוס אישור יוזר מנהל</label>
                    <select id="adminFieldApprovalState">
                        <option value="approved">🟢 מאושר ופעיל לכניסה לממשק מנהל</option>
                        <option value="pending">⏳ ממתין לאישור מנהל ראשי</option>
                        <option value="blocked">🔴 חסום לכניסה</option>
                    </select>
                </div>
            </div>

            <!-- בחירת הרשאות ייעודיות למשתמש המנהל ע"י המנהל הראשי -->
            <div style="margin-top:12px; background:#f8fafc; border:1.5px solid #cbd5e1; border-radius:10px; padding:10px 14px; display:flex; flex-wrap:wrap; gap:18px; align-items:center;">
                <span style="font-weight:bold; color:#002060; font-size:0.9rem;">🔐 הרשאות מיוחדות למשתמש מנהל זה:</span>
                <label style="display:inline-flex; align-items:center; gap:7px; font-size:0.88rem; font-weight:bold; color:#1e293b; cursor:pointer;">
                    <input type="checkbox" id="adminFieldPermProfiles" style="width:17px; height:17px;">
                    <span>📐 הרשאה להוספה ועריכת פרופילים ברשימת הפרופילים</span>
                </label>
                <label style="display:inline-flex; align-items:center; gap:7px; font-size:0.88rem; font-weight:bold; color:#1e293b; cursor:pointer;">
                    <input type="checkbox" id="adminFieldPermDeleteOrders" style="width:17px; height:17px;">
                    <span>🗑️ הרשאה למחיקת הזמנות (בסטטוס "לא טופל")</span>
                </label>
                <span style="font-size:0.8rem; color:#64748b;">(אישור והקמת לקוחות פתוח לכל מנהל מאושר; מחיקת לקוח שמורה למנהל ראשי בלבד)</span>
            </div>

            <div style="display:flex; gap:10px; justify-content:flex-end; margin-top:12px;">
                <button type="button" onclick="resetAdminUserForm()" style="background:#e9ecef; color:#333; border:none; padding:8px 16px; border-radius:8px; font-weight:bold; cursor:pointer;">נקה טופס</button>
                <button type="button" onclick="saveAdminUserFromManager()" style="background:#0f766e; color:#fff; border:none; padding:9px 22px; border-radius:8px; font-weight:bold; cursor:pointer;">💾 שמור משתמש מנהל והרשאות</button>
            </div>
        </div>

        <div id="adminUsersListContainer" class="mgr-items-list" style="margin-bottom:22px;"></div>

        <!-- יומן מעקב פעולות ומחיקות מנהלים מלא -->
        <div style="background:#ffffff; border:2px solid #002060; border-radius:12px; padding:16px 20px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px; padding-bottom:10px; border-bottom:2px solid #e2e8f0;">
                <div>
                    <h3 style="margin:0; color:#002060; font-size:1.08rem;">📜 יומן מעקב פעולות ומחיקות מנהלים (לוג מערכת מלא)</h3>
                    <div style="font-size:0.84rem; color:#475569; margin-top:2px;">תיעוד מלא של כל מחיקת הזמנה (מי מחק, מתי ואיזו הזמנה) וכל שינוי שביצעו משתמשי המנהל במערכת.</div>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                    <input type="text" id="auditLogSearchInput" placeholder="🔍 חפש בלוג לפי שם מנהל, מס׳ הזמנה, לקוח או פעולה..." oninput="renderFullAdminAuditLogTable()" style="min-width:240px; padding:7px 12px; border:1.5px solid #002060; border-radius:8px; font-size:0.88rem;">
                    <select id="auditLogCategorySelect" onchange="activeAdminAuditCategoryFilter=this.value; renderFullAdminAuditLogTable();" style="padding:7px 10px; border:1px solid #cbd5e1; border-radius:8px; font-size:0.86rem; background:#fff; font-weight:bold; color:#002060;">
                        <option value="all">📋 כל הפעולות בלוג</option>
                        <option value="delete">🗑️ מחיקות הזמנות בלבד</option>
                        <option value="warning">⛔ ניסיונות מחיקה שנחסמו</option>
                        <option value="order_status">🔄 שינויי סטטוס ותאריכי אספקה</option>
                        <option value="order_edit">✏️ עריכת הזמנות והערות ספק</option>
                        <option value="customer">👥 אישור ועריכת לקוחות</option>
                        <option value="profile">📐 עריכת פרופילים בקטלוג</option>
                        <option value="admin_user">🛡️ כניסות וניהול משתמשי מנהל</option>
                    </select>
                </div>
            </div>
            <div id="fullAdminAuditLogTableContainer" style="max-height:420px; overflow-y:auto;"></div>
        </div>
    `;
    modalBody.appendChild(adminsTabDiv);

    const chatTabDiv = document.createElement('div');
    chatTabDiv.id = 'mgrTabChat';
    chatTabDiv.style.display = 'none';
    chatTabDiv.innerHTML = `
        <div id="adminChatSplitLayout" class="admin-chat-split-layout">
            <!-- עמודה ימנית: רשימת שיחות עם לקוחות -->
            <div class="admin-chat-sidebar">
                <div style="padding:10px 12px; background:linear-gradient(90deg, #075e54, #128c7e); color:#fff;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                        <span style="font-weight:bold; font-size:0.96rem;">💬 רשימת שיחות לקוחות</span>
                        <button type="button" class="wa-mobile-back-threads-btn" onclick="setAdminChatMobileView('chat')" style="background:rgba(255,255,255,0.22);">💬 חזור לשיחה הפעילה</button>
                    </div>
                    <input type="text" id="adminChatThreadSearch" placeholder="🔍 חפש לקוח או מס׳ הזמנה..." oninput="renderAdminChatSidebar()" style="width:100%; padding:7px 10px; border:none; border-radius:7px; font-size:0.84rem; box-sizing:border-box;">
                </div>
                <div id="adminChatThreadsList" class="admin-chat-threads-list"></div>
            </div>

            <!-- עמודה שמאלית: חלון השיחה הפעילה מול הלקוח בסגנון וואטסאפ (כותרת עליונה אחת בלבד, וכל החלון פנוי לשיחות!) -->
            <div class="admin-chat-main-pane">
                <div id="adminChatActiveHeader" class="wa-single-top-header"></div>

                <!-- אזור היסטוריית ההודעות של הלקוח הנבחר — פנוי כולו לשיחות! -->
                <div id="adminChatMessagesCanvas" class="wa-chat-canvas"></div>

                <!-- סרגל שליחת תגובת טקסט ע"י המנהל -->
                <div class="wa-composer-wrap">
                    <div id="adminChatReplyPreviewBar" style="display:none; background:#ffffff; border-right:4px solid #1d4ed8; border-radius:6px; padding:5px 9px; margin-bottom:6px; font-size:0.78rem; justify-content:space-between; align-items:center;">
                        <span id="adminChatReplyPreviewText"></span>
                        <button type="button" onclick="clearChatReplyTarget('admin')" style="background:transparent; border:none; color:#dc2626; font-weight:bold; cursor:pointer;">✕ בטל</button>
                    </div>

                    <div style="display:flex; gap:8px; align-items:flex-end;">
                        <textarea id="adminChatTextInput" class="klil-chat-ta" rows="1" placeholder="כתוב תגובה ללקוח..." oninput="klilChatAutoGrow(this)" onkeydown="if(event.key==='Enter' &amp;&amp; !event.shiftKey){event.preventDefault(); sendAdminChatMessage();}" style="flex:1; padding:9px 14px; min-width:0; border:1.5px solid #cbd5e1; border-radius:18px; font-size:0.92rem; background:#ffffff; resize:none; overflow-y:hidden; line-height:1.35; font-family:inherit; max-height:140px; box-sizing:border-box;"></textarea>
                        <button type="button" onclick="sendAdminChatMessage()" style="background:#1d4ed8; color:#fff; border:none; padding:9px 18px; border-radius:22px; font-weight:bold; font-size:0.9rem; cursor:pointer; display:inline-flex; align-items:center; gap:5px; white-space:nowrap;">
                            📤 שלח תגובה
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `;
    modalBody.appendChild(chatTabDiv);

    // הוספת סרגל הלוג הקבוע (#globalAdminAuditLogDock) שמופיע בתחתית כל חלון של מנהל!
    const mgrModal = document.querySelector('#profileManagerOverlay > .mgr-modal');
    if (mgrModal && !document.getElementById('globalAdminAuditLogDock')) {
        const dock = document.createElement('div');
        dock.id = 'globalAdminAuditLogDock';
        dock.innerHTML = `
            <div class="audit-dock-header">
                <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                    <span style="font-weight:bold; color:#fbbf24; font-size:0.88rem;">📜 לוג מעקב פעולות ומחיקות מנהלים (פעיל בכל חלונות המנהל):</span>
                    <span id="dockActiveAdminLabel" style="background:#1e293b; color:#38bdf8; padding:2px 9px; border-radius:12px; border:1px solid #0284c7; font-weight:bold;"></span>
                    <span id="dockAuditCountersLabel" style="color:#cbd5e1;"></span>
                </div>
                <div style="display:flex; gap:8px; align-items:center;">
                    <button type="button" onclick="switchMgrTab('admins'); activeAdminAuditCategoryFilter='delete'; const sel=document.getElementById('auditLogCategorySelect'); if(sel) sel.value='delete'; renderFullAdminAuditLogTable();" style="background:#dc2626; color:#fff; border:none; padding:4px 10px; border-radius:6px; font-size:0.78rem; font-weight:bold; cursor:pointer;">🗑️ הצג לוג מחיקות הזמנות</button>
                    <button type="button" onclick="switchMgrTab('admins'); activeAdminAuditCategoryFilter='all'; const sel=document.getElementById('auditLogCategorySelect'); if(sel) sel.value='all'; renderFullAdminAuditLogTable();" style="background:#0284c7; color:#fff; border:none; padding:4px 10px; border-radius:6px; font-size:0.78rem; font-weight:bold; cursor:pointer;">📜 לוג מלא ומשתמשי מנהל</button>
                    <button type="button" onclick="toggleGlobalAdminLogDock()" id="btnToggleGlobalLogDock" style="background:#334155; color:#fff; border:none; padding:4px 9px; border-radius:6px; font-size:0.76rem; cursor:pointer;">↕️ מזער/הרחב</button>
                    <button type="button" onclick="toggleGlobalAdminAuditDockVisibility(false)" style="background:#475569; color:#fff; border:none; padding:4px 9px; border-radius:6px; font-size:0.76rem; cursor:pointer;">✕ הסתר שורת לוג</button>
                </div>
            </div>
            <div id="globalAdminAuditLogList" class="audit-dock-list" style="display:none;"></div>
        `;
        if (modalFooter) {
            mgrModal.insertBefore(dock, modalFooter);
        } else {
            mgrModal.appendChild(dock);
        }
    }

    updatePendingCustomersBadges();
    updatePendingAdminsBadges();
    renderGlobalAdminAuditLogDock();
}

function enhanceAdminLoginModalWithSelfReg() {
    const loginOverlay = document.getElementById('adminLoginModalOverlay');
    if (!loginOverlay || document.getElementById('adminSelfRegBox')) return;
    const modalBody = loginOverlay.querySelector('.mgr-modal-body');
    if (!modalBody) return;

    modalBody.innerHTML = `
        <div id="adminAuthBannerMsg" style="display:none; padding:10px 12px; border-radius:8px; font-size:0.85rem; margin-bottom:10px; line-height:1.4;"></div>

        <div id="adminLoginViewBox" style="display:flex; flex-direction:column; gap:10px;">
            <div style="font-size:0.84rem; color:#475569; background:#f8fafc; padding:8px 10px; border-radius:8px; border:1px solid #e2e8f0;">
                התחבר עם משתמש מנהל מאושר. כל הפעולות והשינויים בחלונות המנהל מתועדים בלוג המערכת.
            </div>
            <input type="text" id="adminUserInput" placeholder="שם משתמש או אימייל מנהל" style="padding:10px; border:1.5px solid #002060; border-radius:8px; font-size:0.95rem;">
            <div style="position:relative; display:flex; align-items:center; width:100%;">
                <input type="password" id="adminPassInput" placeholder="סיסמת מנהל" style="width:100%; padding:10px 10px 10px 44px; border:1.5px solid #002060; border-radius:8px; font-size:0.95rem; box-sizing:border-box;" onkeydown="if(event.key==='Enter') submitAdminLogin()">
                <button type="button" onclick="togglePasswordVisibility('adminPassInput', this)" title="הצג / הסתר סיסמה" style="position:absolute; left:8px; background:transparent; border:none; cursor:pointer; font-size:1.15rem; padding:4px 6px; color:#475569; line-height:1;">👁️</button>
            </div>
            <button type="button" onclick="submitAdminLogin()" style="background:#002060; color:#fff; border:none; padding:11px; border-radius:8px; font-weight:bold; font-size:1rem; cursor:pointer;">🔓 התחבר לממשק מנהל</button>
            <div style="border-top:1px dashed #cbd5e1; padding-top:8px; margin-top:2px; text-align:center;">
                <button type="button" onclick="switchAdminAuthModalMode('register')" style="width:100%; background:#f0fdfa; color:#0f766e; border:1.5px solid #14b8a6; padding:9px; border-radius:8px; font-weight:bold; font-size:0.86rem; cursor:pointer;">
                    🛡️ בניית יוזר מנהל חדש (באישור מנהל ראשי)
                </button>
            </div>
        </div>

        <div id="adminSelfRegBox" style="display:none; flex-direction:column; gap:8px;">
            <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #e2e8f0; padding-bottom:6px;">
                <span style="font-weight:bold; color:#002060; font-size:0.96rem;">🛡️ בניית יוזר מנהל חדש</span>
                <button type="button" onclick="switchAdminAuthModalMode('login')" style="background:#e2e8f0; color:#002060; border:none; padding:4px 10px; border-radius:6px; font-size:0.78rem; font-weight:bold; cursor:pointer;">🔙 חזור לכניסה</button>
            </div>
            <div style="font-size:0.8rem; color:#475569; background:#fffbeb; border:1px solid #fde68a; padding:7px 9px; border-radius:7px;">
                מלא את פרטיך ובחר סיסמה (לפחות 6 תווים, אות באנגלית ומספרים). לאחר אישור המנהל הראשי תוכל להיכנס לחלונות המנהל ולעקוב אחר ההזמנות.
            </div>
            <input type="text" id="regAdminFullName" placeholder="👤 שם מלא של המנהל / העובד *" style="padding:9px 11px; border:1.5px solid #cbd5e1; border-radius:8px;">
            <input type="text" id="regAdminUsername" placeholder="📧 שם משתמש או אימייל לכניסה *" style="padding:9px 11px; border:1.5px solid #cbd5e1; border-radius:8px;">
            <input type="text" id="regAdminRole" placeholder="🏷️ תפקיד (למשל: מעקב הזמנות / מחסן)" style="padding:9px 11px; border:1.5px solid #cbd5e1; border-radius:8px;">
            <input type="tel" id="regAdminPhone" placeholder="📞 מספר טלפון" style="padding:9px 11px; border:1.5px solid #cbd5e1; border-radius:8px;">
            <input type="text" id="regAdminPassword" placeholder="🔑 סיסמה (לפחות 6 תווים, אות באנגלית ומספרים) *" style="padding:9px 11px; border:1.5px solid #cbd5e1; border-radius:8px;">
            <button type="button" onclick="handleAdminUserSelfRegistration()" style="background:#0f766e; color:#fff; border:none; padding:11px; border-radius:8px; font-weight:bold; font-size:0.96rem; cursor:pointer; margin-top:2px;">📤 שלח בקשת יוזר מנהל לאישור</button>
        </div>
    `;
}

function switchAdminAuthModalMode(mode) {
    const loginBox = document.getElementById('adminLoginViewBox');
    const regBox = document.getElementById('adminSelfRegBox');
    const banner = document.getElementById('adminAuthBannerMsg');
    if (banner) banner.style.display = 'none';
    if (loginBox) loginBox.style.display = mode === 'login' ? 'flex' : 'none';
    if (regBox) regBox.style.display = mode === 'register' ? 'flex' : 'none';
}
window.switchAdminAuthModalMode = switchAdminAuthModalMode;

function handleAdminUserSelfRegistration() {
    loadAdminUsersData();
    const fullName = (document.getElementById('regAdminFullName')?.value || '').trim();
    const uName = (document.getElementById('regAdminUsername')?.value || '').trim();
    const role = (document.getElementById('regAdminRole')?.value || 'מנהל מעקב הזמנות').trim();
    const phone = (document.getElementById('regAdminPhone')?.value || '').trim();
    const pass = (document.getElementById('regAdminPassword')?.value || '').trim();

    if (!fullName || !uName || !pass) {
        showToast('נא למלא שם מלא, שם משתמש/אימייל וסיסמה לבניית יוזר מנהל.', 'error');
        return;
    }
    if (!isValidCustomerPassword(pass)) {
        showToast('סיסמת המנהל חייבת להכיל לפחות 6 תווים, לפחות אות אחת באנגלית ולפחות ספרה אחת.', 'error');
        return;
    }
    const existing = adminUsersList.find(a => a.username.toLowerCase() === uName.toLowerCase());
    if (existing) {
        showToast('שם משתמש או אימייל מנהל זה כבר קיים במערכת.', 'error');
        return;
    }

    const newAdmin = {
        id: Date.now(),
        username: uName,
        password: pass,
        fullName: fullName,
        roleTitle: role || 'מנהל מעקב הזמנות',
        phone: phone,
        isMaster: false,
        canManageProfiles: false,
        canDeleteOrders: false,
        approved: false,
        active: true,
        createdAt: new Date().toLocaleDateString('he-IL')
    };
    adminUsersList.unshift(newAdmin);
    saveAdminUsersData();
    recordAdminAuditLog(
        '👤 בקשת הקמת יוזר מנהל חדש',
        `${fullName} (${uName})`,
        `נבנה יוזר מנהל חדש בתפקיד "${newAdmin.roleTitle}" וממתין לאישור מנהל ראשי`,
        'admin_user'
    );
    renderAdminUsersList();

    ['regAdminFullName', 'regAdminUsername', 'regAdminRole', 'regAdminPhone', 'regAdminPassword'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });

    switchAdminAuthModalMode('login');
    const banner = document.getElementById('adminAuthBannerMsg');
    if (banner) {
        banner.style.display = 'block';
        banner.style.background = '#fef3c7';
        banner.style.border = '1.5px solid #f59e0b';
        banner.style.color = '#92400e';
        banner.innerHTML = `⏳ <b>בקשת בניית יוזר המנהל עבור "${escapeXml(fullName)}" נקלטה!</b><br>היוזר ממתין כעת לאישור המנהל הראשי בחלון "🛡️ משתמשי מנהל ולוג מעקב".`;
    }
    showToast('✅ בקשת יוזר מנהל נשלחה וממתינה לאישור המנהל הראשי!', 'success');
}
window.handleAdminUserSelfRegistration = handleAdminUserSelfRegistration;

const origOpenProfileManager = window.openProfileManager;
window.openProfileManager = function(defaultTab = 'orders') {
    if (typeof window.ensureCatalogAndAdminUIReady === 'function') window.ensureCatalogAndAdminUIReady();
    if (typeof window.ensureCatalogAndAdminUIReady === 'function') {
        window.ensureCatalogAndAdminUIReady();
    }
    loadAdminUsersData();
    loadAdminAuditLogData();
    loadChatMessagesData();
    loadCustomersData();
    loadOrdersRepositoryData();
    if (window._klilPendingCatalogEditsRefresh) applySavedProfileEdits(true);
    updatePendingCustomersBadges();
    updatePendingAdminsBadges();
    renderGlobalAdminAuditLogDock();
    const targetTab = (defaultTab === 'list') ? 'orders' : defaultTab;
    if (typeof origOpenProfileManager === 'function') {
        origOpenProfileManager(targetTab);
    }
    if (isAdminAuthenticated && targetTab === 'orders') {
        switchMgrTab('orders');
    }
};

window.submitAdminLogin = async function() {
    if (typeof window.ensureCatalogAndAdminUIReady === 'function') {
        window.ensureCatalogAndAdminUIReady();
    }
    loadAdminUsersData();
    const u = (document.getElementById('adminUserInput')?.value || '').trim();
    const p = (document.getElementById('adminPassInput')?.value || '').trim();
    if (!u || !p) {
        showToast('נא להזין שם משתמש וסיסמת מנהל.', 'error');
        return;
    }

    let matchedAdmin = adminUsersList.find(a =>
        a.username.toLowerCase() === u.toLowerCase() && a.password === p
    );

    if (!matchedAdmin && window.KlilStorage && typeof window.KlilStorage.pullAllFromCloud === 'function') {
        showToast('☁️ מסנכרן משתמשי מנהל מהענן...', 'info');
        await window.KlilStorage.pullAllFromCloud(true);
        loadAdminUsersData();
        matchedAdmin = adminUsersList.find(a =>
            a.username.toLowerCase() === u.toLowerCase() && a.password === p
        );
    }

    if (!matchedAdmin) {
        showToast('פרטי הכניסה של המנהל שגויים.', 'error');
        return;
    }
    if (matchedAdmin.approved === false) {
        const banner = document.getElementById('adminAuthBannerMsg');
        if (banner) {
            banner.style.display = 'block';
            banner.style.background = '#fef3c7';
            banner.style.border = '1.5px solid #f59e0b';
            banner.style.color = '#92400e';
            banner.innerHTML = `⏳ יוזר המנהל <b>"${escapeXml(matchedAdmin.fullName)}"</b> ממתין לאישור מנהל ראשי לפני שיוכל להיכנס למערכת.`;
        }
        showToast('יוזר המנהל שלך ממתין לאישור מנהל ראשי.', 'info');
        return;
    }
    if (matchedAdmin.active === false) {
        showToast('יוזר מנהל זה חסום לכניסה.', 'error');
        return;
    }

    isAdminAuthenticated = true;
    currentLoggedAdminUser = matchedAdmin;
    try { safeSetStorage(STORAGE_KEY_CURRENT_ADMIN_SESSION, JSON.stringify(sanitizeSessionUser(matchedAdmin)), true); } catch (e) {}
    document.body.classList.add('admin-mode');
    document.getElementById('adminLoginModalOverlay').style.display = 'none';
    document.getElementById('profileManagerOverlay').style.display = 'flex';

    loadCustomersData();
    loadOrdersRepositoryData();
    updatePendingCustomersBadges();
    updatePendingAdminsBadges();
    recordAdminAuditLog('🔓 כניסת מנהל למערכת', matchedAdmin.fullName, `התחברות לממשק ניהול ספק (${matchedAdmin.roleTitle || 'מנהל'})`, 'admin_user');
    renderGlobalAdminAuditLogDock();
    switchMgrTab('orders');
    showToast(`התחברת בהצלחה לממשק ניהול ספק (${matchedAdmin.fullName})!`, 'success');
};

const origSwitchMgrTab = window.switchMgrTab;
window.switchMgrTab = function(tab) {
    if (!document.getElementById('mgrTabOrders') && typeof window.ensureCatalogAndAdminUIReady === 'function') {
        window.ensureCatalogAndAdminUIReady();
    }
    const custTab = document.getElementById('mgrTabCustomers');
    const ordTab = document.getElementById('mgrTabOrders');
    const adminsTab = document.getElementById('mgrTabAdmins');
    const chatTab = document.getElementById('mgrTabChat');
    const pricesTab = document.getElementById('mgrTabPrices');
    const custBtn = document.getElementById('mgrTabCustomersBtn');
    const ordBtn = document.getElementById('mgrTabOrdersBtn');
    const adminsBtn = document.getElementById('mgrTabAdminsBtn');
    const chatBtn = document.getElementById('mgrTabChatBtn');
    const pricesBtn = document.getElementById('mgrTabPricesBtn');
    const listTab = document.getElementById('mgrTabList');
    const formTab = document.getElementById('mgrTabForm');
    const listBtn = document.getElementById('mgrTabListBtn');
    const formBtn = document.getElementById('mgrTabFormBtn');

    if (custTab) custTab.style.display = 'none';
    if (ordTab) ordTab.style.display = 'none';
    if (adminsTab) adminsTab.style.display = 'none';
    if (chatTab) chatTab.style.display = 'none';
    if (pricesTab) pricesTab.style.display = 'none';
    if (custBtn) custBtn.classList.remove('active');
    if (ordBtn) ordBtn.classList.remove('active');
    if (adminsBtn) adminsBtn.classList.remove('active');
    if (chatBtn) chatBtn.classList.remove('active');
    if (pricesBtn) pricesBtn.classList.remove('active');
    const hdrPricesBtn = document.getElementById('headerQuickBtnPrices');
    const hdrAdminsBtn = document.getElementById('headerQuickBtnAdmins');
    if (hdrPricesBtn) hdrPricesBtn.classList.remove('active-header-tab');
    if (hdrAdminsBtn) hdrAdminsBtn.classList.remove('active-header-tab');

    document.body.classList.toggle('admin-chat-tab-open', tab === 'chat');
    renderGlobalAdminAuditLogDock();

    if (tab === 'chat') {
        loadChatMessagesData(true);
        if (listTab) listTab.style.display = 'none';
        if (formTab) formTab.style.display = 'none';
        if (listBtn) listBtn.classList.remove('active');
        if (formBtn) formBtn.classList.remove('active');
        if (chatTab) chatTab.style.display = 'flex';
        if (chatBtn) chatBtn.classList.add('active');
        const savedActiveThread = safeGetStorage('klil_golan_active_chat_thread_v1');
        if (savedActiveThread) {
            activeAdminChatThreadUsername = resolveCanonicalCustomerThread(savedActiveThread).username;
        } else if (!activeAdminChatThreadUsername && customersList.length > 0) {
            activeAdminChatThreadUsername = customersList[0].username;
        }
        if (activeAdminChatThreadUsername) {
            markThreadReadByAdmin(activeAdminChatThreadUsername);
        }
        setAdminChatMobileView('chat');
        renderAdminChatFullView();
        startCloudChatRealtimeStream();
        pollCloudChatMessages('12h');
        syncChatMessagesWithSupabase();
        return;
    }

    if (tab === 'prices') {
        loadCustomersData();
        loadPriceAuditLogData();
        if (listTab) listTab.style.display = 'none';
        if (formTab) formTab.style.display = 'none';
        if (listBtn) listBtn.classList.remove('active');
        if (formBtn) formBtn.classList.remove('active');
        if (pricesTab) pricesTab.style.display = 'block';
        if (pricesBtn) pricesBtn.classList.add('active');
        if (hdrPricesBtn) hdrPricesBtn.classList.add('active-header-tab');
        if (typeof renderAdminColorSkusManager === 'function') renderAdminColorSkusManager();
        populateAdminPriceTabCustomerSelect();
        renderAdminPricesControlTable();
        renderPriceControlAuditLogTable();
        syncPricesFromFirebaseControl(true);
        return;
    }
    if (tab === 'admins') {
        loadAdminUsersData();
        loadAdminAuditLogData();
        updatePendingAdminsBadges();
        if (listTab) listTab.style.display = 'none';
        if (formTab) formTab.style.display = 'none';
        if (listBtn) listBtn.classList.remove('active');
        if (formBtn) formBtn.classList.remove('active');
        if (adminsTab) adminsTab.style.display = 'block';
        if (adminsBtn) adminsBtn.classList.add('active');
        if (hdrAdminsBtn) hdrAdminsBtn.classList.add('active-header-tab');
        renderAdminUsersList();
        renderFullAdminAuditLogTable();
        return;
    }
    if (tab === 'customers') {
        loadCustomersData();
        updatePendingCustomersBadges();
        if (listTab) listTab.style.display = 'none';
        if (formTab) formTab.style.display = 'none';
        if (listBtn) listBtn.classList.remove('active');
        if (formBtn) formBtn.classList.remove('active');
        if (custTab) custTab.style.display = 'block';
        if (custBtn) custBtn.classList.add('active');
        renderAdminCustomersList();
        return;
    }
    if (tab === 'orders') {
        loadOrdersRepositoryData();
        updatePendingCustomersBadges();
        if (listTab) listTab.style.display = 'none';
        if (formTab) formTab.style.display = 'none';
        if (listBtn) listBtn.classList.remove('active');
        if (formBtn) formBtn.classList.remove('active');
        if (ordTab) ordTab.style.display = 'flex';
        if (ordBtn) ordBtn.classList.add('active');
        renderAdminOrdersRepository();
        return;
    }
    if (tab === 'form' && !currentAdminCanManageProfiles()) {
        recordAdminAuditLog('⛔ חסימת כניסה להוספת/עריכת פרופיל', 'טופס פרופיל', 'ניסיון כניסה לטופס הוספת/עריכת פרופיל ללא הרשאה נחסם', 'warning');
        showToast('🔒 הוספה או עריכת פרופיל מותרת רק למנהל ראשי או למנהל שקיבל הרשאה לכך מהמנהל הראשי!', 'error');
        tab = 'list';
    }
    const formTabBtn = document.getElementById('mgrTabFormBtn');
    if (formTabBtn) {
        formTabBtn.style.display = 'none';
    }
    applySavedProfileEdits();
    if (typeof origSwitchMgrTab === 'function') {
        origSwitchMgrTab(tab);
    }
};

function toggleGlobalAdminLogDock() {
    globalAdminLogDockCollapsed = !globalAdminLogDockCollapsed;
    const listEl = document.getElementById('globalAdminAuditLogList');
    if (listEl) {
        listEl.style.display = globalAdminLogDockCollapsed ? 'none' : 'block';
    }
}
window.toggleGlobalAdminLogDock = toggleGlobalAdminLogDock;

function toggleGlobalAdminAuditDockVisibility(forceState = null) {
    globalAdminLogDockVisible = (forceState === null) ? !globalAdminLogDockVisible : !!forceState;
    const dock = document.getElementById('globalAdminAuditLogDock');
    const btn = document.getElementById('btnHeaderToggleAuditDock');
    if (dock) {
        dock.style.display = globalAdminLogDockVisible ? 'block' : 'none';
    }
    if (btn) {
        btn.textContent = globalAdminLogDockVisible ? '📜 הסתר שורת לוג' : '📜 הצג שורת לוג';
    }
    if (globalAdminLogDockVisible) {
        renderGlobalAdminAuditLogDock();
    }
}
window.toggleGlobalAdminAuditDockVisibility = toggleGlobalAdminAuditDockVisibility;

function renderGlobalAdminAuditLogDock() {
    const visibleLogs = getVisibleAuditLogsForCurrentAdmin();
    const actorLbl = getActiveAdminActorLabel();
    const isMaster = isCurrentAdminMaster();
    const roleTag = isMaster ? '👑 מנהל ראשי' : '🛡️ משתמש מנהל';

    const headerIdentity = document.getElementById('headerLoggedAdminIdentity');
    if (headerIdentity) {
        // 20.12 (יורם): בכותרת בלי שם המשתמש בסוגריים. ביומן הפעולות הוא נשאר
        const headerName = (currentLoggedAdminUser && currentLoggedAdminUser.fullName) ? currentLoggedAdminUser.fullName : 'יורם - מנהל ראשי';
        headerIdentity.innerHTML = `${roleTag}: ${escapeXml(headerName)}`;
    }
    const dockAdminLbl = document.getElementById('dockActiveAdminLabel');
    if (dockAdminLbl) {
        dockAdminLbl.innerHTML = `${roleTag}: ${escapeXml(actorLbl)}`;
    }
    const delCount = visibleLogs.filter(x => x.category === 'delete').length;
    const countersLbl = document.getElementById('dockAuditCountersLabel');
    if (countersLbl) {
        countersLbl.innerHTML = `🗑️ הזמנות שנמחקו: <b style="color:#f87171;">${delCount}</b> &nbsp;|&nbsp; 📝 פעולות בלוג: <b style="color:#38bdf8;">${visibleLogs.length}</b>`;
    }

    const listEl = document.getElementById('globalAdminAuditLogList');
    if (!listEl) return;

    const recent = visibleLogs.slice(0, 12);
    if (recent.length === 0) {
        listEl.innerHTML = '<div style="color:#94a3b8; padding:4px;">טרם נרשמו פעולות בלוג.</div>';
        return;
    }

    listEl.innerHTML = recent.map(item => {
        let badgeClass = 'audit-badge-info';
        if (item.category === 'delete') badgeClass = 'audit-badge-del';
        else if (item.category === 'warning') badgeClass = 'audit-badge-warn';

        return `
            <div class="audit-dock-row">
                <span style="color:#94a3b8; font-family:monospace; font-size:0.76rem;">🕒 ${escapeXml(item.timestamp)}</span>
                <span style="color:#38bdf8; font-weight:bold;">👤 ${escapeXml(item.adminName)}</span>
                <span class="${badgeClass}">${escapeXml(item.actionTitle)}</span>
                <span style="color:#fbbf24; font-weight:bold;">${escapeXml(item.targetEntity)}</span>
                <span style="color:#e2e8f0;">— ${escapeXml(item.details)}</span>
            </div>
        `;
    }).join('');
}

function resetAdminUserForm() {
    const ids = ['adminUserEditId', 'adminFieldFullName', 'adminFieldUsername', 'adminFieldRole', 'adminFieldPhone', 'adminFieldPassword'];
    ids.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = '';
    });
    const st = document.getElementById('adminFieldApprovalState');
    if (st) st.value = 'approved';
    const pProf = document.getElementById('adminFieldPermProfiles');
    if (pProf) pProf.checked = false;
    const pDelOrd = document.getElementById('adminFieldPermDeleteOrders');
    if (pDelOrd) pDelOrd.checked = false;
    const hdr = document.getElementById('adminUserFormHeader');
    if (hdr) hdr.textContent = '➕ הוספת משתמש מנהל חדש / עריכת הרשאות וסיסמה (למנהל ראשי בלבד)';
}
window.resetAdminUserForm = resetAdminUserForm;

function saveAdminUserFromManager() {
    if (!isCurrentAdminMaster()) {
        showToast('🔒 רק מנהל ראשי רשאי להוסיף או לערוך משתמשי מנהל והרשאות!', 'error');
        return false;
    }
    loadAdminUsersData();
    const editId = document.getElementById('adminUserEditId')?.value || '';
    const fullName = (document.getElementById('adminFieldFullName')?.value || '').trim();
    const uName = (document.getElementById('adminFieldUsername')?.value || '').trim();
    const role = (document.getElementById('adminFieldRole')?.value || 'מנהל מעקב הזמנות').trim();
    const phone = (document.getElementById('adminFieldPhone')?.value || '').trim();
    const pass = (document.getElementById('adminFieldPassword')?.value || '').trim();
    const stateVal = document.getElementById('adminFieldApprovalState')?.value || 'approved';
    const canManageProfiles = !!document.getElementById('adminFieldPermProfiles')?.checked;
    const canDeleteOrders = !!document.getElementById('adminFieldPermDeleteOrders')?.checked;

    if (!fullName || !uName || !pass) {
        showToast('נא למלא שם מלא, שם משתמש/אימייל וסיסמה עבור משתמש המנהל.', 'error');
        return false;
    }
    // 26.12: כלל הסיסמה נבדק רק למשתמש חדש או כשהסיסמה שונתה (כמו בטופס הלקוח)
    const _admOrig = editId ? (adminUsersList.find(a => String(a.id) === String(editId)) || {}).password : null;
    const _admPassChanged = !editId || pass !== String(_admOrig == null ? '' : _admOrig).trim();
    if (_admPassChanged && !isValidCustomerPassword(pass) && uName.toLowerCase() !== ADMIN_USER.toLowerCase() && pass !== ADMIN_PASS) {
        showToast('הסיסמה חייבת להכיל לפחות 6 תווים, לפחות אות אחת באנגלית ולפחות ספרה אחת.', 'error');
        return false;
    }

    const dup = adminUsersList.find(a => String(a.id) !== String(editId) && a.username.toLowerCase() === uName.toLowerCase());
    if (dup) {
        showToast(`שם המשתמש "${uName}" כבר קיים עבור המנהל ${dup.fullName}.`, 'error');
        return false;
    }

    const approved = stateVal !== 'pending';
    const active = stateVal !== 'blocked';

    if (editId) {
        const idx = adminUsersList.findIndex(a => String(a.id) === String(editId));
        if (idx !== -1) {
            const isM = !!adminUsersList[idx].isMaster;
            adminUsersList[idx] = {
                ...adminUsersList[idx],
                fullName,
                username: uName,
                roleTitle: role,
                phone,
                password: pass,
                canManageProfiles: isM ? true : canManageProfiles,
                canDeleteOrders: isM ? true : canDeleteOrders,
                approved,
                active
            };
            recordAdminAuditLog('✏️ עדכון משתמש מנהל והרשאות', `${fullName} (${uName})`, `עודכנו פרטי/הרשאות מנהל (עריכת פרופילים: ${canManageProfiles ? 'מורשה' : 'ללא'}, מחיקת הזמנות: ${canDeleteOrders ? 'מורשה' : 'ללא'})`, 'admin_user');
        }
    } else {
        const newAdm = {
            id: Date.now(),
            fullName,
            username: uName,
            roleTitle: role,
            phone,
            password: pass,
            isMaster: false,
            canManageProfiles,
            canDeleteOrders,
            approved,
            active,
            createdAt: new Date().toLocaleDateString('he-IL')
        };
        adminUsersList.unshift(newAdm);
        recordAdminAuditLog('➕ הוספת משתמש מנהל חדש', `${fullName} (${uName})`, `נוסף משתמש מנהל בתפקיד "${role}" (עריכת פרופילים: ${canManageProfiles ? 'מורשה' : 'ללא'}, מחיקת הזמנות: ${canDeleteOrders ? 'מורשה' : 'ללא'})`, 'admin_user');
    }

    saveAdminUsersData();
    resetAdminUserForm();
    renderAdminUsersList();
    showToast(`✅ משתמש המנהל "${fullName}" והרשאותיו נשמרו בהצלחה!`, 'success');
    return true;
}
window.saveAdminUserFromManager = saveAdminUserFromManager;

function toggleAdminUserPermission(adminId, permKey) {
    if (!isCurrentAdminMaster()) {
        showToast('🔒 רק מנהל ראשי רשאי להעניק או לשלול הרשאות למשתמשי מנהל!', 'error');
        return false;
    }
    loadAdminUsersData();
    const idx = adminUsersList.findIndex(a => String(a.id) === String(adminId));
    if (idx === -1 || adminUsersList[idx].isMaster) return false;
    adminUsersList[idx][permKey] = !adminUsersList[idx][permKey];
    const adm = adminUsersList[idx];
    saveAdminUsersData();
    const permLabel = permKey === 'canManageProfiles' ? 'הוספה ועריכת פרופילים' : 'מחיקת הזמנות (בסטטוס לא טופל)';
    const stateStr = adm[permKey] ? 'הוענקה הרשאה' : 'בוטלה הרשאה';
    recordAdminAuditLog('🔐 שינוי הרשאת מנהל', `${adm.fullName} (${adm.username})`, `${stateStr} ל-${permLabel}`, 'admin_user');
    renderAdminUsersList();
    showToast(`✅ ${stateStr} ל-${permLabel} עבור ${adm.fullName}!`, 'success');
    return true;
}
window.toggleAdminUserPermission = toggleAdminUserPermission;

function approveAdminUserRegistration(adminId) {
    if (!isCurrentAdminMaster()) {
        showToast('🔒 רק מנהל ראשי רשאי לאשר משתמשי מנהל חדשים!', 'error');
        return false;
    }
    loadAdminUsersData();
    const idx = adminUsersList.findIndex(a => String(a.id) === String(adminId));
    if (idx === -1) return false;
    adminUsersList[idx].approved = true;
    adminUsersList[idx].active = true;
    const adm = adminUsersList[idx];
    saveAdminUsersData();
    recordAdminAuditLog('✅ אישור משתמש מנהל', `${adm.fullName} (${adm.username})`, `אושר יוזר מנהל בתפקיד "${adm.roleTitle || 'מנהל'}" לכניסה ומעקב הזמנות`, 'admin_user');
    renderAdminUsersList();
    showToast(`✅ משתמש המנהל "${adm.fullName}" אושר וכעת יכול להיכנס לממשק המנהל!`, 'success');
    return true;
}
window.approveAdminUserRegistration = approveAdminUserRegistration;

function editAdminUserInManager(adminId) {
    if (!isCurrentAdminMaster()) {
        showToast('🔒 רק מנהל ראשי רשאי לערוך משתמשי מנהל אחרים!', 'error');
        return false;
    }
    const a = adminUsersList.find(x => String(x.id) === String(adminId));
    if (!a) return false;
    document.getElementById('adminUserEditId').value = a.id;
    document.getElementById('adminUserFormHeader').textContent = `✏️ עריכת משתמש מנהל והרשאות: ${a.fullName}`;
    document.getElementById('adminFieldFullName').value = a.fullName || '';
    document.getElementById('adminFieldUsername').value = a.username || '';
    document.getElementById('adminFieldRole').value = a.roleTitle || '';
    document.getElementById('adminFieldPhone').value = a.phone || '';
    document.getElementById('adminFieldPassword').value = a.password || '';
    const pProf = document.getElementById('adminFieldPermProfiles');
    if (pProf) pProf.checked = !!a.canManageProfiles;
    const pDelOrd = document.getElementById('adminFieldPermDeleteOrders');
    if (pDelOrd) pDelOrd.checked = !!a.canDeleteOrders;
    if (a.approved === false) document.getElementById('adminFieldApprovalState').value = 'pending';
    else if (a.active === false) document.getElementById('adminFieldApprovalState').value = 'blocked';
    else document.getElementById('adminFieldApprovalState').value = 'approved';
    // הטופס נמצא מעל הרשימה: גוללים אליו כדי שיהיה ברור שהעריכה נפתחה
    try {
        const card = document.getElementById('adminUserMasterFormCard');
        if (card && card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
        const pwEl = document.getElementById('adminFieldPassword');
        if (pwEl) setTimeout(() => { try { pwEl.focus({ preventScroll: true }); pwEl.select(); } catch (e) {} }, 350);
        showToast('✏️ הטופס נפתח למעלה. הסיסמה בשדה "סיסמה": שנה ולחץ "שמור".', 'success');
    } catch (e) {}
    return true;
}
window.editAdminUserInManager = editAdminUserInManager;

function deleteAdminUserInManager(adminId) {
    if (!isCurrentAdminMaster()) {
        showToast('🔒 רק מנהל ראשי רשאי למחוק משתמשי מנהל אחרים!', 'error');
        return false;
    }
    const a = adminUsersList.find(x => String(x.id) === String(adminId));
    if (!a) return false;
    if (a.isMaster) {
        showToast('לא ניתן למחוק את המנהל הראשי של המערכת!', 'error');
        return false;
    }
    adminUsersList = adminUsersList.filter(x => String(x.id) !== String(adminId));
    saveAdminUsersData();
    recordAdminAuditLog('🗑️ מחיקת משתמש מנהל', `${a.fullName} (${a.username})`, `נמחק משתמש המנהל "${a.fullName}"`, 'admin_user');
    renderAdminUsersList();
    showToast(`משתמש המנהל "${a.fullName}" נמחק.`, 'info');
    return true;
}
window.deleteAdminUserInManager = deleteAdminUserInManager;

function renderAdminUsersList() {
    loadAdminUsersData();
    updatePendingAdminsBadges();
    const isMaster = isCurrentAdminMaster();

    // הצגת טופס ניהול מנהלים רק למנהל הראשי; למשתמשי מנהל רגילים מוצגת הודעת צפייה בלבד
    const masterFormCard = document.getElementById('adminUserMasterFormCard');
    const subNotice = document.getElementById('subAdminReadOnlyNoticeBox');
    if (masterFormCard) masterFormCard.style.display = isMaster ? 'block' : 'none';
    if (subNotice) subNotice.style.display = isMaster ? 'none' : 'block';

    const listEl = document.getElementById('adminUsersListContainer');
    if (!listEl) return;
    listEl.innerHTML = '';

    // הפרדה מלאה: משתמשי מנהל לא רואים את המנהל הראשי ברשימת המנהלים! רק את שאר המנהלים.
    const visibleAdmins = isMaster ? adminUsersList : adminUsersList.filter(a => !a.isMaster);

    if (visibleAdmins.length === 0) {
        listEl.innerHTML = '<div style="text-align:center; padding:20px; color:#64748b; background:#fff; border-radius:10px; border:1px dashed #cbd5e1;">אין משתמשי מנהל נוספים להצגה.</div>';
        return;
    }

    visibleAdmins.forEach(a => {
        const isPending = a.approved === false;
        const isBlocked = a.active === false;
        let badge = '<span style="background:#dcfce7; color:#166534; border:1px solid #86efac; padding:3px 9px; border-radius:8px; font-size:0.8rem; font-weight:bold;">🟢 מנהל מאושר ופעיל</span>';
        if (a.isMaster) {
            badge = '<span style="background:#dbeafe; color:#1e40af; border:1px solid #93c5fd; padding:3px 9px; border-radius:8px; font-size:0.8rem; font-weight:bold;">👑 מנהל מערכת ראשי (מוסתר משאר המנהלים)</span>';
        } else if (isPending) {
            badge = '<span style="background:#fef3c7; color:#92400e; border:1.5px solid #f59e0b; padding:4px 10px; border-radius:8px; font-size:0.84rem; font-weight:bold;">⏳ ממתין לאישור מנהל ראשי</span>';
        } else if (isBlocked) {
            badge = '<span style="background:#fee2e2; color:#991b1b; border:1px solid #fca5a5; padding:3px 9px; border-radius:8px; font-size:0.8rem; font-weight:bold;">🔴 חסום</span>';
        }

        const profPermBadge = a.canManageProfiles
            ? '<span style="background:#dcfce7; color:#166534; border:1px solid #86efac; padding:2px 8px; border-radius:6px; font-size:0.78rem; font-weight:bold;">📐 עריכת פרופילים: ✅ מורשה</span>'
            : '<span style="background:#f1f5f9; color:#64748b; border:1px solid #cbd5e1; padding:2px 8px; border-radius:6px; font-size:0.78rem;">📐 עריכת פרופילים: 🔒 ללא הרשאה</span>';

        const delOrdPermBadge = a.canDeleteOrders
            ? '<span style="background:#dcfce7; color:#166534; border:1px solid #86efac; padding:2px 8px; border-radius:6px; font-size:0.78rem; font-weight:bold;">🗑️ מחיקת הזמנות: ✅ מורשה</span>'
            : '<span style="background:#f1f5f9; color:#64748b; border:1px solid #cbd5e1; padding:2px 8px; border-radius:6px; font-size:0.78rem;">🗑️ מחיקת הזמנות: 🔒 ללא הרשאה</span>';

        const passHtml = isMaster
            ? `&nbsp;|&nbsp; 🔑 סיסמה: <b style="background:#fef3c7; color:#92400e; padding:1px 7px; border-radius:5px; border:1px solid #f59e0b;">${escapeXml(a.password)}</b>`
            : '';

        const actionsHtml = isMaster
            ? `
                <div class="mgr-item-actions" style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                    ${!a.isMaster ? `
                        <button type="button" onclick="toggleAdminUserPermission('${a.id}', 'canManageProfiles')" style="background:${a.canManageProfiles ? '#0f766e' : '#e2e8f0'}; color:${a.canManageProfiles ? '#fff' : '#1e293b'}; border:none; padding:6px 10px; border-radius:7px; font-weight:bold; font-size:0.78rem; cursor:pointer;" title="הענק או בטל הרשאה להוספה ועריכת פרופילים">
                            📐 ${a.canManageProfiles ? 'בטל הרשאת פרופילים' : 'הענק הרשאת פרופילים'}
                        </button>
                        <button type="button" onclick="toggleAdminUserPermission('${a.id}', 'canDeleteOrders')" style="background:${a.canDeleteOrders ? '#0f766e' : '#e2e8f0'}; color:${a.canDeleteOrders ? '#fff' : '#1e293b'}; border:none; padding:6px 10px; border-radius:7px; font-weight:bold; font-size:0.78rem; cursor:pointer;" title="הענק או בטל הרשאה למחיקת הזמנות בסטטוס לא טופל">
                            🗑️ ${a.canDeleteOrders ? 'בטל הרשאת מחיקת הזמנות' : 'הענק הרשאת מחיקת הזמנות'}
                        </button>
                    ` : ''}
                    ${isPending ? `<button type="button" onclick="approveAdminUserRegistration('${a.id}')" style="background:#16a34a; color:#fff; border:none; padding:8px 14px; border-radius:8px; font-weight:bold; font-size:0.88rem; cursor:pointer;">✅ אשר יוזר מנהל לכניסה</button>` : ''}
                    <button type="button" class="btn-mgr-edit" onclick="editAdminUserInManager('${a.id}')">✏️ ערוך</button>
                    ${!a.isMaster ? `<button type="button" class="btn-mgr-del" onclick="deleteAdminUserInManager('${a.id}')">🗑️ מחק</button>` : ''}
                </div>
            `
            : `
                <div class="mgr-item-actions">
                    <span style="font-size:0.8rem; color:#64748b; background:#f8fafc; padding:5px 10px; border-radius:6px; border:1px solid #cbd5e1; font-weight:bold;">👁️ צפייה בלבד</span>
                </div>
            `;

        const row = document.createElement('div');
        row.className = 'mgr-item-row' + (isPending ? ' pending-approval-row' : '');
        row.innerHTML = `
            <div class="mgr-item-info" style="flex:1;">
                <div>
                    <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:5px;">
                        <span style="font-weight:bold; color:#002060; font-size:1.05rem;">🛡️ ${escapeXml(a.fullName)}</span>
                        ${badge}
                        <span style="font-size:0.84rem; background:#f1f5f9; color:#334155; padding:2px 8px; border-radius:6px; font-weight:bold;">🏷️ תפקיד: ${escapeXml(a.roleTitle || 'מנהל')}</span>
                    </div>
                    <div style="font-size:0.88rem; color:#1e293b; margin-bottom:5px;">
                        📧 שם משתמש לכניסה: <b style="color:#002060;">${escapeXml(a.username)}</b>
                        &nbsp;|&nbsp; 📞 טלפון: <b>${escapeXml(a.phone || '-')}</b>
                        ${passHtml}
                    </div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                        ${profPermBadge}
                        ${delOrdPermBadge}
                    </div>
                </div>
            </div>
            ${actionsHtml}
        `;
        listEl.appendChild(row);
    });
}

function renderFullAdminAuditLogTable() {
    const visibleLogs = getVisibleAuditLogsForCurrentAdmin();
    const container = document.getElementById('fullAdminAuditLogTableContainer');
    if (!container) return;
    const q = (document.getElementById('auditLogSearchInput')?.value || '').toLowerCase().trim();
    const cat = activeAdminAuditCategoryFilter || 'all';

    const filtered = visibleLogs.filter(item => {
        if (cat !== 'all' && item.category !== cat) return false;
        if (!q) return true;
        return `${item.timestamp} ${item.adminName} ${item.actionTitle} ${item.targetEntity} ${item.details}`.toLowerCase().includes(q);
    });

    if (filtered.length === 0) {
        container.innerHTML = '<div style="text-align:center; padding:24px; color:#64748b; background:#f8fafc; border-radius:8px; border:1px dashed #cbd5e1;">לא נמצאו רשומות בלוג התואמות לסינון הנוכחי.</div>';
        return;
    }

    const rowsHtml = filtered.map((item, idx) => {
        const isDelete = item.category === 'delete';
        const isWarn = item.category === 'warning';
        const rowBg = isDelete ? 'background:#fef2f2;' : (isWarn ? 'background:#fffbeb;' : '');
        return `
            <tr style="border-bottom:1px solid #e2e8f0; ${rowBg}">
                <td style="padding:8px; font-weight:bold; text-align:center;">${idx + 1}</td>
                <td style="padding:8px; font-family:monospace; font-size:0.82rem; white-space:nowrap;">🕒 ${escapeXml(item.timestamp)}</td>
                <td style="padding:8px; font-weight:bold; color:#002060;">👤 ${escapeXml(item.adminName)}</td>
                <td style="padding:8px; font-weight:bold; color:${isDelete ? '#dc2626' : (isWarn ? '#d97706' : '#0f766e')};">${escapeXml(item.actionTitle)}</td>
                <td style="padding:8px; font-weight:bold;">${escapeXml(item.targetEntity)}</td>
                <td style="padding:8px; color:#1e293b;">${escapeXml(item.details)}</td>
            </tr>
        `;
    }).join('');

    container.innerHTML = `
        <table style="width:100%; border-collapse:collapse; font-size:0.86rem; background:#fff; border:1px solid #cbd5e1;">
            <thead>
                <tr style="background:#002060; color:#fff;">
                    <th style="padding:8px; width:45px;">#</th>
                    <th style="padding:8px; width:150px;">מתי בוצע (תאריך ושעה)</th>
                    <th style="padding:8px; width:210px;">מי ביצע (משתמש מנהל)</th>
                    <th style="padding:8px; width:165px;">סוג הפעולה</th>
                    <th style="padding:8px; width:160px;">הזמנה / לקוח / פרופיל</th>
                    <th style="padding:8px;">פירוט מלא של השינוי / המחיקה</th>
                </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
        </table>
    `;
}
window.renderFullAdminAuditLogTable = renderFullAdminAuditLogTable;

function setSupplierCustomerFilter(filterKey) {
    activeSupplierCustomerFilter = filterKey;
    renderAdminCustomersList();
}

// מצב רשימת הלקוחות אצל מנהל: ok / loading (עוד לא נטענה מהשרת) / signin (אין כניסת מנהל בתוקף)
function klilCustomersListState() {
    if (customersList.length) return 'ok';
    const A = window.KlilAuth;
    if (!A || typeof A.hasAdminToken !== 'function') return 'ok';
    if (!A.hasAdminToken()) return 'signin';
    if (typeof A.listReady === 'function' && !A.listReady()) { try { A.refresh(); } catch (e) {} return 'loading'; }
    return 'ok';
}

function renderSupplierCustomersKpiBar() {
    const bar = document.getElementById('supplierCustomersKpiBar');
    if (!bar) return;
    if (klilCustomersListState() !== 'ok') { bar.innerHTML = ''; return; }

    // 26.12 (יורם): לקוח לא פעיל לא מופיע ברשימה הרגילה, רק ב"לקוחות לא פעילים" (או בחיפוש)
    const total = customersList.filter(c => c.active !== false).length;
    const pending = customersList.filter(c => c.approved === false && c.active !== false).length;
    const approved = customersList.filter(c => c.approved !== false && c.active !== false).length;
    const blocked = customersList.filter(c => c.active === false).length;

    const cards = [
        { key: 'all', num: total, label: '📋 כל הלקוחות', color: '#002060' },
        { key: 'pending', num: pending, label: '⏳ ממתינים לאישור הרשמה', color: '#d97706' },
        { key: 'approved', num: approved, label: '🟢 לקוחות מאושרים ופעילים', color: '#16a34a' },
        { key: 'blocked', num: blocked, label: '🔴 לקוחות לא פעילים', color: '#dc2626' }
    ];

    bar.innerHTML = cards.map(c => `
        <div class="supplier-kpi-card ${activeSupplierCustomerFilter === c.key ? 'active' : ''}" onclick="setSupplierCustomerFilter('${c.key}')">
            <div class="supplier-kpi-num">${c.num}</div>
            <div class="supplier-kpi-label">${c.label}</div>
        </div>
    `).join('');
}

function toggleCustomerFormCard(forceOpen) {
    // 26.12 (יורם): "סגור" אחד בתוך הטופס. הכפתור למעלה רק פותח טופס ריק ללקוח חדש, ומוסתר כשהטופס פתוח.
    // סגירה מנקה את הטופס (אחרי שאלה אם יש שינוי שלא נשמר), כדי שלקוח חדש לא יידרס על לקוח שנערך קודם
    const wrap = document.getElementById('custFormCardWrap');
    const btn = document.getElementById('btnToggleCustFormCard');
    if (!wrap) return;
    const isOpen = wrap.style.display !== 'none';
    const shouldOpen = (typeof forceOpen === 'boolean') ? forceOpen : !isOpen;
    if (!shouldOpen) {
        if (isOpen && custFormDirty() && !confirm('יש שינויים בטופס הלקוח שלא נשמרו. לסגור בלי לשמור?')) return;
        resetCustomerForm();
    } else if (typeof forceOpen !== 'boolean') {
        resetCustomerForm(); // פתיחה מהכפתור למעלה: תמיד טופס ריק ללקוח חדש
    }
    wrap.style.display = shouldOpen ? 'block' : 'none';
    if (btn) {
        btn.innerHTML = '➕ הוספת לקוח';
        btn.style.background = '#002060';
        btn.style.display = shouldOpen ? 'none' : '';
    }
    custSaveBtnPaint();
}

let _custFormSnap = null, _custOrigPass = null;
function custFormValues() {
    const ids = ['custFieldBusiness', 'custFieldContactName', 'custFieldCompanyId', 'custFieldPhone', 'custFieldEmail', 'custFieldLocation', 'custFieldUsername', 'custFieldPassword', 'custFieldApprovalState', 'custFieldDivision'];
    const cb = document.getElementById('custFieldAttachBasePriceList');
    return ids.map(id => (document.getElementById(id)?.value || '').trim()).join('\u0001') + '\u0001' + (cb && cb.checked ? '1' : '0');
}
function custFormDirty() {
    const editId = document.getElementById('custEditId')?.value;
    if (!editId) {
        // לקוח חדש: יש מה לשמור כשהשדות החובה מולאו
        const v = id => (document.getElementById(id)?.value || '').trim();
        return !!(v('custFieldBusiness') && (v('custFieldUsername') || v('custFieldPhone')) && v('custFieldPassword'));
    }
    return _custFormSnap != null && custFormValues() !== _custFormSnap;
}
// 26.12 (יורם): כפתור השמירה כחול כשיש שינוי, לבן ונעול כשאין מה לשמור
// 30.12 (יורם): לקוח בלי סיסמה: התראה כתובה בכל כניסה לכרטיס ובכל שינוי בו. מתריעה, לא חוסמת.
// לפני שהרשימה הגיעה מהשרת אין בדפדפן סיסמאות, ולכן עד אז לא מתריעים
// 30.12 (יורם): מספר של חברה: רק ח"פ. כל מספר אחר: ע"מ / ת"ז. לפי המספר עצמו: 9 ספרות שמתחילות ב-5 = תאגיד רשום.
// מספר עוסק של אדם זהה לתעודת הזהות שלו, אז אי אפשר להבדיל ביניהם. בלי מספר: "מספר מזהה"
function klilIdLabel(num) {
    const d = String(num == null ? '' : num).replace(/\D/g, '');
    if (!d) return 'מספר מזהה';
    return /^5\d{8}$/.test(d) ? 'ח"פ' : 'ע"מ / ת"ז';
}
window.klilIdLabel = klilIdLabel;
function custIdLabelPaint() {
    const l = document.getElementById('custFieldCompanyIdLabel'); if (!l) return;
    const t = klilIdLabel(document.getElementById('custFieldCompanyId')?.value) + ' *';
    if (l.textContent !== t) l.textContent = t;
}
function custHasNoPassword(c) {
    if (window.KlilAuth && typeof KlilAuth.listReady === 'function' && !KlilAuth.listReady()) return false;
    return !!c && !String(c.password || '').trim();
}
function custNoPassNotePaint() {
    const n = document.getElementById('custNoPassNote'); if (!n) return;
    const editId = document.getElementById('custEditId')?.value;
    const typed = (document.getElementById('custFieldPassword')?.value || '').trim();
    const c = editId ? customersList.find(x => String(x.id) === String(editId)) : null;
    n.style.display = (c && !typed && custHasNoPassword(c)) ? 'block' : 'none';
}
function custSaveBtnPaint() {
    custIdLabelPaint();
    custNoPassNotePaint();
    const b = document.getElementById('btnCustSaveFromAdmin'); if (!b) return;
    const on = custFormDirty();
    b.disabled = !on;
    b.style.background = on ? '#002060' : '#ffffff';
    b.style.color = on ? '#ffffff' : '#94a3b8';
    b.style.border = on ? '1px solid #001540' : '1.5px solid #cbd5e1';
    b.style.cursor = on ? 'pointer' : 'not-allowed';
    b.title = on ? 'יש שינוי שלא נשמר' : 'אין שינוי לשמור';
    b.classList.toggle('klil-save-on', on);
    b.classList.toggle('klil-save-off', !on);
    if (!document.getElementById('klilSaveBtnCss')) {
        // 26.12: עיצוב "הקלאסי" של מסך הניהול צובע כל כפתור בלבן עם !important, ולכן הצבע שנקבע בקוד לא נראה.
        // כלל לפי מזהה הכפתור גובר עליו: כחול כשיש מה לשמור, לבן עם טקסט אפור כשנעול
        const st = document.createElement('style'); st.id = 'klilSaveBtnCss';
        st.textContent = '#btnCustSaveFromAdmin.klil-save-on,#profileManagerOverlay .mgr-modal-body button#btnCustSaveFromAdmin.klil-save-on{background:#002060!important;background-image:none!important;color:#ffffff!important;border:1px solid #001540!important;cursor:pointer!important;opacity:1!important}'
            + '#btnCustSaveFromAdmin.klil-save-off,#profileManagerOverlay .mgr-modal-body button#btnCustSaveFromAdmin.klil-save-off{background:#ffffff!important;background-image:none!important;color:#94a3b8!important;border:1.5px dashed #cbd5e1!important;cursor:not-allowed!important;opacity:1!important}';
        document.head.appendChild(st);
    }
}
document.addEventListener('input', e => { if (e.target && e.target.closest && e.target.closest('#custFormCardWrap')) custSaveBtnPaint(); }, true);
document.addEventListener('change', e => { if (e.target && e.target.closest && e.target.closest('#custFormCardWrap')) custSaveBtnPaint(); }, true);

function resetCustomerForm() {
    _custFormSnap = null; _custOrigPass = null;
    document.getElementById('custEditId').value = '';
    document.getElementById('custFormHeader').textContent = '➕ הוספת לקוח ידנית / עריכת פרטי לקוח וסיסמה';
    document.getElementById('custFieldBusiness').value = '';
    const cNameEl = document.getElementById('custFieldContactName');
    if (cNameEl) cNameEl.value = '';
    document.getElementById('custFieldCompanyId').value = '';
    document.getElementById('custFieldPhone').value = '';
    document.getElementById('custFieldEmail').value = '';
    document.getElementById('custFieldLocation').value = '';
    document.getElementById('custFieldUsername').value = '';
    document.getElementById('custFieldPassword').value = '';
    document.getElementById('custFieldApprovalState').value = 'approved';
    document.getElementById('custFieldApprovalState').disabled = false;
    const divEl0 = document.getElementById('custFieldDivision');
    if (divEl0) divEl0.value = '';
    const baseCb = document.getElementById('custFieldAttachBasePriceList');
    if (baseCb) {
        baseCb.checked = false;
        if (typeof updateAttachBasePriceListBadge === 'function') updateAttachBasePriceListBadge();
    }
}

// 28.12 (יורם): לקוח חדש באסקור נשאל אם הוא פרגולות, סיסטמות או שניהם. הסימון קובע רק מי מופיע
// בדף בקרת המחירים (פרגולות ושניהם), ולא מגביל מה הלקוח רואה או מזמין
function custDivisionsFromChoice(v) { return v === 'pergola' ? ['pergola'] : v === 'windows' ? ['windows'] : v === 'both' ? ['pergola', 'windows'] : null; }
function custChoiceFromDivisions(d) {
    if (!Array.isArray(d)) return '';
    const p = d.indexOf('pergola') >= 0, w = d.indexOf('windows') >= 0;
    return p && w ? 'both' : p ? 'pergola' : w ? 'windows' : '';
}
// 30.12 (יורם): opts.agent = הסוכן פותח לקוח חדש אחרי "כן". אותו טופס ואותם כללים, רק הסיסמה נשארת למנהל
async function saveCustomerFromAdmin(opts) {
    const byAgent = !!(opts && opts.agent);
    const editId = document.getElementById('custEditId').value;
    const bName = document.getElementById('custFieldBusiness').value.trim();
    const cName = (document.getElementById('custFieldContactName')?.value || '').trim();
    const compId = document.getElementById('custFieldCompanyId').value.trim();
    const phone = normalizePhoneNoHyphen(document.getElementById('custFieldPhone').value.trim());
    const email = document.getElementById('custFieldEmail').value.trim();
    const loc = document.getElementById('custFieldLocation').value.trim();
    let uName = normalizePhoneNoHyphen(document.getElementById('custFieldUsername').value.trim());
    const pass = document.getElementById('custFieldPassword').value.trim();
    const stateVal = document.getElementById('custFieldApprovalState').value;
    const divChoice = document.getElementById('custFieldDivision')?.value || '';
    const divList = custDivisionsFromChoice(divChoice);

    if (!uName && phone) uName = phone;
    if (!editId && !divList) {
        showToast('נא לבחור את תחום הלקוח: פרגולות, סיסטמות או שניהם.', 'error');
        return;
    }

    // 30.12: כרטיס של לקוח קיים בלי סיסמה (כמו אלה שנטענו ב-27.12) נשמר גם בלי סיסמה. היא נשארת ריקה, והוא עדיין לא יכול להיכנס
    const keepNoPass = !pass && (editId ? !String(_custOrigPass == null ? '' : _custOrigPass).trim() : byAgent);
    if (!bName || !uName || (!pass && !keepNoPass)) {
        showToast('נא למלא לפחות שם עסק, שם הלקוח/איש קשר, טלפון/שם משתמש וסיסמה.', 'error');
        return;
    }

    // 26.12 (יורם: "למה הוא נזכר עכשיו?"): כלל הסיסמה נבדק רק ללקוח חדש או כשהסיסמה שונתה
    const passChanged = (!editId && !keepNoPass) || (!!editId && pass !== String(_custOrigPass == null ? '' : _custOrigPass).trim());
    if (passChanged && !isValidCustomerPassword(pass)) {
        showToast('הסיסמה חייבת להכיל לפחות 6 תווים, לפחות אות אחת באנגלית (a-z / A-Z) ולפחות ספרה אחת (0-9).', 'error');
        return;
    }

    const dup = customersList.find(c => String(c.id) !== String(editId) && c.username.toLowerCase() === uName.toLowerCase());
    if (dup) {
        showToast(`שם המשתמש "${uName}" כבר תפוס עבור ${dup.businessName}.`, 'error');
        return;
    }

    const approved = stateVal !== 'pending';
    const active = stateVal !== 'blocked';
    const attachBase = !!document.getElementById('custFieldAttachBasePriceList')?.checked;
    const basePricesObj = attachBase ? getBasePriceListTemplate() : null;

    let savedCust = null;
    if (editId) {
        const idx = customersList.findIndex(c => String(c.id) === String(editId));
        if (idx !== -1) {
            const curPrices = customersList[idx].prices;
            customersList[idx] = {
                ...customersList[idx],
                businessName: bName,
                contactName: cName || bName,
                companyId: compId,
                phone: phone,
                email: email,
                deliveryLocation: loc,
                username: uName,
                password: passChanged ? pass : customersList[idx].password,
                approved: approved,
                active: active,
                prices: (attachBase && !hasAnyDefinedPrice(curPrices)) ? basePricesObj : curPrices,
                priceEffectiveDate: (attachBase && !hasAnyDefinedPrice(curPrices)) ? getTodayDisplayDateStr() : customersList[idx].priceEffectiveDate,
                ...(divList ? { divisions: divList } : {})
            };
            // 30.12: ח.פ. / ת.ז. שמולא יורד מ"פרטים חסרים להשלמה"
            if (compId && Array.isArray(customersList[idx].missingFields)) {
                customersList[idx].missingFields = customersList[idx].missingFields.filter(x => !/^\s*ח\.?פ/.test(String(x)));
            }
            savedCust = customersList[idx];
        }
    } else {
        savedCust = {
            id: Date.now(),
            businessName: bName,
            contactName: cName || bName,
            companyId: compId,
            phone: phone,
            email: email,
            deliveryLocation: loc,
            username: uName,
            password: pass,
            approved: approved,
            active: active,
            prices: basePricesObj || {},
            priceEffectiveDate: basePricesObj ? getTodayDisplayDateStr() : '',
            registeredAt: new Date().toLocaleDateString('he-IL'),
            divisions: divList
        };
        customersList.unshift(savedCust);
    }

    saveCustomersData();
    renderAdminCustomersList();
    // 26.12 (יורם): אחרי שמירה הטופס נשאר פתוח על אותו לקוח עם הערכים השמורים, והכפתור חוזר ללבן
    if (savedCust) editCustomerInAdmin(savedCust.id, true); else resetCustomerForm();
    if (byAgent) return savedCust; // היומן וההודעה נכתבים רק אחרי שהשרת אישר
    recordAdminAuditLog(editId ? '✏️ עדכון פרטי לקוח' : '➕ הקמת לקוח חדש ע"י מנהל', bName, `נשמרו פרטי הלקוח "${bName}" (איש קשר: ${cName || bName}, טלפון: ${phone || uName})`, 'customer');
    if (attachBase && savedCust && hasAnyDefinedPrice(savedCust.prices)) {
        pushAllPricesToFirebaseControl();
    }
    showToast(`✅ פרטי הלקוח "${bName}"${attachBase ? ' ומחירון הבסיס' : ''} נשמרו בהצלחה!${custHasNoPassword(savedCust) ? ' חסרה סיסמה ללקוח.' : ''}`, 'success');
}

async function approveCustomerRegistration(custId) {
    loadCustomersData();
    const idx = customersList.findIndex(c => String(c.id) === String(custId));
    if (idx === -1) return;
    customersList[idx].approved = true;
    customersList[idx].active = true;
    const c = customersList[idx];
    saveCustomersData();
    renderAdminCustomersList();
    recordAdminAuditLog('✅ אישור הרשמת לקוח', c.businessName, `אושר הלקוח "${c.businessName}" (איש קשר: ${c.contactName || '-'}, ${klilIdLabel(c.companyId)}: ${c.companyId || '-'}) לכניסה למערכת`, 'customer');
    showToast(`✅ הלקוח "${c.businessName}" אושר וכעת יכול להיכנס למערכת ולבצע הזמנות!`, 'success');
}

function editCustomerInAdmin(custId, noScroll) {
    const c = customersList.find(x => String(x.id) === String(custId));
    if (!c) return;
    document.getElementById('custEditId').value = c.id;
    document.getElementById('custFormHeader').textContent = `✏️ עריכת פרטי לקוח וסיסמה: ${c.businessName}`;
    document.getElementById('custFieldBusiness').value = c.businessName || '';
    const cNameEl = document.getElementById('custFieldContactName');
    if (cNameEl) cNameEl.value = c.contactName || c.businessName || '';
    document.getElementById('custFieldCompanyId').value = c.companyId || '';
    document.getElementById('custFieldPhone').value = c.phone || '';
    document.getElementById('custFieldEmail').value = c.email || '';
    document.getElementById('custFieldLocation').value = c.deliveryLocation || '';
    document.getElementById('custFieldUsername').value = c.username || '';
    document.getElementById('custFieldPassword').value = c.password || '';
    _custOrigPass = c.password || '';
    const divEl1 = document.getElementById('custFieldDivision');
    if (divEl1) divEl1.value = custChoiceFromDivisions(c.divisions);
    if (c.approved === false) {
        document.getElementById('custFieldApprovalState').value = 'pending';
    } else if (c.active === false) {
        document.getElementById('custFieldApprovalState').value = 'blocked';
    } else {
        document.getElementById('custFieldApprovalState').value = 'approved';
    }
    // 26.12: לא פעיל משנים רק בכפתורים בכרטיס הלקוח (עם סיבה), לא מהטופס
    document.getElementById('custFieldApprovalState').disabled = (c.active === false);
    const baseCb = document.getElementById('custFieldAttachBasePriceList');
    if (baseCb) {
        baseCb.checked = false; // 26.12: הסימון הוא שינוי של המנהל עצמו, לא מסומן מראש
        if (typeof updateAttachBasePriceListBadge === 'function') updateAttachBasePriceListBadge();
    }
    _custFormSnap = custFormValues();
    toggleCustomerFormCard(true);
    const formCard = document.getElementById('custFormHeader');
    if (formCard && !noScroll) formCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

let _pendingDeleteCustomerId = null;

// ===== 26.12 (יורם): לקוח לא פעיל במקום מחיקה =====
function customerOrdersOf(c) {
    const u = String(c && c.username || '').trim().toLowerCase();
    return (typeof ordersRepository !== 'undefined' ? ordersRepository : []).filter(o => o && !o.deleted && !o.deletedAt
        && u && String(o.customerUsername || '').trim().toLowerCase() === u);
}
function customerQuotesOf(c) {
    const u = String(c && c.username || '').trim().toLowerCase();
    let rows = [];
    try { rows = (window.KlilQuotes && window.KlilQuotes._agentRows) ? window.KlilQuotes._agentRows() : []; } catch (e) {}
    return rows.filter(q => q && !q.deleted_at && u && String(q.customer_username || '').trim().toLowerCase() === u);
}
// הזמנה אחרונה שלא בוטלה (לסינון "ללא הזמנות")
function customerLastOrderMs(c) {
    let last = 0;
    customerOrdersOf(c).forEach(o => {
        if (/בוטל/.test(String(o.status || ''))) return;
        const raw = String(o.createdAt || o.created_at || o.orderDate || '');
        const dm = raw.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})/); // תאריך מקומי כמו 26.12.2026
        const t = (dm ? new Date(+dm[3], +dm[2] - 1, +dm[1]).getTime() : Date.parse(raw)) || Number(o.createdAtMs || o.timestamp || 0) || Date.now();
        if (t > last) last = t;
    });
    return last;
}
function customerHasLocalHistory(c) {
    return customerOrdersOf(c).length > 0 || customerQuotesOf(c).length > 0;
}
function klilCustDlg(html, c) {
    let ov = document.getElementById('klilCustActiveDlg');
    if (ov) ov.remove();
    ov = document.createElement('div');
    ov.id = 'klilCustActiveDlg';
    ov.style.cssText = 'position:fixed; inset:0; z-index:1000001; background:rgba(15,23,42,0.6); display:flex; align-items:center; justify-content:center; padding:16px;';
    ov.innerHTML = '<div role="dialog" aria-modal="true" style="background:#fff; border:2px solid #002060; border-radius:12px; width:100%; max-width:480px; direction:rtl; text-align:right; padding:16px 18px; box-shadow:0 18px 44px rgba(0,0,0,0.35);">' + html + '</div>';
    if (c && window.klilNoPassHtml) { const t = ov.querySelector('[role="dialog"] > div'); if (t) t.insertAdjacentHTML('afterend', klilNoPassHtml({ id: c.id })); }
    document.body.appendChild(ov);
    return ov;
}
// 26.12: הרשימה מתרעננת מהשרת כל כמה שניות ומחליפה את האובייקטים, אז בכל שלב מחפשים את הלקוח מחדש
function custByIdNow(id) { return customersList.find(x => String(x.id) === String(id)) || null; }
function applyCustActiveResult(id, active, sc, reason) {
    const cur = custByIdNow(id);
    if (!cur) return null;
    cur.active = active;
    cur.inactiveReason = active ? '' : ((sc && sc.inactiveReason) || reason || '');
    cur.inactiveAt = active ? null : ((sc && sc.inactiveAt) || new Date().toISOString());
    cur.inactiveBy = active ? '' : ((sc && sc.inactiveBy) || '');
    return cur;
}
function closeCustActiveDlg() { const ov = document.getElementById('klilCustActiveDlg'); if (ov) ov.remove(); }
window.closeCustActiveDlg = closeCustActiveDlg;
async function custActiveRpc(c, active, reason) {
    const R = window.KlilAuth && window.KlilAuth.setCustomerActive;
    if (typeof R !== 'function') return { ok: false, reason: 'no_rpc' };
    return await R(c.username, active, reason || '');
}
function custActiveFailMsg(r) {
    const why = r && r.reason;
    if (why === 'forbidden') return '🔒 רק מנהל ראשי יכול לשנות פעיל / לא פעיל.';
    if (why === 'reason_required') return 'נא לכתוב סיבה.';
    if (why === 'not_found') return 'הלקוח לא נמצא בשרת.';
    return 'השינוי לא נשמר בשרת, לא שונה כלום. נסה שוב.';
}
// שלב 1 מתוך 3
function openDeactivateCustomerModal(custId) {
    const c = customersList.find(x => String(x.id) === String(custId));
    if (!c || c.active === false) return;
    if (!currentAdminCanDeleteCustomers()) { showToast('🔒 רק מנהל ראשי יכול להפוך לקוח ללא פעיל.', 'error'); return; }
    const openOrders = customerOrdersOf(c).filter(o => !/סופק|בוטל/.test(String(o.status || '')));
    const openQuotes = customerQuotesOf(c).filter(q => ['טיוטה', 'פתוחה', 'נשלחה'].indexOf(String(q.status || '')) !== -1 && !q.order_number);
    const list = openOrders.map(o => '<li>הזמנה ' + escapeXml(o.orderNumber || o.order_number || '') + ' (' + escapeXml(o.status || '') + ')</li>')
        .concat(openQuotes.map(q => '<li>הצעת מחיר ' + escapeXml(q.quote_number || 'טיוטה') + ' (' + escapeXml(q.status || '') + ')</li>')).join('');
    const ov = klilCustDlg(
        '<div style="font-weight:bold; color:#002060; font-size:1.05rem; margin-bottom:8px;">⚪ הפיכת לקוח ללא פעיל</div>' +
        '<div style="margin-bottom:6px;">כפתור זה הופך את הלקוח ללא פעיל. האם להמשיך?</div>' +
        '<div style="font-weight:bold; background:#f1f5f9; border-radius:6px; padding:6px 10px; margin-bottom:8px;">🏢 ' + escapeXml(c.businessName || '') + '</div>' +
        (list ? '<div style="color:#92400e; background:#fffbeb; border:1px solid #fde68a; border-radius:6px; padding:6px 10px; margin-bottom:8px;">יש ללקוח פריטים פתוחים. הם נשארים וממשיכים כרגיל, אבל אי אפשר לפתוח לו הצעה או הזמנה חדשה עד שיחזור להיות פעיל:<ul style="margin:4px 18px 0 0; padding:0;">' + list + '</ul></div>' : '') +
        '<div style="display:flex; gap:8px; justify-content:flex-start;"><button type="button" class="primary" id="klilDeactNext" style="background:#002060; color:#fff; border:none; padding:8px 18px; border-radius:7px; font-weight:bold; cursor:pointer;">המשך</button>' +
        '<button type="button" onclick="closeCustActiveDlg()" style="background:#fff; color:#002060; border:1px solid #cbd5e1; padding:8px 18px; border-radius:7px; font-weight:bold; cursor:pointer;">ביטול</button></div>', c);
    ov.addEventListener('click', e => { if (e.target === ov) closeCustActiveDlg(); });
    ov.querySelector('#klilDeactNext').onclick = () => deactivateCustomerStep2(c.id);
}
// שלב 2: סיבה חובה. שלב 3: אישור
function deactivateCustomerStep2(custId) {
    const c = customersList.find(x => String(x.id) === String(custId));
    if (!c) return closeCustActiveDlg();
    const ov = klilCustDlg(
        '<div style="font-weight:bold; color:#002060; font-size:1.05rem; margin-bottom:8px;">מה הסיבה?</div>' +
        '<div style="font-size:0.88rem; color:#334155; margin-bottom:6px;">🏢 ' + escapeXml(c.businessName || '') + '</div>' +
        '<textarea id="klilDeactReason" rows="3" style="width:100%; box-sizing:border-box; border:1px solid #94a3b8; border-radius:7px; padding:8px; font-size:0.95rem;" placeholder="לדוגמה: לא קונה מאיתנו יותר"></textarea>' +
        '<div style="display:flex; gap:8px; margin-top:10px;"><button type="button" id="klilDeactOk" disabled style="background:#ffffff; color:#94a3b8; border:1.5px dashed #cbd5e1; padding:8px 18px; border-radius:7px; font-weight:bold; cursor:not-allowed;">אישור</button>' +
        '<button type="button" onclick="closeCustActiveDlg()" style="background:#fff; color:#002060; border:1px solid #cbd5e1; padding:8px 18px; border-radius:7px; font-weight:bold; cursor:pointer;">ביטול</button></div>', c);
    const ta = ov.querySelector('#klilDeactReason'), ok = ov.querySelector('#klilDeactOk');
    const paint = () => {
        const on = ta.value.trim().length >= 2;
        ok.disabled = !on; ok.classList.toggle('primary', on);
        ok.style.cssText = on ? 'background:#002060; color:#fff; border:none; padding:8px 18px; border-radius:7px; font-weight:bold; cursor:pointer;'
            : 'background:#ffffff; color:#94a3b8; border:1.5px dashed #cbd5e1; padding:8px 18px; border-radius:7px; font-weight:bold; cursor:not-allowed;';
    };
    ta.addEventListener('input', paint);
    try { ta.focus(); } catch (e) {}
    ok.onclick = async () => {
        const reason = ta.value.trim();
        if (reason.length < 2) return;
        const now = custByIdNow(c.id);
        if (now && now.active === false) { closeCustActiveDlg(); renderAdminCustomersList(); showToast(`הלקוח "${c.businessName}" כבר לא פעיל.`, 'info'); return; }
        ok.disabled = true; ok.textContent = 'שומר...';
        const r = await custActiveRpc(c, false, reason);
        if (!r || r.ok !== true) { ok.disabled = false; ok.textContent = 'אישור'; showToast(custActiveFailMsg(r), 'error'); return; }
        applyCustActiveResult(c.id, false, r.customer || {}, reason);
        closeCustActiveDlg();
        recordAdminAuditLog('⚪ לקוח הפך ללא פעיל', c.businessName, `הלקוח "${c.businessName}" הפך ללא פעיל. סיבה: ${reason}`);
        saveCustomersData();
        renderAdminCustomersList();
        showToast(`הלקוח "${c.businessName}" לא פעיל עכשיו. הוא ב"לקוחות לא פעילים".`, 'info');
    };
}
async function reactivateCustomerInAdmin(custId) {
    const c = customersList.find(x => String(x.id) === String(custId));
    if (!c || c.active !== false) return;
    if (!currentAdminCanDeleteCustomers()) { showToast('🔒 רק מנהל ראשי יכול להפוך לקוח לפעיל.', 'error'); return; }
    if (!confirm(`להפוך את "${c.businessName}" לפעיל? הוא יוכל להיכנס לאתר ולקבל הצעות והזמנות חדשות.`)) return;
    const r = await custActiveRpc(c, true, '');
    if (!r || r.ok !== true) { showToast(custActiveFailMsg(r), 'error'); return; }
    applyCustActiveResult(c.id, true, null, '');
    recordAdminAuditLog('✅ לקוח הפך לפעיל', c.businessName, `הלקוח "${c.businessName}" הפך לפעיל.`);
    saveCustomersData();
    renderAdminCustomersList();
    showToast(`הלקוח "${c.businessName}" פעיל שוב.`, 'success');
}
// מחיקה רק מ"לקוחות לא פעילים" ורק ללקוח בלי היסטוריה. האישור האחד (עם שם הלקוח) הוא אישור המחיקה הכללי של האתר
async function deleteInactiveCustomerInAdmin(custId) {
    const c = customersList.find(x => String(x.id) === String(custId));
    if (!c || c.active !== false) return;
    if (!currentAdminCanDeleteCustomers()) { showToast('🔒 מחיקת לקוח שמורה למנהל ראשי בלבד.', 'error'); return; }
    if (customerHasLocalHistory(c)) { showToast('אי אפשר למחוק לקוח שיש לו הזמנות או הצעות מחיר. אפשר רק להשאיר אותו לא פעיל.', 'error'); return; }
    const D = window.KlilAuth && window.KlilAuth.deleteCustomerNow;
    if (typeof D !== 'function') { showToast('המחיקה לא זמינה כרגע, לא נמחק כלום.', 'error'); return; }
    const r = await D(c.username);
    if (!r || r.ok !== true) { showToast(r && r.reason === 'forbidden' ? '🔒 מחיקת לקוח שמורה למנהל ראשי בלבד.' : 'המחיקה לא בוצעה בשרת, לא נמחק כלום.', 'error'); return; }
    if (!(Number(r.deleted) > 0)) { showToast('אי אפשר למחוק לקוח שהיו לו הזמנות, הצעות מחיר או הודעות צ\'אט, גם אם הן נמחקו. אפשר רק להשאיר אותו לא פעיל.', 'error'); return; }
    customersList = customersList.filter(x => String(x.id) !== String(custId));
    recordAdminAuditLog('🗑️ מחיקת לקוח', c.businessName, `נמחק הלקוח "${c.businessName}" (לא פעיל, בלי היסטוריה).`);
    saveCustomersData();
    renderAdminCustomersList();
    showToast(`הלקוח "${c.businessName}" נמחק.`, 'info');
}
window.openDeactivateCustomerModal = openDeactivateCustomerModal;

// ===== 27.12 (יורם): הקפאת לקוח שחייב כסף =====
// אף פעם לא בלחיצה אחת: הקפא -> סיבה (חובה) -> אישור. ביטול הקפאה באותה דרך. שתי הסיבות נשמרות ביומן הלקוח בשרת
function custFreezeFailMsg(r) {
    const why = r && r.reason;
    if (why === 'forbidden') return 'רק מנהל ראשי יכול להקפיא או לבטל הקפאה.';
    if (why === 'reason_required') return 'נא לכתוב סיבה.';
    if (why === 'not_found') return 'הלקוח לא נמצא בשרת.';
    return 'השינוי לא נשמר בשרת, לא שונה כלום. נסה שוב.';
}
function applyCustFrozenResult(id, frozen, sc, reason) {
    const cur = custByIdNow(id);
    if (!cur) return null;
    cur.frozen = !!frozen;
    cur.frozenReason = frozen ? ((sc && sc.frozenReason) || reason || '') : '';
    cur.frozenAt = frozen ? ((sc && sc.frozenAt) || new Date().toISOString()) : null;
    cur.frozenBy = frozen ? ((sc && sc.frozenBy) || '') : '';
    return cur;
}
function openFreezeCustomerModal(custId) {
    const c = custByIdNow(custId);
    if (!c || c.active === false) return;
    if (!currentAdminCanDeleteCustomers()) { showToast('רק מנהל ראשי יכול להקפיא או לבטל הקפאה.', 'error'); return; }
    const freeze = !c.frozen;
    const openOrders = customerOrdersOf(c).filter(o => !/סופק|בוטל/.test(String(o.status || '')));
    const ov = klilCustDlg(
        '<div style="font-weight:bold; color:#002060; font-size:1.05rem; margin-bottom:8px;">' + (freeze ? 'הקפאת לקוח' : 'ביטול הקפאה') + '</div>' +
        '<div style="font-weight:bold; background:#f1f5f9; border-radius:6px; padding:6px 10px; margin-bottom:8px;">' + escapeXml(c.businessName || '') + '</div>' +
        (freeze
            ? '<div style="margin-bottom:8px;">בזמן ההקפאה אי אפשר לפתוח ללקוח הצעה או הזמנה חדשה, ואי אפשר לטפל בהזמנות שלו (סטטוס, צביעה, אספקה). צפייה, הדפסה וצ\'אט נשארים. אפשר לשחרר הזמנה אחת מתוך ההזמנה.' +
              (openOrders.length ? ' יש לו ' + openOrders.length + ' הזמנות פתוחות.' : '') + '</div>'
            : '<div style="margin-bottom:8px;">הלקוח מוקפא' + (c.frozenReason ? '. סיבה: <b>' + escapeXml(c.frozenReason) + '</b>' : '') + '. ביטול ההקפאה מחזיר את כל הפעולות.</div>') +
        '<div style="display:flex; gap:8px;"><button type="button" class="primary" id="klilFrzNext" style="background:#002060; color:#fff; border:none; padding:8px 18px; border-radius:7px; font-weight:bold; cursor:pointer;">המשך</button>' +
        '<button type="button" onclick="closeCustActiveDlg()" style="background:#fff; color:#002060; border:1px solid #cbd5e1; padding:8px 18px; border-radius:7px; font-weight:bold; cursor:pointer;">ביטול</button></div>', c);
    ov.addEventListener('click', e => { if (e.target === ov) closeCustActiveDlg(); });
    ov.querySelector('#klilFrzNext').onclick = () => freezeCustomerStep2(c.id, freeze);
}
function freezeCustomerStep2(custId, freeze) {
    const c = custByIdNow(custId);
    if (!c) return closeCustActiveDlg();
    const ov = klilCustDlg(
        '<div style="font-weight:bold; color:#002060; font-size:1.05rem; margin-bottom:8px;">' + (freeze ? 'למה להקפיא?' : 'למה לבטל את ההקפאה?') + '</div>' +
        '<div style="font-size:0.88rem; color:#334155; margin-bottom:6px;">' + escapeXml(c.businessName || '') + '</div>' +
        '<textarea id="klilFrzReason" rows="3" style="width:100%; box-sizing:border-box; border:1px solid #94a3b8; border-radius:7px; padding:8px; font-size:0.95rem;" placeholder="' + (freeze ? 'לדוגמה: חוב פתוח על חשבונית' : 'לדוגמה: החוב שולם') + '"></textarea>' +
        '<div style="font-size:0.8rem; color:#64748b; margin-top:4px;">הסיבה נשמרת ביומן הלקוח. הלקוח לא רואה אותה.</div>' +
        '<div style="display:flex; gap:8px; margin-top:10px;"><button type="button" id="klilFrzOk" disabled style="background:#ffffff; color:#94a3b8; border:1.5px dashed #cbd5e1; padding:8px 18px; border-radius:7px; font-weight:bold; cursor:not-allowed;">' + (freeze ? 'אשר הקפאה' : 'אשר ביטול הקפאה') + '</button>' +
        '<button type="button" onclick="closeCustActiveDlg()" style="background:#fff; color:#002060; border:1px solid #cbd5e1; padding:8px 18px; border-radius:7px; font-weight:bold; cursor:pointer;">ביטול</button></div>', c);
    const ta = ov.querySelector('#klilFrzReason'), ok = ov.querySelector('#klilFrzOk');
    const okLabel = ok.textContent;
    ta.addEventListener('input', () => {
        const on = ta.value.trim().length >= 2;
        ok.disabled = !on; ok.classList.toggle('primary', on);
        ok.style.cssText = on ? 'background:#002060; color:#fff; border:none; padding:8px 18px; border-radius:7px; font-weight:bold; cursor:pointer;'
            : 'background:#ffffff; color:#94a3b8; border:1.5px dashed #cbd5e1; padding:8px 18px; border-radius:7px; font-weight:bold; cursor:not-allowed;';
    });
    try { ta.focus(); } catch (e) {}
    ok.onclick = async () => {
        const reason = ta.value.trim();
        if (reason.length < 2) return;
        const now = custByIdNow(c.id);
        if (now && !!now.frozen === freeze) { closeCustActiveDlg(); renderAdminCustomersList(); return; }
        const R = window.KlilAuth && window.KlilAuth.setCustomerFrozen;
        if (typeof R !== 'function') { showToast('ההקפאה לא זמינה כרגע, לא שונה כלום.', 'error'); return; }
        ok.disabled = true; ok.textContent = 'שומר...';
        const r = await R(c.username, freeze, reason);
        if (!r || r.ok !== true) { ok.disabled = false; ok.textContent = okLabel; showToast(custFreezeFailMsg(r), 'error'); return; }
        applyCustFrozenResult(c.id, freeze, r.customer || {}, reason);
        closeCustActiveDlg();
        recordAdminAuditLog(freeze ? 'לקוח הוקפא' : 'בוטלה הקפאת לקוח', c.businessName, `${freeze ? 'הלקוח הוקפא' : 'ההקפאה בוטלה'}: "${c.businessName}". סיבה: ${reason}`);
        window._klilFrozenReleases = null;
        renderAdminCustomersList();
        try { if (typeof renderAdminOrdersRepository === 'function') renderAdminOrdersRepository(); } catch (e) {}
        showToast(freeze ? `הלקוח "${c.businessName}" מוקפא.` : `ההקפאה של "${c.businessName}" בוטלה.`, 'info');
    };
}
window.openFreezeCustomerModal = openFreezeCustomerModal;

// הזמנה של לקוח מוקפא: חסומה, אלא אם שוחררה בהקפאה הנוכחית. השחרורים נטענים מהשרת
function klilCustomerOfOrder(o) {
    const u = String((o && (o.customerUsername || o.customer_username)) || '').trim().toLowerCase();
    return (customersList || []).find(c => String(c.username || '').trim().toLowerCase() === u) || null;
}
function klilOrderRelease(o) {
    const rel = window._klilFrozenReleases;
    return (Array.isArray(rel) && o) ? (rel.find(r => r && r.order === o.orderNumber) || null) : null;
}
function klilOrderFrozenState(o) {
    const c = klilCustomerOfOrder(o);
    if (!c || !c.frozen) return '';
    return klilOrderRelease(o) ? 'released' : 'frozen';
}
async function klilLoadFrozenReleases(force) {
    if (!isAdminAuthenticated || !window.KlilAuth || typeof window.KlilAuth.frozenReleases !== 'function') return;
    if (!(customersList || []).some(c => c && c.frozen)) { window._klilFrozenReleases = []; return; }
    if (!force && Array.isArray(window._klilFrozenReleases)) return;
    if (window._klilFrozenReleasesLoading) return;
    window._klilFrozenReleasesLoading = true;
    try {
        const r = await window.KlilAuth.frozenReleases();
        if (r && r.ok === true) {
            const before = JSON.stringify(window._klilFrozenReleases || null);
            window._klilFrozenReleases = Array.isArray(r.releases) ? r.releases : [];
            if (JSON.stringify(window._klilFrozenReleases) !== before) { try { renderAdminOrdersRepository(); } catch (e) {} }
        }
    } finally { window._klilFrozenReleasesLoading = false; }
}
function openReleaseFrozenOrderModal(orderNumber) {
    const o = (ordersRepository || []).find(x => x.orderNumber === orderNumber);
    if (!o) return;
    if (!currentAdminCanDeleteCustomers()) { showToast('רק מנהל ראשי יכול לשחרר הזמנה של לקוח מוקפא.', 'error'); return; }
    const c = klilCustomerOfOrder(o);
    const ov = klilCustDlg(
        '<div style="font-weight:bold; color:#002060; font-size:1.05rem; margin-bottom:8px;">שחרור הזמנה של לקוח מוקפא</div>' +
        '<div style="font-weight:bold; background:#f1f5f9; border-radius:6px; padding:6px 10px; margin-bottom:8px;">הזמנה ' + escapeXml(o.orderNumber) + (c ? ' · ' + escapeXml(c.businessName || '') : '') + '</div>' +
        '<div style="margin-bottom:6px;">רק ההזמנה הזאת תמשיך בטיפול. הלקוח נשאר מוקפא.</div>' +
        '<textarea id="klilRelReason" rows="3" style="width:100%; box-sizing:border-box; border:1px solid #94a3b8; border-radius:7px; padding:8px; font-size:0.95rem;" placeholder="למה לשחרר? לדוגמה: ההזמנה הזאת שולמה מראש"></textarea>' +
        '<div style="display:flex; gap:8px; margin-top:10px;"><button type="button" id="klilRelOk" disabled style="background:#ffffff; color:#94a3b8; border:1.5px dashed #cbd5e1; padding:8px 18px; border-radius:7px; font-weight:bold; cursor:not-allowed;">אשר שחרור</button>' +
        '<button type="button" onclick="closeCustActiveDlg()" style="background:#fff; color:#002060; border:1px solid #cbd5e1; padding:8px 18px; border-radius:7px; font-weight:bold; cursor:pointer;">ביטול</button></div>', c);
    ov.addEventListener('click', e => { if (e.target === ov) closeCustActiveDlg(); });
    const ta = ov.querySelector('#klilRelReason'), ok = ov.querySelector('#klilRelOk');
    ta.addEventListener('input', () => {
        const on = ta.value.trim().length >= 2;
        ok.disabled = !on;
        ok.style.cssText = on ? 'background:#002060; color:#fff; border:none; padding:8px 18px; border-radius:7px; font-weight:bold; cursor:pointer;'
            : 'background:#ffffff; color:#94a3b8; border:1.5px dashed #cbd5e1; padding:8px 18px; border-radius:7px; font-weight:bold; cursor:not-allowed;';
    });
    try { ta.focus(); } catch (e) {}
    ok.onclick = async () => {
        const reason = ta.value.trim();
        if (reason.length < 2) return;
        const R = window.KlilAuth && window.KlilAuth.releaseFrozenOrder;
        if (typeof R !== 'function') { showToast('השחרור לא זמין כרגע, לא שונה כלום.', 'error'); return; }
        ok.disabled = true; ok.textContent = 'שומר...';
        const r = await R(o.orderNumber, reason);
        if (!r || r.ok !== true) {
            ok.disabled = false; ok.textContent = 'אשר שחרור';
            showToast(r && r.reason === 'not_frozen' ? 'הלקוח כבר לא מוקפא.' : custFreezeFailMsg(r), 'error');
            return;
        }
        closeCustActiveDlg();
        recordAdminAuditLog('שחרור הזמנה של לקוח מוקפא', o.orderNumber, `הזמנה ${o.orderNumber} שוחררה. סיבה: ${reason}`);
        await klilLoadFrozenReleases(true);
        try { renderAdminOrdersRepository(); } catch (e) {}
        showToast(`הזמנה ${o.orderNumber} שוחררה. הלקוח נשאר מוקפא.`, 'info');
    };
}
window.openReleaseFrozenOrderModal = openReleaseFrozenOrderModal;
window.reactivateCustomerInAdmin = reactivateCustomerInAdmin;
window.deleteInactiveCustomerInAdmin = deleteInactiveCustomerInAdmin;

function deleteCustomerInAdmin(custId) {
    const c = customersList.find(x => String(x.id) === String(custId));
    if (!c) return false;
    if (!currentAdminCanDeleteCustomers()) {
        recordAdminAuditLog('⛔ חסימת ניסיון מחיקת לקוח', c.businessName, `נחסם ניסיון למחוק את הלקוח "${c.businessName}" — משתמש מנהל רשאי להקים, לערוך ולאשר לקוחות אך לא למחוק`, 'warning');
        showToast('🔒 לא ניתן למחוק לקוח! משתמש מנהל רשאי להקים, לערוך ולאשר לקוחות, אך מחיקת לקוח שמורה למנהל ראשי בלבד.', 'error');
        return false;
    }

    _pendingDeleteCustomerId = c.id;
    let ov = document.getElementById('confirmDeleteCustomerModalOverlay');
    if (!ov) {
        ov = document.createElement('div');
        ov.id = 'confirmDeleteCustomerModalOverlay';
        ov.style.cssText = 'position:fixed; inset:0; z-index:999999; background:rgba(15,23,42,0.72); display:flex; align-items:center; justify-content:center; padding:16px;';
        document.body.appendChild(ov);
    }
    ov.innerHTML = `
        <div style="background:#ffffff; border:2.5px solid #dc2626; border-radius:14px; width:100%; max-width:480px; box-shadow:0 20px 50px rgba(0,0,0,0.4); direction:rtl; overflow:hidden;">
            <div style="background:#dc2626; color:#fff; padding:14px 18px; display:flex; justify-content:space-between; align-items:center;">
                <span style="font-weight:bold; font-size:1.05rem;">⚠️ אישור כפול (Double Check) למחיקת לקוח</span>
                <button type="button" onclick="closeDeleteCustomerConfirmModal()" style="background:transparent; color:#fff; border:none; font-size:1.2rem; cursor:pointer;">✕</button>
            </div>
            <div style="padding:18px;">
                <div style="background:#fef2f2; border:1.5px solid #fca5a5; border-radius:10px; padding:12px 14px; margin-bottom:14px; color:#991b1b; font-size:0.92rem; line-height:1.5;">
                    <b>האם אתה בטוח שברצונך למחוק לקוח זה?</b><br>
                    פעולה זו עלולה למחוק לקוח קיים, היסטוריה ומחירון פעיל לצמיתות!
                </div>
                <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:9px; padding:10px 14px; margin-bottom:14px; font-size:0.88rem; color:#1e293b; line-height:1.6;">
                    <div>🏢 <b>שם העסק:</b> ${escapeXml(c.businessName || '')}</div>
                    <div>👤 <b>איש קשר:</b> ${escapeXml(c.contactName || '-')}</div>
                    <div>📞 <b>טלפון / משתמש:</b> ${escapeXml(c.phone || c.username || '-')}</div>
                    ${c.accountKey ? `<div>🔑 <b>מפתח לקוח:</b> ${escapeXml(c.accountKey)}</div>` : ''}
                </div>
                <label style="display:flex; align-items:center; gap:9px; background:#fffbeb; border:1.5px solid #f59e0b; border-radius:9px; padding:10px 12px; cursor:pointer; font-weight:bold; font-size:0.88rem; color:#92400e;">
                    <input type="checkbox" id="confirmDeleteCustomerCheckbox" onchange="document.getElementById('btnConfirmExecuteDeleteCust').disabled = !this.checked; document.getElementById('btnConfirmExecuteDeleteCust').style.opacity = this.checked ? '1' : '0.45'; document.getElementById('btnConfirmExecuteDeleteCust').style.cursor = this.checked ? 'pointer' : 'not-allowed';" style="width:18px; height:18px;">
                    <span>אני מאשר שברצוני למחוק את הלקוח "${escapeXml(c.businessName || '')}" לצמיתות</span>
                </label>
            </div>
            <div style="padding:12px 18px; background:#f1f5f9; border-top:1px solid #cbd5e1; display:flex; justify-content:space-between; gap:10px;">
                <button type="button" onclick="closeDeleteCustomerConfirmModal()" style="flex:1; background:#475569; color:#fff; border:none; padding:10px 14px; border-radius:8px; font-weight:bold; cursor:pointer; font-size:0.92rem;">ביטול — השאר לקוח</button>
                <button type="button" id="btnConfirmExecuteDeleteCust" disabled onclick="confirmExecuteDeleteCustomer()" style="flex:1; background:#dc2626; color:#fff; border:none; padding:10px 14px; border-radius:8px; font-weight:bold; cursor:not-allowed; opacity:0.45; font-size:0.92rem;">🗑️ כן, מחק לקוח לצמיתות</button>
            </div>
        </div>
    `;
    ov.style.display = 'flex';
    return false;
}
window.deleteCustomerInAdmin = deleteCustomerInAdmin;

function closeDeleteCustomerConfirmModal() {
    _pendingDeleteCustomerId = null;
    const ov = document.getElementById('confirmDeleteCustomerModalOverlay');
    if (ov) ov.style.display = 'none';
}
window.closeDeleteCustomerConfirmModal = closeDeleteCustomerConfirmModal;

function confirmExecuteDeleteCustomer() {
    const cb = document.getElementById('confirmDeleteCustomerCheckbox');
    if (!cb || !cb.checked || _pendingDeleteCustomerId === null) {
        showToast('נא לסמן את תיבת האישור הכפול לפני מחיקת הלקוח.', 'error');
        return false;
    }
    const custId = _pendingDeleteCustomerId;
    const c = customersList.find(x => String(x.id) === String(custId));
    closeDeleteCustomerConfirmModal();
    if (!c) return false;
    if (!currentAdminCanDeleteCustomers()) {
        recordAdminAuditLog('⛔ חסימת ניסיון מחיקת לקוח', c.businessName, `נחסם ניסיון למחוק את הלקוח "${c.businessName}"`, 'warning');
        showToast('🔒 מחיקת לקוח שמורה למנהל ראשי בלבד.', 'error');
        return false;
    }
    try {
        let deletedKeys = [];
        const rawDel = safeGetStorage("klil_golan_deleted_customers_v1");
        if (rawDel) deletedKeys = JSON.parse(rawDel) || [];
        deletedKeys.push({ id: c.id, accountKey: c.accountKey || "", businessName: c.businessName || "", username: c.username || "" });
        safeSetStorage("klil_golan_deleted_customers_v1", JSON.stringify(deletedKeys));
    } catch (e) {}
    customersList = customersList.filter(x => String(x.id) !== String(custId));
    saveCustomersData();
    recordAdminAuditLog('🗑️ מחיקת לקוח', c.businessName, `נמחק הלקוח "${c.businessName}" (משתמש: ${c.username}) לאחר אישור כפול`, 'customer');
    renderAdminCustomersList();
    if (typeof renderAdminPricesControlTable === 'function') renderAdminPricesControlTable();
    showToast(`הלקוח "${c.businessName}" נמחק.`, 'info');
    return true;
}
window.confirmExecuteDeleteCustomer = confirmExecuteDeleteCustomer;

function renderAdminCustomersList() {
    renderSupplierCustomersKpiBar();
    updatePendingCustomersBadges();
    const listEl = document.getElementById('adminCustomersListContainer');
    if (!listEl) return;
    const q = (document.getElementById('custSearchInput')?.value || '').toLowerCase().trim();
    listEl.innerHTML = '';
    // 26.12 (יורם: "למה לקוחות עומד על אפס?"): רשימה ריקה כי הכניסה כמנהל הסתיימה או שהרשימה עוד לא נטענה - לא מציגים "0 לקוחות"
    const custListState = klilCustomersListState();
    if (custListState !== 'ok') {
        listEl.innerHTML = custListState === 'signin'
            ? '<div style="text-align:center; padding:22px; background:#fff7ed; border:1px solid #fdba74; border-radius:10px; color:#9a3412; font-weight:bold;">הכניסה כמנהל הסתיימה, ולכן רשימת הלקוחות לא מוצגת. צריך להתחבר מחדש.<div style="margin-top:10px;"><button type="button" class="btn-mgr-edit" style="background:#002060;" onclick="handleCustomerLogout()">כניסה מחדש</button></div></div>'
            : '<div style="text-align:center; padding:22px; color:#334155; font-weight:bold;">טוען את רשימת הלקוחות מהשרת...</div>';
        return;
    }

    const sortedCusts = [...customersList].sort((a, b) => {
        if (a.approved === false && b.approved !== false) return -1;
        if (a.approved !== false && b.approved === false) return 1;
        return 0;
    });

    const noOrdMonths = Number(document.getElementById('custNoOrdersFilter')?.value || 0);
    const noOrdCut = noOrdMonths ? (() => { const d = new Date(); d.setMonth(d.getMonth() - noOrdMonths); return d.getTime(); })() : 0;
    const filtered = sortedCusts.filter(c => {
        if (activeSupplierCustomerFilter === 'pending' && c.approved !== false) return false;
        if (activeSupplierCustomerFilter === 'approved' && (c.approved === false || c.active === false)) return false;
        if (activeSupplierCustomerFilter === 'blocked' && c.active !== false) return false;
        // 26.12 (יורם): לקוח לא פעיל לא ברשימה הרגילה; בחיפוש הוא כן מופיע, מסומן
        if (activeSupplierCustomerFilter !== 'blocked' && c.active === false && !q) return false;
        if (noOrdCut) { const last = customerLastOrderMs(c); if (last && last >= noOrdCut) return false; }
        if (!q) return true;
        return `${c.businessName} ${c.contactName || ''} ${c.companyId || ''} ${c.username} ${c.phone || ''} ${c.email || ''} ${c.deliveryLocation || ''}`.toLowerCase().includes(q);
    });

    if (filtered.length === 0) {
        // 27.12: מיד אחרי כניסה מרכז הניהול נפתח לפני שרשימת הלקוחות הגיעה מהשרת
        const stillLoading = window.__klilCustLoading && !(customersList || []).length;
        listEl.innerHTML = '<div style="text-align:center; padding:25px; color:#777; background:#fff; border-radius:10px; border:1px dashed #cbd5e1;">' + (stillLoading ? 'טוען את רשימת הלקוחות...' : 'לא נמצאו לקוחות בסינון הנוכחי.') + '</div>';
        return;
    }

    // 27.12 (יורם: "לקח לו זמן... זה כי יש המון לקוחות"): מציירים קודם חלק מהרשימה, ועוד כשגוללים למטה.
    // החיפוש, הסינונים והמונים עובדים תמיד על כל הלקוחות; רק הציור של הכרטיסים מתחלק.
    const ordByUser = Object.create(null), ordByBiz = Object.create(null);
    ordersRepository.forEach(o => {
        if (o.customerUsername) ordByUser[o.customerUsername] = (ordByUser[o.customerUsername] || 0) + 1;
        if (o.businessName && o.businessName !== o.customerUsername) ordByBiz[o.businessName] = (ordByBiz[o.businessName] || 0) + 1;
    });
    const ordCount = c => ordersRepository.filter(o => o.customerUsername === c.username || o.businessName === c.businessName).length;
    const anyByBiz = Object.keys(ordByBiz).length > 0;
    const listKey = [activeSupplierCustomerFilter, q, noOrdMonths].join('|');
    const st = window.__klilCustList || (window.__klilCustList = { key: null, drawn: 0 });
    const scrollBox = klilCustScroller(); // נמדד לפני הציור החדש: הרשימה הקודמת עוד על המסך
    let want = KLIL_CUST_CHUNK;
    const saved = klilCustListTakeSaved(listKey);
    if (saved) want = Math.max(want, saved.drawn);
    else if (st.key === listKey && scrollBox && scrollBox.scrollTop > 0) want = Math.max(want, st.drawn); // סגירת חלון או ציור מחדש: נשארים באותו מקום
    st.key = listKey; st.drawn = 0; st.list = filtered; st.el = listEl;
    st.buildRow = c => klilBuildCustRow(c, (anyByBiz ? ordCount(c) : (ordByUser[c.username] || 0)), noOrdCut);
    klilCustDrawMore(want);
    if (saved) [0, 300, 1200].forEach(t => setTimeout(() => { const box = klilCustScroller(); if (box && box.scrollTop < 5) box.scrollTop = saved.scroll; }, t));
}

// הקופסה שגוללת את רשימת הלקוחות (במחשב גוף החלון של מרכז הניהול, בטלפון לפעמים כל הדף)
function klilCustScroller() {
    let el = document.getElementById('adminCustomersListContainer');
    while (el && el !== document.body && el !== document.documentElement) {
        const oy = getComputedStyle(el).overflowY;
        if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 2) return el;
        el = el.parentElement;
    }
    return document.scrollingElement || document.documentElement;
}
const KLIL_CUST_CHUNK = 40;
function klilCustDrawMore(n) {
    const st = window.__klilCustList; if (!st || !st.el || !st.list) return;
    const old = document.getElementById('klilCustMore'); if (old) old.remove();
    const end = Math.min(st.list.length, st.drawn + n);
    const frag = document.createDocumentFragment();
    for (let i = st.drawn; i < end; i++) frag.appendChild(st.buildRow(st.list[i]));
    st.el.appendChild(frag);
    st.drawn = end;
    if (end >= st.list.length) return;
    const more = document.createElement('div');
    more.id = 'klilCustMore';
    more.style.cssText = 'text-align:center; padding:12px; color:#334155; font-weight:bold;';
    more.innerHTML = 'מוצגים ' + end + ' מתוך ' + st.list.length + ' לקוחות. גוללים למטה לעוד. <button type="button" class="btn-mgr-edit" style="margin-inline-start:8px;">הצג עוד</button>';
    more.querySelector('button').onclick = () => klilCustDrawMore(KLIL_CUST_CHUNK);
    st.el.appendChild(more);
    if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver(es => {
            if (es.some(e => e.isIntersecting)) { io.disconnect(); if (more.isConnected) klilCustDrawMore(KLIL_CUST_CHUNK); }
        }, { rootMargin: '800px 0px' });
        io.observe(more);
    }
}
// רענון (F5): שומרים כמה כרטיסים צוירו ואיפה הגלילה, כדי לחזור לאותו לקוח
const KLIL_CUST_PLACE = 'klil_cust_list_place_v1';
window.addEventListener('pagehide', () => {
    try {
        const st = window.__klilCustList, b = klilCustScroller();
        const tab = document.getElementById('mgrTabCustomers');
        const shown = el => el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
        if (!st || !b || !shown(tab)) { sessionStorage.removeItem(KLIL_CUST_PLACE); return; }
        sessionStorage.setItem(KLIL_CUST_PLACE, JSON.stringify({ key: st.key, drawn: st.drawn, scroll: b.scrollTop }));
    } catch (e) {}
});
function klilCustListTakeSaved(key) {
    try {
        const s = JSON.parse(sessionStorage.getItem(KLIL_CUST_PLACE) || 'null');
        if (!s) return null;
        const tab = document.getElementById('mgrTabCustomers');
        if (!tab || !tab.getClientRects().length) return null; // המסך עוד לא מוצג: מחכים לציור הבא
        sessionStorage.removeItem(KLIL_CUST_PLACE);
        return s.key === key && s.scroll > 0 ? s : null;
    } catch (e) { return null; }
}

function klilBuildCustRow(c, custOrdersCount, noOrdCut) {
    {
        const isPending = c.approved === false;
        const isBlocked = c.active === false;

        const custQrSvgUri = window.KLIL_QR_OFF ? 'data:,' : generateQrSvgDataUri(buildCustomerPriorityQrPayload(c), 92);

        let statusHtml = '<span style="background:#dcfce7; color:#166534; border:1px solid #86efac; padding:3px 9px; border-radius:8px; font-size:0.8rem; font-weight:bold;">🟢 מאושר ופעיל</span>';
        if (isPending) {
            statusHtml = '<span style="background:#fef3c7; color:#92400e; border:1.5px solid #f59e0b; padding:4px 10px; border-radius:8px; font-size:0.84rem; font-weight:bold;">⏳ ממתין לאישור הרשמה</span>';
        } else if (isBlocked) {
            statusHtml = '<span style="background:#fee2e2; color:#991b1b; border:1px solid #fca5a5; padding:3px 9px; border-radius:8px; font-size:0.8rem; font-weight:bold;">🔴 לא פעיל</span>'; // 26.12 (יורם): לא פעיל זה אדום
        }
        const inactiveInfoHtml = isBlocked && (c.inactiveReason || c.inactiveAt)
            ? `<div style="font-size:0.82rem; color:#334155; background:#fef2f2; border:1px solid #fca5a5; border-radius:6px; padding:3px 9px; margin-top:4px; display:inline-block;">🔴 סיבה: <b>${escapeXml(c.inactiveReason || '-')}</b>${c.inactiveAt ? ` &nbsp;|&nbsp; סומן ב-${escapeXml(new Date(c.inactiveAt).toLocaleDateString('he-IL'))}` : ''}${c.inactiveBy ? ` ע"י ${escapeXml(c.inactiveBy)}` : ''}</div>` : '';
        // 27.12 (יורם): לקוח מוקפא נשאר ברשימה הרגילה, מסומן באדום; הסיבה רק אצל המנהל
        const frozenInfoHtml = c.frozen
            ? `<div style="font-size:0.82rem; color:#b91c1c; background:#fef2f2; border:1px solid #fca5a5; border-radius:6px; padding:3px 9px; margin-top:4px; display:inline-block;"><b>מוקפא</b>${c.frozenReason ? ' · סיבה: <b>' + escapeXml(c.frozenReason) + '</b>' : ''}${c.frozenAt ? ' · ' + escapeXml(new Date(c.frozenAt).toLocaleDateString('he-IL')) : ''}${c.frozenBy ? ' · ' + escapeXml(c.frozenBy) : ''}</div>`
            : '';
        const lastOrdMs = noOrdCut ? customerLastOrderMs(c) : 0;
        const lastOrdHtml = noOrdCut ? `<div style="font-size:0.82rem; color:#002060; font-weight:bold; margin-top:4px;">🕒 ${lastOrdMs ? 'הזמנה אחרונה: ' + escapeXml(new Date(lastOrdMs).toLocaleDateString('he-IL')) : 'אין הזמנות'}</div>` : '';

        const row = document.createElement('div');
        row.className = 'mgr-item-row' + (isPending ? ' pending-approval-row' : '') + ' kcc-row';
        row.innerHTML = `
            <!-- 27.12 (יורם): בצד ימין רק שם הלקוח, הסטטוס ואיש הקשר, ומתחתם כל הכפתורים; שאר הפרטים בצד השני -->
            <div class="kcc-right">
                <div class="kcc-head">
                        <span class="kcc-name" role="button" tabindex="0" data-u="${escapeXml(c.username)}" onclick="window.KlilCustStory && KlilCustStory.open({ username: this.dataset.u })" onkeydown="if(event.key==='Enter'){this.click();}" title="פתיחת כרטיס הלקוח" style="font-weight:bold; color:#002060; font-size:1.06rem; cursor:pointer;">🏢 ${escapeXml(c.businessName)}</span>
                        ${statusHtml}
                        ${(c.contactName && String(c.contactName).trim() && String(c.contactName).trim() !== String(c.businessName || '').trim()) ? `<span style="font-size:0.88rem; background:#e0f2fe; color:#0369a1; padding:2px 9px; border-radius:6px; font-weight:bold;">👤 איש קשר: ${escapeXml(c.contactName)}</span>` : ''}
                </div>
            <div class="mgr-item-actions" style="display:flex; gap:10px; align-items:stretch; flex-wrap:wrap; background:#f8fafc; border:1px solid #cbd5e1; border-radius:10px; padding:8px;">
                <!-- קוד QR לפתיחת כרטיס לקוח ב-Priority (מופיע גם לפני אישור וגם אחרי אישור!) -->
                <div class="supplier-card-side-qr" style="border-color:#002060; background:#ffffff; justify-content:center;" onclick="openCustomerPriorityQrModal('${c.id}')" title="לחץ להגדלת QR להקמת כרטיס לקוח ב-Priority">
                    <img src="${custQrSvgUri}" alt="Customer Priority QR" style="width:74px; height:74px; display:block;">
                    <span style="font-size:0.71rem; font-weight:bold; color:#002060;">🪪 QR כרטיס לקוח</span>
                </div>
                <div style="display:grid; grid-template-columns:repeat(2, minmax(158px, 1fr)); gap:6px; align-content:center;">
                    ${isBlocked ? '' : `<button type="button" onclick="adminEnterAsCustomer('${c.id}')" style="background:var(--klil-cust-btn-bg,#002060); color:var(--klil-cust-btn-fg,#ffffff); border:1px solid #001644; padding:7px 10px; border-radius:7px; font-weight:bold; font-size:0.81rem; cursor:pointer; text-align:center;">👁️ כנס למשתמש (ללא סיסמה)</button>`}
                    <button type="button" onclick="openMyPriceListModal('${c.id}')" style="background:var(--klil-cust-btn-bg,#002060); color:var(--klil-cust-btn-fg,#ffffff); border:1px solid #001644; padding:7px 10px; border-radius:7px; font-weight:bold; font-size:0.81rem; cursor:pointer; text-align:center;">📋 צפה במחירון לקוח</button>
                    ${isBlocked ? '' : `<button type="button" onclick="copyCustomerCredentialsForWhatsApp('${c.id}')" style="background:var(--klil-cust-btn-bg,#002060); color:var(--klil-cust-btn-fg,#ffffff); border:1px solid #001644; padding:7px 10px; border-radius:7px; font-weight:bold; font-size:0.81rem; cursor:pointer; text-align:center;">העתקת פרטי כניסה</button>`}
                    <button type="button" onclick="openCustomerPriorityQrModal('${c.id}')" style="background:var(--klil-cust-btn-bg,#002060); color:var(--klil-cust-btn-fg,#ffffff); border:1px solid #001644; padding:7px 10px; border-radius:7px; font-weight:bold; font-size:0.81rem; cursor:pointer; text-align:center;">🪪 סרוק QR ל-Priority</button>
                    <button type="button" onclick="editCustomerInAdmin('${c.id}')" style="background:var(--klil-cust-btn-bg,#002060); color:var(--klil-cust-btn-fg,#ffffff); border:1px solid #001644; padding:7px 10px; border-radius:7px; font-weight:bold; font-size:0.81rem; cursor:pointer; text-align:center; ${currentAdminCanDeleteCustomers() ? '' : 'grid-column:1 / -1;'}">✏️ ערוך פרטים / סיסמה</button>
                    <button type="button" onclick="window.KlilCustStory && KlilCustStory.open({ username: this.dataset.u })" data-u="${escapeXml(c.username)}" style="background:var(--klil-cust-btn-bg,#002060); color:var(--klil-cust-btn-fg,#ffffff); border:1px solid #001644; padding:7px 10px; border-radius:7px; font-weight:bold; font-size:0.81rem; cursor:pointer; text-align:center;">ציר הזמן</button>
                    ${currentAdminCanDeleteCustomers()
                        ? (isBlocked
                            ? `<button type="button" onclick="reactivateCustomerInAdmin('${c.id}')" style="background:var(--klil-cust-btn-bg,#002060); color:var(--klil-cust-btn-fg,#ffffff); border:1px solid #001644; padding:7px 10px; border-radius:7px; font-weight:bold; font-size:0.81rem; cursor:pointer; text-align:center;">✅ הפוך לפעיל</button>`
                              + ((activeSupplierCustomerFilter === 'blocked' && !customerHasLocalHistory(c))
                                ? `<button type="button" data-name="${escapeXml(c.businessName || '')}" onclick="deleteInactiveCustomerInAdmin('${c.id}')" style="background:var(--klil-cust-btn-bg,#002060); color:var(--klil-cust-btn-fg,#ffffff); border:1px solid #001644; padding:7px 10px; border-radius:7px; font-weight:bold; font-size:0.81rem; cursor:pointer; text-align:center;">🗑️ מחק לקוח</button>` : '')
                            : `<button type="button" onclick="openDeactivateCustomerModal('${c.id}')" style="background:var(--klil-cust-btn-bg,#002060); color:var(--klil-cust-btn-fg,#ffffff); border:1px solid #001644; padding:7px 10px; border-radius:7px; font-weight:bold; font-size:0.81rem; cursor:pointer; text-align:center;">⚪ הפוך ללא פעיל</button>`)
                        : ''
                    }
                    ${(currentAdminCanDeleteCustomers() && !isBlocked)
                        ? (c.frozen
                            ? `<button type="button" onclick="openFreezeCustomerModal('${c.id}')" style="background:#dc2626; color:#ffffff; border:1px solid #b91c1c; padding:7px 10px; border-radius:7px; font-weight:bold; font-size:0.84rem; cursor:pointer;" title="הלקוח מוקפא. לחיצה מתחילה ביטול הקפאה">מוקפא</button>`
                            : `<button type="button" onclick="openFreezeCustomerModal('${c.id}')" style="background:var(--klil-cust-btn-bg,#002060); color:var(--klil-cust-btn-fg,#ffffff); border:1px solid #001644; padding:7px 10px; border-radius:7px; font-weight:bold; font-size:0.84rem; cursor:pointer;" title="הקפאת לקוח: אין הזמנות חדשות ואין טיפול בהזמנות עד ביטול ההקפאה">הקפא</button>`)
                        : ''
                    }
                    ${isPending
                        ? `<button type="button" onclick="approveCustomerRegistration('${c.id}')" style="grid-column:1 / -1; background:#15803d; color:#ffffff; border:1px solid #166534; padding:8px 12px; border-radius:7px; font-weight:bold; font-size:0.86rem; cursor:pointer; text-align:center;">✅ אשר רישום לקוח לכניסה</button>`
                        : ''
                    }
                </div>
            </div>
            </div>
            <div class="mgr-item-info kcc-left">
                <div>
                    <div style="margin-bottom:5px;">${c.companyId ? `<span style="font-size:0.84rem; background:#f1f5f9; color:#1e293b; padding:2px 8px; border-radius:6px; font-weight:bold;">${klilIdLabel(c.companyId)}: ${escapeXml(c.companyId)}</span>` : ''}</div>
                    <div style="font-size:0.88rem; color:#1e293b; line-height:1.5;">
                        📞 טלפון: <b>${escapeXml(c.phone || '-')}</b>
                        &nbsp;|&nbsp; ✉️ אימייל: <b>${escapeXml(c.email || '-')}</b>
                        &nbsp;|&nbsp; 📍 כתובת אספקה: <b>${escapeXml(c.deliveryLocation || '-')}</b>
                    </div>
                    <div style="font-size:0.88rem; color:#334155; margin-top:4px;">
                        👤 שם משתמש לכניסה: <b style="color:#002060;">${escapeXml(c.username)}</b>
                        &nbsp;|&nbsp; ${custHasNoPassword(c) ? `<b>חסרה סיסמה ללקוח</b>` : `🔑 סיסמה רשומה אצלנו: <b style="background:#fef3c7; color:#92400e; padding:2px 8px; border-radius:5px; border:1px solid #f59e0b; font-size:0.92rem;">${escapeXml(c.password)}</b>`}
                        &nbsp;|&nbsp; 📦 הזמנות במאגר: <b>${custOrdersCount}</b>${custOrdersCount ? ` <button type="button" onclick="openCustomerOrderHistory('${c.id}')" style="background:var(--klil-cust-btn-bg,#002060); color:var(--klil-cust-btn-fg,#ffffff); border:1px solid #001644; padding:2px 9px; border-radius:6px; font-weight:bold; font-size:0.78rem; cursor:pointer;">📜 היסטוריית הזמנות</button>` : ''}
                        ${c.accountKey ? `&nbsp;|&nbsp; 🔑 מפתח לקוח: <b>${escapeXml(c.accountKey)}</b>` : ''}
                    </div>
                    ${inactiveInfoHtml}${frozenInfoHtml}${lastOrdHtml}
                    ${Array.isArray(c.missingFields) && c.missingFields.length > 0 ? `<div style="font-size:0.78rem; color:#b45309; background:#fffbeb; border:1px solid #fde68a; border-radius:6px; padding:2px 8px; margin-top:4px; display:inline-block;">⚠️ פרטים חסרים להשלמה: <b>${escapeXml(c.missingFields.map(x => /^\s*ח\.?פ/.test(String(x)) ? klilIdLabel('') : x).join(', '))}</b></div>` : ''}
                    <!-- 26.12 (יורם: "יש צפה במחירון לקוח, למה אני צריך לראות את זה חשוף?"): המחירון לא מוצג פתוח בכרטיס; רואים אותו ב"צפה במחירון לקוח" -->
                    ${hasAnyDefinedPrice(c.prices) ? '' : `<div style="font-size:0.78rem; color:#002060; font-weight:bold; margin-top:6px;">🏗️ מחירון פרגולות, גדרות ושערים</div><div style="font-size:0.8rem; color:#b45309; background:#fffbeb; border:1px solid #fde68a; border-radius:6px; padding:4px 9px; margin-top:6px; display:inline-block;">⚠️ טרם שויך מחירון ללקוח זה — ניתן לשייך בבקרת מחירים או לצרף מחירון בסיס בעריכת הלקוח</div>`}
                    ${(window.KlilDivisions && KlilDivisions.winCardHtml) ? KlilDivisions.winCardHtml(c) : ''}
                    ${(window.KlilPurchase && KlilPurchase.colorSetCardHtml) ? KlilPurchase.colorSetCardHtml(c) : ''}
                </div>
            </div>
        `;
        return row;
    }
}

function setSupplierViewMode(mode) {
    supplierViewMode = mode;
    supplierSelectedCustomer = null;
    supplierSelectedColor = null;
    supplierSelectedOrderNum = null;

    const bCust = document.getElementById('supModeBtnCustomer');
    const bCol = document.getElementById('supModeBtnColor');
    const bNum = document.getElementById('supModeBtnOrderNum');
    if (bCust) bCust.classList.toggle('active', mode === 'by_customer');
    if (bCol) bCol.classList.toggle('active', mode === 'by_color');
    if (bNum) bNum.classList.toggle('active', mode === 'by_order_num');

    renderAdminOrdersRepository();
}

function selectSupplierCustomerGroup(custName) {
    supplierSelectedCustomer = custName;
    renderAdminOrdersRepository();
}

function selectSupplierColorGroup(colorName) {
    supplierSelectedColor = colorName;
    renderAdminOrdersRepository();
}

function selectSupplierSingleOrder(orderNumber) {
    supplierSelectedOrderNum = orderNumber;
    renderAdminOrdersRepository();
}

// 26.12 (יורם): מכרטיס הלקוח ישר לכל ההזמנות שלו (גם שסופקו ובוטלו), כל אחת עם מסלול הסטטוסים שלה. "חזור" מחזיר לכרטיס
let supplierHistoryMode = false;
function openCustomerOrderHistory(custId) {
    const c = customersList.find(x => String(x.id) === String(custId));
    if (!c) return;
    if (typeof switchMgrTab === 'function') switchMgrTab('orders');
    const si = document.getElementById('adminOrdersSearchInput'); if (si) si.value = '';
    const cf = document.getElementById('adminOrdersColorFilter'); if (cf) cf.value = '';
    activeSupplierStatusFilter = 'all';
    activeSuppliedPeriod = '';
    setSupplierViewMode('by_customer');
    supplierSelectedCustomer = c.businessName || 'לא צוין';
    supplierHistoryMode = true;
    renderAdminOrdersRepository();
}
window.openCustomerOrderHistory = openCustomerOrderHistory;
function orderStatusTrailHtml(o) {
    const h = Array.isArray(o.statusHistory) ? o.statusHistory : [];
    const created = Date.parse(o.createdAt || '') ? new Date(o.createdAt).toLocaleDateString('he-IL') : '';
    const steps = h.map(x => {
        const st = x && (x.status || x.s || x.to) || ''; const at = x && (x.at || x.time || x.date);
        const d = at && Date.parse(at) ? new Date(at).toLocaleDateString('he-IL') : '';
        return st ? `${escapeXml(st)}${d ? ' (' + escapeXml(d) + ')' : ''}` : '';
    }).filter(Boolean);
    return `<div style="font-size:0.82rem; color:#334155; background:#f8fafc; border:1px solid #cbd5e1; border-radius:6px; padding:4px 10px; margin:-4px 0 10px 0;">📜 מסלול ${escapeXml(o.orderNumber || '')}: ${created ? 'נפתחה ' + escapeXml(created) : ''}${steps.length ? ' → ' + steps.join(' → ') : (created ? '' : 'אין רישום מעברים')}</div>`;
}
// 27.12: "חזור" וסגירת חלונות במסך ההזמנות עברו ל-klil-nav.js (כלל אחד לכל מרכז הניהול).
// כאן רק מה שהוא צריך: לקרוא את המסך הפנימי (ההזמנות של לקוח, צבע או הזמנה אחת) ולהחזיר אליו, ורשימה מלאה מההתחלה מהתפריט
window.klilOrdersDrill = {
    get: function () {
        if (!(supplierSelectedCustomer || supplierSelectedColor || supplierSelectedOrderNum || supplierHistoryMode)) return '';
        return JSON.stringify([supplierViewMode, supplierSelectedCustomer, supplierSelectedColor, supplierSelectedOrderNum, !!supplierHistoryMode]);
    },
    set: function (s) {
        let a = null; try { a = s ? JSON.parse(s) : null; } catch (e) {}
        if (a && a[0] && a[0] !== supplierViewMode) setSupplierViewMode(a[0]);
        supplierSelectedCustomer = a ? a[1] : null;
        supplierSelectedColor = a ? a[2] : null;
        supplierSelectedOrderNum = a ? a[3] : null;
        supplierHistoryMode = !!(a && a[4]);
        renderAdminOrdersRepository();
    },
    // לחיצה על "הזמנות" בתפריט: רשימת כל ההזמנות, בלי לקוח שנבחר קודם, בלי חיפוש ובלי סינון שנשאר
    fresh: function () {
        supplierHistoryMode = false;
        supplierSelectedCustomer = null; supplierSelectedColor = null; supplierSelectedOrderNum = null;
        activeSupplierStatusFilter = 'open'; activeSuppliedPeriod = '';
        const qIn = document.getElementById('adminOrdersSearchInput'); if (qIn) qIn.value = '';
        const cSel = document.getElementById('adminOrdersColorFilter'); if (cSel) cSel.value = '';
        renderAdminOrdersRepository();
    }
};

function clearSupplierDrilldown() {
    supplierHistoryMode = false;
    supplierSelectedCustomer = null;
    supplierSelectedColor = null;
    supplierSelectedOrderNum = null;
    renderAdminOrdersRepository();
}

// מונה הזמנות פתוחות לתפריט הימני
function klilUpdateOrdersNavBadge() {
    try {
        let el = document.getElementById('klilOrdersNavBadge');
        if (!el) { el = document.createElement('span'); el.id = 'klilOrdersNavBadge'; el.hidden = true; document.body.appendChild(el); }
        const n = (ordersRepository || []).filter(o => getStageMeta(o.status).id !== 'סופק').length;
        el.textContent = n > 0 ? String(n) : '';
    } catch (e) {}
}
window.klilUpdateOrdersNavBadge = klilUpdateOrdersNavBadge;
setInterval(klilUpdateOrdersNavBadge, 3000);

function setSupplierStatusFilter(stId) {
    supplierHistoryMode = false;
    activeSupplierStatusFilter = stId;
    activeSuppliedPeriod = '';
    // לחיצה על מונה מנקה כל סינון אחר, כדי שהמונה והרשימה יתאימו תמיד (יורם 16.12)
    supplierSelectedCustomer = null;
    supplierSelectedColor = null;
    const qIn = document.getElementById('adminOrdersSearchInput'); if (qIn) qIn.value = '';
    const cSel = document.getElementById('adminOrdersColorFilter'); if (cSel) cSel.value = '';
    renderAdminOrdersRepository();
}

async function updateOrderStatusFromAdmin(orderNumber, newStatus) {
    if (!isAdminAuthenticated) {
        showToast('רק הספק (מנהל המערכת) רשאי לשנות סטטוס הזמנה.', 'error');
        return;
    }
    loadOrdersRepositoryData();
    const ord = ordersRepository.find(o => o.orderNumber === orderNumber);
    if (!ord) return;
    const prevStatus = getStageMeta(ord.status).id;
    if (prevStatus === newStatus) return;
    if (!(prevStatus === 'לא טופל' && newStatus === 'בטיפול')) {
        showToast('הסטטוס הזה משתנה אוטומטית. ידנית אפשר רק להעביר מ"לא טופל" ל"בטיפול".', 'error');
        return;
    }
    ord.status = newStatus;
    if (newStatus === 'סופק' && !ord.deliveredDateIso) {
        const todayIso = new Date().toISOString().slice(0, 10);
        ord.deliveredDateIso = todayIso;
        ord.deliveredDate = formatIsoDateToDisplay(todayIso);
    }
    ord.updatedAt = new Date().toLocaleString('he-IL', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' });
    saveOrdersRepositoryData();
    recordAdminAuditLog(
        '🔄 שינוי סטטוס הזמנה',
        `הזמנה #${orderNumber}`,
        `שונה סטטוס הזמנה #${orderNumber} (${ord.businessName}) מ-"${prevStatus}" ⬅️ ל-"${newStatus}"`,
        'order_status'
    );
    renderAdminOrdersRepository();
    renderMyOrdersList();
    renderInlineOrdersPanel();
    updateActiveOrderBanner();
    showToast(`✅ סטטוס הזמנה #${orderNumber} עודכן ל-"${newStatus}"`, 'success');

    const client = window.supabaseClient || (typeof supabaseClient !== 'undefined' ? supabaseClient : null);
    if (client) {
        try {
            await (window.KlilSync ? window.KlilSync.updateOrderFields(orderNumber, {
                status: newStatus,
                delivered_date: ord.deliveredDateIso || ord.deliveredDate || '',
                updated_at: new Date().toISOString()
            }) : null);
        } catch (e) { reportSupabaseWriteError('עדכון סטטוס הזמנה', e); }
    }
}

async function updateOrderDeliveredDateFromAdmin(orderNumber, isoDateVal) {
    if (!isAdminAuthenticated) return;
    loadOrdersRepositoryData();
    const ord = ordersRepository.find(o => o.orderNumber === orderNumber);
    if (!ord) return;
    const prevDate = ord.deliveredDate || 'טרם סופק';
    ord.deliveredDateIso = isoDateVal || '';
    ord.deliveredDate = formatIsoDateToDisplay(isoDateVal || '');
    if (isoDateVal && getStageMeta(ord.status).id !== 'סופק') {
        showToast('ההזמנה עוד לא סופקה. "סופק" נקבע אוטומטית כשיוצאת תעודת משלוח או חשבונית.', 'error');
        renderAdminOrdersRepository();
        return;
    }
    ord.updatedAt = new Date().toLocaleString('he-IL', { day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit' });
    saveOrdersRepositoryData();
    recordAdminAuditLog(
        '🚚 עדכון תאריך אספקה',
        `הזמנה #${orderNumber}`,
        `עודכן תאריך אספקה להזמנה #${orderNumber} (${ord.businessName}): מ-"${prevDate}" ⬅️ ל-"${ord.deliveredDate || 'טרם סופק'}"`,
        'order_status'
    );
    renderAdminOrdersRepository();
    renderMyOrdersList();
    renderInlineOrdersPanel();
    updateActiveOrderBanner();
    showToast(
        ord.deliveredDate
            ? `🚚 תאריך אספקה להזמנה #${orderNumber} עודכן ל-${ord.deliveredDate}`
            : `תאריך אספקה להזמנה #${orderNumber} נוקה.`,
        'success'
    );

    const client = window.supabaseClient || (typeof supabaseClient !== 'undefined' ? supabaseClient : null);
    if (client) {
        try {
            await (window.KlilSync ? window.KlilSync.updateOrderFields(orderNumber, {
                status: ord.status,
                delivered_date: ord.deliveredDateIso || '',
                updated_at: new Date().toISOString()
            }) : null);
        } catch (e) { reportSupabaseWriteError('עדכון תאריך אספקה', e); }
    }
}

async function updateOrderSupplierNotesFromAdmin(orderNumber, val) {
    if (!isAdminAuthenticated) return;
    loadOrdersRepositoryData();
    const ord = ordersRepository.find(o => o.orderNumber === orderNumber);
    if (!ord) return;
    const prevNote = ord.supplierNotes || '-';
    ord.supplierNotes = String(val || '').trim();
    saveOrdersRepositoryData();
    recordAdminAuditLog(
        '🏭 עדכון הערת מעקב ספק',
        `הזמנה #${orderNumber}`,
        `עודכנה הערת ספק בהזמנה #${orderNumber} (${ord.businessName}): מ-"${prevNote}" ⬅️ ל-"${ord.supplierNotes || '-'}"`,
        'order_edit'
    );
    renderMyOrdersList();

    const client = window.supabaseClient || (typeof supabaseClient !== 'undefined' ? supabaseClient : null);
    if (client) {
        try {
            await (window.KlilSync ? window.KlilSync.updateOrderFields(orderNumber, {
                supplier_notes: ord.supplierNotes,
                updated_at: new Date().toISOString()
            }) : null);
        } catch (e) { reportSupabaseWriteError('עדכון הערת ספק', e); }
    }
}

let _pendingDeleteOrderNumber = null;

// לחיצה על "מחק" לא מוחקת: קודם נפתח חלון אישור כפול (סימון תיבה ולחיצה נוספת).
// הבדיקות (הרשאה וסטטוס "לא טופל") מבוצעות שוב בעת המחיקה עצמה.
function deleteOrderFromAdmin(orderNumber) {
    loadOrdersRepositoryData();
    const ord = ordersRepository.find(o => o.orderNumber === orderNumber);
    if (!ord) return false;
    // ללא הרשאה או בסטטוס שאסור למחוק: הפונקציה המבצעת תחסום, תרשום בלוג ותציג הודעה
    if (!currentAdminCanDeleteOrders() || getStageMeta(ord.status).id !== 'לא טופל') {
        return executeDeleteOrderFromAdmin(orderNumber);
    }
    _pendingDeleteOrderNumber = orderNumber;
    let ov = document.getElementById('confirmDeleteOrderModalOverlay');
    if (!ov) {
        ov = document.createElement('div');
        ov.id = 'confirmDeleteOrderModalOverlay';
        ov.style.cssText = 'position:fixed; inset:0; z-index:999999; background:rgba(15,23,42,0.72); display:flex; align-items:center; justify-content:center; padding:16px;';
        ov.addEventListener('click', function (e) { if (e.target === ov) closeDeleteOrderConfirmModal(); });
        document.body.appendChild(ov);
    }
    const itemsCount = ord.items ? ord.items.length : 0;
    ov.innerHTML = `
        <div style="background:#ffffff; border:2.5px solid #dc2626; border-radius:14px; width:100%; max-width:480px; box-shadow:0 20px 50px rgba(0,0,0,0.4); direction:rtl; overflow:hidden;">
            <div style="background:#dc2626; color:#fff; padding:14px 18px; display:flex; justify-content:space-between; align-items:center;">
                <span style="font-weight:bold; font-size:1.05rem;">⚠️ אישור כפול (Double Check) למחיקת הזמנה</span>
                <button type="button" onclick="closeDeleteOrderConfirmModal()" style="background:transparent; color:#fff; border:none; font-size:1.2rem; cursor:pointer;">✕</button>
            </div>
            <div style="padding:18px;">
                <div style="background:#fef2f2; border:1.5px solid #fca5a5; border-radius:10px; padding:12px 14px; margin-bottom:14px; color:#991b1b; font-size:0.92rem; line-height:1.5;">
                    <b>האם אתה בטוח שברצונך למחוק הזמנה זו?</b><br>
                    ההזמנה תימחק ולא ניתן יהיה לשחזר אותה.
                </div>
                <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:9px; padding:10px 14px; margin-bottom:14px; font-size:0.88rem; color:#1e293b; line-height:1.6;">
                    <div>🔢 <b>הזמנה:</b> #${escapeXml(String(ord.orderNumber))}</div>
                    <div>🏢 <b>לקוח:</b> ${escapeXml(ord.businessName || '-')}</div>
                    <div>📁 <b>פרויקט:</b> ${escapeXml(ord.clientLabel || '-')}</div>
                    <div>📦 <b>סוגי פרופילים:</b> ${itemsCount}</div>
                </div>
                <label style="display:flex; align-items:center; gap:9px; background:#fffbeb; border:1.5px solid #f59e0b; border-radius:9px; padding:10px 12px; cursor:pointer; font-weight:bold; font-size:0.9rem; color:#92400e;">
                    <input type="checkbox" id="confirmDeleteOrderCheckbox" onchange="var b=document.getElementById('btnConfirmExecuteDeleteOrder'); b.disabled=!this.checked; b.style.opacity=this.checked?'1':'0.5'; b.style.cursor=this.checked?'pointer':'not-allowed';" style="width:18px; height:18px;">
                    <span>אני מאשר שברצוני למחוק את הזמנה #${escapeXml(String(ord.orderNumber))} לצמיתות</span>
                </label>
            </div>
            <div style="padding:12px 18px; background:#f1f5f9; border-top:1px solid #cbd5e1; display:flex; justify-content:space-between; gap:10px;">
                <button type="button" onclick="closeDeleteOrderConfirmModal()" style="flex:1; background:#475569; color:#fff; border:none; padding:10px 14px; border-radius:8px; font-weight:bold; cursor:pointer;">ביטול, אל תמחק</button>
                <button type="button" id="btnConfirmExecuteDeleteOrder" disabled onclick="confirmExecuteDeleteOrder()" style="flex:1; background:#dc2626; color:#fff; border:none; padding:10px 14px; border-radius:8px; font-weight:bold; opacity:0.5; cursor:not-allowed;">🗑️ מחק הזמנה</button>
            </div>
        </div>
    `;
    ov.style.display = 'flex';
    return false;
}
window.deleteOrderFromAdmin = deleteOrderFromAdmin;

function closeDeleteOrderConfirmModal() {
    _pendingDeleteOrderNumber = null;
    const ov = document.getElementById('confirmDeleteOrderModalOverlay');
    if (ov) ov.style.display = 'none';
}
window.closeDeleteOrderConfirmModal = closeDeleteOrderConfirmModal;

function confirmExecuteDeleteOrder() {
    const cb = document.getElementById('confirmDeleteOrderCheckbox');
    const num = _pendingDeleteOrderNumber;
    if (!num || !cb || !cb.checked) return false;
    closeDeleteOrderConfirmModal();
    return executeDeleteOrderFromAdmin(num);
}
window.confirmExecuteDeleteOrder = confirmExecuteDeleteOrder;

function executeDeleteOrderFromAdmin(orderNumber) {
    loadOrdersRepositoryData();
    const ord = ordersRepository.find(o => o.orderNumber === orderNumber);
    if (!ord) return false;

    if (!currentAdminCanDeleteOrders()) {
        recordAdminAuditLog(
            '⛔ ניסיון מחיקת הזמנה ללא הרשאה',
            `הזמנה #${orderNumber}`,
            `נחסם ניסיון למחוק את הזמנה #${orderNumber} (${ord.businessName}) — למשתמש המנהל אין הרשאה למחיקת הזמנות`,
            'warning'
        );
        showToast('🔒 אין לך הרשאה למחיקת הזמנות! מחיקת הזמנות מותרת רק למנהל ראשי או למנהל שקיבל הרשאה לכך מהמנהל הראשי.', 'error');
        return false;
    }

    const stId = getStageMeta(ord.status).id;
    // חוק ברזל: לא ניתן למחוק הזמנה כל עוד היא בטיפול / נשלח לצבע / מוכן לאספקה / סופק — רק בסטטוס "לא טופל" ניתן למחוק!
    if (stId !== 'לא טופל') {
        recordAdminAuditLog(
            '⛔ ניסיון מחיקת הזמנה נחסם',
            `הזמנה #${orderNumber}`,
            `נחסם ניסיון למחוק את הזמנה #${orderNumber} של "${ord.businessName}" כיוון שהיא בסטטוס "${stId}" (מחיקה מותרת רק בסטטוס "לא טופל")`,
            'warning'
        );
        showToast(`❌ לא ניתן למחוק את הזמנה #${orderNumber} מכיוון שהיא בסטטוס "${stId}"! מחיקה מותרת אך ורק בסטטוס "לא טופל".`, 'error');
        return false;
    }

    if (!window.KlilSync || typeof window.KlilSync.deleteOrderOnServer !== 'function') {
        showToast(`❌ הזמנה #${orderNumber} לא נמחקה: אין חיבור לשרת. רענן את הדף ונסה שוב.`, 'error');
        return false;
    }
    showToast(`⏳ מוחק את הזמנה #${orderNumber}...`, 'info');
    window.KlilSync.deleteOrderOnServer(orderNumber).then(function (r) {
        if (!r || !r.ok) {
            showToast(`❌ הזמנה #${orderNumber} לא נמחקה: ${(r && r.reason) || 'שגיאה'}. ההזמנה נשארה כמו שהיא.`, 'error');
            return;
        }
        finishDeleteOrderLocally(orderNumber, ord);
    });
    return true;
}

function finishDeleteOrderLocally(orderNumber, ord) {
    loadOrdersRepositoryData();
    ordersRepository = ordersRepository.filter(o => o.orderNumber !== orderNumber);
    saveOrdersRepositoryData();
    recordAdminAuditLog(
        '🗑️ מחיקת הזמנה',
        `הזמנה #${orderNumber}`,
        `נמחקה הזמנה #${orderNumber} של הלקוח "${ord.businessName}" (פרויקט: "${ord.clientLabel || '-'}", ${ord.items ? ord.items.length : 0} סוגי פרופילים, משקל: ${Number(ord.totalWeight || 0).toFixed(2)} ק״ג, סטטוס בעת המחיקה: לא טופל)`,
        'delete'
    );
    updateCustomerOrdersCountBadge();
    renderAdminOrdersRepository();
    renderMyOrdersList();
    renderInlineOrdersPanel();
    showToast(`🗑️ הזמנה #${orderNumber} (בסטטוס "לא טופל") נמחקה ונרשמה בלוג המנהלים.`, 'info');
    return true;
}

function renderSupplierKpiDashboard() {
    const kpiEl = document.getElementById('supplierKpiDashboard');
    if (!kpiEl) return;

    const counts = { all: ordersRepository.length, open: 0 };
    SUPPLIER_WORKFLOW_STAGES.forEach(st => counts[st.id] = 0);
    ordersRepository.forEach(o => {
        const stId = getStageMeta(o.status).id;
        counts[stId] = (counts[stId] || 0) + 1;
        if (stId !== 'סופק') counts.open++;
    });

    const cards = [
        { key: 'open', num: counts.open, label: '📂 פתוחות', color: '#b45309' },
        { key: 'all', num: counts.all, label: '📋 כל ההזמנות', color: '#002060' },
        ...SUPPLIER_WORKFLOW_STAGES.map(st => ({
            key: st.id,
            num: counts[st.id] || 0,
            label: st.shortLabel,
            color: st.colorCode
        }))
    ];

    kpiEl.innerHTML = cards.map(c => `
        <div class="supplier-kpi-card ${activeSupplierStatusFilter === c.key ? 'active' : ''}" onclick="setSupplierStatusFilter('${escapeXml(c.key)}')">
            <div class="supplier-kpi-num">${c.num}</div>
            <div class="supplier-kpi-label">${c.label}</div>
        </div>
    `).join('');

    // סינון זמן רק ל"סופק": אתמול / השבוע / החודש / הכול, לפי תאריך האספקה (יורם 17.12)
    let bar = document.getElementById('klilSuppliedPeriodBar');
    if (activeSupplierStatusFilter !== 'סופק') { if (bar) bar.remove(); return; }
    if (!bar) { bar = document.createElement('div'); bar.id = 'klilSuppliedPeriodBar'; kpiEl.insertAdjacentElement('afterend', bar); }
    const supplied = ordersRepository.filter(o => getStageMeta(o.status).id === 'סופק');
    const opts = [['yesterday', 'אתמול'], ['week', 'השבוע'], ['month', 'החודש'], ['', 'הכול']];
    bar.innerHTML = '<span class="kl-sp-label">✅ סופק, לפי תאריך אספקה:</span><span class="kl-sp-seg">' + opts.map(([k, lbl]) => {
        const n = supplied.filter(o => klilSuppliedInPeriod(o, k)).length;
        return `<button type="button" class="kl-sp-btn${activeSuppliedPeriod === k ? ' on' : ''}" onclick="setSuppliedPeriod('${k}')">${lbl}<span class="kl-sp-n">${n}</span></button>`;
    }).join('') + '</span>';
}

function buildSupplierDetailedOrderCardElement(o) {
    const meta = getStageMeta(o.status);
    // 27.12 (יורם): לקוח מוקפא - הפעולות על ההזמנה חסומות (גם בשרת), חוץ מצפייה, הדפסה וצ'אט, עד שחרור ההזמנה או ביטול ההקפאה
    const frz = klilOrderFrozenState(o);
    const frozenBlocked = frz === 'frozen';
    const rel = frz === 'released' ? klilOrderRelease(o) : null;
    const revLabel = (o.revision && o.revision > 1) ? `<span style="color:#d35400; font-weight:bold;">(עדכון #${o.revision})</span>` : '';
    const isoVal = o.deliveredDateIso || '';
    const colorsStr = getOrderColorsList(o).join(', ');
    const orderQrPayload = buildOrderPriorityQrPayload(o);
    const orderQrSvgUri = generateQrSvgDataUri(orderQrPayload, 96);

    const itemsTableRows = (o.items || []).map((it, idx) => {
        const barcodeSku = getProfileBarcodeCode(it.itemId, it.cat);
        const rowQrUri = generateQrSvgDataUri(buildSingleOrderItemQrPayload({ ...it, cat: barcodeSku }, o.defaultColor || 'לבן'), 46);
        return `
        <tr style="border-bottom:1px solid #e2e8f0;">
            <td style="padding:6px 8px; font-weight:bold;">${idx + 1}</td>
            <td style="padding:6px 8px; text-align:center;">
                <div style="font-weight:bold; color:#002060; font-family:monospace; font-size:0.78rem;">${escapeXml(barcodeSku)}</div>
            </td>
            <td style="padding:6px 8px;">${escapeXml(it.desc || '')}</td>
            <td style="padding:6px 8px; font-weight:bold;">${it.qty} יח'</td>
            <td style="padding:6px 8px;">${it.length} מ'</td>
            <td style="padding:6px 8px; font-weight:bold;">${escapeXml(it.color || 'לבן')}</td>
            <td style="padding:6px 8px;">${Number(it.weight || 0).toFixed(2)} ק״ג</td>
            <td style="padding:6px 8px; color:#92400e;">${escapeXml(it.note || '-')}</td>
        </tr>`;
    }).join('');

    // רק "לא טופל" ← "בטיפול" ידני. שאר הסטטוסים נקבעים אוטומטית (תעודת מצבעה, קליטה, תעודת משלוח/חשבונית)
    const stageButtonsHtml = SUPPLIER_WORKFLOW_STAGES.map(st => {
        const manualOk = meta.id === 'לא טופל' && st.id === 'בטיפול';
        if (meta.id !== st.id && !manualOk) return `
        <button type="button" class="stage-pill-btn" disabled style="opacity:0.45; cursor:not-allowed;" title="הסטטוס הזה משתנה אוטומטית">
            ${st.shortLabel}
        </button>`;
        return `
        <button type="button" class="stage-pill-btn ${meta.id === st.id ? 'active-stage' : ''}" onclick="updateOrderStatusFromAdmin('${escapeXml(o.orderNumber)}', '${escapeXml(st.id)}')">
            ${st.shortLabel}
        </button>`;
    }).join('');

    const div = document.createElement('div');
    div.className = 'supplier-order-card kord-card';
    // 27.12 (יורם): כמו כרטיס הלקוח. מימין מספר הזמנה, לקוח וסטטוס, והכפתורים מתחת, שלושה בשורה. שאר הפרטים משמאל
    div.innerHTML = `
        <div class="kord-row">
            <div class="kord-right">
                <div class="kord-head">
                    <div style="display:flex; align-items:baseline; gap:10px; flex-wrap:wrap;">
                        <span style="font-size:1.25rem; font-weight:900; color:#002060; letter-spacing:0.3px;">${escapeXml(o.orderNumber)}</span>
                        ${revLabel}
                    </div>
                    <div style="font-size:1.05rem; font-weight:bold; color:#0f172a;">${escapeXml(o.businessName || '-')} <span style="font-size:0.8rem; color:#64748b; font-weight:normal;">(${ordersRepository.filter(x => (x.businessName || '') === (o.businessName || '')).length} הזמנות ללקוח)</span></div>
                    ${window.klilNoPassHtml ? klilNoPassHtml({ user: o.customerUsername, biz: o.businessName }, { plain: true }) : ''}
                    <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
                        <span class="status-badge ${meta.css}" style="font-size:0.9rem;">${klilStageLabelWithDate(o)}</span>
                        ${getDeliveryDateBadgeHtml(o)}
                    </div>
                </div>
        ${frozenBlocked ? `<div style="margin-top:10px; font-size:0.88rem; color:#b91c1c; font-weight:bold; background:#fef2f2; border:1px solid #fca5a5; border-radius:7px; padding:6px 10px;">הלקוח מוקפא. אי אפשר לטפל בהזמנה עד שחרור ההזמנה או ביטול ההקפאה.</div>` : ''}
        ${rel ? `<div style="margin-top:10px; font-size:0.85rem; color:#334155; background:#f8fafc; border:1px solid #cbd5e1; border-radius:7px; padding:6px 10px;">הלקוח מוקפא, וההזמנה הזאת שוחררה${rel.reason ? ': ' + escapeXml(rel.reason) : ''}${rel.by ? ' (' + escapeXml(rel.by) + ')' : ''}</div>` : ''}
                <div class="klil-ord-btns klil-ord-btns-admin kord-btns">
            <!-- 27.12 (יורם): שלוש בשורה. "הזמנות רכש לחוסרים" עבר לתוך טופס ההזמנה -->
            ${(frozenBlocked && meta.id !== 'סופק' && meta.id !== 'בוטל' && currentAdminCanDeleteCustomers()) ? `<button type="button" class="btn-mgr-edit" style="padding:8px 14px; font-size:0.88rem; white-space:nowrap; background:#ffffff; color:#002060; border:1.5px solid #002060;" onclick="openReleaseFrozenOrderModal('${escapeXml(o.orderNumber)}')">שחרר הזמנה</button>` : ''}
            <button type="button" class="btn-mgr-edit" style="padding:8px 14px; font-size:0.88rem; white-space:nowrap; background:#ffffff; color:#002060; border:1.5px solid #002060;" onclick="openAdminChatForCustomerOrder('${escapeXml(o.customerUsername || o.businessName)}', '${escapeXml(o.orderNumber)}')">💬 צ'אט עם הלקוח</button>
            <button type="button" class="btn-mgr-edit" style="padding:8px 14px; font-size:0.88rem; white-space:nowrap; background:#ffffff; color:#002060; border:1.5px solid #002060;" onclick="viewOrderInExcelDirectly('${escapeXml(o.orderNumber)}')">🖨️ צפה בטופס הזמנה / הדפסה</button>
            ${(!frozenBlocked && window.KlilPaint && meta.id !== 'סופק' && meta.id !== 'בוטל' && (typeof window.KlilPaint.canPaint !== 'function' || window.KlilPaint.canPaint(o.orderNumber))) ? `<button type="button" class="btn-mgr-edit" style="padding:8px 14px; font-size:0.88rem; white-space:nowrap; background:#ffffff; color:#002060; border:1.5px solid #002060;" onclick="KlilPaint.send('${escapeXml(o.orderNumber)}')">🎨 שלח למצבעה</button>` : ''}
            ${!frozenBlocked && meta.id !== 'סופק' && meta.id !== 'בוטל' ? `<button type="button" class="btn-mgr-edit" style="padding:8px 14px; font-size:0.88rem; white-space:nowrap; background:#ffffff; color:#002060; border:1.5px solid #002060;" onclick="openSupplierOrderEditorModal('${escapeXml(o.orderNumber)}')">✏️ ערוך הזמנה</button>` : ''}
            ${(meta.id === 'לא טופל' && currentAdminCanDeleteOrders()) ? `<button type="button" class="btn-mgr-del" style="padding:8px 14px; font-size:0.88rem;" onclick="deleteOrderFromAdmin('${escapeXml(o.orderNumber)}')" title="מחק הזמנה (מותר בסטטוס לא טופל)">🗑️ מחק</button>` : ''}
            ${!frozenBlocked && meta.id === 'לא טופל' ? `<button type="button" class="btn-mgr-edit" style="padding:8px 14px; font-size:0.88rem; white-space:nowrap; background:#ffffff; color:#002060; border:1.5px solid #002060;" onclick="updateOrderStatusFromAdmin('${escapeXml(o.orderNumber)}', 'בטיפול')" title="שינוי הסטטוס הידני היחיד: מ&quot;לא טופל&quot; ל&quot;בטיפול&quot;">🟡 העבר לבטיפול</button>` : ''}
        </div>
            </div>
            <div class="kord-left">
                <div style="font-size:0.84rem; color:#334155; display:flex; flex-direction:column; gap:5px;">
                    <span>📍 ${escapeXml(o.deliveryLocation || '-')}</span>
                    <span>📞 ${escapeXml(((getPricingCustomerForActiveOrder(o) || {}).phone) || '-')}</span>
                    <span>⚖️ ${Number(o.totalWeight || 0).toFixed(1)} ק״ג</span>
                    <span>💰 ${formatIlsMoney(calculateOrderFinancialTotals(o.items || [], getPricingCustomerForActiveOrder(o), o.defaultColor || 'לבן').totalWithVat)} כולל מע״מ</span>
                    <span>📅 ${escapeXml(o.updatedAt || o.createdAt || '')}</span>
                    ${o.clientLabel ? `<span>👤 ${escapeXml(o.clientLabel)}</span>` : ''}
                    ${klilCreatedByText(o) ? `<span>🧾 ${escapeXml(klilCreatedByText(o))}</span>` : ''}
                </div>
                ${getOrderColorsList(o).length ? `<div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:6px;">${getOrderColorsList(o).map(c => `<span style="background:#fffbeb; color:#002060; border:1.5px solid #c9a227; padding:2px 9px; border-radius:12px; font-size:0.84rem; font-weight:bold;">🎨 ${escapeXml(c)}</span>`).join('')}</div>` : ''}
                ${o.orderNotes ? `<div style="font-size:0.86rem; color:#92400e; background:#fffbeb; border:1px solid #fde68a; padding:6px 10px; border-radius:6px; margin-top:6px;">📝 <b>הערת לקוח להזמנה:</b> ${escapeXml(o.orderNotes)}</div>` : ''}
            </div>
        </div>
        <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-top:10px; background:#f8fafc; padding:8px 12px; border-radius:8px; border:1px solid #e2e8f0;">
            <div style="display:flex; align-items:center; gap:6px;">
                <label style="font-size:0.84rem; font-weight:bold; color:#002060;">🚚 תאריך אספקה (מתי סופק):</label>
                <input type="date" value="${escapeXml(isoVal)}" onchange="updateOrderDeliveredDateFromAdmin('${escapeXml(o.orderNumber)}', this.value)" style="padding:5px 8px; border:1px solid #002060; border-radius:6px; font-size:0.85rem; background:#fff;">
            </div>
            <div style="flex:1; min-width:220px; display:flex; align-items:center; gap:6px;">
                <label style="font-size:0.84rem; font-weight:bold; color:#002060; white-space:nowrap;">🏭 הערת מעקב ספק:</label>
                <input type="text" value="${escapeXml(o.supplierNotes || '')}" placeholder="למשל: נשלח למצבעת הגליל / מס' תעודת משלוח / שם נהג..." onchange="updateOrderSupplierNotesFromAdmin('${escapeXml(o.orderNumber)}', this.value)" style="flex:1; padding:6px 10px; border:1px solid #cbd5e1; border-radius:6px; font-size:0.85rem;">
            </div>
        </div>

        <details style="margin-top:10px;">
            <summary style="cursor:pointer; font-size:0.88rem; font-weight:bold; color:#002060;">📋 הצג פירוט מלא של הפרופילים בהזמנה זו (${o.items ? o.items.length : 0} שורות)</summary>
            <div style="overflow-x:auto; margin-top:8px;">
                <table style="width:100%; border-collapse:collapse; font-size:0.85rem; background:#fff; border:1px solid #cbd5e1;">
                    <thead>
                        <tr style="background:#002060; color:#fff;">
                            <th style="padding:7px 8px;">#</th>
                            <th style="padding:7px 8px;">מק״ט</th>
                            <th style="padding:7px 8px;">תיאור פרופיל</th>
                            <th style="padding:7px 8px;">כמות</th>
                            <th style="padding:7px 8px;">אורך</th>
                            <th style="padding:7px 8px;">צבע</th>
                            <th style="padding:7px 8px;">משקל</th>
                            <th style="padding:7px 8px;">הערה לפרופיל</th>
                        </tr>
                    </thead>
                    <tbody>${itemsTableRows}</tbody>
                </table>
            </div>
        </details>
    `;
    return div;
}

// 30.12 (יורם): "כל ההזמנות... התוקף שלהם הוא לשבועיים מהרגע שההזמנה עברה בטיפול. ברגע שעובר שבועיים צריכה להיות התראה במערכת לבדוק מה קורה עם ההזמנה."
// הספירה מהמעבר הראשון ל"בטיפול" ב-statusHistory, וממשיכה גם אחרי "נשלח לצבע" ו"מוכן לאספקה". סופק, בוטל ולא טופל - בלי התראה.
// הזמנה בלי מעבר רשום ל"בטיפול" (מלפני שנשמר מסלול): נספרת מהשלב הראשון אחרי "לא טופל", ואם אין גם אותו - מיום פתיחתה.
const KLIL_ORDER_VALID_DAYS = 14;
// 30.12 (יורם: "כן, רק מהן והלאה"): רק הזמנות שנכנסו לטיפול מ-27.12.2026 והלאה (ההזמנות מהוואטסאפ). הישנות לא מופיעות.
const KLIL_ORDER_OVERDUE_FROM = Date.parse('2026-12-27T00:00:00+02:00');
function klilOrderWorkStart(o) {
    const h = Array.isArray(o && o.statusHistory) ? o.statusHistory : [];
    const stOf = x => String(x && (x.s || x.status || x.to) || '').trim();
    const atOf = x => { const t = Date.parse(x && (x.at || x.time || x.date) || ''); return isNaN(t) ? null : t; };
    let t = null;
    h.forEach(x => { if (stOf(x) === 'בטיפול') { const a = atOf(x); if (a != null && (t == null || a < t)) t = a; } });
    if (t != null) return t;
    h.forEach(x => { const st = stOf(x); if (st && klilRowStageId(st) !== 'לא טופל' && klilRowStageId(st) !== 'בוטל') { const a = atOf(x); if (a != null && (t == null || a < t)) t = a; } });
    if (t != null) return t;
    const c = Date.parse(o && o.createdAt || '');
    return isNaN(c) ? null : c;
}
// "נבדק": הסימון האחרון של כל הזמנה מהשרת. הספירה מתחילה מחדש מהלחיצה
async function klilLoadOrderChecks(force) {
    if (!isAdminAuthenticated || !window.KlilAuth || typeof window.KlilAuth.orderChecks !== 'function') return;
    if (!force && window._klilOrderChecks) return;
    if (window._klilOrderChecksLoading) return;
    window._klilOrderChecksLoading = true;
    try {
        const r = await window.KlilAuth.orderChecks();
        if (r && r.ok === true) {
            const before = JSON.stringify(window._klilOrderChecks || null);
            window._klilOrderChecks = (r.checks && typeof r.checks === 'object') ? r.checks : {};
            if (JSON.stringify(window._klilOrderChecks) !== before) { try { renderAdminOrdersRepository(); } catch (e) {} }
        }
    } finally { window._klilOrderChecksLoading = false; }
}
async function klilMarkOrderChecked(orderNumber) {
    if (!window.KlilAuth || typeof window.KlilAuth.markOrderChecked !== 'function') return;
    const r = await window.KlilAuth.markOrderChecked(orderNumber);
    if (r && r.ok === true) {
        window._klilOrderChecks = Object.assign({}, window._klilOrderChecks || {}, { [orderNumber]: r.checked_at || new Date().toISOString() });
        try { showToast(`הזמנה ${orderNumber} סומנה כנבדקה. ההתראה עליה תחזור בעוד שבועיים אם לא תסופק`, 'success'); } catch (e) {}
        try { renderAdminOrdersRepository(); } catch (e) {}
    } else {
        try { showToast(`הסימון של ${orderNumber} לא נשמר. נסה שוב`, 'error'); } catch (e) {}
    }
}
window.klilMarkOrderChecked = klilMarkOrderChecked;
function klilOrdersOverdue(now) {
    const n = now || Date.now();
    const checks = window._klilOrderChecks || {};
    return ordersRepository.map(o => {
        const st = klilRowStageId(o.status);
        if (st !== 'בטיפול' && st !== 'נשלח לצבע' && st !== 'מוכן לאספקה') return null;
        const t = klilOrderWorkStart(o);
        if (t == null || t < KLIL_ORDER_OVERDUE_FROM) return null;
        const c = Date.parse(checks[o.orderNumber] || '');
        const from = !isNaN(c) && c > t ? c : t;
        const d = Math.floor((n - from) / 86400000);
        return d >= KLIL_ORDER_VALID_DAYS ? { o: o, d: d, checked: from !== t } : null;
    }).filter(Boolean).sort((a, b) => b.d - a.d);
}
window.klilOrdersOverdue = klilOrdersOverdue;
function klilOrdersOverdueBox() {
    if (supplierSelectedCustomer || supplierSelectedColor || supplierHistoryMode) return null;
    const list = klilOrdersOverdue();
    if (!list.length) return null;
    const box = document.createElement('div');
    box.id = 'klilOrdersOverdue';
    box.style.cssText = 'background:#fff7ed; border:1px solid #fed7aa; color:#9a3412; border-radius:8px; padding:8px 12px; font-size:0.9rem; margin-bottom:10px;';
    box.innerHTML = `<b>${list.length === 1 ? 'הזמנה אחת עברה שבועיים מאז שעברה' : list.length + ' הזמנות עברו שבועיים מאז שעברו'} לטיפול</b>, כדאי לבדוק מה קורה ${list.length === 1 ? 'איתה' : 'איתן'}:` +
        '<div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:6px;">' +
        list.slice(0, 12).map(x => `<span data-k="overdue-item" style="display:inline-flex; gap:4px; align-items:stretch;"><button type="button" class="btn-mgr-edit" style="padding:6px 12px; font-size:0.85rem; white-space:nowrap; background:#ffffff; color:#002060; border:1.5px solid #002060;" onclick="viewOrderInExcelDirectly('${escapeXml(x.o.orderNumber)}')">${escapeXml(x.o.orderNumber)} · ${escapeXml(x.o.businessName || 'לא צוין')} · ${escapeXml(klilRowStageId(x.o.status))} · ${x.d} ימים${x.checked ? ' מהבדיקה האחרונה' : ''}</button><button type="button" class="btn-mgr-edit" data-k="overdue-checked" style="padding:6px 10px; font-size:0.85rem; white-space:nowrap; background:#ffffff; color:#002060; border:1.5px solid #002060;" title="מתחיל להזמנה עוד שבועיים" onclick="klilMarkOrderChecked('${escapeXml(x.o.orderNumber)}')">נבדק</button></span>`).join('') +
        (list.length > 12 ? `<span style="align-self:center;">ועוד ${list.length - 12}</span>` : '') + '</div>';
    return box;
}

function renderAdminOrdersRepository() {
    try { klilLoadFrozenReleases(false); } catch (e) {}
    loadOrdersRepositoryData();
    renderSupplierKpiDashboard();
    const listEl = document.getElementById('adminOrdersListContainer');
    if (!listEl) return;
    const q = (document.getElementById('adminOrdersSearchInput')?.value || '').toLowerCase().trim();
    const colorSel = document.getElementById('adminOrdersColorFilter');
    const sortSel = document.getElementById('adminOrdersSortSelect');
    if (colorSel) {
        const allColors = new Set();
        ordersRepository.forEach(o => getOrderColorsList(o).forEach(c => c && allColors.add(String(c))));
        const cur = colorSel.value;
        colorSel.innerHTML = '<option value="">🎨 כל הצבעים</option>' + [...allColors].sort((a, b) => a.localeCompare(b, 'he'))
            .map(c => `<option value="${escapeXml(c)}">${escapeXml(c)}</option>`).join('');
        colorSel.value = allColors.has(cur) ? cur : '';
    }
    const colorF = colorSel ? colorSel.value : '';
    const sortF = sortSel ? sortSel.value : '';

    const baseFiltered = ordersRepository.filter(o => {
        if (colorF && !getOrderColorsList(o).map(String).includes(colorF)) return false;
        const meta = getStageMeta(o.status);
        if (activeSupplierStatusFilter === 'open') { if (meta.id === 'סופק') return false; }
        else if (activeSupplierStatusFilter !== 'all' && meta.id !== activeSupplierStatusFilter) return false;
        if (activeSupplierStatusFilter === 'סופק' && activeSuppliedPeriod && !klilSuppliedInPeriod(o, activeSuppliedPeriod)) return false;
        if (!q) return true;
        const colorsStr = getOrderColorsList(o).join(' ');
        return `${o.orderNumber} ${o.businessName} ${o.clientLabel} ${o.customerUsername} ${meta.id} ${colorsStr} ${o.deliveredDate || ''} ${o.orderNotes || ''} ${o.supplierNotes || ''}`.toLowerCase().includes(q);
    });

    listEl.innerHTML = '';
    try { klilLoadOrderChecks(false); } catch (e) {}
    const overdueBox = q ? null : klilOrdersOverdueBox();
    if (overdueBox) listEl.appendChild(overdueBox);
    {
        let shown = baseFiltered.length;
        if (!q && supplierViewMode === 'by_customer' && supplierSelectedCustomer) shown = baseFiltered.filter(o => (o.businessName || 'לא צוין') === supplierSelectedCustomer).length;
        if (!q && supplierViewMode === 'by_color' && supplierSelectedColor) shown = baseFiltered.filter(o => getOrderColorsList(o).map(String).includes(supplierSelectedColor)).length;
        const cnt = document.createElement('div');
        cnt.id = 'klilOrdersShownCount';
        cnt.style.cssText = 'font-size:0.9rem; color:#002060; font-weight:bold; margin-bottom:8px;';
        cnt.textContent = `מוצגות ${shown} מתוך ${ordersRepository.length} הזמנות`;
        listEl.appendChild(cnt);
    }

    if (baseFiltered.length === 0) {
        listEl.innerHTML = '<div style="text-align:center; padding:35px; color:#777; background:#fff; border-radius:10px; border:1px dashed #cbd5e1; font-size:1rem;">לא נמצאו הזמנות התואמות לסינון הנוכחי.</div>';
        if (overdueBox) listEl.insertBefore(overdueBox, listEl.firstChild);
        return;
    }

    if (sortF || colorF) {
        const amt = o => {
            if (o.totalWithVat != null && !isNaN(Number(o.totalWithVat))) return Number(o.totalWithVat);
            try { return Number(calculateOrderFinancialTotals(o.items || [], getPricingCustomerForActiveOrder(o), o.defaultColor || 'לבן').totalWithVat) || 0; } catch (e) { return 0; }
        };
        const seq = o => Number(o.orderSeq) || parseInt(String(o.orderNumber).replace(/\D/g, ''), 10) || 0;
        const tm = o => { const t = Date.parse(o.createdAt); return isNaN(t) ? seq(o) : t; };
        const cmp = {
            amount_desc: (a, b) => amt(b) - amt(a), amount_asc: (a, b) => amt(a) - amt(b),
            date_desc: (a, b) => tm(b) - tm(a) || seq(b) - seq(a), date_asc: (a, b) => tm(a) - tm(b) || seq(a) - seq(b)
        }[sortF] || ((a, b) => seq(b) - seq(a));
        const sorted = [...baseFiltered].sort(cmp);
        const sortLabel = sortSel && sortF ? sortSel.options[sortSel.selectedIndex].text : '';
        const hdr = document.createElement('div');
        hdr.style.cssText = 'font-size:0.95rem; color:#002060; margin-bottom:10px; font-weight:bold;';
        hdr.textContent = `${q ? '🔍 "' + q + '" · ' : ''}${colorF ? '🎨 ' + colorF + ' · ' : ''}${sortLabel ? sortLabel + ' · ' : ''}${sorted.length} הזמנות`;
        listEl.appendChild(hdr);
        sorted.forEach(o => listEl.appendChild(buildSupplierDetailedOrderCardElement(o)));
        return;
    }

    if (q) {
        const searchHeader = document.createElement('div');
        searchHeader.style.cssText = 'font-size:0.95rem; color:#002060; margin-bottom:10px; font-weight:bold;';
        searchHeader.innerHTML = `🔍 תוצאות חיפוש עבור "${escapeXml(q)}" (${baseFiltered.length} הזמנות נמצאו):`;
        listEl.appendChild(searchHeader);
        baseFiltered.forEach(o => listEl.appendChild(buildSupplierDetailedOrderCardElement(o)));
        return;
    }

    if (supplierViewMode === 'by_customer') {
        if (supplierSelectedCustomer) {
            const custOrders = baseFiltered.filter(o => (o.businessName || 'לא צוין') === supplierSelectedCustomer);
            const banner = document.createElement('div');
            banner.className = 'supplier-drilldown-banner';
            banner.innerHTML = `
                <div style="font-size:1.05rem;">
                    🏢 מציג את כל ההזמנות של הלקוח: <b>${escapeXml(supplierSelectedCustomer)}</b> (${custOrders.length} הזמנות)
                </div>
                <button type="button" onclick="clearSupplierDrilldown()" style="background:#ffffff; color:#002060; border:none; padding:7px 16px; border-radius:8px; font-weight:bold; font-size:0.9rem; cursor:pointer;">🔙 חזור לרשימת כל הלקוחות</button>
            `;
            listEl.appendChild(banner);

            custOrders.forEach(o => {
                listEl.appendChild(buildSupplierDetailedOrderCardElement(o));
                if (supplierHistoryMode) { const t = document.createElement('div'); t.innerHTML = orderStatusTrailHtml(o); listEl.appendChild(t.firstElementChild); }
            });
            return;
        }

        const groupsMap = new Map();
        baseFiltered.forEach(o => {
            const bName = o.businessName || 'לא צוין';
            if (!groupsMap.has(bName)) {
                groupsMap.set(bName, {
                    businessName: bName,
                    deliveryLocation: o.deliveryLocation || '',
                    orders: [],
                    totalWeight: 0,
                    totalUnits: 0,
                    unhandledCount: 0,
                    inProgressCount: 0,
                    deliveredCount: 0,
                    byStage: {},
                    latestDate: '',
                    latestMs: 0
                });
            }
            const g = groupsMap.get(bName);
            g.orders.push(o);
            // 27.12: "עדכון אחרון" = העדכון האחרון מכל ההזמנות של הלקוח, בתאריך ושעה רגילים (לא 2026-12-15T09:06:08Z)
            {
                const raw = o.updatedAt || o.createdAt || '';
                const ms = klilAnyDateMs(raw);
                if (ms > g.latestMs) { g.latestMs = ms; g.latestDate = /^\d{4}-\d{2}-\d{2}/.test(String(raw).trim()) ? klilIlDateTime(ms) : String(raw).trim(); }
                else if (!g.latestMs && !g.latestDate && raw) g.latestDate = String(raw);
            }
            g.totalWeight += Number(o.totalWeight) || 0;
            g.totalUnits += Number(o.totalUnits) || 0;
            const stId = klilRowStageId(o.status);
            g.byStage[stId] = (g.byStage[stId] || 0) + 1;
            if (stId === 'לא טופל') g.unhandledCount++;
            else if (stId === 'סופק') g.deliveredCount++;
            else g.inProgressCount++;
        });
        // 26.12 (יורם): טור קבוע לכל סטטוס, באותו סדר ובאותו רוחב בכל שורת לקוח, כדי שהעין תעקוב למטה.
        // סטטוס שאין ללקוח הזמנות בו - מקום ריק. סטטוס שאין לאף לקוח ברשימה - הטור לא מופיע בכלל.
        const rowCols = KLIL_ROW_STAGES.filter(st => Array.from(groupsMap.values()).some(g => g.byStage[st.id] > 0));
        const rowGrid = `display:grid; grid-template-columns:repeat(${rowCols.length}, var(--klil-stage-w, 118px)); gap:8px; align-items:center; direction:rtl;`;

        const headerInfo = document.createElement('div');
        headerInfo.style.cssText = 'font-size:0.92rem; color:#334155; margin-bottom:10px; font-weight:bold;';
        headerInfo.innerHTML = `🏢 רשימת כל ההזמנות לפי שמות לקוח (${groupsMap.size} לקוחות פעילים, סה"כ ${baseFiltered.length} הזמנות) — לחץ על לקוח לכניסה להזמנות שלו או לחץ על מס' הזמנה להדפסה:`;
        listEl.appendChild(headerInfo);

        Array.from(groupsMap.values()).forEach(g => {
            const quickOrderPills = g.orders.map(o => {
                const stMeta = getStageMeta(o.status);
                return `
                    <span style="display:inline-flex; align-items:center; gap:4px; background:#f8fafc; border:1px solid #cbd5e1; border-radius:6px; padding:3px 8px; font-size:0.82rem; font-weight:bold; color:#002060;">
                        <span onclick="event.stopPropagation(); viewOrderInExcelDirectly('${escapeXml(o.orderNumber)}');" title="לחץ לצפייה בטופס הזמנה #${escapeXml(o.orderNumber)}" style="cursor:pointer;">🖨️ #${escapeXml(o.orderNumber)} (${klilStageLabelWithDate(o)})</span>${window.KlilDivisions && window.KlilDivisions.badgeHtml ? window.KlilDivisions.badgeHtml(o.items, true) : ''}
                    </span>
                `;
            }).join(' ');

            const row = document.createElement('div');
            row.className = 'supplier-group-row';
            row.onclick = () => selectSupplierCustomerGroup(g.businessName);
            row.innerHTML = `
                <div style="flex:1; min-width:240px;">
                    <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:4px;">
                        <span style="font-size:1.15rem; font-weight:bold; color:#002060;">🏢 ${escapeXml(g.businessName)}</span>
                        ${g.deliveryLocation ? `<span style="font-size:0.85rem; color:#475569;">📍 ${escapeXml(g.deliveryLocation)}</span>` : ''}
                        <span style="font-size:0.82rem; color:#64748b;">📅 עדכון אחרון: ${escapeXml(g.latestDate)} | ⚖️ סה״כ: <b>${g.totalWeight.toFixed(2)} ק״ג</b> (${g.totalUnits} יח')</span>
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:6px;">
                        ${quickOrderPills}
                    </div>
                    <button type="button" class="btn-mgr-edit kord-go" style="margin-top:8px; padding:7px 14px; font-size:0.88rem; white-space:nowrap;">📂 כנס להזמנות (${g.orders.length}) ⬅️</button>
                </div>
                <div class="klil-row-stages" style="${rowGrid}">
                    ${rowCols.map(st => g.byStage[st.id] > 0
                        ? `<span class="status-badge ${st.css}" style="display:block; text-align:center; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${escapeXml(st.label)}">${g.byStage[st.id]} <span class="klil-st-lbl">${st.label}</span></span>`
                        : '<span></span>').join('')}
                </div>
            `;
            listEl.appendChild(row);
        });
        return;
    }

    if (supplierViewMode === 'by_color') {
        if (supplierSelectedColor) {
            const colorOrders = baseFiltered.filter(o => getOrderColorsList(o).includes(supplierSelectedColor));
            const banner = document.createElement('div');
            banner.className = 'supplier-drilldown-banner';
            banner.innerHTML = `
                <div style="font-size:1.05rem;">
                    🎨 מציג את כל ההזמנות בצבע: <b>${escapeXml(supplierSelectedColor)}</b> (${colorOrders.length} הזמנות)
                </div>
                <button type="button" onclick="clearSupplierDrilldown()" style="background:#ffffff; color:#002060; border:none; padding:7px 16px; border-radius:8px; font-weight:bold; font-size:0.9rem; cursor:pointer;">🔙 חזור לרשימת כל הצבעים</button>
            `;
            listEl.appendChild(banner);

            colorOrders.forEach(o => listEl.appendChild(buildSupplierDetailedOrderCardElement(o)));
            return;
        }

        const colorGroups = new Map();
        baseFiltered.forEach(o => {
            const colors = getOrderColorsList(o);
            colors.forEach(cName => {
                if (!colorGroups.has(cName)) {
                    colorGroups.set(cName, {
                        colorName: cName,
                        orders: [],
                        totalWeight: 0,
                        totalUnits: 0,
                        unhandledCount: 0
                    });
                }
                const cg = colorGroups.get(cName);
                cg.orders.push(o);
                (o.items || []).forEach(it => {
                    const itemCol = String(it.color || o.defaultColor || 'לבן').trim();
                    if (itemCol === cName) {
                        cg.totalWeight += Number(it.weight) || 0;
                        cg.totalUnits += Number(it.qty) || 0;
                    }
                });
                const stId = getStageMeta(o.status).id;
                if (stId === 'לא טופל') cg.unhandledCount++;
            });
        });

        const headerInfo = document.createElement('div');
        headerInfo.style.cssText = 'font-size:0.92rem; color:#334155; margin-bottom:10px; font-weight:bold;';
        headerInfo.innerHTML = `🎨 בחר צבע מתוך הרשימה כדי לראות את כל ההזמנות של אותו צבע (${colorGroups.size} צבעים):`;
        listEl.appendChild(headerInfo);

        Array.from(colorGroups.values()).forEach(cg => {
            const orderNumsStr = cg.orders.map(o => `#${o.orderNumber} (${o.businessName})`).join(' | ');
            const row = document.createElement('div');
            row.className = 'supplier-group-row';
            row.onclick = () => selectSupplierColorGroup(cg.colorName);
            row.innerHTML = `
                <div style="flex:1; min-width:240px;">
                    <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:4px;">
                        <span style="font-size:1.15rem; font-weight:bold; color:#002060;">🎨 צבע: ${escapeXml(cg.colorName)}</span>
                        <span style="font-size:0.86rem; background:#f1f5f9; padding:3px 9px; border-radius:8px; color:#334155;">📦 ${cg.orders.length} הזמנות בצבע זה</span>
                    </div>
                    <div style="font-size:0.86rem; color:#334155;">
                        🏢 הזמנות ולקוחות: <b>${escapeXml(orderNumsStr)}</b> &nbsp;|&nbsp; ⚖️ משקל בצבע זה: <b>${cg.totalWeight.toFixed(2)} ק״ג</b> (${cg.totalUnits} יח')
                    </div>
                </div>
                <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                    ${cg.unhandledCount > 0 ? `<span class="status-badge st-unhandled">🔴 ${cg.unhandledCount} לא טופל</span>` : ''}
                    <button type="button" class="btn-mgr-edit" style="background:#002060; padding:9px 16px; font-size:0.9rem;">📂 הצג הזמנות בצבע ${escapeXml(cg.colorName)} (${cg.orders.length}) ⬅️</button>
                </div>
            `;
            listEl.appendChild(row);
        });
        return;
    }

    if (supplierViewMode === 'by_order_num') {
        const sorted = [...baseFiltered].sort((a, b) => {
            const seqA = Number(a.orderSeq) || parseInt(String(a.orderNumber).replace(/\D/g, ''), 10) || 0;
            const seqB = Number(b.orderSeq) || parseInt(String(b.orderNumber).replace(/\D/g, ''), 10) || 0;
            return supplierOrderSortAsc ? (seqA - seqB) : (seqB - seqA);
        });

        const sortBar = document.createElement('div');
        sortBar.style.cssText = 'display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:8px;';
        sortBar.innerHTML = `
            <span style="font-size:0.92rem; color:#334155; font-weight:bold;">🔢 כל ההזמנות ממוינות לפי מספר הזמנה (${sorted.length} הזמנות):</span>
            <button type="button" onclick="supplierOrderSortAsc = !supplierOrderSortAsc; renderAdminOrdersRepository();" style="background:#fff; color:#002060; border:1.5px solid #002060; padding:6px 14px; border-radius:8px; font-weight:bold; font-size:0.84rem; cursor:pointer;">
                ${supplierOrderSortAsc ? '⬆️ ממוין מהישן לחדש (KG-1001 ⬅️) - לחץ להיפוך' : '⬇️ ממוין מהחדש לישן (האחרונה בראש) - לחץ להיפוך'}
            </button>
        `;
        listEl.appendChild(sortBar);

        sorted.forEach(o => {
            listEl.appendChild(buildSupplierDetailedOrderCardElement(o));
        });
    }
}


// =========================================================
// מערכת צ'אט אונליין דו-כיוונית בזמן אמת (מובייל <-> מחשב) בסגנון וואטסאפ
// כולל:
// 1. עמידות לעומסים (IndexedDB לקבצים/תמונות + מונה גרסה O(1) + חלוקה לחבילות בענן + חלונית טעינה)
// 2. זרם SSE רציף עם התחברות מחדש אוטומטית (ללא חסימות 429!)
// 3. העלאת תמונה (עם דחיסה אוטומטית) או מסמך מהלקוח
// 4. עריכה או מחיקת הודעה עד 10 דקות מרגע השליחה (בלי שהסנכרון ידרוס את תיבת העריכה)
// =========================================================
const STORAGE_KEY_CHAT_ACTIVE_THREAD = 'klil_golan_active_chat_thread_v1';
const STORAGE_KEY_CHAT_REV = 'klil_golan_chat_rev_v1';
const CHAT_CLOUD_TOPIC = 'klil_golan_orderprofiles_chat_v3_9f4a2c8e1b';
const CHAT_EDIT_WINDOW_MS = 10 * 60 * 1000; // 10 דקות לעריכה או מחיקה של הודעה
const CHAT_MAX_RENDER_WINDOW = 70; // תצוגת 70 הודעות אחרונות כברירת מחדל לעמידות בעומס
const CHAT_MAX_DOC_BYTES = 1500 * 1024; // מקסימום 1.5MB למסמך

let chatMessagesList = [];
let _chatMessagesLoaded = false;
let _lastChatRevSig = '';
let activeAdminChatThreadUsername = 'לקוח1';
let customerReplyTargetMsg = null;
let adminReplyTargetMsg = null;
let pendingCustomerAttachment = null;
let pendingAdminAttachment = null;
let liveChatBroadcastChannel = null;
let _chatCloudEventSource = null;
let _chatCloudReconnectTimer = null;
let _chatCloudReconnectDelayMs = 3000;
let _chatCloudLastPollTime = 0;
let _chatCloudStatus = 'connecting'; // 'connected' | 'connecting' | 'offline'
let _chatRenderLimitByThread = {};
const _incomingChunkBuffer = {};

window._klilPersistentMicStream = null;
window._klilMicAcquirePromise = null;
window._klilMicFallbackOnly = false;
window._klilGetUserMediaCallCount = 0;

const _heChatDateFormatter = (typeof Intl !== 'undefined' && Intl.DateTimeFormat)
    ? new Intl.DateTimeFormat('he-IL', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : null;
function getFastChatTimestamp() {
    return _heChatDateFormatter ? _heChatDateFormatter.format(new Date()) : new Date().toLocaleString('he-IL');
}

function getMessageSentAtMs(msg) {
    if (!msg) return 0;
    if (Number(msg.sentAtMs) > 0) return Number(msg.sentAtMs);
    const idNum = Number(msg.id);
    return idNum > 1700000000000 ? idNum : 0;
}

function canModifyChatMessage(msg, viewerRole) {
    if (!msg || msg.deleted) return false;
    if (viewerRole !== 'customer') return false; // בצד המנהל אין "ערוך" ו"מחק", רק "השב" (15.12.2026, לבקשת יורם)
    if (msg.senderRole !== viewerRole) return false;
    const sentMs = getMessageSentAtMs(msg);
    if (!sentMs) return false;
    return (Date.now() - sentMs) <= CHAT_EDIT_WINDOW_MS;
}
window.canModifyChatMessage = canModifyChatMessage;

function isChatEditingInProgress() {
    return !!document.querySelector('.wa-inline-edit-input');
}

function formatBytesShort(bytes) {
    const b = Number(bytes) || 0;
    if (b < 1024) return b + ' B';
    if (b < 1024 * 1024) return Math.round(b / 1024) + ' KB';
    return (b / (1024 * 1024)).toFixed(2) + ' MB';
}

// =========================================================
// IndexedDB לאחסון הודעות כבדות וקבצים/תמונות ללא הגבלת 5MB של localStorage
// =========================================================
let _chatIdbPromise = null;
function openChatIndexedDB() {
    if (_chatIdbPromise) return _chatIdbPromise;
    if (typeof window.indexedDB === 'undefined') return Promise.resolve(null);
    _chatIdbPromise = new Promise((resolve) => {
        try {
            const req = window.indexedDB.open('klil_golan_chat_db_v1', 1);
            req.onupgradeneeded = function(ev) {
                const db = ev.target.result;
                if (!db.objectStoreNames.contains('kv')) {
                    db.createObjectStore('kv');
                }
            };
            req.onsuccess = function(ev) { resolve(ev.target.result); };
            req.onerror = function() { resolve(null); };
        } catch (e) { resolve(null); }
    });
    return _chatIdbPromise;
}

async function saveChatListToIndexedDB(list) {
    try {
        const db = await openChatIndexedDB();
        if (!db) return;
        const tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(list, 'messages_v1');
    } catch (e) {}
}

async function hydrateChatListFromIndexedDB() {
    try {
        const db = await openChatIndexedDB();
        if (!db) return;
        const tx = db.transaction('kv', 'readonly');
        const req = tx.objectStore('kv').get('messages_v1');
        req.onsuccess = function() {
            const idbList = req.result;
            if (Array.isArray(idbList) && idbList.length > 0) {
                const byId = new Map();
                idbList.forEach(m => { if (m && m.id) byId.set(Number(m.id), m); });
                chatMessagesList.forEach(m => {
                    if (!m || !m.id) return;
                    const existing = byId.get(Number(m.id));
                    if (!existing || (Number(m.editedAtMs) || 0) >= (Number(existing.editedAtMs) || 0) || m.deleted) {
                        byId.set(Number(m.id), {
                            ...existing,
                            ...m,
                            attachment: m.attachment || (existing ? existing.attachment : null)
                        });
                    }
                });
                chatMessagesList = Array.from(byId.values()).sort((a, b) => Number(a.id) - Number(b.id));
                _chatMessagesLoaded = true;
                updateAllChatUnreadBadges();
                if (!isChatEditingInProgress()) refreshOpenChatViews();
            }
        };
    } catch (e) {}
}

function resolveCanonicalCustomerThread(rawKey) {
    if (!customersList || customersList.length === 0) loadCustomersData();
    const k = String(rawKey || '').trim();
    const kLow = k.toLowerCase();

    const isAdminAlias = (
        !k ||
        kLow.startsWith('מנהל:') ||
        kLow === String(ADMIN_USER || 'יורם').toLowerCase() ||
        kLow === 'yoram@gnz.co.il' ||
        (adminUsersList && adminUsersList.some(a => String(a.username || '').toLowerCase() === kLow))
    );

    if (isAdminAlias) {
        const savedThread = safeGetStorage(STORAGE_KEY_CHAT_ACTIVE_THREAD);
        const candidate = (savedThread && !String(savedThread).toLowerCase().startsWith('מנהל:'))
            ? savedThread
            : ((activeAdminChatThreadUsername && !String(activeAdminChatThreadUsername).toLowerCase().startsWith('מנהל:'))
                ? activeAdminChatThreadUsername
                : (customersList[0] ? customersList[0].username : 'לקוח1'));
        const foundCandidate = customersList.find(c =>
            String(c.username || '').toLowerCase() === String(candidate).toLowerCase() ||
            String(c.businessName || '').toLowerCase() === String(candidate).toLowerCase()
        );
        return foundCandidate || customersList[0] || {
            username: 'לקוח1',
            businessName: 'אלומיניום הגולן בע״מ',
            contactName: 'דוד כהן',
            phone: '0500000000'
        };
    }

    const kDigits = normalizePhoneDigits(k);
    const found = customersList.find(c =>
        String(c.username || '').toLowerCase() === kLow ||
        String(c.businessName || '').toLowerCase() === kLow ||
        (kDigits && kDigits.length >= 7 && normalizePhoneDigits(c.phone || '') === kDigits)
    );
    if (found) return found;

    return {
        username: k,
        businessName: k,
        contactName: '',
        phone: ''
    };
}
window.resolveCanonicalCustomerThread = resolveCanonicalCustomerThread;

function doesChatMessageBelongToThread(msg, threadKey) {
    if (!msg) return false;
    const cust = resolveCanonicalCustomerThread(threadKey);
    const uKey = String(cust.username || '').trim().toLowerCase();
    const bKey = String(cust.businessName || '').trim().toLowerCase();
    const pDigits = normalizePhoneDigits(cust.phone || '');

    const mUser = String(msg.threadUsername || '').trim().toLowerCase();
    const mBiz = String(msg.businessName || '').trim().toLowerCase();
    const mDigits = normalizePhoneDigits(msg.threadUsername || '');

    if (uKey && (mUser === uKey || mBiz === uKey)) return true;
    if (bKey && (mBiz === bKey || mUser === bKey)) return true;
    if (pDigits && pDigits.length >= 7 && mDigits === pDigits) return true;
    return false;
}
window.doesChatMessageBelongToThread = doesChatMessageBelongToThread;

function setAdminChatMobileView(mode) {
    const splitEl = document.getElementById('adminChatSplitLayout') || document.querySelector('#mgrTabChat .admin-chat-split-layout');
    if (!splitEl) return;
    if (mode === 'list') {
        splitEl.classList.add('mobile-show-threads');
    } else {
        splitEl.classList.remove('mobile-show-threads');
    }
}
window.setAdminChatMobileView = setAdminChatMobileView;

// =========================================================
// דחיסת תמונות וטיפול בהעלאת קבצים (תמונה או מסמך)
// =========================================================
function compressImageFileToDataUri(file, maxDim = 1000, quality = 0.74) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = function(ev) {
            const img = new Image();
            img.onload = function() {
                let w = img.width;
                let h = img.height;
                if (w > maxDim || h > maxDim) {
                    if (w >= h) {
                        h = Math.round((h * maxDim) / w);
                        w = maxDim;
                    } else {
                        w = Math.round((w * maxDim) / h);
                        h = maxDim;
                    }
                }
                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, w, h);
                resolve(canvas.toDataURL('image/jpeg', quality));
            };
            img.onerror = function() { resolve(ev.target.result); };
            img.src = ev.target.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

async function handleChatFileSelected(role, inputEl) {
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    const isImage = /^image\//i.test(file.type) || /\.(png|jpe?g|gif|webp|bmp)$/i.test(file.name);

    try {
        let dataUri = '';
        let finalSize = file.size;
        if (isImage) {
            dataUri = await compressImageFileToDataUri(file, 1000, 0.72);
            finalSize = Math.round((dataUri.length * 3) / 4);
        } else {
            if (file.size > CHAT_MAX_DOC_BYTES) {
                showToast(`המסמך גדול מדי (${formatBytesShort(file.size)}). הגודל המרבי לשליחה בצ'אט הוא 1.5MB.`, 'error');
                inputEl.value = '';
                return;
            }
            dataUri = await new Promise((resolve, reject) => {
                const r = new FileReader();
                r.onload = () => resolve(r.result);
                r.onerror = reject;
                r.readAsDataURL(file);
            });
        }

        const attObj = {
            name: file.name,
            mimeType: isImage ? 'image/jpeg' : (file.type || 'application/octet-stream'),
            sizeBytes: finalSize,
            isImage: isImage,
            dataUri: dataUri
        };

        if (role === 'customer') {
            pendingCustomerAttachment = attObj;
            const bar = document.getElementById('custChatPendingAttachmentBar');
            const lbl = document.getElementById('custChatPendingAttachmentLabel');
            if (bar && lbl) {
                lbl.textContent = `${isImage ? '🖼️ תמונה' : '📄 מסמך'}: ${file.name} (${formatBytesShort(finalSize)})`;
                bar.style.display = 'flex';
            }
        } else {
            pendingAdminAttachment = attObj;
        }
    } catch (e) {
        showToast('שגיאה בקריאת הקובץ. נסה קובץ אחר.', 'error');
    }
    inputEl.value = '';
}
window.handleChatFileSelected = handleChatFileSelected;

function clearPendingChatAttachment(role) {
    if (role === 'customer') {
        pendingCustomerAttachment = null;
        const bar = document.getElementById('custChatPendingAttachmentBar');
        if (bar) bar.style.display = 'none';
    } else {
        pendingAdminAttachment = null;
    }
}
window.clearPendingChatAttachment = clearPendingChatAttachment;

function openChatAttachmentPreview(msgId) {
    loadChatMessagesData(false);
    const msg = chatMessagesList.find(m => Number(m.id) === Number(msgId));
    if (!msg || !msg.attachment || !msg.attachment.dataUri) {
        showToast('הקובץ אינו זמין לתצוגה.', 'error');
        return;
    }
    const a = msg.attachment;
    if (a.isImage) {
        const w = window.open('', '_blank');
        if (w) {
            w.document.write(`<html dir="rtl"><head><title>${escapeXml(a.name)}</title></head><body style="margin:0;background:#111;display:flex;align-items:center;justify-content:center;min-height:100vh;"><img src="${a.dataUri}" style="max-width:98vw;max-height:98vh;object-fit:contain;"></body></html>`);
            w.document.close();
        }
    } else {
        const link = document.createElement('a');
        link.href = a.dataUri;
        link.download = a.name || 'document';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
}
window.openChatAttachmentPreview = openChatAttachmentPreview;

// =========================================================
// מנגנון סנכרון ענן חי בין מכשירים (טלפון <-> מחשב) עם חבילות ו-SSE רציף
// =========================================================
function updateCloudConnectionIndicators() {
    const labelText = _chatCloudStatus === 'connected'
        ? '🟢 מחובר בזמן אמת'
        : (_chatCloudStatus === 'connecting' ? '🟡 מתחבר...' : '🔴 מתחדש...');
    document.querySelectorAll('.wa-cloud-status-pill').forEach(el => {
        el.textContent = labelText;
    });
}

function applyCloudChatPacket(pkt) {
    if (!pkt || typeof pkt !== 'object') return false;

    // תמיכה בהרכבת חבילות (Chunking) עבור תמונות ומסמכים גדולים
    if (pkt.op === 'chunk' && pkt.groupId) {
        const g = _incomingChunkBuffer[pkt.groupId] || { total: pkt.total, parts: {} };
        g.parts[pkt.idx] = pkt.data;
        _incomingChunkBuffer[pkt.groupId] = g;
        if (Object.keys(g.parts).length === g.total) {
            let joined = '';
            for (let i = 0; i < g.total; i++) joined += (g.parts[i] || '');
            delete _incomingChunkBuffer[pkt.groupId];
            try {
                const fullPkt = JSON.parse(joined);
                return applyCloudChatPacket(fullPkt);
            } catch (e) { return false; }
        }
        return false;
    }

    if (!_chatMessagesLoaded) loadChatMessagesData(false);
    let changed = false;

    if (pkt.op === 'upsert' && pkt.msg && pkt.msg.id) {
        const incoming = pkt.msg;
        const idx = chatMessagesList.findIndex(m => Number(m.id) === Number(incoming.id));
        const canon = resolveCanonicalCustomerThread(incoming.threadUsername || incoming.businessName);
        const normalized = {
            ...incoming,
            sentAtMs: getMessageSentAtMs(incoming) || Date.now(),
            threadUsername: canon.username,
            businessName: incoming.businessName || canon.businessName
        };
        if (idx === -1) {
            chatMessagesList.push(normalized);
            chatMessagesList.sort((a, b) => Number(a.id) - Number(b.id));
            changed = true;
        } else {
            const cur = chatMessagesList[idx];
            if (normalized.deleted && !cur.deleted) {
                cur.deleted = true;
                cur.deletedAtMs = normalized.deletedAtMs || Date.now();
                changed = true;
            } else if ((Number(normalized.editedAtMs) || 0) > (Number(cur.editedAtMs) || 0)) {
                cur.textContent = normalized.textContent;
                cur.edited = true;
                cur.editedAtMs = normalized.editedAtMs;
                changed = true;
            }
        }
    } else if (pkt.op === 'edit' && pkt.id) {
        const cur = chatMessagesList.find(m => Number(m.id) === Number(pkt.id));
        if (cur && !cur.deleted && (Number(pkt.editedAtMs) || 0) >= (Number(cur.editedAtMs) || 0)) {
            if (cur.textContent !== pkt.textContent || !cur.edited) {
                cur.textContent = pkt.textContent;
                cur.edited = true;
                cur.editedAtMs = pkt.editedAtMs || Date.now();
                changed = true;
            }
        }
    } else if (pkt.op === 'delete' && pkt.id) {
        const cur = chatMessagesList.find(m => Number(m.id) === Number(pkt.id));
        if (cur && !cur.deleted) {
            cur.deleted = true;
            cur.deletedAtMs = pkt.deletedAtMs || Date.now();
            changed = true;
        }
    } else if (pkt.op === 'img_decisions' && Array.isArray(pkt.rejectedIds)) {
        const newDec = {};
        pkt.rejectedIds.forEach(id => { newDec[String(id)] = false; });
        safeSetStorage('klil_golan_profile_img_decisions_v1', JSON.stringify(newDec));
        applyProfileImageApprovalDecisions(false);
        if (document.getElementById('mgrTabList')?.style.display !== 'none' && typeof renderMgrProfileList === 'function') {
            renderMgrProfileList();
        }
        return false;
    } else if (pkt.op === 'read' && pkt.threadUsername) {
        for (let i = 0; i < chatMessagesList.length; i++) {
            const m = chatMessagesList[i];
            if (doesChatMessageBelongToThread(m, pkt.threadUsername)) {
                if (pkt.readerRole === 'admin' && m.senderRole === 'customer' && !m.readByAdmin) {
                    m.readByAdmin = true;
                    changed = true;
                } else if (pkt.readerRole === 'customer' && m.senderRole === 'admin' && !m.readByCustomer) {
                    m.readByCustomer = true;
                    changed = true;
                }
            }
        }
    }

    if (changed) {
        saveChatMessagesData(false, true);
        if (!isChatEditingInProgress()) {
            refreshOpenChatViews();
        }
    }
    return changed;
}
window.applyCloudChatPacket = applyCloudChatPacket;

async function publishCloudChatPacket(pkt) {
    return; // בוטל: ntfy.sh הוא שירות ציבורי. הצ'אט מסונכרן דרך השרת (klil-sync.js)
    try {
        const rawJson = JSON.stringify(pkt);
        if (rawJson.length <= 3200) {
            await fetch('https://ntfy.sh/' + CHAT_CLOUD_TOPIC, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
                body: rawJson
            });
            return;
        }
        // פיצול לחבילות קטנות של 2.8KB עבור קבצים/תמונות כדי שיעברו חלק בענן!
        const chunkSize = 2800;
        const total = Math.ceil(rawJson.length / chunkSize);
        const groupId = 'g_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
        for (let i = 0; i < total; i++) {
            const chunkPkt = {
                op: 'chunk',
                groupId,
                idx: i,
                total,
                data: rawJson.slice(i * chunkSize, (i + 1) * chunkSize)
            };
            await fetch('https://ntfy.sh/' + CHAT_CLOUD_TOPIC, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
                body: JSON.stringify(chunkPkt)
            });
        }
    } catch (e) {}
}

async function pollCloudChatMessages(sinceWindow = '12h') {
    return false; // בוטל: הצ'אט נמשך מהשרת (klil-sync.js)
    const now = Date.now();
    if (now - _chatCloudLastPollTime < 8000) return; // מניעת הצפת בקשות 429!
    _chatCloudLastPollTime = now;
    try {
        const res = await fetch(`https://ntfy.sh/${CHAT_CLOUD_TOPIC}/json?poll=1&since=${sinceWindow}`, {
            method: 'GET',
            cache: 'no-store'
        });
        if (!res.ok) return;
        const text = await res.text();
        if (!text) return;
        const lines = text.trim().split(String.fromCharCode(10));
        for (let i = 0; i < lines.length; i++) {
            try {
                const ev = JSON.parse(lines[i]);
                if (ev && ev.event === 'message' && ev.message) {
                    const pkt = JSON.parse(ev.message);
                    applyCloudChatPacket(pkt);
                }
            } catch (errLine) {}
        }
    } catch (e) {}
}

function scheduleCloudChatReconnect() {
    if (_chatCloudReconnectTimer) return;
    _chatCloudReconnectTimer = setTimeout(() => {
        _chatCloudReconnectTimer = null;
        startCloudChatRealtimeStream(true);
    }, _chatCloudReconnectDelayMs);
    _chatCloudReconnectDelayMs = Math.min(30000, _chatCloudReconnectDelayMs * 2);
}

function startCloudChatRealtimeStream(forceRestart = false) {
    return; // בוטל: עדכון חי מגיע מהשרת (klil-sync.js)
    if (typeof window.EventSource !== 'function') return;
    if (_chatCloudEventSource && !forceRestart) {
        if (_chatCloudEventSource.readyState === 0 || _chatCloudEventSource.readyState === 1) return;
    }
    if (_chatCloudEventSource) {
        try { _chatCloudEventSource.close(); } catch (e) {}
        _chatCloudEventSource = null;
    }
    _chatCloudStatus = 'connecting';
    updateCloudConnectionIndicators();
    try {
        const es = new window.EventSource(`https://ntfy.sh/${CHAT_CLOUD_TOPIC}/sse?since=12h`);
        es.onopen = function() {
            _chatCloudStatus = 'connected';
            _chatCloudReconnectDelayMs = 3000;
            updateCloudConnectionIndicators();
        };
        es.onmessage = function(ev) {
            _chatCloudStatus = 'connected';
            try {
                const parsedEv = JSON.parse(ev.data);
                if (parsedEv && parsedEv.event === 'message' && parsedEv.message) {
                    const pkt = JSON.parse(parsedEv.message);
                    applyCloudChatPacket(pkt);
                }
            } catch (e) {}
        };
        es.onerror = function() {
            _chatCloudStatus = 'offline';
            updateCloudConnectionIndicators();
            try { es.close(); } catch (e) {}
            _chatCloudEventSource = null;
            scheduleCloudChatReconnect();
        };
        _chatCloudEventSource = es;
    } catch (e) {
        _chatCloudStatus = 'offline';
        scheduleCloudChatReconnect();
    }
}

document.addEventListener('visibilitychange', function() {
    if (!document.hidden) {
        startCloudChatRealtimeStream(false);
        pollCloudChatMessages('12h');
    }
});
window.addEventListener('online', function() {
    startCloudChatRealtimeStream(true);
    pollCloudChatMessages('12h');
});

try {
    if (typeof window.BroadcastChannel === 'function') {
        liveChatBroadcastChannel = new window.BroadcastChannel('klil_golan_live_chat_v1');
        liveChatBroadcastChannel.onmessage = function(ev) {
            if (ev && ev.data && ev.data.activeThread) {
                activeAdminChatThreadUsername = resolveCanonicalCustomerThread(ev.data.activeThread).username;
            }
            loadChatMessagesData(true);
            updateAllChatUnreadBadges();
            if (!isChatEditingInProgress()) refreshOpenChatViews();
        };
    }
} catch (e) {}

window.addEventListener('storage', function(ev) {
    if (!ev || ev.key === STORAGE_KEY_CHAT_MESSAGES || ev.key === STORAGE_KEY_CHAT_REV || ev.key === STORAGE_KEY_CHAT_ACTIVE_THREAD) {
        const savedActive = safeGetStorage(STORAGE_KEY_CHAT_ACTIVE_THREAD);
        if (savedActive) {
            activeAdminChatThreadUsername = resolveCanonicalCustomerThread(savedActive).username;
        }
        loadChatMessagesData(true);
        updateAllChatUnreadBadges();
        if (!isChatEditingInProgress()) refreshOpenChatViews();
    }
});

// בדיקה מקומית מהירה O(1) כל 400ms (דרך מונה גרסה זעיר) + גיבוי ענן רק אם SSE מנותק
let _cloudPollTick = 0;
setInterval(function() {
    try {
        const revSig = safeGetStorage(STORAGE_KEY_CHAT_REV) || '';
        if (revSig && revSig !== _lastChatRevSig) {
            _lastChatRevSig = revSig;
            const savedActive = safeGetStorage(STORAGE_KEY_CHAT_ACTIVE_THREAD);
            if (savedActive) {
                activeAdminChatThreadUsername = resolveCanonicalCustomerThread(savedActive).username;
            }
            loadChatMessagesData(true);
            updateAllChatUnreadBadges();
            if (!isChatEditingInProgress()) refreshOpenChatViews();
        }
        _cloudPollTick++;
        const sseHealthy = _chatCloudEventSource && _chatCloudEventSource.readyState === 1;
        if (!sseHealthy && _cloudPollTick % 60 === 0) {
            startCloudChatRealtimeStream(false);
            pollCloudChatMessages('10m');
        }
    } catch (e) {}
}, 400);

setInterval(function() {
    const anyChatOpen = (
        document.getElementById('customerChatModalOverlay')?.style.display === 'flex' ||
        document.getElementById('mgrTabChat')?.style.display === 'flex'
    );
    if (anyChatOpen && !isChatEditingInProgress()) {
        refreshOpenChatViews();
    }
}, 15000);

async function syncChatMessagesWithSupabase() {
    // אין גישה ישירה לטבלת chat_messages מהדפדפן (הטבלה נעולה).
    // הצ'אט נמשך דרך klil_chat_list עם טוקן התחברות (klil-sync.js מחליף את הפונקציה הזו).
    if (typeof window.syncChatMessagesWithSupabase === 'function' && window.syncChatMessagesWithSupabase !== syncChatMessagesWithSupabase) {
        return window.syncChatMessagesWithSupabase();
    }
}

async function pushSingleChatMessageToSupabase(msg) {
    // אין כתיבה ישירה לטבלת chat_messages מהדפדפן (הטבלה נעולה).
    // ההודעה נשלחת דרך klil_chat_upsert עם טוקן התחברות (klil-sync.js מחליף את הפונקציה הזו).
    if (typeof window.pushSingleChatMessageToSupabase === 'function' && window.pushSingleChatMessageToSupabase !== pushSingleChatMessageToSupabase) {
        return window.pushSingleChatMessageToSupabase(msg);
    }
}

function loadChatMessagesData(forceReload = false) {
    if (_chatMessagesLoaded && !forceReload && Array.isArray(chatMessagesList) && chatMessagesList.length > 0) {
        return chatMessagesList;
    }
    try {
        const raw = safeGetStorage(STORAGE_KEY_CHAT_MESSAGES);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) {
                const existingAttById = {};
                chatMessagesList.forEach(m => {
                    if (m && m.id && m.attachment && m.attachment.dataUri) {
                        existingAttById[Number(m.id)] = m.attachment;
                    }
                });
                chatMessagesList = parsed
                    .filter(m => m && m.messageType !== 'voice')
                    .map(m => {
                        const canon = resolveCanonicalCustomerThread(m.threadUsername || m.businessName);
                        const att = m.attachment || existingAttById[Number(m.id)] || null;
                        return {
                            ...m,
                            attachment: att,
                            sentAtMs: getMessageSentAtMs(m),
                            threadUsername: canon.username,
                            businessName: canon.businessName || m.businessName || canon.username
                        };
                    });
                _chatMessagesLoaded = true;
                return chatMessagesList;
            }
        }
    } catch (e) {}

    chatMessagesList = [
    ];
    _chatMessagesLoaded = true;
    flushChatMessagesToStorage(false);
    return chatMessagesList;
}

function flushChatMessagesToStorage(broadcastNow = true, activeThreadOverride = '') {
    try {
        const revSig = Date.now() + ':' + chatMessagesList.length;
        _lastChatRevSig = revSig;
        safeSetStorage(STORAGE_KEY_CHAT_REV, revSig);
        if (activeThreadOverride) {
            safeSetStorage(STORAGE_KEY_CHAT_ACTIVE_THREAD, activeThreadOverride);
        }
        // שמירה מלאה ב-IndexedDB (ללא מגבלת 5MB)
        saveChatListToIndexedDB(chatMessagesList);
        // שמירה קלה ב-localStorage (200 הודעות אחרונות, בלי Base64 ענק אם יש חריגת מכסה)
        const recentSlice = chatMessagesList.slice(-200);
        try {
            safeSetStorage(STORAGE_KEY_CHAT_MESSAGES, JSON.stringify(recentSlice));
        } catch (quotaErr) {
            const liteSlice = recentSlice.map(m => m.attachment ? ({
                ...m,
                attachment: { ...m.attachment, dataUri: '' }
            }) : m);
            safeSetStorage(STORAGE_KEY_CHAT_MESSAGES, JSON.stringify(liteSlice));
        }
    } catch (e) {}
    if (broadcastNow && liveChatBroadcastChannel) {
        try {
            liveChatBroadcastChannel.postMessage({
                updatedAt: Date.now(),
                activeThread: activeThreadOverride || activeAdminChatThreadUsername || ''
            });
        } catch (e) {}
    }
}

function saveChatMessagesData(broadcastNow = true, immediate = true, activeThreadOverride = '') {
    _chatMessagesLoaded = true;
    flushChatMessagesToStorage(broadcastNow, activeThreadOverride);
    updateAllChatUnreadBadges();
}

function getCustomerThreadKey() {
    if (currentLoggedCustomer && !currentLoggedCustomer.isAdmin && currentLoggedCustomer.username) {
        return resolveCanonicalCustomerThread(currentLoggedCustomer.username).username;
    }
    const bName = (document.getElementById('businessName')?.value || '').trim();
    if (bName && !bName.startsWith('מנהל:')) {
        return resolveCanonicalCustomerThread(bName).username;
    }
    const savedActive = safeGetStorage(STORAGE_KEY_CHAT_ACTIVE_THREAD);
    if (savedActive && !String(savedActive).startsWith('מנהל:')) {
        return resolveCanonicalCustomerThread(savedActive).username;
    }
    return resolveCanonicalCustomerThread(activeAdminChatThreadUsername || 'לקוח1').username;
}
window.getCustomerThreadKey = getCustomerThreadKey;

function switchCustomerChatThreadFromHeader(newUsername) {
    const canon = resolveCanonicalCustomerThread(newUsername);
    activeAdminChatThreadUsername = canon.username;
    safeSetStorage(STORAGE_KEY_CHAT_ACTIVE_THREAD, canon.username);
    markThreadReadByCustomer(canon.username);
    renderCustomerChatMessages();
    if (document.getElementById('mgrTabChat')?.style.display === 'flex') {
        renderAdminChatFullView();
    }
}
window.switchCustomerChatThreadFromHeader = switchCustomerChatThreadFromHeader;

function getUnreadCountForCustomer(threadUser) {
    if (!_chatMessagesLoaded) loadChatMessagesData(false);
    let count = 0;
    for (let i = 0; i < chatMessagesList.length; i++) {
        const m = chatMessagesList[i];
        if (!m.deleted && m.senderRole === 'admin' && !m.readByCustomer && doesChatMessageBelongToThread(m, threadUser)) {
            count++;
        }
    }
    return count;
}

function getTotalUnreadCountForAdmins() {
    if (!_chatMessagesLoaded) loadChatMessagesData(false);
    let count = 0;
    for (let i = 0; i < chatMessagesList.length; i++) {
        const m = chatMessagesList[i];
        if (!m.deleted && m.senderRole === 'customer' && !m.readByAdmin) {
            count++;
        }
    }
    return count;
}

function getThreadUnreadCountForAdmins(threadUser) {
    if (!_chatMessagesLoaded) loadChatMessagesData(false);
    let count = 0;
    for (let i = 0; i < chatMessagesList.length; i++) {
        const m = chatMessagesList[i];
        if (!m.deleted && m.senderRole === 'customer' && !m.readByAdmin && doesChatMessageBelongToThread(m, threadUser)) {
            count++;
        }
    }
    return count;
}

function markThreadReadByCustomer(threadUser) {
    if (!_chatMessagesLoaded) loadChatMessagesData(false);
    let changed = false;
    for (let i = 0; i < chatMessagesList.length; i++) {
        const m = chatMessagesList[i];
        if (!m.deleted && m.senderRole === 'admin' && !m.readByCustomer && doesChatMessageBelongToThread(m, threadUser)) {
            m.readByCustomer = true;
            changed = true;
        }
    }
    if (changed) {
        saveChatMessagesData(true, true);
        publishCloudChatPacket({ op: 'read', threadUsername: threadUser, readerRole: 'customer' });
    }
}

function markThreadReadByAdmin(threadUser) {
    if (!_chatMessagesLoaded) loadChatMessagesData(false);
    let changed = false;
    for (let i = 0; i < chatMessagesList.length; i++) {
        const m = chatMessagesList[i];
        if (!m.deleted && m.senderRole === 'customer' && !m.readByAdmin && doesChatMessageBelongToThread(m, threadUser)) {
            m.readByAdmin = true;
            changed = true;
        }
    }
    if (changed) {
        saveChatMessagesData(true, true);
        publishCloudChatPacket({ op: 'read', threadUsername: threadUser, readerRole: 'admin' });
    }
}

function updateAllChatUnreadBadges() {
    if (!_chatMessagesLoaded) loadChatMessagesData(false);
    const floatingBtn = document.getElementById('floatingCustomerChatBtn');
    if (floatingBtn) {
        floatingBtn.style.display = currentLoggedCustomer ? 'inline-flex' : 'none';
    }
    const custThread = getCustomerThreadKey();
    const custUnread = getUnreadCountForCustomer(custThread);

    ['floatingChatUnreadBadge', 'welcomeChatUnreadBadge', 'bannerChatUnreadBadge'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.textContent = custUnread;
            el.style.display = custUnread > 0 ? 'inline-block' : 'none';
        }
    });

    const adminTotalUnread = getTotalUnreadCountForAdmins();
    const tabBadge = document.getElementById('adminChatUnreadTabBadge');
    if (tabBadge) {
        tabBadge.textContent = adminTotalUnread;
        tabBadge.style.background = adminTotalUnread > 0 ? '#dc2626' : '#16a34a';
    }
    const headerAlert = document.getElementById('supplierHeaderChatAlertBtn');
    if (headerAlert) {
        if (adminTotalUnread > 0) {
            headerAlert.style.display = 'inline-flex';
            headerAlert.innerHTML = `💬 ${adminTotalUnread} הודעות חדשות בצ'אט מלקוחות!`;
        } else {
            headerAlert.style.display = 'none';
        }
    }
}

function formatDurationClock(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
}

function buildWhatsAppBubbleHtml(msg, viewerRole) {
    if (!msg || msg.deleted) return '';
    const isCustMsg = msg.senderRole === 'customer';
    const rowSideClass = isCustMsg ? 'side-customer' : 'side-admin';
    const bubbleColorClass = isCustMsg ? 'bubble-customer' : 'bubble-admin';
    const senderBadge = isCustMsg
        ? `👤 ${escapeXml(msg.senderName)}`
        : `🏭 ${escapeXml(msg.senderName)}`;

    const qtNum = /^QT-\d+$/.test(String(msg.orderNumber || '')) ? String(msg.orderNumber) : '';
    const orderTagHtml = qtNum
        ? `<span class="wa-order-tag" title="הצעת מחיר">📝 הצעה #${escapeXml(qtNum)}</span>`
        : msg.orderNumber
        ? `<span class="wa-order-tag" onclick="viewOrderInExcelDirectly('${escapeXml(msg.orderNumber)}')" title="לחץ לצפייה בטופס הזמנה #${escapeXml(msg.orderNumber)}">📦 #${escapeXml(msg.orderNumber)}</span>`
        : '';
    // הצעת מחיר שהמנהל שלח: ללקוח יש כפתורי אישור / דחייה / תיקון (14.12.2026)
    const qtLatest = qtNum ? (window._klilQtLatest || {})[qtNum] : null;
    // מנהל רואה את אותו כרטיס מפורט, בלי כפתורי הלקוח
    // מנהל שצופה במסך הלקוח (בלי כניסת לקוח) רואה את הכרטיס בלי כפתורי הלקוח
    const qtAdmin = viewerRole !== 'customer' || (!klilCustToken() && !!klilAdminToken());
    const quoteActHtml = (qtNum && !isCustMsg)
        ? (qtLatest && Number(qtLatest) !== Number(msg.id)
            ? `<div style="margin:4px 0 2px 0; color:#64748b; font-size:0.78rem;">נשלחה גרסה חדשה של ההצעה הזאת בהמשך הצ׳אט.</div>`
            : `<div class="klil-qt-act" data-qt="${escapeXml(qtNum)}"${qtAdmin ? ' data-admin="1"' : ''} style="margin:6px 0 2px 0;">${klilQuoteActInner(qtNum, qtAdmin)}</div>`)
        : '';

    const quotedHtml = msg.replyToPreview
        ? `<div class="wa-quoted-box">↩️ <b>בתגובה ל:</b> ${escapeXml(msg.replyToPreview)}</div>`
        : '';

    let attachmentHtml = '';
    if (msg.attachment && msg.attachment.name) {
        if (msg.attachment.isImage && msg.attachment.dataUri) {
            attachmentHtml = `
                <div style="margin:4px 0 6px 0;">
                    <img src="${msg.attachment.dataUri}" onclick="openChatAttachmentPreview(${msg.id})" alt="${escapeXml(msg.attachment.name)}" style="max-width:100%; max-height:210px; border-radius:8px; border:1px solid rgba(0,0,0,0.12); cursor:pointer; display:block;">
                    <div style="font-size:0.72rem; color:#475569; margin-top:2px;">🖼️ ${escapeXml(msg.attachment.name)} (${formatBytesShort(msg.attachment.sizeBytes)})</div>
                </div>
            `;
        } else {
            attachmentHtml = `
                <div onclick="openChatAttachmentPreview(${msg.id})" style="margin:4px 0 6px 0; background:rgba(255,255,255,0.88); border:1px solid #94a3b8; border-radius:8px; padding:7px 10px; display:flex; align-items:center; justify-content:space-between; gap:8px; cursor:pointer;">
                    <div style="min-width:0;">
                        <div style="font-weight:bold; font-size:0.84rem; color:#002060; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">📄 ${escapeXml(msg.attachment.name)}</div>
                        <div style="font-size:0.72rem; color:#64748b;">${formatBytesShort(msg.attachment.sizeBytes)}</div>
                    </div>
                    <span style="background:#002060; color:#fff; padding:4px 9px; border-radius:6px; font-size:0.74rem; font-weight:bold; white-space:nowrap;">📥 פתח</span>
                </div>
            `;
        }
    }

    const textHtml = msg.textContent
        ? `<div class="wa-msg-text-body" data-msg-text-id="${msg.id}" style="font-size:0.92rem;${qtNum ? ' white-space:pre-line;' : ''}">${escapeXml(msg.textContent)}</div>`
        : `<div class="wa-msg-text-body" data-msg-text-id="${msg.id}" style="font-size:0.86rem;"></div>`;

    const isRead = isCustMsg ? !!msg.readByAdmin : !!msg.readByCustomer;
    const readTicksHtml = isRead
        ? `<span style="color:#0284c7; font-weight:bold;" title="נקרא">✓✓ נקרא</span>`
        : `<span style="color:#64748b;" title="נשלח">✓ נשלח</span>`;
    const editedTagHtml = msg.edited ? `<span style="color:#475569; font-style:italic; font-size:0.68rem;">(נערך)</span> ` : '';

    const canEditOrDel = canModifyChatMessage(msg, viewerRole);
    const editDelBtnsHtml = canEditOrDel
        ? `
            <button type="button" class="wa-reply-link-btn" onclick="startEditChatMessage('${viewerRole}', ${msg.id})" title="עריכת הודעה (עד 10 דקות מהשליחה)">✏️ ערוך</button>
            <button type="button" class="wa-reply-link-btn" style="color:#dc2626;" onclick="deleteChatMessage('${viewerRole}', ${msg.id})" title="מחיקת הודעה (עד 10 דקות מהשליחה)">🗑️ מחק</button>
          `
        : '';

    return `
        <div class="wa-msg-row ${rowSideClass}" data-msg-id="${msg.id}">
            <div class="wa-bubble ${bubbleColorClass}">
                <div class="wa-sender-header">
                    <span>${senderBadge}</span>
                    ${orderTagHtml}
                </div>
                ${quotedHtml}
                ${attachmentHtml}
                ${textHtml}
                ${quoteActHtml}
                <div class="wa-bubble-footer">
                    <span>🕒 ${escapeXml(msg.timestamp || '')} ${editedTagHtml}&nbsp; ${readTicksHtml}</span>
                    <div style="display:flex; align-items:center; gap:4px; flex-wrap:wrap;">
                        ${editDelBtnsHtml}
                        <button type="button" class="wa-reply-link-btn" onclick="setChatReplyTarget('${viewerRole}', ${msg.id})">↩️ השב</button>
                    </div>
                </div>
            </div>
        </div>
    `;
}

function loadMoreOlderMessagesForThread(threadKey) {
    const k = String(threadKey || '').toLowerCase();
    _chatRenderLimitByThread[k] = (_chatRenderLimitByThread[k] || CHAT_MAX_RENDER_WINDOW) + 70;
    refreshOpenChatViews();
}
window.loadMoreOlderMessagesForThread = loadMoreOlderMessagesForThread;

function startEditChatMessage(viewerRole, msgId) {
    loadChatMessagesData(false);
    const msg = chatMessagesList.find(m => Number(m.id) === Number(msgId));
    if (!msg || msg.deleted) return false;
    if (!canModifyChatMessage(msg, viewerRole)) {
        showToast('חלפו יותר מ-10 דקות משליחת ההודעה — לא ניתן עוד לערוך אותה.', 'error');
        refreshOpenChatViews();
        return false;
    }

    const canvasId = viewerRole === 'customer' ? 'customerChatMessagesCanvas' : 'adminChatMessagesCanvas';
    const textBody = document.querySelector(`#${canvasId} .wa-msg-row[data-msg-id="${msgId}"] .wa-msg-text-body`);
    if (!textBody) return false;

    textBody.innerHTML = `
        <div style="display:flex; flex-direction:column; gap:5px; margin-top:2px;">
            <input type="text" id="waEditInput_${msgId}" class="wa-inline-edit-input" value="${escapeXml(msg.textContent || '')}" onkeydown="if(event.key==='Enter'){ saveEditedChatMessage('${viewerRole}', ${msgId}); } else if(event.key==='Escape'){ cancelEditChatMessage(); }" style="width:100%; padding:6px 9px; border:1.5px solid #002060; border-radius:8px; font-size:0.9rem; box-sizing:border-box; background:#fff;">
            <div style="display:flex; gap:6px; justify-content:flex-end;">
                <button type="button" onclick="cancelEditChatMessage()" style="background:#e2e8f0; color:#334155; border:none; padding:4px 10px; border-radius:6px; font-size:0.78rem; font-weight:bold; cursor:pointer;">ביטול</button>
                <button type="button" onclick="saveEditedChatMessage('${viewerRole}', ${msgId})" style="background:#16a34a; color:#fff; border:none; padding:4px 12px; border-radius:6px; font-size:0.78rem; font-weight:bold; cursor:pointer;">💾 שמור</button>
            </div>
        </div>
    `;
    const inp = document.getElementById(`waEditInput_${msgId}`);
    if (inp) {
        inp.focus();
        inp.setSelectionRange(inp.value.length, inp.value.length);
    }
    return true;
}
window.startEditChatMessage = startEditChatMessage;

function cancelEditChatMessage() {
    document.querySelectorAll('.wa-inline-edit-input').forEach(el => el.classList.remove('wa-inline-edit-input'));
    refreshOpenChatViews();
}
window.cancelEditChatMessage = cancelEditChatMessage;

function saveEditedChatMessage(viewerRole, msgId, explicitNewText = null) {
    loadChatMessagesData(false);
    const msg = chatMessagesList.find(m => Number(m.id) === Number(msgId));
    if (!msg || msg.deleted) return false;
    if (!canModifyChatMessage(msg, viewerRole)) {
        showToast('חלפו יותר מ-10 דקות משליחת ההודעה — לא ניתן עוד לערוך אותה.', 'error');
        cancelEditChatMessage();
        return false;
    }
    const inp = document.getElementById(`waEditInput_${msgId}`);
    const newText = String(explicitNewText !== null ? explicitNewText : (inp ? inp.value : '')).trim();
    if (!newText && !msg.attachment) {
        showToast('לא ניתן לשמור הודעה ריקה. למחיקה לחץ על 🗑️ מחק.', 'error');
        return false;
    }

    if (inp) inp.classList.remove('wa-inline-edit-input');
    msg.textContent = newText;
    msg.edited = true;
    msg.editedAtMs = Date.now();

    saveChatMessagesData(true, true, msg.threadUsername);
    refreshOpenChatViews();
    if (document.getElementById('mgrTabChat')?.style.display === 'flex') {
        renderAdminChatSidebar();
    }

    publishCloudChatPacket({
        op: 'edit',
        id: msg.id,
        textContent: msg.textContent,
        edited: true,
        editedAtMs: msg.editedAtMs
    });
    pushSingleChatMessageToSupabase(msg);
    showToast('✏️ ההודעה עודכנה בהצלחה!', 'success');
    return true;
}
window.saveEditedChatMessage = saveEditedChatMessage;

async function deleteChatMessage(viewerRole, msgId) {
    loadChatMessagesData(false);
    const msg = chatMessagesList.find(m => Number(m.id) === Number(msgId));
    if (!msg || msg.deleted) return false;
    if (!canModifyChatMessage(msg, viewerRole)) {
        showToast('חלפו יותר מ-10 דקות משליחת ההודעה — לא ניתן עוד למחוק אותה.', 'error');
        refreshOpenChatViews();
        return false;
    }

    document.querySelectorAll('.wa-inline-edit-input').forEach(el => el.classList.remove('wa-inline-edit-input'));
    msg.deleted = true;
    msg.deletedAtMs = Date.now();

    saveChatMessagesData(true, true, msg.threadUsername);
    refreshOpenChatViews();
    if (document.getElementById('mgrTabChat')?.style.display === 'flex') {
        renderAdminChatSidebar();
    }

    publishCloudChatPacket({
        op: 'delete',
        id: msg.id,
        deleted: true,
        deletedAtMs: msg.deletedAtMs
    });

    // המחיקה נשלחת לשרת דרך klil-sync.js (עוטף את הפונקציה הזאת ושולח את ההודעה המסומנת כמחוקה)
    showToast('🗑️ ההודעה נמחקה!', 'info');
    return true;
}
window.deleteChatMessage = deleteChatMessage;

function appendSingleBubbleToCanvas(canvasId, msg, viewerRole) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || !msg || msg.deleted) return;
    if (!canvas.querySelector('.wa-msg-row')) {
        canvas.innerHTML = '';
    }
    const existing = canvas.querySelector(`.wa-msg-row[data-msg-id="${msg.id}"]`);
    if (existing) return;
    const qtN = String(msg.orderNumber || '');
    if (/^QT-\d+$/.test(qtN) && msg.senderRole !== 'customer') {
        window._klilQtLatest = window._klilQtLatest || {};
        window._klilQtLatest[qtN] = msg.id;
        canvas.querySelectorAll('.klil-qt-act[data-qt="' + qtN + '"]').forEach(el => { el.outerHTML = '<div style="margin:4px 0 2px 0; color:#64748b; font-size:0.78rem;">נשלחה גרסה חדשה של ההצעה הזאת בהמשך הצ׳אט.</div>'; });
        delete _klilQtStates[qtN];
    }
    const temp = document.createElement('div');
    temp.innerHTML = buildWhatsAppBubbleHtml(msg, viewerRole).trim();
    const node = temp.firstElementChild;
    if (node) {
        canvas.appendChild(node);
        canvas.scrollTop = canvas.scrollHeight;
        try { if (node.querySelector('.klil-qt-act')) klilQuoteChatSync(canvas, true); } catch (e) {}
    }
}

function setChatReplyTarget(viewerRole, msgId) {
    loadChatMessagesData(false);
    const found = chatMessagesList.find(m => Number(m.id) === Number(msgId) && !m.deleted);
    if (!found) return;
    const attNote = found.attachment ? (found.attachment.isImage ? '🖼️ תמונה ' : `📄 ${found.attachment.name} `) : '';
    const previewStr = `${found.senderName}: ${attNote}${String(found.textContent || '').slice(0, 60)}`;

    if (viewerRole === 'customer') {
        customerReplyTargetMsg = { id: found.id, preview: previewStr };
        const bar = document.getElementById('custChatReplyPreviewBar');
        const txt = document.getElementById('custChatReplyPreviewText');
        if (bar && txt) {
            txt.textContent = `↩️ משיב ל-${previewStr}`;
            bar.style.display = 'flex';
        }
        document.getElementById('custChatTextInput')?.focus();
    } else {
        adminReplyTargetMsg = { id: found.id, preview: previewStr };
        const bar = document.getElementById('adminChatReplyPreviewBar');
        const txt = document.getElementById('adminChatReplyPreviewText');
        if (bar && txt) {
            txt.textContent = `↩️ משיב ל-${previewStr}`;
            bar.style.display = 'flex';
        }
        document.getElementById('adminChatTextInput')?.focus();
    }
}
window.setChatReplyTarget = setChatReplyTarget;

function clearChatReplyTarget(viewerRole) {
    if (viewerRole === 'customer') {
        customerReplyTargetMsg = null;
        const bar = document.getElementById('custChatReplyPreviewBar');
        if (bar) bar.style.display = 'none';
    } else {
        adminReplyTargetMsg = null;
        const bar = document.getElementById('adminChatReplyPreviewBar');
        if (bar) bar.style.display = 'none';
    }
}
window.clearChatReplyTarget = clearChatReplyTarget;

function getCustomerChatDisplayName() {
    const custObj = resolveCanonicalCustomerThread(getCustomerThreadKey());
    const bName = custObj.businessName || custObj.username || 'לקוח';
    const cName = custObj.contactName && custObj.contactName !== bName ? ` (${custObj.contactName})` : '';
    return `${bName}${cName}`;
}

function updateCustomerChatHeaderTitle() {
    const custObj = resolveCanonicalCustomerThread(getCustomerThreadKey());
    const dispName = getCustomerChatDisplayName();
    const titleEl = document.getElementById('customerChatModalTitle');
    if (!titleEl) return;

    const statusBadge = `<span class="wa-cloud-status-pill" style="font-size:0.7rem; background:rgba(255,255,255,0.18); padding:1px 7px; border-radius:10px; font-weight:normal;">${_chatCloudStatus === 'connected' ? '🟢 מחובר בזמן אמת' : '🟡 מתחבר...'}</span>`;
    const isAdminSimulating = !!(isAdminAuthenticated && (!currentLoggedCustomer || currentLoggedCustomer.isAdmin));
    if (isAdminSimulating && customersList.length > 1) {
        const optsHtml = customersList.map(c =>
            `<option value="${escapeXml(c.username)}" ${String(c.username).toLowerCase() === String(custObj.username).toLowerCase() ? 'selected' : ''}>${escapeXml(c.businessName)}${c.contactName ? ' (' + escapeXml(c.contactName) + ')' : ''}</option>`
        ).join('');
        titleEl.innerHTML = `
            <span>💬 לקוח: <b id="customerChatHeaderCustName" style="color:#fde047;">${escapeXml(dispName)}</b></span>
            ${statusBadge}
            <select onchange="switchCustomerChatThreadFromHeader(this.value)" style="padding:2px 6px; border-radius:8px; border:1px solid #fde047; background:rgba(0,0,0,0.25); color:#fff; font-size:0.74rem; font-weight:bold; cursor:pointer;" title="החלף תצוגת לקוח">
                ${optsHtml}
            </select>
        `;
    } else {
        titleEl.innerHTML = `<span>💬 לקוח: <b id="customerChatHeaderCustName" style="color:#fde047;">${escapeXml(dispName)}</b></span> ${statusBadge}`;
    }
}

function openCustomerChatModal(preselectedOrderNum = '') {
    if (typeof window.ensureCatalogAndAdminUIReady === 'function') window.ensureCatalogAndAdminUIReady();
    loadChatMessagesData(true);
    const custObj = resolveCanonicalCustomerThread(getCustomerThreadKey());
    activeAdminChatThreadUsername = custObj.username;
    safeSetStorage(STORAGE_KEY_CHAT_ACTIVE_THREAD, custObj.username);
    markThreadReadByCustomer(custObj.username);
    updateCustomerChatHeaderTitle();

    const custOrders = ordersRepository.filter(o =>
        String(o.customerUsername || '').toLowerCase() === String(custObj.username).toLowerCase() ||
        o.businessName === custObj.businessName
    );
    const ordSel = document.getElementById('custChatOrderSelect');
    if (ordSel) {
        ordSel.innerHTML = `<option value="">📦 כל ההזמנות</option>` +
            custOrders.map(o => `<option value="${escapeXml(o.orderNumber)}">📦 #${escapeXml(o.orderNumber)} (${escapeXml(o.clientLabel || o.defaultColor || '')})</option>`).join('');
        if (preselectedOrderNum) ordSel.value = preselectedOrderNum;
    }

    renderCustomerChatMessages();
    const ov = document.getElementById('customerChatModalOverlay');
    if (ov) {
        // כפתור "חזור" בדפדפן/בטלפון סוגר את הצ'אט ולא מוציא למסך הפתיחה
        if (ov.style.display !== 'flex') pushInAppHistoryState('customer-chat');
        ov.style.display = 'flex';
    }
    startCloudChatRealtimeStream(false);
    pollCloudChatMessages('12h');
    syncChatMessagesWithSupabase();
}
window.openCustomerChatModal = openCustomerChatModal;

function closeCustomerChatModal() {
    const ov = document.getElementById('customerChatModalOverlay');
    if (ov) ov.style.display = 'none';
}
window.closeCustomerChatModal = closeCustomerChatModal;

function renderCustomerChatMessages() {
    if (isChatEditingInProgress()) return;
    loadChatMessagesData(false);
    updateCustomerChatHeaderTitle();
    const canvas = document.getElementById('customerChatMessagesCanvas');
    if (!canvas) return;
    const threadUser = getCustomerThreadKey();

    const allMsgs = chatMessagesList.filter(m => !m.deleted && doesChatMessageBelongToThread(m, threadUser));
    if (allMsgs.length === 0) {
        canvas.innerHTML = `
            <div style="text-align:center; padding:24px 16px; background:rgba(255,255,255,0.88); border-radius:12px; color:#334155; margin:auto;">
                <div style="font-size:1.8rem; margin-bottom:4px;">💬</div>
                <div style="font-weight:bold; color:#002060; font-size:0.96rem;">צ'אט ישיר מול מנהלי קליל גולן</div>
                <div style="font-size:0.84rem; margin-top:4px;">כתוב הודעה או צרף תמונה/מסמך למטה ומנהל ההזמנות יענה לך כאן אונליין.</div>
            </div>
        `;
        return;
    }

    const limit = _chatRenderLimitByThread[String(threadUser).toLowerCase()] || CHAT_MAX_RENDER_WINDOW;
    const sliceStart = Math.max(0, allMsgs.length - limit);
    const visibleMsgs = allMsgs.slice(sliceStart);
    const loadMoreHtml = sliceStart > 0
        ? `<div style="text-align:center; margin-bottom:6px;"><button type="button" onclick="loadMoreOlderMessagesForThread('${escapeXml(threadUser)}')" style="background:#ffffff; color:#002060; border:1px solid #cbd5e1; padding:5px 14px; border-radius:14px; font-size:0.78rem; font-weight:bold; cursor:pointer;">⬆️ טען עוד ${sliceStart} הודעות ישנות</button></div>`
        : '';

    const qtLatest = {};
    allMsgs.forEach(m => { const n = String(m.orderNumber || ''); if (m.senderRole !== 'customer' && /^QT-\d+$/.test(n) && (!qtLatest[n] || Number(m.id) > Number(qtLatest[n]))) qtLatest[n] = m.id; });
    window._klilQtLatest = qtLatest;
    canvas.innerHTML = loadMoreHtml + visibleMsgs.map(m => buildWhatsAppBubbleHtml(m, 'customer')).join('');
    canvas.scrollTop = canvas.scrollHeight;
    try { klilQuoteChatSync(canvas); } catch (e) {}
}

// ---------- הצעת מחיר בצ'אט: הלקוח מאשר / דוחה / מבקש תיקון (יורם 14.12.2026) ----------
const _klilQtStates = {};
let _klilQtSyncAt = 0;
function klilCustToken() {
    try { const v = window.sessionStorage.getItem('klil_auth_cust_token_v1'); if (v) return v; } catch (e) {}
    try { const w = window.localStorage.getItem('klil_auth_cust_token_v1'); if (w) return w; } catch (e) {}
    return '';
}
function klilQtMoney(v) { const n = Number(v) || 0; return '₪' + n.toLocaleString('he-IL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function klilQtNum(v, d) { const n = Number(v) || 0; return n.toLocaleString('he-IL', { maximumFractionDigits: d == null ? 2 : d }); }
function klilQtDate(v) { if (!v) return ''; const d = new Date(String(v).length <= 10 ? v + 'T12:00:00' : v); return isNaN(d) ? '' : d.toLocaleDateString('he-IL'); }
function klilQtImg(id) {
    try { const im = document.querySelector('.item-row[data-id="' + String(id).replace(/"/g, '') + '"] img'); return im ? im.getAttribute('src') || '' : ''; } catch (e) { return ''; }
}
function klilQuoteCardHtml(q, forPrint) {
    const rows = (q.items || []).map(it => {
        const img = klilQtImg(it.itemId);
        const up = Number(it.unitPrice) || 0, qn = Number(it.qty) || 0, ln = Number(it.length) || 6;
        const lt = it.lineTotal != null ? it.lineTotal : (it.unitType === 'perm' ? up * qn * ln : it.unitType === 'unit6m' ? up * qn * ln / 6 : (Number(it.weight) || 0) * up);
        return `<tr>
            <td style="width:${forPrint ? 110 : 56}px; padding:4px;">${img ? `<img src="${escapeXml(img)}" style="width:100%; max-height:${forPrint ? 70 : 40}px; object-fit:contain;">` : ''}</td>
            <td style="padding:4px;"><b>${escapeXml(((it.cat || '') + ' ' + (it.desc || '')).trim())}</b><div style="font-weight:bold;">צבע ${escapeXml(it.color || '')}</div><div style="color:#667781; font-size:0.85em;">אורך ${klilQtNum(it.length || 6)} מ׳</div></td>
            <td style="padding:4px; white-space:nowrap;">${klilQtNum(it.qty, 0)} מוטות<div style="color:#002349; font-weight:bold;">${klilQtNum(it.weight)} ק״ג</div></td>
            <td style="padding:4px; white-space:nowrap;">${klilQtNum(it.unitPrice)}<div style="color:#667781; font-size:0.85em;">${escapeXml(it.unitLabel || (it.unitType === 'perm' ? '₪/מטר' : '₪/ק״ג'))}</div></td>
            <td style="padding:4px; white-space:nowrap;"><b>${lt == null ? '' : klilQtMoney(lt)}</b></td></tr>`;
    }).join('');
    const fs = forPrint ? '16px' : '0.78rem';
    return `<div style="background:#fff; color:#111b21; border:1px solid #cbd5e1; border-radius:10px; overflow:hidden; font-size:${fs}; text-align:right; direction:rtl;">
        <div style="background:#002349; color:#fff; padding:${forPrint ? '16px 22px' : '7px 10px'}; border-bottom:4px solid #f5a243; display:flex; justify-content:space-between; align-items:center;">
            <b style="font-size:${forPrint ? '26px' : '0.95rem'};">📝 הצעת מחיר ${escapeXml(q.quote_number || '')}</b><span>קליל גולן</span></div>
        <div style="padding:${forPrint ? '12px 22px' : '6px 10px'}; color:#475569;">לכבוד: <b style="color:#111b21;">${escapeXml(q.business_name || '')}</b> · תאריך ${klilQtDate(q.created_at)}${q.valid_until ? ' · בתוקף עד ' + klilQtDate(q.valid_until) : ''}</div>
        <div style="overflow-x:auto;"><table style="width:100%; border-collapse:collapse;">
            <thead><tr style="background:#f0f2f5; color:#667781;"><th></th><th style="text-align:right; padding:4px;">פריט</th><th style="text-align:right; padding:4px;">כמות</th><th style="text-align:right; padding:4px;">מחיר</th><th style="text-align:right; padding:4px;">סה״כ</th></tr></thead>
            <tbody>${rows}</tbody></table></div>
        <div style="padding:${forPrint ? '10px 22px' : '6px 10px'}; border-top:1px solid #e9edef;">
            <div style="display:flex; justify-content:space-between;"><span>משקל כולל</span><b>${klilQtNum(q.total_weight)} ק״ג</b></div>
            <div style="display:flex; justify-content:space-between;"><span>סה״כ לפני מע״מ</span><span>${klilQtMoney(q.subtotal_before_vat)}</span></div>
            <div style="display:flex; justify-content:space-between;"><span>מע״מ 18%</span><span>${klilQtMoney(q.vat_amount)}</span></div>
            <div style="display:flex; justify-content:space-between; color:#002349; font-weight:bold; font-size:1.15em; border-top:2px solid #f5a243; margin-top:3px; padding-top:3px;"><span>סה״כ לתשלום</span><span>${klilQtMoney(q.total_with_vat)}</span></div>
            ${q.notes ? `<div style="color:#667781; margin-top:4px;">${escapeXml(q.notes)}</div>` : ''}
            <div style="color:#667781; margin-top:4px; font-size:0.9em;">המחיר לפי משקל תיאורטי. החיוב הסופי לפי משקל בפועל.</div>
        </div></div>`;
}
function klilQuoteChatPrint(qt) {
    const s = _klilQtStates[qt];
    if (!s || !s.items) return;
    const w = window.open('', '_blank');
    if (!w) { showToast('הדפדפן חסם חלון חדש. צריך לאפשר חלונות קופצים', 'error'); return; }
    w.document.open();
    w.document.write(`<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="UTF-8"><title>הצעת מחיר ${escapeXml(qt)}</title><style>body{font-family:Segoe UI,Tahoma,Arial,sans-serif;max-width:820px;margin:auto;padding:20px}@media print{.noprint{display:none}body{padding:0}}</style></head><body>${klilQuoteCardHtml(s, true)}<div class="noprint" style="margin-top:16px"><button onclick="window.print()" style="padding:10px 18px;font-size:16px">🖨️ הדפס / שמור PDF</button></div></body></html>`);
    w.document.close();
}
window.klilQuoteChatPrint = klilQuoteChatPrint;
function klilAdminToken() {
    try { const v = window.sessionStorage.getItem('klil_auth_admin_token_v1'); if (v) return v; } catch (e) {}
    try { const w = window.localStorage.getItem('klil_auth_admin_token_v1'); if (w) return w; } catch (e) {}
    return '';
}
function klilQuoteActInner(qt, admin) {
    const s = _klilQtStates[qt];
    const box = (txt, bg, col) => `<div style="background:${bg}; color:${col}; border-radius:8px; padding:6px 10px; font-weight:bold; font-size:0.84rem; margin-top:6px;">${txt}</div>`;
    if (!s) return `<div style="color:#64748b; font-size:0.78rem;">טוען הצעה…</div>`;
    const card = s.items ? klilQuoteCardHtml(s, false) : '';
    const pdf = s.items ? `<button type="button" onclick="klilQuoteChatPrint('${escapeXml(qt)}')" style="background:#fff; color:#002060; border:1px solid #94a3b8; border-radius:8px; padding:6px 10px; font-size:0.8rem; cursor:pointer;">🖨️ PDF / הדפסה</button>` : '';
    if (s.order_number || s.status === 'אושרה') return card + box(`✅ ההצעה אושרה${s.order_number ? ' · הזמנה ' + escapeXml(s.order_number) : ''}`, '#dcfce7', '#166534') + `<div style="margin-top:6px;">${pdf}</div>`;
    if (s.status === 'נדחתה' || s.status === 'סגורה') return card + box('❌ ההצעה נדחתה', '#fee2e2', '#991b1b');
    if (!s.open) return card + box(admin ? '⏳ ההצעה כבר לא בתוקף' : '⏳ ההצעה כבר לא בתוקף. אפשר לבקש הצעה מעודכנת בצ׳אט.', '#f1f5f9', '#475569');
    if (admin) return card + box('⏳ ממתינה לתשובת הלקוח (אשר / דחה / בקש תיקון)', '#fef9c3', '#854d0e') + (pdf ? `<div style="margin-top:6px;">${pdf}</div>` : '');
    const btn = (kind, label, bg) => `<button type="button" onclick="klilQuoteChatAct('${escapeXml(qt)}','${kind}')" style="background:${bg}; color:#fff; border:none; border-radius:8px; padding:7px 12px; font-weight:bold; font-size:0.84rem; cursor:pointer;">${label}</button>`;
    return card + `<div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:6px;">${btn('approve', '✅ אשר הצעה', '#16a34a')}${btn('fix', '✏️ בקש תיקון', '#d97706')}${btn('reject', '❌ דחה', '#dc2626')}${pdf}</div>`;
}
async function klilQuoteChatSync(canvas, force) {
    const root = canvas || document.getElementById('customerChatMessagesCanvas');
    if (!root) return;
    const els = Array.from(root.querySelectorAll('.klil-qt-act[data-qt]'));
    if (!els.length) return;
    const nums = Array.from(new Set(els.map(e => e.getAttribute('data-qt'))));
    const missing = nums.some(n => !_klilQtStates[n]);
    if (!force && !missing && Date.now() - _klilQtSyncAt < 30000) return;
    const isAdm = els.some(e => e.getAttribute('data-admin') === '1');
    const tok = isAdm ? klilAdminToken() : klilCustToken(), c = window.supabaseClient;
    if (!tok || !c || typeof c.rpc !== 'function') return;
    _klilQtSyncAt = Date.now();
    try {
        const r = await c.rpc('klil_quote_customer_state', { p_token: tok, p_quotes: nums });
        const rows = r && r.data && r.data.ok ? (r.data.rows || {}) : null;
        if (!rows) return;
        nums.forEach(n => { _klilQtStates[n] = rows[n] || { status: 'לא נמצאה', open: false }; });
    } catch (e) { return; }
    root.querySelectorAll('.klil-qt-act[data-qt]').forEach(el => { el.innerHTML = klilQuoteActInner(el.getAttribute('data-qt'), el.getAttribute('data-admin') === '1'); });
}
window.klilQuoteChatSync = klilQuoteChatSync;
const KLIL_REJECT_REASONS = ['לא מעוניין', 'יקר לי מדי', 'זמן אספקה ארוך מדי', 'אחר'];
function klilRejectReasonPick(qt) {
    return new Promise((resolve) => {
        const old = document.getElementById('klilRejectBox'); if (old) old.remove();
        const wrap = document.createElement('div');
        wrap.id = 'klilRejectBox';
        wrap.setAttribute('style', 'position:fixed; inset:0; background:rgba(0,0,0,0.45); z-index:100000; display:flex; align-items:center; justify-content:center; direction:rtl;');
        const opts = KLIL_REJECT_REASONS.map((r, i) => `<label style="display:flex; gap:8px; align-items:center; padding:8px 4px; cursor:pointer; font-size:0.95rem;"><input type="radio" name="klilRejR" value="${i}"> ${escapeXml(r)}</label>`).join('');
        wrap.innerHTML = `<div style="background:#fff; color:#222; border-radius:12px; padding:18px; width:min(92vw,360px); box-shadow:0 8px 30px rgba(0,0,0,0.25);">
            <div style="font-weight:bold; margin-bottom:8px;">למה לדחות את הצעת מחיר ${escapeXml(qt)}?</div>
            ${opts}
            <textarea id="klilRejOther" maxlength="300" placeholder="כתבו את הסיבה" style="display:none; width:100%; box-sizing:border-box; min-height:60px; margin-top:6px; border:1px solid #ccc; border-radius:8px; padding:6px; font:inherit;"></textarea>
            <div style="display:flex; gap:8px; justify-content:flex-start; margin-top:12px;">
              <button type="button" id="klilRejOk" style="background:#c62828; color:#fff; border:none; border-radius:8px; padding:8px 14px; font-weight:bold; cursor:pointer;">דחה את ההצעה</button>
              <button type="button" id="klilRejCancel" style="background:#eee; color:#333; border:none; border-radius:8px; padding:8px 14px; cursor:pointer;">ביטול</button>
            </div></div>`;
        document.body.appendChild(wrap);
        const other = wrap.querySelector('#klilRejOther');
        const done = (v) => { wrap.remove(); resolve(v); };
        wrap.querySelectorAll('input[name="klilRejR"]').forEach((el) => el.addEventListener('change', () => {
            other.style.display = (el.value === '3' && el.checked) ? 'block' : 'none';
            if (el.value === '3') other.focus();
        }));
        wrap.querySelector('#klilRejCancel').addEventListener('click', () => done(null));
        wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape') done(null); });
        wrap.addEventListener('click', (e) => { if (e.target === wrap) done(null); });
        wrap.querySelector('#klilRejOk').addEventListener('click', () => {
            const sel = wrap.querySelector('input[name="klilRejR"]:checked');
            if (!sel) { showToast('צריך לבחור סיבה', 'error'); return; }
            const i = Number(sel.value);
            if (i === 3) {
                const t = String(other.value || '').trim();
                if (!t) { showToast('צריך לכתוב את הסיבה', 'error'); other.focus(); return; }
                done('אחר: ' + t);
            } else done(KLIL_REJECT_REASONS[i]);
        });
    });
}
window.klilRejectReasonPick = klilRejectReasonPick;
async function klilQuoteChatAct(qt, kind) {
    let text = '';
    if (kind === 'approve') {
        if (!window.confirm('לאשר את הצעת מחיר ' + qt + '?\n\nההצעה תהפוך מיד להזמנה.')) return;
    } else if (kind === 'reject') {
        const v = await klilRejectReasonPick(qt);
        if (v === null) return;
        text = String(v).trim();
        if (!text) { showToast('צריך לבחור סיבה לדחייה', 'error'); return; }
    } else {
        const v = window.prompt('מה לתקן בהצעת מחיר ' + qt + '?', '');
        if (v === null) return;
        text = String(v).trim();
        if (!text) { showToast('צריך לכתוב מה לתקן', 'error'); return; }
    }
    const tok = klilCustToken(), c = window.supabaseClient;
    if (!tok || !c) { showToast(klilAdminToken() ? 'הכפתורים האלה עובדים רק אצל הלקוח, כשהוא מחובר לחשבון שלו' : 'צריך להתחבר מחדש', 'error'); return; }
    let d = null;
    try { const r = await c.rpc('klil_quote_customer_respond', { p_token: tok, p_quote: qt, p_kind: kind, p_text: text }); d = r && r.data; } catch (e) {}
    if (!d || !d.ok) {
        const m = { already_approved: 'ההצעה כבר אושרה', closed: 'ההצעה כבר סגורה או לא בתוקף', need_text: (kind === 'reject' ? 'צריך לכתוב סיבה לדחייה' : 'צריך לכתוב מה לתקן'), not_found: 'ההצעה לא נמצאה', auth: 'צריך להתחבר מחדש', too_many: 'נשלחו יותר מדי תגובות להצעה הזאת' };
        showToast(m[d && d.reason] || 'התגובה לא נשלחה, נסה שוב', 'error');
    } else {
        showToast(kind === 'approve' ? ('ההצעה אושרה. נפתחה הזמנה ' + (d.order_number || '')) : kind === 'reject' ? 'ההצעה נדחתה' : 'בקשת התיקון נשלחה', 'success');
    }
    delete _klilQtStates[qt];
    try { if (window.KlilSync && window.KlilSync.pullChat) await window.KlilSync.pullChat(true); } catch (e) {}
    try { renderCustomerChatMessages(); } catch (e) {}
    try { klilQuoteChatSync(null, true); } catch (e) {}
}
window.klilQuoteChatAct = klilQuoteChatAct;

function sendCustomerChatMessage(voicePayload = null) {
    loadChatMessagesData(true);
    const custObj = resolveCanonicalCustomerThread(getCustomerThreadKey());
    const threadUser = custObj.username;
    const bName = custObj.businessName || threadUser;
    const cPerson = custObj.contactName && custObj.contactName !== bName ? `${custObj.contactName} (${bName})` : bName;
    const ordNum = document.getElementById('custChatOrderSelect')?.value || '';
    const textIn = document.getElementById('custChatTextInput');
    const textVal = (textIn?.value || '').trim();
    const att = pendingCustomerAttachment;

    if (!voicePayload && !textVal && !att) {
        showToast('נא להקליד הודעה או לצרף קובץ/תמונה לשליחה.', 'error');
        return false;
    }

    activeAdminChatThreadUsername = threadUser;

    const adminChatTabOpenForThread = (
        document.getElementById('profileManagerOverlay')?.style.display === 'flex' &&
        document.getElementById('mgrTabChat')?.style.display === 'flex' &&
        doesChatMessageBelongToThread({ threadUsername: activeAdminChatThreadUsername, businessName: bName }, threadUser)
    );

    const nowMs = Date.now();
    const nowStr = getFastChatTimestamp();
    const newMsg = {
        id: nowMs + Math.floor(Math.random() * 1000),
        sentAtMs: nowMs,
        threadUsername: threadUser,
        businessName: bName,
        senderRole: 'customer',
        senderName: cPerson,
        messageType: att ? (att.isImage ? 'image' : 'file') : 'text',
        textContent: textVal,
        attachment: att || null,
        orderNumber: ordNum,
        replyToId: customerReplyTargetMsg ? customerReplyTargetMsg.id : null,
        replyToPreview: customerReplyTargetMsg ? customerReplyTargetMsg.preview : '',
        readByAdmin: !!adminChatTabOpenForThread,
        readByCustomer: true,
        timestamp: nowStr
    };

    chatMessagesList.push(newMsg);
    if (textIn) { textIn.value = ''; textIn.style.height = ''; textIn.style.overflowY = 'hidden'; }
    clearChatReplyTarget('customer');
    clearPendingChatAttachment('customer');

    appendSingleBubbleToCanvas('customerChatMessagesCanvas', newMsg, 'customer');
    saveChatMessagesData(true, true, threadUser);
    if (!isChatEditingInProgress()) renderAdminChatFullView();

    publishCloudChatPacket({ op: 'upsert', msg: newMsg });
    pushSingleChatMessageToSupabase(newMsg);

    return true;
}
window.sendCustomerChatMessage = sendCustomerChatMessage;

function openAdminChatForCustomerOrder(customerUsernameOrBiz, orderNumber = '') {
    loadChatMessagesData(true);
    const canon = resolveCanonicalCustomerThread(customerUsernameOrBiz);
    activeAdminChatThreadUsername = canon.username;
    safeSetStorage(STORAGE_KEY_CHAT_ACTIVE_THREAD, canon.username);
    setAdminChatMobileView('chat');
    switchMgrTab('chat');
    if (orderNumber) {
        const ordSel = document.getElementById('adminChatOrderSelect');
        if (ordSel) ordSel.value = orderNumber;
    }
}
window.openAdminChatForCustomerOrder = openAdminChatForCustomerOrder;

function selectAdminChatThread(threadUsername) {
    const canon = resolveCanonicalCustomerThread(threadUsername);
    activeAdminChatThreadUsername = canon.username;
    safeSetStorage(STORAGE_KEY_CHAT_ACTIVE_THREAD, canon.username);
    markThreadReadByAdmin(canon.username);
    setAdminChatMobileView('chat');
    renderAdminChatFullView();
}
window.selectAdminChatThread = selectAdminChatThread;

function renderAdminChatSidebar() {
    loadChatMessagesData(false);
    const listEl = document.getElementById('adminChatThreadsList');
    if (!listEl) return;
    const q = (document.getElementById('adminChatThreadSearch')?.value || '').toLowerCase().trim();

    const threadMap = new Map();
    for (let i = 0; i < customersList.length; i++) {
        const c = customersList[i];
        threadMap.set(c.username.toLowerCase(), {
            username: c.username,
            businessName: c.businessName,
            contactName: c.contactName || '',
            phone: c.phone || '',
            msgsCount: 0,
            lastMsg: null,
            unread: 0
        });
    }
    for (let i = 0; i < chatMessagesList.length; i++) {
        const m = chatMessagesList[i];
        if (!m || m.deleted) continue;
        const canon = resolveCanonicalCustomerThread(m.threadUsername || m.businessName);
        const k = String(canon.username || '').toLowerCase();
        if (!k) continue;
        if (!threadMap.has(k)) {
            threadMap.set(k, {
                username: canon.username,
                businessName: canon.businessName || canon.username,
                contactName: canon.contactName || '',
                phone: canon.phone || '',
                msgsCount: 0,
                lastMsg: null,
                unread: 0
            });
        }
        const entry = threadMap.get(k);
        entry.msgsCount++;
        entry.lastMsg = m;
        if (m.senderRole === 'customer' && !m.readByAdmin) {
            entry.unread++;
        }
    }

    const threads = Array.from(threadMap.values()).filter(t => {
        if (!q) return true;
        const lastTxt = t.lastMsg ? `${t.lastMsg.textContent} ${t.lastMsg.orderNumber || ''} ${t.lastMsg.attachment ? t.lastMsg.attachment.name : ''}` : '';
        return `${t.businessName} ${t.contactName} ${t.username} ${t.phone} ${lastTxt}`.toLowerCase().includes(q);
    }).sort((a, b) => {
        if (b.unread !== a.unread) return b.unread - a.unread;
        const idA = a.lastMsg ? a.lastMsg.id : 0;
        const idB = b.lastMsg ? b.lastMsg.id : 0;
        return idB - idA;
    });

    const activeCanon = resolveCanonicalCustomerThread(activeAdminChatThreadUsername);

    listEl.innerHTML = threads.map(t => {
        const isActive = String(activeCanon.username || '').toLowerCase() === t.username.toLowerCase();
        const lastPreview = t.lastMsg
            ? (t.lastMsg.attachment ? `${t.lastMsg.attachment.isImage ? '🖼️' : '📄'} ${t.lastMsg.attachment.name} ${t.lastMsg.textContent || ''}` : String(t.lastMsg.textContent || '')).slice(0, 44)
            : 'אין הודעות עדיין — לחץ לפתיחת שיחה';
        const lastTime = t.lastMsg ? t.lastMsg.timestamp.split(',')[1] || t.lastMsg.timestamp : '';

        return `
            <div class="admin-chat-thread-item ${isActive ? 'active' : ''} ${t.unread > 0 ? 'has-unread' : ''}" onclick="selectAdminChatThread('${escapeXml(t.username)}')">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:3px;">
                    <span style="font-weight:bold; color:#002060; font-size:0.92rem;">🏢 ${escapeXml(t.businessName)}</span>
                    ${t.unread > 0 ? `<span class="chat-unread-pill">${t.unread} חדשות</span>` : `<span style="font-size:0.72rem; color:#64748b;">${escapeXml(lastTime)}</span>`}
                </div>
                ${t.contactName ? `<div style="font-size:0.76rem; color:#0f766e; font-weight:bold;">👤 איש קשר: ${escapeXml(t.contactName)}</div>` : ''}
                <div style="font-size:0.79rem; color:#475569; margin-top:2px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                    ${escapeXml(lastPreview)}
                </div>
            </div>
        `;
    }).join('');
}

function renderAdminChatFullView() {
    if (isChatEditingInProgress()) return;
    loadChatMessagesData(false);
    renderAdminChatSidebar();
    const headerEl = document.getElementById('adminChatActiveHeader');
    const canvasEl = document.getElementById('adminChatMessagesCanvas');
    if (!headerEl || !canvasEl) return;

    const cust = resolveCanonicalCustomerThread(activeAdminChatThreadUsername);
    activeAdminChatThreadUsername = cust.username;

    const custOrders = ordersRepository.filter(o =>
        String(o.customerUsername || '').toLowerCase() === String(cust.username).toLowerCase() ||
        o.businessName === cust.businessName
    );

    const prevOrdVal = document.getElementById('adminChatOrderSelect')?.value || '';
    const allMsgs = chatMessagesList.filter(m => !m.deleted && doesChatMessageBelongToThread(m, cust.username));
    const totalUnreadAll = getTotalUnreadCountForAdmins();

    const ordOptionsHtml = `<option value="">📦 כל ההזמנות</option>` +
        custOrders.map(o => `<option value="${escapeXml(o.orderNumber)}" ${o.orderNumber === prevOrdVal ? 'selected' : ''}>📦 #${escapeXml(o.orderNumber)} (${escapeXml(o.status)})</option>`).join('');

    headerEl.innerHTML = `
        <div class="wa-header-right-info">
            <button type="button" class="wa-mobile-back-threads-btn" onclick="setAdminChatMobileView('list')">
                📋 שיחות (${customersList.length})${totalUnreadAll > 0 ? ` <span class="chat-unread-pill">${totalUnreadAll}</span>` : ''}
            </button>
            <div class="wa-header-titles-col">
                <div class="wa-header-main-title">
                    <span>🏢 ${escapeXml(cust.businessName)}</span>
                    ${cust.contactName ? `<span style="font-size:0.78rem; color:#fde047; font-weight:normal;">(👤 ${escapeXml(cust.contactName)})</span>` : ''}
                    <span style="font-size:0.72rem; background:rgba(255,255,255,0.2); padding:1px 7px; border-radius:10px;">💬 <span id="adminChatHeaderMsgCount">${allMsgs.length}</span></span>
                    <span class="wa-cloud-status-pill" style="font-size:0.7rem; background:rgba(255,255,255,0.18); padding:1px 7px; border-radius:10px; font-weight:normal;">${_chatCloudStatus === 'connected' ? '🟢 מחובר בזמן אמת' : '🟡 מתחבר...'}</span>
                </div>
                ${window.klilNoPassHtml ? klilNoPassHtml({ user: cust.username, biz: cust.businessName }, { plain: true }) : ''}
                <div class="wa-header-sub-legend">
                    <span style="background:#d9fdd3; color:#15803d; padding:1px 6px; border-radius:4px; font-weight:bold;">הודעות הלקוח (ימין)</span>
                    <span>•</span>
                    <span style="background:#dbeafe; color:#1d4ed8; padding:1px 6px; border-radius:4px; font-weight:bold;">תגובות מנהלי קליל גולן (שמאל)</span>
                </div>
            </div>
        </div>
        <div class="wa-header-left-controls">
            <select id="adminChatOrderSelect" class="wa-header-order-select" title="שיוך תגובה להזמנה">
                ${ordOptionsHtml}
            </select>
        </div>
    `;

    if (allMsgs.length === 0) {
        canvasEl.innerHTML = `
            <div style="text-align:center; padding:24px 16px; background:rgba(255,255,255,0.88); border-radius:12px; color:#475569; margin:auto;">
                אין עדיין הודעות מול <b>${escapeXml(cust.businessName)}</b>. ניתן לשלוח הודעת טקסט למטה.
            </div>
        `;
        return;
    }

    const limit = _chatRenderLimitByThread[String(cust.username).toLowerCase()] || CHAT_MAX_RENDER_WINDOW;
    const sliceStart = Math.max(0, allMsgs.length - limit);
    const visibleMsgs = allMsgs.slice(sliceStart);
    const loadMoreHtml = sliceStart > 0
        ? `<div style="text-align:center; margin-bottom:6px;"><button type="button" onclick="loadMoreOlderMessagesForThread('${escapeXml(cust.username)}')" style="background:#ffffff; color:#002060; border:1px solid #cbd5e1; padding:5px 14px; border-radius:14px; font-size:0.78rem; font-weight:bold; cursor:pointer;">⬆️ טען עוד ${sliceStart} הודעות ישנות</button></div>`
        : '';

    const qtLatestA = {};
    allMsgs.forEach(m => { const n = String(m.orderNumber || ''); if (m.senderRole !== 'customer' && /^QT-\d+$/.test(n) && (!qtLatestA[n] || Number(m.id) > Number(qtLatestA[n]))) qtLatestA[n] = m.id; });
    window._klilQtLatest = qtLatestA;
    canvasEl.innerHTML = loadMoreHtml + visibleMsgs.map(m => buildWhatsAppBubbleHtml(m, 'admin')).join('');
    canvasEl.scrollTop = canvasEl.scrollHeight;
    try { klilQuoteChatSync(canvasEl); } catch (e) {}
}

function sendAdminChatMessage(voicePayload = null) {
    loadChatMessagesData(true);
    if (!activeAdminChatThreadUsername) {
        showToast('נא לבחור לקוח מרשימת השיחות.', 'error');
        return false;
    }
    const cust = resolveCanonicalCustomerThread(activeAdminChatThreadUsername);
    activeAdminChatThreadUsername = cust.username;
    const ordNum = document.getElementById('adminChatOrderSelect')?.value || '';
    const textIn = document.getElementById('adminChatTextInput');
    const textVal = (textIn?.value || '').trim();
    const att = pendingAdminAttachment;

    if (!voicePayload && !textVal && !att) {
        showToast('נא להקליד תגובה ללקוח.', 'error');
        return false;
    }

    const adminSender = currentLoggedAdminUser && currentLoggedAdminUser.fullName
        ? `${currentLoggedAdminUser.fullName} (קליל גולן)`
        : 'מנהל הזמנות (קליל גולן)';

    const custModalOpenNow = (
        document.getElementById('customerChatModalOverlay')?.style.display === 'flex' &&
        doesChatMessageBelongToThread({ threadUsername: getCustomerThreadKey() }, cust.username)
    );

    const nowMs = Date.now();
    const nowStr = getFastChatTimestamp();
    const newMsg = {
        id: nowMs + Math.floor(Math.random() * 1000),
        sentAtMs: nowMs,
        threadUsername: cust.username,
        businessName: cust.businessName,
        senderRole: 'admin',
        senderName: adminSender,
        messageType: att ? (att.isImage ? 'image' : 'file') : 'text',
        textContent: textVal,
        attachment: att || null,
        orderNumber: ordNum,
        replyToId: adminReplyTargetMsg ? adminReplyTargetMsg.id : null,
        replyToPreview: adminReplyTargetMsg ? adminReplyTargetMsg.preview : '',
        readByAdmin: true,
        readByCustomer: !!custModalOpenNow,
        timestamp: nowStr
    };

    chatMessagesList.push(newMsg);
    if (textIn) { textIn.value = ''; textIn.style.height = ''; textIn.style.overflowY = 'hidden'; }
    clearChatReplyTarget('admin');
    clearPendingChatAttachment('admin');

    saveChatMessagesData(true, true, cust.username);

    appendSingleBubbleToCanvas('adminChatMessagesCanvas', newMsg, 'admin');
    const cntEl = document.getElementById('adminChatHeaderMsgCount');
    if (cntEl) cntEl.textContent = String((parseInt(cntEl.textContent, 10) || 0) + 1);
    renderAdminChatSidebar();

    if (!isChatEditingInProgress()) renderCustomerChatMessages();
    publishCloudChatPacket({ op: 'upsert', msg: newMsg });
    pushSingleChatMessageToSupabase(newMsg);

    setTimeout(() => {
        recordAdminAuditLog(
            '💬 שליחת תגובה בצ׳אט ללקוח',
            `${cust.businessName}${ordNum ? ' (#' + ordNum + ')' : ''}`,
            `נשלחה הודעת צ'אט: "${textVal.slice(0, 70)}"`,
            'info'
        );
    }, 5);

    return true;
}
window.sendAdminChatMessage = sendAdminChatMessage;

// שליחת הצעת מחיר לצ'אט של הלקוח (שלב ב' 14.12.2026): הודעת מנהל עם תמונת ההצעה
window.klilSendQuoteToChat = function (username, text, attachment, quoteNumber) {
    if (!isAdminAuthenticated) { showToast('צריך להיות מחובר כמנהל', 'error'); return false; }
    loadChatMessagesData(true);
    const cust = resolveCanonicalCustomerThread(username);
    if (!cust || !cust.username) return false;
    const adminSender = currentLoggedAdminUser && currentLoggedAdminUser.fullName
        ? `${currentLoggedAdminUser.fullName} (קליל גולן)` : 'מנהל הזמנות (קליל גולן)';
    const nowMs = Date.now();
    const newMsg = {
        id: nowMs + Math.floor(Math.random() * 1000),
        sentAtMs: nowMs,
        threadUsername: cust.username,
        businessName: cust.businessName,
        senderRole: 'admin',
        senderName: adminSender,
        messageType: attachment ? 'image' : 'text',
        textContent: String(text || ''),
        attachment: attachment || null,
        orderNumber: quoteNumber || '',
        quoteNumber: quoteNumber || '',
        replyToId: null,
        replyToPreview: '',
        readByAdmin: true,
        readByCustomer: false,
        timestamp: getFastChatTimestamp()
    };
    chatMessagesList.push(newMsg);
    saveChatMessagesData(true, true, cust.username);
    try { renderAdminChatSidebar(); } catch (e) {}
    try { if (!isChatEditingInProgress()) renderCustomerChatMessages(); } catch (e) {}
    publishCloudChatPacket({ op: 'upsert', msg: newMsg });
    pushSingleChatMessageToSupabase(newMsg);
    setTimeout(() => recordAdminAuditLog('📝 הצעת מחיר נשלחה לצ׳אט', cust.businessName || cust.username, String(text || '').slice(0, 90), 'info'), 5);
    return true;
};

function refreshOpenChatViews() {
    if (isChatEditingInProgress()) return;
    const custModal = document.getElementById('customerChatModalOverlay');
    if (custModal && custModal.style.display === 'flex') {
        markThreadReadByCustomer(getCustomerThreadKey());
        renderCustomerChatMessages();
    }
    const adminChatTab = document.getElementById('mgrTabChat');
    if (adminChatTab && adminChatTab.style.display === 'flex') {
        if (activeAdminChatThreadUsername) {
            markThreadReadByAdmin(activeAdminChatThreadUsername);
        }
        renderAdminChatFullView();
    }
}

// טעינת צ'אט וזרם ענן ברקע רק לאחר שהדף כבר עלה ומסך הכניסה פנוי לחלוטין להקלדה
setTimeout(function runDeferredChatInit() {
    const ae = document.activeElement;
    if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) {
        setTimeout(runDeferredChatInit, 1500);
        return;
    }
    try { hydrateChatListFromIndexedDB(); } catch (e) {}
    try { startCloudChatRealtimeStream(false); } catch (e) {}
    try { pollCloudChatMessages('12h'); } catch (e) {}
}, 2400);

// מחכים לאירוע DOMContentLoaded (שמתרחש אחרי שכל קבצי ה-defer, כולל klil-auth.js, נטענו), כדי שהכניסה מול השרת תחליף את הפונקציות לפני האתחול
if (document.readyState === 'complete') {
    initCustomersAndOrdersSystem();
} else {
    document.addEventListener('DOMContentLoaded', initCustomersAndOrdersSystem);
}


(function(){
    if (Array.isArray(window.__klilPendingCalls) && window.__klilPendingCalls.length > 0) {
        var q = window.__klilPendingCalls.slice();
        window.__klilPendingCalls = [];
        q.forEach(function(item){
            try { if (typeof window[item[0]] === 'function') window[item[0]].apply(window, item[1]); } catch(e){}
        });
    }
})();

// ---------- מצלמה בצ'אט הלקוח (יורם 15.12.2026) ----------
// מצלמה בתוך הדף: עובד בטלפון ובמחשב עם מצלמה, גם בדפדפנים שמתעלמים מ-capture.
// אם אין גישה למצלמה, נפתח בוחר הקבצים עם capture כמו קודם.
async function openCustomerChatCamera() {
    const fallback = () => { const i = document.getElementById('custChatCameraInput'); if (i) i.click(); };
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') { fallback(); return; }
    let stream = null;
    try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
    } catch (e) {
        showToast('אין גישה למצלמה. אפשר לאשר גישה למצלמה בדפדפן, או לבחור תמונה מהקבצים.', 'warning');
        fallback();
        return;
    }
    const ov = document.createElement('div');
    ov.id = 'klilCamOverlay';
    ov.style.cssText = 'position:fixed;inset:0;background:#000;z-index:100000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;';
    ov.innerHTML = '<video autoplay playsinline muted style="max-width:100%;max-height:80vh;background:#000"></video>' +
        '<div style="display:flex;gap:12px">' +
        '<button type="button" data-cam="shot" style="background:#128c7e;color:#fff;border:none;padding:12px 22px;border-radius:24px;font-weight:bold;font-size:1rem;cursor:pointer">📸 צלם</button>' +
        '<button type="button" data-cam="close" style="background:#fff;color:#334155;border:none;padding:12px 22px;border-radius:24px;font-weight:bold;font-size:1rem;cursor:pointer">ביטול</button></div>';
    document.body.appendChild(ov);
    const video = ov.querySelector('video');
    video.srcObject = stream;
    const close = () => { try { stream.getTracks().forEach(t => t.stop()); } catch (e) {} ov.remove(); };
    ov.querySelector('[data-cam="close"]').onclick = close;
    ov.querySelector('[data-cam="shot"]').onclick = () => {
        const w = video.videoWidth, h = video.videoHeight;
        if (!w || !h) { showToast('המצלמה עוד נטענת, נסה שוב', 'info'); return; }
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(video, 0, 0, w, h);
        c.toBlob(blob => {
            close();
            if (!blob) { showToast('הצילום נכשל, נסה שוב', 'error'); return; }
            const name = 'photo-' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.jpg';
            const file = new File([blob], name, { type: 'image/jpeg' });
            handleChatFileSelected('customer', { files: [file], value: '' });
        }, 'image/jpeg', 0.9);
    };
}
window.openCustomerChatCamera = openCustomerChatCamera;


// Chat message box grows with the text up to about 5 lines, then scrolls.
function klilChatAutoGrow(el) {
    if (!el) return;
    el.style.height = 'auto';
    const max = 140;
    const h = Math.min(el.scrollHeight + 2, max);
    el.style.height = h + 'px';
    el.style.overflowY = el.scrollHeight + 2 > max ? 'auto' : 'hidden';
}
window.klilChatAutoGrow = klilChatAutoGrow;
