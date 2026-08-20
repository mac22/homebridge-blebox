const MAX_ADDRESSES_IN_RANGE = 65536; // safety limit, bigger ranges would take hours to scan

function ipNumberToString(ipNumber) {
    var byte1 = (ipNumber >>> 24);
    var byte2 = (ipNumber >>> 16) & 255;
    var byte3 = (ipNumber >>> 8) & 255;
    var byte4 = ipNumber & 255;
    return (byte1 + '.' + byte2 + '.' + byte3 + '.' + byte4);
}

function ipStringToNumber(ipString) {
    var split = String(ipString).trim().split('.');
    if (split.length !== 4) {
        return null;
    }
    var ipNumber = 0;
    for (var i = 0; i < 4; i++) {
        if (!/^\d{1,3}$/.test(split[i])) {
            return null;
        }
        var octet = Number(split[i]);
        if (octet > 255) {
            return null;
        }
        ipNumber = (ipNumber * 256) + octet;
    }
    return ipNumber;
}

function netmaskToBitsCount(netmask) {
    var maskArray = String(netmask).split('.', 4);
    var maskBitsCount = 0;
    for (var i in maskArray) {
        var maskNode = Number(maskArray[i]);
        maskBitsCount += (((maskNode >>> 0).toString(2)).match(/1/g) || []).length;
    }
    return maskBitsCount;
}

// Returns hosts range (network and broadcast addresses excluded) for given address and prefix length
function rangeFromCidr(ipNumber, prefixLength) {
    if (prefixLength < 0 || prefixLength > 32) {
        return null;
    }
    if (prefixLength >= 31) { // point to point or single host, nothing to exclude
        var hostBits = 32 - prefixLength;
        var networkNumber = (ipNumber - (ipNumber % Math.pow(2, hostBits)));
        return {first: networkNumber, last: networkNumber + Math.pow(2, hostBits) - 1};
    }
    var firstPossibleIpNumber = (ipNumber & ((-1 << (32 - prefixLength)))) >>> 0; //network address
    var lastPossibleIpNumber = firstPossibleIpNumber + Math.pow(2, (32 - prefixLength)) - 1; // broadcast address
    return {first: firstPossibleIpNumber + 1, last: lastPossibleIpNumber - 1};
}

// Supported formats:
//  "10.0.40.13"                    - single address
//  "10.0.40.0/24"                  - CIDR (network and broadcast addresses are skipped)
//  "10.0.40.10-10.0.40.60"         - range between two addresses
//  "10.0.40.10-60"                 - short range (last octet only)
function parseRange(rangeString) {
    if (!rangeString) {
        return null;
    }
    var range = String(rangeString).trim();
    if (!range) {
        return null;
    }

    var cidrParts = range.split('/');
    if (cidrParts.length === 2) {
        var cidrIpNumber = ipStringToNumber(cidrParts[0]);
        var prefixLength = /^\d{1,2}$/.test(cidrParts[1].trim()) ? Number(cidrParts[1].trim()) : null;
        if (cidrIpNumber === null || prefixLength === null) {
            return null;
        }
        return rangeFromCidr(cidrIpNumber, prefixLength);
    }

    var rangeParts = range.split('-');
    if (rangeParts.length === 2) {
        var firstIpNumber = ipStringToNumber(rangeParts[0]);
        if (firstIpNumber === null) {
            return null;
        }
        var lastPart = rangeParts[1].trim();
        var lastIpNumber = /^\d{1,3}$/.test(lastPart) && Number(lastPart) <= 255
            ? ((firstIpNumber - (firstIpNumber % 256)) + Number(lastPart)) // short form, only last octet given
            : ipStringToNumber(lastPart);
        if (lastIpNumber === null || lastIpNumber < firstIpNumber) {
            return null;
        }
        return {first: firstIpNumber, last: lastIpNumber};
    }

    var singleIpNumber = ipStringToNumber(range);
    return singleIpNumber === null ? null : {first: singleIpNumber, last: singleIpNumber};
}

function rangeToIpList(range) {
    var ipList = [];
    if (!range) {
        return ipList;
    }
    for (var ipNumber = range.first; ipNumber <= range.last; ipNumber++) {
        ipList.push(ipNumberToString(ipNumber));
    }
    return ipList;
}

function rangeSize(range) {
    return range ? (range.last - range.first + 1) : 0;
}

module.exports = {
    MAX_ADDRESSES_IN_RANGE: MAX_ADDRESSES_IN_RANGE,
    ipNumberToString: ipNumberToString,
    ipStringToNumber: ipStringToNumber,
    netmaskToBitsCount: netmaskToBitsCount,
    rangeFromCidr: rangeFromCidr,
    parseRange: parseRange,
    rangeToIpList: rangeToIpList,
    rangeSize: rangeSize
};
