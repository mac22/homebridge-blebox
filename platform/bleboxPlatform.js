var os = require('os');
var communication = require("./../common/communication");
var bleboxCommands = require("./../common/bleboxCommands");
var ipHelper = require("./../common/ipHelper");
var getBleBoxAccessoryWrapperFactories = require("./../blebox")

class BleBoxPlatform {
    constructor(homebridge, log, config, api) {
        this.log = log;
        this.config = config;
        this.startNextScanDelayInMin = Number(this.config["NEXT_SCAN_DELAY_IN_MIN"]) || 0;
        // when scan ranges are given we scan only them, unless local networks are explicitly requested too
        this.scanLocalNetworks = this.config["SCAN_LOCAL_NETWORKS"] !== undefined
            ? !!this.config["SCAN_LOCAL_NETWORKS"]
            : !this.getConfiguredScanRanges().length;
        this.ipList = [];
        this.scanNextIpDelayInMs = 100;
        this.accessoriesWrapperList = [];
        this.accessoriesWrapperObj = {};
        this.homebridge = homebridge;
        this.api = api;

        this.prepareIpListToScan();

        this.api.on('didFinishLaunching', function () {
            this.startSearching();
        }.bind(this));
    }

    // Implement for DynamicPlatformPlugin
    configureAccessory(accessory) {
        const bleboxContext = accessory.context.blebox;
        const deviceType = bleboxContext.device.product || bleboxContext.device.type || bleboxContext.type || "";
        const accessoryWrapperFactory = getBleBoxAccessoryWrapperFactories(deviceType.toLowerCase(), bleboxContext, accessory.services);
        if (accessoryWrapperFactory) {
            const accessoryWrapper = accessoryWrapperFactory.restore(accessory, this.log, this.api);
            this.addAccessoryWrapper(accessoryWrapper, false);
        } else {
            this.log(JSON.stringify(accessory.context))
            this.api.unregisterPlatformAccessories("homebridge-blebox", "BleBoxPlatform", [accessory]);
        }
    };

    // Implement for StaticPlatformPlugin
    accessories(callback) {
        var accessoriesList = [];
        for (var i = 0; i < this.accessoriesWrapperList.length; i++) {
            accessoriesList.push(this.accessoriesWrapperList[i].getAccessory());
        }
        callback(accessoriesList);
    };

    prepareIpListToScan() {
        var configuredRanges = this.getConfiguredScanRanges();
        for (var i = 0; i < configuredRanges.length; i++) {
            this.addIpsFromRangeString(configuredRanges[i]);
        }
        if (this.scanLocalNetworks) {
            this.addIpsFromLocalInterfaces();
        }
        if (this.ipList.length) {
            this.log("Prepared %s ip addresses to scan.", this.ipList.length);
        } else {
            this.log("No ip addresses to scan! Check `SCAN_RANGES` in your config.json.");
        }
    };

    getConfiguredScanRanges() {
        var configuredRanges = this.config["SCAN_RANGES"];
        if (!configuredRanges) {
            return [];
        }
        return Array.isArray(configuredRanges) ? configuredRanges : [configuredRanges];
    };

    addIpsFromRangeString(rangeString) {
        var range = ipHelper.parseRange(rangeString);
        if (!range) {
            this.log("Cannot parse scan range: %s (expected e.g. `10.0.40.0/24`, `10.0.40.10-10.0.40.60`, `10.0.40.10-60` or `10.0.40.13`)", rangeString);
            return;
        }
        var addressesCount = ipHelper.rangeSize(range);
        if (addressesCount > ipHelper.MAX_ADDRESSES_IN_RANGE) {
            this.log("Scan range %s is too big (%s addresses, max %s) - skipped.", rangeString, addressesCount, ipHelper.MAX_ADDRESSES_IN_RANGE);
            return;
        }
        this.addIpsFromRange(range);
    };

    addIpsFromLocalInterfaces() {
        var interfaces = os.networkInterfaces();
        for (var i in interfaces) {
            for (var j in interfaces[i]) {
                var netInterface = interfaces[i][j];
                if (netInterface.family === 'IPv4' && !netInterface.internal) {
                    this.addIpsFromInterface(netInterface);
                    break;
                }
            }
        }
    };

    addIpsFromInterface(netInterface) {
        var maskBitsCount = ipHelper.netmaskToBitsCount(netInterface.netmask);
        if (maskBitsCount > 16 && maskBitsCount < 32) {
            var ipNumber = ipHelper.ipStringToNumber(netInterface.address);
            if (ipNumber) {
                this.addIpsFromRange(ipHelper.rangeFromCidr(ipNumber, maskBitsCount));
            }
        }
    };

