# homebridge-blebox
----------
Supports BleBox devices on HomeBridge Platform

# Installation
----------
More information about installation [homebridge](https://www.npmjs.com/package/homebridge) on Raspberry Pi you can find:
[Install homebridge on raspberry](https://github.com/nfarina/homebridge/wiki/Running-HomeBridge-on-a-Raspberry-Pi)

Install homebridge using: 
```sh
    npm install -g homebridge
```

Install this plugin using:
```sh
    npm install -g homebridge-blebox
```
Update your configuration file as bellow.

# Configuration
---------- 
By default configuration file **config.json** is in *{HOME_PATH}/.homebridge* folder. If this file and folder doesn't exists create them.

Configuration sample (remove comments) :
```json
{
    "bridge": {
        "name": "SomeBridgeName", // Custom bridge name
        "username": "08:D4:0C:B5:DE:71", // Unique username, best solution to use bridge mac address
        "port": 51826, // Don't change this
        "pin": "131-45-155" // Pin must be in this format, but you can change this numbers
    },
    
    "description": "Custom description",

    "platforms": [
            {
            "platform": "BleBoxPlatform", // Don't change this
            "name": "SomePlatformName" // Custom platform name
            "NEXT_SCAN_DELAY_IN_MIN" : 0, // (Optional, default: 0) How often platfrom should scan network for blebox devices( 0 - only once at startup, Other value - number of minutes beetween scaning) 
            "SCAN_RANGES": ["10.0.40.0/24"], // (Optional) Address pools to scan for devices - useful when devices live in another subnet/VLAN than homebridge
            "SCAN_LOCAL_NETWORKS": false // (Optional, default: true when SCAN_RANGES is not set, false when it is) Scan also subnets of local network interfaces
        }

    ],

    "accessories": []
}
```

## Scanning other subnets (SCAN_RANGES)

By default the plugin scans only the subnets of the machine's own network interfaces. If your BleBox devices are in a different subnet or VLAN (homebridge can reach them by routing, but they are not on the same link), list the address pools explicitly:

```json
"SCAN_RANGES": [
    "10.0.40.0/24",             // CIDR - network and broadcast addresses are skipped
    "10.0.30.100-10.0.30.150",  // range between two addresses
    "10.0.30.200-220",          // short range (last octet only)
    "10.0.99.7"                 // single address
]
```

Notes:
* `SCAN_RANGES` accepts an array or a single string.
* When `SCAN_RANGES` is set, local interface subnets are **not** scanned anymore. Set `"SCAN_LOCAL_NETWORKS": true` to scan both.
* Invalid entries are logged and skipped; a single range bigger than 65536 addresses (e.g. `10.0.0.0/8`) is rejected - scanning it would take hours.
* Addresses are probed one by one every 100 ms, so a `/24` takes about 25 seconds.

# Usage

Run Home app on your Iphone.

Choose "Add accessory".

Your Bridge should be found. Choose it.

Enter PIN you set in **config.json**.

Proceed steps in Home app. 
*In some IOS version during configuring accessory we may see error: "Cannot communicate with accessory". Just click OK. 

Control your BleBox devices by app or voice commands (Siri).