    addIpsFromRange(range) {
        var ipsFromRange = ipHelper.rangeToIpList(range);
        for (var i = 0; i < ipsFromRange.length; i++) {
            if (this.ipList.indexOf(ipsFromRange[i]) === -1) {
                this.ipList.push(ipsFromRange[i]);
            }
        }
    };

    startSearching() {
        this.log("Searching blebox devices started!");
        this.sendSearchRequest(0);
    };

    sendSearchRequest(index) {
        (function (index) {
            var ipAddress = this.ipList[index];
            if (ipAddress) {
                var self = this;
                console.log("Checking ip: %s", ipAddress);
                communication.send(bleboxCommands.getDeviceState, ipAddress, {
                    onSuccess: function (deviceInfo) {
                        if (deviceInfo) {
                            deviceInfo = deviceInfo.device || deviceInfo;
                            if (deviceInfo.id && deviceInfo.type) {
                                deviceInfo.ip = ipAddress;
                                var accessoryWrapperObj = self.accessoriesWrapperObj[deviceInfo.id];
                                if (!accessoryWrapperObj) {
                                    self.checkSpecificStateAndAddAccessory(deviceInfo)
                                } else {
                                    accessoryWrapperObj.updateDeviceInfo(deviceInfo);
                                }
                            }
                        }
                        self.checkIfSearchIsFinishedAndScheduleNext(index);
                    }, onError: function () {
                        self.checkIfSearchIsFinishedAndScheduleNext(index);
                    }
                });
            }
        }).call(this, index);

        index++;
        if (index < this.ipList.length) {
            setTimeout(this.sendSearchRequest.bind(this, index), this.scanNextIpDelayInMs);
        }
    };

    checkIfSearchIsFinishedAndScheduleNext(index) {
        if (index >= this.ipList.length - 1) {
            this.log("Searching blebox devices finished!");
            if (this.startNextScanDelayInMin) { //if defined and different than 0
                var startNextScanDelayInMs = this.startNextScanDelayInMin * 60 * 1000;
                setTimeout(this.startSearching.bind(this), startNextScanDelayInMs);
            }
        }
    };

    createAndAddAccessoryWrapper(accessoryWrapperFactory, deviceInfo, stateInfo) {
        if (deviceInfo && stateInfo) {
            var uuid = this.homebridge.hap.uuid.generate(accessoryWrapperFactory.type + deviceInfo.ip);
            var accessory = new this.homebridge.platformAccessory(deviceInfo.deviceName, uuid);
            var accessoryWrapper = accessoryWrapperFactory.create(accessory, this.log, this.api, deviceInfo, stateInfo);
            this.addAccessoryWrapper(accessoryWrapper, true);
        }
    };

    checkSpecificStateAndAddAccessory(deviceInfo) {
        var ipAddress = deviceInfo.ip;
        var self = this;
        var deviceType = (deviceInfo.product || deviceInfo.type).toLowerCase();
        let accessoryWrapperFactory = getBleBoxAccessoryWrapperFactories(deviceType);
        if (accessoryWrapperFactory) {
            communication.send(accessoryWrapperFactory.checkStateCommand, ipAddress, {
                onSuccess: function (stateInfo) {
                    // when we have state info we should check if we should use different wrapper (e.g. for wlightbox we could use single channel variant)
                    accessoryWrapperFactory = getBleBoxAccessoryWrapperFactories(deviceType, stateInfo);
                    self.createAndAddAccessoryWrapper(accessoryWrapperFactory, deviceInfo, stateInfo);
                }
            })
        } else {
            this.log("Unknown device type: %s", deviceType);
        }
    };

    addAccessoryWrapper(accessoryWrapper, register) {
        if (accessoryWrapper && this.accessoriesWrapperList.length < 98) { // we cannot have more than 98 devices
            this.accessoriesWrapperList.push(accessoryWrapper);
            this.accessoriesWrapperObj[accessoryWrapper.getAccessory().context.blebox.device.id] = accessoryWrapper;
            if (register) {
                this.api.registerPlatformAccessories("homebridge-blebox", "BleBoxPlatform", [accessoryWrapper.getAccessory()]);
                this.log("Added new accessory %s!", accessoryWrapper.type);
            } else {
                this.log("Restored accessory %s!", accessoryWrapper.type);
            }
            this.log("Now we have: %s", this.accessoriesWrapperList.length);
        }
    };
}

module.exports = BleBoxPlatform;